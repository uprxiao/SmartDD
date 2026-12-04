-- Research-only minimum M17 host contract. NOT product schema or executable engine.
CREATE TABLE m17c_workflow(id TEXT PRIMARY KEY,current_revision INTEGER NOT NULL,available INTEGER NOT NULL DEFAULT 1 CHECK(available IN(0,1)));
CREATE TABLE m17c_workflow_rev(id TEXT NOT NULL REFERENCES m17c_workflow(id),revision INTEGER NOT NULL,definition_json TEXT NOT NULL,digest TEXT NOT NULL,PRIMARY KEY(id,revision));
CREATE TABLE m17c_team(id TEXT PRIMARY KEY,current_revision INTEGER NOT NULL,available INTEGER NOT NULL DEFAULT 1 CHECK(available IN(0,1)));
CREATE TABLE m17c_team_rev(id TEXT NOT NULL REFERENCES m17c_team(id),revision INTEGER NOT NULL,roles_json TEXT NOT NULL,digest TEXT NOT NULL,PRIMARY KEY(id,revision));
CREATE TABLE m17c_profile_current(id TEXT PRIMARY KEY REFERENCES ai_profiles(id),revision INTEGER NOT NULL,model TEXT NOT NULL,driver TEXT NOT NULL,effort TEXT NOT NULL,available INTEGER NOT NULL CHECK(available IN(0,1)));
CREATE TABLE m17c_skill_revision(id TEXT NOT NULL REFERENCES capability_registry(id),revision INTEGER NOT NULL,digest TEXT NOT NULL,PRIMARY KEY(id,revision));
CREATE TABLE m17c_skill_current(id TEXT PRIMARY KEY REFERENCES capability_registry(id),revision INTEGER NOT NULL,available INTEGER NOT NULL CHECK(available IN(0,1)),FOREIGN KEY(id,revision) REFERENCES m17c_skill_revision(id,revision));
CREATE TABLE m17c_launch_grant(
 origin_kind TEXT NOT NULL CHECK(origin_kind IN('manual','bot')),origin_id TEXT NOT NULL,project_id TEXT NOT NULL REFERENCES projects(id),workflow_id TEXT NOT NULL,workflow_revision INTEGER NOT NULL,team_id TEXT NOT NULL,team_revision INTEGER NOT NULL,allowed_skills_json TEXT NOT NULL,authority TEXT NOT NULL CHECK(authority='fixture-confirmed-user'),active INTEGER NOT NULL CHECK(active IN(0,1)),
 PRIMARY KEY(origin_kind,origin_id,project_id,workflow_id,workflow_revision,team_id,team_revision),
 FOREIGN KEY(workflow_id,workflow_revision) REFERENCES m17c_workflow_rev(id,revision),FOREIGN KEY(team_id,team_revision) REFERENCES m17c_team_rev(id,revision)
);
CREATE TABLE m17c_run(
 id TEXT PRIMARY KEY,origin_kind TEXT NOT NULL CHECK(origin_kind IN('manual','bot')),origin_id TEXT NOT NULL,client_request_id TEXT NOT NULL,input_digest TEXT NOT NULL,
 workflow_id TEXT NOT NULL,workflow_revision INTEGER NOT NULL,team_id TEXT NOT NULL,team_revision INTEGER NOT NULL,project_id TEXT NOT NULL REFERENCES projects(id),
 frozen_snapshot_json TEXT NOT NULL,frozen_snapshot_digest TEXT NOT NULL,
 UNIQUE(origin_kind,origin_id,client_request_id),
 FOREIGN KEY(workflow_id,workflow_revision) REFERENCES m17c_workflow_rev(id,revision),FOREIGN KEY(team_id,team_revision) REFERENCES m17c_team_rev(id,revision)
);
CREATE TABLE m17c_host_operation(
 operation_id TEXT PRIMARY KEY,run_id TEXT UNIQUE NOT NULL REFERENCES m17c_run(id),
 status TEXT NOT NULL CHECK(status IN('accepted','dispatching','running','unknown','completed','failed','canceled')),
 claim_count INTEGER NOT NULL DEFAULT 0 CHECK(claim_count BETWEEN 0 AND 1)
);
CREATE TABLE m17c_receipt(
 receipt_id TEXT PRIMARY KEY,operation_id TEXT NOT NULL REFERENCES m17c_host_operation(operation_id),payload_digest TEXT NOT NULL,status TEXT NOT NULL
);
CREATE TRIGGER m17c_workflow_rev_no_update BEFORE UPDATE ON m17c_workflow_rev BEGIN SELECT RAISE(ABORT,'immutable workflow revision'); END;
CREATE TRIGGER m17c_workflow_rev_no_delete BEFORE DELETE ON m17c_workflow_rev BEGIN SELECT RAISE(ABORT,'immutable workflow revision'); END;
CREATE TRIGGER m17c_team_rev_no_update BEFORE UPDATE ON m17c_team_rev BEGIN SELECT RAISE(ABORT,'immutable team revision'); END;
CREATE TRIGGER m17c_team_rev_no_delete BEFORE DELETE ON m17c_team_rev BEGIN SELECT RAISE(ABORT,'immutable team revision'); END;
CREATE TRIGGER m17c_run_no_update BEFORE UPDATE ON m17c_run BEGIN SELECT RAISE(ABORT,'immutable run input'); END;
CREATE TRIGGER m17c_run_no_delete BEFORE DELETE ON m17c_run BEGIN SELECT RAISE(ABORT,'preserve run history'); END;
