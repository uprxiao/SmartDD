CREATE TABLE IF NOT EXISTS `business_host_epochs` (
  `instance_id` text PRIMARY KEY NOT NULL,
  `owner_pid` integer NOT NULL CHECK (`owner_pid` > 0),
  `owner_started_at` text,
  `gate_binding` text NOT NULL,
  `acquired_at` text NOT NULL
);
