import { and, eq, ne, sql } from 'drizzle-orm';

import { invalidateTables } from '@/db/change-bus';
import { db } from '@/db/client';
import {
	courseMaterials,
	courses,
	events,
	files,
	officeHours,
	professors,
	semesters,
} from '@/db/schema';
import { removeSyllabus } from '@/lib/syllabus-storage';

import {
	COURSE_COLOR_OPTIONS,
	type CourseAppearance,
	isCourseColor,
	isCourseSymbol,
} from '../course-appearance';
import { catchUpReminders } from './notifications';

type CourseEdit = Pick<
	typeof courses.$inferInsert,
	'days' | 'startTime' | 'endTime' | 'location' | 'credits'
>;
type ProfessorEdit = Partial<Omit<typeof professors.$inferInsert, 'id'>>;
type OfficeHoursEdit = Omit<typeof officeHours.$inferInsert, 'id' | 'professorId' | 'courseId'>;

export function updateCourse(id: number, values: CourseEdit) {
	db.update(courses).set(values).where(eq(courses.id, id)).run();
}

// Changes how a course looks: its icon, and the color behind it with its darker partner on the calendar. A
// choice left null keeps what the course has.
export function updateCourseAppearance(id: number, choice: Partial<CourseAppearance>) {
	const { icon = null, color = null } = choice;
	if ((icon !== null && !isCourseSymbol(icon)) || (color !== null && !isCourseColor(color)))
		throw new Error('Choose an available course symbol and color.');
	const option = COURSE_COLOR_OPTIONS.find((o) => o.name === color);
	const changes = {
		...(icon !== null ? { icon } : {}),
		...(option ? { accentColor: option.accent, iconBackground: option.background } : {}),
	};
	if (Object.keys(changes).length === 0) return;
	const result = db.update(courses).set(changes).where(eq(courses.id, id)).run();
	if (result.changes !== 1) throw new Error('This course is no longer available.');
}

export const COURSE_CODE_MAX_LENGTH = 40;

// Changes a course's code. Two courses in the same semester can't share one (the same rule saving a syllabus
// applies, ignoring capitals), so a code that another course there already has is refused. Everything that shows
// the code reads it from the course, so it changes everywhere at once. Notifications already in the list keep the
// code they were written with, as a record of what they said then.
export function updateCourseCode(id: number, code: string) {
	const trimmed = code.trim();
	if (!trimmed || trimmed.length > COURSE_CODE_MAX_LENGTH)
		throw new Error(`Enter a course code of up to ${COURSE_CODE_MAX_LENGTH} characters.`);
	db.transaction((tx) => {
		const course = tx
			.select({ semesterId: courses.semesterId })
			.from(courses)
			.where(eq(courses.id, id))
			.get();
		if (!course) throw new Error('This course is no longer available.');
		const taken = tx
			.select({ id: courses.id })
			.from(courses)
			.where(
				and(
					eq(courses.semesterId, course.semesterId),
					ne(courses.id, id),
					sql`lower(${courses.code}) = lower(${trimmed})`,
				),
			)
			.get();
		if (taken) throw new Error('Another course in this semester already uses that code.');
		tx.update(courses).set({ code: trimmed }).where(eq(courses.id, id)).run();
	});
}

export function updateCourseTitle(id: number, title: string) {
	const trimmed = title.trim();
	if (!trimmed || trimmed.length > 200)
		throw new Error('Enter a title between 1 and 200 characters.');
	const result = db.update(courses).set({ title: trimmed }).where(eq(courses.id, id)).run();
	if (result.changes !== 1) throw new Error('This course is no longer available.');
}

export function updateProfessor(id: number, values: ProfessorEdit) {
	db.update(professors).set(values).where(eq(professors.id, id)).run();
}

// Adds, updates, or (when every cell is empty) removes a professor's office hours for a course.
export function saveOfficeHours(professorId: number, courseId: number, values: OfficeHoursEdit) {
	if (Object.values(values).every((value) => value === null || value === undefined)) {
		db.delete(officeHours)
			.where(
				and(eq(officeHours.professorId, professorId), eq(officeHours.courseId, courseId)),
			)
			.run();
		return;
	}
	db.insert(officeHours)
		.values({ professorId, courseId, ...values })
		.onConflictDoUpdate({
			target: [officeHours.professorId, officeHours.courseId],
			set: values,
		})
		.run();
}

// Deletes a course along with its dates, materials, review fields, office hours and files, and the
// professor if no other course uses them. When it was the last course in its semester, the semester is deleted
// too, since an empty one has nothing left to show. The retained PDF is removed last: if that fails, the database
// changes roll back so the delete can be retried.
export function deleteCourse(id: number) {
	// Its items go with it, so reminders that went off for them are recorded first.
	catchUpReminders();
	db.transaction((tx) => {
		const course = tx.select().from(courses).where(eq(courses.id, id)).get();
		if (!course) return;

		const copies = tx
			.select({ path: files.storagePath })
			.from(files)
			.where(eq(files.courseId, id))
			.all();

		// Foreign keys cascade to dates, materials, review fields, office hours, and files.
		tx.delete(courses).where(eq(courses.id, id)).run();
		if (course.professorId !== null) {
			const shared = tx
				.select({ id: courses.id })
				.from(courses)
				.where(eq(courses.professorId, course.professorId))
				.limit(1)
				.get();
			if (!shared) tx.delete(professors).where(eq(professors.id, course.professorId)).run();
		}
		const siblings = tx
			.select({ id: courses.id })
			.from(courses)
			.where(eq(courses.semesterId, course.semesterId))
			.limit(1)
			.get();
		if (!siblings) tx.delete(semesters).where(eq(semesters.id, course.semesterId)).run();
		for (const { path } of copies) {
			if (!path) continue;
			const shared = tx
				.select({ id: files.id })
				.from(files)
				.where(eq(files.storagePath, path))
				.limit(1)
				.get();
			// Run cleanup last. If it fails, roll back the database changes for retry.
			if (!shared) removeSyllabus(path);
		}
	});
	// The cascades above delete rows in other tables. They are marked as changed by hand, so screens showing
	// them refresh without relying on the database to report every cascaded row.
	invalidateTables(events, files, courseMaterials, officeHours, professors, semesters);
}
