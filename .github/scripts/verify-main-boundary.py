#!/usr/bin/env python3
"""Conservative, read-only guard for code-only PRs into SI-PAPI GIZI main."""
import argparse, copy, hashlib, json, pathlib, re, subprocess, sys

PROTECTED = (
    "cloudflare/wrangler.jsonc",
    "firestore.rules",
    "cloudflare/src/auth.js",
    "cloudflare/src/google.js",
    "cloudflare/assets/session-renew.html",
    "cloudflare/assets/private/ncp.html",
)
WRANGLER = PROTECTED[0]
PORTAL = "cloudflare/assets/index.html"
# One-way, exact-base approval for the verified v1.4.7 D1 provisioning.
# Not a generic exception for D1 additions or future flag activation.
APPROVED_BASE_SHA256 = "4d4d96c81b544337da8f15e9e24cba20057ee58286e0cb1e69a6e1ae33213bc7"
APPROVED_DIAGNOSIS = {
    "binding": "DIAGNOSIS_DB",
    "database_name": "si-papi-diagnosis-prod",
    "database_id": "49211c0e-6231-4f5f-a6fa-b52607d62345",
}
HELD_FLAGS = (
    "DIAGNOSIS_HISTORY_ENABLED",
    "DIAGNOSIS_HISTORY_PRODUCTION_ENABLED",
    "ANAK_REMAJA_PRODUCTION_ENABLED",
)
# Second one-way approval: enable only the child/adolescent monitoring menu
# from the exact configuration merged in PR #13. Diagnosis flags stay held.
ACTIVATION_BASE_SHA256 = "7debde5620c4d90e4b08dbe84db6fd56b7f3690f26b313279d04d61b4632662f"
ACTIVATION_FLAG = "ANAK_REMAJA_PRODUCTION_ENABLED"
# Third one-way approval: enable personal diagnosis history (both flags together).
HISTORY_BASE_SHA256 = "f35251cec345a510edeee23925c20f15b188fced39ecdcda046e1f74b2bd42c7"
HISTORY_FLAGS = ("DIAGNOSIS_HISTORY_ENABLED", "DIAGNOSIS_HISTORY_PRODUCTION_ENABLED")
FIREBASE_BLOCK = rb"(?ms)^const firebaseConfig\s*=\s*\{.*?^\};"
PROD_PROJECT = "si-papigizi"
PROD_WORKER = "si-papi-gizi"
PROD_ORIGIN = "https://si-papigizi.web.id"
FIREBASE_BEGIN = b"/*SIPAPI_FIREBASE_CONFIG_BEGIN*/"
FIREBASE_END = b"/*SIPAPI_FIREBASE_CONFIG_END*/"

def require(ok, message):
    if not ok:
        raise ValueError(message)

def committed(ref, path):
    p = subprocess.run(["git", "show", f"{ref}:{path}"], capture_output=True)
    require(p.returncode == 0, f"File wajib tidak tersedia: {path}")
    return p.stdout

def unique_object(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, "Kunci konfigurasi duplikat; perlu review manual.")
        result[key] = value
    return result

def reject_constant(_):
    raise ValueError("Nilai numerik konfigurasi tidak valid.")

def parse_config(raw):
    try:
        cfg = json.loads(raw.decode("utf-8"), object_pairs_hook=unique_object, parse_constant=reject_constant)
    except (ValueError, UnicodeDecodeError):
        raise ValueError("Konfigurasi JSON tidak valid atau ambigu; perlu review manual.") from None
    require(isinstance(cfg, dict), "Konfigurasi bukan objek JSON.")
    return cfg

def canonical_config(cfg):
    # Unlike Python dict equality, JSON serialization distinguishes true from 1,
    # false from 0, and integer from floating-point input.
    return json.dumps(cfg, sort_keys=True, separators=(",", ":"), allow_nan=False)

