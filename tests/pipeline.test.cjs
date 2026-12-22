const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function install() {
  const values = new Map([['HISTORY_END', '2015-12-15']]);
  const properties = {
    getProperty: key => values.get(key),
    setProperty: (key, value) => values.set(key, value),
    setProperties: entries => Object.entries(entries).forEach(([k,v]) => values.set(k,v)),
    deleteProperty: key => values.delete(key),
  };
  const tabs = new Map();
  const runs = [];
  const messages = [];
  const lock = {tryLock: () => true, waitLock() {}, releaseLock() {}};
  const book = {
    getSheetByName: name => tabs.get(name),
    getSpreadsheetTimeZone: () => 'UTC',
    insertSheet(name) {
      const tab = {
        rows: [],
        getLastRow() { return this.rows.length + 1; },
        getRange: () => ({setNumberFormat() {}, getValues: () => tab.rows}),
      };
      tabs.set(name, tab);
      return tab;
    },
  };
  const raw = book.insertSheet('Raw Data from Oura');
  raw.getRange = (row, column, height, width) => {
    assert.deepEqual([row, column, height, width], [2, 1, raw.rows.length, 1]);
    return {getValues: () => raw.rows.map(([key]) => [key])};
  };
  const example = book.insertSheet('Example data');
  example.rows = [['2026-12-31', 9999]];
  const log = book.insertSheet('Sync Runs');
  log.appendRow = row => runs.push(row.slice(1));
  const controls = {pagination: false, chartError: false, offline: false, stopped: false};
  const ctx = {
    PropertiesService: {getScriptProperties: () => properties},
    LockService: {getDocumentLock: () => lock, getScriptLock: () => lock},
    SpreadsheetApp: {flush() {}},
    ScriptApp: {getProjectTriggers: () => []},
    Utilities: {formatDate: () => '2015-12-15'},
    MailApp: {sendEmail: (...args) => messages.push(args)},
  };
  for (const name of ['Metrics', 'Code']) {
    vm.runInNewContext(fs.readFileSync('apps-script/' + name + '.gs', 'utf8'), ctx);
  }
  ctx.getSpreadsheet_ = () => book;
  ctx.oauthService_ = () => ({hasAccess: () => true, getAccessToken: () => 'fixture'});
  ctx.fetchOura_ = (_, collection, first, end) => {
    if (controls.offline) throw Error(collection + ' HTTP 503');
    if (collection !== 'daily_activity') return [];
    return [
      {day: '2015-11-02', steps: 0},
      {day: '2015-12-03', steps: 7200},
      {day: '2015-12-14', steps: 8100},
    ].filter(row => row.day >= first && row.day < end);
  };
  ctx.fetchHeartRate_ = (_, first, end) => {
    if (controls.pagination) {
      controls.pagination = false;
      ctx.UrlFetchApp = {fetch: () => ({
        getResponseCode: () => 200,
        getContentText: () => JSON.stringify({data: [], next_token: 'same-page'}),
      })};
      return ctx.fetchPages_('https://example.test/fixture', 'fixture', 'heartrate', item => item);
    }
    return [{day: '2015-12-03', bpm: 73, source: 'awake'}]
      .filter(row => row.day >= first && row.day < end);
  };
  ctx.styleHeading_ = () => {};
  ctx.removeLegacyCalorieColumns_ = () => {};
  ctx.readSourceRows_ = tab => tab?.rows.slice() ?? [];
  ctx.saveSourceRows_ = (_, incoming) => {
    raw.rows = ctx.mergeDaily_(raw.rows, incoming);
    return raw;
  };
  ctx.exampleSource_ = () => example;
  ctx.writeGrid_ = (tab, headers, rows) => { tab.rows = rows; tab.headers = headers; };
  ctx.updatePeriodViews_ = (_, source) => { controls.reportMode = source; };
  ctx.ScriptApp.newTrigger = () => ({timeBased() {return this;}, everyMinutes() {return this;}, create() {}});
  ctx.writeYearTracker_ = (_, isExample) => {
    const rows = tabs.get('Daily').rows;
    if (controls.chartError) {
      controls.chartError = false;
      throw Error('Chart update interrupted');
    }
    controls.chart = {rows, isExample};
  };
  ctx.finalizeReportPages_ = (_, rows, source) => { controls.published = {rows, source}; };
  ctx.pausePersonalHistory = () => { controls.stopped = true; };
  return {ctx, controls, values, tabs, raw, example, runs, messages};
}

