CREATE TABLE IF NOT EXISTS `schedule_workbench_drafts` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL,
	`base_plan_id` text,
	`base_revision` integer,
	`content` text NOT NULL,
	`published_plan_id` text,
	`adopted_trial_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`base_plan_id`) REFERENCES `schedule_plans`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`published_plan_id`) REFERENCES `schedule_plans`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `schedule_workbench_runs` (
	`run_id` text PRIMARY KEY NOT NULL,
	`draft_id` text NOT NULL,
	`request_id` text NOT NULL,
	`kind` text NOT NULL,
	`draft_revision` integer NOT NULL,
	`signature` text NOT NULL,
	`snapshot` text NOT NULL,
	`environment` text,
	`previous_run_id` text,
	`feedback` text,
	`semantic` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`run_id`) REFERENCES `schedule_occurrences`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`draft_id`) REFERENCES `schedule_workbench_drafts`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
ALTER TABLE `schedule_plans` ADD `purpose` text DEFAULT 'formal' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `schedule_workbench_request` ON `schedule_workbench_runs` (`draft_id`,`request_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `schedule_workbench_history` ON `schedule_workbench_runs` (`draft_id`,`created_at`);