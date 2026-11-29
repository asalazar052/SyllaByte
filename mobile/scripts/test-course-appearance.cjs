const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const ts = require('typescript');
const { load } = require('./test-course-extraction.cjs');
const { suggestCourseSymbol, emptyAppearance, courseSymbols } = load('src/lib/course-appearance');
const { resolveCourseAppearance, coursePalette } = load('src/lib/course-palette');
const { createSampleDraft, validateDraft } = load('src/lib/review-draft');
assert.equal(
	suggestCourseSymbol('CSCE 43203/51703', 'Formal Languages and Computability'),
	'brain',
);
assert.equal(suggestCourseSymbol('CSCE 45203', 'Mobile Programing'), 'brain');
assert.equal(suggestCourseSymbol('MATH 101', 'Biology examples in calculus'), 'sigma');
assert.equal(suggestCourseSymbol('BIOL 101', 'Biology'), 'sprout');
assert.equal(suggestCourseSymbol('ENGL 101', 'Composition'), 'feather');
assert.equal(suggestCourseSymbol('PLSC 20003', 'Government'), 'materials');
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
assert.ok(validateDraft({ ...createSampleDraft(), appearance: { icon: 'trash', color: 'blue' } }));
assert.ok(
	validateDraft({ ...createSampleDraft(), appearance: { icon: 'courses', color: 'neon' } }),
);
assert.equal(
	validateDraft({ ...createSampleDraft(), appearance: undefined }),
	null,
	'Old in-memory review drafts still use defaults',
);
let semesters = [{ id: 3, name: 'Fall 2026' }];
const mod = new Module(__filename, module);
mod.require = (specifier) => {
	if (specifier === 'react-native') return { View: 'View', Pressable: 'Pressable' };
	if (specifier === 'drizzle-orm/expo-sqlite')
		return {
			useLiveQuery: (q) => ({ data: q === 'semesters' ? semesters : [coursePalette[0]] }),
		};
	if (specifier === '@/db/queries')
		return {
			semestersQuery: () => 'semesters',
			semesterCoursesQuery: (id) => {
				assert.equal(id, 3);
				return 'courses';
			},
		};
	if (specifier === '@/lib/course-appearance') return load('src/lib/course-appearance');
	if (specifier === '@/lib/course-palette') return load('src/lib/course-palette');
	const names = {
		'@/components/ui/app-card': 'AppCard',
		'@/components/ui/app-icon': 'AppIcon',
		'@/components/ui/app-text': 'AppText',
		'@/features/courses/course-icon': 'CourseIcon',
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
	for (const child of [node.props?.children].flat(Infinity)) {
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
	find(tree, (n) => n.props?.accessibilityLabel === 'Green color').props.accessibilityState
		.checked,
	true,
);
find(tree, (n) => n.props?.accessibilityLabel === 'Writing symbol').props.onPress();
find(render(), (n) => n.props?.accessibilityLabel === 'Purple color').props.onPress();
assert.deepEqual(chosen, { icon: 'feather', color: 'purple' });
tree = render({ code: 'MATH 101', title: 'Calculus' });
assert.equal(find(tree, (n) => n.type === 'CourseIcon').props.icon, 'feather');
assert.equal(
	find(tree, (n) => n.props?.accessibilityLabel === 'Purple color').props.accessibilityState
		.checked,
	true,
);
find(
	tree,
	(n) =>
		n.type === 'Pressable' &&
		find(n, (c) => c.type === 'AppText' && c.props.children === 'Use suggested look'),
).props.onPress();
assert.deepEqual(chosen, emptyAppearance());
assert.equal(
	find(render({ disabled: true }), (n) => n.props?.accessibilityLabel === 'Writing symbol').props
		.disabled,
	true,
);
assert.equal(courseSymbols.length, 8);
console.log(
	'PASS: subject suggestions, themed choices, preview, manual overrides, reset, disabled state and old-draft compatibility.',
);

chosen = emptyAppearance();
const currentAppearance = { icon: 'sprout', accentColor: '#123456', iconBackground: '#abcdef' };
tree = render({ currentAppearance });
assert.equal(find(tree, (n) => n.type === 'CourseIcon').props.icon, 'sprout');
assert.equal(find(tree, (n) => n.type === 'CourseIcon').props.color, '#123456');
find(tree, (n) => n.props?.accessibilityLabel === 'Writing symbol').props.onPress();
tree = render({ currentAppearance });
assert.equal(find(tree, (n) => n.type === 'CourseIcon').props.icon, 'feather');
assert.equal(
	find(tree, (n) => n.type === 'CourseIcon').props.color,
	'#123456',
	'Changing symbol preserves custom saved colors',
);
console.log('PASS: saved-course preview preserves existing styling while changing symbols.');
// Exercise the course header's actual tap, save, validation and cancel handlers.
let hookValues = [];
let hookIndex = 0;
const titleWrites = [];
let failTitleSave = false;
const headerModule = new Module(__filename, module);
headerModule.require = (specifier) => {
	if (specifier === 'react')
		return {
			useState(initial) {
				const index = hookIndex++;
				if (!(index in hookValues))
					hookValues[index] = typeof initial === 'function' ? initial() : initial;
				return [
					hookValues[index],
					(next) => {
						hookValues[index] = next;
					},
				];
			},
		};
	if (specifier === 'react-native') return { View: 'View', Pressable: 'Pressable' };
	if (specifier === '@/db/mutations')
		return {
			updateCourseTitle(id, title) {
				if (failTitleSave) throw new Error('Storage unavailable');
				titleWrites.push({ id, title: title.trim() });
			},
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
function renderHeader() {
	hookIndex = 0;
	return headerModule.exports.CourseHeader({ course });
}
function titleButton(tree, label) {
	return find(tree, (n) => n.type === 'AppButton' && n.props.label === label);
}
tree = renderHeader();
assert.equal(titleButton(tree, 'Edit symbol and color'), undefined);
const header = find(tree, (n) => n.type === 'PageHeader');
assert.equal(header.props.accessory.props.accessibilityLabel, 'Edit course symbol and color');
header.props.accessory.props.onPress();
tree = renderHeader();
assert.ok(find(tree, (n) => n.type === 'EditCourseAppearance'));
find(tree, (n) => n.type === 'PageHeader').props.accessory.props.onPress();
tree = renderHeader();
assert.equal(
	find(tree, (n) => n.type === 'EditCourseAppearance'),
	undefined,
	'Second symbol tap closes the editor',
);
find(tree, (n) => n.type === 'PageHeader').props.accessory.props.onPress();
tree = renderHeader();
assert.ok(
	find(tree, (n) => n.type === 'EditCourseAppearance'),
	'Symbol tap reopens the editor',
);
find(tree, (n) => n.type === 'EditCourseAppearance').props.onClose();
find(renderHeader(), (n) => n.type === 'PageHeader').props.onTitlePress();
tree = renderHeader();
assert.equal(find(tree, (n) => n.type === 'TextField').props.value, course.title);
find(tree, (n) => n.type === 'TextField').props.onChangeText('   ');
titleButton(renderHeader(), 'Save title').props.onPress();
assert.equal(titleWrites.length, 0, 'Blank titles are rejected');
find(renderHeader(), (n) => n.type === 'TextField').props.onChangeText('  New title  ');
failTitleSave = true;
titleButton(renderHeader(), 'Save title').props.onPress();
assert.ok(find(renderHeader(), (n) => n.props?.accessibilityRole === 'alert'));
failTitleSave = false;
titleButton(renderHeader(), 'Save title').props.onPress();
assert.deepEqual(titleWrites, [{ id: 77, title: 'New title' }]);
assert.equal(
	find(renderHeader(), (n) => n.type === 'TextField'),
	undefined,
);
find(renderHeader(), (n) => n.type === 'PageHeader').props.onTitlePress();
find(renderHeader(), (n) => n.type === 'TextField').props.onChangeText('Discard this');
titleButton(renderHeader(), 'Cancel').props.onPress();
assert.equal(titleWrites.length, 1, 'Cancel does not write');
console.log(
	'PASS: tapping course symbol/title opens editors; title validation, retry and cancel work.',
);
