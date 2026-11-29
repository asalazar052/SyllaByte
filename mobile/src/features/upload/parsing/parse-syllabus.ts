import type { EventType } from '@/db/schema';
import type { PdfReadResult } from '@/features/pdf-reader/types';
import { type CourseDraft, createEmptyDraft, type ExtractionSource } from '@/lib/review-draft';

import type { ExtractionResult } from '../extraction-state';
import { parseCourseSchedule } from './course-schedule';
import { findDates, findEventTime, findTimeRange, stripTimeRange } from './dates-and-times';
import {
	isAcademicSection,
	positionedRows,
	type SourceLine,
	splitMetadataFields,
	textLines,
} from './document-lines';
import { parseGrading } from './grading';
import { parseMaterials } from './materials';

const EVENT =
	/\b(exam|midterm|final|quiz|assignment|homework|hw|problem\s+set|project|paper|essay|lab\s+report|presentation|deadline|due|withdraw\w*|registration|register|orientation|break|no\s+class|holiday|last\s+day|first\s+day)\b/i;
const RELATIVE =
	/\b(?:week\s+\d+|every\s+\w+|TBD|TBA|to be (?:announced|determined)|next\s+\w+)\b/i;
const META =
	/^(?:syllabus|course\s+(?:syllabus|description|objectives|policies)|(?:fall|spring|summer|winter|autumn)\s+\d{4}|instructor|professor|lecturer|office|email|e-mail|credits?|prerequisites?|section|CRN|class\s+(?:time|days|location)|meeting|schedule|department|university|college)\b/i;

type Scalar = Exclude<keyof CourseDraft, 'dates' | 'materials' | 'grading' | 'appearance'>;
const forbiddenCodes = new Set([
	'FALL',
	'SPRING',
	'SUMMER',
	'WINTER',
	'AUTUMN',
	'ISBN',
	'ROOM',
	'PHONE',
	'CHAPTER',
	'WEEK',
	'EXAM',
	'PAGE',
	'SECTION',
	'HTTP',
	'HTTPS',
	'AM',
	'PM',
	'MWF',
	'TTH',
	'TUTH',
	'TR',
	'MONDAY',
	'TUESDAY',
	'WEDNESDAY',
	'THURSDAY',
	'FRIDAY',
	'SATURDAY',
	'SUNDAY',
	'OFFICE',
	'HOURS',
	'TEL',
	'CLASS',
	'LECTURE',
	'CONTACT',
	'CREDIT',
	'CREDITS',
	'UNITS',
]);
const source = (line: SourceLine): ExtractionSource => ({
	page: line.page,
	text: line.text.slice(0, 600),
});
const titleKey = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
function eventType(text: string): EventType {
	if (/\b(exam|midterm|final)\b/i.test(text)) return 'exam';
	if (/\bquiz\b/i.test(text)) return 'quiz';
	if (/\blab\s+report\b/i.test(text)) return 'lab_report';
	if (
		/\b(assignment|homework|hw|problem\s+set|project|paper|essay|presentation|due)\b/i.test(
			text,
		)
	)
		return 'assignment';
	return 'other';
}
function titleCandidate(value: string) {
	const title = value
		.replace(/^\s*[:\-–—]+\s*/, '')
		.replace(
			/\s*\b(?:section|CRN|credits?|syllabus|fall\s+\d{4}|spring\s+\d{4}|summer\s+\d{4})\b.*$/i,
			'',
		)
		.trim();
	return title.length >= 3 &&
		title.length <= 150 &&
		/[a-z]/i.test(title) &&
		!META.test(title) &&
		!/@|https?:|\b\d{1,2}:\d{2}\b/.test(title)
		? title
		: '';
}