function drainHistory(run) {
  for (let attempt = 0; attempt < 10 && !run.controls.stopped; attempt++) {
    run.ctx.importHistoryBatch();
    run.ctx.finishSourceCharts();
  }
  assert.equal(run.controls.stopped, true);
  assert.equal(run.values.get('HISTORY_END'), '2015-11-01');
  assert.equal(run.values.has('PENDING_CHART_SOURCE'), false);
}

test('full synthetic history remains consistent through failed writes and interrupted tracker', () => {
  const {ctx, controls, raw, values, messages, runs, tabs} = install();
  const end = '2026-12-23';
  values.set('HISTORY_END',end);
  const fixture = ['2015-11-02','2016-02-29','2020-02-29','2024-02-29','2026-12-21'];
  ctx.fetchOura_ = (_,collection,start,stop) => collection === 'daily_activity'
    ? fixture.filter(d=>d>=start && d<stop).map(day=>({day,steps:123})) : [];
  ctx.fetchHeartRate_ = () => [];
  const save = ctx.saveSourceRows_;
  let fail = true;
  ctx.saveSourceRows_ = (...args) => {
    const result = save(...args);
    if(fail) { fail=false; throw Error('after write'); }
    return result;
  };
  assert.throws(()=>ctx.importHistoryBatch(), /Run the same import again/);
  assert.equal(values.get('HISTORY_END'),end);
  controls.chartError=true;
  let retries = 0;
  for(let i=0;!controls.stopped && i<1000;i++){
    ctx.importHistoryBatch();
    try { ctx.finishSourceCharts(); } catch(e) {
      assert.match(e.message,/Chart update interrupted/);
      const cursor=values.get('HISTORY_END');
      ctx.importHistoryBatch();
      assert.equal(values.get('HISTORY_END'),cursor);
      ctx.finishSourceCharts();
      retries++;
    }
    assert.deepEqual(tabs.get('Daily').rows,raw.rows);
    assert.deepEqual(controls.chart.rows,raw.rows);
    assert.equal(controls.published.source,'raw');
  }
  assert.equal(retries,1);
  assert.equal(controls.stopped,true);
  assert.equal(values.get('HISTORY_END'),'2015-11-01');
  assert.deepEqual(Array.from(raw.rows,r=>r[0]),fixture);
  assert.equal(messages.length,0);
  const ok=runs.filter(r=>r[0]==='history' && r[3]==='OK');
  assert.match(ok.at(-1)[4],/Earliest saved day: 2015-11-02/);
  assert.ok(ok.length > 100);
});

test('personal source cutover and interrupted backfill converge to the clean import', () => {
  const clean = install();
  drainHistory(clean);
  const resumed = install();
  const {ctx, controls, values, raw, example, tabs} = resumed;
  // Personal setup may display sample reports before its first real batch.
  ctx.buildSourceReports_(ctx.getSpreadsheet_(), raw, 'example');
  ctx.finishSourceCharts();
  assert.equal(controls.published.source, 'example');
  controls.pagination = true;
  assert.throws(() => ctx.importHistoryBatch(), /heartrate pagination limit/);
  assert.equal(values.get('HISTORY_END'), '2015-12-15');
  assert.equal(raw.rows.length, 0);
  assert.equal(controls.published.source, 'example');

  ctx.importHistoryBatch();
  controls.chartError = true;
  assert.throws(() => ctx.finishSourceCharts(), /interrupted/);
  assert.equal(values.get('PENDING_CHART_SOURCE'), 'raw');
  ctx.finishSourceCharts();
  drainHistory(resumed);
  ctx.sync_('personal', '2015-12-11', '2015-12-16');
  ctx.finishSourceCharts();

  assert.deepEqual(JSON.parse(JSON.stringify(raw.rows)), JSON.parse(JSON.stringify(clean.raw.rows)));
  assert.deepEqual(Array.from(raw.rows, row => row[0]), ['2015-11-02', '2015-12-03', '2015-12-14']);
  const history = resumed.runs.filter(row => row[0] === 'history' && row[3] === 'OK');
  assert.equal(history.at(-1)[1], '2015-11-01');
  assert.match(history.at(-1)[4], /Earliest saved day: 2015-11-02/);
  assert.ok(!JSON.stringify(history).includes('2026-12-31'));
  assert.deepEqual(example.rows, [['2026-12-31', 9999]]);
  assert.equal(controls.reportMode, 'personal');
  assert.equal(controls.published.source, 'raw');
  assert.equal(controls.chart.isExample, false);
  assert.deepEqual(controls.chart.rows, tabs.get('Daily').rows);
  for (const name of ['Daily', 'Weekly', 'Monthly', 'Quarterly', 'Yearly']) {
    assert.equal(JSON.stringify(tabs.get(name).rows), JSON.stringify(clean.tabs.get(name).rows), name);
  }
});

