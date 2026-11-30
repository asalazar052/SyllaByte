const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const ts = require('typescript');
const { load } = require('./test-course-extraction.cjs');
const {
	suggestCourseSymbol,
	emptyAppearance,
	COURSE_ICON_OPTIONS,
	COURSE_COLOR_OPTIONS,
	resolveCourseAppearance,
	coursePalette,
} = load('src/domain/course-appearance');
const { validateDraft } = load('src/domain/course-draft');
const { createCourseDraft } = require('./fixtures/course-draft.cjs');
assert.equal(
	suggestCourseSymbol('CSCE 43203/51703', 'Formal Languages and Computability'),
	'brain',
);
assert.equal(suggestCourseSymbol('CSCE 45203', 'Mobile Programing'), 'brain');
assert.equal(suggestCourseSymbol('MATH 101', 'Biology examples in calculus'), 'sigma');
assert.equal(suggestCourseSymbol('BIOL 101', 'Biology'), 'sprout');
assert.equal(suggestCourseSymbol('ENGL 101', 'Composition'), 'feather');
assert.equal(suggestCourseSymbol('PLSC 20003', 'Government'), 'landmark');
assert.equal(suggestCourseSymbol('UNKNOWN 101', 'Special topic'), 'courses');
const resolved = resolveCourseAppearance('CSCE 43203', 'Formal Languages', emptyAppearance(), [
	coursePalette[0],
]);
assert.equal(resolved.icon, 'brain');
assert.equal(resolved.accentColor, coursePalette[1].accentColor);
const manual = { icon: 'feather', color: 'purple' };
assert.equal(
	resolveCourseAppearance('MATH 101', 'Calculus', manual, coursePalette).icon,
	'feather',
);
assert.equal(
	resolveCourseAppearance('MATH 101', 'Calculus', manual, coursePalette).accentColor,
	coursePalette[2].accentColor,
);
assert.equal(resolveCourseAppearance('CS 101', 'Programming', undefined, []).icon, 'brain');
assert.ok(validateDraft({ ...createCourseDraft(), appearance: { icon: 'trash', color: 'blue' } }));
assert.ok(
	validateDraft({ ...createCourseDraft(), appearance: { icon: 'courses', color: 'neon' } }),
);
assert.equal(
	validateDraft({ ...createCourseDraft(), appearance: undefined }),
	null,
	'Old in-memory review drafts still use defaults',
);
let semesters = [{ id: 3, name: 'Fall 2026' }];
const mod = new Module(__filename, module);
mod.require = (specifier) => {
	if (specifier === 'react-native') return { View: 'View', Pressable: 'Pressable' };
	if (specifier === '@/db/use-query')
		return {
			useQuery: (q) => ({ data: q === 'semesters' ? semesters : [coursePalette[0]] }),
		};
	if (specifier === '@/db/queries')
		return {
			semestersQuery: () => 'semesters',
			semesterCoursesQuery: (id) => {
				assert.equal(id, 3);
				return 'courses';
			},
		};
	if (specifier === '@/domain/course-appearance') return load('src/domain/course-appearance');
	if (specifier === '@/constants/theme') return require('../src/constants/palette.js');
	// The grid calls back for each item; this keeps its tiles where the tests can find them.
	if (specifier === '@/components/ui/choice-grid')
		return {
			ChoiceGrid: ({ items, children, ...props }) => ({
				type: 'ChoiceGrid',
				props: { ...props, children: items.map(children) },
			}),
			ChoiceTile: 'ChoiceTile',
		};
	const names = {
		'@/components/ui/app-card': 'AppCard',
		'@/components/ui/app-icon': 'AppIcon',
		'@/components/ui/app-text': 'AppText',
		'@/features/courses': 'CourseIcon',
	};
	if (names[specifier]) return { [names[specifier]]: names[specifier] };
	return require(specifier);
};
const filename = path.resolve(__dirname, '../src/features/upload/course-appearance-picker.tsx');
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
	const shown = typeof node.type === 'function' ? node.type(node.props) : node;
	for (const child of [shown.props?.children].flat(Infinity)) {
		const found = find(child, predicate);
		if (found) return found;
	}
}
let chosen = emptyAppearance();
const render = (extra = {}) =>
	mod.exports.CourseAppearancePicker({
		code: 'CSCE 43203',
		title: 'Formal Languages',
		semesterName: 'Fall 2026',
		value: chosen,
		onChange: (value) => (chosen = value),
		...extra,
	});
