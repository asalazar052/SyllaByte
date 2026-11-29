// Pure parser/workflow tests. No native calls, network, database writes, or device permissions.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const cache = new Map();
function load(relative) {
	const base = path.resolve(__dirname, '..', relative);
	const filename = base.endsWith('.ts')
		? base
		: fs.existsSync(`${base}.ts`)
			? `${base}.ts`
			: fs.existsSync(path.join(base, 'index.ts'))
				? path.join(base, 'index.ts')
				: `${base}.js`;
	if (filename.endsWith('.js')) return require(filename);
	if (cache.has(filename)) return cache.get(filename).exports;
	const mod = new Module(filename, module);
	cache.set(filename, mod);
	mod.require = (specifier) => {
		if (specifier.startsWith('@/')) return load(`src/${specifier.slice(2)}`);
		if (specifier.startsWith('.')) return load(path.resolve(path.dirname(filename), specifier));
		return require(specifier);
	};
	mod._compile(
		ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
			compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
		}).outputText,
		filename,
	);
	return mod.exports;
}
const { parseSyllabus } = load('src/domain/extraction/parse-syllabus');
const { findDates, findDays, findTimeRange, findEventTime } = load(
	'src/domain/extraction/dates-and-times',
);
const { extractionReducer, initialExtraction } = load('src/features/upload/extraction-state');
const { createCourseExtractor } = load('src/features/upload/extract-course');
const { validateDraft } = load('src/domain/course-draft');
function page(text, number = 1, spans = []) {
	return {
		page: number,
		text,
		spans,
		width: 612,
		height: 792,
		method: 'embedded',
		status: text ? 'readable' : 'empty',
		warnings: [],
		elapsedMs: 0,
	};
}
function document(...pages) {
	return {
		pages: pages.map((p, i) => (typeof p === 'string' ? page(p, i + 1) : p)),
		pageCount: pages.length,
		warnings: [],
		elapsedMs: 0,
	};
}
const parse = (...pages) => parseSyllabus(document(...pages));
const syllabus = `CS 240: Data Structures
Fall 2026
Credits: 3
Instructor: Dr. Alex Morgan
Email: alex.morgan@example.edu
Class schedule: MWF 10:00 AM - 10:50 AM
Class location: Technology Hall 208
Office: Technology Hall 214
Office hours: Tuesday and Thursday 2-3 PM
Required textbook: Data Structures and Algorithms
Edition: Third edition
ISBN: 9780000000001
Course schedule
Project 1 due September 18 at 11:59 PM
Midterm exam October 16 at 10:00 AM
Quiz 1 09/24/2026 at 1:00 PM
Lab report October 20
Final exam December 14
Last day to withdraw October 30`;