test('repeated personal failures alert once and successful sync rearms delivery', () => {
  const {ctx, controls, values, messages, runs} = install();
  values.set('SYNC_ALERT_EMAIL', ['owner', 'example.test'].join('@'));
  const sync = () => ctx.sync_('personal', '2015-12-11', '2015-12-16');
  controls.offline = true;
  assert.throws(sync, /HTTP 503/);
  assert.throws(sync, /HTTP 503/);
  assert.equal(messages.length, 1);
  controls.offline = false;
  sync();
  controls.offline = true;
  assert.throws(sync, /HTTP 503/);
  assert.equal(messages.length, 2);
  assert.deepEqual(runs.map(row => row[3]), ['ERROR', 'ERROR', 'OK', 'ERROR']);
});

test('corrected readings match hand-calculated totals across all five report periods', () => {
  const {ctx, tabs} = install();
  let corrected = false;
  const activity = [
    {day: '2024-12-29', steps: 6000, total_calories: 1800},
    {day: '2024-12-30', steps: 0, total_calories: 2000},
    {day: '2025-01-01', steps: 9000, total_calories: 2400},
  ];
  ctx.fetchOura_ = (_, collection, first, end) => {
    const fixtures = {
      daily_activity: activity,
      daily_sleep: [
        {day: '2024-12-29', score: 80},
        {day: '2024-12-30', score: corrected ? 70 : 60},
        {day: '2024-12-31', score: 90},
        {day: '2025-01-01', score: 100},
      ],
      daily_stress: [
        {day: '2024-12-30', stress_high: 0},
        {day: '2025-01-01', stress_high: 7200},
      ],
    };
    return (fixtures[collection] ?? []).filter(row => row.day >= first && row.day < end);
  };
  ctx.fetchHeartRate_ = () => [];
  ctx.sync_('personal', '2024-12-29', '2025-01-02');
  corrected = true;
  ctx.sync_('personal', '2024-12-30', '2024-12-31');
  ctx.finishSourceCharts();

  // Column keys come from the report headers. Expected values are independent of the aggregator.
  const read = name => {
    const tab = tabs.get(name);
    const suffix = name === 'Daily' ? '' : ' avg';
    const keys = ['Sleep score', 'Steps', 'Stress (min)' + suffix, 'Total burn (kcal)' + suffix];
    const indexes = keys.map(key => {
      const index = tab.headers.indexOf(key);
      assert.ok(index > 0, name + ' is missing ' + key);
      return index;
    });
    return Array.from(tab.rows, row => [row[0], ...indexes.map(index => row[index])]);
  };
  assert.deepEqual(read('Daily'), [
    ['2024-12-29', 80, 6000, '', 1800],
    ['2024-12-30', 70, 0, 0, 2000],
    ['2024-12-31', 90, '', '', ''],
    ['2025-01-01', 100, 9000, 120, 2400],
  ]);
  assert.deepEqual(read('Weekly'), [
    ['2024-12-30', 260 / 3, 4500, 60, 2200],
    ['2024-12-23', 80, 6000, '', 1800],
  ]);
  for (const [tab, last, first] of [
    ['Monthly', '2025-01', '2024-12'],
    ['Quarterly', '2025-Q1', '2024-Q4'],
    ['Yearly', '2025', '2024'],
  ]) {
    assert.deepEqual(read(tab), [[last, 100, 9000, 120, 2400], [first, 80, 3000, 0, 1900]]);
  }
});

