const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const babel = require('@babel/core');
const { load } = require('./test-course-extraction.cjs');
const { validateMigrationBundle } = load('src/db/migration-bundle');
const root = path.resolve(__dirname, '..');
const filename = path.join(root, 'drizzle/migrations.js');
const output = babel.transformFileSync(filename, {
	configFile: false,
	babelrc: false,
	plugins: [
		['babel-plugin-inline-import', { extensions: ['.sql'] }],
		'@babel/plugin-transform-modules-commonjs',
	],
}).code;
const moduleObject = { exports: {} };
new Function('module', 'exports', 'require', output)(
	moduleObject,
	moduleObject.exports,
	(specifier) => {
		assert.equal(specifier, './meta/_journal.json');
		return JSON.parse(fs.readFileSync(path.join(root, 'drizzle/meta/_journal.json'), 'utf8'));
	},
);
const bundle = moduleObject.exports.default;
assert.equal(validateMigrationBundle(bundle), bundle);
assert.match(bundle.migrations.m0009, /ADD `target`/);
assert.match(bundle.migrations.m0010, /UPDATE courses SET/);
assert.match(bundle.migrations.m0011, /json_array\(json_object/);
assert.ok(!output.includes('-- Custom SQL migration file, put your code below! --'));
for (const stale of [
	'-- Custom SQL migration file, put your code below! --',
	'/* pending */',
	';\n',
	undefined,
]) {
	const broken = { ...bundle, migrations: { ...bundle.migrations, m0010: stale } };
	assert.throws(() => validateMigrationBundle(broken), /0010_course_colors.*--clear/);
}
console.log(
	'PASS: actual Babel-inlined migration bundle contains completed SQL and rejects stale placeholder/comment-only migrations with recovery instructions.',
);
