import { SyllaColors } from '../constants/palette';
import { type CourseAppearance, emptyAppearance, suggestCourseSymbol } from './course-appearance';

export const coursePalette = [
	{ accentColor: SyllaColors.blue, iconBackground: SyllaColors.paleBlue },
	{ accentColor: SyllaColors.forest, iconBackground: SyllaColors.green },
	{ accentColor: SyllaColors.violet, iconBackground: SyllaColors.purple },
	{ accentColor: SyllaColors.terracotta, iconBackground: SyllaColors.peach },
];

export const courseColorOptions = coursePalette.map((color, index) => ({
	...color,
	value: (['blue', 'green', 'purple', 'peach'] as const)[index],
	label: ['Blue', 'Green', 'Purple', 'Clay'][index],
}));

export function resolveCourseAppearance(
	code: string,
	title: string,
	choice: CourseAppearance | undefined,
	existing: { accentColor: string }[],
) {
	const selected = choice ?? emptyAppearance();
	const color =
		courseColorOptions.find((c) => c.value === selected.color) ?? nextCourseColor(existing);
	return {
		icon: selected.icon ?? suggestCourseSymbol(code, title),
		accentColor: color.accentColor,
		iconBackground: color.iconBackground,
	};
}

// Balance colors within a semester; the stored choice remains stable after deletion/reordering.
export function nextCourseColor(existing: { accentColor: string }[]) {
	return coursePalette.reduce((best, candidate) =>
		existing.filter((c) => c.accentColor.toLowerCase() === candidate.accentColor.toLowerCase())
			.length <
		existing.filter((c) => c.accentColor.toLowerCase() === best.accentColor.toLowerCase())
			.length
			? candidate
			: best,
	);
}
