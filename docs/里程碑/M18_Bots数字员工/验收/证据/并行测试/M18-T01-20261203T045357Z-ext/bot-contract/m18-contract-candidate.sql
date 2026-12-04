-- Research-only additive candidate. Bot identities and references, NOT workflow engine.
CREATE TABLE m18c_template(id TEXT PRIMARY KEY,current_revision INTEGER NOT NULL);
CREATE TABLE m18c_template_rev(id TEXT NOT NULL REFERENCES m18c_template(id),revision INTEGER NOT NULL,seed_json TEXT NOT NULL,digest TEXT NOT NULL,PRIMARY KEY(id,revision));
CREATE TABLE m18c_bot(id TEXT PRIMARY KEY,current_revision INTEGER NOT NULL,enabled INTEGER NOT NULL CHECK(enabled IN(0,1)),archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN(0,1)));
CREATE TABLE m18c_bot_rev(
 bot_id TEXT NOT NULL REFERENCES m18c_bot(id),revision INTEGER NOT NULL,template_id TEXT,template_revision INTEGER,
 identity_json TEXT NOT NULL,chat_profile_id TEXT NOT NULL REFERENCES ai_profiles(id),chat_profile_revision INTEGER NOT NULL,
 sealed INTEGER NOT NULL DEFAULT 0 CHECK(sealed IN(0,1)),PRIMARY KEY(bot_id,revision),
 FOREIGN KEY(template_id,template_revision) REFERENCES m18c_template_rev(id,revision),
 CHECK ((template_id IS NULL AND template_revision IS NULL) OR (template_id IS NOT NULL AND template_revision IS NOT NULL))
);
CREATE TABLE m18c_binding(
 bot_id TEXT NOT NULL,bot_revision INTEGER NOT NULL,binding_id TEXT NOT NULL,workflow_id TEXT NOT NULL,workflow_revision INTEGER NOT NULL,team_id TEXT NOT NULL,team_revision INTEGER NOT NULL,
 PRIMARY KEY(bot_id,bot_revision,binding_id),FOREIGN KEY(bot_id,bot_revision) REFERENCES m18c_bot_rev(bot_id,revision),
 FOREIGN KEY(workflow_id,workflow_revision) REFERENCES m17c_workflow_rev(id,revision),FOREIGN KEY(team_id,team_revision) REFERENCES m17c_team_rev(id,revision)
);
CREATE TABLE m18c_project_scope(
 bot_id TEXT NOT NULL,bot_revision INTEGER NOT NULL,project_id TEXT NOT NULL REFERENCES projects(id),
 PRIMARY KEY(bot_id,bot_revision,project_id),FOREIGN KEY(bot_id,bot_revision) REFERENCES m18c_bot_rev(bot_id,revision)
);
CREATE TABLE m18c_skill_scope(
 bot_id TEXT NOT NULL,bot_revision INTEGER NOT NULL,skill_id TEXT NOT NULL,skill_revision INTEGER NOT NULL,
 PRIMARY KEY(bot_id,bot_revision,skill_id,skill_revision),FOREIGN KEY(bot_id,bot_revision) REFERENCES m18c_bot_rev(bot_id,revision),FOREIGN KEY(skill_id,skill_revision) REFERENCES m17c_skill_revision(id,revision)
);
CREATE TABLE m18c_run_ref(
 run_id TEXT PRIMARY KEY REFERENCES m17c_run(id),bot_id TEXT NOT NULL,bot_revision INTEGER NOT NULL,binding_id TEXT NOT NULL,
 FOREIGN KEY(bot_id,bot_revision,binding_id) REFERENCES m18c_binding(bot_id,bot_revision,binding_id)
);
CREATE TABLE m18c_memory(
 bot_id TEXT NOT NULL REFERENCES m18c_bot(id),note_id TEXT NOT NULL,note_revision INTEGER NOT NULL,note TEXT NOT NULL,
 PRIMARY KEY(bot_id,note_id,note_revision)
);
CREATE TRIGGER m18c_template_rev_no_update BEFORE UPDATE ON m18c_template_rev BEGIN SELECT RAISE(ABORT,'immutable template revision'); END;
CREATE TRIGGER m18c_template_rev_no_delete BEFORE DELETE ON m18c_template_rev BEGIN SELECT RAISE(ABORT,'immutable template revision'); END;
CREATE TRIGGER m18c_bot_rev_only_seal BEFORE UPDATE ON m18c_bot_rev
WHEN OLD.sealed=1 OR NEW.sealed<>1 OR OLD.bot_id<>NEW.bot_id OR OLD.revision<>NEW.revision OR OLD.template_id IS NOT NEW.template_id OR OLD.template_revision IS NOT NEW.template_revision OR OLD.identity_json<>NEW.identity_json OR OLD.chat_profile_id<>NEW.chat_profile_id OR OLD.chat_profile_revision<>NEW.chat_profile_revision
BEGIN SELECT RAISE(ABORT,'immutable bot revision'); END;
CREATE TRIGGER m18c_bot_rev_no_delete BEFORE DELETE ON m18c_bot_rev BEGIN SELECT RAISE(ABORT,'preserve bot revision'); END;
CREATE TRIGGER m18c_binding_insert_only_draft BEFORE INSERT ON m18c_binding
WHEN COALESCE((SELECT sealed FROM m18c_bot_rev WHERE bot_id=NEW.bot_id AND revision=NEW.bot_revision),1)<>0
BEGIN SELECT RAISE(ABORT,'sealed bot binding'); END;
CREATE TRIGGER m18c_binding_no_update BEFORE UPDATE ON m18c_binding BEGIN SELECT RAISE(ABORT,'immutable binding'); END;
CREATE TRIGGER m18c_binding_no_delete BEFORE DELETE ON m18c_binding BEGIN SELECT RAISE(ABORT,'preserve binding'); END;
CREATE TRIGGER m18c_project_insert_only_draft BEFORE INSERT ON m18c_project_scope
WHEN COALESCE((SELECT sealed FROM m18c_bot_rev WHERE bot_id=NEW.bot_id AND revision=NEW.bot_revision),1)<>0
BEGIN SELECT RAISE(ABORT,'sealed project scope'); END;
CREATE TRIGGER m18c_project_scope_no_update BEFORE UPDATE ON m18c_project_scope BEGIN SELECT RAISE(ABORT,'immutable scope'); END;
CREATE TRIGGER m18c_project_scope_no_delete BEFORE DELETE ON m18c_project_scope BEGIN SELECT RAISE(ABORT,'preserve scope'); END;
CREATE TRIGGER m18c_skill_insert_only_draft BEFORE INSERT ON m18c_skill_scope
WHEN COALESCE((SELECT sealed FROM m18c_bot_rev WHERE bot_id=NEW.bot_id AND revision=NEW.bot_revision),1)<>0
BEGIN SELECT RAISE(ABORT,'sealed skill scope'); END;
CREATE TRIGGER m18c_skill_scope_no_update BEFORE UPDATE ON m18c_skill_scope BEGIN SELECT RAISE(ABORT,'immutable scope'); END;
CREATE TRIGGER m18c_skill_scope_no_delete BEFORE DELETE ON m18c_skill_scope BEGIN SELECT RAISE(ABORT,'preserve scope'); END;
CREATE TRIGGER m18c_ref_no_update BEFORE UPDATE ON m18c_run_ref BEGIN SELECT RAISE(ABORT,'immutable run reference'); END;
CREATE TRIGGER m18c_ref_no_delete BEFORE DELETE ON m18c_run_ref BEGIN SELECT RAISE(ABORT,'preserve run reference'); END;
