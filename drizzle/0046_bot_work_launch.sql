-- Additive/replayable. drizzle-kit does not emit SQLite CHECK declarations in this version; keep the matching schema constraints here.
CREATE TABLE IF NOT EXISTS `bot_launch_clock` (
	`id` integer PRIMARY KEY NOT NULL,
	`last_wall` integer NOT NULL,
	`last_uptime` integer NOT NULL,
	`effective_time` integer NOT NULL,
	CONSTRAINT `bot_launch_clock_singleton` CHECK (id=1 AND last_wall>=0 AND last_uptime>=0 AND effective_time>=last_wall)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_launch_preparations` (
	`id` text PRIMARY KEY NOT NULL,
	`work_id` text NOT NULL,
	`origin_kind` text NOT NULL,
	`origin_id` text NOT NULL,
	`client_request_id` text NOT NULL,
	`intent_digest` text NOT NULL,
	`input_json` text NOT NULL,
	`expected_config_digest` text,
	`candidate_json` text,
	`candidate_digest` text,
	`checks_json` text NOT NULL,
	`prepared_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`state` text NOT NULL,
	`receipt_id` text,
	`reject_reason` text,
	`settled_at` integer,
	`work_run_id` text,
	FOREIGN KEY (`work_id`) REFERENCES `bot_works`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT `bot_launch_receipt_state_check` CHECK ((state='prepared' AND receipt_id IS NULL AND settled_at IS NULL AND reject_reason IS NULL AND work_run_id IS NULL) OR (state='rejected' AND receipt_id IS NOT NULL AND settled_at IS NOT NULL AND reject_reason IS NOT NULL AND work_run_id IS NULL) OR (state='accepted' AND receipt_id IS NOT NULL AND settled_at IS NOT NULL AND reject_reason IS NULL AND work_run_id IS NOT NULL AND candidate_json IS NOT NULL)),
	CONSTRAINT `bot_launch_deadline_check` CHECK (expires_at>prepared_at AND (settled_at IS NULL OR settled_at>=prepared_at)),
	CONSTRAINT `bot_launch_candidate_check` CHECK ((candidate_json IS NULL AND candidate_digest IS NULL AND expected_config_digest IS NULL) OR (candidate_json IS NOT NULL AND candidate_digest IS NOT NULL AND expected_config_digest IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_requirement_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`work_id` text NOT NULL,
	`revision_no` integer NOT NULL,
	`saved_at` integer NOT NULL,
	`content_id` text NOT NULL,
	`content_json` text NOT NULL,
	`digest` text NOT NULL,
	FOREIGN KEY (`work_id`) REFERENCES `bot_works`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`content_id`) REFERENCES `bot_content_objects`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_team_execution_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`work_run_id` text NOT NULL,
	`team_id` text NOT NULL,
	`execution_digest` text NOT NULL,
	`snapshot_json` text NOT NULL,
	`digest` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`work_run_id`) REFERENCES `bot_work_runs`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`team_id`) REFERENCES `bot_teams`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_work_confirmations` (
	`id` text PRIMARY KEY NOT NULL,
	`work_id` text NOT NULL,
	`requirement_revision_id` text NOT NULL,
	`requirement_digest` text NOT NULL,
	`actor_ref` text NOT NULL,
	`confirmed_at` integer NOT NULL,
	FOREIGN KEY (`work_id`) REFERENCES `bot_works`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`requirement_revision_id`) REFERENCES `bot_requirement_revisions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_work_events` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`id` text NOT NULL,
	`work_id` text NOT NULL,
	`work_run_id` text,
	`kind` text NOT NULL,
	`authority` text NOT NULL,
	`causation_id` text NOT NULL,
	`payload_json` text NOT NULL,
	`persisted_at` integer NOT NULL,
	FOREIGN KEY (`work_id`) REFERENCES `bot_works`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`work_run_id`) REFERENCES `bot_work_runs`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_work_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`work_id` text NOT NULL,
	`project_id` text NOT NULL,
	`team_id` text NOT NULL,
	`launch_id` text NOT NULL,
	`launch_receipt_id` text NOT NULL,
	`confirmation_id` text NOT NULL,
	`requirement_revision_id` text NOT NULL,
	`requirement_digest` text NOT NULL,
	`snapshot_id` text NOT NULL,
	`current_plan_revision_id` text NOT NULL,
	`current_plan_digest` text NOT NULL,
	`state` text NOT NULL,
	`version` integer NOT NULL,
	`created_at` integer NOT NULL,
	`ended_at` integer,
	FOREIGN KEY (`work_id`) REFERENCES `bot_works`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`team_id`) REFERENCES `bot_teams`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`launch_id`) REFERENCES `bot_launch_preparations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`confirmation_id`) REFERENCES `bot_work_confirmations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`requirement_revision_id`) REFERENCES `bot_requirement_revisions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_works` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`team_id` text NOT NULL,
	`entry_kind` text NOT NULL,
	`origin_id` text NOT NULL,
	`source_task_id` text,
	`directory_id` text,
	`create_request_id` text NOT NULL,
	`create_intent_digest` text NOT NULL,
	`state` text DEFAULT 'draft' NOT NULL,
	`current_revision_id` text,
	`confirmation_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`team_id`) REFERENCES `bot_teams`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT `bot_work_source_check` CHECK ((entry_kind='group' AND source_task_id IS NULL) OR (entry_kind='task' AND source_task_id=origin_id AND source_task_id IS NOT NULL)),
	CONSTRAINT `bot_work_confirmation_state_check` CHECK ((state='draft' AND confirmation_id IS NULL) OR (state IN ('confirmed','accepted') AND confirmation_id IS NOT NULL) OR state='cancelled')
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_launch_preparations_receipt_id_unique` ON `bot_launch_preparations` (`receipt_id`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_launch_preparations_work_run_id_unique` ON `bot_launch_preparations` (`work_run_id`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_launch_source_request_idx` ON `bot_launch_preparations` (`origin_kind`,`origin_id`,`client_request_id`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_launch_work_pending_idx` ON `bot_launch_preparations` (`work_id`) WHERE state='prepared';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `bot_launch_work_history_idx` ON `bot_launch_preparations` (`work_id`,`prepared_at`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_requirement_version_idx` ON `bot_requirement_revisions` (`work_id`,`revision_no`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_team_execution_snapshots_work_run_id_unique` ON `bot_team_execution_snapshots` (`work_run_id`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_confirmation_revision_idx` ON `bot_work_confirmations` (`work_id`,`requirement_revision_id`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_work_events_id_unique` ON `bot_work_events` (`id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `bot_work_event_work_idx` ON `bot_work_events` (`work_id`,`seq`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_work_runs_work_id_unique` ON `bot_work_runs` (`work_id`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_work_runs_launch_id_unique` ON `bot_work_runs` (`launch_id`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_work_runs_launch_receipt_id_unique` ON `bot_work_runs` (`launch_receipt_id`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_work_runs_snapshot_id_unique` ON `bot_work_runs` (`snapshot_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `bot_work_runs_team_idx` ON `bot_work_runs` (`team_id`,`state`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_work_source_request_idx` ON `bot_works` (`entry_kind`,`origin_id`,`create_request_id`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_work_original_task_idx` ON `bot_works` (`source_task_id`) WHERE source_task_id IS NOT NULL AND state<>'cancelled';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `bot_work_team_idx` ON `bot_works` (`project_id`,`team_id`,`created_at`);
