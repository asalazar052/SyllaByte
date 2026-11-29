// Exercise the actual score input handlers with lightweight hook/host shims.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { load } = require('./test-course-extraction.cjs');
const saves = [];
let failSave = false;
const filename = path.resolve(__dirname, '../src/features/grades/score-row.tsx');
const mod = new Module(filename, module);
mod.require = (specifier) => {
	if (specifier === 'react')
		return {
			useState: (initial) => [initial, () => {}],
			useRef: (current) => ({ current }),
			useEffect: (effect) => effect(),
		};
	if (specifier === 'react-native') return { View: 'View' };
	if (specifier === '@/components/ui/app-text') return { AppText: 'AppText' };
	if (specifier === '@/components/ui/text-field') return { TextField: 'TextField' };
	if (specifier === '@/db/grading')
		return {
			saveScorePoints: (...args) => {
				if (failSave) throw new Error('disk full');
				saves.push(args);
			},
		};
	if (specifier === './grade-math') return load('src/features/grades/grade-math');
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
const { ScoreRow } = mod.exports;
let done;
const invalid = [];
const dirty = [];
const tree = ScoreRow({
	category: { id: 7, courseId: 3, name: 'Quizzes', weight: 10000, earned: null, possible: null },
	onInvalid: (id, value) => invalid.push(value),
	onDirty: (id, value) => dirty.push(value),
	registerCommit: (id, commit) => {
		done = commit;
	},
});
function field(node, label) {
	if (!node || typeof node !== 'object') return;
	if (node.type === 'TextField' && node.props.label === label) return node.props;
	for (const child of [node.props?.children].flat(Infinity)) {
		const found = field(child, label);
		if (found) return found;
	}
}
const earned = field(tree, 'Earned points');
const possible = field(tree, 'Possible points');
earned.onChangeText('1');
earned.onChangeText('14');
earned.onEndEditing();
assert.deepEqual(saves.at(-1), [3, 7, 14, null]);
const before = saves.length;
possible.onChangeText('2');
assert.equal(dirty.at(-1), true, 'Editing must protect pending points from navigation');
assert.equal(saves.length, before, 'Typing the first digit must not publish 14/2');
possible.onChangeText('20');
assert.equal(saves.length, before, 'Typing stays local until the field is finished');
possible.onEndEditing();
assert.deepEqual(saves.at(-1), [3, 7, 14, 20]);
assert.equal(dirty.at(-1), false, 'Successful saves clear navigation protection');
const { calculateGrade } = load('src/features/grades/grade-math');
assert.equal(
	calculateGrade([{ weight: 10000, earned: saves.at(-1)[2], possible: saves.at(-1)[3] }]).grade,
	70,
);
possible.onChangeText('200');
assert.equal(done(), true, 'Done must flush the latest draft even before native blur');
assert.deepEqual(saves.at(-1), [3, 7, 14, 200]);
possible.onChangeText('0');
const count = saves.length;
assert.equal(done(), false);
assert.equal(saves.length, count, 'Invalid drafts must not overwrite saved points');
possible.onChangeText('20');
earned.onChangeText('0');
assert.equal(done(), true);
assert.deepEqual(saves.at(-1), [3, 7, 0, 20]);
possible.onChangeText('');
assert.equal(done(), true);
assert.deepEqual(saves.at(-1), [3, 7, 0, null]);
failSave = true;
assert.equal(done(), false, 'Save failures must keep score entry open');
assert.equal(invalid.at(-1), true);
assert.equal(dirty.at(-1), true, 'Save failures keep navigation protection');
console.log(
	'PASS: actual score entry handlers buffer digits, commit on field completion/Done, preserve zero/blank, and block invalid or failed saves.',
);
