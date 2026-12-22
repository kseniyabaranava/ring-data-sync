const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function simulatedBook() {
  const values = new Map();
  const tabs = new Map();
  const commits = [];
  const charts = [];
  const viewModes = [];
  const example = [['2026-12-30', 5], ['2026-12-31', 9]];
  const context = {
    PropertiesService: {getScriptProperties: () => ({
      getProperty: key => values.get(key),
      setProperty: (key, value) => values.set(key, value),
      setProperties: entries => Object.entries(entries).forEach(([k,v]) => values.set(k,v)),
      deleteProperty: key => values.delete(key),
    })},
    LockService: {getScriptLock: () => ({waitLock() {}, tryLock: () => true, releaseLock() {}})},
    SpreadsheetApp: {flush() {}},
    ScriptApp: {getProjectTriggers: () => [
      {getHandlerFunction: () => 'finishSourceCharts'},
    ], deleteTrigger() {}},
    Utilities: {formatDate: () => '2025-01-03'},
  };
  for (const name of ['Metrics', 'Code']) {
    vm.runInNewContext(fs.readFileSync('apps-script/' + name + '.gs', 'utf8'), context);
  }
  const ss = {
    getSpreadsheetTimeZone: () => 'Etc/UTC',
    getSheetByName: name => tabs.get(name),
    insertSheet(name) {
      const tab = {
        rows: [],
        getLastRow: () => tab.rows.length + 1,
        getRange: () => ({setNumberFormat() {}, getValues: () => tab.rows}),
        appendRow() {},
      };
      tabs.set(name, tab);
      return tab;
    },
  };
  ss.insertSheet('Example data').rows = example;
  const raw = ss.insertSheet('Raw Data from Oura');
  let incoming;
  context.getSpreadsheet_ = () => ss;
  context.oauthService_ = () => ({hasAccess: () => true, getAccessToken: () => 'mock'});
  context.fetchOura_ = () => [];
  context.fetchHeartRate_ = () => [];
  context.normalizeOura_ = () => {
    if (incoming instanceof Error) throw incoming;
    return incoming;
  };
  context.saveSourceRows_ = (_, rows) => {
    raw.rows = context.mergeDaily_(raw.rows, rows);
    return raw;
  };
  context.exampleSource_ = () => ss.getSheetByName('Example data');
  context.readSourceRows_ = tab => tab?.rows.slice() ?? [];
  context.writeGrid_ = (tab, _headers, rows) => { tab.rows = rows; };
  context.styleHeading_ = () => {};
  context.removeLegacyCalorieColumns_ = () => {};
  context.updatePeriodViews_ = (_, mode) => viewModes.push(mode);
  context.writeYearTracker_ = (_, fictional) => charts.push({rows: tabs.get('Daily').rows, fictional});
  context.finalizeReportPages_ = (_, rows, source) => {
    commits.push({rows, source});
    values.set('REPORT_SOURCE', source);
  };
  const sync = (mode, rows) => {
    incoming = rows;
    context.sync_(mode, '2025-01-01', '2025-01-04');
  };
  return {context, tabs, commits, charts, viewModes, raw, example, sync};
}

const plain = value => JSON.parse(JSON.stringify(value));

test('Sandbox sync and manual report refresh keep Sandbox rows out of reports and charts', () => {
  const book = simulatedBook();
  book.sync('sandbox', [['2024-01-01', 8]]);
  book.context.finishSourceCharts();
  book.context.refreshSourceReports();
  assert.equal(book.raw.rows[0][0], '2024-01-01');
  assert.deepEqual(book.tabs.get('Daily').rows, book.example);
  assert.deepEqual(book.charts.map(chart => chart.fictional), [true, true]);
  assert.deepEqual(book.commits.map(commit => commit.source), ['example', 'example']);
});

test('first nonempty personal import replaces all example reports and chart inputs without duplicates', () => {
  const book = simulatedBook();
  book.sync('personal', []);
  book.context.finishSourceCharts();
  assert.equal(book.commits.at(-1).source, 'example');
  assert.throws(() => book.sync('personal', Error('upstream failure')));
  assert.equal(book.commits.length, 1);
  assert.deepEqual(book.tabs.get('Daily').rows, book.example);

  const incoming = [['2025-01-01', 7], ['2025-01-02', 8]];
  for (let attempt = 0; attempt < 2; attempt++) {
    book.sync('personal', incoming);
    book.context.finishSourceCharts();
    const rows = plain(book.raw.rows);
    assert.deepEqual(rows.map(row => row[0]), incoming.map(row => row[0]));
    assert.deepEqual(plain(book.tabs.get('Daily').rows), rows);
    const periods = plain(book.context.summarize_(rows));
    for (const [index, name] of ['Weekly', 'Monthly', 'Quarterly', 'Yearly'].entries()) {
      assert.deepEqual(plain(book.tabs.get(name).rows), periods[index]);
    }
    assert.equal(book.viewModes.at(-1), 'personal');
    assert.deepEqual(plain(book.charts.at(-1)), {rows, fictional: false});
    assert.deepEqual(plain(book.commits.at(-1)), {rows, source: 'raw'});
  }
  assert.deepEqual(book.tabs.get('Example data').rows, book.example);
});
