CREATE TABLE IF NOT EXISTS `bot_group_messages` (
  `id` text PRIMARY KEY NOT NULL,
  `project_id` text NOT NULL REFERENCES `projects`(`id`),
  `team_id` text NOT NULL REFERENCES `bot_teams`(`id`),
  `group_id` text NOT NULL,
  `work_id` text REFERENCES `bot_works`(`id`),
  `client_request_id` text NOT NULL,
  `intent_digest` text NOT NULL,
  `kind` text NOT NULL CHECK (kind IN ('question','goal','reply')),
  `recipient_instance_id` text NOT NULL REFERENCES `bot_instances`(`id`),
  `recipient_revision_id` text NOT NULL REFERENCES `bot_instance_revisions`(`id`),
  `body` text NOT NULL,
  `initial_revision_id` text REFERENCES `bot_requirement_revisions`(`id`),
  `source_task_id` text REFERENCES `tasks`(`id`),
  `source_turn_id` text REFERENCES `agent_turns`(`turn_id`),
  `state` text NOT NULL CHECK (state IN ('recorded','blocked','queued','unknown')),
  `detail` text NOT NULL,
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL,
  CONSTRAINT `bot_group_kind_check` CHECK (
    (kind='question' AND work_id IS NULL AND initial_revision_id IS NULL) OR
    (kind='goal' AND work_id IS NOT NULL AND initial_revision_id IS NOT NULL) OR
    (kind='reply' AND work_id IS NOT NULL AND initial_revision_id IS NULL)),
  CONSTRAINT `bot_group_receipt_check` CHECK (
    (source_task_id IS NULL AND source_turn_id IS NULL AND state<>'queued') OR
    (source_task_id IS NOT NULL AND source_turn_id IS NOT NULL AND state='queued'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_group_original_request_idx` ON `bot_group_messages` (`group_id`,`client_request_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `bot_group_message_work_idx` ON `bot_group_messages` (`team_id`,`work_id`,`created_at`);
