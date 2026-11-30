const monthNames = [
	'jan',
	'feb',
	'mar',
	'apr',
	'may',
	'jun',
	'jul',
	'aug',
	'sep',
	'oct',
	'nov',
	'dec',
];
const monthPattern =
	'(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';

export type DateMention = {
	raw: string;
	index: number;
	end: number;
	date: string;
	reason?: string;
};

function iso(year: number, month: number, day: number) {
	const date = new Date(Date.UTC(year, month - 1, day));
	return year >= 1900 &&
		year <= 2199 &&
		date.getUTCFullYear() === year &&
		date.getUTCMonth() === month - 1 &&
		date.getUTCDate() === day
		? `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
		: '';
}

/** Only a semester explicitly printed in the PDF supplies missing years. Never use today's year. */
export function findDates(text: string, semesterYear?: number): DateMention[] {
	const result: DateMention[] = [];
	function add(
		match: RegExpMatchArray,
		year: number | undefined,
		month: number,
		day: number,
		reason?: string,
	) {
		const index = match.index!;
		if (result.some((item) => index < item.end && index + match[0].length > item.index)) return;
		const date = year ? iso(year, month, day) : '';
		result.push({
			raw: match[0],
			index,
			end: index + match[0].length,
			date: reason ? '' : date,
			reason:
				reason ??
				(!year
					? 'The year is missing. Choose the date before including this event.'
					: !date
						? 'This date is invalid. Choose the correct date.'
						: undefined),
		});
	}
	for (const match of text.matchAll(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g))
		add(match, +match[1], +match[2], +match[3]);
	for (const match of text.matchAll(
		new RegExp(
			`\\b(${monthPattern})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`,
			'gi',
		),
	))
		add(
			match,
			match[3] ? +match[3] : semesterYear,
			monthNames.indexOf(match[1].slice(0, 3).toLowerCase()) + 1,
			+match[2],
		);
	for (const match of text.matchAll(
		new RegExp(
			`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthPattern})\\.?(?:,?\\s+(\\d{4}))?\\b`,
			'gi',
		),
	))
		add(
			match,
			match[3] ? +match[3] : semesterYear,
			monthNames.indexOf(match[2].slice(0, 3).toLowerCase()) + 1,
			+match[1],
		);
	for (const match of text.matchAll(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/g)) {
		const a = +match[1],
			b = +match[2];
		const year = match[3] ? (match[3].length === 4 ? +match[3] : undefined) : semesterYear;
		const reason =
			a <= 12 && b <= 12 && a !== b
				? `“${match[0]}” could use month/day or day/month. Choose the date.`
				: match[3]?.length === 2
					? 'This date uses a two-digit year. Choose the full date.'
					: undefined;
		add(match, year, a > 12 ? b : a, a > 12 ? a : b, reason);
	}
	return result.sort((a, b) => a.index - b.index);
}

const timePart = '(\\d{1,2})(?::([0-5]\\d))?\\s*([ap]\\.?m\\.?)?';
function minutes(hour: number, minute: number, period?: string) {
	if (period) {
		if (hour < 1 || hour > 12) return null;
		return ((hour % 12) + (period.toLowerCase().startsWith('p') ? 12 : 0)) * 60 + minute;
	}
	return hour <= 23 ? hour * 60 + minute : null;
}

export function timeRangeMentions(text: string) {
	const pattern = new RegExp(
		`\\b${timePart}\\s*(?:[-–—]|\\bto\\b)\\s*${timePart}(?![\\d:])`,
		'gi',
	);
	return [...text.matchAll(pattern)].map((match) => ({
		raw: match[0],
		clockKey: `${Number(match[1])}:${Number(match[2] ?? 0)}-${Number(match[4])}:${Number(match[5] ?? 0)}`,
	}));
}

export function findTimeRange(text: string): { start: number; end: number } | null {
	const match = new RegExp(
		`\\b${timePart}\\s*(?:[-–—]|\\bto\\b)\\s*${timePart}(?![\\d:])`,
		'i',
	).exec(text);
	if (!match) return null;
	const [, h1, m1 = '0', p1, h2, m2 = '0', p2] = match;
	let start = minutes(+h1, +m1, p1 ?? p2);
	let end = minutes(+h2, +m2, p2 ?? p1);
	if (start === null || end === null) return null;
	if (!p1 && !p2 && !/^0\d/.test(h1) && +h1 <= 12 && +h2 <= 12) return null;
	// A shared AM/PM suffix can span noon, as in 11–1 PM or 11 AM–1.
	if (start >= end && !p1 && p2 && start >= 720) start -= 720;
	if (start >= end && p1 && !p2 && end < 720) end += 720;
	return end > start && end < 1440 ? { start, end } : null;
}

export function stripTimeRange(text: string) {
	const match = new RegExp(
		`\\b${timePart}\\s*(?:[-–—]|\\bto\\b)\\s*${timePart}(?![\\d:])`,
		'i',
	).exec(text);
	return match && findTimeRange(match[0])
		? text.slice(0, match.index) + text.slice(match.index + match[0].length)
		: text;
}

export function findEventTime(text: string): string {
	const explicit = new RegExp(`\\b${timePart}(?![\\d:])`, 'gi');
	for (const match of text.matchAll(explicit)) {
		if (!match[3] && !(match[2] && (+match[1] > 12 || /^0\d/.test(match[1])))) continue;
		const value = minutes(+match[1], +(match[2] ?? 0), match[3]);
		if (value !== null)
			return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
	}
	if (/\bnoon\b/i.test(text)) return '12:00';
	// Midnight can mean either side of a date boundary, so leave it for review.
	return '';
}

export function findDays(text: string) {
	const found = new Set<string>();
	const names =
		/\b(Mon(?:day)?|Tu(?:e(?:sday|s)?)?|Wed(?:nesday|s)?|Th(?:u(?:rsday|rs)?)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)(?:s)?\b/gi;
	for (const match of text.matchAll(names)) {
		const index = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].indexOf(
			match[1].toLowerCase().startsWith('tu')
				? 'tue'
				: match[1].toLowerCase().startsWith('th')
					? 'thu'
					: match[1].slice(0, 3).toLowerCase(),
		);
		found.add(['M', 'T', 'W', 'Th', 'F', 'Sa', 'Su'][index]);
	}
	const compressed = /\b(?:MWF|MTWRF|TUTH|TTH|TR|MW|MF|TH|M|T|W|R|F)\b/gi;
	for (const match of text.matchAll(compressed)) {
		const codes = match[0].toUpperCase().replace(/TU/g, 'T').replace(/TH|R/g, 'r');
		for (const code of codes) found.add(code === 'r' ? 'Th' : code);
	}
	return ['M', 'T', 'W', 'Th', 'F', 'Sa', 'Su'].filter((day) => found.has(day)).join('');
}
