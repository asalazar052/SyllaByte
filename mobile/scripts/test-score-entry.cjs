// Exercise the real entry UI, including multi-digit buffering and navigation commits.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { load } = require('./test-course-extraction.cjs');
let hooks = [],
	refs = [],
	cursor = 0,
	refCursor = 0,
	effects = [];
const saves = [],
	dirty = [],
	invalid = [];
let failSave = false,
	pendingCommit;
const category = {
	id: 7,
	courseId: 3,
	name: 'Quizzes',
	weight: 10000,
	earned: null,
	possible: null,
	entries: [],
};
const filename = path.resolve(__dirname, '../src/features/grades/score-row.tsx');
const mod = new Module(filename, module);
mod.require = (specifier) => {
	if (specifier === 'react')
		return {
			useState(initial) {
				const i = cursor++;
				if (!(i in hooks)) hooks[i] = typeof initial === 'function' ? initial() : initial;
				return [
					hooks[i],
					(next) => {
						hooks[i] = next;
					},
				];
			},
			useRef(initial) {
				const i = refCursor++;
				return (refs[i] ??= { current: initial });
			},
			useEffect(effect) {
				effects.push(effect);
			},
		};
	if (specifier === 'react-native') return { View: 'View', Pressable: 'Pressable' };
	// The table's pieces stay as named nodes, so the test can find the cells and the minus buttons.
	if (specifier === '@/components/ui/data-table')
		return {
			DataTable: 'DataTable',
			TableRow: 'TableRow',
			TableInput: 'TableInput',
			RemoveButton: 'RemoveButton',
			TableAddRow: 'TableAddRow',
		};
	if (specifier.startsWith('@/components/ui/')) {
		const name = specifier
			.split('/')
			.pop()
			.split('-')
			.map((s) => s[0].toUpperCase() + s.slice(1))
			.join('');
		return { [name]: name };
	}
	if (specifier === '@/domain/commands')
		return {
			saveScoreEntries(courseId, id, entries) {
				if (failSave) throw new Error('disk full');
				assert.equal(courseId, 3);
				assert.equal(id, 7);
				saves.push(structuredClone(entries));
				Object.assign(
					category,
					load('src/domain/grades/score-entries').entryTotals(entries),
					{ entries },
				);
			},
		};
	if (specifier.startsWith('@/domain/grades/')) return load(`src/${specifier.slice(2)}`);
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
function render() {
	cursor = refCursor = 0;
	effects = [];
	const tree = mod.exports.ScoreRow({
		category,
		onDirty: (_, v) => dirty.push(v),
		onInvalid: (_, v) => invalid.push(v),
		registerCommit: (_, fn) => {
			pendingCommit = fn;
		},
	});
	effects.forEach((effect) => effect());
	return tree;
}
const fields = (label) =>
	nodes(
		render(),
		(n) => n.type === 'TableInput' && String(n.props.label).startsWith(`${label} ·`),
	).map((n) => n.props);
// The first entry is added with a button; once there is a table, with the plus under its last row.
const addButtons = (tree) =>
	nodes(tree, (n) => n.type === 'AppButton' && n.props.label === 'Add entry');
const addCells = (tree) => nodes(tree, (n) => n.type === 'TableAddRow');
function add() {
	const tree = render();
	(addButtons(tree)[0] ?? addCells(tree)[0]).props.onPress();
}
const notes = (tree) =>
	nodes(tree, (n) => n.type === 'AppText')
		.map((n) => String(n.props.children))
		.filter((text) => /Add an entry with earned/.test(text));
{
	const empty = render();
	assert.equal(addButtons(empty).length, 1, 'With no entries there is an Add entry button');
	assert.equal(addCells(empty).length, 0);
	assert.equal(notes(empty).length, 1, 'and a note about what an entry needs');
	assert.equal(nodes(empty, (n) => n.type === 'DataTable').length, 0, 'but no table');
}
assert.equal(fields('Earned points').length, 0);
add();
{
	const withEntry = render();
	assert.equal(nodes(withEntry, (n) => n.type === 'DataTable').length, 1);
	assert.equal(addButtons(withEntry).length, 0, 'Once there is a table the button is gone');
	assert.equal(notes(withEntry).length, 0, 'and so is the note');
	assert.equal(addCells(withEntry).length, 1, 'a plus under the last row adds the next entry');
	const rows = nodes(withEntry, (n) => n.type === 'DataTable')[0].props.children.flat();
	assert.equal(rows.at(-1).type, 'TableAddRow', 'The plus is the last thing in the table');
}
{
	// The number columns have a fixed width wide enough for their headings (about 7 points a letter, plus the
	// cell's padding and line), so a heading like "Possible" never wraps onto a second line.
	const columns = nodes(render(), (n) => n.type === 'DataTable')[0].props.columns;
	for (const column of columns.filter((c) => c.label !== 'Entry'))
		assert.ok(
			column.width >= column.label.length * 7 + 25,
			`${column.label} is wide enough for its heading`,
		);
}
fields('Entry name')[0].onChangeText('Quiz 1');
fields('Earned points')[0].onChangeText('14');
fields('Earned points')[0].onEndEditing();
const before = saves.length;
fields('Possible points')[0].onChangeText('2');
assert.equal(saves.length, before, 'Do not publish the first digit of 20');
fields('Possible points')[0].onChangeText('20');
assert.equal(saves.length, before);
fields('Possible points')[0].onEndEditing();
assert.equal(category.earned, 14);
assert.equal(category.possible, 20);
add();
fields('Entry name')[1].onChangeText('Quiz 2');
fields('Earned points')[1].onChangeText('0');
fields('Possible points')[1].onChangeText('10');
assert.equal(pendingCommit(), true, 'Navigation flushes the latest drafts');
assert.deepEqual(
	[category.earned, category.possible],
	[14, 30],
	'Totals use points, not the average of percentages',
);
fields('Possible points')[1].onChangeText('0');
const validCount = saves.length;
assert.equal(pendingCommit(), false);
assert.equal(saves.length, validCount);
assert.equal(dirty.at(-1), true);
fields('Possible points')[1].onChangeText('10');
failSave = true;
assert.equal(pendingCommit(), false);
assert.equal(invalid.at(-1), true);
failSave = false;
assert.equal(pendingCommit(), true);
const remove = nodes(
	render(),
	(n) => n.type === 'RemoveButton' && n.props.label === 'Remove Quiz 2 from Quizzes',
)[0];
remove.props.onPress();
assert.equal(fields('Entry name').length, 1);
assert.deepEqual([category.earned, category.possible], [14, 20]);
nodes(render(), (n) => n.type === 'RemoveButton')[0].props.onPress();
assert.deepEqual([category.earned, category.possible], [null, null]);
console.log(
	'PASS: add/edit/remove entries, weighted point totals, zero scores, multi-digit buffering, navigation flush and save-failure protection.',
);
