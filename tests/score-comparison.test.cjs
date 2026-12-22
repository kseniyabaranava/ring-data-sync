const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

test('optional score comparison follows report dates and leaves existing sheets alone', () => {
  const tabs = new Set();
  const ctx = {SpreadsheetApp: {getActiveSpreadsheet: () => ({getSheetByName: name => tabs.has(name)})}};
  vm.runInNewContext(fs.readFileSync('examples/ScoreComparison.gs', 'utf8'), ctx);
  assert.throws(() => ctx.addScoreComparison(), /Refresh reports/);
  for (const name of ['Daily', 'Day view', 'Score comparison']) tabs.add(name);
  ctx.addScoreComparison();
  const rows = ctx.balanceChartRows_();
  assert.equal(rows.length, 14);
  assert.match(rows[0][0], /MAX.*Daily!A2:A.*-13/);
  rows.forEach(([date, label, cycle, ...scores], i) => {
    if (i) assert.ok(date.includes('A' + (18 + i) + '+1'));
    assert.ok(label.includes('C' + (19 + i)));
    assert.match(cycle, /'Day view'!S/);
    assert.equal(scores.length, 3);
    scores.forEach((formula, index) => {
      assert.ok(formula.includes('Daily!' + 'CEF'[index] + '$2:'));
      assert.match(formula, />=d-28.*<d,.*MEDIAN.*COUNT\(history\)<14,"".*>=10,2.*>=5,1/);
    });
  });
});

test('extreme score markers have room above and below the outer ticks', () => {
  const options = {};
  const chart = {
    asLineChart() { return this; }, addRange() { return this; },
    setNumHeaders() { return this; }, setPosition() { return this; },
    setOption(k, v) { options[k] = v; return this; }, build() { return this; },
  };
  const tab = {
    getRange: () => ({setValue() {}, setValues() {}, setNumberFormat() {}, setFormulas() {}}),
    setColumnWidths() {}, newChart: () => chart, insertChart() {},
  };
  const book = {getSheetByName: name => name !== 'Score comparison', insertSheet: () => tab};
  const ctx = {SpreadsheetApp: {getActiveSpreadsheet: () => book}, styleHeading_() {}};
  vm.runInNewContext(fs.readFileSync('examples/ScoreComparison.gs', 'utf8'), ctx);
  ctx.addScoreComparison();
  assert.deepEqual(Array.from(options.vAxis.ticks), [-2, -1, 0, 1, 2]);
  assert.ok(options.vAxis.viewWindow.min < -2 && options.vAxis.viewWindow.max > 2);
  assert.equal(options.interpolateNulls, false);
});

test('only the installed comparison can hold up a report revision', () => {
  const ctx = {};
  for (const file of ['Metrics','Code']) vm.runInNewContext(fs.readFileSync('apps-script/' + file + '.gs', 'utf8'), ctx);
  const rows = Array.from({length:42}, (_, i) =>
    [ctx.shiftDay_('2025-12-01', i), 7, 70, 0, 80, 90]);
  rows[41][2] = 80;
  rows[41][4] = 75;
  rows[41][5] = '';
  const dates = rows.slice(-14).map(r => [r[0]]);
  const scores = dates.map(() => [0,0,0]);
  scores[13] = [2,-1,''];
  let installed = false;
  let charts = [];
  const sheet = {
    getRange: range => ({
      getDisplayValue: () => installed ? '0 = usual · ±1 = 5–9 points · ±2 = 10+ points from your previous 28-day median' : 'Other',
      getDisplayValues: () => { assert.equal(range,'A19:A32'); return dates; },
      getValues: () => { assert.equal(range,'D19:F32'); return scores; }
    }),
    getCharts: () => charts
  };
  ctx.verifyScoreComparison_(null, rows);
  ctx.verifyScoreComparison_(sheet, rows);
  installed = true;
  assert.throws(() => ctx.verifyScoreComparison_(sheet, rows), /chart/);
  charts = [{getRanges: () => ['B18:B32','D18:F32'].map(a => ({getA1Notation: () => a, getSheet: () => sheet}))}];
  sheet.getSheetId = () => 1;
  ctx.verifyScoreComparison_(sheet, rows);
  scores[13][0] = 0;
  assert.throws(() => ctx.verifyScoreComparison_(sheet, rows), /score/i);
  scores[13][0] = 2;
  dates[0] = ['2025-01-01'];
  assert.throws(() => ctx.verifyScoreComparison_(sheet, rows), /date/i);
  dates[0] = [rows[28][0]];
  assert.throws(() => ctx.verifyScoreComparison_(sheet, rows.slice(-14)), /score/i);
  scores.forEach(row => row.fill(''));
  ctx.verifyScoreComparison_(sheet, rows.slice(-14));
});
