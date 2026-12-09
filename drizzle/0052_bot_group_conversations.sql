CREATE TABLE IF NOT EXISTS bot_group_conversations (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id),
  team_id TEXT NOT NULL REFERENCES bot_teams(id),
  group_id TEXT NOT NULL,
  member_id TEXT NOT NULL REFERENCES bot_instances(id),
  member_revision_id TEXT NOT NULL REFERENCES bot_instance_revisions(id),
  task_id TEXT NOT NULL UNIQUE REFERENCES tasks(id),
  root_path TEXT NOT NULL,
  root_dev TEXT NOT NULL,
  root_ino TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS bot_group_conversation_owner_idx ON bot_group_conversations(group_id,member_id,member_revision_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS bot_group_question_admissions (
  message_id TEXT PRIMARY KEY NOT NULL REFERENCES bot_group_messages(id),
  conversation_id TEXT NOT NULL REFERENCES bot_group_conversations(id),
  member_id TEXT NOT NULL REFERENCES bot_instances(id),
  task_id TEXT NOT NULL REFERENCES tasks(id),
  turn_id TEXT NOT NULL UNIQUE REFERENCES agent_turns(turn_id),
  state TEXT NOT NULL CHECK (state IN ('queued','claimed','unknown','released')),
  owner_epoch TEXT,
  proof_json TEXT,
  proof_digest TEXT,
  run_id TEXT REFERENCES capability_runs(run_id),
  issued_at INTEGER,
  drain_json TEXT,
  drain_digest TEXT,
  created_at INTEGER NOT NULL,
  released_at INTEGER
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS bot_group_member_active_idx ON bot_group_question_admissions(member_id) WHERE state IN ('claimed','unknown');
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS bot_group_question_queue_idx ON bot_group_question_admissions(member_id,state,created_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS bot_group_message_roots (
  message_id TEXT PRIMARY KEY NOT NULL REFERENCES bot_group_messages(id),
  directory_id TEXT NOT NULL REFERENCES project_dirs(id),
  absolute_path TEXT NOT NULL,
  device TEXT NOT NULL,
  inode TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS bot_private_workspaces (
  id TEXT PRIMARY KEY NOT NULL,
  work_run_id TEXT NOT NULL REFERENCES bot_work_runs(id),
  node_key TEXT NOT NULL,
  member_id TEXT NOT NULL REFERENCES bot_instances(id),
  first_attempt_id TEXT NOT NULL REFERENCES bot_execution_attempts(id),
  current_attempt_id TEXT NOT NULL REFERENCES bot_execution_attempts(id),
  physical_path TEXT NOT NULL UNIQUE,
  device TEXT NOT NULL,
  inode TEXT NOT NULL,
  identity_digest TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS bot_private_workspace_node_idx ON bot_private_workspaces(work_run_id,node_key,member_id);
