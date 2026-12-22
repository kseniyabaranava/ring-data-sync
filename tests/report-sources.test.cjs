const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const zlib = require('node:zlib');
const ctx = {};
for (const name of ['Metrics','Code']) vm.runInNewContext(fs.readFileSync('apps-script/'+name+'.gs','utf8'),ctx);

test('the portable five-year demo is complete and uses separate example cycles', () => {
  const script=fs.readFileSync('apps-script/Code.gs','utf8');
  const chunks=script.match(/const EXAMPLE_FIXTURE = \[([\s\S]*?)\]\.join\(''\)/)[1].match(/'[^']+'/g);
  const [rows,starts]=JSON.parse(zlib.gunzipSync(Buffer.from(chunks.map(x=>x.slice(1,-1)).join(''),'base64')));
  assert.equal(rows.length,1826);
  assert.equal(new Set(rows.map(r=>r[0])).size,1826);
  assert.equal(rows[0][0],'2022-01-01');
  assert.equal(rows.at(-1)[0],'2026-12-31');
  assert.ok(rows.every(r=>r.length===18));
  assert.ok(starts.length>50);

});

test('cycle formulas select one source before rendering on each mode switch', () => {
  const personal = "'Cycle inputs'!A2:A";
  const sample = "'Example data'!T2:T";
  for (const example of [false, true, false]) {
    const views = ctx.periodViews_('TODAY()', example);
    const formulas = [
      views[0].rows.flat().find(cell => String(cell).includes('starts,')),
      ...views.slice(-2).map(view => view.cycleAverage)
    ];
    for (const formula of formulas) {
      assert.ok(formula.includes(example ? sample : personal));
      assert.ok(!formula.includes(example ? personal : sample));
    }
  }
});

