const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const ts = require('typescript');
const { load } = require('./test-course-extraction.cjs');
const { materialKind, materialUrl } = load('src/features/materials/material-kind');
const item = (title, details = null) => ({ title, details });
assert.equal(
	materialKind(item('Introduction to Computation', '3rd edition · ISBN 9781234567890')),
	'book',
);
assert.equal(
	materialKind(item('Course textbook', 'ISBN 9781234567890 · https://publisher.example/book')),
	'book',
);
assert.equal(materialKind(item('Automata simulator', 'https://www.jflap.org/')), 'online');
assert.equal(materialKind(item('LaTeX editor', 'https://www.overleaf.com/')), 'online');
assert.equal(materialKind(item('ZyBooks')), 'online');
assert.equal(materialKind(item('Online textbook', 'ISBN 9781234567890')), 'online');
assert.equal(materialKind(item('Painting on canvas')), 'book');
assert.equal(materialKind(item('Required readings')), 'book');
assert.equal(
	materialUrl(item('Resource', 'Use https://example.edu/course.')),
	'https://example.edu/course',
);
assert.equal(
	materialUrl(item('Resource', 'See (https://example.edu/course).')),
	'https://example.edu/course',
);
assert.equal(
	materialUrl(item('Resource', 'https://example.edu/(course)')),
	'https://example.edu/(course)',
);
assert.equal(materialUrl(item('Resource', 'WWW.example.edu')), 'https://www.example.edu/');
for (const details of [
	'javascript:alert(1)',
	'file:///etc/passwd',
	'https://user:pass@example.edu',
	'https://',
])
	assert.equal(materialUrl(item('Resource', details)), null);
const opens = [];
let courseOpens = 0;
const mod = new Module(__filename, module);
mod.require = (specifier) => {
	if (specifier === 'react') return { useState: (initial) => [initial, () => {}] };
	if (specifier === 'react-native') return { View: 'View', Pressable: 'Pressable' };
	if (specifier === 'expo-web-browser')
		return { openBrowserAsync: async (url) => opens.push(url) };
	if (specifier === '@/components/ui/app-card') return { cardClassName: 'card' };
	if (specifier === '@/components/ui/app-icon') return { AppIcon: 'AppIcon' };
	if (specifier === '@/components/ui/app-text') return { AppText: 'AppText' };
	if (specifier === '@/lib/colors')
		return { courseColor: (course) => course.accentColor, lighten: (color) => color };
	if (specifier === './book-cover') return { BookCover: 'BookCover' };
	if (specifier === './material-kind') return { materialKind, materialUrl };
	return require(specifier);
};
const filename = path.resolve(__dirname, '../src/features/materials/material-card.tsx');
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
const course = {
	code: 'CSCE 43203',
	title: 'Formal Languages',
	accentColor: '#406B4C',
	isSample: false,
};
async function main() {
	const online = mod.exports.MaterialCard({
		...item('Automata simulator', 'https://www.jflap.org/'),
		course,
		onPress: () => courseOpens++,
	});
	assert.equal(
		find(online, (n) => n.type === 'AppIcon' && n.props.name === 'globe').props.size,
		21,
	);
	assert.equal(
		find(online, (n) => n.type === 'BookCover'),
		undefined,
	);
	await find(online, (n) => n.props?.accessibilityRole === 'link').props.onPress();
	assert.deepEqual(opens, ['https://www.jflap.org/']);
	assert.equal(courseOpens, 0);
	find(online, (n) => n.props?.accessibilityLabel === 'View course CSCE 43203').props.onPress();
	assert.equal(courseOpens, 1);
	const noLink = mod.exports.MaterialCard({ ...item('ZyBooks'), course });
	assert.equal(
		find(noLink, (n) => n.props?.accessibilityRole === 'link'),
		undefined,
		'Never invent a website URL',
	);
	const book = mod.exports.MaterialCard({ ...item('Textbook', 'Third edition'), course });
	assert.ok(find(book, (n) => n.type === 'BookCover'));
	console.log(
		'PASS: material kinds, textbook purchase links, safe URLs, globe/book cards, direct online links and course navigation.',
	);
}
main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
