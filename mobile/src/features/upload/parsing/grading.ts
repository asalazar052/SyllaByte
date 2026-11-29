import { emptyGrading, type GradingDraft, gradingProblem } from '@/features/grades/grade-math';
import type { PdfReadResult } from '@/features/pdf-reader/types';

import { cleanLine, positionedRows, type SourceLine, textLines } from './document-lines';

const CATEGORY =
	/\b(?:exams?|midterms?|finals?|quizzes|quiz|assignments?|homework|projects?|papers?|essays?|labs?|reports?|participation|attendance|presentations?|discussion|readings?|reflections?|problem\s+sets?|citizenship|stage\s+\d+)\b/i;
const HEADING =
	/^(?:(?:course|final)\s+)?(?:grading(?:\s+(?:breakdown|distribution|scheme|criteria|policy|and\s+evaluation))?|grades?|grade\s+(?:breakdown|distribution|weights|determination)|evaluation(?:\s+(?:methods|criteria))?|assessment(?:s|\s+(?:weights|breakdown))?)(?:\s*[:.]|\s*$)/i;
const STOP =
	/^(?:textbooks?|required\s+materials?|contacting|course\s+(?:requirements|schedule|accommodations)|learning|office|instructor|professor|grading\s+(?:disputes|scale)|late\s+(?:work|assignments)|academic|technology|polic(?:y|ies))\b/i;
const EXCLUDE =
	/\b(?:late|penalt\w*|extra\s+credit|bonus|below|above|over\s+\d|rounding|percentile|for\s+example)\b|^(?:[ABCDF][+-]?\s*[:=]|formatted:|deleted:|total\b)/i;
const WORD_NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const key = (name: string) =>
	name
		.toLowerCase()
		.replace(/[^a-z0-9]/g, '')
		.replace(/s$/, '');
function candidate(line: SourceLine) {
	if (EXCLUDE.test(line.text)) return null;
	const matches = [...line.text.matchAll(/(\d+(?:\.\d{1,2})?)\s*%/g)];
	if (matches.length !== 1) return null;
	const match = matches[0];
	const weight = Number(match[1]);
	if (!(weight > 0 && weight <= 100)) return null;
	let name = line.text
		.slice(0, match.index)
		.replace(/^\s*(?:[•*\-]|\d+[.)])\s*/, '')
		.replace(/[\s:=(.\-–—]+$/g, '')
		.trim();
	if (!name || name.length > 120 || !CATEGORY.test(name)) return null;
	let effective = weight;
	if (/\beach\b/i.test(line.text)) {
		const count =
			/\b(\d+|one|two|three|four|five|six)\s+(?:exams?|midterms?|quizzes|assignments?|projects?|papers?|labs?)\b/i.exec(
				name,
			);
		if (!count) return null;
		effective *= WORD_NUMBERS[count[1].toLowerCase()] ?? Number(count[1]);
		if (effective > 100) return null;
	}
	// Strip prose joining the label to the percentage, retaining the category name.
	name = name
		.replace(
			/\s+(?:(?:are|is|will\s+be)\s+)?(?:worth|weighted\s+at|count(?:s)?\s+for|constitute(?:s)?|account(?:s)?\s+for|make(?:s)?\s+up)\s*$/i,
			'',
		)
		.trim();
	if (name.split(/\s+/).length > 12) return null;
	return {
		id: '',
		name,
		weight: String(Math.round(effective * 100) / 100),
		source: { page: line.page, text: line.text.slice(0, 1000) },
	};
}
function scan(lines: SourceLine[]): GradingDraft {
	lines = lines.flatMap((line) => {
		if ((line.text.match(/%/g)?.length ?? 0) < 2) return [line];
		const parts = line.text.split(/\s*[;|]\s*|,\s*(?=[A-Za-z])/);
		return parts.length > 1 && parts.every((text) => (text.match(/%/g)?.length ?? 0) === 1)
			? parts.map((text) => ({ page: line.page, text }))
			: [line];
	});
	const result = emptyGrading();
	let remaining = 0;
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		if (HEADING.test(line.text)) remaining = 45;
		else if (STOP.test(line.text)) remaining = 0;
		else remaining = Math.max(0, remaining - 1);
		if (
			!remaining &&
			!/\b(?:worth|weighted\s+at|of\s+(?:your|the|course|final)\s+grade|count(?:s)?\s+for)\b/i.test(
				line.text,
			)
		)
			continue;
		let entry = candidate(line);
		const next = lines[i + 1];
		if (
			!entry &&
			next?.page === line.page &&
			CATEGORY.test(line.text) &&
			!EXCLUDE.test(line.text) &&
			!/%/.test(line.text) &&
			/^\d+(?:\.\d{1,2})?\s*%$/.test(next.text)
		) {
			entry = candidate({ page: line.page, text: `${line.text} ${next.text}` });
			if (entry) i++;
		}
		if (!entry) continue;
		const existing = result.categories.find((c) => key(c.name) === key(entry.name));
		if (existing) {
			if (existing.weight !== entry.weight) {
				existing.weight = '';
				existing.source!.text =
					`${existing.source!.text} | Page ${entry.source.page}: ${entry.source.text}`.slice(
						0,
						1000,
					);
				result.notes.push(
					`Conflicting weights for ${entry.name}. Check the source before using this calculator.`,
				);
			}
			continue;
		}
		if (result.categories.length < 50)
			result.categories.push({ ...entry, id: `grading-${result.categories.length}` });
	}
	// Keep a parent category rather than also counting the stages that explicitly sum to it.
	for (let i = 0; i < result.categories.length; i++) {
		const parent = result.categories[i];
		const children = [];
		for (const child of result.categories.slice(i + 1)) {
			const nestedStage = /^stage\s+\d+/i.test(child.name);
			const nestedExam =
				/^(?:exams?|midterms?)$/i.test(parent.name) &&
				/^(?:exam|midterm)\s*\d+/i.test(child.name);
			if (!nestedStage && !nestedExam) break;
			children.push(child);
		}
		if (
			children.length &&
			Math.abs(
				children.reduce((sum, c) => sum + Number(c.weight), 0) - Number(parent.weight),
			) < 0.001
		) {
			result.categories.splice(i + 1, children.length);
		}
	}
	return result;
}

export function parseGrading(document: PdfReadResult): GradingDraft {
	const pages = document.pages.filter((p) => p.status !== 'failed');
	const lines = textLines(pages);
	const raw = scan(lines);
	const rows = scan(positionedRows(pages));
	// Prefer intact text; geometry is a fallback when labels and weights are in separate columns.
	const result =
		raw.notes.length || !gradingProblem(raw)
			? raw
			: !gradingProblem(rows)
				? rows
				: raw.categories.length
					? raw
					: rows;
	const policy = lines.findIndex((l) =>
		/\b(?:drop(?:ped)?\s+(?:the\s+)?(?:lowest|\d+)|replace\w*\s+.*exam|must\s+pass|minimum\s+of\s+one\s+exam|extra\s+credit)\b/i.test(
			l.text,
		),
	);
	if (policy >= 0)
		result.notes.push(
			`Additional grading policy (page ${lines[policy].page}): ${cleanLine(
				lines
					.slice(policy, policy + 3)
					.filter((l) => l.page === lines[policy].page)
					.map((l) => l.text)
					.join(' '),
			).slice(
				0,
				750,
			)}. Apply any policy adjustments to your entered points; this calculator uses category weights only.`,
		);
	result.notes = [...new Set(result.notes)];
	return result;
}
