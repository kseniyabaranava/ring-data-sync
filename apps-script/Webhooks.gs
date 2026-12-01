// The receiver holds change notifications. Health records are fetched here using the owner's OAuth grant.
function queueRequest_(path, seq) {
  const props = PropertiesService.getScriptProperties();
  const base = props.getProperty('WEBHOOK_RECEIVER_URL') || '';
  const token = props.getProperty('WEBHOOK_QUEUE_TOKEN');
  if (!/^https:\/\/[a-z\d.-]+(?::\d+)?$/i.test(base) || !token) throw new Error('Configure the HTTPS receiver and queue token first.');
  const options = {headers: {Authorization: 'Bearer ' + token}, followRedirects: false, muteHttpExceptions: true};
  if (seq !== undefined) Object.assign(options, {method: 'post', contentType: 'application/json', payload: JSON.stringify({seq})});
  const response = UrlFetchApp.fetch(base + path, options);
  if (response.getResponseCode() !== 200) throw new Error('Webhook queue HTTP ' + response.getResponseCode());
  return JSON.parse(response.getContentText());
}

function enableWebhookSync() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('DATA_MODE') !== 'personal' || !oauthService_().hasAccess()) throw new Error('Complete a personal import first.');
  queueRequest_('/pending');
  enableDailySync();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'processWebhookQueue')) {
      ScriptApp.newTrigger('processWebhookQueue').timeBased().everyMinutes(5).create();
    }
    for (const trigger of ScriptApp.getProjectTriggers()) {
      if (trigger.getHandlerFunction() === 'pollPersonalOura') ScriptApp.deleteTrigger(trigger);
    }
    props.setProperty('PERSONAL_SCHEDULE', 'webhooks');
  } finally { lock.releaseLock(); }
}

function rememberOuraObjects_(ss, data) {
  const tab = ss.getSheetByName('Webhook index') || ss.insertSheet('Webhook index');
  if (!tab.getLastRow()) {
    tab.appendRow(['Collection', 'Object ID', 'Observed date']);
    tab.hideSheet();
  }
  const known = new Set(tab.getDataRange().getDisplayValues().map(row => row.join('|')));
  const additions = [];
  for (const kind of COLLECTIONS) {
    for (const record of data[kind]) {
      const row = [kind, record.id, record.day];
      if (!/^[a-zA-Z0-9_-]{1,128}$/.test(record.id || '') || known.has(row.join('|'))) continue;
      additions.push(row);
      known.add(row.join('|'));
    }
  }
  if (additions.length) {
    const start = tab.getLastRow() + 1;
    const extra = start + additions.length - 1 - tab.getMaxRows();
    if (extra > 0) tab.insertRowsAfter(tab.getMaxRows(), extra);
    tab.getRange(start, 1, additions.length, 3).setNumberFormat('@').setValues(additions);
  }
}

function processWebhookQueue() {
  if (PropertiesService.getScriptProperties().getProperty('DATA_MODE') !== 'personal') return;
  const events = queueRequest_('/pending').events;
  if (!events.length) return;
  const ss = getSpreadsheet_();
  const tab = ss.getSheetByName('Webhook index');
  const index = tab ? tab.getDataRange().getDisplayValues() : [];
  const dates = new Set();
  const unresolved = [];
  const token = oauthService_().getAccessToken();
  for (const {kind, oid, seq} of events) {
    if (!COLLECTIONS.includes(kind) || !/^[a-zA-Z0-9_-]{1,128}$/.test(oid) || !Number.isSafeInteger(seq)) throw new Error('Unexpected queued event.');
    const previous = index.filter(row => row[0] === kind && row[1] === oid).map(row => row[2]);
    for (const date of previous) if (validDay_(date)) dates.add(date);
    const response = UrlFetchApp.fetch(OURA_API + '/usercollection/' + kind + '/' + oid, {
      headers: {Authorization: 'Bearer ' + token, 'User-Agent': USER_AGENT}, followRedirects: false, muteHttpExceptions: true
    });
    if (response.getResponseCode() === 404) {
      if (!previous.length) unresolved.push(seq);
      continue;
    }
    if (response.getResponseCode() !== 200) throw new Error(kind + ' HTTP ' + response.getResponseCode());
    const date = JSON.parse(response.getContentText()).day;
    if (!validDay_(date)) throw new Error('Missing local date in Oura object.');
    dates.add(date);
  }
  for (const date of dates) sync_('personal', date, shiftDay_(date, 1), {first: date, last: date});
  if (unresolved.length) {
    ss.getSheetByName('Sync Runs').appendRow([new Date(), 'personal', '', '', 'REVIEW',
      'Webhook object unavailable before its date was indexed. Reconcile the original date range.']);
    SpreadsheetApp.flush();
  }
  for (const event of events) queueRequest_('/ack', event.seq);
}