test('a failed Sandbox tracker update retries against the example even with populated raw data', () => {
  const {ctx, controls, values, example, raw} = install();
  ctx.sync_('sandbox', '2015-12-11', '2015-12-16');
  assert.ok(raw.rows.length);
  controls.chartError = true;
  assert.throws(() => ctx.finishSourceCharts(), /Chart update interrupted/);
  assert.equal(values.get('PENDING_CHART_SOURCE'), 'example');
  assert.equal(controls.published, undefined);
  ctx.finishSourceCharts();
  assert.equal(values.has('PENDING_CHART_SOURCE'), false);
  assert.equal(controls.published.source, 'example');
  assert.equal(controls.chart.isExample, true);
  assert.deepEqual(controls.chart.rows, example.rows);
  assert.deepEqual(controls.published.rows, example.rows);
});

test('Sandbox retains API rows while reports and chart refresh use the fictional source', () => {
  const {ctx, controls, raw, example, tabs} = install();
  ctx.sync_('sandbox', '2015-12-11', '2015-12-16');
  assert.equal(raw.rows[0][0], '2015-12-14');
  assert.deepEqual(tabs.get('Daily').rows, example.rows);
  ctx.finishSourceCharts();
  assert.equal(controls.published.source, 'example');
  ctx.refreshSourceReports();
  assert.equal(controls.chart.isExample, true);
  assert.deepEqual(controls.chart.rows, example.rows);
});

test('invalid spreadsheet time zone stops the first import before sending Oura requests', () => {
  const {ctx, runs, raw} = install();
  ctx.getSpreadsheet_().getSpreadsheetTimeZone = () => 'Invalid/Zone';
  ctx.Utilities.formatDate = () => { throw Error('Invalid argument: timeZone'); };
  let requests = 0;
  ctx.fetchOura_ = () => { requests++; return []; };

  assert.throws(() => ctx.syncRecent(), /File → Settings/);
  assert.equal(requests, 0);
  assert.deepEqual(raw.rows, []);
  assert.match(runs.at(-1).at(-1), /File → Settings/);
});

for (const status of [401, 403]) {
  test('first heart-rate import explains how to recover from HTTP ' + status, () => {
    const {ctx, runs, raw} = install();
    ctx.UrlFetchApp = {fetch: () => ({getResponseCode: () => status})};
    ctx.fetchHeartRate_ = () => ctx.fetchPages_('https://example.test/fixture', 'fixture', 'heartrate', item => item);

    assert.throws(() => ctx.syncRecent(), /reconnect Oura.*heartrate/i);
    assert.deepEqual(raw.rows, []);
    assert.match(runs.at(-1).at(-1), new RegExp('heartrate HTTP ' + status));
    assert.match(runs.at(-1).at(-1), /reconnect Oura.*heartrate/i);
  });
}

test('interruption after Weekly preserves work and a partial period cannot pass verification', () => {
  const {ctx, raw, values, tabs} = install();
  raw.rows = [['2025-01-01', 80]];
  const write = ctx.writeGrid_;
  ctx.writeGrid_ = (tab, ...args) => {
    write(tab, ...args);
    if (tab === tabs.get('Weekly')) throw Error('interrupted');
  };
  assert.throws(() => ctx.buildSourceReports_(ctx.getSpreadsheet_(), raw, 'raw'), /interrupted/);
  assert.equal(values.get('PENDING_HISTORY_REPORTS'), 'true');
  raw.rows.push(['2025-01-02', 70]);
  ctx.writeGrid_ = write;
  ctx.finishSourceCharts();
  assert.equal(tabs.get('Weekly').rows[0][1], 75);
  assert.equal(values.get('REPORT_REVISION'), '1');
  ctx.queueChartBuild_(ctx.getSpreadsheet_(), 'raw');
  tabs.get('Yearly').rows[0][1] = 0;
  assert.throws(() => ctx.finishSourceCharts(), /mismatch/);
  assert.equal(values.get('REPORT_REVISION'), '1');
  ctx.finishSourceCharts();
  assert.equal(values.get('REPORT_REVISION'), '2');
  assert.equal(tabs.get('Yearly').rows[0][1], 75);
});

