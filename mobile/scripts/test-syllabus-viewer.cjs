// Run with Node 22.13+: node scripts/test-syllabus-viewer.cjs
// Exercise the real storage/save modules against an isolated filesystem and SQLite database.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const ts = require('typescript');
const { createTableRelationsHelpers, extractTablesRelationalConfig } = require('drizzle-orm');
const { BaseSQLiteDatabase, SQLiteSyncDialect } = require('drizzle-orm/sqlite-core');
const { BetterSQLiteSession } = require('drizzle-orm/better-sqlite3/session');

const { compressedPdf } = require('./fixtures/compressed-pdf.cjs');

const root = path.resolve(__dirname, '..');
const sqlite = new DatabaseSync(':memory:');
sqlite.exec('PRAGMA foreign_keys = ON');
const journal = JSON.parse(fs.readFileSync(path.join(root, 'drizzle/meta/_journal.json')));
for (const entry of journal.entries) {
	if (entry.idx === 11)
		sqlite.exec(
			"INSERT INTO grading_categories(course_id,position,name,weight,earned,possible) VALUES (1,0,'Legacy quizzes',10000,14,20), (1,1,'Partial',NULL,0,NULL)",
		);
	sqlite.exec(fs.readFileSync(path.join(root, `drizzle/${entry.tag}.sql`), 'utf8'));
	if (entry.idx === 5)
		sqlite.exec(
			"INSERT INTO semesters(name) VALUES ('Fall 2026'); INSERT INTO courses(id, semester_id, code, title, icon, icon_background) VALUES (1,1,'OLD','Older course','courses','#fff')",
		);
}
const migratedEntries = sqlite
	.prepare('SELECT entries FROM grading_categories WHERE course_id=1 ORDER BY position')
	.all()
	.map((row) => JSON.parse(row.entries));
assert.deepEqual(migratedEntries[0], [
	{ id: 'previous', name: 'Previous total', earned: 14, possible: 20 },
]);
assert.deepEqual(migratedEntries[1], [
	{ id: 'previous', name: 'Previous total', earned: 0, possible: null },
]);
sqlite.exec('DELETE FROM grading_categories WHERE course_id=1');
assert.deepEqual(
	sqlite
		.prepare("SELECT name FROM pragma_table_info('courses') WHERE name LIKE 'syllabus%'")
		.all(),
	[],
	'Syllabus details live in the files table, not on courses',
);

