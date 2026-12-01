const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../apps-script/Metrics.gs'), 'utf8');
const sandbox = vm.createContext({});
vm.runInContext(source, sandbox);
const plain = value => JSON.parse(JSON.stringify(value));

test('normalizes sleep, preserves zero steps, and does not use naps as main sleep', () => {
  const sources = {
    sleep: [
      {day: '2024-01-01', type: 'long_sleep', total_sleep_duration: 25200},
      {day: '2024-01-01', type: 'late_nap', total_sleep_duration: 28800},
    ],
    daily_sleep: [{day: '2024-01-01', score: 80}],
    daily_activity: [{day: '2024-01-01', steps: 0, score: 60}],
    daily_readiness: [],
  };
  assert.deepEqual(plain(sandbox.normalizeOura_(sources)), [['2024-01-01', 7, 80, 0, 60, '']]);
});

test('reruns remain unique; late values update only the affected day', () => {
  const rows = [['2023-12-31', 7, 75], ['2024-01-01', 8, 80]];
  assert.deepEqual(plain(sandbox.mergeDaily_(rows, rows)), rows);
  assert.deepEqual(plain(sandbox.mergeDaily_(rows, [['2024-01-01', 9, '']])), [
    ['2023-12-31', 7, 75], ['2024-01-01', 9, 80],
  ]);
});

test('period boundaries and metric coverage are calculated independently', () => {
  const rows = [
    ['2023-12-30', 5, '', 0, '', ''],
    ['2023-12-31', 7, 80, '', '', ''],
    ['2024-01-01', 8, '', 100, '', 90],
    ['2024-04-01', 9, '', 200, '', 80],
  ];
  const [weekly, monthly, quarterly, yearly] = plain(sandbox.summarize_(rows));
  assert.deepEqual(weekly.map(row => row[0]), ['2024-04-01', '2024-01-01', '2023-12-25']);
  assert.deepEqual(monthly.map(row => row[0]), ['2024-04', '2024-01', '2023-12']);
  assert.deepEqual(quarterly.map(row => row[0]), ['2024-Q2', '2024-Q1', '2023-Q4']);
  assert.deepEqual(yearly.map(row => row[0]), ['2024', '2023']);
  assert.deepEqual(yearly[1], ['2023', 6, 80, 0, '', '', 2, 2, 1, 1, 0, 0, '2023-12-30', '2023-12-31']);
});

test('date validation rejects calendar rollover and accepts leap days', () => {
  assert.equal(sandbox.validDay_('2024-02-29'), true);
  assert.equal(sandbox.validDay_('2023-02-29'), false);
  assert.equal(sandbox.shiftDay_('2023-12-31', 1), '2024-01-01');
});
