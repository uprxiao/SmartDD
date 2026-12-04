-- Isolated candidate extension only; not a product migration/tag assignment.
CREATE TABLE r3_m17_definitions (
 definition_id TEXT PRIMARY KEY NOT NULL,
 label TEXT NOT NULL,
 archived_at TEXT
);
--> statement-breakpoint
CREATE TABLE r3_m17_revisions (
 revision_id TEXT PRIMARY KEY NOT NULL,
 definition_id TEXT NOT NULL REFERENCES r3_m17_definitions(definition_id) ON DELETE RESTRICT,
 ordinal INTEGER NOT NULL CHECK(ordinal >= 1),
 snapshot_json TEXT NOT NULL CHECK(json_valid(snapshot_json)),
 snapshot_hash TEXT NOT NULL CHECK(length(snapshot_hash)=64),
 UNIQUE(definition_id,ordinal)
);
--> statement-breakpoint
CREATE TRIGGER r3_m17_revision_immutable BEFORE UPDATE ON r3_m17_revisions
BEGIN SELECT RAISE(ABORT,'immutable workflow revision'); END;
--> statement-breakpoint
CREATE TABLE r3_m17_runs (
 run_id TEXT PRIMARY KEY NOT NULL,
 revision_id TEXT NOT NULL REFERENCES r3_m17_revisions(revision_id) ON DELETE RESTRICT,
 status TEXT NOT NULL CHECK(status IN ('queued','running','unknown','completed','failed','canceled')),
 execution_ref TEXT,
 profile_snapshot_json TEXT NOT NULL CHECK(json_valid(profile_snapshot_json)),
 created_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TRIGGER r3_m17_run_revision_immutable BEFORE UPDATE OF revision_id,profile_snapshot_json ON r3_m17_runs
BEGIN SELECT RAISE(ABORT,'immutable workflow run snapshot'); END;
--> statement-breakpoint
CREATE TABLE r3_m17_receipts (
 receipt_id TEXT PRIMARY KEY NOT NULL,
 run_id TEXT NOT NULL REFERENCES r3_m17_runs(run_id) ON DELETE RESTRICT,
 operation_key TEXT NOT NULL,
 input_hash TEXT NOT NULL CHECK(length(input_hash)=64),
 status TEXT NOT NULL CHECK(status IN ('accepted','unknown','terminal')),
 UNIQUE(run_id,operation_key)
);
