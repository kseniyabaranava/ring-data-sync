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
      {day: '2024-01-01', type: 'long_sleep', total_sleep_duration: 25200, average_heart_rate: 52, lowest_heart_rate: 45, average_hrv: 71, deep_sleep_duration: 4200, bedtime_start: '2023-12-31T23:15:00+02:00', bedtime_end: '2024-01-01T06:45:00+02:00'},
      {day: '2024-01-01', type: 'late_nap', total_sleep_duration: 28800},
    ],
    daily_sleep: [{day: '2024-01-01', score: 80}],
    daily_activity: [{day: '2024-01-01', steps: 0, score: 60, active_calories: 0, total_calories: 1800}],
    heartrate: [48, 69, 90].map(bpm => ({day:'2024-01-01', bpm, source:'awake'})).concat([{day:'2024-01-01', bpm:35, source:'sleep'}]), daily_readiness: [], daily_stress: [{day:'2024-01-01', stress_high:1800, recovery_high:0}],
  };
  assert.deepEqual(plain(sandbox.normalizeOura_(sources)), [['2024-01-01', 7, 80, 0, 60, '', 52, 45, 71, 70, '23:15', '06:45', 30, 0, 48, 69, 90, 1800]]);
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
  assert.deepEqual(yearly[1], ['2023', 6, 80, 0, '', '', 2, 2, 1, 1, 0, 0, '2023-12-30', '2023-12-31', ...Array(10).fill('')]);
});

test('date validation rejects calendar rollover and accepts leap days', () => {
  assert.equal(sandbox.validDay_('2024-02-29'), true);
  assert.equal(sandbox.validDay_('2023-02-29'), false);
  assert.equal(sandbox.shiftDay_('2023-12-31', 1), '2024-01-01');
});

test('period HR averages the daily minimum, mean and maximum independently', () => {
  const values = [[50, 70, 90], [60, 85, 100], ['', '', '']];
  const rows = values.map((hr, i) => ['2024-01-0' + (i+1), ...Array(13).fill(''), ...hr, '']);
  for (const periods of sandbox.summarize_(rows)) assert.deepEqual(plain(periods[0].slice(-3)), [55, 77.5, 95]);
});

test('each report period keeps real zeros and excludes missing observations across New Year', () => {
  const rows = [
    ['2024-12-29', 8, 80, 6000],
    ['2024-12-30', 6, 70, 0],
    ['2024-12-31', '', '', ''],
    ['2025-01-01', 9, 90, 9000],
    ['2025-01-02', '', '', ''],
  ];
  const [week, month, quarter, year] = plain(sandbox.summarize_(rows));
  assert.deepEqual(week.map(row => [row[0], row[3]]), [['2024-12-30', 4500], ['2024-12-23', 6000]]);
  assert.deepEqual(month.map(row => [row[0], row[3]]), [['2025-01', 9000], ['2024-12', 3000]]);
  assert.deepEqual(quarter.map(row => [row[0], row[3]]), [['2025-Q1', 9000], ['2024-Q4', 3000]]);
  assert.deepEqual(year.map(row => [row[0], row[3]]), [['2025', 9000], ['2024', 3000]]);
});

test('ambiguous and repeated tags never become confirmed cycle starts', () => {
  const local = {};
  require('node:vm').runInNewContext(require('node:fs').readFileSync('apps-script/Metrics.gs', 'utf8'), local);
  const fields = {daily_activity:[{day:'2024-02-29', steps:0}], daily_readiness:[], daily_sleep:[], sleep:[]};
  const tag = {day:'2024-02-29', text:'cycle'};
  const repeated = {start_day:tag.day, end_day:'2024-03-02', repeats:true};
  const tagged = {...fields, tag:[tag, tag], enhanced_tag:[repeated]};
  assert.deepEqual(local.normalizeOura_(tagged), local.normalizeOura_(fields));
});
