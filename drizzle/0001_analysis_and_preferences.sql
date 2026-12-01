ALTER TABLE `items` ADD `analysis_attempts` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `items` ADD `analysis_error` text;--> statement-breakpoint
ALTER TABLE `profile` ADD `score_weights` text DEFAULT '{"relevance":40,"novelty":25,"signal":20,"density":15}' NOT NULL;--> statement-breakpoint
ALTER TABLE `profile` ADD `retention_days` integer DEFAULT 90 NOT NULL;