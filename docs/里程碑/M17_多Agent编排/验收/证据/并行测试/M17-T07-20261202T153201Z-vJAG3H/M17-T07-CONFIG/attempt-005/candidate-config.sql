-- Isolated research-only candidate. This is NOT a production migration/tag.
CREATE TABLE r5_roles (
 id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN(0,1))
);
--> statement-breakpoint
CREATE TABLE r5_role_revisions (
 id TEXT PRIMARY KEY, role_id TEXT NOT NULL REFERENCES r5_roles(id) ON DELETE RESTRICT, seq INTEGER NOT NULL CHECK(seq>=1),
 content TEXT NOT NULL CHECK(json_valid(content)), content_hash TEXT NOT NULL CHECK(length(content_hash)=64),
 UNIQUE(role_id,seq), UNIQUE(role_id,id)
);
--> statement-breakpoint
CREATE TRIGGER r5_role_rev_immutable BEFORE UPDATE ON r5_role_revisions BEGIN SELECT RAISE(ABORT,'immutable role revision'); END;
--> statement-breakpoint
CREATE TABLE r5_teams (
 id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN(0,1)), revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1)
);
--> statement-breakpoint
CREATE TABLE r5_members (
 id TEXT PRIMARY KEY, team_id TEXT NOT NULL REFERENCES r5_teams(id) ON DELETE RESTRICT, name TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN(0,1)), UNIQUE(team_id,id), UNIQUE(team_id,name)
);
--> statement-breakpoint
CREATE TABLE r5_member_revisions (
 id TEXT PRIMARY KEY, member_id TEXT NOT NULL REFERENCES r5_members(id) ON DELETE RESTRICT, seq INTEGER NOT NULL CHECK(seq>=1),
 profile_id TEXT NOT NULL REFERENCES ai_profiles(id) ON DELETE RESTRICT, model TEXT NOT NULL, effort TEXT NOT NULL CHECK(effort IN('low','medium','high')),
 content TEXT NOT NULL CHECK(json_valid(content)), content_hash TEXT NOT NULL CHECK(length(content_hash)=64),
 UNIQUE(member_id,seq), UNIQUE(member_id,id)
);
--> statement-breakpoint
CREATE TRIGGER r5_member_rev_immutable BEFORE UPDATE ON r5_member_revisions BEGIN SELECT RAISE(ABORT,'immutable member revision'); END;
--> statement-breakpoint
CREATE TABLE r5_role_assignments (
 team_id TEXT NOT NULL REFERENCES r5_teams(id) ON DELETE RESTRICT, role_id TEXT NOT NULL REFERENCES r5_roles(id) ON DELETE RESTRICT,
 member_id TEXT NOT NULL, is_default INTEGER NOT NULL CHECK(is_default IN(0,1)), PRIMARY KEY(team_id,role_id,member_id),
 FOREIGN KEY(team_id,member_id) REFERENCES r5_members(team_id,id) ON DELETE RESTRICT
);
--> statement-breakpoint
CREATE UNIQUE INDEX r5_one_role_default ON r5_role_assignments(team_id,role_id) WHERE is_default=1;
--> statement-breakpoint
CREATE TABLE r5_definitions (
 id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, source TEXT NOT NULL CHECK(source IN('official','custom')), enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN(0,1)),
 copied_from_revision TEXT REFERENCES r5_definition_revisions(id) ON DELETE RESTRICT
);
--> statement-breakpoint
CREATE TABLE r5_definition_revisions (
 id TEXT PRIMARY KEY, definition_id TEXT NOT NULL REFERENCES r5_definitions(id) ON DELETE RESTRICT, seq INTEGER NOT NULL CHECK(seq>=1),
 graph TEXT NOT NULL CHECK(json_valid(graph)), graph_hash TEXT NOT NULL CHECK(length(graph_hash)=64),
 UNIQUE(definition_id,seq), UNIQUE(definition_id,id)
);
--> statement-breakpoint
CREATE TRIGGER r5_official_readonly_update BEFORE UPDATE ON r5_definitions WHEN OLD.source='official' OR NEW.source!=OLD.source BEGIN SELECT RAISE(ABORT,'immutable official/source'); END;
--> statement-breakpoint
CREATE TRIGGER r5_official_readonly_delete BEFORE DELETE ON r5_definitions WHEN OLD.source='official' BEGIN SELECT RAISE(ABORT,'immutable official definition'); END;
--> statement-breakpoint
CREATE TRIGGER r5_official_revision_once BEFORE INSERT ON r5_definition_revisions WHEN (SELECT source FROM r5_definitions WHERE id=NEW.definition_id)='official' AND EXISTS(SELECT 1 FROM r5_definition_revisions WHERE definition_id=NEW.definition_id) BEGIN SELECT RAISE(ABORT,'immutable official revision'); END;
--> statement-breakpoint
CREATE TRIGGER r5_rev_immutable BEFORE UPDATE ON r5_definition_revisions BEGIN SELECT RAISE(ABORT,'immutable workflow revision'); END;
--> statement-breakpoint
CREATE TRIGGER r5_official_revision_delete BEFORE DELETE ON r5_definition_revisions WHEN (SELECT source FROM r5_definitions WHERE id=OLD.definition_id)='official' BEGIN SELECT RAISE(ABORT,'immutable official revision'); END;
--> statement-breakpoint
-- Explicit candidate policy for mandatory project skills, keyed to real project and registry rows.
CREATE TABLE r5_project_skill_policy (
 project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE RESTRICT, skill_id TEXT NOT NULL REFERENCES capability_registry(id) ON DELETE RESTRICT,
 PRIMARY KEY(project_id,skill_id)
);
--> statement-breakpoint
CREATE TABLE r5_skill_refs (
 owner_type TEXT NOT NULL CHECK(owner_type IN('role-revision','member-revision','definition-revision')),
 role_rev_id TEXT REFERENCES r5_role_revisions(id) ON DELETE CASCADE,
 member_rev_id TEXT REFERENCES r5_member_revisions(id) ON DELETE CASCADE,
 definition_rev_id TEXT REFERENCES r5_definition_revisions(id) ON DELETE CASCADE,
 skill_id TEXT NOT NULL REFERENCES capability_registry(id) ON DELETE RESTRICT,
 CHECK((owner_type='role-revision' AND role_rev_id IS NOT NULL AND member_rev_id IS NULL AND definition_rev_id IS NULL) OR (owner_type='member-revision' AND role_rev_id IS NULL AND member_rev_id IS NOT NULL AND definition_rev_id IS NULL) OR (owner_type='definition-revision' AND role_rev_id IS NULL AND member_rev_id IS NULL AND definition_rev_id IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX r5_role_skill_unique ON r5_skill_refs(role_rev_id,skill_id) WHERE role_rev_id IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX r5_member_skill_unique ON r5_skill_refs(member_rev_id,skill_id) WHERE member_rev_id IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX r5_def_skill_unique ON r5_skill_refs(definition_rev_id,skill_id) WHERE definition_rev_id IS NOT NULL;
--> statement-breakpoint
CREATE TRIGGER r5_skill_refs_immutable BEFORE UPDATE ON r5_skill_refs BEGIN SELECT RAISE(ABORT,'immutable saved skill ref'); END;
--> statement-breakpoint
CREATE TABLE r5_runs (
 id TEXT PRIMARY KEY, definition_id TEXT NOT NULL, definition_revision TEXT NOT NULL, team_id TEXT NOT NULL REFERENCES r5_teams(id) ON DELETE RESTRICT,
 project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE RESTRICT, team_revision INTEGER NOT NULL, snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),
 snapshot_hash TEXT NOT NULL CHECK(length(snapshot_hash)=64), state TEXT NOT NULL CHECK(state IN('accepted','running','unknown','completed','failed')),
 FOREIGN KEY(definition_id,definition_revision) REFERENCES r5_definition_revisions(definition_id,id) ON DELETE RESTRICT
);
--> statement-breakpoint
CREATE TRIGGER r5_run_snapshot_immutable BEFORE UPDATE OF definition_id,definition_revision,team_id,project_id,team_revision,snapshot,snapshot_hash ON r5_runs BEGIN SELECT RAISE(ABORT,'immutable run snapshot'); END;
--> statement-breakpoint
CREATE TABLE r5_run_bindings (
 run_id TEXT NOT NULL REFERENCES r5_runs(id) ON DELETE RESTRICT, node_slot TEXT NOT NULL, role_id TEXT NOT NULL, role_revision TEXT NOT NULL,
 member_id TEXT NOT NULL, member_revision TEXT NOT NULL, binding_json TEXT NOT NULL CHECK(json_valid(binding_json)),
 binding_hash TEXT NOT NULL CHECK(length(binding_hash)=64), PRIMARY KEY(run_id,node_slot),
 FOREIGN KEY(role_id,role_revision) REFERENCES r5_role_revisions(role_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(member_id,member_revision) REFERENCES r5_member_revisions(member_id,id) ON DELETE RESTRICT
);
--> statement-breakpoint
CREATE TRIGGER r5_binding_immutable BEFORE UPDATE ON r5_run_bindings BEGIN SELECT RAISE(ABORT,'immutable run binding'); END;
--> statement-breakpoint
CREATE TABLE r5_run_receipts (
 operation_key TEXT PRIMARY KEY, request_hash TEXT NOT NULL CHECK(length(request_hash)=64),
 run_id TEXT NOT NULL UNIQUE REFERENCES r5_runs(id) ON DELETE RESTRICT, receipt_json TEXT NOT NULL CHECK(json_valid(receipt_json))
);
--> statement-breakpoint
CREATE TRIGGER r5_receipt_immutable BEFORE UPDATE ON r5_run_receipts BEGIN SELECT RAISE(ABORT,'immutable receipt'); END;
--> statement-breakpoint
-- Synthetic availability/access receipts for this candidate preflight. Not real model attestations.
CREATE TABLE r5_profile_proof (
 profile_id TEXT NOT NULL REFERENCES ai_profiles(id) ON DELETE RESTRICT, model TEXT NOT NULL, proof_revision INTEGER NOT NULL,
 available INTEGER NOT NULL CHECK(available IN(0,1)), read_only_proven INTEGER NOT NULL CHECK(read_only_proven IN(0,1)),
 physical_identity TEXT, PRIMARY KEY(profile_id,model)
);

--> statement-breakpoint
CREATE TRIGGER r5_run_delete_protected BEFORE DELETE ON r5_runs BEGIN SELECT RAISE(ABORT,'immutable historical run'); END;
--> statement-breakpoint
CREATE TRIGGER r5_binding_delete_protected BEFORE DELETE ON r5_run_bindings BEGIN SELECT RAISE(ABORT,'immutable historical binding'); END;
--> statement-breakpoint
CREATE TRIGGER r5_receipt_delete_protected BEFORE DELETE ON r5_run_receipts BEGIN SELECT RAISE(ABORT,'immutable historical receipt'); END;

--> statement-breakpoint
CREATE TRIGGER r5_skill_ref_unlink_protected BEFORE DELETE ON r5_skill_refs WHEN
 (OLD.role_rev_id IS NOT NULL AND EXISTS(SELECT 1 FROM r5_role_revisions WHERE id=OLD.role_rev_id)) OR
 (OLD.member_rev_id IS NOT NULL AND EXISTS(SELECT 1 FROM r5_member_revisions WHERE id=OLD.member_rev_id)) OR
 (OLD.definition_rev_id IS NOT NULL AND EXISTS(SELECT 1 FROM r5_definition_revisions WHERE id=OLD.definition_rev_id))
 BEGIN SELECT RAISE(ABORT,'immutable saved skill ref'); END;
