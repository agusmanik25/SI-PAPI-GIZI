-- REVIEW ONLY: initialize exclusively on a NEW EMPTY si-papi-diagnosis-prod D1
-- after explicit approval and independent identity, inventory and binding verification.
-- Never run on staging, MEALPLAN_DB or an existing database.
CREATE TABLE IF NOT EXISTS diagnosis_history_meta_v1 (
  id INTEGER PRIMARY KEY CHECK (id=1),
  scope TEXT NOT NULL CHECK (scope IN ('staging','production'))
);
INSERT OR IGNORE INTO diagnosis_history_meta_v1 (id,scope) VALUES (1,'production');
CREATE TABLE IF NOT EXISTS diagnosis_history_v1 (
  actor_key TEXT NOT NULL CHECK(length(actor_key)=64),
  module TEXT NOT NULL CHECK(module IN ('dewasa','anak')),
  problem_code TEXT NOT NULL CHECK(length(problem_code) BETWEEN 1 AND 32),
  kind TEXT NOT NULL CHECK(kind IN ('problem','etiology','evaluation')),
  value TEXT NOT NULL CHECK(length(value) BETWEEN 1 AND 100),
  uses INTEGER NOT NULL DEFAULT 1 CHECK(uses>=1),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(actor_key,module,problem_code,kind,value),
  CHECK(kind<>'problem' OR value=problem_code)
);
CREATE INDEX IF NOT EXISTS diagnosis_history_rank_v1
  ON diagnosis_history_v1(actor_key,module,kind,uses DESC,updated_at DESC,problem_code,value);
