ALTER TABLE `items` ADD `triaged_by` text;--> statement-breakpoint
ALTER TABLE `items` ADD `topic` text;--> statement-breakpoint
ALTER TABLE `items` ADD `filtered` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `items` ADD `topic_confidence` real;--> statement-breakpoint
ALTER TABLE `items` ADD `assessment` text;--> statement-breakpoint
ALTER TABLE `items` ADD `summary_attempts` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Items already scored by the AI CLI keep their score; Jev sorts the unread ones again when it is set up.
UPDATE `items` SET `triaged_by` = 'cli' WHERE `score` IS NOT NULL;