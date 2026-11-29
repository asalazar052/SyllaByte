import { and, eq } from 'drizzle-orm';

import { db } from './client';
import {
	courseReviewFields,
	courses,
	events,
	officeHours,
	professors,
	settings,
	SETTINGS_ID,
} from './schema';

type CourseEdit = Pick<
	typeof courses.$inferInsert,
	'days' | 'startTime' | 'endTime' | 'location' | 'credits'
>;
type ProfessorEdit = Partial<Omit<typeof professors.$inferInsert, 'id'>>;
type SettingsEdit = Partial<Omit<typeof settings.$inferInsert, 'id'>>;
type OfficeHoursEdit = Omit<typeof officeHours.$inferInsert, 'id' | 'professorId' | 'courseId'>;

// Adds a dated item to the calendar.
export function addEvent(values: Omit<typeof events.$inferInsert, 'id'>) {
	db.insert(events).values(values).run();
}

export function updateEvent(id: number, values: Partial<Omit<typeof events.$inferInsert, 'id'>>) {
	db.update(events).set(values).where(eq(events.id, id)).run();
}

// Removes a dated item from the calendar. Its reminder goes with it: ReminderSync reschedules when events change.
export function deleteEvent(id: number) {
	db.delete(events).where(eq(events.id, id)).run();
}

export function updateSettings(values: SettingsEdit) {
	db.update(settings).set(values).where(eq(settings.id, SETTINGS_ID)).run();
}

export function updateCourse(id: number, values: CourseEdit) {
	db.update(courses).set(values).where(eq(courses.id, id)).run();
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

export function updateReviewField(id: number, value: string) {
	db.update(courseReviewFields)
		.set({ value: value.trim() })
		.where(eq(courseReviewFields.id, id))
		.run();
}
