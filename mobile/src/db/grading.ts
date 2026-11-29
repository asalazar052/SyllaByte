import { and, asc, eq, notInArray } from 'drizzle-orm';

import { type GradingDraft, parseWeight } from '@/features/grades/grade-math';
import { entryTotals, type ScoreEntry } from '@/features/grades/score-entries';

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

export function saveScoreEntries(courseId: number, id: number, entries: ScoreEntry[]) {
	if (
		entries.length > 500 ||
		new Set(entries.map((e) => e.id)).size !== entries.length ||
		entries.some(
			(entry) =>
				!entry.id ||
				entry.id.length > 80 ||
				!entry.name.trim() ||
				entry.name.trim().length > 120 ||
				[entry.earned, entry.possible].some(
					(n) => n !== null && (!Number.isFinite(n) || n < 0 || n > 1_000_000_000),
				) ||
				entry.possible === 0,
		)
	)
		throw new Error('Enter a name and valid points for every entry.');
	const totals = entryTotals(entries);
	if ((totals.earned ?? 0) > 1_000_000_000 || (totals.possible ?? 0) > 1_000_000_000)
		throw new Error('Category totals must not exceed one billion points.');
	const result = db
		.update(gradingCategories)
		.set({
			entries: entries.map((entry) => ({ ...entry, name: entry.name.trim() })),
			...totals,
		})
		.where(and(eq(gradingCategories.id, id), eq(gradingCategories.courseId, courseId)))
		.run();
	if (!result.changes) throw new Error('This category no longer exists. Reopen the calculator.');
}

export function saveGradeTarget(courseId: number, target: number) {
	if (!Number.isInteger(target) || target < 0 || target > 10000)
		throw new Error('Choose a target between 0% and 100%.');
	db.insert(gradingSchemes)
		.values({ courseId, target, notes: [] })
		.onConflictDoUpdate({ target: gradingSchemes.courseId, set: { target } })
		.run();
}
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
	const row = db
		.select()
		.from(gradingCategories)
		.where(and(eq(gradingCategories.id, id), eq(gradingCategories.courseId, courseId)))
		.get();
	if (!row) throw new Error('This category no longer exists. Reopen the calculator.');
	saveScorePoints(
		courseId,
		id,
		field === 'earned' ? value : row.earned,
		field === 'possible' ? value : row.possible,
	);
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
		.set({
			earned,
			possible,
			entries:
				earned !== null || possible !== null
					? [{ id: 'previous', name: 'Previous total', earned, possible }]
					: [],
		})
		.where(and(eq(gradingCategories.id, id), eq(gradingCategories.courseId, courseId)))
		.run();
	if (!result.changes) throw new Error('This category no longer exists. Reopen the calculator.');
}
