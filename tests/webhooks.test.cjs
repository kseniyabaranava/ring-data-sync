const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('refreshes old and corrected dates once, acknowledges only after writes', () => {
  const events = [{kind: 'sleep', oid: 'example', seq: 5}];
  const index = [['sleep', 'example', '2026-01-02']];
  const calls = [];
  const c = {
    PropertiesService: {getScriptProperties: () => ({getProperty: () => 'personal'})},
    getSpreadsheet_: () => ({getSheetByName: () => ({getDataRange: () => ({getDisplayValues: () => index})})}),
    oauthService_: () => ({getAccessToken: () => 'fixture'}),
    UrlFetchApp: {fetch: () => ({getResponseCode: () => 200, getContentText: () => '{"day":"2026-01-03"}'})}
  };
  vm.runInNewContext(['Code','Metrics','Webhooks'].map(f => fs.readFileSync('apps-script/'+f+'.gs','utf8')).join('\n'), c);
  c.getSpreadsheet_ = () => ({getSheetByName: () => ({getDataRange: () => ({getDisplayValues: () => index})})});
  c.oauthService_ = () => ({getAccessToken: () => 'fixture'});
  c.queueRequest_ = (path, seq) => path === '/pending' ? {events} : calls.push(seq);
  c.sync_ = () => { throw Error('Temporary error'); };
  assert.throws(() => c.processWebhookQueue());
  assert.deepEqual(calls, []);
  c.sync_ = (_, start, end, range) => calls.push([start,end,range.first,range.last]);
  c.processWebhookQueue();
  assert.deepEqual(calls, [
    ['2026-01-02','2026-01-03','2026-01-02','2026-01-02'],
    ['2026-01-03','2026-01-04','2026-01-03','2026-01-03'], 5
  ]);
});
