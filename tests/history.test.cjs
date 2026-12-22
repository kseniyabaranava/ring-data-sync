const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function worker(end, sync) {
  const values = { HISTORY_END: end };
  let paused = false;
  const ctx = {
    PropertiesService: { getScriptProperties: () => ({
      getProperty: key => values[key],
      setProperty: (key, value) => { values[key] = value; },
      deleteProperty: key => { delete values[key]; }
    }) },
    LockService: { getDocumentLock: () => ({ tryLock: () => true, releaseLock() {} }) }
  };
  for (const file of ['Metrics', 'Code']) {
    vm.runInNewContext(fs.readFileSync('apps-script/' + file + '.gs', 'utf8'), ctx);
  }
  ctx.sync_ = (...args) => sync(...args, values);
  ctx.pausePersonalHistory = () => { paused = true; };
  return { run: () => ctx.importHistoryBatch(), values, paused: () => paused };
}

test('blank months do not end history, ranges join exactly and stop at the floor', () => {
  const calls = [];
  const w = worker('2015-12-15', (_, first, end) => calls.push([first, end]));
  w.run();
  assert.deepEqual(calls, [['2015-11-14', '2015-12-15'], ['2015-11-01', '2015-11-14']]);
  assert.equal(w.values.HISTORY_END, '2015-11-01');
  assert.equal(w.paused(), true);
});

test('a failed batch retains its cursor and stops requesting after repeated failures', () => {
  const w = worker('2026-12-03', () => { throw Error('heartrate HTTP 401'); });
  for (let i = 0; i < 3; i++) assert.throws(w.run, /401/);
  assert.equal(w.values.HISTORY_END, '2026-12-03');
  assert.equal(w.paused(), true);
});

test('dense pages reduce the next request window without skipping dates', () => {
  const w = worker('2026-12-03', () => { throw Error('heartrate pagination limit'); });
  assert.throws(w.run, /pagination/);
  assert.equal(w.values.HISTORY_DAYS, '15');
  assert.equal(w.values.HISTORY_END, '2026-12-03');
});

test('a busy writer defers history without advancing the cursor or counting a failure', () => {
  const w = worker('2026-12-03', () => false);
  for (let i = 0; i < 4; i++) w.run();
  assert.equal(w.values.HISTORY_END, '2026-12-03');
  assert.equal(w.values.HISTORY_FAILURES, undefined);
  assert.equal(w.paused(), false);
});

test('history yields while a report rebuild is pending and resumes at its saved cursor', () => {
  const calls = [];
  const w = worker('2015-12-15', (_, first, end, range, history, values) => {
    calls.push([first, end]);
    values.PENDING_CHART_SOURCE = 'raw';
  });
  w.run();
  w.run();
  assert.deepEqual(calls, [['2015-11-14', '2015-12-15']]);
  assert.equal(w.values.HISTORY_END, '2015-11-14');
  delete w.values.PENDING_CHART_SOURCE;
  w.run();
  assert.deepEqual(calls.at(-1), ['2015-11-01', '2015-11-14']);
  assert.equal(w.paused(), true);
});

test('failure alerts require a single valid destination and use a fixed safe payload', () => {
  const messages = [];
  const ctx = {MailApp: {sendEmail: (...args) => messages.push(args)}};
  vm.runInNewContext(fs.readFileSync('apps-script/Code.gs', 'utf8'), ctx);
  const values = new Map();
  const props = {getProperty: key => values.get(key), setProperty: (key, value) => values.set(key, value)};
  ctx.sendSyncFailureAlert_(props, 'PERSONAL');
  const address = ['owner', 'example.test'].join('@');
  values.set('SYNC_ALERT_EMAIL', address + ',' + ['other', 'example.test'].join('@'));
  ctx.sendSyncFailureAlert_(props, 'PERSONAL');
  assert.equal(messages.length, 0);
  values.set('SYNC_ALERT_EMAIL', address);
  ctx.sendSyncFailureAlert_(props, 'PERSONAL');
  assert.deepEqual(messages, [[address, 'Ring Data Sync: sync needs attention',
    'A personal Oura sync could not complete. Open your private spreadsheet and review Sync Runs.']]);
});

test('full history walks each calendar day once despite a bad saved batch size', () => {
  for (const size of ['0', '120', '-1', 'broken', '1.5']) {
    const seen = new Set();
    const w = worker('2026-12-23', (_, first, end) => {
      const start = Date.parse(first), stop = Date.parse(end);
      assert.ok(stop > start && stop - start <= 31 * 86400000);
      for (let t = start; t < stop; t += 86400000) {
        assert.equal(seen.has(t), false);
        seen.add(t);
      }
    });
    w.values.HISTORY_DAYS = size;
    w.run();
    assert.equal(w.values.HISTORY_END, '2015-11-01');
    assert.equal(seen.size, (Date.parse('2026-12-23') - Date.parse('2015-11-01')) / 86400000);
  }
});

test('history planning requires no services and handles the final window and retry', () => {
  const ctx = {};
  for (const file of ['Metrics', 'Code']) {
    vm.runInNewContext(fs.readFileSync('apps-script/' + file + '.gs', 'utf8'), ctx);
  }
  assert.equal(ctx.historyWindow_('2015-11-02', '31').next, '2015-11-01');
  assert.equal(ctx.historyWindow_('2015-11-01', '1'), null);
  assert.equal(ctx.historyRetry_('31', '0', true).days, 15);
  assert.equal(ctx.historyRetry_('1', '1', true).failures, 2);
});
