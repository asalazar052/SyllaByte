import { and, asc, eq, notInArray } from 'drizzle-orm';

import { type GradingDraft, parseWeight } from '@/features/grades/grade-math';

import { db } from './client';
import { gradingCategories, gradingSchemes } from './schema';

export const gradingCategoriesQuery = (courseId: number) =>
	db
		.select()
		.from(gradingCategories)
		.where(eq(gradingCategories.courseId, courseId))
		.orderBy(asc(gradingCategories.position));
export const gradingSchemeQuery = (courseId: number) =>
	db.select().from(gradingSchemes).where(eq(gradingSchemes.courseId, courseId));
export type SavedGradingCategory = typeof gradingCategories.$inferSelect;
export function gradingDraft(rows: SavedGradingCategory[], notes: string[] = []): GradingDraft {
	return {
		notes,
		categories: rows.map((row) => ({
			id: String(row.id),
			name: row.name,
			weight: row.weight === null ? '' : String(row.weight / 100),
			edited: row.edited,
			source:
				row.sourcePage && row.sourceText
					? { page: row.sourcePage, text: row.sourceText }
					: undefined,
		})),
	};
}
export function gradingValues(courseId: number, draft: GradingDraft) {
	return draft.categories.map((c, position) => ({
		courseId,
		position,
		name: c.name.trim().slice(0, 120),
		weight: parseWeight(c.weight),
		sourcePage: c.source?.page ?? null,
		sourceText: c.source?.text ?? null,
		edited: c.edited ?? false,
	}));
}
export function saveGrading(courseId: number, draft: GradingDraft) {
	if (
		draft.categories.length > 50 ||
		draft.categories.some((c) => !c.name.trim() || c.name.trim().length > 120)
	)
		throw new Error(
			'Give every category a name of up to 120 characters and use no more than 50 categories.',
		);
	if (
		new Set(draft.categories.map((c) => c.name.trim().toLowerCase())).size !==
		draft.categories.length
	)
		throw new Error('Category names must be unique.');
	if (new Set(draft.categories.map((c) => c.id)).size !== draft.categories.length)
		throw new Error('Duplicate grading category. Try reopening the editor.');
	return db.transaction((tx) => {
		const current = tx
			.select()
			.from(gradingCategories)
			.where(eq(gradingCategories.courseId, courseId))
			.all();
		const ids = new Set(current.map((c) => String(c.id)));
		const keep = draft.categories.filter((c) => ids.has(c.id)).map((c) => Number(c.id));
		tx.delete(gradingCategories)
			.where(
				keep.length
					? and(
							eq(gradingCategories.courseId, courseId),
							notInArray(gradingCategories.id, keep),
						)
					: eq(gradingCategories.courseId, courseId),
			)
			.run();
		const values = gradingValues(courseId, draft);
		values.forEach((value, i) => {
			if (ids.has(draft.categories[i].id))
				tx.update(gradingCategories)
					.set(value)
					.where(
						and(
							eq(gradingCategories.id, Number(draft.categories[i].id)),
							eq(gradingCategories.courseId, courseId),
						),
					)
					.run();
			else tx.insert(gradingCategories).values(value).run();
		});
		tx.insert(gradingSchemes)
			.values({ courseId, notes: draft.notes })
			.onConflictDoUpdate({ target: gradingSchemes.courseId, set: { notes: draft.notes } })
			.run();
	});
}
export function saveCategoryPoints(
	courseId: number,
	id: number,
	field: 'earned' | 'possible',
	value: number | null,
) {
	if (
		value !== null &&
		(!Number.isFinite(value) ||
			value < 0 ||
			value > 1_000_000_000 ||
			(field === 'possible' && value === 0))
	)
		throw new Error('Enter valid points. Possible points must be above zero.');
	const result = db
		.update(gradingCategories)
		.set({ [field]: value })
		.where(and(eq(gradingCategories.id, id), eq(gradingCategories.courseId, courseId)))
		.run();
	if (!result.changes) throw new Error('This category no longer exists. Reopen the calculator.');
}

// Commit a completed category together so observers never see half of an edited pair.
export function saveScorePoints(
	courseId: number,
	id: number,
	earned: number | null,
	possible: number | null,
) {
	if (
		[earned, possible].some(
			(value) =>
				value !== null && (!Number.isFinite(value) || value < 0 || value > 1_000_000_000),
		) ||
		possible === 0
	)
		throw new Error('Enter valid points. Possible points must be above zero.');
	const result = db
		.update(gradingCategories)
		.set({ earned, possible })
		.where(and(eq(gradingCategories.id, id), eq(gradingCategories.courseId, courseId)))
		.run();
	if (!result.changes) throw new Error('This category no longer exists. Reopen the calculator.');
}
