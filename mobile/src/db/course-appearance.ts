import { eq } from 'drizzle-orm';

import { type CourseAppearance, isCourseColor, isCourseSymbol } from '@/lib/course-appearance';
import { courseColorOptions } from '@/lib/course-palette';

import { db } from './client';
import { courses } from './schema';

export function updateCourseAppearance(id: number, choice: CourseAppearance) {
	if (
		(choice.icon !== null && !isCourseSymbol(choice.icon)) ||
		(choice.color !== null && !isCourseColor(choice.color))
	)
		throw new Error('Choose an available course symbol and color.');
	const color = courseColorOptions.find((option) => option.value === choice.color);
	const changes = {
		...(choice.icon !== null ? { icon: choice.icon } : {}),
		...(color ? { accentColor: color.accentColor, iconBackground: color.iconBackground } : {}),
	};
	if (Object.keys(changes).length === 0) return;
	const result = db.update(courses).set(changes).where(eq(courses.id, id)).run();
	if (result.changes !== 1) throw new Error('This course is no longer available.');
}
