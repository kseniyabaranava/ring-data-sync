const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('release checklist covers each requirement and the evidence links resolve locally', () => {
  const matrix = fs.readFileSync('docs/requirements-and-verification.md', 'utf8');
  const checklist = fs.readFileSync('docs/release-checklist.md', 'utf8');
  const ids = new Set(matrix.match(/RDS-\d+/g));
  for (let i = 1; i <= 10; i++) assert.ok(ids.has('RDS-' + String(i).padStart(2, '0')));
  for (const id of ids) assert.ok(checklist.includes(id), 'Missing checklist entry for ' + id);
  for (const match of matrix.matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g)) {
    if (!match[1].startsWith('https://')) assert.ok(fs.existsSync(path.join('docs', match[1])), match[1]);
  }
});
