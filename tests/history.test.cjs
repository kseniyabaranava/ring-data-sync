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
  ctx.sync_ = sync;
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
