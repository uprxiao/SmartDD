CREATE TABLE IF NOT EXISTS `bot_content_objects` (
	`id` text PRIMARY KEY NOT NULL,
	`operation_id` text NOT NULL,
	`owner_kind` text NOT NULL,
	`owner_id` text NOT NULL,
	`project_id` text,
	`content_kind` text NOT NULL,
	`digest` text NOT NULL,
	`bytes` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`operation_id`) REFERENCES `bot_content_operations`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_content_operations` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_kind` text NOT NULL,
	`owner_id` text NOT NULL,
	`project_id` text,
	`state` text NOT NULL,
	`manifest_json` text NOT NULL,
	`created_at` integer NOT NULL,
	`settled_at` integer
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_template_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`template_id` text NOT NULL,
	`revision_no` integer NOT NULL,
	`saved_at` integer NOT NULL,
	`config_json` text NOT NULL,
	`digest` text NOT NULL,
	FOREIGN KEY (`template_id`) REFERENCES `bot_templates`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`origin_json` text NOT NULL,
	`state` text DEFAULT 'active' NOT NULL,
	`current_revision_id` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_work_types` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`normalized_name` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `bot_content_objects_owner_idx` ON `bot_content_objects` (`owner_kind`,`owner_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `bot_content_operations_owner_idx` ON `bot_content_operations` (`owner_kind`,`owner_id`,`state`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_template_revisions_version_idx` ON `bot_template_revisions` (`template_id`,`revision_no`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_work_types_normalized_name_unique` ON `bot_work_types` (`normalized_name`);