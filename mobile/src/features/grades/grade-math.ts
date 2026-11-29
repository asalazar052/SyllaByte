import type { ExtractionSource } from '@/lib/review-draft';

export type GradingCategoryDraft = {
	id: string;
	name: string;
	weight: string;
	source?: ExtractionSource;
	edited?: boolean;
};
export type GradingDraft = { categories: GradingCategoryDraft[]; notes: string[] };
export const emptyGrading = (): GradingDraft => ({ categories: [], notes: [] });

// Percent weights use integer hundredths, so 12.5% is 1250 and a full course is 10000.
export function parseWeight(value: string): number | null {
	if (!/^\d+(?:[.,]\d{1,2})?$/.test(value.trim())) return null;
	const n = Math.round(Number(value.trim().replace(',', '.')) * 100);
	return n > 0 && n <= 10000 ? n : null;
}
export function parsePoints(value: string): number | null {
	if (!/^\d+(?:[.,]\d*)?$/.test(value.trim())) return null;
	const n = Number(value.trim().replace(',', '.'));
	return Number.isFinite(n) && n >= 0 && n <= 1_000_000_000 ? n : null;
}
export const formatWeight = (value: number) => `${value / 100}%`;
export function gradingProblem(draft: GradingDraft): string | null {
	if (!draft.categories.length)
		return 'No grading categories found. Add categories or read your syllabus.';
	if (draft.categories.length > 50) return 'Use no more than 50 grading categories.';
	if (draft.categories.some((c) => !c.name.trim() || c.name.trim().length > 120))
		return 'Give each category a name of up to 120 characters.';
	if (
		new Set(draft.categories.map((c) => c.name.trim().toLowerCase())).size !==
		draft.categories.length
	)
		return 'Category names must be unique.';
	const weights = draft.categories.map((c) => parseWeight(c.weight));
	if (weights.some((w) => w === null))
		return 'Each weight must be above 0% and no more than 100%, with up to two decimal places.';
	const total = weights.reduce<number>((sum, w) => sum + (w ?? 0), 0);
	if (total !== 10000)
		return `Weights total ${formatWeight(total)}. Check your syllabus and adjust them to total 100%.`;
	return null;
}
export type GradeEntry = { weight: number | null; earned: number | null; possible: number | null };
export function canPlanLastCategory(entries: GradeEntry[]) {
	return (
		entries.length > 1 &&
		calculateGrade(entries).validWeights &&
		entries.filter(
			(entry) => entry.earned === null || entry.possible === null || entry.possible <= 0,
		).length === 1
	);
}
export function calculateGrade(entries: GradeEntry[]) {
	const validWeights =
		entries.length > 0 &&
		entries.every(
			(e) =>
				e.weight !== null &&
				Number.isInteger(e.weight) &&
				e.weight > 0 &&
				e.weight <= 10000,
		) &&
		entries.reduce((s, e) => s + (e.weight ?? 0), 0) === 10000;
	let contribution = 0;
	let enteredWeight = 0;
	for (const entry of entries) {
		if (
			entry.weight === null ||
			entry.earned === null ||
			entry.possible === null ||
			!Number.isFinite(entry.earned) ||
			!Number.isFinite(entry.possible) ||
			entry.earned < 0 ||
			entry.possible <= 0
		)
			continue;
		contribution += (entry.earned / entry.possible) * 100 * entry.weight;
		enteredWeight += entry.weight;
	}
	return {
		grade: validWeights && enteredWeight > 0 ? contribution / enteredWeight : null,
		enteredWeight,
		validWeights,
	};
}

export type TargetEstimate =
	| { status: 'invalid-weights' }
	| { status: 'invalid-target' }
	| { status: 'complete'; reached: boolean }
	| { status: 'needed' | 'unreachable' | 'secured'; required: number; remainingWeight: number };

/** Scenario: entered category averages stay fixed; only blank categories can change. */
export function calculateTarget(entries: GradeEntry[], target: number): TargetEstimate {
	const current = calculateGrade(entries);
	if (!current.validWeights) return { status: 'invalid-weights' };
	if (!Number.isFinite(target) || target < 0 || target > 100) return { status: 'invalid-target' };
	const remainingWeight = 10000 - current.enteredWeight;
	const contribution = ((current.grade ?? 0) * current.enteredWeight) / 10000;
	if (remainingWeight === 0)
		return { status: 'complete', reached: contribution + 1e-9 >= target };
	const required = (target - contribution) / (remainingWeight / 10000);
	return {
		status: required <= 1e-9 ? 'secured' : required > 100 + 1e-9 ? 'unreachable' : 'needed',
		required: Math.max(0, required),
		remainingWeight,
	};
}
