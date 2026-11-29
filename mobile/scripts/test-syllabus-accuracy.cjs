const assert = require('node:assert/strict');
const { load, document, page } = require('./test-course-extraction.cjs');
const { parseSyllabus } = load('src/features/upload/parsing/parse-syllabus');
const { cleanLine } = load('src/features/upload/parsing/document-lines');
const { findDays } = load('src/features/upload/parsing/dates-and-times');
const fixture = require('./fixtures/course-extraction/crosslisted-syllabus.json');
const parse = (...pages) => parseSyllabus(document(...pages));

function verifyReportedExample(result, instructorName, instructorEmail) {
	const { draft, sources, warnings } = result;
	assert.deepEqual(
		{
			code: draft.code,
			title: draft.title,
			semester: draft.semester,
			days: draft.days,
			start: draft.startTime,
			end: draft.endTime,
			location: draft.location,
			professor: draft.professorName,
			email: draft.professorEmail,
			office: draft.officeLocation,
		},
		{
			code: 'CSCE 43203/51703',
			title: 'Formal Languages and Computability',
			semester: 'Fall 2026',
			days: 'MWF',
			start: 16 * 60 + 10,
			end: 17 * 60,
			location: 'KIMP 306',
			professor: instructorName,
			email: instructorEmail,
			office: 'JBHT 517',
		},
	);
	assert.equal(draft.credits, '', 'Do not derive credits from a course-number suffix.');
	assert.equal(
		draft.dates.length,
		0,
		'Book years, grading percentages and policy prose are not deadlines.',
	);
	assert.equal(
		draft.materials.length,
		3,
		'A wrapped citation is one resource and policy prose is never a resource.',
	);
	assert.deepEqual(
		draft.materials.map((item) => item.title),
		['Introduction to the Theory of Computation', 'Automata simulator', 'LaTeX editor'],
	);
	assert.match(draft.materials[0].details, /Michael Sipser/);
	assert.match(
		draft.materials[0].details,
		/2nd Edition 2006 \(or Cengage Learning 3rd Edition, 2013, or any newer edition\)/,
	);
	assert.equal(draft.materials[1].details, 'http://www.jflap.org/');
	assert.equal(draft.materials[2].details, 'https://www.overleaf.com/');
	assert.equal(
		sources.startTime.page,
		4,
		'AM/PM must be supported by the later explicit passage.',
	);
	assert.match(sources.startTime.text, /4:10-5:00pm/);
	assert.equal(
		draft.officeDays,
		'',
		'Do not combine differing office-hour ranges into one weekly schedule.',
	);
	assert.equal(draft.officeStart, null);
	assert.equal(draft.officeEnd, null);
	assert.match(sources.officeDays.text, /Monday 1:00-2:45 and Wednesday, 1:00-4:00/);
	assert.ok(warnings.some((warning) => /different office-hour windows/.test(warning)));
	assert.ok(
		!warnings.some((warning) => /Multiple course codes/.test(warning)),
		'Prerequisites and rooms must not compete with the header.',
	);
}
function main() {
	verifyReportedExample(
		parseSyllabus(fixture.document),
		'Dr. Rowan Example',
		'instructor@example.edu',
	);
	assert.equal(cleanLine('Instructor: D r. Rowan Example'), 'Instructor: Dr. Rowan Example');
	assert.equal(
		cleanLine('Office hours: Mo nd ay and Wednes day'),
		'Office hours: Monday and Wednesday',
	);
	assert.equal(findDays('Mondays, Wednesdays, and Fridays'), 'MWF');

	const header =
		'MATH 41234/51234: Advanced Structures\nand Algorithms\nSyllabus Fall 2027\nMeeting times: TR 2:10-3:00 Location: SCI 204';
	const metadata =
		'Instructor: Dr. Primary Person\nOffice: FAC 120, office hours held online\nEmail: primary@example.edu\nOffice hours: Tuesday 1-2 PM\nTeaching Assistant (TA): Another Person\nOffice: TA 999 Email: ta@example.edu\nOffice hours: Monday 9-11 AM\nCatalog Description: Algebra.';
	const later =
		'Course Format\nThe class meets on Tuesdays and Thursdays\nfrom 2:10-3:00pm in SCI 204.';
	const variation = parse(header + '\n' + metadata, later);
	assert.equal(variation.draft.code, 'MATH 41234/51234');
	assert.equal(variation.draft.title, 'Advanced Structures and Algorithms');
	assert.equal(variation.draft.professorEmail, 'primary@example.edu');
	assert.equal(variation.draft.officeLocation, 'FAC 120');
	assert.equal(variation.draft.officeDays, 'T');
	assert.deepEqual([variation.draft.officeStart, variation.draft.officeEnd], [780, 840]);
	assert.deepEqual([variation.draft.startTime, variation.draft.endTime], [850, 900]);
	assert.equal(variation.draft.location, 'SCI 204');

	const noEmail = parse(header + '\n' + metadata.replace('Email: primary@example.edu\n', ''));
	assert.equal(
		noEmail.draft.professorEmail,
		'',
		'A TA email must not be assigned to the instructor.',
	);
	const missingPeriod = parse(header + '\n' + metadata);
	assert.equal(
		missingPeriod.draft.startTime,
		null,
		'Never assume an afternoon time without evidence.',
	);
	const conflictingDays = parse(
		header + '\n' + metadata,
		later.replace('Tuesdays and Thursdays', 'Mondays and Wednesdays'),
	);
	assert.equal(conflictingDays.draft.startTime, null);
	const conflictingClock = parse(
		header + '\n' + metadata,
		later.replace('2:10-3:00pm', '9:10-10:00am'),
	);
	assert.equal(conflictingClock.draft.startTime, null);
	const explicitHeader = parse(
		header.replace('2:10-3:00 Location', '2:10-3:00 AM Location') + '\n' + metadata,
		later,
	);
	assert.equal(
		explicitHeader.draft.startTime,
		130,
		'A contradictory narrative must not silently override an explicit header.',
	);
	const noInstructor = parse(
		'ENG 41002: Poetry\nFall 2026\nClass time: MWF 9-10 AM Location: ARTS 205',
	);
	assert.equal(noInstructor.draft.location, 'ARTS 205');
	assert.equal(parse('Location: SCI 204\nOffice: FAC 120').draft.code, '');
	const taOnly = parse(
		'Teaching Assistant (TA): Someone Else\nOffice: TA 999\nOffice hours: Monday 9-10 AM',
	);
	assert.equal(taOnly.draft.officeLocation, '');
	assert.equal(taOnly.draft.officeDays, '');

	const multi = parse(
		'CHEM 41002: Chemistry\nFall 2026\nInstructor: Dr. Primary Person\nOffice hours: Monday 1-2 PM and Wednesday 1-4 PM\nCatalog Description: Chemistry',
	);
	assert.equal(multi.draft.officeDays, '');
	assert.equal(multi.draft.officeStart, null);
	const shared = parse(
		'CHEM 41002: Chemistry\nFall 2026\nInstructor: Dr. Primary Person\nOffice hours: Monday 1-2 PM and Wednesday 1-2 PM\nCatalog Description: Chemistry',
	);
	assert.equal(shared.draft.officeDays, 'MW');
	assert.equal(shared.draft.officeStart, 780);

	const book = parse(
		'CS 41002: Algorithms\nFall 2026\nTextbook / Required Material:\nAlex Writer, Algorithms and Proofs, Example Press 2nd Edition (or\n3rd Edition, 2024)\nAdditional material:\nSimulator: https://sim.example.edu\nGoals: Learn algorithms\nmaterials and communications are discussed here.\nAcademic Integrity Policy\nCourse materials may not be redistributed.',
	);
	assert.equal(book.draft.materials.length, 2);
	assert.equal(book.draft.materials[0].title, 'Algorithms and Proofs');
	assert.match(book.draft.materials[0].details, /3rd Edition, 2024/);
	assert.equal(book.draft.materials[1].title, 'Simulator');
	assert.equal(
		parse('CS 41002: Algorithms\nFall 2026\nmaterials and other information appear online.')
			.draft.materials.length,
		0,
	);

	// Optional validation against the original, locally extracted eight-page PDFKit result.
	if (process.argv[2]) {
		const real = JSON.parse(require('node:fs').readFileSync(process.argv[2], 'utf8'));
		assert.ok(
			process.argv[3] && process.argv[4],
			'Provide the expected instructor name and email when validating an original document.',
		);
		verifyReportedExample(parseSyllabus(real), process.argv[3], process.argv[4]);
	}
	console.log(
		'PASS: reported syllabus structure, five-digit cross-listed codes, wrapped title/citation, source-backed PM times, contact isolation, office-hour limits and material-section boundaries.',
	);
}
if (require.main === module) main();
module.exports = { main, verifyReportedExample };
