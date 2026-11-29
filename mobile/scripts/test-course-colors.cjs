const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const root = path.resolve(__dirname, '..');
const journal = JSON.parse(fs.readFileSync(path.join(root, 'drizzle/meta/_journal.json')));
const database = new DatabaseSync(':memory:');
database.exec('PRAGMA foreign_keys=ON');
const migrate = (e) =>
	database.exec(fs.readFileSync(path.join(root, `drizzle/${e.tag}.sql`), 'utf8'));
journal.entries.filter((e) => e.idx <= 8).forEach(migrate);
database.exec(`INSERT INTO semesters(id,name) VALUES(1,'Fall 2026'),(2,'Spring 2027');
INSERT INTO courses(id,semester_id,code,title,icon,icon_background,accent_color,is_sample) VALUES
(1,1,'SAMPLE','Sample','brain','#E9E6F1','#6F5A8F',1),
(2,1,'CSCE 101','Computing','courses','#dbe6f0','#315F85',0),
(3,1,'PLSC 101','Government','courses','#dbe6f0','#315F85',0),
(4,1,'CUSTOM','Custom','courses','#000000','#112233',0),
(5,2,'NEXT','Next semester','courses','#dbe6f0','#315F85',0);
INSERT INTO grading_schemes(course_id,notes) VALUES(2,'["Keep policy"]');
INSERT INTO grading_categories(course_id,position,name,weight,earned,possible) VALUES(2,0,'Homework',10000,14,20);`);
journal.entries.filter((e) => e.idx > 8).forEach(migrate);
const color = (id) =>
	database.prepare('SELECT accent_color,icon_background FROM courses WHERE id=?').get(id);
assert.equal(color(2).accent_color, '#315F85');
assert.equal(color(3).accent_color, '#406B4C');
assert.equal(color(3).icon_background, '#DCECCF');
assert.equal(color(1).accent_color, '#6F5A8F', 'Sample styling is preserved');
assert.equal(color(4).accent_color, '#112233', 'Custom styling is preserved');
assert.equal(color(5).accent_color, '#315F85', 'Each semester starts its own palette');
const scheme = database.prepare('SELECT * FROM grading_schemes WHERE course_id=2').get();
assert.equal(scheme.target, 9000);
assert.equal(scheme.notes, '["Keep policy"]');
const points = database
	.prepare('SELECT earned,possible FROM grading_categories WHERE course_id=2')
	.get();
assert.equal(points.earned, 14);
assert.equal(points.possible, 20);
assert.deepEqual(database.prepare('PRAGMA foreign_key_check').all(), []);
database.close();
console.log(
	'PASS: existing imports receive stable colors; sample/custom styling, saved points and policy notes survive migrations.',
);
