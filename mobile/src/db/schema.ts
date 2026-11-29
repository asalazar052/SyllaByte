import { relations, sql } from 'drizzle-orm';
import {
	type AnySQLiteColumn,
	check,
	index,
	integer,
	real,
	sqliteTable,
	text,
	uniqueIndex,
} from 'drizzle-orm/sqlite-core';

import type { AppIconName } from '@/components/ui/app-icon';

import { SyllaColors } from '../constants/palette';

// A start and end are set together (or both null), and end is after start. Times are minutes after
// midnight and dates are 'YYYY-MM-DD', so both compare in order as they are stored.
const pairedRange = (start: AnySQLiteColumn, end: AnySQLiteColumn) =>
	sql`(${start} is null) = (${end} is null) and (${end} is null or ${end} > ${start})`;

// The only row's id; the table holds one set of settings, created by the migration that adds it.
export const SETTINGS_ID = 1;

export const settings = sqliteTable(
	'settings',
	{
		id: integer('id').primaryKey(),
		fullName: text('full_name'),
		preferredName: text('preferred_name'),
		email: text('email'),
		institution: text('institution'),
		reviewBeforeAdding: integer('review_before_adding', { mode: 'boolean' })
			.notNull()
			.default(true),
		defaultRemindersEnabled: integer('default_reminders_enabled', { mode: 'boolean' })
			.notNull()
			.default(true),
		// Whole days before an item's due date.
		reminderDaysAhead: integer('reminder_days_ahead').notNull().default(3),
		// Minutes after midnight, 9:00 AM by default.
		reminderTime: integer('reminder_time')
			.notNull()
			.default(9 * 60),
	},
	(table) => [
		check('settings_single_row', sql`${table.id} = ${sql.raw(String(SETTINGS_ID))}`),
		check('settings_reminder_days_ahead', sql`${table.reminderDaysAhead} > 0`),
		check('settings_reminder_time', sql`${table.reminderTime} between 0 and 1439`),
	],
);

export const semesters = sqliteTable(
	'semesters',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		name: text('name').notNull().unique(),
		// 'YYYY-MM-DD' with no time zone, so dates sort and compare as text.
		startDate: text('start_date'),
		endDate: text('end_date'),
	},
	(table) => [
		check(
			'semesters_date_format',
			sql`${table.startDate} glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' and ${table.endDate} glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'`,
		),
		check('semesters_date_range', pairedRange(table.startDate, table.endDate)),
	],
);

export const professors = sqliteTable('professors', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	name: text('name'),
	email: text('email'),
});

export const courses = sqliteTable(
	'courses',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		semesterId: integer('semester_id')
			.notNull()
			.references(() => semesters.id, { onDelete: 'cascade' }),
		professorId: integer('professor_id').references(() => professors.id, {
			onDelete: 'set null',
		}),
		code: text('code').notNull(),
		title: text('title').notNull(),
		// Single-letter day codes, e.g. 'MWF' or 'TTh'.
		days: text('days'),
		// Minutes after midnight.
		startTime: integer('start_time'),
		endTime: integer('end_time'),
		location: text('location'),
		credits: integer('credits'),
		icon: text('icon').$type<AppIconName>().notNull(),
		iconBackground: text('icon_background').notNull(),
		isSample: integer('is_sample', { mode: 'boolean' }).notNull().default(false),
		// Marks the course's events on the calendar.
		accentColor: text('accent_color').notNull().default(SyllaColors.blue),
	},
	(table) => [check('courses_time_range', pairedRange(table.startTime, table.endTime))],
);

// One set of office hours per professor for each course they teach; every cell is optional.
export const officeHours = sqliteTable(
	'office_hours',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		professorId: integer('professor_id')
			.notNull()
			.references(() => professors.id, { onDelete: 'cascade' }),
		courseId: integer('course_id')
			.notNull()
			.references(() => courses.id, { onDelete: 'cascade' }),
		// Single-letter day codes, e.g. 'MWF' or 'TTh'.
		days: text('days'),
		// Minutes after midnight.
		startTime: integer('start_time'),
		endTime: integer('end_time'),
		location: text('location'),
	},
	(table) => [
		uniqueIndex('office_hours_professor_id_course_id_unique').on(
			table.professorId,
			table.courseId,
		),
		check('office_hours_time_range', pairedRange(table.startTime, table.endTime)),
	],
);

