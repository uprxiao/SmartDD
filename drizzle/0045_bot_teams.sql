CREATE TABLE IF NOT EXISTS `bot_instance_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`instance_id` text NOT NULL,
	`source_template_revision_id` text NOT NULL,
	`revision_no` integer NOT NULL,
	`saved_at` integer NOT NULL,
	`config_json` text NOT NULL,
	`review_json` text NOT NULL,
	`digest` text NOT NULL,
	FOREIGN KEY (`instance_id`) REFERENCES `bot_instances`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_template_revision_id`) REFERENCES `bot_template_revisions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_instances` (
	`id` text PRIMARY KEY NOT NULL,
	`team_id` text NOT NULL,
	`template_id` text NOT NULL,
	`source_slot_id` text,
	`current_revision_id` text,
	`state` text DEFAULT 'active' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`team_id`) REFERENCES `bot_teams`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`template_id`) REFERENCES `bot_templates`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_rule_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`team_id` text NOT NULL,
	`revision_no` integer NOT NULL,
	`saved_at` integer NOT NULL,
	`rules_json` text NOT NULL,
	`digest` text NOT NULL,
	FOREIGN KEY (`team_id`) REFERENCES `bot_teams`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_team_template_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`template_id` text NOT NULL,
	`revision_no` integer NOT NULL,
	`saved_at` integer NOT NULL,
	`config_json` text NOT NULL,
	`digest` text NOT NULL,
	FOREIGN KEY (`template_id`) REFERENCES `bot_team_templates`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_team_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`origin_json` text NOT NULL,
	`state` text DEFAULT 'active' NOT NULL,
	`current_revision_id` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_teams` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`group_id` text NOT NULL,
	`name` text NOT NULL,
	`state` text DEFAULT 'active' NOT NULL,
	`config_revision` integer DEFAULT 1 NOT NULL,
	`lead_instance_id` text,
	`rule_revision_id` text,
	`source_template_revision_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`source_template_revision_id`) REFERENCES `bot_team_template_revisions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_instance_version_idx` ON `bot_instance_revisions` (`instance_id`,`revision_no`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `bot_instances_team_idx` ON `bot_instances` (`team_id`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_instances_source_slot_idx` ON `bot_instances` (`team_id`,`source_slot_id`) WHERE source_slot_id IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_rule_version_idx` ON `bot_rule_revisions` (`team_id`,`revision_no`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_team_template_version_idx` ON `bot_team_template_revisions` (`template_id`,`revision_no`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_teams_group_id_unique` ON `bot_teams` (`group_id`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_teams_active_project_idx` ON `bot_teams` (`project_id`) WHERE state='active';