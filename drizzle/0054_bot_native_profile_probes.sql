CREATE TABLE IF NOT EXISTS `bot_native_profile_probes` (
  `request_id` text PRIMARY KEY NOT NULL,
  `profile_id` text NOT NULL,
  `model` text NOT NULL,
  `effort` text NOT NULL,
  `profile_digest` text NOT NULL,
  `host_contract` text NOT NULL,
  `state` text NOT NULL CHECK (`state` IN ('running','verified','failed','unknown')),
  `stage` text NOT NULL,
  `evidence_json` text,
  `evidence_digest` text,
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL,
  `invalidated_at` integer,
  `invalidation_reason` text,
  CHECK ((`state` = 'verified' AND `evidence_json` IS NOT NULL AND `evidence_digest` IS NOT NULL) OR (`state` <> 'verified' AND `evidence_json` IS NULL AND `evidence_digest` IS NULL))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `bot_native_profile_probe_lookup_idx` ON `bot_native_profile_probes` (`profile_id`,`model`,`effort`,`created_at`);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `bot_native_profile_probe_running_idx` ON `bot_native_profile_probes` (`profile_id`) WHERE `state`='running';
