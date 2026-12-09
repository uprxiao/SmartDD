-- Additive/replayable; constraints matching schema not emitted by this drizzle-kit version.
CREATE TABLE IF NOT EXISTS `bot_plan_heads` (
	`work_id` text PRIMARY KEY NOT NULL,
	`candidate_revision_id` text,
	`sealed_revision_id` text,
	`revision` integer NOT NULL,
	FOREIGN KEY (`work_id`) REFERENCES `bot_works`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`candidate_revision_id`) REFERENCES `bot_plan_revisions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`sealed_revision_id`) REFERENCES `bot_plan_revisions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_plan_nodes` (
	`plan_revision_id` text NOT NULL,
	`node_key` text NOT NULL,
	`work_run_id` text NOT NULL,
	`instance_id` text NOT NULL,
	`contract_json` text NOT NULL,
	`contract_digest` text NOT NULL,
	`dependencies_json` text NOT NULL,
	`state` text NOT NULL,
	`version` integer NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`plan_revision_id`, `node_key`),
	FOREIGN KEY (`plan_revision_id`) REFERENCES `bot_plan_revisions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`work_run_id`) REFERENCES `bot_work_runs`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`instance_id`) REFERENCES `bot_instances`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_plan_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`work_id` text NOT NULL,
	`ordinal` integer NOT NULL,
	`state` text NOT NULL,
	`source_actor_id` text NOT NULL,
	`source_task_id` text NOT NULL,
	`source_run_id` text NOT NULL,
	`source_turn_id` text NOT NULL,
	`client_request_id` text NOT NULL,
	`intent_digest` text NOT NULL,
	`original_json` text NOT NULL,
	`document_json` text,
	`plan_digest` text,
	`diagnostics_json` text NOT NULL,
	`requirement_revision_id` text NOT NULL,
	`requirement_digest` text NOT NULL,
	`config_digest` text NOT NULL,
	`base_revision_id` text,
	`sealed_run_id` text,
	`created_at` integer NOT NULL,
	`sealed_at` integer,
	FOREIGN KEY (`work_id`) REFERENCES `bot_works`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_actor_id`) REFERENCES `bot_work_actor_bindings`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`requirement_revision_id`) REFERENCES `bot_requirement_revisions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`sealed_run_id`) REFERENCES `bot_work_runs`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_work_actor_bindings` (
	`id` text PRIMARY KEY NOT NULL,
	`work_id` text NOT NULL,
	`instance_id` text NOT NULL,
	`instance_revision_id` text NOT NULL,
	`task_id` text NOT NULL,
	`phase` text NOT NULL,
	`work_run_id` text,
	`node_key` text,
	`state` text DEFAULT 'active' NOT NULL,
	`created_at` integer NOT NULL,
	`revoked_at` integer,
	FOREIGN KEY (`work_id`) REFERENCES `bot_works`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`instance_id`) REFERENCES `bot_instances`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`instance_revision_id`) REFERENCES `bot_instance_revisions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`work_run_id`) REFERENCES `bot_work_runs`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT `bot_actor_phase_check` CHECK ((phase='preparation' AND work_run_id IS NULL AND node_key IS NULL) OR (phase='accepted' AND work_run_id IS NOT NULL)),
	CONSTRAINT `bot_actor_lifetime_check` CHECK ((state='active' AND revoked_at IS NULL) OR (state='revoked' AND revoked_at IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `bot_plan_nodes_run_idx` ON `bot_plan_nodes` (`work_run_id`,`state`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_plan_ordinal_idx` ON `bot_plan_revisions` (`work_id`,`ordinal`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_plan_request_idx` ON `bot_plan_revisions` (`work_id`,`source_task_id`,`client_request_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `bot_plan_revision_work_idx` ON `bot_plan_revisions` (`work_id`,`state`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_work_actor_bindings_task_id_unique` ON `bot_work_actor_bindings` (`task_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `bot_actor_work_idx` ON `bot_work_actor_bindings` (`work_id`,`state`);
