const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { load } = require('./test-course-extraction.cjs');
let hooks = [],
	cursor = 0;
const mod = new Module(__filename, module);
mod.require = (specifier) => {
	if (specifier === 'react')
		return {
			useState: (initial) => {
				const i = cursor++;
				if (!(i in hooks)) hooks[i] = initial;
				return [hooks[i], (value) => (hooks[i] = value)];
			},
		};
	if (specifier === 'react-native') return { View: 'View' };
	if (specifier.startsWith('@/components/ui/')) {
		const names = {
			'app-button': 'AppButton',
			'app-card': 'AppCard',
			'app-text': 'AppText',
			'select-field': 'SelectField',
			'text-field': 'TextField',
		};
		const name = names[specifier.split('/').at(-1)];
		return { [name]: name };
	}
	if (specifier.startsWith('@/domain/grades/')) return load(`src/${specifier.slice(2)}`);
	return require(specifier);
};
const file = path.resolve(__dirname, '../src/features/grades/target-grade-planner.tsx');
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
const saved = [];
let props = {
	target: 9000,
	onChange: (value) => saved.push(value),
	entries: [
		{ name: 'Homework', weight: 2000, earned: 180, possible: 200 },
		{ name: 'Quizzes', weight: 1000, earned: 85, possible: 100 },
		{ name: 'Midterms', weight: 4000, earned: 90, possible: 100 },
		{ name: 'Final exam', weight: 3000, earned: null, possible: null },
	],
};
const render = () => {
	cursor = 0;
	return mod.exports.TargetGradePlanner(props);
};
function find(node, predicate) {
	if (!node || typeof node !== 'object') return;
	if (predicate(node)) return node;
	for (const child of [node.props?.children].flat(Infinity)) {
		const result = find(child, predicate);
		if (result) return result;
	}
}
let tree = render();
assert.ok(find(tree, (n) => n.type === 'AppText' && n.props.children === '91.7%'));
assert.ok(
	find(
		tree,
		(n) =>
			n.type === 'AppText' &&
			typeof n.props.children === 'string' &&
			n.props.children.includes('Final exam'),
	),
);
find(tree, (n) => n.type === 'SelectField').props.onSelect(8000);
assert.equal(saved.at(-1), 8000);
find(render(), (n) => n.type === 'SelectField').props.onSelect('custom');
tree = render();
find(tree, (n) => n.type === 'TextField').props.onChangeText('87.5');
find(render(), (n) => n.type === 'AppButton' && n.props.label === 'Apply target').props.onPress();
assert.equal(saved.at(-1), 8750);
find(render(), (n) => n.type === 'SelectField').props.onSelect('custom');
find(render(), (n) => n.type === 'TextField').props.onChangeText('101');
const count = saved.length;
find(render(), (n) => n.type === 'AppButton' && n.props.label === 'Apply target').props.onPress();
assert.equal(saved.length, count);
assert.ok(find(render(), (n) => n.props?.accessibilityRole === 'alert'));
props = { ...props, pending: true };
assert.equal(
	find(render(), (n) => n.type === 'AppText' && n.props.children === '91.7%'),
	undefined,
);
props = {
	...props,
	pending: false,
	entries: props.entries.map((e) => ({ ...e, earned: 90, possible: 100 })),
};
assert.ok(find(render(), (n) => n.type === 'AppText' && n.props.children === 'Reached'));
console.log(
	'PASS: target planner shows the Figma example, accepts preset/custom percentages, and hides stale or invalid projections.',
);

const { canPlanLastCategory, calculateTarget } = load('src/domain/grades/grade-math');
const categories = [
	{ name: 'Quizzes', weight: 2000, earned: 14, possible: 20 },
	{ name: 'Assignments', weight: 3000, earned: 90, possible: 100 },
	{ name: 'Final', weight: 5000, earned: null, possible: null },
];
assert.equal(canPlanLastCategory(categories), true);
assert.equal(calculateTarget(categories, 85).required, 88);
assert.equal(
	canPlanLastCategory(categories.map((c) => ({ ...c, earned: null, possible: null }))),
	false,
);
assert.equal(
	canPlanLastCategory(categories.map((c) => ({ ...c, earned: 90, possible: 100 }))),
	false,
);
assert.equal(canPlanLastCategory([{ weight: 10000, earned: null, possible: null }]), false);
assert.equal(canPlanLastCategory(categories.map((c) => ({ ...c, weight: 1000 }))), false);
assert.equal(calculateTarget(categories, 100).status, 'unreachable');
assert.equal(calculateTarget(categories, 30).status, 'secured');
console.log(
	'PASS: last-category planner requires exactly one unscored category and handles reachable, secured and impossible targets.',
);
