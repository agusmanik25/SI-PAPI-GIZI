"""Manual staging version upload only. No deployment, data access or migration."""
import copy
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request

REPO = "agusmanik25/SI-PAPI-GIZI"
REF = "refs/heads/codespace-zany-fortnight-4q9q4jv9pr79cq97q"
BASE = "8b55fc8a9dc075965454ce139a13e70a4f53d8bf"
WORKER = "si-papi-gizi-staging"
ORIGIN = "https://si-papi-gizi-staging.agusmanik25.workers.dev"
ACTIVE = "54afbb9c-df29-4688-8f93-19d5ed67e706"
CONFIG_SHA = "d1f166968b9ef27dd693d84c795645637c8cd5a352996c89493083fe82a5e195"
WRANGLER = "4.174.0"
GUARD = ".github/scripts/staging-upload-only.py"
WORKFLOW = ".github/workflows/sipapi-ci.yml"
D1 = {
    "DIAGNOSIS_DB": "81b34546-14b1-40ce-97fc-af7bb8b048d6",
    "MEALPLAN_DB": "0d32c0e7-bb85-43d2-81c4-7bbcbcae25c4",
}
DO = {
    "SHEETS_DB": ("SheetsDatabase", "f88518de74a02aa713a5f83004fd5ef42bd52ec905e55a14785c51c299e3a667"),
    "INSTALASI_WRITE_LOCK": ("InstalasiWriteLock", "bb55b0b1d88f78b5529e69b87e57e1516246c5eb33364d6c1c55f2079a7de81a"),
}
FIREBASE_FIELDS = {
    "authDomain": "si-papi-gizi-staging.firebaseapp.com",
    "projectId": WORKER,
    "storageBucket": "si-papi-gizi-staging.firebasestorage.app",
    "messagingSenderId": "620848626498",
    "appId": "1:620848626498:web:751e96ef6bc5f3307ba6db",
}
GENERATED = {
    "cloudflare/src/instalasi/generated/pages.js",
    "cloudflare/assets/index.html",
    "cloudflare/assets/private/status-gizi.html",
    "cloudflare/assets/private/mealplan.html",
    "cloudflare/assets/private/mealplan-access.html",
    "cloudflare/assets/private/clinical-references.html",
    "cloudflare/assets/service-worker.js",
}
VERSION_PATH = f"/workers/workers/{WORKER}/versions/"
WORKER_PATH = f"/workers/workers/{WORKER}"
DEPLOYMENTS_PATH = f"/workers/scripts/{WORKER}/deployments"
MAX_RESPONSE = 4 * 1024 * 1024
UPLOAD_ATTEMPTED = False


class Stop(Exception):
    """Messages are fixed diagnostics only; never include remote data."""


def require(ok, message):
    if not ok:
        raise Stop(message)


def unique_object(items):
    result = {}
    for key, value in items:
        require(key not in result, "duplicate JSON field")
        result[key] = value
    return result


def parse_json(data):
    def reject_constant(_):
        raise Stop("invalid JSON constant")
    return json.loads(data, object_pairs_hook=unique_object, parse_constant=reject_constant)


def uuid(value):
    return isinstance(value, str) and re.fullmatch(
        r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}", value
    ) is not None


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False)


def verify_manual(env):
    sha = env.get("GITHUB_SHA", "")
    require(re.fullmatch(r"[0-9a-f]{40}", sha)
            and env.get("UPLOAD_APPROVAL") == sha
            and env.get("GITHUB_EVENT_NAME") == "workflow_dispatch"
            and env.get("GITHUB_REPOSITORY") == REPO
            and env.get("GITHUB_REF") == REF
            and env.get("METADATA_ONLY") == "false"
            and env.get("GITHUB_RUN_ATTEMPT") == "1", "manual upload approval or target guard failed")
    return sha


def git(root, *args):
    cp = subprocess.run(["git", "-C", str(root), *args], stdin=subprocess.DEVNULL,
                        stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                        check=False, timeout=30)
    require(cp.returncode == 0, "checkout verification failed")
    return cp.stdout.decode("utf-8").strip()


