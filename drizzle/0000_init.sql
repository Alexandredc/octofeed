CREATE TABLE `item_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`item_id` text NOT NULL,
	`session_id` text,
	`type` text NOT NULL,
	`rank` integer,
	`seconds` integer,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `items`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `session_plans`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `item_events_created_idx` ON `item_events` (`created_at`);--> statement-breakpoint
CREATE TABLE `item_summaries` (
	`item_id` text NOT NULL,
	`locale` text NOT NULL,
	`title` text NOT NULL,
	`tldr` text NOT NULL,
	`key_points` text NOT NULL,
	`why_for_you` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	PRIMARY KEY(`item_id`, `locale`),
	FOREIGN KEY (`item_id`) REFERENCES `items`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `item_threads` (
	`item_id` text NOT NULL,
	`locale` text NOT NULL,
	`post` text NOT NULL,
	`conversation_summary` text NOT NULL,
	`replies` text NOT NULL,
	PRIMARY KEY(`item_id`, `locale`),
	FOREIGN KEY (`item_id`) REFERENCES `items`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `items` (
	`id` text PRIMARY KEY NOT NULL,
	`source_id` text NOT NULL,
	`kind` text NOT NULL,
	`external_id` text NOT NULL,
	`url` text NOT NULL,
	`author` text,
	`published_at` text NOT NULL,
	`fetched_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`reading_minutes` integer NOT NULL,
	`content` text,
	`category` text,
	`category_confidence` real,
	`score` integer,
	`relevance` integer,
	`novelty` integer,
	`signal` integer,
	`density` integer,
	`action` text,
	`acted_at` text,
	FOREIGN KEY (`source_id`) REFERENCES `sources`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `items_source_external_idx` ON `items` (`source_id`,`external_id`);--> statement-breakpoint
CREATE INDEX `items_published_idx` ON `items` (`published_at`);--> statement-breakpoint
CREATE TABLE `profile` (
	`id` integer PRIMARY KEY NOT NULL,
	`display_name` text DEFAULT '' NOT NULL,
	`context` text DEFAULT '' NOT NULL,
	`topics` text DEFAULT '[]' NOT NULL,
	`default_minutes` integer DEFAULT 30 NOT NULL,
	`brief_time` text DEFAULT '07:00' NOT NULL,
	`days` text DEFAULT '["mon","tue","wed","thu","fri"]' NOT NULL,
	`ui_locale` text DEFAULT 'fr' NOT NULL,
	`summary_locale` text DEFAULT 'same' NOT NULL,
	`ranker` text DEFAULT 'rules' NOT NULL,
	`ranker_fallback_to_rules` integer DEFAULT true NOT NULL,
	`ai` text NOT NULL,
	`x` text NOT NULL,
	`onboarded_at` text,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `session_plans` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`minutes` integer NOT NULL,
	`ranker` text NOT NULL,
	`fell_back_to_rules` integer DEFAULT false NOT NULL,
	`item_ids` text NOT NULL,
	`reasons` text NOT NULL,
	`deferred_count` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`started_at` text,
	`completed_at` text,
	`active_seconds` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `session_plans_date_idx` ON `session_plans` (`date`);--> statement-breakpoint
CREATE TABLE `sources` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`name` text NOT NULL,
	`url` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`sync_every_minutes` integer DEFAULT 60 NOT NULL,
	`weight` text DEFAULT 'normal' NOT NULL,
	`status` text DEFAULT 'ok' NOT NULL,
	`last_sync_at` text,
	`last_error` text,
	`include_keywords` text DEFAULT '[]' NOT NULL,
	`exclude_keywords` text DEFAULT '[]' NOT NULL,
	`fetch_full_text` integer DEFAULT false NOT NULL,
	`always_in_brief` integer DEFAULT false NOT NULL,
	`ignore_reposts_and_replies` integer DEFAULT false NOT NULL,
	`forced_category` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
