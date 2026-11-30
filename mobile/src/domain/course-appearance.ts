// How a course looks: its icon, the tinted square behind it, and its color on the calendar. The picker on the
// course page, the one on the review form, and the look a new course gets by itself all read from here.
import type { AppIconName } from '@/components/ui/app-icon';

import { SyllaColors } from '../constants/palette';

// What a course's icon can be. The icons are drawn in navy, so the backgrounds below are all light tints that
// keep them readable.
export const COURSE_ICON_OPTIONS = [
	{ name: 'courses', label: 'Books' },
	{ name: 'graduationCap', label: 'Graduation cap' },
	{ name: 'sigma', label: 'Sigma' },
	{ name: 'calculator', label: 'Calculator' },
	{ name: 'chartLine', label: 'Chart' },
	{ name: 'flask', label: 'Flask' },
	{ name: 'atom', label: 'Atom' },
	{ name: 'sprout', label: 'Sprout' },
	{ name: 'brain', label: 'Brain' },
	{ name: 'code', label: 'Code' },
	{ name: 'globe', label: 'Globe' },
	{ name: 'landmark', label: 'Landmark' },
	{ name: 'feather', label: 'Feather' },
	{ name: 'palette', label: 'Palette' },
	{ name: 'music', label: 'Music' },
	{ name: 'lightbulb', label: 'Lightbulb' },
	{ name: 'heartPulse', label: 'Heart' },
	{ name: 'compass', label: 'Compass' },
] as const satisfies readonly { name: AppIconName; label: string }[];
export type CourseSymbol = (typeof COURSE_ICON_OPTIONS)[number]['name'];

// Each background comes with a darker color of the same family, which becomes the course's color on the
// calendar. Only the background is shown in the pickers.
export const COURSE_COLOR_OPTIONS = [
	{ name: 'blue', background: SyllaColors.paleBlue, accent: SyllaColors.blue, label: 'Blue' },
	{
		name: 'steel',
		background: SyllaColors.softBlue,
		accent: SyllaColors.navy,
		label: 'Steel blue',
	},
	{ name: 'mint', background: SyllaColors.mint, accent: SyllaColors.teal, label: 'Mint' },
	{ name: 'green', background: SyllaColors.green, accent: SyllaColors.forest, label: 'Green' },
	{ name: 'butter', background: SyllaColors.butter, accent: SyllaColors.ochre, label: 'Butter' },
	{
		name: 'peach',
		background: SyllaColors.peach,
		accent: SyllaColors.terracotta,
		label: 'Peach',
	},
	{ name: 'blush', background: SyllaColors.blush, accent: SyllaColors.rose, label: 'Blush' },
	{
		name: 'purple',
		background: SyllaColors.purple,
		accent: SyllaColors.violet,
		label: 'Lavender',
	},
] as const;
export type CourseColorName = (typeof COURSE_COLOR_OPTIONS)[number]['name'];

// What a review draft carries. Null means "pick one for me".
export type CourseAppearance = { icon: CourseSymbol | null; color: CourseColorName | null };
export const emptyAppearance = (): CourseAppearance => ({ icon: null, color: null });
export const isCourseSymbol = (value: unknown): value is CourseSymbol =>
	COURSE_ICON_OPTIONS.some((option) => option.name === value);
export const isCourseColor = (value: unknown): value is CourseColorName =>
	COURSE_COLOR_OPTIONS.some((option) => option.name === value);

// The colors a new course is given when nobody chooses one, so the first few courses of a semester don't look
// alike. Every color stays available to choose by hand.
export const coursePalette = (['blue', 'green', 'purple', 'peach'] as const).map((name) => {
	const option = COURSE_COLOR_OPTIONS.find((o) => o.name === name)!;
	return { accentColor: option.accent, iconBackground: option.background };
});

export function suggestCourseSymbol(code: string, title: string): CourseSymbol {
	const prefix = /^\s*([A-Za-z]+)/.exec(code)?.[1]?.toUpperCase() ?? '';
	if (['CS', 'CSCE', 'CSE', 'CPSC', 'COMP', 'CIS', 'IT', 'PSYC', 'PSY'].includes(prefix))
		return 'brain';
	if (['MATH', 'STAT', 'STATS', 'PHYS', 'PHYSICS'].includes(prefix)) return 'sigma';
	if (['BIO', 'BIOL', 'BIOS', 'ENVS', 'BOT', 'AGRI'].includes(prefix)) return 'sprout';
	if (['ENG', 'ENGL', 'LIT', 'WRIT'].includes(prefix)) return 'feather';
	if (['HIST', 'PLSC', 'POLS', 'PHIL', 'SOC'].includes(prefix)) return 'landmark';
	if (
		/\b(?:programm?ing|comput(?:er|ing|ability)|software|algorithms?|data\s+structures|formal\s+languages|psychology)\b/i.test(
			title,
		)
	)
		return 'brain';
	if (/\b(?:calculus|algebra|geometry|statistics|mathematics|physics)\b/i.test(title))
		return 'sigma';
	if (/\b(?:biology|botany|ecology|environmental|agriculture)\b/i.test(title)) return 'sprout';
	if (/\b(?:literature|writing|composition|poetry)\b/i.test(title)) return 'feather';
	if (/\b(?:history|government|politics|philosophy|sociology)\b/i.test(title)) return 'landmark';
	return 'courses';
}

// The look a course is saved with: what was chosen, and for what wasn't, a symbol that suits the course and
// the color its semester has the least of.
export function resolveCourseAppearance(
	code: string,
	title: string,
	choice: CourseAppearance | undefined,
	existing: { accentColor: string }[],
) {
	const selected = choice ?? emptyAppearance();
	const chosen = COURSE_COLOR_OPTIONS.find((option) => option.name === selected.color);
	const next = chosen ? undefined : nextCourseColor(existing);
	return {
		icon: selected.icon ?? suggestCourseSymbol(code, title),
		accentColor: chosen?.accent ?? next!.accentColor,
		iconBackground: chosen?.background ?? next!.iconBackground,
	};
}

// Balance colors within a semester; the stored choice remains stable after deletion/reordering.
export function nextCourseColor(existing: { accentColor: string }[]) {
	const used = (color: { accentColor: string }) =>
		existing.filter((c) => c.accentColor.toLowerCase() === color.accentColor.toLowerCase())
			.length;
	return coursePalette.reduce((best, candidate) =>
		used(candidate) < used(best) ? candidate : best,
	);
}
