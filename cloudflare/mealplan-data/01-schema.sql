-- Staging only. All new tables. No changes to existing SI-PAPI data.
CREATE TABLE IF NOT EXISTS mp147_acl(uid TEXT PRIMARY KEY, permissions TEXT NOT NULL CHECK(json_valid(permissions)), revision TEXT NOT NULL, actor TEXT NOT NULL, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS mp147_state(scope TEXT NOT NULL, group_key TEXT NOT NULL, data TEXT NOT NULL CHECK(json_valid(data)), revision TEXT NOT NULL, actor TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY(scope,group_key));
CREATE TABLE IF NOT EXISTS mp147_catalog(code TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data)));
CREATE TABLE IF NOT EXISTS mp147_food(code TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data)), revision TEXT NOT NULL, actor TEXT NOT NULL, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS mp147_audit(id INTEGER PRIMARY KEY AUTOINCREMENT, scope TEXT NOT NULL, group_key TEXT NOT NULL, revision TEXT NOT NULL, actor TEXT NOT NULL, at TEXT NOT NULL, data TEXT NOT NULL CHECK(json_valid(data)));
CREATE INDEX IF NOT EXISTS mp147_audit_scope ON mp147_audit(scope,group_key,id DESC);
CREATE TABLE IF NOT EXISTS mp147_archive(id TEXT PRIMARY KEY, uid TEXT NOT NULL, at TEXT NOT NULL, title TEXT NOT NULL, data TEXT NOT NULL CHECK(json_valid(data)));
CREATE INDEX IF NOT EXISTS mp147_archive_owner ON mp147_archive(uid,at DESC);
CREATE TRIGGER IF NOT EXISTS mp147_state_insert AFTER INSERT ON mp147_state BEGIN INSERT INTO mp147_audit(scope,group_key,revision,actor,at,data) VALUES(NEW.scope,NEW.group_key,NEW.revision,NEW.actor,NEW.at,NEW.data); END;
CREATE TRIGGER IF NOT EXISTS mp147_state_update AFTER UPDATE ON mp147_state BEGIN INSERT INTO mp147_audit(scope,group_key,revision,actor,at,data) VALUES(NEW.scope,NEW.group_key,NEW.revision,NEW.actor,NEW.at,NEW.data); END;
CREATE TRIGGER IF NOT EXISTS mp147_food_insert AFTER INSERT ON mp147_food BEGIN INSERT INTO mp147_audit(scope,group_key,revision,actor,at,data) VALUES('food',NEW.code,NEW.revision,NEW.actor,NEW.at,NEW.data); END;
CREATE TRIGGER IF NOT EXISTS mp147_food_update AFTER UPDATE ON mp147_food BEGIN INSERT INTO mp147_audit(scope,group_key,revision,actor,at,data) VALUES('food',NEW.code,NEW.revision,NEW.actor,NEW.at,NEW.data); END;
CREATE TRIGGER IF NOT EXISTS mp147_acl_insert AFTER INSERT ON mp147_acl BEGIN INSERT INTO mp147_audit(scope,group_key,revision,actor,at,data) VALUES('acl',NEW.uid,NEW.revision,NEW.actor,NEW.at,NEW.permissions); END;
CREATE TRIGGER IF NOT EXISTS mp147_acl_update AFTER UPDATE ON mp147_acl BEGIN INSERT INTO mp147_audit(scope,group_key,revision,actor,at,data) VALUES('acl',NEW.uid,NEW.revision,NEW.actor,NEW.at,NEW.permissions); END;
INSERT OR IGNORE INTO mp147_state(scope,group_key,data,revision,actor,at) VALUES('master','food','{}','seed','system','2026-12-19T00:00:00Z'),('master','cost','false','seed','system','2026-12-19T00:00:00Z');
CREATE TABLE IF NOT EXISTS mp147_review(audit_id INTEGER NOT NULL, reviewer TEXT NOT NULL, at TEXT NOT NULL, decision TEXT NOT NULL CHECK(decision IN ('ditinjau','perlu_koreksi')), note TEXT NOT NULL, PRIMARY KEY(audit_id,reviewer), FOREIGN KEY(audit_id) REFERENCES mp147_audit(id));
