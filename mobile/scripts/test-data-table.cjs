// The table lines up: heading cells and row cells are sized the same way, and the plus and minus are equally thick.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const ts = require('typescript');

const filename = path.resolve(__dirname, '../src/components/ui/data-table.tsx');
const mod = new Module(filename, module);
mod.require = (specifier) => {
	if (specifier === 'react-native')
		return { View: 'View', Pressable: 'Pressable', TextInput: 'TextInput' };
	if (specifier === '@/constants/theme') return require('../src/constants/palette.js');
	if (specifier === './app-text') return { AppText: 'AppText' };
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
const { DataTable, TableRow, TableInput, RemoveButton, TableAddRow } = mod.exports;

function nodes(node, predicate) {
	if (!node || typeof node !== 'object') return [];
	return [
		...(predicate(node) ? [node] : []),
		...[node.props?.children].flat(Infinity).flatMap((child) => nodes(child, predicate)),
	];
}

const columns = [
	{ label: 'Entry', flex: 2 },
	{ label: 'Earned', flex: 1 },
	{ label: 'Possible', flex: 1 },
];

// A heading cell and a row cell are the same outer box: sized by the column alone, with the padding inside.
// Padding on the outer box of one and not the other is what made the columns drift apart.
const table = DataTable({ columns, children: [] });
const heading = table.props.children[0];
const headingBox = heading.props.children[0];
const headingSpacer = heading.props.children[1];
const cells = columns.map((column) => TableInput({ column, label: column.label }));
columns.forEach((column, index) => {
	assert.deepEqual(
		headingBox[index].props.style,
		cells[index].props.style,
		`${column.label} widths match`,
	);
	for (const box of [headingBox[index], cells[index]])
		assert.ok(
			!/\bp[xytblr]?-/.test(box.props.className),
			'The outer box has no padding of its own',
		);
});
assert.equal(
	headingSpacer.props.style.width,
	RemoveButton({ label: 'x', onPress() {} }).props.style.width,
	'The blank heading cell is as wide as the remove buttons below it',
);
// The plus has its line on its left edge, and the cells above have theirs on their right edge, so the plus is one
// line's width wider for the two lines to be in the same place.
assert.equal(
	TableAddRow({ label: 'x', onPress() {} }).props.children.props.style.width,
	RemoveButton({ label: 'x', onPress() {} }).props.style.width + 1,
	'The plus sits in the minuses column with its line level with theirs',
);

// The cells of a row stretch to its height, so the lines between them reach its bottom.
assert.match(TableRow({ children: [] }).props.className, /items-stretch/);

// An editable cell has an underline, and a locked one does not. The note goes inside the cell.
assert.match(cells[0].props.children[0].props.className, /border-b/);
assert.match(cells[0].props.children[0].props.className, /border-sylla-softBlue/);
assert.match(
	TableInput({ column: columns[0], label: 'x', editable: false }).props.children[0].props
		.className,
	/border-transparent/,
);
const withNote = TableInput({ column: columns[0], label: 'x', note: 'Page 1' });
assert.equal(withNote.props.children[1].props.children, 'Page 1');
assert.equal(cells[0].props.children[1], undefined, 'No note, no space for one');

// The minus and the plus are drawn from bars of one thickness.
const bars = (button) => {
	const mark = button.props.children;
	return nodes(
		mark.type(mark.props),
		(n) => n.type === 'View' && n.props.style?.position === 'absolute',
	);
};
const minus = bars(RemoveButton({ label: 'x', onPress() {} }));
const plus = bars(TableAddRow({ label: 'x', onPress() {} }).props.children);
assert.equal(minus.length, 1);
assert.equal(plus.length, 2);
const thickness = (bar) => Math.min(bar.props.style.width, bar.props.style.height);
assert.ok([...minus, ...plus].every((bar) => thickness(bar) === thickness(minus[0])));
assert.equal(minus[0].props.style.backgroundColor, '#A34F47', 'The minus is red');
assert.equal(
	plus[0].props.style.backgroundColor,
	require('../src/constants/palette.js').SyllaColors.forest,
	'The plus is green',
);
console.log(
	'PASS: table columns line up, cells reach the bottom of their row, editable cells are underlined, plus and minus match.',
);
