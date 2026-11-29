import { type SavedGradingCategory } from '@/db/queries';

import { type GradingDraft, parseWeight } from './grade-math';

// The grading categories as the review form and the grading editor edit them: text in, text out.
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
