ALTER TABLE `grading_categories` ADD `entries` text DEFAULT '[]' NOT NULL;
--> statement-breakpoint
UPDATE `grading_categories`
SET `entries` = json_array(json_object('id', 'previous', 'name', 'Previous total', 'earned', earned, 'possible', possible))
WHERE earned IS NOT NULL OR possible IS NOT NULL;