test('superseded chart work cannot acknowledge a newer revision', () => {
  const {ctx, values, controls, raw} = install();
  raw.rows = [['2025-01-01', 80]];
  const book = ctx.getSpreadsheet_();
  ctx.buildSourceReports_(book, raw, 'raw');
  ctx.writeYearTracker_ = () => ctx.queueChartBuild_(book, 'example', true);
  ctx.finishSourceCharts();
  assert.equal(values.get('PENDING_CHART_SOURCE'), 'example');
  assert.equal(values.has('REPORT_REVISION'), false);
  assert.equal(controls.published, undefined);
});

test('retired triggers and superseded finalization cannot acknowledge queued work', () => {
  const {ctx, raw, values, controls} = install();
  const book = ctx.getSpreadsheet_();
  raw.rows = [['2025-01-01', 80]];
  ctx.buildSourceReports_(book, raw, 'raw');
  ctx.finishSourceCharts({triggerUid:'retired'});
  assert.equal(controls.published, undefined);
  ctx.finalizeReportPages_ = () => ctx.queueChartBuild_(book, 'example', true);
  ctx.finishSourceCharts();
  assert.equal(values.get('PENDING_CHART_SOURCE'), 'example');
  assert.equal(values.has('REPORT_REVISION'), false);
});

test('mapped archive handles conflicting dates, replay and later API corrections', () => {
  const {ctx, raw, values, tabs, messages} = install();
  const header = ['day', 'steps', 'activity_score', 'sleep_score', 'readiness_score'];
  const table = [header, ['2024-02-29', '0', '', 78, 70], ['2024-02-29', 5, 1, 2, 3],
    ['2024-02-28', 30, '', '', ''], ['2024-02-30', 0, '', '', ''],
    ['2024-02-27', '', '', '', ''], ['2024-02-26', 1, 101, '', ''],
    ['2024-02-25', -1, 90, '', ''], ['2024-02-24', 'abc', '', '', '']];
  const book = ctx.getSpreadsheet_();
  const notices = [];
  book.toast = text => notices.push(text);
  let formula = '=1';
  tabs.set('Archive import', {getDataRange: () => ({
    getValues: () => table, getFormulas: () => [[formula]]
  })});
  raw.rows = [['2024-02-28', '', '', 99, ...Array(14).fill('')]];
  assert.throws(() => ctx.importArchiveDays(), /personal sync/);
  values.set('DATA_MODE', 'personal');
  assert.throws(() => ctx.importArchiveDays(), /values only/);
  assert.throws(() => ctx.planArchive_([['date']], []), /header/);
  formula = '';
  raw.rows.push(raw.rows[0]);
  assert.throws(() => ctx.importArchiveDays(), /saved date keys/);
  raw.rows.pop();
  ctx.importArchiveDays();
  ctx.finishSourceCharts();
  assert.equal(raw.rows[0][3], 99);
  assert.deepEqual([...raw.rows[1].slice(0, 6)], ['2024-02-29', '', 78, 0, '', 70]);
  assert.deepEqual(tabs.get('Daily').rows, raw.rows);
  ctx.fetchOura_ = (_, name) => name === 'daily_activity' ? [{day:'2024-02-29', steps:55}] : [];
  ctx.fetchHeartRate_ = () => [];
  ctx.sync_('personal', '2024-02-29', '2024-03-01');
  ctx.importArchiveDays();
  ctx.finishSourceCharts();
  assert.equal(raw.rows.length, 2);
  assert.equal(raw.rows[1][3], 55);
  assert.equal(raw.rows[1][2], 78);
  assert.deepEqual(notices, ['Imported 1, skipped 2, rejected 5', 'Imported 0, skipped 3, rejected 5']);
  assert.equal(messages.length, 0);
});

test('received-day wording keeps the history suffix and the existing status column', () => {
  for (const [first, end, expected] of [
    ['2015-11-03', '2015-11-04', '0 days received'],
    ['2015-11-02', '2015-11-03', '1 day received'],
    ['2015-12-01', '2015-12-15', '2 days received'],
  ]) {
    for (const history of [false, true]) {
      const {ctx, runs, raw} = install();
      ctx.sync_('personal', first, end, null, history);
      const suffix = history ? '. Earliest saved day: ' + (raw.rows[0]?.[0] || 'none') : '';
      assert.deepEqual(Array.from(runs.at(-1).slice(3)), ['OK', expected + suffix]);
    }
  }
});
