CREATE TABLE `grading_categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`course_id` integer NOT NULL,
	`position` integer NOT NULL,
	`name` text NOT NULL,
	`weight` integer,
	`earned` real,
	`possible` real,
	`source_page` integer,
	`source_text` text,
	`edited` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "grading_weight" CHECK("grading_categories"."weight" between 1 and 10000),
	CONSTRAINT "grading_earned" CHECK("grading_categories"."earned" between 0 and 1000000000),
	CONSTRAINT "grading_possible" CHECK("grading_categories"."possible" > 0 and "grading_categories"."possible" <= 1000000000)
);
--> statement-breakpoint
CREATE INDEX `grading_categories_course_idx` ON `grading_categories` (`course_id`);--> statement-breakpoint
CREATE TABLE `grading_schemes` (
	`course_id` integer PRIMARY KEY NOT NULL,
	`notes` text DEFAULT '[]' NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade
);
