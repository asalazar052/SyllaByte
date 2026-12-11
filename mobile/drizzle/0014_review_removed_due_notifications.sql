ALTER TABLE `settings` DROP COLUMN `review_before_adding`;--> statement-breakpoint
ALTER TABLE `settings` ADD `due_notifications_enabled` integer DEFAULT true NOT NULL;