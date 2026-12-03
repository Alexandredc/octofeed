ALTER TABLE `items` ADD `saved_at` text;--> statement-breakpoint
-- Items saved from a session before saving was apart from reading.
UPDATE `items` SET `saved_at` = `acted_at` WHERE `action` = 'saved';
