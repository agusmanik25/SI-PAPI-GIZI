#!/usr/bin/env python3
"""Conservative, read-only guard for code-only PRs into SI-PAPI GIZI main."""
import argparse, json, re, subprocess, sys

PROTECTED = (
    "cloudflare/wrangler.jsonc",
    "firestore.rules",
    "cloudflare/src/auth.js",
    "cloudflare/src/google.js",
    "cloudflare/assets/session-renew.html",
    "cloudflare/assets/private/ncp.html",
)
PORTAL = "cloudflare/assets/index.html"
FIREBASE_BLOCK = rb"(?ms)^const firebaseConfig\s*=\s*\{.*?^\};"
PROD_PROJECT = "si-papigizi"
PROD_WORKER = "si-papi-gizi"
PROD_ORIGIN = "https://si-papigizi.web.id"

def require(ok, message):
    if not ok:
        raise ValueError(message)

def committed(ref, path):
    p = subprocess.run(["git", "show", f"{ref}:{path}"], capture_output=True)
    require(p.returncode == 0, f"File wajib tidak tersedia: {path}")
    return p.stdout

def sdk_block(data):
    blocks = re.findall(FIREBASE_BLOCK, data)
    require(len(blocks) == 1, "Blok Firebase portal tidak dikenali; periksa manual.")
    return blocks[0]

def sdk_value(block, key):
    vals = re.findall(rb'(?<![\w])["\']?'+key.encode()+rb'["\']?\s*:\s*["\']([^"\']+)["\']', block)
    require(len(vals) == 1, "Identitas Firebase portal tidak dikenali: "+key)
    return vals[0].decode()

def verify_production_identity(ref="HEAD"):
    raw = committed(ref, PROTECTED[0])
    try:
        cfg = json.loads(raw)
    except (ValueError, UnicodeDecodeError):
        raise ValueError("Konfigurasi bukan JSON murni; perlu review manual.") from None
    vars = cfg.get("vars", {})
    require(cfg.get("name") == PROD_WORKER and cfg.get("main") == "src/worker.js", "Worker bukan identitas produksi yang diharapkan.")
    require(vars.get("APP_ORIGIN") == PROD_ORIGIN and vars.get("FIREBASE_PROJECT_ID") == PROD_PROJECT, "Origin atau Firebase bukan produksi.")
    require(not any("staging" in str(x.get("database_name", "")).lower() for x in cfg.get("d1_databases", [])), "Binding D1 staging ditemukan.")
    require(not any("staging" in str(x.get("script_name", "")).lower() or "staging" in str(x.get("environment", "")).lower() for x in cfg.get("durable_objects", {}).get("bindings", [])), "Binding lintas staging ditemukan.")
    require(vars.get("UAT_OFFLINE_ENABLED", "false") != "true" and vars.get("UAT_UI_SETTINGS", "false") != "true", "Flag UAT produksi tidak boleh aktif.")
    block = sdk_block(committed(ref, PORTAL))
    require(sdk_value(block, "projectId") == PROD_PROJECT and sdk_value(block, "authDomain") == PROD_PROJECT+".firebaseapp.com", "SDK portal bukan produksi.")
    require(sdk_value(block, "apiKey") == vars.get("FIREBASE_WEB_API_KEY"), "API key SDK dan konfigurasi tidak sesuai.")
    return block

def main():
    arg = argparse.ArgumentParser(description=__doc__)
    group = arg.add_mutually_exclusive_group(required=True)
    group.add_argument("--base")
    group.add_argument("--identity-only", action="store_true")
    opt = arg.parse_args()
    if opt.base:
        require(re.fullmatch(r"[0-9a-f]{40}|[0-9a-f]{64}", opt.base) and int(opt.base, 16) != 0, "Base commit tidak valid; jangan lewati review.")
        result = subprocess.run(["git", "merge-base", "--is-ancestor", opt.base, "HEAD"], capture_output=True)
        require(result.returncode == 0, "Base bukan leluhur kandidat; perbarui branch/PR.")
        # Never print file values/diffs: only report the protected path.
        for path in PROTECTED:
            require(committed(opt.base, path) == committed("HEAD", path), "File dilindungi berubah: "+path)
        require(sdk_block(committed(opt.base, PORTAL)) == sdk_block(committed("HEAD", PORTAL)), "Blok Firebase portal berubah.")
        verify_production_identity(opt.base)
    verify_production_identity()
    print("LULUS: identitas produksi sesuai; batas perubahan kode diperiksa, tanpa deploy.")

if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, TypeError, AttributeError, UnicodeDecodeError) as exc:
        print("BERHENTI:", exc, file=sys.stderr)
        sys.exit(2)