export const eventTypes = ['assignment', 'lab_report', 'quiz', 'exam', 'other'] as const;
export type EventType = (typeof eventTypes)[number];

// Dated items on the calendar. Recurring class meetings and weekly office hours stay on courses and
// office_hours, and the calendar adds the office hours itself.
export const events = sqliteTable(
	'events',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		// Optional, so a reminder doesn't have to belong to a course.
		courseId: integer('course_id').references(() => courses.id, { onDelete: 'cascade' }),
		type: text('type', { enum: eventTypes }).notNull(),
		title: text('title').notNull(),
		// 'YYYY-MM-DD' with no time zone, so dates sort and compare as text.
		date: text('date').notNull(),
		// Minutes after midnight. A due time has only a start; an exam or session has both.
		startTime: integer('start_time'),
		endTime: integer('end_time'),
		location: text('location'),
		notes: text('notes'),
		// A reminder set on this item alone. All three are null while the item follows the default reminder
		// in settings.
		reminderEnabled: integer('reminder_enabled', { mode: 'boolean' }),
		// Whole days before the date.
		reminderDaysAhead: integer('reminder_days_ahead'),
		// Minutes after midnight.
		reminderTime: integer('reminder_time'),
	},
	(table) => [
		index('events_date_idx').on(table.date),
		check(
			'events_date_format',
			sql`${table.date} glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'`,
		),
		check(
			'events_time_range',
			sql`${table.endTime} is null or (${table.startTime} is not null and ${table.endTime} > ${table.startTime})`,
		),
	],
);

export const fileTypes = ['syllabus'] as const;
export type FileType = (typeof fileTypes)[number];

// Files the user has uploaded. Both links are optional, so a file can be kept before it is matched to a
// course, and removing a semester or course removes the files that belong to it.
export const files = sqliteTable(
	'files',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		semesterId: integer('semester_id').references(() => semesters.id, { onDelete: 'cascade' }),
		courseId: integer('course_id').references(() => courses.id, { onDelete: 'cascade' }),
		type: text('type', { enum: fileTypes }).notNull(),
		filename: text('filename').notNull(),
		// Starts at 1 and goes up each time the file is uploaded again.
		version: integer('version').notNull().default(1),
		// Known for a PDF, and optional for any other kind of file.
		pageCount: integer('page_count'),
		// Size of the file in bytes.
		bytes: integer('bytes').notNull(),
		// MD5 of the file's contents, as 32 lowercase hex digits. Null where it can't be computed (the web build).
		checksum: text('checksum'),
		// Name of the retained copy in the app's syllabi folder. Null when no copy is kept (the web build, or a
		// sample file that ships with the app).
		storagePath: text('storage_path'),
		// When the user uploaded the file, in milliseconds since the epoch. Null for sample files.
		uploadedAt: integer('uploaded_at'),
	},
	(table) => [
		check('files_version', sql`${table.version} >= 1`),
		check('files_page_count', sql`${table.pageCount} is null or ${table.pageCount} > 0`),
		check('files_bytes', sql`${table.bytes} >= 0`),
		check(
			'files_checksum_format',
			sql`length(${table.checksum}) = 32 and not ${table.checksum} glob '*[^0-9a-f]*'`,
		),
	],
);

export const notificationKinds = ['reminder', 'syllabus'] as const;
export type NotificationKind = (typeof notificationKinds)[number];

// What the app has told the user, kept as it was said. A notification is written once, when it happens, so it
// stays the same if the item behind it is later changed, and opening the list never has to work it out again.
export const notifications = sqliteTable(
	'notifications',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		kind: text('kind', { enum: notificationKinds }).notNull(),
		// Says what the notification is about ('reminder:12:2026-09-20:540'), so recording it twice keeps one.
		dedupeKey: text('dedupe_key').notNull().unique(),
		title: text('title').notNull(),
		body: text('body').notNull(),
		// For a reminder, the kind of item it was for, which sets its icon and color.
		eventType: text('event_type', { enum: eventTypes }),
		// The item it opens. A notification outlives a deleted item, and then opens nothing.
		eventId: integer('event_id').references(() => events.id, { onDelete: 'set null' }),
		// The course it belongs to. Deleting a course deletes its notifications.
		courseId: integer('course_id').references(() => courses.id, { onDelete: 'cascade' }),
		// When it happened, in milliseconds since the epoch.
		createdAt: integer('created_at').notNull(),
		// When the user read it, or null while it is unread.
		readAt: integer('read_at'),
	},
	(table) => [index('notifications_created_at_idx').on(table.createdAt)],
);

