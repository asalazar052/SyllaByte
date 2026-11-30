// Exercise the calculator's real button and removal handlers before native blur occurs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { load } = require('./test-course-extraction.cjs');
let hooks, cursor, events, removal;
// Whether the device remembers the help as seen, what was written to it, and the effects waiting to run.
let helpSeen = true,
	helpWrites = [],
	effects = [];
const row = {
	id: 7,
	courseId: 3,
	name: 'Homework',
	weight: 10000,
	earned: 14,
	possible: 20,
	edited: false,
};
const mod = new Module(__filename, module);
mod.require = (specifier) => {
	if (specifier === 'react')
		return {
			useState: (initial) => {
				const i = cursor++;
				if (!(i in hooks)) hooks[i] = initial;
				return [
					hooks[i],
					(next) => {
						hooks[i] = typeof next === 'function' ? next(hooks[i]) : next;
					},
				];
			},
			useRef: (initial) => {
				const i = cursor++;
				if (!(i in hooks)) hooks[i] = { current: initial };
				return hooks[i];
			},
			useCallback: (fn) => fn,
			useEffect: (effect) => {
				effects.push(effect);
			},
		};
	if (specifier === 'expo-router')
		return {
			useLocalSearchParams: () => ({ id: '3' }),
			router: {
				dismissTo: (destination) => {
					assert.equal(destination.params.id, 3);
					events.push('navigate');
				},
			},
			usePreventRemove: (active, callback) => {
				removal = { active, callback };
				return () => events.push('disable');
			},
		};
	if (specifier === 'react-native')
		return {
			View: 'View',
			Pressable: 'Pressable',
			Keyboard: { dismiss: () => events.push('dismiss') },
			AppState: { addEventListener: () => ({ remove() {} }) },
		};
	if (specifier === '@/hooks/use-stored-state')
		return {
			useStoredState: (key, fallback, parse) => {
				assert.equal(key, 'gradeCalculatorHelpSeen');
				assert.equal(fallback, false);
				assert.equal(parse('junk'), false, 'Anything but true counts as not seen');
				return [
					helpSeen,
					(next) => {
						helpWrites.push(next);
						helpSeen = next;
					},
				];
			},
		};
	if (specifier === '@/db/use-query')
		return {
			useQuery: (q) => ({
				updatedAt: 1,
				data:
					q === 'course'
						? { id: 3, code: 'TEST 101', title: 'Test course' }
						: q === 'categories'
							? [row]
							: [],
			}),
		};
	if (specifier === '@/db/queries')
		return {
			courseQuery: () => 'course',
			courseSyllabusQuery: () => 'syllabus',
			gradingCategoriesQuery: () => 'categories',
			gradingSchemeQuery: () => 'schemes',
		};
	if (specifier === '@/domain/commands') return {};
	if (specifier === '@/domain/grades/grading-draft')
		return {
			gradingDraft: (rows) => ({
				notes: [],
				categories: rows.map((c) => ({
					id: String(c.id),
					name: c.name,
					weight: String(c.weight / 100),
				})),
			}),
		};
	if (specifier === '@/domain/grades/grade-math') return load('src/domain/grades/grade-math');
	if (specifier === '@/features/pdf-reader') return {};
	if (specifier === '@/domain/extraction/grading') return {};
	if (specifier === '@/lib/syllabus-storage') return {};
	const named = {
		'@/components/ui/app-button': 'AppButton',
		'@/components/ui/app-card': 'AppCard',
		'@/components/ui/app-icon': 'AppIcon',
		'@/components/ui/app-text': 'AppText',
		'@/components/ui/info-dialog': 'InfoDialog',
		'@/components/ui/page-header': 'PageHeader',
		'@/components/ui/screen': 'Screen',
		'./grade-summary': 'GradeSummary',
		'./grading-editor': 'GradingEditor',
		'./score-row': 'ScoreRow',
		'./target-grade-planner': 'TargetGradePlanner',
	};
	if (named[specifier]) return { [named[specifier]]: named[specifier] };
	return require(specifier);
};
const filename = path.resolve(__dirname, '../src/features/grades/grade-calculator-screen.tsx');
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
function find(node, predicate) {
	if (!node || typeof node !== 'object') return;
	if (predicate(node)) return node;
	for (const child of [node.props?.children].flat(Infinity)) {
		const result = find(child, predicate);
		if (result) return result;
	}
}
function render() {
	cursor = 0;
	effects = [];
	const outer = mod.exports.GradeCalculatorScreen();
	return outer.type(outer.props);
}
function setup(succeeds) {
	hooks = [];
	events = [];
	let tree = render();
	const props = find(tree, (n) => n.type === 'ScoreRow').props;
	props.registerCommit(7, () => {
		events.push('commit');
		if (succeeds) props.onDirty(7, false);
		return succeeds;
	});
	props.onDirty(7, true);
	tree = render();
	assert.equal(removal.active, true);
	return tree;
}
function press(tree, label) {
	const button = find(
		tree,
		(n) =>
			n.type === 'Pressable' &&
			find(n, (c) => c.type === 'AppText' && c.props.children === label),
	);
	assert.ok(button, `Missing ${label} button`);
	button.props.onPress();
}
for (const action of ['Back', 'Edit weights']) {
	let tree = setup(true);
	if (action === 'Back') find(tree, (n) => n.type === 'PageHeader').props.onBack();
	else press(tree, action);
	assert.equal(events[0], 'commit', `${action} must save pending input first`);
	if (action === 'Edit weights') {
		assert.deepEqual(events, ['commit', 'dismiss']);
		assert.ok(
			find(render(), (n) => n.type === 'GradingEditor'),
			'Open weights only after saving',
		);
	} else assert.deepEqual(events, ['commit', 'dismiss', 'disable', 'navigate']);
	tree = setup(false);
	if (action === 'Back') find(tree, (n) => n.type === 'PageHeader').props.onBack();
	else press(tree, action);
	assert.deepEqual(events, ['commit'], `${action} must stay put when validation or saving fails`);
	tree = render();
	assert.equal(removal.active, true);
	assert.equal(
		find(tree, (n) => n.type === 'GradingEditor'),
		undefined,
	);
}
setup(true);
removal.callback({ repeat: () => events.push('repeat') });
assert.deepEqual(
	events,
	['commit', 'dismiss', 'repeat'],
	'Native back must save before resuming navigation',
);
render();
assert.equal(removal.active, false);
setup(false);
removal.callback({ repeat: () => events.push('repeat') });
assert.deepEqual(events, ['commit'], 'Failed save must block native back');

