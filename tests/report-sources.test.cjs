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

test('report headers contain exactly the approved columns in order', () => {
  const daily = [
    'Date', 'Steps', 'Total burn (kcal)', 'Activity score', 'Sleep score', 'Sleep (h)',
    'Deep sleep (h)', 'Sleep HRV (ms)', 'Lowest sleep HR (bpm)', 'Avg sleep HR (bpm)',
    'Bedtime (local)', 'Wake time (local)', 'Readiness score', 'Stress (h)', 'Recovery (h)',
    'Daytime min HR (bpm)', 'Daytime avg HR (bpm)', 'Daytime max HR (bpm)', 'Cycle day',
  ];
  const averages = daily.slice(1, -1).filter(header => !header.endsWith('(local)'))
    .map(header => header + ' avg');
  const expected = [
    ['Day view', 4, daily],
    ['Week view', 2, ['Week', ...averages]],
    ['Month view', 2, ['Month', ...averages]],
    ['Quarter view', 2, ['Quarter', ...averages, 'Avg cycle length (days)']],
    ['Year view', 2, ['Year', ...averages, 'Avg cycle length (days)']],
  ];
  const views = ctx.periodViews_('TODAY()');
  assert.equal(views.length, expected.length);
  for (const [index, [name, headerRow, headers]] of expected.entries()) {
    const view = views[index];
    assert.equal(view.name, name);
    assert.equal(view.headerRow, headerRow);
    assert.equal(view.width, headers.length);
    assert.deepEqual(Array.from(view.rows[headerRow - 1]), headers);
  }
  assert.ok(views[0].rows.flat().some(cell => String(cell).includes("'Cycle inputs'!A2:A")));
  assert.ok(views.slice(-2).every(view => view.cycleAverage.includes("'Cycle inputs'!A2:A")));
});

test('chart data preserves missing days, score limits and adjoining cycle bands', () => {
  const rows = Array.from({length: 31}, (_, index) => {
    const day = index + 1;
    return ['2026-01-' + String(day).padStart(2, '0'), '', day === 19 ? 100 : 80,
      '', 80, day === 21 ? 60 : 80];
  }).filter(row => row[0] !== '2026-01-20');
  const data = ctx.scoreSeries_(rows, ['2026-01-01', '2026-01-22']);
  const chartDay = day => Array.from(data[day - 1]);
  assert.equal(data.length, 31);
  assert.deepEqual(chartDay(19).slice(5), [2, 0, 0]);
  assert.deepEqual(chartDay(20).slice(5), ['', '', '']);
  assert.deepEqual(chartDay(21).slice(1), ['', '', 2, -2, 0, 0, -2]);
  assert.deepEqual(chartDay(22).slice(1, 5), [2, -2, '', '']);
  assert.deepEqual(chartDay(26).slice(1, 5), [2, -2, '', '']);
  assert.deepEqual(chartDay(27).slice(1, 5), ['', '', '', '']);
  assert.ok(data.every(row => row.slice(5).every(value => value === '' ||
    (Number.isFinite(value) && value >= -2 && value <= 2))));
});