def verify_config_boundary(before, after):
    if before == after:
        return
    if hashlib.sha256(before).hexdigest() == HISTORY_BASE_SHA256:
        expected = parse_config(before)
        for flag in HISTORY_FLAGS:
            require(expected.get("vars", {}).get(flag) == "false", "Basis aktivasi tidak valid.")
            expected["vars"][flag] = "true"
        require(canonical_config(parse_config(after)) == canonical_config(expected),
                "File dilindungi berubah: " + WRANGLER + " (hanya aktivasi riwayat diagnosis yang disetujui).")
        return
    if hashlib.sha256(before).hexdigest() == ACTIVATION_BASE_SHA256:
        expected = parse_config(before)
        require(expected.get("vars", {}).get(ACTIVATION_FLAG) == "false",
                "Basis aktivasi tidak valid.")
        expected["vars"][ACTIVATION_FLAG] = "true"
        require(canonical_config(parse_config(after)) == canonical_config(expected),
                "File dilindungi berubah: " + WRANGLER + " (hanya aktivasi menu pemantauan yang disetujui).")
        return
    require(hashlib.sha256(before).hexdigest() == APPROVED_BASE_SHA256,
            "File dilindungi berubah: " + WRANGLER + " (basis pengecualian tidak cocok).")
    expected = copy.deepcopy(parse_config(before))
    bindings = expected.get("d1_databases")
    variables = expected.get("vars")
    require(isinstance(bindings, list) and isinstance(variables, dict),
            "Basis binding atau variabel tidak valid.")
    require(not any(b.get("binding") == "DIAGNOSIS_DB" or
                    b.get("database_id") == APPROVED_DIAGNOSIS["database_id"] or
                    b.get("database_name") == APPROVED_DIAGNOSIS["database_name"]
                    for b in bindings), "Binding baru bertabrakan dengan basis.")
    require(not any(flag in variables for flag in HELD_FLAGS), "Flag baru sudah ada pada basis.")
    bindings.append(dict(APPROVED_DIAGNOSIS))
    variables.update({flag: "false" for flag in HELD_FLAGS})
    require(canonical_config(parse_config(after)) == canonical_config(expected),
            "File dilindungi berubah: " + WRANGLER + " (di luar penambahan D1 dan tiga flag nonaktif yang disetujui).")

def verify_auth_boundary(before, after):
    # No-op changes are always safe, including files already in the approved
    # post-refactor state before this PR. Apply the narrow exception only when
    # this PR actually changes the authentication file.
    if before == after:
        return
    # Permit only the reviewed staging-aware Firebase config delegation.
    # All token parsing, identity lookup, profile and cookie logic stay byte-identical.
    old_import = b"import { Problem } from './errors.js';"
    new_import = old_import + b"\nimport {firebaseWebConfig} from './firebase-web-config.js';"
    old_call = b"  config(env);"
    blocks = re.findall(rb"(?ms)^function config\(env\)\{\n.*?^\}\n", before)
    require(before.count(old_import) == 1 and before.count(old_call) == 1 and len(blocks) == 1,
            "Basis autentikasi tidak cocok; review manual diperlukan.")
    expected = before.replace(old_import, new_import, 1).replace(blocks[0], b"", 1)
    expected = expected.replace(old_call, b"  firebaseWebConfig(env);", 1)
    require(after == expected, "Perubahan autentikasi di luar delegasi Firebase yang disetujui.")

def verify_session_renew_boundary(before, after):
    # An unchanged protected file is safe; enforce marker constraints only
    # when this PR actually changes the session-renew file.
    if before == after:
        return
    # The only permitted change is bracketing the existing literal with unique
    # projection markers. Removing the markers must restore the exact original file.
    require(after.count(FIREBASE_BEGIN) == 1 and after.count(FIREBASE_END) == 1,
            "Slot Firebase session-renew tidak unik.")
    normalized = after.replace(FIREBASE_BEGIN, b"").replace(FIREBASE_END, b"")
    require(normalized == before, "Logika pembaruan sesi berubah; review manual diperlukan.")

def verify_boundaries(read_base, read_candidate):
    # Never print file values/diffs: only report the protected path.
    for path in PROTECTED:
        before, after = read_base(path), read_candidate(path)
        if path == WRANGLER:
            verify_config_boundary(before, after)
        elif path == "cloudflare/src/auth.js":
            verify_auth_boundary(before, after)
        elif path == "cloudflare/assets/session-renew.html":
            verify_session_renew_boundary(before, after)
        else:
            require(before == after, "File dilindungi berubah: " + path)
    require(sdk_block(read_base(PORTAL)) == sdk_block(read_candidate(PORTAL)),
            "Blok Firebase portal berubah.")

def sdk_block(data):
    # Marker comments may surround the literal for staging projection; they
    # are removed before comparing the complete Firebase SDK block to production.
    if FIREBASE_BEGIN in data or FIREBASE_END in data:
        require(data.count(FIREBASE_BEGIN) == 1 and data.count(FIREBASE_END) == 1,
                "Slot Firebase portal tidak unik.")
        data = data.replace(FIREBASE_BEGIN, b"").replace(FIREBASE_END, b"")
    blocks = re.findall(FIREBASE_BLOCK, data)
    require(len(blocks) == 1, "Blok Firebase portal tidak dikenali; periksa manual.")
    return blocks[0]

