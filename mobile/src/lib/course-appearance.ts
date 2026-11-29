import type { AppIconName } from '@/components/ui/app-icon';

export const courseSymbols = [
	{ value: 'courses', label: 'Book' },
	{ value: 'brain', label: 'Brain' },
	{ value: 'sigma', label: 'Math' },
	{ value: 'sprout', label: 'Nature' },
	{ value: 'feather', label: 'Writing' },
	{ value: 'materials', label: 'Library' },
	{ value: 'calculator', label: 'Numbers' },
	{ value: 'graduationCap', label: 'Study' },
] as const satisfies readonly { value: AppIconName; label: string }[];
export type CourseSymbol = (typeof courseSymbols)[number]['value'];
export const courseColorNames = ['blue', 'green', 'purple', 'peach'] as const;
export type CourseColorName = (typeof courseColorNames)[number];
export type CourseAppearance = { icon: CourseSymbol | null; color: CourseColorName | null };
export const emptyAppearance = (): CourseAppearance => ({ icon: null, color: null });
export const isCourseSymbol = (value: unknown): value is CourseSymbol =>
	courseSymbols.some((s) => s.value === value);
export const isCourseColor = (value: unknown): value is CourseColorName =>
	courseColorNames.some((c) => c === value);

export function suggestCourseSymbol(code: string, title: string): CourseSymbol {
	const prefix = /^\s*([A-Za-z]+)/.exec(code)?.[1]?.toUpperCase() ?? '';
	if (['CS', 'CSCE', 'CSE', 'CPSC', 'COMP', 'CIS', 'IT', 'PSYC', 'PSY'].includes(prefix))
		return 'brain';
	if (['MATH', 'STAT', 'STATS', 'PHYS', 'PHYSICS'].includes(prefix)) return 'sigma';
	if (['BIO', 'BIOL', 'BIOS', 'ENVS', 'BOT', 'AGRI'].includes(prefix)) return 'sprout';
	if (['ENG', 'ENGL', 'LIT', 'WRIT'].includes(prefix)) return 'feather';
	if (['HIST', 'PLSC', 'POLS', 'PHIL', 'SOC'].includes(prefix)) return 'materials';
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
	if (/\b(?:history|government|politics|philosophy|sociology)\b/i.test(title)) return 'materials';
	return 'courses';
}
