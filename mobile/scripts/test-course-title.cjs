// The title box on the appearance screen saves as it is typed in, like the icon and color choices.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const { mock } = require('node:test');
const ts = require('typescript');

mock.timers.enable({ apis: ['setTimeout'] });

// Just enough of React to run one component: state, refs, and effects that re-run when their inputs change.
let hooks = [];
let cursor = 0;
let pendingEffects = [];
function runtime() {
	return {
		useState(initial) {
			const slot = cursor++;
			if (!(slot in hooks)) hooks[slot] = { value: initial };
			return [
				hooks[slot].value,
				(next) => {
					hooks[slot].value = next;
				},
			];
		},
		useRef(initial) {
			const slot = cursor++;
			if (!(slot in hooks)) hooks[slot] = { value: { current: initial } };
			return hooks[slot].value;
		},
		useEffect(effect, deps) {
			const slot = cursor++;
			const previous = hooks[slot];
			const changed =
				!previous ||
				!deps ||
				deps.some((dep, index) => !Object.is(dep, previous.deps[index]));
			if (!changed) return;
			pendingEffects.push(() => {
				previous?.cleanup?.();
				hooks[slot] = { deps, cleanup: effect() };
			});
		},
	};
}

const writes = [];
const codeWrites = [];
let failWrites = false;
let codeProblem = null;
const modules = new Map();
function requireFor(from) {
	return (specifier) => {
		if (specifier === 'react') return runtime();
		if (specifier === 'react-native') return { View: 'View', TextInput: 'TextInput' };
		if (specifier === '@/constants/theme') return require('../src/constants/palette.js');
		if (specifier === '@/components/ui/app-text') return { AppText: 'AppText' };
		if (specifier === '@/components/ui/text-field') return { TextField: 'TextField' };
		if (specifier === '@/domain/commands')
			return {
				COURSE_CODE_MAX_LENGTH: 40,
				updateCourseTitle(id, title) {
					if (failWrites) throw new Error('Storage unavailable');
					writes.push({ id, title });
				},
				updateCourseCode(id, code) {
					if (codeProblem) throw new Error(codeProblem);
					codeWrites.push({ id, code });
				},
			};
		if (specifier.startsWith('./'))
			return compile(path.resolve(path.dirname(from), `${specifier}.ts`));
		return require(specifier);
	};
}
function compile(filename) {
	const file = fs.existsSync(filename) ? filename : filename.replace(/\.ts$/, '.tsx');
	if (modules.has(file)) return modules.get(file).exports;
	const mod = new Module(file, module);
	modules.set(file, mod);
	mod.require = requireFor(file);
	mod._compile(
		ts.transpileModule(fs.readFileSync(file, 'utf8'), {
			compilerOptions: {
				module: ts.ModuleKind.CommonJS,
				jsx: ts.JsxEmit.ReactJSX,
				target: ts.ScriptTarget.ES2022,
			},
		}).outputText,
		file,
	);
	return mod.exports;
}
const mod = {
	exports: compile(path.resolve(__dirname, '../src/features/courses/editable-course-title.tsx')),
};
const codeField = compile(path.resolve(__dirname, '../src/features/courses/course-code-field.tsx'));

let done = 0;
function render(props = {}) {
	cursor = 0;
	const tree = mod.exports.EditableCourseTitle({
		courseId: 5,
		title: 'Original',
		onDone: () => done++,
		...props,
	});
	// Effects run once the screen has drawn.
	for (const run of pendingEffects.splice(0)) run();
	return tree;
}
function find(node, predicate) {
	if (!node || typeof node !== 'object') return;
	if (predicate(node)) return node;
	for (const child of [node.props?.children].flat(Infinity)) {
		const found = find(child, predicate);
		if (found) return found;
	}
}
const input = (tree) => find(tree, (n) => n.type === 'TextInput');
const type = (value) => {
	input(render()).props.onChangeText(value);
	return render();
};
const unmount = () => {
	for (const hook of hooks) hook?.cleanup?.();
};

// Starts from the current title and writes nothing until typing pauses.
let tree = render();
assert.equal(input(tree).props.value, 'Original');
assert.equal(input(tree).props.autoFocus, true);
mock.timers.tick(1000);
assert.deepEqual(writes, [], 'Opening the box does not write the unchanged title');
tree = type('Renamed');
mock.timers.tick(399);
assert.deepEqual(writes, [], 'Nothing is written while the user is still typing');
mock.timers.tick(1);
assert.deepEqual(writes, [{ id: 5, title: 'Renamed' }], 'The title is saved after a pause');
mock.timers.tick(1000);
assert.equal(writes.length, 1, 'It is not saved twice');