def sdk_value(block, key):
    vals = re.findall(rb'(?<![\w])["\']?'+key.encode()+rb'["\']?\s*:\s*["\']([^"\']+)["\']', block)
    require(len(vals) == 1, "Identitas Firebase portal tidak dikenali: "+key)
    return vals[0].decode()

def verify_production_identity(ref="HEAD", read_file=committed):
    cfg = parse_config(read_file(ref, WRANGLER))
    diagnosis = [b for b in cfg.get("d1_databases", []) if
                 b.get("binding") == "DIAGNOSIS_DB" or
                 b.get("database_name") == APPROVED_DIAGNOSIS["database_name"] or
                 b.get("database_id") == APPROVED_DIAGNOSIS["database_id"]]
    require(not diagnosis or canonical_config(diagnosis) == canonical_config([APPROVED_DIAGNOSIS]),
            "Binding DIAGNOSIS_DB produksi tidak sesuai atau duplikat.")
    vars = cfg.get("vars", {})
    require(cfg.get("name") == PROD_WORKER and cfg.get("main") == "src/worker.js", "Worker bukan identitas produksi yang diharapkan.")
    require(vars.get("APP_ORIGIN") == PROD_ORIGIN and vars.get("FIREBASE_PROJECT_ID") == PROD_PROJECT, "Origin atau Firebase bukan produksi.")
    require(not any("staging" in str(x.get("database_name", "")).lower() for x in cfg.get("d1_databases", [])), "Binding D1 staging ditemukan.")
    require(not any("staging" in str(x.get("script_name", "")).lower() or "staging" in str(x.get("environment", "")).lower() for x in cfg.get("durable_objects", {}).get("bindings", [])), "Binding lintas staging ditemukan.")
    require(vars.get("UAT_OFFLINE_ENABLED", "false") != "true" and vars.get("UAT_UI_SETTINGS", "false") != "true", "Flag UAT produksi tidak boleh aktif.")
    block = sdk_block(read_file(ref, PORTAL))
    require(sdk_value(block, "projectId") == PROD_PROJECT and sdk_value(block, "authDomain") == PROD_PROJECT+".firebaseapp.com", "SDK portal bukan produksi.")
    require(sdk_value(block, "apiKey") == vars.get("FIREBASE_WEB_API_KEY"), "API key SDK dan konfigurasi tidak sesuai.")
    return block

def worktree_reader():
    root = pathlib.Path(subprocess.check_output(
        ["git", "rev-parse", "--show-toplevel"], text=True).strip()).resolve()
    def read_file(_ref, path):
        file = root / path
        require(file.is_file() and not file.is_symlink() and
                file.resolve().is_relative_to(root), "File worktree tidak aman/hilang: " + path)
        return file.read_bytes()
    return read_file

def main():
    arg = argparse.ArgumentParser(description=__doc__)
    group = arg.add_mutually_exclusive_group(required=True)
    group.add_argument("--base")
    group.add_argument("--identity-only", action="store_true")
    group.add_argument("--worktree-base", help="Preflight lokal hanya-baca; tidak menggantikan pemeriksaan commit di CI.")
    opt = arg.parse_args()
    base = opt.base or opt.worktree_base
    reader = worktree_reader() if opt.worktree_base else committed
    if base:
        require(re.fullmatch(r"[0-9a-f]{40}|[0-9a-f]{64}", base) and int(base, 16) != 0, "Base commit tidak valid; jangan lewati review.")
        result = subprocess.run(["git", "merge-base", "--is-ancestor", base, "HEAD"], capture_output=True)
        require(result.returncode == 0, "Base bukan leluhur kandidat; perbarui branch/PR.")
        verify_boundaries(lambda path: committed(base, path), lambda path: reader("HEAD", path))
        verify_production_identity(base)
    verify_production_identity(read_file=reader)
    print("LULUS: identitas produksi sesuai; batas perubahan kode diperiksa, tanpa deploy.")

if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, TypeError, AttributeError, UnicodeDecodeError, OSError, subprocess.CalledProcessError) as exc:
        print("BERHENTI:", exc, file=sys.stderr)
        sys.exit(2)
