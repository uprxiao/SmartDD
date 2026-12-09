CREATE TABLE IF NOT EXISTS `bot_memories` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`team_id` text NOT NULL,
	`member_id` text,
	`owner_kind` text NOT NULL,
	`state` text NOT NULL,
	`current_revision_id` text,
	`normalized_title` text NOT NULL,
	`request_key` text NOT NULL,
	`intent_digest` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`team_id`) REFERENCES `bot_teams`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`member_id`) REFERENCES `bot_instances`(`id`) ON UPDATE no action ON DELETE no action,
	CHECK ((owner_kind='private' AND member_id IS NOT NULL) OR (owner_kind='team' AND member_id IS NULL)),
	CHECK (state IN ('active','stopped'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_memory_proposals` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`team_id` text NOT NULL,
	`from_member_id` text NOT NULL,
	`memory_id` text NOT NULL,
	`revision_id` text NOT NULL,
	`request_key` text NOT NULL,
	`intent_digest` text NOT NULL,
	`state` text NOT NULL,
	`created_at` integer NOT NULL,
	`settled_at` integer,
	`target_memory_id` text,
	`target_revision_id` text,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`team_id`) REFERENCES `bot_teams`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`from_member_id`) REFERENCES `bot_instances`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`memory_id`) REFERENCES `bot_memories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`revision_id`) REFERENCES `bot_memory_revisions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`target_memory_id`) REFERENCES `bot_memories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`target_revision_id`) REFERENCES `bot_memory_revisions`(`id`) ON UPDATE no action ON DELETE no action,
	CHECK ((state='pending' AND settled_at IS NULL AND target_memory_id IS NULL AND target_revision_id IS NULL) OR (state='rejected' AND settled_at IS NOT NULL AND target_memory_id IS NULL AND target_revision_id IS NULL) OR (state='published' AND settled_at IS NOT NULL AND target_memory_id IS NOT NULL AND target_revision_id IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `bot_memory_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`memory_id` text NOT NULL,
	`ordinal` integer NOT NULL,
	`content_id` text NOT NULL,
	`metadata_json` text NOT NULL,
	`source_json` text NOT NULL,
	`digest` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`memory_id`) REFERENCES `bot_memories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`content_id`) REFERENCES `bot_content_objects`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_memory_private_title_idx` ON `bot_memories` (`project_id`,`team_id`,`member_id`,`normalized_title`) WHERE owner_kind='private';--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_memory_team_title_idx` ON `bot_memories` (`project_id`,`team_id`,`normalized_title`) WHERE owner_kind='team';--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_memory_private_request_idx` ON `bot_memories` (`project_id`,`team_id`,`member_id`,`request_key`) WHERE owner_kind='private';--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_memory_team_request_idx` ON `bot_memories` (`project_id`,`team_id`,`request_key`) WHERE owner_kind='team';--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_memory_proposal_request_idx` ON `bot_memory_proposals` (`team_id`,`from_member_id`,`request_key`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_memory_revision_idx` ON `bot_memory_revisions` (`memory_id`,`ordinal`);