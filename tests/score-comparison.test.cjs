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
