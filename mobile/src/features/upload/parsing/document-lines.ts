import type { PdfPageResult } from '@/features/pdf-reader/types';

export type SourceLine = { page: number; text: string };
const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const weekdayPatterns = weekdays.map(
	(day) => new RegExp(`\\b${day.split('').join('\\s*')}(s?)\\b`, 'gi'),
);

export function cleanLine(text: string) {
	let normalized = text
		.replace(/\u00a0/g, ' ')
		.replace(/[ \t]+/g, ' ')
		.trim();
	// PDFKit sometimes inserts spaces between glyph runs inside otherwise intact words.
	// Repair known labels only; arbitrary name/word joins would invent content.
	normalized = normalized
		.replace(/\bD\s+r\s*\./g, 'Dr.')
		.replace(/\bP\s+r\s+o\s+f\s*\./g, 'Prof.');
	weekdayPatterns.forEach((pattern, index) => {
		normalized = normalized.replace(pattern, (_, plural: string) => weekdays[index] + plural);
	});
	return normalized;
}

/** Split labelled table cells without mixing class locations, offices or email addresses. */
export function splitMetadataFields(lines: SourceLine[]): SourceLine[] {
	const label =
		/\b(?:meeting\s+times?|class\s+(?:times?|schedule|days|hours|location)|lecture\s+(?:times?|schedule|location)|office(?:\s+(?:hours?|location|room))?|location|classroom|room|email|e-mail|web\s*site|instructor|professor|lecturer|teaching\s+assistant(?:\s*\(TA\))?|TA|credit(?:\s+hours?)?s?)\s*:/gi;
	return lines.flatMap((line) => {
		const matches = [...line.text.matchAll(label)];
		if (matches.length < 2) return [line];
		const starts = [0, ...matches.map((match) => match.index!).filter((index) => index > 0)];
		return starts
			.map((start, index) => ({
				page: line.page,
				text: line.text.slice(start, starts[index + 1]).trim(),
			}))
			.filter((part) => part.text);
	});
}

export function isAcademicSection(text: string) {
	return /^(?:catalog\s+description|course\s+(?:description|objectives|outcomes|format|policies|schedule)|class\s+format|prerequisites?|corequisites?|goals|(?:student\s+)?learning\s+(?:outcomes|objectives)|topics\s+covered|grading|assessment|attendance|academic\s+integrity|policies|assignments|important\s+dates|communication\s+policy|campus\s+closure|unauthorized\s+use)\b/i.test(
		text,
	);
}

export function textLines(pages: PdfPageResult[]): SourceLine[] {
	return pages.flatMap((page) =>
		page.text
			.split(/\r?\n/)
			.map((text) => ({ page: page.page, text: cleanLine(text) }))
			.filter((line) => line.text),
	);
}

/** Supplement raw text with rows so a date and its table cell can be interpreted together. */
export function positionedRows(pages: PdfPageResult[]): SourceLine[] {
	return pages.flatMap((page) => {
		const rows: { y: number; height: number; spans: typeof page.spans }[] = [];
		for (const span of [...page.spans].sort(
			(a, b) => a.bounds.y - b.bounds.y || a.bounds.x - b.bounds.x,
		)) {
			if (span.bounds.height > 0.06 || !span.text.trim()) continue;
			const row = rows.at(-1);
			if (
				row &&
				Math.abs(row.y - span.bounds.y) <
					Math.max(0.002, Math.min(row.height, span.bounds.height) * 0.55)
			)
				row.spans.push(span);
			else rows.push({ y: span.bounds.y, height: span.bounds.height, spans: [span] });
		}
		return rows.map((row) => ({
			page: page.page,
			text: cleanLine(
				row.spans
					.sort((a, b) => a.bounds.x - b.bounds.x)
					.map((span) => span.text)
					.join(' '),
			),
		}));
	});
}
