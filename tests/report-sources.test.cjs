const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const zlib = require('node:zlib');
const ctx = {};
for (const name of ['Metrics','Code']) vm.runInNewContext(fs.readFileSync('apps-script/'+name+'.gs','utf8'),ctx);

test('the portable five-year demo is complete and uses separate example cycles', () => {
  const script=fs.readFileSync('apps-script/Code.gs','utf8');
  const chunks=script.match(/const compressed = \[([\s\S]*?)\]\.join\(''\)/)[1].match(/'[^']+'/g);
  const [rows,starts]=JSON.parse(zlib.gunzipSync(Buffer.from(chunks.map(x=>x.slice(1,-1)).join(''),'base64')));
  assert.equal(rows.length,1826);
  assert.equal(new Set(rows.map(r=>r[0])).size,1826);
  assert.equal(rows[0][0],'2022-01-01');
  assert.equal(rows.at(-1)[0],'2026-12-31');
  assert.ok(rows.every(r=>r.length===18));
  assert.ok(starts.length>50);
  const daily=ctx.scoreSeries_(rows,[]);
  assert.equal(daily.length,1826);
  assert.ok(daily.slice(0,14).every(row=>row.slice(5).every(v=>v==='')));
  assert.ok(daily.slice(-31).some(row=>row.slice(5).every(Number.isFinite)));
  assert.ok(daily.every(row=>row.slice(1,5).every(v=>v==='')));
  const weeks=ctx.weeklyScores_(daily);
  assert.ok(weeks.length>250);
});
