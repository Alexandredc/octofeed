CREATE TABLE `backup_api_keys` (
	`id` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`label` text NOT NULL,
	`secret` text NOT NULL,
	`hint` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `backup_api_keys_provider_idx` ON `backup_api_keys` (`provider`);--> statement-breakpoint
ALTER TABLE `api_keys` ADD `label` text;