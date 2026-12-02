const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('personal polling replaces legacy schedules once and preserves unrelated triggers', () => {
  const trigger = name => ({getHandlerFunction: () => name});
  let triggers = ['syncRecent', 'checkDailySync', 'processWebhookQueue', 'other'].map(trigger);
  const created = [];
  const ctx = {
    PropertiesService: {getScriptProperties: () => ({getProperty: () => 'personal', setProperty() {}})},
    LockService: {getScriptLock: () => ({waitLock() {}, releaseLock() {}})},
    ScriptApp: {
      getProjectTriggers: () => triggers.slice(),
      newTrigger: name => ({
        timeBased() { return this; },
        everyMinutes(minutes) { created.push(minutes); return this; },
        create() { triggers.push(trigger(name)); }
      }),
      deleteTrigger: item => { triggers = triggers.filter(t => t !== item); }
    }
  };
  vm.runInNewContext(fs.readFileSync('apps-script/Code.gs', 'utf8'), ctx);
  ctx.oauthService_ = () => ({hasAccess: () => true});
  ctx.enablePersonalPolling();
  ctx.enablePersonalPolling();
  assert.deepEqual(created, [30]);
  assert.deepEqual(triggers.map(t => t.getHandlerFunction()), ['other', 'pollPersonalOura']);
});
