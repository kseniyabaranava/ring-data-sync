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
  const daily=ctx.scoreSeries_(rows,[]);
  assert.equal(daily.length,1826);
  assert.ok(daily.slice(0,14).every(row=>row.slice(5).every(v=>v==='')));
  assert.ok(daily.slice(-31).some(row=>row.slice(5).every(Number.isFinite)));
  assert.ok(daily.every(row=>row.slice(1,5).every(v=>v==='')));
  const weeks=ctx.weeklyScores_(daily);
  assert.ok(weeks.length>250);
});

test('demo reports use Example data instead of raw Sandbox records', () => {
  const reports = {};
  const raw = 'Raw Data from Oura';
  const example = 'Example data';
  const exampleRows = [['2022-01-01', 6000], ['2026-12-31', 8000]];
  const sandbox = {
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

test('fresh reports apply preset dimensions once and refreshes preserve owner edits', () => {
  const settings = new Map();
  const sandbox = {PropertiesService: {getDocumentProperties: () => ({
    getProperty: key => settings.get(key),
    setProperty: (key, value) => settings.set(key, value),
  })}};
  vm.runInNewContext(fs.readFileSync('apps-script/Code.gs', 'utf8'), sandbox);
  sandbox.applyPeriodStyle_ = () => {};
  const widths = [84, 150, 61, 64, 48];
  const views = ctx.periodViews_('TODAY()');
  views.forEach((view, index) => {
    const calls = [];
    const tab = {
      getSheetId: () => index,
      setColumnWidth: (...args) => calls.push(['column', ...args]),
      setColumnWidths: (...args) => calls.push(['columns', ...args]),
      setRowHeightsForced: (...args) => calls.push(['header', ...args]),
      setRowHeight: (...args) => calls.push(['row', ...args]),
    };
    sandbox.initializePeriodLayout_(tab, view, index);
    assert.deepEqual(calls, [
      ['column', 1, widths[index]], ['columns', 2, view.width - 1, 48],
      ['header', view.headerRow, 1, 145],
      ['row', view.headerRow - 1, index === 0 ? 24 : 32],
      ...(index === 0 ? [['row', 1, 32], ['row', 2, 290]] : []),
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

test('chart worker retries after failure and finishes with the latest saved rows', () => {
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
  sandbox.writeSourceCharts_ = (_, rows, example) => {
    assert.equal(example, false);
    assert.deepEqual(rows, raw);
    if (++chartAttempts === 1) throw Error('Chart update interrupted');
  };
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

test('correcting a cycle start moves its shading and repeated starts do not change it', () => {
  const rows = [['2025-01-01'], ['2025-01-31']];
  const chart = starts => ctx.scoreSeries_(rows, starts).map(row => row.slice(1, 5));
  const noStarts = chart([]);
  const original = chart(['2025-01-10']);
  const corrected = chart(['2025-01-11']);
  assert.ok(noStarts.every(row => row.every(value => value === '')));
  assert.deepEqual(chart(['2025-01-10', '2025-01-10']), original);
  assert.deepEqual(Array.from(original[9]), [2, -2, '', '']);
  assert.deepEqual(Array.from(corrected[9]), ['', '', '', '']);
  assert.deepEqual(Array.from(corrected[14]), [2, -2, '', '']);
  assert.ok(corrected.every(row => row[2] === '' && row[3] === ''));
});

test('smoothed chart transitions are bounded and preserve dates, gaps and cycle bands', () => {
  const left = ['2025-01-01', '', '', 2, -2, -2, 1, ''];
  const right = ['2025-01-02', 2, -2, '', '', 2, '', 1];
  const rows = ctx.smoothChartRows_([left, right]);
  assert.equal(rows.length, 7);
  assert.equal(rows[0], left);
  assert.equal(rows[6], right);
  assert.ok(rows.slice(1, -1).every(row => row[0] === '' && row[6] === '' && row[7] === ''));
  assert.ok(rows.every((row, i) => row[5] >= -2 && row[5] <= 2 && (!i || row[5] > rows[i - 1][5])));
  assert.ok(rows[1][5] - rows[0][5] < rows[3][5] - rows[2][5]);
  assert.deepEqual(Array.from(rows[2].slice(1, 5)), ['', '', 2, -2]);
  assert.deepEqual(Array.from(rows[3].slice(1, 5)), [2, -2, '', '']);
});

test('every chart page renders interpolated points with the agreed axis and date settings', () => {
  const nameToTab = new Map();
  const chartOptions = new Map();
  let grid;
  const range = {
    breakApart: () => range, merge: () => range, setValue: () => range,
    setWrap: () => range, isPartOfMerge: () => false, setNumberFormat: () => range,
    setValues: values => { grid = values; },
  };
  function getSheetByName(name) {
    if (!nameToTab.has(name)) nameToTab.set(name, {
      getRange: () => range, getLastRow: () => 1,
      getMaxRows: () => 10000, getMaxColumns: () => 100,
      setFrozenColumns: count => assert.equal(count, 0), setHiddenGridlines() {},
      getCharts: () => [], insertChart: options => chartOptions.set(name, options),
      isSheetHidden: () => true,
      newChart() {
        const options = {};
        return {
          setChartType() { return this; }, addRange() { return this; },
          setNumHeaders() { return this; }, setPosition() { return this; },
          setOption(key, value) { options[key] = value; return this; },
          build: () => options,
        };
      },
    });
    return nameToTab.get(name);
  }
  ctx.Charts = {ChartType: {COMBO: 'COMBO'}};
  const realStyleHeading = ctx.styleHeading_;
  ctx.styleHeading_ = () => {};
  try {
    const rows = Array.from({length: 32}, (_, i) =>
      [ctx.shiftDay_('2024-12-31', i), '', i % 2 ? 80 : 90, '', 80, 80]);
    ctx.writeSourceCharts_({getSheetByName}, rows, false);
  } finally {
    ctx.styleHeading_ = realStyleHeading;
  }
  assert.deepEqual([...chartOptions.keys()], ['Day view', 'Daily charts per year', 'Weekly charts per year']);
  for (const options of chartOptions.values()) {
    assert.equal(options.vAxis.viewWindow.min, -2);
    assert.equal(options.vAxis.viewWindow.max, 2);
    assert.equal(options.interpolateNulls, false);
    assert.equal(options.curveType, 'none'); // Smoothing is in chart data, so native clipping stays disabled.
    assert.equal(options.hAxis.showTextEvery, 6);
  }
  assert.equal(grid[1][0], '1 Jan');
  assert.equal(grid[7][0], '2 Jan');
  assert.equal(grid[181][0], '31 Jan');
  assert.equal(grid[182][0], 'Date'); // The next chart starts after exactly 31 dated points.
  assert.ok(grid.some(row => row[0] === '\u200b' && Number.isFinite(row[5]) && !Number.isInteger(row[5])));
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