def verify_checkout(root, sha):
    require(root.is_dir() and git(root, "rev-parse", "HEAD") == sha, "checkout SHA mismatch")
    require(git(root, "rev-list", "--parents", "-n", "1", sha).split() == [sha, BASE],
            "approval must be one commit directly after reviewed baseline")
    delta = git(root, "diff", "--no-renames", "--name-status", BASE, sha).splitlines()
    require(set(delta) == {f"M\t{WORKFLOW}", f"A\t{GUARD}"} and len(delta) == 2,
            "commit exceeds two-file workflow/guard allowlist")
    require(not git(root, "diff", "--cached", "--name-only"), "unexpected staged changes")
    changed = set(git(root, "diff", "--name-only", "HEAD", "--").splitlines())
    require(changed <= GENERATED, "unexpected tracked working-tree change")
    for flags in (["--others", "--exclude-standard"], ["--others", "--ignored", "--exclude-standard"]):
        extra = set(git(root, "ls-files", *flags, "--", "cloudflare/src", "cloudflare/assets").splitlines())
        require(extra <= GENERATED, "unexpected untracked source or asset")
    require((root / GUARD).is_file() and (root / WORKFLOW).is_file(), "guard or workflow missing")


def load_config(root):
    cloud = root / "cloudflare"
    path = cloud / "wrangler.staging.jsonc"
    require(path.is_file() and not path.is_symlink(), "staging config unavailable")
    raw = path.read_bytes()
    require(hashlib.sha256(raw).hexdigest() == CONFIG_SHA, "tracked staging config checksum mismatch")
    cfg = parse_json(raw)
    require(cfg["name"] == WORKER and cfg["main"] == "src/worker.js"
            and cfg["keep_vars"] is True and cfg["preview_urls"] is False
            and cfg["workers_dev"] is True
            and cfg["compatibility_date"] == "2026-12-16"
            and cfg["compatibility_flags"] == ["nodejs_compat"]
            and cfg["vars"] == {"APP_ORIGIN": ORIGIN, "FIREBASE_PROJECT_ID": WORKER,
                                "CMS_V150_ENABLED": "false"}
            and not ({"migrations", "exports", "routes", "route", "triggers", "env", "account_id"} & set(cfg)),
            "staging config or lifecycle policy mismatch")
    require(parse_json((cloud / "package-lock.json").read_bytes())["packages"]["node_modules/wrangler"]["version"]
            == WRANGLER, "locked Wrangler version mismatch")
    require(parse_json((cloud / "node_modules/wrangler/package.json").read_bytes())["version"]
            == WRANGLER, "installed Wrangler version mismatch")
    binary = cloud / "node_modules/.bin/wrangler"
    require(binary.is_file() and binary.resolve().is_relative_to((cloud / "node_modules/wrangler").resolve()),
            "local Wrangler executable not from locked package")
    require((cloud / "assets").is_dir() and (cloud / "src/instalasi/generated/pages.js").is_file(),
            "tested build output missing")
    return cloud, cfg, binary


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def path_allowed(path):
    return path in (WORKER_PATH, DEPLOYMENTS_PATH, VERSION_PATH + "latest") or (
        isinstance(path, str) and path.startswith(VERSION_PATH) and uuid(path[len(VERSION_PATH):])
    )


def get_metadata(account, token, path):
    require(path_allowed(path), "GET path outside staging allowlist")
    require(re.fullmatch(r"[0-9a-fA-F]{32}", account)
            and re.fullmatch(r"[A-Za-z0-9_-]{20,256}", token), "staging upload credentials missing or invalid")
    req = urllib.request.Request(
        f"https://api.cloudflare.com/client/v4/accounts/{account}{path}",
        headers={"Authorization": f"Bearer {token}", "Accept": "application/json"}, method="GET"
    )
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    try:
        with opener.open(req, timeout=30) as resp:
            require(resp.status == 200, "unexpected metadata HTTP status")
            raw = resp.read(MAX_RESPONSE + 1)
    except urllib.error.HTTPError as exc:
        raise Stop(f"staging metadata HTTP {int(exc.code)}") from None
    except (OSError, urllib.error.URLError):
        raise Stop("staging metadata connection failed; no retry") from None
    require(len(raw) <= MAX_RESPONSE, "metadata response exceeds limit")
    data = parse_json(raw)
    require(isinstance(data, dict) and data.get("success") is True
            and isinstance(data.get("result"), dict), "ambiguous metadata result")
    return data["result"]


