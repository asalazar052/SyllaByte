import type { CourseDraft, ExtractionSource } from '@/lib/review-draft';

import { findDays, findTimeRange, timeRangeMentions } from './dates-and-times';
import { isAcademicSection, type SourceLine } from './document-lines';

type Fields = Pick<
	CourseDraft,
	| 'days'
	| 'startTime'
	| 'endTime'
	| 'location'
	| 'officeDays'
	| 'officeStart'
	| 'officeEnd'
	| 'officeLocation'
>;
export type ScheduleResult = {
	values: Partial<Fields>;
	sources: Partial<Record<keyof Fields, ExtractionSource>>;
	warnings: string[];
};
const quote = (line: SourceLine) => ({ page: line.page, text: line.text.slice(0, 1000) });
const CLASS_LABEL =
	/^(?:meeting\s+(?:times?|schedule)|(?:class|lecture)\s+(?:times?|schedule|days|hours))\s*:/i;

function classNarratives(lines: SourceLine[]) {
	const candidates: SourceLine[] = [];
	for (const [index, line] of lines.entries()) {
		const heading = /^(?:course|class|lecture)\s+(?:format|meetings?|schedule)\s*:?\s*$/i.test(
			line.text,
		);
		const prose =
			/\b(?:classes|class|lectures|lecture)\b.*\b(?:meet|meets|held|from|Mondays?|Tuesdays?|Wednesdays?|Thursdays?|Fridays?)\b/i.test(
				line.text,
			);
		if (!heading && (!prose || /\boffice\b/i.test(line.text))) continue;
		const selected: SourceLine[] = heading ? [] : [line];
		for (const next of lines.slice(index + 1, index + 4)) {
			if (
				next.page !== line.page ||
				isAcademicSection(next.text) ||
				/^(?:office|instructor|teaching\s+assistant)\b/i.test(next.text)
			)
				break;
			selected.push(next);
		}
		const text = selected.map((item) => item.text).join(' ');
		if (findDays(text) && findTimeRange(text)) candidates.push({ page: line.page, text });
	}
	return candidates;
}

export function parseCourseSchedule(
	lines: SourceLine[],
	intro: SourceLine[],
	instructor: SourceLine[],
): ScheduleResult {
	const result: ScheduleResult = { values: {}, sources: {}, warnings: [] };
	function set<K extends keyof Fields>(key: K, value: Fields[K], line: SourceLine) {
		result.values[key] = value;
		result.sources[key] = quote(line);
	}
	const meeting = intro.find(
		(line) =>
			CLASS_LABEL.test(line.text) ||
			(!instructor.includes(line) &&
				!/\boffice\b|\b(?:exam|quiz|midterm|final)\b/i.test(line.text) &&
				findDays(line.text) &&
				findTimeRange(line.text)),
	);
	const narratives = classNarratives(lines);
	const days = meeting ? findDays(meeting.text) : '';
	const headerClock = meeting ? timeRangeMentions(meeting.text)[0]?.clockKey : undefined;
	// Use another passage only if it corroborates the same days and abbreviated clock range.
	const corroboration = narratives.find(
		(line) =>
			(!days || findDays(line.text) === days) &&
			(!headerClock || timeRangeMentions(line.text)[0]?.clockKey === headerClock),
	);
	const explicitRange = meeting ? findTimeRange(meeting.text) : null;
	const timeSource = explicitRange ? meeting : corroboration;
	const range = explicitRange ?? (corroboration ? findTimeRange(corroboration.text) : null);
	if (meeting && days) set('days', days, meeting);
	else if (corroboration) set('days', findDays(corroboration.text), corroboration);
	if (range && timeSource) {
		set('startTime', range.start, timeSource);
		set('endTime', range.end, timeSource);
	} else if (meeting && timeRangeMentions(meeting.text).length) {
		result.warnings.push(
			'The class time is missing AM/PM and could not be confirmed elsewhere. Enter the time range.',
		);
	}
	const hasInstructor = instructor.some((line) =>
		/^(?:instructor|professor|lecturer|Dr\.)\b/i.test(line.text),
	);
	const location = intro.find(
		(line) =>
			(!hasInstructor ||
				!instructor.includes(line) ||
				/^(?:class(?:room)?|lecture|meeting)\s+location\s*:/i.test(line.text)) &&
			/^(?:(?:class(?:room)?|lecture|meeting)\s+location|location|classroom|room)\s*:/i.test(
				line.text,
			),
	);
	if (location) set('location', location.text.replace(/^[^:]+:\s*/, '').slice(0, 150), location);
	else if (corroboration) {
		const room = /\bin\s+([A-Z]{2,8}\s+\d{2,5}[A-Z]?)\b/.exec(corroboration.text);
		if (room) set('location', room[1], corroboration);
	}

	const officeLocation = instructor.find((line) =>
		/^office(?:\s+(?:location|room))?\s*:/i.test(line.text),
	);
	if (officeLocation) {
		const value = officeLocation.text
			.replace(/^[^:]+:\s*/, '')
			.split(/,?\s+office\s+hours\b/i)[0]
			.trim();
		if (value && !/^(?:TBD|TBA|none)$/i.test(value))
			set('officeLocation', value.slice(0, 150), officeLocation);
	}
	const index = instructor.findIndex((line) => /^office\s+hours?\s*:/i.test(line.text));
	if (index >= 0) {
		const selected = [instructor[index]];
		for (const next of instructor.slice(index + 1, index + 4)) {
			if (
				next.page !== selected[0].page ||
				isAcademicSection(next.text) ||
				/^(?:[A-Za-z][\w\s()]*):/.test(next.text)
			)
				break;
			selected.push(next);
		}
		const office = {
			page: selected[0].page,
			text: selected.map((line) => line.text).join(' '),
		};
		const mentions = timeRangeMentions(office.text);
		const windows = new Set(
			mentions.map((item) => {
				const time = findTimeRange(item.raw);
				return time ? `${time.start}-${time.end}` : item.clockKey;
			}),
		);
		// The current data model has one shared office-hour range. Do not merge different windows.
		result.sources.officeDays = quote(office);
		if (windows.size > 1) {
			result.warnings.push(
				'The instructor lists different office-hour windows. This form supports one shared time range; choose the days and time to save. See the source below office hours.',
			);
		} else {
			const officeDays = findDays(office.text);
			if (officeDays) set('officeDays', officeDays, office);
			const officeRange = findTimeRange(office.text);
			if (officeRange) {
				set('officeStart', officeRange.start, office);
				set('officeEnd', officeRange.end, office);
			} else if (mentions.length)
				result.warnings.push(
					'Office hours do not specify AM/PM clearly. Confirm the time before saving.',
				);
		}
	}
	return result;
}
