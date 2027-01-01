#!/usr/bin/env python3
"""Synthetic negative/positive tests of the real guard; no git writes or network."""
import copy
import hashlib
import importlib.util
import json
import pathlib
import sys
import unittest
from unittest.mock import patch

sys.dont_write_bytecode = True
SPEC = importlib.util.spec_from_file_location(
    "guard", pathlib.Path(__file__).with_name("verify-main-boundary.py"))
guard = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(guard)


def raw(value):
    return (json.dumps(value, indent=2) + "\n").encode()


class GuardTests(unittest.TestCase):
    def setUp(self):
        self.base = {
            "name": guard.PROD_WORKER, "main": "src/worker.js",
            "workers_dev": True, "preview_urls": False, "keep_vars": True,
            "assets": {"binding": "ASSETS", "run_worker_first": True},
            "vars": {
                "APP_ORIGIN": guard.PROD_ORIGIN,
                "FIREBASE_PROJECT_ID": guard.PROD_PROJECT,
                "FIREBASE_WEB_API_KEY": "synthetic-test-key",
                "PWA_ENABLED": "true", "MEALPLAN_BETA": "true",
            },
            "d1_databases": [{
                "binding": "MEALPLAN_DB", "database_name": "si-papi-mealplan-prod",
                "database_id": "4ff0cdc8-b862-4183-a9c6-2d240b562681",
            }],
            "durable_objects": {"bindings": [
                {"name": "SHEETS_DB", "class_name": "SheetsDatabase"},
                {"name": "INSTALASI_WRITE_LOCK", "class_name": "InstalasiWriteLock"},
            ]},
            "migrations": [{"tag": "v1", "new_sqlite_classes": ["SheetsDatabase"]}],
        }
        self.before = raw(self.base)
        # Exercise the same one-way policy with an independent synthetic baseline.
        p = patch.object(guard, "APPROVED_BASE_SHA256",
                         hashlib.sha256(self.before).hexdigest())
        p.start()
        self.addCleanup(p.stop)
        self.allowed = copy.deepcopy(self.base)
        self.allowed["d1_databases"].append(dict(guard.APPROVED_DIAGNOSIS))
        self.allowed["vars"].update({f: "false" for f in guard.HELD_FLAGS})
        self.portal = b'''const firebaseConfig = {
  projectId: "si-papigizi",
  authDomain: "si-papigizi.firebaseapp.com",
  apiKey: "synthetic-test-key"
};'''
        self.old_files = {p: b"unchanged protected bytes" for p in guard.PROTECTED}
        self.old_files.update({guard.WRANGLER: self.before, guard.PORTAL: self.portal})
        self.new_files = dict(self.old_files, **{guard.WRANGLER: raw(self.allowed)})
        # Give the auth-boundary test a realistic synthetic main-branch baseline.
        self.old_files["cloudflare/src/auth.js"] = (
            b"import { Problem } from './errors.js';\n"
            b"function config(env){\n"
            b"  if(env.FIREBASE_PROJECT_ID!=='si-papigizi')throw new Problem(503,'Firebase belum siap.');\n"
            b"}\n"
            b"export async function verifyIdentity(idToken,env) {\n"
            b"  config(env);\n"
            b"}\n"
        )
        # Session-renew fixture mirrors the exact marker-only projection rule.
        self.old_files["cloudflare/assets/session-renew.html"] = (
            b"const auth=initializeApp({projectId:'si-papigizi'});\\n"
        )
        self.new_files["cloudflare/assets/session-renew.html"] = (
            b"const auth=initializeApp(/*SIPAPI_FIREBASE_CONFIG_BEGIN*/"
            b"{projectId:'si-papigizi'}/*SIPAPI_FIREBASE_CONFIG_END*/);\\n"
        )
        auth_before = self.old_files["cloudflare/src/auth.js"]
        old_import = b"import { Problem } from './errors.js';"
        new_import = old_import + b"\nimport {firebaseWebConfig} from './firebase-web-config.js';"
        config_block = b"function config(env){\n  if(env.FIREBASE_PROJECT_ID!=='si-papigizi')throw new Problem(503,'Firebase belum siap.');\n}\n"
        self.new_files["cloudflare/src/auth.js"] = (
            auth_before.replace(old_import, new_import, 1)
            .replace(config_block, b"", 1)
            .replace(b"  config(env);", b"  firebaseWebConfig(env);", 1)
        )

    def reject(self, edit):
        modified = copy.deepcopy(self.allowed)
        edit(modified)
        with self.assertRaises(ValueError):
            guard.verify_config_boundary(self.before, raw(modified))

    def test_unchanged_baseline(self):
        guard.verify_config_boundary(self.before, self.before)

    def test_exact_transition(self):
        guard.verify_config_boundary(self.before, raw(self.allowed))

    def test_exact_transition_formatting_only_different(self):
        guard.verify_config_boundary(self.before, json.dumps(self.allowed, sort_keys=True).encode())

    def test_retained_approved_config(self):
        after = raw(self.allowed)
        guard.verify_config_boundary(after, after)

    def test_monitoring_activation_only(self):
        before = raw(self.allowed)
        active = copy.deepcopy(self.allowed)
        active["vars"][guard.ACTIVATION_FLAG] = "true"
        with patch.object(guard, "ACTIVATION_BASE_SHA256",
                          hashlib.sha256(before).hexdigest()):
            guard.verify_config_boundary(before, raw(active))
            for key, value in (("DIAGNOSIS_HISTORY_ENABLED", "true"),
                               ("DIAGNOSIS_HISTORY_PRODUCTION_ENABLED", "true"),
                               ("APP_ORIGIN", "https://staging.example"),
                               (guard.ACTIVATION_FLAG, True)):
                bad = copy.deepcopy(active)
                bad["vars"][key] = value
                with self.subTest(key=key), self.assertRaises(ValueError):
                    guard.verify_config_boundary(before, raw(bad))
        with self.assertRaises(ValueError):
            guard.verify_config_boundary(before, raw(active))

    def test_history_activation_only(self):
        before = raw(self.allowed)
        active = copy.deepcopy(self.allowed)
        for flag in guard.HISTORY_FLAGS:
            active["vars"][flag] = "true"
        with patch.object(guard, "HISTORY_BASE_SHA256",
                          hashlib.sha256(before).hexdigest()):
            guard.verify_config_boundary(before, raw(active))
            for key, value in ((guard.HISTORY_FLAGS[0], "false"),
                               (guard.HISTORY_FLAGS[1], True),
                               ("APP_ORIGIN", "https://staging.example")):
                bad = copy.deepcopy(active)
                bad["vars"][key] = value
                with self.subTest(key=key), self.assertRaises(ValueError):
                    guard.verify_config_boundary(before, raw(bad))
        with self.assertRaises(ValueError):
            guard.verify_config_boundary(before, raw(active))

    def test_wrong_baseline(self):
        with self.assertRaises(ValueError):
            guard.verify_config_boundary(self.before + b" ", raw(self.allowed))

    def test_no_reverse_or_reuse(self):
        with self.assertRaises(ValueError):
            guard.verify_config_boundary(raw(self.allowed), self.before)
        modified = copy.deepcopy(self.allowed)
        modified["vars"][guard.HELD_FLAGS[0]] = "true"
        with self.assertRaises(ValueError):
            guard.verify_config_boundary(raw(self.allowed), raw(modified))

    def test_wrong_uuid_staging_or_mealplan(self):
        for other in ("81b34546-14b1-40ce-97fc-af7bb8b048d6",
                      self.base["d1_databases"][0]["database_id"],
                      "00000000-0000-0000-0000-000000000000"):
            with self.subTest(other=other):
                self.reject(lambda c: c["d1_databases"][1].update(database_id=other))

    def test_wrong_name_or_binding(self):
        self.reject(lambda c: c["d1_databases"][1].update(database_name="si-papi-diagnosis-staging"))
        self.reject(lambda c: c["d1_databases"][1].update(binding="OTHER_DB"))

    def test_no_extra_binding_or_metadata(self):
        self.reject(lambda c: c["d1_databases"].append(dict(guard.APPROVED_DIAGNOSIS)))
        self.reject(lambda c: c["d1_databases"][1].update(preview_database_id="other"))
        self.reject(lambda c: c["d1_databases"].pop(1))

    def test_existing_mealplan_immutable(self):
        self.reject(lambda c: c["d1_databases"][0].update(database_id="other"))
        self.reject(lambda c: c["d1_databases"].pop(0))

    def test_all_held_flags_cannot_activate_or_disappear(self):
        for flag in guard.HELD_FLAGS:
            for value in ("true", True, False, 0):
                with self.subTest(flag=flag, value=value):
                    self.reject(lambda c: c["vars"].update({flag: value}))
            with self.subTest(flag=flag, missing=True):
                self.reject(lambda c: c["vars"].pop(flag))

    def test_no_other_var_changes(self):
        for flag, value in (
            ("APP_ORIGIN", "https://staging.example"),
            ("FIREBASE_PROJECT_ID", "staging"),
            ("FIREBASE_WEB_API_KEY", "other"),
            ("PWA_ENABLED", "false"),
            ("MEALPLAN_BETA", "false"),
            ("UAT_OFFLINE_ENABLED", "true"),
            ("UAT_UI_SETTINGS", "true"),
        ):
            with self.subTest(flag=flag):
                self.reject(lambda c: c["vars"].update({flag: value}))

    def test_no_worker_routes_assets_or_do_changes(self):
        for edit in (
            lambda c: c.update(name="other-worker"),
            lambda c: c.update(routes=[{"pattern": "example.org"}]),
            lambda c: c.update(env={"staging": {}}),
            lambda c: c["assets"].update(run_worker_first=False),
            lambda c: c["durable_objects"]["bindings"][0].update(script_name="other"),
            lambda c: c["migrations"].append({"tag": "new"}),
            lambda c: c.update(keep_vars=False),
        ):
            with self.subTest(edit=edit):
                self.reject(edit)

    def test_type_confusion_rejected(self):
        for key, value in (("workers_dev", 1), ("preview_urls", 0), ("keep_vars", 1.0)):
            with self.subTest(key=key):
                self.reject(lambda c: c.update({key: value}))

    def test_duplicate_keys_and_nonfinite_rejected(self):
        candidate = raw(self.allowed)
        for invalid in (
            candidate.replace(b'"workers_dev": true', b'"workers_dev": false, "workers_dev": true'),
            candidate.replace(b'"DIAGNOSIS_HISTORY_ENABLED": "false"',
                              b'"DIAGNOSIS_HISTORY_ENABLED": "true", "DIAGNOSIS_HISTORY_ENABLED": "false"'),
            candidate.replace(b'"preview_urls": false', b'"preview_urls": NaN'),
            b'[]',
        ):
            with self.subTest(invalid=True), self.assertRaises(ValueError):
                guard.verify_config_boundary(self.before, invalid)

    def test_approved_transition_with_unchanged_other_protections(self):
        guard.verify_boundaries(self.old_files.__getitem__, self.new_files.__getitem__)
        guard.verify_production_identity(read_file=lambda ref, p: self.new_files[p])

    def test_all_other_protected_files_unchanged(self):
        for path in guard.PROTECTED:
            if path != guard.WRANGLER:
                modified = dict(self.new_files)
                modified[path] += b"changed"
                with self.subTest(path=path), self.assertRaises(ValueError):
                    guard.verify_boundaries(self.old_files.__getitem__, modified.__getitem__)

    def test_portal_firebase_block_protected(self):
        modified = dict(self.new_files)
        modified[guard.PORTAL] = self.portal.replace(b"si-papigizi", b"other")
        with self.assertRaises(ValueError):
            guard.verify_boundaries(self.old_files.__getitem__, modified.__getitem__)

    def test_identity_only_rejects_wrong_binding(self):
        modified = copy.deepcopy(self.allowed)
        modified["d1_databases"][1]["database_id"] = "other"
        files = dict(self.new_files, **{guard.WRANGLER: raw(modified)})
        with self.assertRaises(ValueError):
            guard.verify_production_identity(read_file=lambda ref, p: files[p])

    def test_identity_only_rejects_duplicate_or_alias(self):
        modified = copy.deepcopy(self.allowed)
        modified["d1_databases"].append(dict(guard.APPROVED_DIAGNOSIS, binding="ALIAS"))
        files = dict(self.new_files, **{guard.WRANGLER: raw(modified)})
        with self.assertRaises(ValueError):
            guard.verify_production_identity(read_file=lambda ref, p: files[p])


if __name__ == "__main__":
    unittest.main(verbosity=2)