def verify_active(result):
    dep = result.get("deployments")
    require(isinstance(dep, list) and dep and isinstance(dep[0], dict), "active deployment missing")
    versions = dep[0].get("versions")
    require(isinstance(versions, list) and len(versions) == 1 and isinstance(versions[0], dict),
            "active version ambiguous")
    v = versions[0]
    require(v.get("version_id") == ACTIVE and type(v.get("percentage")) in (int, float)
            and v["percentage"] == 100, "active rollback version or traffic changed")
    require(uuid(dep[0].get("id")), "active deployment ID missing")
    return dep[0]["id"]


def worker_snapshot(v):
    require(v.get("name") == WORKER and isinstance(v.get("id"), str) and v["id"],
            "Worker name or ID mismatch")
    obs, sub, refs = v.get("observability"), v.get("subdomain"), v.get("references")
    require(isinstance(obs, dict) and obs.get("enabled") is False, "live observability differs")
    require(all(isinstance(obs.get(k, {}), dict) and obs.get(k, {}).get("enabled", False) is False
                for k in ("logs", "traces", "issues")), "live observability subsettings differ")
    require(isinstance(sub, dict) and sub.get("enabled") is True
            and sub.get("previews_enabled") is False and sub.get("url") == ORIGIN,
            "workers.dev or preview URL policy differs")
    require(isinstance(refs, dict) and not refs.get("domains") and not refs.get("queues")
            and not refs.get("dispatch_namespace_outbounds"), "Worker references or custom domains ambiguous")
    # Read-only snapshot of version-independent settings; do not display values.
    return canonical({k: v.get(k) for k in ("id", "name", "observability", "subdomain", "references",
                                            "logpush", "tail_consumers", "tags", "previews_base_config")})


def fingerprint_namespace(value):
    require(isinstance(value, str) and re.fullmatch(
        r"(?:[0-9a-fA-F]{32}|[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12})", value),
        "Durable Object namespace missing or ambiguous")
    return hashlib.sha256(value.replace("-", "").lower().encode("ascii")).hexdigest()


def binding_snapshot(v):
    bindings = v.get("bindings")
    require(isinstance(bindings, list) and bindings, "version bindings missing")
    out = {}
    d1, dos = set(), set()
    for b in bindings:
        require(isinstance(b, dict) and isinstance(b.get("name"), str) and b["name"]
                and b["name"] not in out and isinstance(b.get("type"), str), "invalid or duplicate binding")
        name, kind = b["name"], b["type"]
        if kind == "d1":
            ids = [b[k] for k in ("database_id", "id") if k in b]
            require(name in D1 and ids and all(x == D1[name] for x in ids), "D1 identity mismatch")
            d1.add(name)
            out[name] = (kind, D1[name])
        elif kind == "durable_object_namespace":
            require(name in DO and b.get("class_name") == DO[name][0]
                    and b.get("script_name") in (None, "", WORKER)
                    and b.get("environment") in (None, "", "production")
                    and b.get("dispatch_namespace") in (None, ""), "Durable Object class or scope mismatch")
            digest = fingerprint_namespace(b.get("namespace_id"))
            require(digest == DO[name][1], "Durable Object namespace fingerprint changed")
            dos.add(name)
            out[name] = (kind, DO[name][0], digest)
        elif kind == "plain_text":
            require(isinstance(b.get("text"), str), "plain-text binding value unavailable")
            out[name] = (kind, b["text"])
        elif kind == "json":
            require("json" in b, "JSON binding value unavailable")
            out[name] = (kind, canonical(b["json"]))
        elif kind == "secret_text":
            out[name] = (kind,)  # names and type only; encrypted values are not verifiable
        elif kind == "assets":
            require(name == "ASSETS", "unexpected assets binding")
            out[name] = (kind,)
        else:
            raise Stop("unexpected binding type; no fallback")
    require(d1 == set(D1) and dos == set(DO), "database binding set mismatch")
    env = v.get("env")
    if env is not None:
        require(isinstance(env, dict) and set(env) == set(out), "alternate binding map differs")
        for b in bindings:
            name = b["name"]
            alternate = env[name]
            require(isinstance(alternate, dict), "alternate binding payload missing")
            # The documented env map mirrors bindings without names or secret values.
            visible = {k: val for k, val in b.items() if k != "name" and not (b["type"] == "secret_text" and k == "text")}
            other = {k: val for k, val in alternate.items() if not (b["type"] == "secret_text" and k == "text")}
            require(canonical(visible) == canonical(other), "alternate binding payload differs")
    require(all(out.get(name) == ("secret_text",) for name in ("SESSION_SECRET", "SESSION_SECRET_V2")),
            "existing session secret binding missing or changed type")
    require(out.get("APP_ORIGIN") == ("plain_text", ORIGIN)
            and out.get("FIREBASE_PROJECT_ID") == ("plain_text", WORKER),
            "staging application identity mismatch")
    require(out.get("CMS_V150_ENABLED") in (None, ("plain_text", "false")),
            "CMS v1.5.0 already enabled")
    require(out.get("CMS_FOUNDATION_ENABLED") == ("plain_text", "true"), "CMS foundation flag differs")
    for name in ("PRODUCTION_UI_SETTINGS", "DIAGNOSIS_HISTORY_PRODUCTION_ENABLED",
                 "ANAK_REMAJA_PRODUCTION_ENABLED"):
        require(out.get(name) in (None, ("plain_text", "false")), "production-only flag active in staging")
    return out


