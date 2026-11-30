// The grading weights editor is a table to type into, with a minus at the end of each row.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const ts = require('typescript');
const { load } = require('./test-course-extraction.cjs');

const filename = path.resolve(__dirname, '../src/features/grades/grading-editor.tsx');
const mod = new Module(filename, module);
mod.require = (specifier) => {
	if (specifier === 'react-native') return { View: 'View' };
	if (specifier === '@/domain/grades/grade-math') return load('src/domain/grades/grade-math');
	if (specifier === '@/components/ui/data-table')
		return {
			DataTable: 'DataTable',
			TableRow: 'TableRow',
			TableInput: 'TableInput',
			RemoveButton: 'RemoveButton',
			TableAddRow: 'TableAddRow',
		};
	const named = {
		'@/components/ui/app-button': 'AppButton',
		'@/components/ui/app-text': 'AppText',
		'@/components/ui/source-note': 'SourceNote',
	};
	if (named[specifier]) return { [named[specifier]]: named[specifier] };
	return require(specifier);
};
mod._compile(
	ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
		compilerOptions: {
			module: ts.ModuleKind.CommonJS,
			jsx: ts.JsxEmit.ReactJSX,
			target: ts.ScriptTarget.ES2022,
		},
	}).outputText,
	filename,
);

function nodes(node, predicate) {
	if (!node || typeof node !== 'object') return [];
	return [
		...(predicate(node) ? [node] : []),
		...[node.props?.children].flat(Infinity).flatMap((child) => nodes(child, predicate)),
	];
}
let changes = [];
const render = (value, extra = {}) =>
	mod.exports.GradingEditor({ value, onChange: (next) => changes.push(next), ...extra });
const type = (tree, name) => nodes(tree, (n) => n.type === name);

const grading = {
	notes: ['Grades are rounded.'],
	categories: [
		{
			id: '1',
			name: 'Homework',
			weight: '40',
			edited: false,
			source: { page: 2, text: 'Homework 40%' },
		},
		{ id: '2', name: 'Exam', weight: '60', edited: false },
	],
};

// A table with a heading for each column, and a row for each category.
let tree = render(grading);
const [table] = type(tree, 'DataTable');
assert.deepEqual(
	table.props.columns.map((column) => column.label),
	['Category', 'Weight (%)'],
);
const rows = type(tree, 'TableRow');
assert.equal(rows.length, 2);
const nameCell = (row) => [row.props.children].flat()[0];
assert.ok(
	nameCell(rows[0]).props.note,
	'A category shows where in the PDF it came from, in its cell',
);
assert.equal(nameCell(rows[1]).props.note, undefined);
for (const row of rows)
	assert.deepEqual(
		[...[row.props.children].flat()].map((cell) => cell.type),
		['TableInput', 'TableInput', 'RemoveButton'],
		'Each row is two cells and a minus at its right',
	);

// Typing in a cell changes that category and marks it edited.
const cell = (label) => type(tree, 'TableInput').find((n) => n.props.label === label).props;
cell('Category name · Exam').onChangeText('Midterm');
assert.deepEqual(changes.at(-1).categories[1], {
	id: '2',
	name: 'Midterm',
	weight: '60',
	edited: true,
});
assert.equal(changes.at(-1).categories[0], grading.categories[0], 'Other rows are left alone');
cell('Weight (%) · Homework').onChangeText('35');
assert.equal(changes.at(-1).categories[0].weight, '35');
assert.equal(cell('Weight (%) · Homework').keyboardType, 'decimal-pad');

// The minus removes its own row.
const minus = (label) => type(tree, 'RemoveButton').find((n) => n.props.label === label).props;
minus('Remove Homework').onPress();
assert.deepEqual(
	changes.at(-1).categories.map((c) => c.name),
	['Exam'],
);

// Once there are categories the plus under the last row adds the next, and there is no Add category button.
assert.equal(type(tree, 'AppButton').length, 0, 'The button is gone once there is a table');
const plus = type(tree, 'TableAddRow');
assert.equal(plus.length, 1);
assert.equal(plus[0].props.label, 'Add category');
assert.equal(
	[table.props.children].flat(Infinity).at(-1).type,
	'TableAddRow',
	'The plus is the last thing in the table',
);
plus[0].props.onPress();
const added = changes.at(-1).categories.at(-1);
assert.deepEqual([added.name, added.weight, added.edited], ['', '', true]);
assert.equal(changes.at(-1).categories.length, 3);
const fifty = {
	notes: [],
	categories: Array.from({ length: 50 }, (_, i) => ({
		id: `c${i}`,
		name: `C${i}`,
		weight: '2',
		edited: false,
	})),
};
assert.equal(
	type(render(fifty), 'TableAddRow')[0].props.disabled,
	true,
	'Fifty categories is the limit',
);

// While saving, nothing can be typed or removed.
tree = render(grading, { disabled: true });
assert.ok(type(tree, 'TableInput').every((n) => n.props.editable === false));
assert.ok(type(tree, 'RemoveButton').every((n) => n.props.disabled === true));
assert.equal(type(tree, 'TableAddRow')[0].props.disabled, true);

// With no categories there is no table, just a prompt to add one.
tree = render({ notes: [], categories: [] });
assert.equal(type(tree, 'DataTable').length, 0);
assert.equal(type(tree, 'TableAddRow').length, 0);
assert.equal(
	type(tree, 'AppButton').filter((n) => n.props.label === 'Add category').length,
	1,
	'With none, Add category is a button',
);
assert.ok(
	type(tree, 'AppText').some((n) =>
		/No grading weights identified/.test(String(n.props.children)),
	),
);
console.log(
	'PASS: grading weights are a typeable table with a minus on each row, source notes, add and disabled states.',
);