/** Conservative, deterministic suggestions. All data comes from this document, never a template. */
export function parseSyllabus(document: PdfReadResult): ExtractionResult {
	if (document.pages.reduce((size, page) => size + page.text.length, 0) > 1_000_000)
		throw new Error(
			'This syllabus has too much text to organize automatically. Try a smaller PDF.',
		);
	const readable = document.pages.filter((page) => page.status !== 'failed' && page.text.trim());
	if (!readable.length)
		throw new Error('No readable text was found. Try a clearer or unlocked PDF.');
	const lines = splitMetadataFields(textLines(readable));
	if (lines.length > 20_000)
		throw new Error('This syllabus has too many text entries. Try a smaller PDF.');
	const draft = createEmptyDraft();
	const sources: ExtractionResult['sources'] = {};
	const warnings = [...document.warnings];
	const intro = lines.slice(0, 100);
	function assign<K extends Scalar>(key: K, value: CourseDraft[K], line: SourceLine) {
		if (value === '' || value === null) return;
		draft[key] = value;
		sources[key] = source(line);
	}

	// Prefer explicit labels and the beginning of the document over prerequisite references.
	const firstSection = intro.findIndex(
		(line) =>
			isAcademicSection(line.text) ||
			/^(?:textbooks?|required\s+materials?)\b/i.test(line.text),
	);
	const header = intro.slice(0, firstSection >= 0 ? firstSection : 30);
	const codes = header.flatMap((line, index) => {
		if (
			/\b(?:prerequisites?|co-?requisites?|previous|formerly|for example)\b/i.test(
				line.text,
			) ||
			/^(?:meeting|class|lecture|office|location|room|email|web\s*site|phone|tel|credits?)\s*[^:]*:/i.test(
				line.text,
			)
		)
			return [];
		return [
			...line.text.matchAll(
				/\b([A-Z]{2,8})\s*[- ]?\s*(\d{2,6}[A-Z]?)((?:\s*\/\s*\d{2,6}[A-Z]?)*)\b/gi,
			),
		]
			.filter(
				(match) =>
					(match[1] === match[1].toUpperCase() ||
						/\bcourse(?:\s+(?:code|number))?\s*:/i.test(line.text)) &&
					!forbiddenCodes.has(match[1].toUpperCase()) &&
					!/^(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i.test(match[1]),
			)
			.map((match) => ({
				line,
				index,
				match,
				code: `${match[1].toUpperCase()} ${match[2].toUpperCase()}${match[3].replace(/\s+/g, '').toUpperCase()}`,
				score:
					(/\bcourse(?:\s+(?:code|number))?\s*:/i.test(line.text) ? 20 : 0) +
					(index < 12 ? 10 : 0) +
					(match.index === 0 ? 5 : 0),
			}));
	});
	codes.sort((a, b) => b.score - a.score || a.index - b.index);
	const primary = codes[0];
	if (primary) {
		assign('code', primary.code, primary.line);
		const sameLine = titleCandidate(
			primary.line.text.slice(primary.match.index! + primary.match[0].length),
		);
		if (sameLine) {
			let title = sameLine;
			let evidence = primary.line.text;
			for (const next of header.slice(primary.index + 1, primary.index + 3)) {
				const continued = titleCandidate(next.text);
				if (
					next.page !== primary.line.page ||
					!continued ||
					!(
						/^(?:and|of|for|to|in|with|&)\b/i.test(continued) ||
						/\b(?:and|of|for|to|in|with)$/i.test(title)
					)
				)
					break;
				title += ` ${continued}`;
				evidence += ` ${next.text}`;
			}
			assign('title', title, { page: primary.line.page, text: evidence });
		} else
			for (const next of intro.slice(primary.index + 1, primary.index + 3)) {
				const title = titleCandidate(next.text);
				if (title) {
					assign('title', title, next);
					break;
				}
			}
		if (
			new Set(
				codes.filter((item) => item.score >= primary.score - 5).map((item) => item.code),
			).size > 1
		)
			warnings.push('Multiple course codes were found. Check which course you want to add.');
	}
	const explicitTitle = intro.find((line) =>
		/^(?:course\s+)?(?:title|course\s+name)\s*:/i.test(line.text),
	);
	if (explicitTitle)
		assign(
			'title',
			explicitTitle.text
				.replace(/^(?:course\s+)?(?:title|course\s+name)\s*:\s*/i, '')
				.slice(0, 150),
			explicitTitle,
		);

	const terms = intro
		.filter((line) => !/\b(previous|last\s+(?:year|semester)|formerly)\b/i.test(line.text))
		.flatMap((line) =>
			[...line.text.matchAll(/\b(fall|autumn|spring|summer)\s+(\d{4})\b/gi)].map((match) => ({
				line,
				name: `${/^autumn$/i.test(match[1]) ? 'Fall' : match[1][0].toUpperCase() + match[1].slice(1).toLowerCase()} ${match[2]}`,
			})),
		);
	const names = new Set(terms.map((item) => item.name));
	if (names.size === 1) assign('semester', terms[0].name, terms[0].line);
	else if (names.size > 1)
		warnings.push(
			'More than one semester appears in this PDF. Choose the semester for this course.',
		);
	const semesterYear = draft.semester ? Number(draft.semester.slice(-4)) : undefined;

	const creditLine = intro.find((line) =>
		/(?:\bcredit(?:\s+hours?)?s?\s*:\s*\d|\b\d+(?:\.\d+)?\s*(?:credit\s*hours?|credits|units)\b)/i.test(
			line.text,
		),
	);
	if (creditLine) {
		const match =
			/\bcredit(?:\s+hours?)?s?\s*:\s*(\d+(?:\.\d+)?)|\b(\d+(?:\.\d+)?)\s*(?:credit\s*hours?|credits|units)\b/i.exec(
				creditLine.text,
			)!;
		const value = Number(match[1] ?? match[2]);
		if (Number.isInteger(value) && value > 0) assign('credits', String(value), creditLine);
		else
			warnings.push(
				'The credit value needs review. Enter a supported whole-number credit value.',
			);
	}

	const professorIndex = intro.findIndex((line) =>
		/\b(?:instructor|professor|lecturer)\s*[:\-]|^(?:instructor|professor|lecturer)\s*$|\b(?:Professor|Dr\.)\s+[A-Z]/i.test(
			line.text,
		),
	);
	const contactStart = Math.max(0, professorIndex);
	const contactEnd = intro.findIndex(
		(line, index) =>
			index >= contactStart &&
			(isAcademicSection(line.text) ||
				/^(?:teaching\s+assistant|TA|co-?instructor|textbooks?|required\s+materials?)\b/i.test(
					line.text,
				)),
	);
	const instructor = intro.slice(contactStart, contactEnd >= 0 ? contactEnd : contactStart + 20);
	if (professorIndex >= 0) {
		const line = intro[professorIndex];
		const match =
			/\b(?:instructor|professor|lecturer)\s*[:\-]\s*(.*)|\b((?:Professor|Dr\.)\s+.+)$/i.exec(
				line.text,
			);
		let value = (match?.[1] ?? match?.[2] ?? '')
			.split(/\b(?:email|e-mail|office|phone)\s*:|[|;]/i)[0]
			.replace(/\S+@\S+/g, '')
			.trim();
		let nameLine = line;
		if (!value && intro[professorIndex + 1] && !META.test(intro[professorIndex + 1].text)) {
			nameLine = intro[professorIndex + 1];
			value = nameLine.text;
		}
		if (value && value.length < 100) assign('professorName', value, nameLine);
		const contact = instructor.find((entry) =>
			/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(entry.text),
		);
		if (contact)
			assign(
				'professorEmail',
				/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.exec(contact.text)![0],
				contact,
			);
	}

	const schedule = parseCourseSchedule(lines, intro, instructor);
	Object.assign(draft, schedule.values);
	Object.assign(sources, schedule.sources);
	warnings.push(...schedule.warnings);

	const allEventLines = [...positionedRows(readable), ...lines];
	const eventKeys = new Set<string>();
	for (const line of allEventLines) {
		if (
			!EVENT.test(line.text) ||
			/\b(?:for example|e\.g\.|sample|copyright)\b/i.test(line.text)
		)
			continue;
		const dates = findDates(line.text, semesterYear);
		// A term year does not settle an out-of-term month (for example January in a fall syllabus).
		for (const mention of dates) {
			if (!mention.date || /\b\d{4}\b/.test(mention.raw) || !draft.semester) continue;
			const month = Number(mention.date.slice(5, 7));
			const inTerm = draft.semester.startsWith('Fall')
				? month >= 8
				: draft.semester.startsWith('Spring')
					? month <= 6
					: month >= 5 && month <= 8;
			if (!inTerm) {
				mention.date = '';
				mention.reason =
					'This month is outside the identified semester. Choose the full date and year.';
			}
		}
		if (!dates.length && !RELATIVE.test(line.text)) continue;
		// Date ranges and multi-date rows are retained as an unresolved suggestion, never split by guesswork.
		const rangeOrMultiple =
			dates.length > 1 ||
			/\b(?:Jan\w*|Feb\w*|Mar\w*|Apr\w*|May|Jun\w*|Jul\w*|Aug\w*|Sep\w*|Oct\w*|Nov\w*|Dec\w*)\s+\d{1,2}\s*[-–—]\s*\d{1,2}\b/i.test(
				line.text,
			);
		let title = line.text;
		for (const date of [...dates].reverse())
			title = title.slice(0, date.index) + title.slice(date.end);
		const timeRange = findTimeRange(title);
		const time = timeRange
			? `${String(Math.floor(timeRange.start / 60)).padStart(2, '0')}:${String(timeRange.start % 60).padStart(2, '0')}`
			: findEventTime(title);
		title = stripTimeRange(title)
			.replace(/\b(?:at|by)\s+\d.*$/i, '')
			.replace(/\b\d{1,2}:[0-5]\d\s*(?:[ap]\.?m\.?)?/gi, '')
			.replace(/\b\d{1,2}\s*[ap]\.?m\.?/gi, '')
			.replace(/^[\s,;:|\-–—]+|[\s,;:|\-–—]+$/g, '')
			.replace(/\s+/g, ' ')
			.trim();
		if (!title || !EVENT.test(title)) title = line.text;
		title = (rangeOrMultiple ? line.text : title).slice(0, 180);
		const date = rangeOrMultiple ? '' : (dates[0]?.date ?? '');
		const reason = rangeOrMultiple
			? 'This row contains multiple dates or a date range. Choose the intended due date.'
			: (dates[0]?.reason ??
				(!dates.length
					? 'This deadline is relative or not announced. Choose a date before including it.'
					: undefined));
		const key = `${titleKey(title)}|${date || dates.map((item) => item.raw).join('|') || line.text}`;
		if (eventKeys.has(key)) continue;
		if (draft.dates.length >= 200) {
			warnings.push(
				'Only the first 200 date suggestions are shown. Check the rest of your syllabus.',
			);
			break;
		}
		eventKeys.add(key);
		draft.dates.push({
			id: `date-${line.page}-${draft.dates.length}`,
			title,
			date,
			time,
			eventType: eventType(title),
			include: !!date,
			needsReview: true,
			confirmed: false,
			source: source(line),
			reviewReason: reason,
		});
	}
	const eventsByTitle = new Map<string, CourseDraft['dates']>();
	for (const item of draft.dates) {
		const key = titleKey(item.title);
		eventsByTitle.set(key, [...(eventsByTitle.get(key) ?? []), item]);
	}
	for (const items of eventsByTitle.values())
		if (new Set(items.filter((item) => item.date).map((item) => item.date)).size > 1) {
			for (const item of items) {
				item.include = false;
				item.reviewReason =
					'Different dates were found for this event title. Check the source and choose which to include.';
			}
		}

	draft.materials = parseMaterials(lines);
	draft.grading = parseGrading(document);
	if (draft.materials.length >= 100)
		warnings.push(
			'Only the first 100 material suggestions are shown. Check the rest of your syllabus.',
		);

	const missing = [
		['code', 'course code'],
		['title', 'course title'],
		['semester', 'semester'],
	] as const;
	for (const [key, label] of missing)
		if (!draft[key])
			warnings.push(`We couldn’t identify the ${label}. Enter it before adding the course.`);
	if (!draft.dates.length)
		warnings.push(
			'No explicit deadlines were identified. Check your syllabus and add any missing events in Calendar.',
		);
	if (draft.dates.some((item) => !item.date))
		warnings.push('Some date suggestions need a date before you can include them.');
	return { draft, sources, warnings: [...new Set(warnings)], pageCount: document.pageCount };
}