def version_settings(v, expected_id, deployed):
    require(v.get("id") == expected_id, "version ID mismatch")
    tag = v.get("migration_tag")
    require(tag == "v2" if deployed else tag in (None, "v2"), "migration tag differs")
    if not deployed:
        require(v.get("migrations") in (None, {}, []), "candidate contains a migration declaration")
    exports = v.get("exports", {})
    require(isinstance(exports, dict) and set(exports) <= {"default"}, "declarative lifecycle exports present")
    require(all(isinstance(x, dict) and x.get("type") == "worker"
                and x.get("state") in (None, "created") for x in exports.values()),
            "Worker exports metadata ambiguous")
    rec = v.get("exports_reconciliation", {})
    require(isinstance(rec, dict), "exports reconciliation format ambiguous")
    # A populated reconciliation proves declarative lifecycle metadata was submitted.
    # Do not switch from legacy v2 or accept lifecycle operations/notices.
    require(all(isinstance(items, list) and not items for items in rec.values()),
            "exports reconciliation is nonempty; manual review required")
    require(v.get("compatibility_date") == "2026-12-16"
            and v.get("compatibility_flags") == ["nodejs_compat"], "compatibility settings differ")
    assets = v.get("assets")
    require(isinstance(assets, dict) and isinstance(assets.get("config"), dict), "assets metadata missing")
    conf = assets["config"]
    require(conf.get("html_handling") == "none" and conf.get("not_found_handling") == "none"
            and conf.get("run_worker_first") is True and conf.get("base_path", "/") == "/",
            "assets handling differs")
    require(not v.get("containers"), "unexpected Durable Object container metadata")
    require(isinstance(v.get("main_module"), str) and v["main_module"], "main module metadata missing")
    # Assets content/JWT, source, version IDs and timestamps may legitimately differ.
    return canonical({**{k: v.get(k) for k in (
        "compatibility_date", "compatibility_flags", "limits", "cache_options",
        "placement", "usage_model", "containers", "main_module")},
        "exports": exports, "asset_config": conf})


def validate_firebase(raw, expected_key):
    require(isinstance(raw, str) and 0 < len(raw) <= 2048, "Firebase web config missing or too long")
    conf = parse_json(raw)
    require(isinstance(conf, dict) and set(conf) == {"apiKey", *FIREBASE_FIELDS}
            and all(isinstance(x, str) and x for x in conf.values()), "Firebase web config must contain six fields")
    require(re.fullmatch(r"AIza[A-Za-z0-9_-]{35}", expected_key)
            and conf["apiKey"] == expected_key
            and all(conf[k] == value for k, value in FIREBASE_FIELDS.items()), "Firebase staging config mismatch")
    return conf


