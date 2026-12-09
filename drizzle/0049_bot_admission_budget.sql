CREATE TABLE IF NOT EXISTS `bot_admissions` (
	`sequence` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`id` text NOT NULL,
	`work_id` text NOT NULL,
	`work_run_id` text,
	`attempt_id` text,
	`member_id` text NOT NULL,
	`task_id` text NOT NULL,
	`turn_id` text NOT NULL,
	`request_json` text NOT NULL,
	`intent_digest` text NOT NULL,
	`state` text NOT NULL,
	`reason` text NOT NULL,
	`owner_epoch` text,
	`resource_proof_json` text,
	`resource_proof_digest` text,
	`budget_operation_id` text,
	`run_id` text,
	`drain_proof_json` text,
	`drain_proof_digest` text,
	`created_at` integer NOT NULL,
	`claimed_at` integer,
	`released_at` integer,
	FOREIGN KEY (`work_id`) REFERENCES `bot_works`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`work_run_id`) REFERENCES `bot_work_runs`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`attempt_id`) REFERENCES `bot_execution_attempts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`member_id`) REFERENCES `bot_instances`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`budget_operation_id`) REFERENCES `bot_budget_operations`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_budget_operations` (
	`id` text PRIMARY KEY NOT NULL,
	`work_id` text NOT NULL,
	`work_run_id` text,
	`attempt_id` text,
	`task_id` text NOT NULL,
	`turn_id` text NOT NULL,
	`operation_key` text NOT NULL,
	`intent_digest` text NOT NULL,
	`input_json` text NOT NULL,
	`budget_revision_id` text,
	`quote_json` text NOT NULL,
	`quote_digest` text NOT NULL,
	`state` text NOT NULL,
	`usage_json` text,
	`usage_digest` text,
	`created_at` integer NOT NULL,
	`issued_at` integer,
	`settled_at` integer,
	FOREIGN KEY (`work_id`) REFERENCES `bot_works`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`work_run_id`) REFERENCES `bot_work_runs`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`attempt_id`) REFERENCES `bot_execution_attempts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`budget_revision_id`) REFERENCES `bot_budget_revisions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_budget_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`work_id` text NOT NULL,
	`ordinal` integer NOT NULL,
	`policy_json` text NOT NULL,
	`digest` text NOT NULL,
	`reason` text NOT NULL,
	`actor_ref` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`work_id`) REFERENCES `bot_works`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_work_decisions` (
	`id` text PRIMARY KEY NOT NULL,
	`work_run_id` text NOT NULL,
	`request_key` text NOT NULL,
	`intent_digest` text NOT NULL,
	`action` text NOT NULL,
	`input_json` text NOT NULL,
	`receipt_json` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`work_run_id`) REFERENCES `bot_work_runs`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_admissions_id_unique` ON `bot_admissions` (`id`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_admission_turn_idx` ON `bot_admissions` (`task_id`,`turn_id`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_admission_member_active_idx` ON `bot_admissions` (`member_id`) WHERE state IN ('claimed','unknown');--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `bot_admission_queue_idx` ON `bot_admissions` (`member_id`,`state`,`sequence`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_budget_operations_operation_key_unique` ON `bot_budget_operations` (`operation_key`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `bot_budget_operation_work_idx` ON `bot_budget_operations` (`work_id`,`state`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_budget_version_idx` ON `bot_budget_revisions` (`work_id`,`ordinal`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_decision_request_idx` ON `bot_work_decisions` (`work_run_id`,`request_key`);
