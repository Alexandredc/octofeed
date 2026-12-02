CREATE TABLE `matinals` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`status` text NOT NULL,
	`voice` text NOT NULL,
	`chapters` text DEFAULT '[]' NOT NULL,
	`error` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `matinals_date_idx` ON `matinals` (`date`);--> statement-breakpoint
ALTER TABLE `profile` ADD `matinal` text DEFAULT '{"auto":true,"voice":"system"}' NOT NULL;