// The help opens by itself the first time, is marked as seen, and never opens by itself again.
const dialog = (tree) => find(tree, (n) => n.type === 'InfoDialog');
const runEffects = () => effects.splice(0).forEach((effect) => effect());
hooks = [];
helpSeen = false;
helpWrites = [];
let helpTree = render();
assert.equal(dialog(helpTree).props.visible, true, 'First visit: the help is showing');
runEffects();
assert.deepEqual(helpWrites, [true], 'and is remembered as seen straight away');
helpTree = render();
assert.equal(dialog(helpTree).props.visible, true, 'It stays up until it is closed');
dialog(helpTree).props.onClose();
helpTree = render();
assert.equal(dialog(helpTree).props.visible, false, 'Closing it closes it');
runEffects();
assert.deepEqual(helpWrites, [true], 'and nothing more is written');
// A later visit, with the device remembering: it stays closed, and nothing is written again.
hooks = [];
helpWrites = [];
helpTree = render();
assert.equal(dialog(helpTree).props.visible, false, 'Later visits: the help is not showing');
runEffects();
assert.deepEqual(helpWrites, []);
// The help button still opens it whenever the user asks.
find(helpTree, (n) => n.type === 'PageHeader').props.accessory.props.onPress();
assert.equal(dialog(render()).props.visible, true, 'The help button opens it');

console.log(
	'PASS: Back, Edit weights and native removal commit pending scores first and block transitions on failure; the help opens on the first visit only.',
);