const client = {
	prepare(sql) {
		const statement = sqlite.prepare(sql);
		return {
			run: (...args) => statement.run(...args),
			get: (...args) => statement.get(...args),
			all: (...args) => statement.all(...args),
			raw: () => ({
				get: (...args) => {
					const row = statement.get(...args);
					return row && Object.values(row);
				},
				all: (...args) => statement.all(...args).map(Object.values),
			}),
		};
	},
	transaction(callback) {
		return {
			deferred: (...args) => {
				sqlite.exec('BEGIN');
				try {
					const result = callback(...args);
					sqlite.exec('COMMIT');
					return result;
				} catch (error) {
					sqlite.exec('ROLLBACK');
					throw error;
				}
			},
		};
	},
};
const dialect = new SQLiteSyncDialect();
let db = new BaseSQLiteDatabase('sync', dialect, new BetterSQLiteSession(client, dialect));
const files = new Map([['source.pdf', Buffer.from('%PDF-1.4\nOriginal syllabus bytes')]]);
const shares = [];
let nativeReady = false;
let pdfImports = 0;
class Directory {
	constructor(...parts) {
		this.uri = parts.map((value) => value.uri ?? value).join('/');
	}
	create() {}
}
class File extends Directory {
	get exists() {
		return files.has(this.uri);
	}
	get size() {
		return files.get(this.uri)?.length ?? 0;
	}
	async digest(algorithm) {
		assert.equal(algorithm, 'MD5');
		return require('node:crypto').createHash('md5').update(files.get(this.uri)).digest('hex');
	}
	async arrayBuffer() {
		const bytes = files.get(this.uri);
		return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
	}
	async copy(destination) {
		await Promise.resolve();
		files.set(destination.uri, Buffer.from(files.get(this.uri)));
	}
	delete() {
		files.delete(this.uri);
	}
}
// Saving a course copies the picked PDF into the app first; these tests give it the copy they want recorded.
const retainStub = { retainSyllabus: async () => retainStub.next, removeSyllabus() {} };
const cache = new Map();
function load(relative) {
	const filename = path.resolve(root, relative);
	if (cache.has(filename)) return cache.get(filename).exports;
	const mod = new Module(filename, module);
	cache.set(filename, mod);
	mod.filename = filename;
	mod.paths = module.paths;
	mod.require = (specifier) => {
		if (specifier === 'react')
			return {
				useState: (initializer) => [initializer()],
				useRef: (value) => ({ current: value }),
				useEffect: () => {},
			};
		if (specifier === 'react-native')
			return {
				View: 'View',
				ActivityIndicator: 'ActivityIndicator',
				TurboModuleRegistry: { get: () => (nativeReady ? {} : null) },
			};
		if (specifier === 'react-native-pdf') {
			pdfImports++;
			return { default: 'Pdf' };
		}
		if (specifier === '@/components/ui/app-text') return { AppText: 'Text' };
		if (specifier === './client' || specifier === '@/db/client') return { db };
		if (specifier === 'expo-sqlite')
			return { addDatabaseChangeListener: () => ({ remove() {} }) };
		if (specifier === '@/lib/syllabus-storage' && filename.includes('/src/domain/'))
			return retainStub;
		if (specifier === 'expo-file-system')
			return { File, Directory, Paths: { document: 'documents', cache: 'cache' } };
		if (specifier === 'expo-sharing')
			return {
				isAvailableAsync: async () => true,
				shareAsync: async (uri) => shares.push(uri),
			};
		if (specifier === '@/constants/theme') return { SyllaColors: { paleBlue: '#eaf4ff' } };
		if (specifier === '../constants/palette') return require('../src/constants/palette.js');
		if (specifier.startsWith('@/')) return load(`src/${specifier.slice(2)}.ts`);
		if (specifier.startsWith('.'))
			return load(`${path.resolve(path.dirname(filename), specifier)}.ts`);
		return require(specifier);
	};
	mod._compile(
		ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
			compilerOptions: {
				module: ts.ModuleKind.CommonJS,
				target: ts.ScriptTarget.ES2020,
				jsx: ts.JsxEmit.ReactJSX,
			},
		}).outputText,
		filename,
	);
	return mod.exports;
}