let tree = render();
assert.equal(find(tree, (n) => n.type === 'CourseIcon').props.icon, 'brain');
assert.equal(
	find(tree, (n) => n.type === 'CourseIcon').props.color,
	coursePalette[1].accentColor,
	'The preview icon uses the accent color it will be saved with',
);
assert.equal(find(tree, (n) => n.props?.label === 'Green color').props.selected, true);
find(tree, (n) => n.props?.label === 'Feather symbol').props.onPress();
find(render(), (n) => n.props?.label === 'Lavender color').props.onPress();
assert.deepEqual(chosen, { icon: 'feather', color: 'purple' });
tree = render({ code: 'MATH 101', title: 'Calculus' });
assert.equal(find(tree, (n) => n.type === 'CourseIcon').props.icon, 'feather');
assert.equal(find(tree, (n) => n.props?.label === 'Lavender color').props.selected, true);
find(
	tree,
	(n) =>
		n.type === 'Pressable' &&
		find(n, (c) => c.type === 'AppText' && c.props.children === 'Use suggested look'),
).props.onPress();
assert.deepEqual(chosen, emptyAppearance());
assert.equal(
	find(render({ disabled: true }), (n) => n.props?.label === 'Feather symbol').props.disabled,
	true,
);
assert.equal(COURSE_ICON_OPTIONS.length, 18);
assert.equal(COURSE_COLOR_OPTIONS.length, 8);
console.log(
	'PASS: subject suggestions, themed choices, preview, manual overrides, reset, disabled state and old-draft compatibility.',
);

// The course page's header: a menu at the top right holds Edit Appearance and the red Delete Course, which
// opens the confirmation. The title and icon are plain, with no pencil to press.
const pushes = [];
const replaces = [];
let headerState = [];
let headerCursor = 0;
const headerModule = new Module(__filename, module);
headerModule.require = (specifier) => {
	if (specifier === 'react')
		return {
			useState(initial) {
				const slot = headerCursor++;
				if (!(slot in headerState)) headerState[slot] = initial;
				return [
					headerState[slot],
					(next) => {
						headerState[slot] = next;
					},
				];
			},
		};
	if (specifier === 'react-native') return { View: 'View' };
	if (specifier === 'expo-router')
		return {
			router: { push: (href) => pushes.push(href), replace: (href) => replaces.push(href) },
		};
	if (specifier === '@/components/ui/page-header')
		return { PageHeader: 'PageHeader', goBackOr() {} };
	const name = specifier
		.split('/')
		.pop()
		.split('-')
		.map((s) => s[0].toUpperCase() + s.slice(1))
		.join('');
	if (specifier.startsWith('@/') || specifier.startsWith('./')) return { [name]: name };
	return require(specifier);
};
const headerFilename = path.resolve(__dirname, '../src/features/courses/course-header.tsx');
headerModule._compile(
	ts.transpileModule(fs.readFileSync(headerFilename, 'utf8'), {
		compilerOptions: {
			module: ts.ModuleKind.CommonJS,
			jsx: ts.JsxEmit.ReactJSX,
			target: ts.ScriptTarget.ES2022,
		},
	}).outputText,
	headerFilename,
);
const course = {
	id: 77,
	code: 'CS 101',
	title: 'Original title',
	icon: 'brain',
	...coursePalette[0],
	semester: { name: 'Fall 2026' },
};
const renderHeader = (value = course) => {
	headerCursor = 0;
	return headerModule.exports.CourseHeader({ course: value });
};
let header = renderHeader();
const pageHeader = find(header, (n) => n.type === 'PageHeader');
assert.equal(
	pageHeader.props.onTitlePress,
	undefined,
	'The title has no pencil on the course page',
);
assert.equal(pageHeader.props.titleSlot, undefined);
assert.equal(pageHeader.props.accessory.type, 'CourseIcon', 'The icon is plain, not a button');
assert.equal(
	pageHeader.props.accessory.props.color,
	course.accentColor,
	'The icon keeps its accent color',
);
const items = pageHeader.props.menu.props.items;
assert.deepEqual(
	items.map((item) => [item.label, Boolean(item.destructive)]),
	[
		['Edit Appearance', false],
		['Delete Course', true],
	],
);
assert.equal(find(header, (n) => n.type === 'DeleteCourseDialog').props.visible, false);
items[0].onPress();
assert.deepEqual(pushes, [{ pathname: '/courses/[id]/appearance', params: { id: 77 } }]);
items[1].onPress();
let dialog = find(renderHeader(), (n) => n.type === 'DeleteCourseDialog');
assert.equal(dialog.props.visible, true, 'Delete Course opens the confirmation');
assert.equal(dialog.props.id, 77);
assert.equal(dialog.props.code, 'CS 101');
dialog.props.onClose();
dialog = find(renderHeader(), (n) => n.type === 'DeleteCourseDialog');
assert.equal(dialog.props.visible, false, 'Cancelling closes it');
dialog.props.onDeleted();
assert.deepEqual(replaces, ['/courses'], 'A deleted course returns to the list');
headerCursor = 0;
header = headerModule.exports.CourseHeader({ course: undefined });
assert.equal(find(header, (n) => n.type === 'PageHeader').props.menu, undefined);
assert.equal(
	find(header, (n) => n.type === 'DeleteCourseDialog'),
	undefined,
);
console.log(
	'PASS: the course page has an options menu with Edit Appearance and a red Delete Course, and plain title and icon.',
);