// Each keystroke restarts the wait, and only the last text is written.
type('Renamed a');
mock.timers.tick(300);
type('Renamed ab');
mock.timers.tick(300);
assert.equal(writes.length, 1);
mock.timers.tick(100);
assert.deepEqual(writes.at(-1), { id: 5, title: 'Renamed ab' });
assert.equal(writes.length, 2);

// A blank title is never written, and says why.
tree = type('   ');
mock.timers.tick(400);
assert.equal(writes.length, 2);
tree = render();
assert.ok(
	find(tree, (n) => n.props?.accessibilityRole === 'alert'),
	'A blank title explains itself',
);
tree = type('Back again');
mock.timers.tick(400);
assert.equal(writes.at(-1).title, 'Back again');
assert.equal(
	find(render(), (n) => n.props?.accessibilityRole === 'alert'),
	undefined,
	'The message goes once the title is valid',
);

// A failed save tells the user and is retried by the next change.
failWrites = true;
type('Will fail');
mock.timers.tick(400);
assert.ok(find(render(), (n) => n.props?.accessibilityRole === 'alert'));
failWrites = false;
type('Will work');
mock.timers.tick(400);
assert.equal(writes.at(-1).title, 'Will work');

// Leaving right after typing still saves it, whether by closing the screen or by pressing return.
type('Typed then left');
unmount();
assert.equal(writes.at(-1).title, 'Typed then left', 'Closing the screen saves the last text');
input(tree).props.onSubmitEditing();
input(tree).props.onBlur();
assert.equal(done, 2, 'Return and losing focus both finish editing');
assert.equal(input(tree).props.maxLength, 200);

// The code box saves the same way, tells the user when another course in the semester has the code, and cleans up.
hooks = [];
cursor = 0;
pendingEffects = [];
function renderCode(props = {}) {
	cursor = 0;
	const tree = codeField.CourseCodeField({ courseId: 9, code: 'CS 101', ...props });
	for (const run of pendingEffects.splice(0)) run();
	return tree;
}
const codeBox = (tree) => find(tree, (n) => n.type === 'TextField');
const typeCode = (value) => {
	codeBox(renderCode()).props.onChangeText(value);
	return renderCode();
};
tree = renderCode();
// A TextField is flex-1, which collapses its height down a column and made it draw over the icon picker under
// it, so it has to sit in a row.
const holder = find(tree, (n) =>
	[n.props?.children].flat().some((child) => child?.type === 'TextField'),
);
assert.match(holder.props.className, /flex-row/, 'The code box sits in a row');
assert.equal(codeBox(tree).props.value, 'CS 101');
assert.equal(codeBox(tree).props.label, 'Course code');
assert.equal(codeBox(tree).props.maxLength, 40);
mock.timers.tick(1000);
assert.deepEqual(codeWrites, [], 'The unchanged code is not written');
typeCode('  CS 102 ');
mock.timers.tick(400);
assert.deepEqual(
	codeWrites,
	[{ id: 9, code: 'CS 102' }],
	'The code is saved trimmed, after a pause',
);
typeCode('   ');
mock.timers.tick(400);
assert.equal(codeWrites.length, 1, 'A blank code is not saved');
assert.ok(find(renderCode(), (n) => n.props?.accessibilityRole === 'alert'));
codeProblem = 'Another course in this semester already uses that code.';
tree = typeCode('MATH 200');
mock.timers.tick(400);
assert.equal(codeWrites.length, 1, 'A taken code is not saved');
assert.equal(
	find(renderCode(), (n) => n.props?.accessibilityRole === 'alert').props.children,
	codeProblem,
	'The user is told why',
);
assert.equal(codeBox(renderCode()).props.value, 'MATH 200', 'What was typed stays in the box');
codeProblem = null;
typeCode('MATH 201');
for (const hook of hooks) hook?.cleanup?.();
assert.equal(codeWrites.at(-1).code, 'MATH 201', 'Closing the screen saves the last code');

mock.timers.reset();
console.log(
	'PASS: the title and code save after typing pauses and on leaving; blank, failed and duplicate saves are reported.',
);