async function main() {
	const result = parse(syllabus);
	const draft = result.draft;
	assert.equal(draft.code, 'CS 240');
	assert.equal(draft.title, 'Data Structures');
	assert.equal(draft.semester, 'Fall 2026');
	assert.equal(draft.credits, '3');
	assert.equal(draft.professorName, 'Dr. Alex Morgan');
	assert.equal(draft.professorEmail, 'alex.morgan@example.edu');
	assert.equal(draft.days, 'MWF');
	assert.deepEqual([draft.startTime, draft.endTime], [600, 650]);
	assert.equal(draft.location, 'Technology Hall 208');
	assert.equal(draft.officeDays, 'TTh');
	assert.deepEqual([draft.officeStart, draft.officeEnd], [840, 900]);
	assert.equal(draft.officeLocation, 'Technology Hall 214');
	assert.equal(draft.materials.length, 1);
	assert.equal(draft.materials[0].title, 'Data Structures and Algorithms');
	assert.match(draft.materials[0].details, /Third edition/);
	assert.equal(draft.dates.length, 6);
	assert.deepEqual(
		draft.dates.map((item) => [item.date, item.time, item.eventType]),
		[
			['2026-09-18', '23:59', 'assignment'],
			['2026-10-16', '10:00', 'exam'],
			['2026-09-24', '13:00', 'quiz'],
			['2026-10-20', '', 'lab_report'],
			['2026-12-14', '', 'exam'],
			['2026-10-30', '', 'other'],
		],
	);
	assert.equal(validateDraft(draft), null);
	assert.ok(
		draft.dates.every((item) => item.needsReview && !item.confirmed && item.source.page === 1),
	);
	assert.match(result.sources.code.text, /CS 240/);

	// Different content must produce different data, never the old sample semester/course.
	const different = parse(
		`HIST-310 - Modern Europe\nSpring 2027\n4 credits\nProfessor: Jane Doe\nEmail: jane@college.edu\nClass time: TR 11-1 PM\nRequired materials: None\nCourse schedule\nEssay due 18 March 2027 at noon`,
	);
	assert.equal(different.draft.code, 'HIST 310');
	assert.equal(different.draft.title, 'Modern Europe');
	assert.equal(different.draft.professorName, 'Jane Doe');
	assert.equal(different.draft.semester, 'Spring 2027');
	assert.deepEqual([different.draft.startTime, different.draft.endTime], [660, 780]);
	assert.equal(different.draft.days, 'TTh');
	assert.equal(different.draft.materials.length, 0);
	assert.equal(
		parse('ENG 110: Literature\nFall 2026\nRequired textbook: 1984 by George Orwell').draft
			.materials[0].title,
		'1984 by George Orwell',
	);
	assert.equal(different.draft.dates[0].date, '2027-03-18');
	assert.equal(different.draft.dates[0].time, '12:00');

	assert.equal(findDates('February 29, 2028')[0].date, '2028-02-29');
	assert.equal(findDates('February 29, 2027')[0].date, '');
	assert.equal(findDates('2026-02-31')[0].date, '');
	assert.equal(findDates('March 4')[0].date, '');
	assert.equal(findDates('March 4', 2027)[0].date, '2027-03-04');
	assert.equal(findDates('03/04/2027')[0].date, '');
	assert.equal(findDates('13/04/2027')[0].date, '2027-04-13');
	assert.equal(findDates('04/13/2027')[0].date, '2027-04-13');
	assert.equal(findDates('04/13/27')[0].date, '');
	assert.equal(findDays('Tu/Th'), 'TTh');
	assert.equal(findDays('Monday, Wednesday and Friday'), 'MWF');
	assert.equal(findTimeRange('9:00-10:00'), null);
	assert.deepEqual(findTimeRange('09:00-10:00'), { start: 540, end: 600 });
	assert.deepEqual(findTimeRange('11 AM–1 PM'), { start: 660, end: 780 });
	assert.deepEqual(findTimeRange('11–1 PM'), { start: 660, end: 780 });
	assert.equal(findTimeRange('3 PM-2 PM'), null);
	assert.equal(findEventTime('at midnight'), '');
	assert.equal(findEventTime('at 10'), '');

	const incomplete = parse(
		'Course syllabus\nInstructor: Someone Else\nQuiz 1 March 4\nProject due week 6',
	);
	assert.equal(incomplete.draft.code, '');
	assert.equal(parse('Office hours 10 AM-11 AM\nFall 2026').draft.code, '');
	assert.equal(parse('Course: cs240\nCourse title: Trees\nSpring 2027').draft.code, 'CS 240');
	assert.equal(
		parse('Instructor\nJane Doe\nEmail: jane@college.edu').draft.professorName,
		'Jane Doe',
	);
	assert.equal(incomplete.draft.title, '');
	assert.equal(incomplete.draft.semester, '');
	assert.ok(incomplete.draft.dates.every((item) => item.date === '' && !item.include));
	assert.ok(incomplete.warnings.some((warning) => warning.includes('semester')));
	assert.ok(validateDraft(incomplete.draft));
	const uncertain = parse(
		'BIO 110: Biology\nFall 2026\nQuiz 1 03/04/2026\nFinal exam Dec 12–14\nProject due week 6',
	);
	assert.equal(uncertain.draft.dates.length, 3);
	assert.ok(uncertain.draft.dates.every((item) => !item.include && item.reviewReason));
	assert.match(
		validateDraft({
			...uncertain.draft,
			dates: [{ ...uncertain.draft.dates[0], include: true }],
		}),
		/valid date/,
	);
	const rangeTime = parse('CS 240: Data Structures\nFall 2026\nMidterm exam October 16 9-10 AM');
	assert.equal(rangeTime.draft.dates[0].title, 'Midterm exam');
	assert.equal(rangeTime.draft.dates[0].time, '09:00');
	const rollover = parse('CS 240: Data Structures\nFall 2026\nFinal exam January 4');
	assert.equal(rollover.draft.dates[0].date, '');
	assert.equal(rollover.draft.dates[0].include, false);

	const conflict = parse(
		'BIO 110: Biology\nFall 2026\nFinal exam December 12\nFinal exam December 14',
	);
	assert.ok(
		conflict.draft.dates.every(
			(item) => !item.include && /Different dates/.test(item.reviewReason),
		),
	);
	const multiTerm = parse('BIO 110: Biology\nFall 2026 / Spring 2027\nExam October 16');
	assert.equal(multiTerm.draft.semester, '');
	assert.equal(multiTerm.draft.dates[0].date, '');
	const repeated = parse(
		'BIO 110: Biology\nFall 2026\nMidterm exam October 16',
		'Midterm exam October 16',
	);
	assert.equal(repeated.draft.dates.length, 1);
	const prerequisite = parse(
		'Course: PHYS 240\nCourse title: Waves and Optics\nFall 2026\nPrerequisite: MATH 201\nOffice hours: Tuesday 2-3 PM',
	);
	assert.equal(prerequisite.draft.code, 'PHYS 240');
	assert.equal(prerequisite.draft.title, 'Waves and Optics');
	assert.equal(prerequisite.draft.days, '');
	assert.equal(prerequisite.draft.startTime, null);
	assert.throws(() => parse(''), /No readable text/);
	assert.throws(() => parse('x'.repeat(1_000_001)), /too much text/);
	const partial = document(page(syllabus), {
		...page('', 2),
		status: 'failed',
		warnings: ['Unreadable page'],
	});
	partial.warnings.push('Some pages could not be fully read.');
	assert.ok(parseSyllabus(partial).warnings.includes('Some pages could not be fully read.'));

	// A schedule with dates in one column and titles in another needs page geometry.
	const spans = [
		{
			text: 'October 16',
			bounds: { x: 0.1, y: 0.4, width: 0.2, height: 0.02 },
			order: 0,
			confidence: null,
		},
		{
			text: 'Midterm exam',
			bounds: { x: 0.5, y: 0.4, width: 0.3, height: 0.02 },
			order: 1,
			confidence: null,
		},
	];
	const table = parseSyllabus(
		document(page('CS 240: Data Structures\nFall 2026\nOctober 16\nMidterm exam', 1, spans)),
	);
	assert.equal(table.draft.dates.length, 1);
	assert.equal(table.draft.dates[0].date, '2026-10-16');
	assert.equal(table.draft.dates[0].source.page, 1);

	// The same service used by the button passes real reader output through to the draft.
	let reads = 0;
	const stages = [];
	const extract = createCourseExtractor(async (uri, options) => {
		reads++;
		assert.equal(uri, 'file:///selected.pdf');
		options.onProgress({ jobId: 'native-1', page: 1, pageCount: 1, stage: 'embedded' });
		return document(syllabus);
	});
	const extracted = await extract('file:///selected.pdf', {
		signal: new AbortController().signal,
		onProgress: (stage) => stages.push(stage),
	});
	assert.equal(reads, 1);
	assert.equal(extracted.draft.code, 'CS 240');
	assert.ok(stages.includes('reading') && stages.includes('extracting'));
	const aborted = new AbortController();
	aborted.abort();
	await assert.rejects(
		extract('file:///selected.pdf', { signal: aborted.signal, onProgress() {} }),
		(error) => error.code === 'CANCELLED',
	);
	assert.equal(reads, 1);
	const failed = createCourseExtractor(async () => {
		throw new Error('reader unavailable');
	});
	await assert.rejects(
		failed('file:///a.pdf', { signal: new AbortController().signal, onProgress() {} }),
		/reader unavailable/,
	);

	let state = extractionReducer(initialExtraction, { type: 'start', jobId: 1, now: 0 });
	state = extractionReducer(state, { type: 'reset' });
	assert.equal(
		extractionReducer(state, { type: 'complete', jobId: 1, result: extracted }).phase,
		'idle',
	);
	state = extractionReducer(state, { type: 'start', jobId: 2, now: 1 });
	assert.equal(
		extractionReducer(state, { type: 'complete', jobId: 1, result: extracted }).phase,
		'preparing',
	);
	state = extractionReducer(state, { type: 'complete', jobId: 2, result: extracted });
	state = extractionReducer(state, {
		type: 'edit',
		draft: { ...state.result.draft, title: 'Corrected title' },
	});
	assert.equal(state.result.draft.title, 'Corrected title');
	assert.deepEqual(state.result.sources, extracted.sources);
	assert.deepEqual(state.result.warnings, extracted.warnings);

	// Exercise a real PDF fixture's text if the native/Poppler extraction was run.
	const fixturePath = '/tmp/syllabyte-embedded-text.txt';
	if (fs.existsSync(fixturePath)) {
		const fixture = parse(fs.readFileSync(fixturePath, 'utf8'));
		assert.equal(fixture.draft.code, 'CS 240');
		assert.equal(fixture.draft.title, 'Data Structures');
		assert.equal(fixture.draft.dates[0].date, '2026-10-16');
	}
	console.log(
		'PASS: real course fields, sources, dates/times, ambiguity, conflicts, table geometry, missing data, cancellation, reader integration and stale-job protection.',
	);
}
if (require.main === module)
	main().catch((error) => {
		console.error(error);
		process.exitCode = 1;
	});
module.exports = { load, page, document };