async function main() {
	// Commands read with relational queries, so the database needs the schema's relations, as the app's does.
	const fullSchema = load('src/db/schema.ts');
	const tablesConfig = extractTablesRelationalConfig(fullSchema, createTableRelationsHelpers);
	const relational = {
		fullSchema,
		schema: tablesConfig.tables,
		tableNamesMap: tablesConfig.tableNamesMap,
	};
	db = new BaseSQLiteDatabase(
		'sync',
		dialect,
		new BetterSQLiteSession(client, dialect, relational),
		relational,
	);
	// A PDF that keeps its pages in a compressed object stream, which scanning the bytes can't count.
	files.set('source.pdf', compressedPdf(3));
	files.set('damaged.pdf', Buffer.from('%PDF-1.4\nOriginal syllabus bytes'));
	const { PdfDocument } = load('src/features/syllabus-viewer/pdf-document.native.tsx');
	assert.equal(pdfImports, 0, 'Route imports must not load native PDF dependencies');
	assert.equal(
		PdfDocument({ page: 1 }).type,
		'View',
		'Older builds must show an unavailable state instead of crashing',
	);
	assert.equal(pdfImports, 0, 'Missing native modules must not trigger a PDF import');
	nativeReady = true;
	assert.equal(PdfDocument({ page: 1 }).type, 'Pdf');
	assert.equal(pdfImports, 1, 'Load the renderer only inside a supported native build');
	const storage = load('src/lib/syllabus-storage.native.ts');
	const retained = await storage.retainSyllabus('source.pdf', 'course');
	const name = retained.path;
	assert.equal(name, 'course.pdf');
	assert.equal(retained.bytes, files.get('source.pdf').length);
	assert.equal(retained.pages, 3, 'The page count comes from the retained PDF');
	const damaged = await storage.retainSyllabus('damaged.pdf', 'damaged');
	assert.equal(damaged.pages, null, 'A PDF that cannot be read is kept without a page count');
	assert.equal(damaged.path, 'damaged.pdf');
	storage.removeSyllabus(damaged.path);
	assert.match(retained.checksum, /^[0-9a-f]{32}$/);
	const { uri } = await storage.resolveSyllabus(name);
	assert.deepEqual(files.get(uri), files.get('source.pdf'), 'Viewer must use original PDF bytes');
	await storage.shareSyllabus(name);
	assert.deepEqual(shares, [uri], 'Sharing must use the same retained original');
	await assert.rejects(storage.resolveSyllabus('../source.pdf'), /invalid/);
	await assert.rejects(storage.resolveSyllabus('missing.pdf'), /could not be found/);
	files.set('documents/syllabi/empty.pdf', Buffer.alloc(0));
	await assert.rejects(storage.resolveSyllabus('empty.pdf'), /empty/);

	const { validateDraft } = load('src/domain/course-draft.ts');
	const { createCourseDraft } = require('./fixtures/course-draft.cjs');
	const draft = createCourseDraft();
	assert.equal(validateDraft(draft), null, 'items no longer require review confirmation');
	const requiredOnly = {
		...draft,
		credits: '',
		days: '',
		startTime: null,
		endTime: null,
		location: '',
		professorName: '',
		professorEmail: '',
		officeDays: '',
		officeStart: null,
		officeEnd: null,
		officeLocation: '',
		dates: draft.dates.map((item) => ({ ...item, include: false, date: '' })),
		materials: draft.materials.map((item) => ({ ...item, include: false, title: '' })),
	};
	assert.equal(validateDraft(requiredOnly), null, 'excluded optional items do not block saving');
	assert.ok(validateDraft({ ...requiredOnly, code: '' }), 'course code is required');
	draft.dates.forEach((item) => {
		item.confirmed = true;
	});
	draft.materials.forEach((item) => {
		item.confirmed = true;
	});
	const { saveSyllabusCourse } = load('src/domain/commands/syllabus.ts');
	async function saveReviewedCourse(reviewed, syllabus) {
		retainStub.next = {
			path: syllabus.storagePath,
			bytes: syllabus.bytes,
			pages: syllabus.pageCount,
			checksum: syllabus.checksum,
		};
		return saveSyllabusCourse(reviewed, {
			uri: 'picked.pdf',
			name: syllabus.filename,
			size: syllabus.bytes,
			uploadedAt: syllabus.uploadedAt,
		});
	}
	const { nextCourseColor, coursePalette } = load('src/domain/course-appearance.ts');
	assert.equal(nextCourseColor([]), coursePalette[0]);
	assert.equal(
		nextCourseColor([{ accentColor: coursePalette[0].accentColor }]),
		coursePalette[1],
	);
	assert.equal(nextCourseColor(coursePalette.slice(0, 3)), coursePalette[3]);
	const selectedAt = 1793142000000;
	const savedId = await saveReviewedCourse(draft, {
		filename: 'My original syllabus.pdf',
		storagePath: name,
		bytes: retained.bytes,
		pageCount: retained.pages,
		checksum: retained.checksum,
		uploadedAt: selectedAt,
	});
	// User-selected symbols/colors must survive saving and flow through to materials.
	const styledDraft = {
		...requiredOnly,
		code: 'STYLE 101',
		title: 'Custom appearance',
		appearance: { icon: 'feather', color: 'purple' },
		materials: [{ ...draft.materials[0], include: true }],
	};
	const styledId = await saveReviewedCourse(styledDraft, {
		filename: 'Style.pdf',
		storagePath: null,
		bytes: 10,
		pageCount: 1,
		checksum: null,
		uploadedAt: selectedAt,
	});
	const styled = sqlite
		.prepare('SELECT icon,accent_color,icon_background FROM courses WHERE id=?')
		.get(styledId);
	assert.equal(styled.icon, 'feather');
	assert.equal(styled.accent_color, coursePalette[2].accentColor);
	assert.equal(styled.icon_background, coursePalette[2].iconBackground);
	const materialCourse = sqlite
		.prepare(
			'SELECT c.accent_color AS accentColor, c.icon FROM course_materials m JOIN courses c ON m.course_id=c.id WHERE c.id=?',
		)
		.get(styledId);
	assert.equal(
		materialCourse.accentColor,
		styled.accent_color,
		'Materials inherit the selected course color',
	);
	assert.equal(materialCourse.icon, 'feather');
	const otherIcon = sqlite.prepare('SELECT icon FROM courses WHERE id=?').get(savedId).icon;
	const { updateCourseAppearance, updateCourseCode, updateCourseTitle } = load(
		'src/domain/commands/courses.ts',
	);
	updateCourseTitle(styledId, '  Renamed course  ');
	assert.equal(
		sqlite.prepare('SELECT title FROM courses WHERE id=?').get(styledId).title,
		'Renamed course',
	);
	assert.throws(() => updateCourseTitle(styledId, '   '));
	assert.throws(() => updateCourseTitle(styledId, 'x'.repeat(201)));
	assert.throws(() => updateCourseTitle(-999, 'Missing course'));

	// Course codes: trimmed, never blank or over 40 characters, and unique within a semester ignoring capitals.
	const codeOf = (id) => sqlite.prepare('SELECT code FROM courses WHERE id=?').get(id).code;
	updateCourseCode(styledId, '  style 102 ');
	assert.equal(codeOf(styledId), 'style 102');
	assert.throws(() => updateCourseCode(styledId, 'cs 240'), /already uses that code/);
	assert.equal(codeOf(styledId), 'style 102', 'A refused code leaves the old one');
	updateCourseCode(styledId, 'STYLE 102');
	assert.equal(codeOf(styledId), 'STYLE 102', 'A course can change the capitals of its own code');
	assert.throws(() => updateCourseCode(styledId, '   '));
	assert.throws(() => updateCourseCode(styledId, 'x'.repeat(41)));
	assert.throws(() => updateCourseCode(-999, 'MISSING 1'), /no longer available/);
	const otherSemester = sqlite
		.prepare("INSERT INTO semesters(name) VALUES ('Spring 2027') RETURNING id")
		.get().id;
	const otherCourse = sqlite
		.prepare(
			"INSERT INTO courses(semester_id,code,title,icon,icon_background) VALUES (?,'OTHER 1','Other term','courses','#fff') RETURNING id",
		)
		.get(otherSemester).id;
	updateCourseCode(styledId, 'other 1');
	assert.equal(codeOf(styledId), 'other 1', 'Another semester may reuse a code');
	assert.equal(codeOf(otherCourse), 'OTHER 1', 'The other course is untouched');
	sqlite.prepare('DELETE FROM courses WHERE id=?').run(otherCourse);
	sqlite.prepare('DELETE FROM semesters WHERE id=?').run(otherSemester);
	updateCourseCode(styledId, 'STYLE 101');

	updateCourseAppearance(styledId, { icon: 'brain', color: null });
	let changedStyle = sqlite
		.prepare('SELECT icon,accent_color FROM courses WHERE id=?')
		.get(styledId);
	assert.equal(changedStyle.icon, 'brain');
	assert.equal(
		changedStyle.accent_color,
		styled.accent_color,
		'Symbol edits preserve the current color',
	);
	updateCourseAppearance(styledId, { icon: null, color: 'green' });
	changedStyle = sqlite.prepare('SELECT icon,accent_color FROM courses WHERE id=?').get(styledId);
	assert.equal(changedStyle.icon, 'brain', 'Color edits preserve the current symbol');
	assert.equal(changedStyle.accent_color, coursePalette[1].accentColor);
	assert.equal(
		sqlite.prepare('SELECT icon FROM courses WHERE id=?').get(savedId).icon,
		otherIcon,
		'Another course is unchanged',
	);
	assert.throws(() => updateCourseAppearance(styledId, { icon: 'bell', color: null }));
	assert.throws(() => updateCourseAppearance(-999, { icon: 'brain', color: null }));

	assert.ok(
		validateDraft({ ...styledDraft, appearance: { icon: 'bell', color: 'purple' } }),
		'Non-course symbols cannot be saved',
	);
	sqlite.prepare('DELETE FROM courses WHERE id=?').run(styledId);
	// Grading data is saved with new courses and can be edited without losing entered points.
	const { parseGrading } = load('src/domain/extraction/grading.ts');
	const grading = {
		...load('src/db/queries.ts'),
		...load('src/domain/commands/grades.ts'),
		...load('src/domain/grades/grading-draft.ts'),
	};
	const gradeDraft = {
		...draft,
		code: 'GRADE 101',
		grading: parseGrading({
			pages: [
				{
					page: 1,
					text: 'Grading\nHomework 20%\nQuizzes 10%\nMidterm 30%\nFinal 40%',
					spans: [],
					status: 'readable',
				},
			],
		}),
	};
	const gradeId = await saveReviewedCourse(gradeDraft, {
		filename: 'Grades.pdf',
		storagePath: null,
		bytes: 10,
		pageCount: 1,
		checksum: null,
		uploadedAt: selectedAt,
	});
	assert.equal(grading.gradingSchemeQuery(gradeId).all()[0].target, 9000);
	grading.saveGradeTarget(gradeId, 8750);
	assert.equal(grading.gradingSchemeQuery(gradeId).all()[0].target, 8750);
	assert.throws(() => grading.saveGradeTarget(gradeId, 10001));
	assert.throws(() => grading.saveGradeTarget(gradeId, 12.5));
	let gradeRows = grading.gradingCategoriesQuery(gradeId).all();
	assert.equal(gradeRows.length, 4, 'Upload must create calculator categories');
	assert.notEqual(
		sqlite.prepare('SELECT accent_color FROM courses WHERE id=?').get(gradeId).accent_color,
		sqlite.prepare('SELECT accent_color FROM courses WHERE id=?').get(savedId).accent_color,
		'New courses should use distinct palette colors while colors remain available',
	);
	assert.equal(gradeRows[0].sourcePage, 1);
	assert.equal(gradeRows[0].earned, null);
	assert.deepEqual(gradeRows[0].entries, []);
	const scoreEntries = [
		{ id: 'quiz1', name: 'Quiz 1', earned: 14, possible: 20 },
		{ id: 'quiz2', name: 'Quiz 2', earned: 0, possible: 10 },
		{ id: 'pending', name: 'Pending quiz', earned: 10, possible: null },
	];
	grading.saveScoreEntries(gradeId, gradeRows[0].id, scoreEntries);
	let scored = grading.gradingCategoriesQuery(gradeId).all()[0];
	assert.deepEqual(scored.entries, scoreEntries);
	assert.deepEqual([scored.earned, scored.possible], [14, 30]);
	assert.throws(() => grading.saveScoreEntries(savedId, scored.id, scoreEntries));
	assert.throws(() =>
		grading.saveScoreEntries(gradeId, scored.id, [...scoreEntries, scoreEntries[0]]),
	);
	assert.throws(() =>
		grading.saveScoreEntries(gradeId, scored.id, [{ ...scoreEntries[0], possible: 0 }]),
	);
	assert.deepEqual(
		grading.gradingCategoriesQuery(gradeId).all()[0].entries,
		scoreEntries,
		'Failed writes preserve entries',
	);
	grading.saveScoreEntries(gradeId, scored.id, []);
	assert.equal(grading.gradingCategoriesQuery(gradeId).all()[0].earned, null);

	grading.saveScorePoints(gradeId, gradeRows[0].id, 14, 20);
	assert.deepEqual(
		grading
			.gradingCategoriesQuery(gradeId)
			.all()
			.slice(0, 1)
			.map((c) => [c.earned, c.possible]),
		[[14, 20]],
		'A completed pair is persisted together',
	);
	assert.throws(() => grading.saveScorePoints(gradeId, gradeRows[0].id, 14, 0));
	assert.equal(
		grading.gradingCategoriesQuery(gradeId).all()[0].possible,
		20,
		'Invalid pair cannot replace the prior score',
	);

	grading.saveCategoryPoints(gradeId, gradeRows[0].id, 'earned', 180);
	grading.saveCategoryPoints(gradeId, gradeRows[0].id, 'possible', 200);
	grading.saveCategoryPoints(gradeId, gradeRows[1].id, 'earned', 0);
	grading.saveCategoryPoints(gradeId, gradeRows[1].id, 'possible', 100);
	assert.throws(() => grading.saveCategoryPoints(gradeId, gradeRows[1].id, 'possible', 0));
	assert.throws(() => grading.saveCategoryPoints(savedId, gradeRows[0].id, 'earned', 999));
	gradeRows = grading.gradingCategoriesQuery(gradeId).all();
	const edit = grading.gradingDraft(gradeRows);
	edit.categories[0].name = 'Homework total';
	edit.categories[0].weight = '25';
	edit.categories[0].edited = true;
	edit.categories[3].weight = '35';
	grading.saveGrading(gradeId, edit);
	assert.equal(
		grading.gradingSchemeQuery(gradeId).all()[0].target,
		8750,
		'Weight edits preserve the saved target',
	);
	let updated = grading.gradingCategoriesQuery(gradeId).all();
	assert.equal(updated[0].id, gradeRows[0].id);
	assert.equal(updated[0].earned, 180, 'Editing category weights must preserve earned points');
	assert.equal(updated[0].possible, 200);
	assert.deepEqual(
		updated[0].entries,
		gradeRows[0].entries,
		'Editing weights preserves individual entries',
	);
	assert.equal(updated[1].earned, 0, 'Zero is a real score');
	assert.equal(updated[0].weight, 2500);
	assert.equal(updated[0].edited, true);
	assert.throws(() =>
		grading.saveGrading(gradeId, {
			...edit,
			categories: [edit.categories[0], edit.categories[0]],
		}),
	);
	const trimmed = { ...edit, categories: edit.categories.slice(0, 3) };
	grading.saveGrading(gradeId, trimmed);
	assert.equal(grading.gradingCategoriesQuery(gradeId).all().length, 3);
	assert.equal(grading.gradingCategoriesQuery(gradeId).all()[0].earned, 180);
	grading.saveCategoryPoints(gradeId, updated[0].id, 'earned', null);
	assert.equal(
		grading.gradingCategoriesQuery(gradeId).all()[0].earned,
		null,
		'Clearing points persists as blank',
	);
	sqlite.prepare('DELETE FROM courses WHERE id=?').run(gradeId);
	assert.equal(grading.gradingCategoriesQuery(gradeId).all().length, 0);
	assert.equal(grading.gradingSchemeQuery(gradeId).all().length, 0);
	const saved = sqlite
		.prepare(
			'SELECT f.type, f.filename, f.storage_path, f.uploaded_at, f.bytes, f.page_count, f.checksum, f.semester_id, c.semester_id AS course_semester FROM files f JOIN courses c ON c.id = f.course_id WHERE f.course_id = ?',
		)
		.get(savedId);
	assert.deepEqual(
		{ ...saved },
		{
			type: 'syllabus',
			filename: 'My original syllabus.pdf',
			storage_path: name,
			uploaded_at: selectedAt,
			bytes: retained.bytes,
			page_count: 3,
			checksum: retained.checksum,
			semester_id: saved.course_semester,
			course_semester: saved.course_semester,
		},
	);
	assert.equal(
		sqlite.prepare('SELECT title FROM courses WHERE id=1').get().title,
		'Older course',
		'Migration must preserve existing attachment paths',
	);
	// Real extracted courses are ordinary courses, and only included, resolved events are saved.
	const { parseSyllabus } = load('src/domain/extraction/parse-syllabus.ts');
	const parsed = parseSyllabus({
		pages: [
			{
				page: 1,
				text: 'BIO 111: Cell Biology\nSpring 2027\nQuiz 1 March 18 at 1 PM\nLab report March 20\nProject due week 6',
				spans: [],
				width: 612,
				height: 792,
				status: 'readable',
				method: 'embedded',
				warnings: [],
				elapsedMs: 0,
			},
		],
		pageCount: 1,
		warnings: [],
		elapsedMs: 0,
	});
	assert.equal(validateDraft(parsed.draft), null);
	const parsedId = await saveReviewedCourse(parsed.draft, {
		filename: 'Cell Biology.pdf',
		storagePath: name,
		bytes: retained.bytes,
		pageCount: 1,
		checksum: retained.checksum,
		uploadedAt: selectedAt,
	});
	assert.deepEqual(
		{
			...sqlite.prepare('SELECT code, title FROM courses WHERE id=?').get(parsedId),
		},
		{ code: 'BIO 111', title: 'Cell Biology' },
	);
	assert.deepEqual(
		sqlite
			.prepare('SELECT type, date FROM events WHERE course_id=? ORDER BY date')
			.all(parsedId)
			.map((row) => ({ ...row })),
		[
			{ type: 'quiz', date: '2027-03-18' },
			{ type: 'lab_report', date: '2027-03-20' },
		],
	);

	storage.removeSyllabus(name);
	await assert.rejects(storage.resolveSyllabus(name), /could not be found/);
	sqlite.close();
	console.log(
		'PASS: original PDF retention, resolution, sharing, unavailable files, metadata persistence, and migration compatibility.',
	);
}
main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
