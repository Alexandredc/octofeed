CREATE TABLE `api_keys` (
	`provider` text PRIMARY KEY NOT NULL,
	`secret` text NOT NULL,
	`hint` text NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
ALTER TABLE `profile` ADD `ranker_models` text DEFAULT '{}' NOT NULL;