const assert = require('node:assert/strict');
const fs = require('node:fs');
const { load, document, page } = require('./test-course-extraction.cjs');
const { parseGrading } = load('src/features/upload/parsing/grading');
const { calculateTarget, calculateGrade, gradingProblem, parseWeight, parsePoints } = load(
	'src/features/grades/grade-math',
);
const parse = (text) => parseGrading(document(text));
const compact = (r) => r.categories.map((c) => [c.name, c.weight]);
const standard = 'Grading\nQuizzes: 5%\nAssignments: 20%\nMidterm: 30%\nFinal: 45%';
assert.deepEqual(compact(parse(standard)), [
	['Quizzes', '5'],
	['Assignments', '20'],
	['Midterm', '30'],
	['Final', '45'],
]);
assert.equal(gradingProblem(parse(standard)), null);
assert.deepEqual(
	compact(parse('Grading Policy\nHomework 20%, Quizzes 10%, Midterm 30%, Final 40%')),
	[
		['Homework', '20'],
		['Quizzes', '10'],
		['Midterm', '30'],
		['Final', '40'],
	],
);
assert.deepEqual(compact(parse('Grading\nThree exams worth 15% each\nHomework: 55%')), [
	['Three exams', '45'],
	['Homework', '55'],
]);
assert.deepEqual(
	compact(
		parse(
			'Grading\nQuizzes 45%\nFinal Exam 25%\nCitizenship Quest game\n30%\nStage 2 (12.5%)\nStage 3 (12.5%)\nStage 4 Reflections (5%)\nTotal Grade 100%\nTextbook\nAssignments 70%',
		),
	),
	[
		['Quizzes', '45'],
		['Final Exam', '25'],
		['Citizenship Quest game', '30'],
	],
);
assert.deepEqual(compact(parse('Grading\nExams 40%\nExam 1 20%\nExam 2 20%\nHomework 60%')), [
	['Exams', '40'],
	['Homework', '60'],
]);
assert.deepEqual(compact(parse(`${standard}\n${standard}`)), compact(parse(standard)));
const conflict = parse(`${standard}\nGrading\nMidterm: 35%`);
assert.equal(conflict.categories.find((c) => c.name === 'Midterm').weight, '');
assert.ok(conflict.notes.some((n) => /conflict/i.test(n)));
assert.ok(gradingProblem(conflict));
assert.equal(
	parse('Grading scale\nA: 90%\nB: 80%\nLate assignments incur 10% penalty.\nExtra credit: 5%')
		.categories.length,
	0,
);
assert.equal(parse('No grading information.').categories.length, 0);
assert.ok(gradingProblem(parse('Grading\nMidterm 30%\nFinal 30%')));
assert.ok(parse(`${standard}\nYou must pass at least one exam to pass the course.`).notes.length);
const categorySpans = [
	{ text: 'Grading', bounds: { x: 0.1, y: 0.1, width: 0.2, height: 0.02 } },
	{ text: 'Homework', bounds: { x: 0.1, y: 0.2, width: 0.2, height: 0.02 } },
	{ text: '20%', bounds: { x: 0.7, y: 0.2, width: 0.1, height: 0.02 } },
	{ text: 'Exams', bounds: { x: 0.1, y: 0.3, width: 0.2, height: 0.02 } },
	{ text: '80%', bounds: { x: 0.7, y: 0.3, width: 0.1, height: 0.02 } },
];
assert.deepEqual(
	compact(parseGrading(document(page('Grading\nHomework\nExams\n20%\n80%', 1, categorySpans)))),
	[
		['Homework', '20'],
		['Exams', '80'],
	],
);
const weights = [2000, 1000, 3000, 4000];
const entries = weights.map((weight) => ({ weight, earned: null, possible: null }));
assert.equal(calculateGrade(entries).grade, null);
entries[0] = { weight: 2000, earned: 180, possible: 200 };
entries[1] = { weight: 1000, earned: 85, possible: 100 };
assert.ok(Math.abs(calculateGrade(entries).grade - 88.3333333333) < 1e-7);
assert.equal(calculateGrade(entries).enteredWeight, 3000);
assert.equal(calculateGrade([{ weight: 10000, earned: 0, possible: 200 }]).grade, 0);
assert.equal(calculateGrade([{ weight: 10000, earned: 20, possible: 0 }]).grade, null);
assert.equal(calculateGrade([{ weight: 10000, earned: null, possible: 100 }]).grade, null);
assert.equal(calculateGrade([{ weight: 9000, earned: 90, possible: 100 }]).grade, null);
assert.equal(calculateGrade([{ weight: 10000, earned: 105, possible: 100 }]).grade, 105);
assert.equal(parseWeight('12.50'), 1250);
assert.equal(parseWeight('12,5'), 1250);
for (const value of ['0', '-1', '101', 'NaN', '1e2', '1.234'])
	assert.equal(parseWeight(value), null);
assert.equal(parsePoints('0'), 0);
assert.equal(parsePoints('2,5'), 2.5);
for (const value of ['', '-1', 'NaN', '1e9', 'Infinity']) assert.equal(parsePoints(value), null);
// Target scenarios use entered category averages as fixed contributions.
const example = [
	{ weight: 2000, earned: 180, possible: 200 },
	{ weight: 1000, earned: 85, possible: 100 },
	{ weight: 4000, earned: null, possible: null },
	{ weight: 3000, earned: null, possible: null },
];
let target = calculateTarget(example, 90);
assert.equal(target.status, 'needed');
assert.equal(target.required.toFixed(1), '90.7');
assert.equal(target.remainingWeight, 7000);
assert.equal(calculateTarget([{ weight: 10000, earned: null, possible: null }], 90).required, 90);
assert.equal(
	calculateTarget(
		[
			{ weight: 5000, earned: 0, possible: 100 },
			{ weight: 5000, earned: null, possible: null },
		],
		90,
	).status,
	'unreachable',
);
assert.equal(
	calculateTarget(
		[
			{ weight: 9000, earned: 100, possible: 100 },
			{ weight: 1000, earned: null, possible: null },
		],
		80,
	).status,
	'secured',
);
assert.deepEqual(calculateTarget([{ weight: 10000, earned: 90, possible: 100 }], 90), {
	status: 'complete',
	reached: true,
});
assert.deepEqual(calculateTarget([{ weight: 10000, earned: 89.99, possible: 100 }], 90), {
	status: 'complete',
	reached: false,
});
assert.equal(
	calculateTarget([{ weight: 9000, earned: null, possible: null }], 90).status,
	'invalid-weights',
);
assert.equal(calculateTarget(example, 101).status, 'invalid-target');
assert.equal(calculateTarget(example, NaN).status, 'invalid-target');
assert.equal(calculateTarget(example, 0).status, 'secured');
assert.equal(calculateTarget([{ weight: 10000, earned: null, possible: 10 }], 75).required, 75);

// Optional local diagnostic against original PDFKit output; source PDFs remain outside the repo.
if (process.argv[2]) {
	const r = parseGrading(JSON.parse(fs.readFileSync(process.argv[2])));
	assert.equal(gradingProblem(r), null);
	console.log(JSON.stringify(compact(r)));
}
console.log(
	'PASS: syllabus grading weights, nesting, conflicts, geometry, exclusions, points and weighted math.',
);
