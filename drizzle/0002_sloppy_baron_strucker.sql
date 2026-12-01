CREATE TABLE `source_suggestions` (
	`id` text PRIMARY KEY NOT NULL,
	`url` text NOT NULL,
	`site_url` text NOT NULL,
	`name` text NOT NULL,
	`reason` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`decided_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `source_suggestions_url_idx` ON `source_suggestions` (`url`);--> statement-breakpoint
ALTER TABLE `profile` ADD `last_suggestions_at` text;--> statement-breakpoint
ALTER TABLE `sources` ADD `trial_started_at` text;