test('demo reports use Example data instead of raw Sandbox records', () => {
  const reports = {};
  const raw = 'Raw Data from Oura';
  const example = 'Example data';
  const exampleRows = [['2022-01-01', 6000], ['2026-12-31', 8000]];
  const sandbox = {
    SpreadsheetApp: {flush() {}},
    PropertiesService: {getScriptProperties: () => ({deleteProperty() {}})},
  };
  vm.runInNewContext(fs.readFileSync('apps-script/Metrics.gs', 'utf8'), sandbox);
  vm.runInNewContext(fs.readFileSync('apps-script/Code.gs', 'utf8'), sandbox);
  sandbox.exampleSource_ = () => example;
  sandbox.readSourceRows_ = source => {
    assert.equal(source, example);
    return exampleRows.slice();
  };
  sandbox.writeGrid_ = (tab, _headers, rows) => { reports[tab.name] = rows; };
  sandbox.removeLegacyCalorieColumns_ = () => {};
  sandbox.updatePeriodViews_ = (_, source) => assert.equal(source, 'example');
  sandbox.queueChartBuild_ = (_, source) => assert.equal(source, 'example');
  const ss = {getSheetByName: name => ({name, getRange: () => ({setNumberFormat() {}})})};
  sandbox.buildSourceReports_(ss, raw, 'example');
  assert.deepEqual(reports.Daily, exampleRows);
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
    ['Day view', 3, daily],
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

test('fresh reports apply preset dimensions once and refreshes preserve owner edits', () => {
  const settings = new Map();
  const sandbox = {SpreadsheetApp: {WrapStrategy: {WRAP: 'WRAP'}}, PropertiesService: {getDocumentProperties: () => ({
    getProperty: key => settings.get(key),
    setProperty: (key, value) => settings.set(key, value),
  })}};
  vm.runInNewContext(fs.readFileSync('apps-script/Code.gs', 'utf8'), sandbox);
  sandbox.applyPeriodStyle_ = () => {};
  const widths = [84, 150, 106, 64, 48];
  const views = ctx.periodViews_('TODAY()');
  views.forEach((view, index) => {
    const calls = [];
    const tab = {
      getSheetId: () => index,
      getRange: () => ({merge() { return this; }, setWrapStrategy() {}}),
      setColumnWidth: (...args) => calls.push(['column', ...args]),
      setColumnWidths: (...args) => calls.push(['columns', ...args]),
      setRowHeightsForced: (...args) => calls.push(['header', ...args]),
      setRowHeight: (...args) => calls.push(['row', ...args]),
    };
    sandbox.initializePeriodLayout_(tab, view, index);
    assert.deepEqual(calls, [
      ['column', 1, widths[index]], ['columns', 2, view.width - 1, 48],
      ['header', view.headerRow, 1, 176],
      ['row', view.headerRow - 1, index === 0 ? 24 : 32],
      ...(index === 0 ? [['row', 1, 32]] : []),
    ]);
    calls.length = 0;
    sandbox.initializePeriodLayout_(tab, view, index);
    assert.deepEqual(calls, []);
  });
});

test('report formats and conditional shading cover the agreed metrics', () => {
  const views = ctx.periodViews_('TODAY()');
  views.forEach((view, index) => {
    const headers = view.rows[view.headerRow - 1];
    headers.forEach((header, i) => {
      if (/^(Date|Week|Month|Quarter|Year|Avg cycle length)/.test(header)) return;
      const expected = header.includes('(h)') ? '0.0' : header.includes('(local)') ? 'hh:mm'
        : header === 'Cycle day' ? '0' : '#,##0';
      assert.equal(ctx.viewNumberFormat_(view.order[i], index, '@'), expected, header);
    });
    for (const metric of ['Total burn (kcal)', 'Deep sleep (h)', 'Recovery (h)', 'Daytime max HR (bpm)']) {
      assert.equal(ctx.metricBands_(metric, 3, 5).length, 3, metric);
    }
    assert.equal(ctx.metricBands_('Avg cycle length (days)', 17, 3).length, 0);
  });
  assert.deepEqual(Array.from(ctx.stressRules_(14, 5), ([, color]) => color),
    ['#b7e0b7', '#dbedbf', '#ffeaa5', '#ffc693', '#f4adad']);
});

test('period boundaries stay ISO strings when Sheets parses the grid', () => {
  const formats = [];
  const sheet = {
    getLastRow: () => 0, getMaxRows: () => 100, setFrozenRows() {},
    getRange(row, column, height, width) {
      return {
        setNumberFormat(format) { formats.push([row, column, height, width, format]); },
        setValues() { assert.deepEqual(formats, [[1, 1, 2, 1, '@'], [1, 13, 2, 2, '@']]); },
        setFontWeight() { return this; }, setBackground() {}
      };
    }
  };
  const rows = ctx.summarize_([['2026-01-01', 7]])[0];
  ctx.writeGrid_(sheet, ['Period', ...rows[0].slice(1).map(() => '')], rows);
});

test('tracker readback catches wrong values, formula errors and missing anchors', () => {
  const grid = Array.from({length:60}, () => Array(31).fill(''));
  const formulas = ctx.yearTrackerFormulas_();
  const tab = {getRange: r => ({getValues: () => grid, getFormula: () => formulas[(r-6)/16]})};
  const verify = () => ctx.verifyTracker_(tab, [['2024-02-29',7,0,500,83]], '2024');
  grid[1][28] = 0;
  grid[17][28] = 83;
  assert.equal(verify(), true);
  grid[1][28] = '';
  assert.equal(verify(), false);
  grid[1][28] = 0;
  grid[48][0] = '#REF!';
  assert.equal(verify(), false);
  grid[48][0] = '';
  formulas[2] = '';
  assert.equal(verify(), false);
});

test('report worker retries after tracker failure and finishes with the latest saved rows', () => {
  const values = new Map([['PENDING_CHART_SOURCE', 'raw'], ['PENDING_HISTORY_REPORTS', 'true']]);
  const raw = [['2025-01-01', 7], ['2025-01-02', 8]];
  let daily = raw.slice(1);
  let rebuilds = 0;
  let chartAttempts = 0;
  let deleted = 0;
  const trigger = {getHandlerFunction: () => 'finishSourceCharts'};
  const sandbox = {
    PropertiesService: {getScriptProperties: () => ({
      getProperty: key => values.get(key),
      setProperties: entries => Object.entries(entries).forEach(([k,v]) => values.set(k,v)),
      deleteProperty: key => values.delete(key),
    })},
    LockService: {getScriptLock: () => ({tryLock: () => true, releaseLock() {}})},
    SpreadsheetApp: {flush() {}},
    ScriptApp: {getProjectTriggers: () => [trigger], deleteTrigger: () => deleted++},
  };
  vm.runInNewContext(fs.readFileSync('apps-script/Code.gs', 'utf8'), sandbox);
  sandbox.getSpreadsheet_ = () => ({getSheetByName: name => name});
  sandbox.readSourceRows_ = name => name === 'Daily' ? daily : raw;
  sandbox.buildSourceReports_ = () => {
    daily = raw.slice();
    rebuilds++;
    values.delete('PENDING_HISTORY_REPORTS');
  };
  sandbox.writeYearTracker_ = (_, example) => {
    const rows = daily;
    assert.equal(example, false);
    assert.deepEqual(rows, raw);
    if (++chartAttempts === 1) throw Error('Chart update interrupted');
  };
  sandbox.verifyPeriodRows_ = () => true;
  sandbox.finalizeReportPages_ = (_, rows, source) => {
    assert.deepEqual(rows, raw);
    assert.equal(source, 'raw');
  };
  assert.throws(() => sandbox.finishSourceCharts(), /interrupted/);
  assert.equal(values.get('PENDING_CHART_SOURCE'), 'raw');
  assert.equal(deleted, 0);
  sandbox.finishSourceCharts();
  assert.equal(rebuilds, 1);
  assert.equal(chartAttempts, 2);
  assert.equal(values.has('PENDING_CHART_SOURCE'), false);
  assert.equal(deleted, 1);
});

test('tracker formulas use the current year, active Day view and blanks for missing dates', () => {
  const formulas = Array.from(ctx.yearTrackerFormulas_());
  assert.equal(formulas.length, 4);
  for (const formula of formulas) {
    assert.match(formula, /YEAR\(TODAY\(\)\)/);
    assert.ok(formula.includes("'Day view'!A4:A"));
    assert.ok(formula.includes('MAKEARRAY(12,31'));
    assert.ok(formula.includes('IF(MONTH(dayValue)<>mo,""'));
    assert.ok(formula.includes('XLOOKUP(dayKey,reportDates'));
  }
  assert.ok(formulas[2].includes('ROUND(st,1)=ROUND(rec,1)'));
  assert.ok(formulas[3].includes("'Day view'!S4:S"));
});

test('metric headers use a 90 degree rotation and section labels stay horizontal', () => {
  const rotations = [];
  const wraps = [];
  const range = new Proxy({}, {get(_, method) {
    return value => {
      if (method === 'setTextRotation') rotations.push(value);
      if (method === 'setWrapStrategy') wraps.push(value);
      return range;
    };
  }});
  ctx.SpreadsheetApp = {WrapStrategy: {CLIP: 'CLIP', WRAP: 'WRAP'}};
  const tab = {getRange: () => range, setRowHeight() {}};
  ctx.styleHeading_(tab, 4, 19, true);
  ctx.styleHeading_(tab, 3, 19, false, true);
  assert.deepEqual(rotations, [90, 0]);
  assert.deepEqual(wraps, ['CLIP', 'WRAP']);
});

test('existing daily history migrates once, then raw remains authoritative on refresh', () => {
  const local = {};
  for (const name of ['Metrics', 'Code']) {
    vm.runInNewContext(fs.readFileSync('apps-script/' + name + '.gs', 'utf8'), local);
  }
  const old = {rows: [['2025-01-01', 7, 80], ['2025-01-02', 8, 85]]};
  const sheets = new Map([
    ['Daily', old],
    ['Cycle inputs', {rows: [['2024-12-29'], ['2025-01-25']]}],
  ]);
  let insertions = 0;
  const ss = {
    getSheetByName: name => sheets.get(name),
    insertSheet(name) {
      insertions++;
      const tab = {rows: [], getLastRow() { return this.rows.length + 1; }};
      sheets.set(name, tab);
      return tab;
    },
  };
  local.readSourceRows_ = tab => tab?.rows.slice() ?? [];
  local.writeSourceRows_ = (tab, rows) => { tab.rows = rows; };
  const expected = [['2025-01-01', 7, 80], ['2025-01-02', 9, 85]];
  const cycles = sheets.get('Cycle inputs');
  const raw = local.saveSourceRows_(ss, [['2025-01-02', 9, '']], null);
  assert.deepEqual(Array.from(raw.rows), expected);
  old.rows = [['2024-12-31', 99, 99]];
  assert.equal(local.saveSourceRows_(ss, [], null), raw);
  assert.equal(insertions, 1);
  assert.deepEqual(Array.from(raw.rows), expected);
  assert.equal(sheets.get('Cycle inputs'), cycles);
  assert.deepEqual(cycles.rows, [['2024-12-29'], ['2025-01-25']]);
});

test('tracker cycle colors count each start date once in both data sources', () => {
  const local = {
    SpreadsheetApp: {newConditionalFormatRule() {
      const rule = {
        whenFormulaSatisfied(formula) { this.formula = formula; return this; },
        setBackground(color) { this.color = color; return this; },
        setRanges(ranges) { this.ranges = ranges; return this; },
        getBooleanCondition() { return {getCriteriaValues: () => [this.formula]}; },
        build() { return this; },
      };
      return rule;
    }},
  };
  vm.runInNewContext(fs.readFileSync('apps-script/Code.gs', 'utf8'), local);
  let legend, label = '';
  const ownerRule = {getBooleanCondition: () => null};
  let rules = [ownerRule];
  const tab = {
    getRange: (cell, ...args) => ({coords:[cell,...args], setValue() {}, getValue() { return label; }, getFormula() {}, setFormula(value) {
      if (cell === 'A52') legend = value;
    }}),
    getConditionalFormatRules: () => rules,
    setConditionalFormatRules: value => { rules = value; },
  };
  for (const [example, source] of [[false, 'Cycle inputs\'!A2:A'], [true, 'Example data\'!T2:T']]) {
    const refresh = () => local.writeYearTracker_({getSheetByName: () => tab}, example);
    refresh();
    refresh();
    assert.ok(rules.includes(ownerRule));
    assert.ok(legend.includes("COUNT('" + source + ")=0"));
    assert.equal(legend.includes('Enter confirmed start dates'), !example);
    const cycle = rules.filter(rule => rule.formula?.includes('RDS_TRACKER_CYCLE'));
    assert.equal(cycle.length, 3);
    assert.deepEqual(Array.from(cycle, rule => rule.color), ['#f3c9d6','#d5c9ee','#bfe2dc']);
    for (const rule of cycle) {
      assert.equal(rule.ranges.length, 1);
      assert.deepEqual(rule.ranges[0].coords, [54, 2, 12, 31]);
    }
    const range = 'INDIRECT("\'' + source + '")';
    const count = 'COUNTUNIQUEIFS(' + range + ',' + range + ',">0",' + range +
      ',"<="&DATE(YEAR(TODAY()),ROW()-53,COLUMN()-1))';
    for (const [index, rule] of cycle.entries()) {
      assert.ok(rule.formula.includes('ISNUMBER(B54),MOD(' + count + '-1,3)=' + index));
    }
  }
  label = 'Custom legend';
  legend = null;
  local.writeYearTracker_({getSheetByName: () => tab}, false);
  assert.equal(legend, null);
});

test('one source rule covers Sandbox, first import and legacy manual refresh', () => {
  for (const lastRow of [0,1,2,1827]) {
    const raw = {getLastRow: () => lastRow};
    assert.throws(() => ctx.reportSource_('unknown', raw), /Unknown report source/);
    assert.equal(ctx.reportSource_('sandbox', raw), 'example');
    for (const mode of ['personal', null]) {
      assert.equal(ctx.reportSource_(mode, raw), lastRow > 1 ? 'raw' : 'example');
    }
  }
});