def candidate_config(base, bindings, supplied):
    key = bindings.get("FIREBASE_WEB_API_KEY")
    require(key is not None and len(key) == 2 and key[0] == "plain_text", "existing Firebase key not verifiable")
    existing = bindings.get("FIREBASE_WEB_CONFIG_JSON")
    cfg = copy.deepcopy(base)
    expected = copy.deepcopy(bindings)
    if existing is not None:
        require(existing[0] == "plain_text" and len(existing) == 2, "existing Firebase JSON not verifiable")
        parsed = validate_firebase(existing[1], key[1])
        if supplied:
            require(validate_firebase(supplied, key[1]) == parsed, "supplied Firebase JSON differs from existing")
        # Existing value remains exactly unchanged; keep-vars retains it.
    else:
        parsed = validate_firebase(supplied, key[1])
        raw = canonical(parsed)
        cfg["vars"]["FIREBASE_WEB_CONFIG_JSON"] = raw
        expected["FIREBASE_WEB_CONFIG_JSON"] = ("plain_text", raw)
    expected["CMS_V150_ENABLED"] = ("plain_text", "false")
    return cfg, expected


def read_upload_record(path):
    require(path.is_file() and path.stat().st_size <= 1024 * 1024, "upload record missing or oversized")
    records = [parse_json(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
    require(all(isinstance(row, dict) for row in records), "upload record invalid")
    versions = [row for row in records if row.get("type") == "version-upload"]
    require(len(versions) == 1 and versions[0].get("worker_name") == WORKER
            and uuid(versions[0].get("version_id")) and versions[0]["version_id"] != ACTIVE,
            "upload record has missing or wrong Worker/version ID")
    return versions[0]["version_id"]


def clean_env(private):
    return {"PATH": os.environ.get("PATH", ""), "HOME": str(private),
            "TMPDIR": str(private), "XDG_CONFIG_HOME": str(private / "config"),
            "XDG_CACHE_HOME": str(private / "cache"), "XDG_STATE_HOME": str(private / "state"),
            "LANG": "C.UTF-8", "CI": "true", "NO_COLOR": "1",
            "WRANGLER_SEND_METRICS": "false", "CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV": "false",
            "CLOUDFLARE_INCLUDE_PROCESS_ENV": "false"}


def wrangler_once(binary, cloud, config_path, private, sha, account=None, token=None):
    global UPLOAD_ATTEMPTED
    real = account is not None or token is not None
    require(not real or (account and token and not UPLOAD_ATTEMPTED), "upload attempt not allowed")
    require(config_path.parent == cloud and config_path.is_file() and not config_path.is_symlink(),
            "temporary config path invalid")
    env = clean_env(private)
    args = [str(binary), "versions", "upload", "--name", WORKER, "--config", str(config_path), "--keep-vars"]
    record = private / "upload-record.jsonl"
    if real:
        env.update({"CLOUDFLARE_ACCOUNT_ID": account, "CLOUDFLARE_API_TOKEN": token,
                    "WRANGLER_OUTPUT_FILE_PATH": str(record)})
        args += ["--strict", "--tag", "cms-v150-" + sha, "--message", "SI-PAPI CMS staging upload only"]
        require(not record.exists(), "upload record already exists")
        record.touch(mode=0o600, exist_ok=False)
        UPLOAD_ATTEMPTED = True
    else:
        args += ["--dry-run"]
    # No raw Wrangler output or secrets in logs, process arguments or artifacts.
    cp = subprocess.run(args, cwd=cloud, env=env, stdin=subprocess.DEVNULL,
                        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                        check=False, timeout=240)
    require(cp.returncode == 0, "Wrangler upload/dry-run failed; inspect staging version list before any retry")
    return read_upload_record(record) if real else None


def verify_candidate(result, version_id, sha, expected_bindings, expected_settings):
    require(version_settings(result, version_id, False) == expected_settings,
            "candidate version settings differ from active version")
    require(binding_snapshot(result) == expected_bindings, "candidate binding or variable differs")
    annotations = result.get("annotations")
    require(isinstance(annotations, dict) and annotations.get("workers/tag") == "cms-v150-" + sha,
            "candidate upload tag mismatch")


def main():
    sha = verify_manual(os.environ)
    # Remove secrets from parent environment before any child process. Never print them.
    account = os.environ.pop("STAGING_CF_ACCOUNT_ID", "")
    token = os.environ.pop("STAGING_CF_UPLOAD_TOKEN", "")
    supplied = os.environ.pop("STAGING_FIREBASE_WEB_CONFIG", "")
    require(re.fullmatch(r"[0-9a-fA-F]{32}", account)
            and re.fullmatch(r"[A-Za-z0-9_-]{20,256}", token), "staging upload secrets missing or invalid")
    root = Path(os.environ["GITHUB_WORKSPACE"]).resolve()
    verify_checkout(root, sha)
    cloud, base, binary = load_config(root)
    print("PASS: approved SHA, two-file allowlist, tracked staging config and locked build verified", flush=True)

    def read(path):
        return get_metadata(account, token, path)

    deployment_id = verify_active(read(DEPLOYMENTS_PATH))
    worker_before = worker_snapshot(read(WORKER_PATH))
    active = read(VERSION_PATH + ACTIVE)
    settings_before = version_settings(active, ACTIVE, True)
    bindings_before = binding_snapshot(active)
    require(read(VERSION_PATH + "latest").get("id") == ACTIVE,
            "latest version differs from active rollback; possible prior upload, STOP")
    cfg, expected = candidate_config(base, bindings_before, supplied)
    print("PASS: live staging identity, migration v2, namespace fingerprints, settings and Firebase config", flush=True)

    # Config contains only the existing checked config plus the authorized public web JSON if missing.
    # Temporary file stays beside the original for relative source/assets paths.
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix="sipapi-upload-", dir=os.environ["RUNNER_TEMP"]) as tmp:
        private = Path(tmp)
        fd, name = tempfile.mkstemp(prefix=".sipapi-upload-", suffix=".json", dir=cloud)
        temp_config = Path(name)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as fh:
                fh.write(canonical(cfg))
                fh.write("\n")
            wrangler_once(binary, cloud, temp_config, private, sha)
            print("PASS: credential-free versions upload dry-run", flush=True)
            # Close the race window with a fresh GET before the only upload invocation.
            require(verify_active(read(DEPLOYMENTS_PATH)) == deployment_id
                    and read(VERSION_PATH + "latest").get("id") == ACTIVE
                    and worker_snapshot(read(WORKER_PATH)) == worker_before, "staging changed since preflight")
            now = read(VERSION_PATH + ACTIVE)
            require(version_settings(now, ACTIVE, True) == settings_before
                    and binding_snapshot(now) == bindings_before, "active version metadata changed since preflight")
            require(hashlib.sha256((cloud / "wrangler.staging.jsonc").read_bytes()).hexdigest() == CONFIG_SHA
                    and parse_json(temp_config.read_bytes()) == cfg, "temporary or tracked configuration changed")
            version_id = wrangler_once(binary, cloud, temp_config, private, sha, account, token)
            print(f"UPLOAD ONLY: candidate version ID {version_id}; activation not authorized", flush=True)
            require(verify_active(read(DEPLOYMENTS_PATH)) == deployment_id
                    and worker_snapshot(read(WORKER_PATH)) == worker_before,
                    "active staging deployment/settings changed immediately after upload")
            verify_candidate(read(VERSION_PATH + version_id), version_id, sha, expected, settings_before)
            require(read(VERSION_PATH + "latest").get("id") == version_id,
                    "latest version changed after upload")
            require(verify_active(read(DEPLOYMENTS_PATH)) == deployment_id
                    and worker_snapshot(read(WORKER_PATH)) == worker_before, "active staging deployment/settings changed")
            print("PASS: candidate metadata matched; active staging version remains at 100% traffic", flush=True)
            print("HOLD: manual deployment requires separate approval. Encrypted secret values not inspected.", flush=True)
        finally:
            temp_config.unlink(missing_ok=True)


if __name__ == "__main__":
    try:
        main()
    except Stop as exc:
        print(f"STOP: {exc}", file=sys.stderr)
        if UPLOAD_ATTEMPTED:
            print("HOLD: upload may have occurred; check version history. No retry, deployment or rollback.", file=sys.stderr)
        sys.exit(1)
    except Exception:
        # Never disclose API response bodies, environment variables, config values or tracebacks.
        print("STOP: unexpected metadata, local validation or command error", file=sys.stderr)
        if UPLOAD_ATTEMPTED:
            print("HOLD: upload may have occurred; check version history. No retry, deployment or rollback.", file=sys.stderr)
        sys.exit(1)
