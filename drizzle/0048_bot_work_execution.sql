CREATE TABLE IF NOT EXISTS `bot_actual_results` (
	`id` text PRIMARY KEY NOT NULL,
	`work_run_id` text NOT NULL,
	`attempt_id` text NOT NULL,
	`task_id` text NOT NULL,
	`actual_attempt_id` text NOT NULL,
	`result_revision` integer NOT NULL,
	`proof_json` text NOT NULL,
	`proof_digest` text NOT NULL,
	`state` text NOT NULL,
	`consumer_key` text,
	`consumer_digest` text,
	`consumer_receipt_id` text,
	`created_at` integer NOT NULL,
	`consumed_at` integer,
	FOREIGN KEY (`work_run_id`) REFERENCES `bot_work_runs`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`attempt_id`) REFERENCES `bot_execution_attempts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_artifact_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`artifact_id` text NOT NULL,
	`ordinal` integer NOT NULL,
	`attempt_id` text NOT NULL,
	`author_id` text NOT NULL,
	`actor_binding_id` text NOT NULL,
	`source_task_id` text NOT NULL,
	`source_run_id` text NOT NULL,
	`source_turn_id` text NOT NULL,
	`client_request_id` text NOT NULL,
	`intent_digest` text NOT NULL,
	`artifact_type` text NOT NULL,
	`template_json` text NOT NULL,
	`content_id` text NOT NULL,
	`content_ref_json` text NOT NULL,
	`relative_path` text NOT NULL,
	`digest` text NOT NULL,
	`inputs_json` text NOT NULL,
	`git_proof_json` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`artifact_id`) REFERENCES `bot_artifacts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`attempt_id`) REFERENCES `bot_execution_attempts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`author_id`) REFERENCES `bot_instances`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_binding_id`) REFERENCES `bot_work_actor_bindings`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`content_id`) REFERENCES `bot_content_objects`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_artifacts` (
	`id` text PRIMARY KEY NOT NULL,
	`work_id` text NOT NULL,
	`work_run_id` text NOT NULL,
	`node_key` text NOT NULL,
	`output_key` text NOT NULL,
	`current_version_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`work_id`) REFERENCES `bot_works`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`work_run_id`) REFERENCES `bot_work_runs`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_execution_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`work_id` text NOT NULL,
	`work_run_id` text NOT NULL,
	`plan_revision_id` text NOT NULL,
	`node_key` text NOT NULL,
	`ordinal` integer NOT NULL,
	`reason` text NOT NULL,
	`previous_attempt_id` text,
	`member_id` text NOT NULL,
	`member_revision_id` text NOT NULL,
	`contract_digest` text NOT NULL,
	`input_digest` text NOT NULL,
	`inputs_json` text NOT NULL,
	`instruction` text NOT NULL,
	`request_key` text NOT NULL,
	`intent_digest` text NOT NULL,
	`source_actor_id` text NOT NULL,
	`source_task_id` text NOT NULL,
	`source_run_id` text NOT NULL,
	`source_turn_id` text NOT NULL,
	`state` text NOT NULL,
	`agent_task_id` text,
	`delegation_id` text,
	`agent_attempt_id` text,
	`agent_run_id` text,
	`agent_turn_id` text,
	`terminal_json` text,
	`created_at` integer NOT NULL,
	`settled_at` integer,
	FOREIGN KEY (`work_id`) REFERENCES `bot_works`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`work_run_id`) REFERENCES `bot_work_runs`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`plan_revision_id`) REFERENCES `bot_plan_revisions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`member_id`) REFERENCES `bot_instances`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`member_revision_id`) REFERENCES `bot_instance_revisions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_actor_id`) REFERENCES `bot_work_actor_bindings`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`agent_task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_handoffs` (
	`id` text PRIMARY KEY NOT NULL,
	`attempt_id` text NOT NULL,
	`work_id` text NOT NULL,
	`content_id` text NOT NULL,
	`content_ref_json` text NOT NULL,
	`relative_path` text NOT NULL,
	`digest` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`attempt_id`) REFERENCES `bot_execution_attempts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`work_id`) REFERENCES `bot_works`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`content_id`) REFERENCES `bot_content_objects`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_operation_evidence` (
	`id` text PRIMARY KEY NOT NULL,
	`work_run_id` text NOT NULL,
	`attempt_id` text NOT NULL,
	`origin_task_id` text NOT NULL,
	`origin_run_id` text NOT NULL,
	`origin_turn_id` text NOT NULL,
	`operation_ref` text NOT NULL,
	`original_operation_id` text NOT NULL,
	`proof_json` text NOT NULL,
	`proof_digest` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`work_run_id`) REFERENCES `bot_work_runs`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`attempt_id`) REFERENCES `bot_execution_attempts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`origin_task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_review_receipts` (
	`id` text PRIMARY KEY NOT NULL,
	`work_run_id` text NOT NULL,
	`attempt_id` text NOT NULL,
	`target_artifact_id` text NOT NULL,
	`target_version_id` text NOT NULL,
	`target_digest` text NOT NULL,
	`binding_key` text NOT NULL,
	`reviewer_id` text NOT NULL,
	`report_version_id` text NOT NULL,
	`request_id` text NOT NULL,
	`intent_digest` text NOT NULL,
	`input_json` text NOT NULL,
	`dimensions_json` text NOT NULL,
	`verdict` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`work_run_id`) REFERENCES `bot_work_runs`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`attempt_id`) REFERENCES `bot_execution_attempts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`target_artifact_id`) REFERENCES `bot_artifacts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`target_version_id`) REFERENCES `bot_artifact_versions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reviewer_id`) REFERENCES `bot_instances`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`report_version_id`) REFERENCES `bot_artifact_versions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_actual_result_identity_idx` ON `bot_actual_results` (`task_id`,`actual_attempt_id`,`result_revision`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `bot_actual_result_work_idx` ON `bot_actual_results` (`work_run_id`,`state`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_artifact_version_idx` ON `bot_artifact_versions` (`artifact_id`,`ordinal`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_artifact_request_idx` ON `bot_artifact_versions` (`attempt_id`,`client_request_id`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_artifact_attempt_idx` ON `bot_artifact_versions` (`artifact_id`,`attempt_id`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_artifact_identity_idx` ON `bot_artifacts` (`work_run_id`,`node_key`,`output_key`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_execution_attempts_request_key_unique` ON `bot_execution_attempts` (`request_key`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_attempt_ordinal_idx` ON `bot_execution_attempts` (`work_run_id`,`node_key`,`ordinal`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `bot_attempt_member_idx` ON `bot_execution_attempts` (`member_id`,`state`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_handoffs_attempt_id_unique` ON `bot_handoffs` (`attempt_id`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_evidence_request_idx` ON `bot_operation_evidence` (`attempt_id`,`operation_ref`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_evidence_original_idx` ON `bot_operation_evidence` (`work_run_id`,`original_operation_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `bot_evidence_attempt_idx` ON `bot_operation_evidence` (`attempt_id`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_review_request_idx` ON `bot_review_receipts` (`attempt_id`,`request_id`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_review_attempt_target_idx` ON `bot_review_receipts` (`attempt_id`,`target_version_id`,`binding_key`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `bot_review_history_idx` ON `bot_review_receipts` (`target_artifact_id`,`binding_key`,`created_at`);