// The app's own bookkeeping, as opposed to settings the user chooses. It is a table of its own, so keeping it
// up to date never counts as a change to settings.
export const APP_STATE_ID = 1;

export const appState = sqliteTable(
	'app_state',
	{
		id: integer('id').primaryKey(),
		// When the app last looked for reminders that had gone off, in milliseconds since the epoch.
		notificationsCheckedAt: integer('notifications_checked_at'),
	},
	(table) => [check('app_state_single_row', sql`${table.id} = ${sql.raw(String(APP_STATE_ID))}`)],
);

export const courseReviewFields = sqliteTable('course_review_fields', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	courseId: integer('course_id')
		.notNull()
		.references(() => courses.id, { onDelete: 'cascade' }),
	label: text('label').notNull(),
	value: text('value').notNull(),
});

export const semestersRelations = relations(semesters, ({ many }) => ({
	courses: many(courses),
	files: many(files),
}));

export const courseMaterials = sqliteTable('course_materials', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	courseId: integer('course_id')
		.notNull()
		.references(() => courses.id, { onDelete: 'cascade' }),
	title: text('title').notNull(),
	details: text('details'),
});

export const gradingSchemes = sqliteTable('grading_schemes', {
	courseId: integer('course_id')
		.primaryKey()
		.references(() => courses.id, { onDelete: 'cascade' }),
	notes: text('notes', { mode: 'json' }).$type<string[]>().notNull().default([]),
	// Numeric target only: a syllabus letter-grade scale is not assumed.
	target: integer('target').notNull().default(9000),
});

export const gradingCategories = sqliteTable(
	'grading_categories',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		courseId: integer('course_id')
			.notNull()
			.references(() => courses.id, { onDelete: 'cascade' }),
		position: integer('position').notNull(),
		name: text('name').notNull(),
		// Integer hundredths of a percent. Null denotes a weight requiring correction.
		weight: integer('weight'),
		earned: real('earned'),
		possible: real('possible'),
		entries: text('entries', { mode: 'json' })
			.$type<import('@/domain/grades/score-entries').ScoreEntry[]>()
			.notNull()
			.default([]),
		sourcePage: integer('source_page'),
		sourceText: text('source_text'),
		edited: integer('edited', { mode: 'boolean' }).notNull().default(false),
	},
	(table) => [
		index('grading_categories_course_idx').on(table.courseId),
		check('grading_weight', sql`${table.weight} between 1 and 10000`),
		check('grading_earned', sql`${table.earned} between 0 and 1000000000`),
		check('grading_possible', sql`${table.possible} > 0 and ${table.possible} <= 1000000000`),
	],
);

export const professorsRelations = relations(professors, ({ many }) => ({
	courses: many(courses),
	officeHours: many(officeHours),
}));

export const officeHoursRelations = relations(officeHours, ({ one }) => ({
	professor: one(professors, { fields: [officeHours.professorId], references: [professors.id] }),
	course: one(courses, { fields: [officeHours.courseId], references: [courses.id] }),
}));

export const coursesRelations = relations(courses, ({ one, many }) => ({
	semester: one(semesters, { fields: [courses.semesterId], references: [semesters.id] }),
	professor: one(professors, { fields: [courses.professorId], references: [professors.id] }),
	reviewFields: many(courseReviewFields),
	officeHours: many(officeHours),
	events: many(events),
	files: many(files),
}));

export const filesRelations = relations(files, ({ one }) => ({
	semester: one(semesters, { fields: [files.semesterId], references: [semesters.id] }),
	course: one(courses, { fields: [files.courseId], references: [courses.id] }),
}));

export const eventsRelations = relations(events, ({ one }) => ({
	course: one(courses, { fields: [events.courseId], references: [courses.id] }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
	event: one(events, { fields: [notifications.eventId], references: [events.id] }),
	course: one(courses, { fields: [notifications.courseId], references: [courses.id] }),
}));

export const courseReviewFieldsRelations = relations(courseReviewFields, ({ one }) => ({
	course: one(courses, { fields: [courseReviewFields.courseId], references: [courses.id] }),
}));
