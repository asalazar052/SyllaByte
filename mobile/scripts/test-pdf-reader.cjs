// Run with Node 22+: node scripts/test-pdf-reader.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const Module = require('node:module');
const loaded = new Map();
function load(name) {
	const filename = path.resolve(__dirname, '../src/features/pdf-reader', `${name}.ts`);
	if (loaded.has(filename)) return loaded.get(filename).exports;
	const mod = new Module(filename, module);
	loaded.set(filename, mod);
	mod.require = (specifier) =>
		specifier.startsWith('./') ? load(specifier.slice(2)) : require(specifier);
	mod._compile(
		ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
			compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
		}).outputText,
		filename,
	);
	return mod.exports;
}
const { createPdfReader, needsOcr, readerError } = load('reader-core');
const { PdfReaderError } = load('types');
const words = 'CS 240 Data Structures Fall 2026';
function page(number, method, text = words) {
	return {
		page: number,
		width: 612,
		height: 792,
		text,
		spans: [],
		method,
		status: text ? 'readable' : 'empty',
		warnings: [],
		elapsedMs: 0,
	};
}
function setup(overrides = {}) {
	const calls = [];
	const files = {
		async prepare(uri, job) {
			calls.push(['prepare', job]);
			return uri;
		},
		async remove(job) {
			calls.push(['remove', job]);
		},
	};
	const native = {
		async open(job) {
			calls.push(['open', job]);
			return { pageCount: 3 };
		},
		async close(job) {
			calls.push(['close', job]);
		},
		async readPage(job, number, method) {
			calls.push(['page', job, number, method]);
			return page(number, method, number === 2 && method === 'embedded' ? '' : words);
		},
		...overrides,
	};
	return { read: createPdfReader(native, files), calls, files, native };
}
const code = (value) => (error) => error.code === value;
async function main() {
	assert.equal(needsOcr('abc'), true);
	assert.equal(needsOcr(words), false);
	assert.equal(needsOcr(words + '\n\t'.repeat(50)), false);
	assert.equal(needsOcr(words + '\ufffd'.repeat(10)), true);
	assert.equal(needsOcr('a'.repeat(95) + '\ufffd'.repeat(5)), false);
	assert.equal(needsOcr('a'.repeat(94) + '\ufffd'.repeat(6)), true);
	assert.equal(
		readerError({ message: 'Call failed: PASSWORD_REQUIRED: Cannot open PDF' }).code,
		'PASSWORD_REQUIRED',
	);

	const job = setup();
	const progress = [];
	const delivered = [];
	const result = await job.read('file:///syllabus.pdf', {
		onProgress: (p) => progress.push(p),
		onPage: (p) => delivered.push(p.page),
	});
	assert.deepEqual(
		result.pages.map((p) => [p.page, p.method]),
		[
			[1, 'embedded'],
			[2, 'ocr'],
			[3, 'embedded'],
		],
	);
	assert.deepEqual(delivered, [1, 2, 3]);
	assert.equal(progress.at(-1).stage, 'complete');
	assert.deepEqual(
		job.calls.slice(-2).map((c) => c[0]),
		['close', 'remove'],
	);
	const forced = await job.read('file:///syllabus.pdf', { forceOcrPage: 1 });
	assert.deepEqual(
		forced.pages.map((p) => [p.page, p.method]),
		[[1, 'ocr']],
	);
	await assert.rejects(job.read('file:///a.pdf', { forceOcrPage: 4 }), code('READ_FAILED'));

	const partial = setup({
		async readPage(_, number, method) {
			if (number === 2) throw new Error('page failure');
			return page(number, method);
		},
	});
	const partialResult = await partial.read('file:///a.pdf');
	assert.equal(partialResult.pages[1].status, 'failed');
	assert.equal(partialResult.pages[2].status, 'readable');
	assert.equal(partialResult.warnings.length, 1);

	const fallback = setup({
		async readPage(_, number, method) {
			if (method === 'ocr') throw new Error('OCR failure');
			return page(number, method, 'Short text');
		},
	});
	assert.match((await fallback.read('file:///a.pdf')).pages[0].warnings[0], /OCR failed/);

	const missing = setup();
	missing.files.prepare = async () => {
		throw new PdfReaderError('MISSING', 'missing');
	};
	await assert.rejects(missing.read('file:///a.pdf'), code('MISSING'));
	assert.equal(missing.calls.at(-1)[0], 'remove');
	const unavailable = createPdfReader(null, {
		async prepare() {
			assert.fail();
		},
		async remove() {},
	});
	await assert.rejects(unavailable('file:///a.pdf'), code('UNAVAILABLE'));
	for (const [count, error] of [
		[101, 'TOO_MANY_PAGES'],
		[0, 'MALFORMED'],
	]) {
		const limited = setup({
			async open() {
				return { pageCount: count };
			},
		});
		await assert.rejects(limited.read('file:///a.pdf'), code(error));
		assert.deepEqual(
			limited.calls.slice(-2).map((c) => c[0]),
			['close', 'remove'],
		);
	}
	const hundred = setup({
		async open() {
			return { pageCount: 100 };
		},
	});
	assert.equal((await hundred.read('file:///a.pdf')).pages.length, 100);

	// Hold a native call open, cancel it, queue a replacement, then release it.
	// No stale page may be emitted and cleanup must precede the replacement's open.
	let release;
	let entered;
	const waiting = new Promise((resolve) => {
		entered = resolve;
	});
	let first = true;
	const race = setup({
		async readPage(job, number, method) {
			if (first) {
				first = false;
				entered();
				await new Promise((resolve) => {
					release = resolve;
				});
			}
			race.calls.push(['page', job, number, method]);
			return page(number, method);
		},
	});
	const controller = new AbortController();
	let stale = 0;
	const old = race.read('file:///old.pdf', {
		signal: controller.signal,
		onPage() {
			stale++;
		},
	});
	const oldRejected = assert.rejects(old, code('CANCELLED'));
	await waiting;
	controller.abort();
	const replacement = race.read('file:///new.pdf');
	assert.equal(
		race.calls.filter((c) => c[0] === 'remove').length,
		0,
		'source stays alive during native work',
	);
	release();
	await oldRejected;
	await replacement;
	assert.equal(stale, 0);
	const firstRemove = race.calls.findIndex((c) => c[0] === 'remove');
	const secondOpen = race.calls.findLastIndex((c) => c[0] === 'open');
	assert.ok(firstRemove < secondOpen);
	const aborted = new AbortController();
	aborted.abort();
	await assert.rejects(race.read('file:///a.pdf', { signal: aborted.signal }), code('CANCELLED'));

	console.log(
		'PASS: PDF reader OCR selection, ordering, progress, forced pages, limits, partial failure, cancellation, stale callbacks and cleanup.',
	);
}
main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
