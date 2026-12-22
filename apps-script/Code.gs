const OURA_API = 'https://api.ouraring.com/v2';
const USER_AGENT = 'RingDataSync/0.1';
const COLLECTIONS = ['sleep', 'daily_sleep', 'daily_activity', 'daily_readiness', 'daily_stress'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Wellness Sync')
    .addItem('Run demo', 'runDemo')
    .addItem('Connect personal account', 'connectOura')
    .addItem('Import all available history', 'startPersonalHistory')
    .addItem('Refresh reports and Year tracker', 'refreshSourceReports')
    .addItem('Pause history import', 'pausePersonalHistory')
    .addItem('Sync the last four days', 'syncRecent')
    .addItem('Import mapped archive days', 'importArchiveDays')
    .addItem('Import a date range', 'importRange')
    .addItem('Enable 30-minute personal sync', 'enablePersonalPolling')
    .addItem('Enable daily demo sync', 'enableDemoSchedule')
    .addItem('Stop daily demo sync', 'stopDailyDemoSync')
    .addItem('Disconnect locally', 'disconnectLocal')
    .addToUi();
}

function oauthService_() {
  const config = PropertiesService.getScriptProperties();
  return OAuth2.createService('oura')
    .setAuthorizationBaseUrl('https://cloud.ouraring.com/oauth/authorize')
    .setTokenUrl('https://api.ouraring.com/oauth/token')
    .setClientId(config.getProperty('OURA_CLIENT_ID'))
    .setClientSecret(config.getProperty('OURA_CLIENT_SECRET'))
    .setCallbackFunction('ouraCallback')
    .setScope('daily stress heartrate')
    .setTokenHeaders({'User-Agent': USER_AGENT})
    .setPropertyStore(PropertiesService.getUserProperties())
    .setLock(LockService.getUserLock());
}

function connectOura() {
  getSpreadsheet_();
  const properties = PropertiesService.getScriptProperties();
  if (properties.getProperty('DATA_MODE') === 'sandbox') {
    throw new Error('Use a fresh spreadsheet for personal sync.');
  }
  const redirect = OAuth2.getRedirectUri();
  if (!properties.getProperty('OURA_CLIENT_ID') || !properties.getProperty('OURA_CLIENT_SECRET')) {
    SpreadsheetApp.getUi().alert('Register this redirect URI in Oura and add OURA_CLIENT_ID and OURA_CLIENT_SECRET in Apps Script project settings.\n\n' + redirect);
    return;
  }
  const url = oauthService_().getAuthorizationUrl().replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  SpreadsheetApp.getUi().showModalDialog(
    HtmlService.createHtmlOutput('<p><a target="_blank" rel="noopener" href="' + url + '">Authorize in Oura</a></p>'),
    'Connect your personal account'
  );
}

function ouraCallback(request) {
  const ok = oauthService_().handleCallback(request);
  return HtmlService.createHtmlOutput(ok ? 'Connected. Return to Sheets and choose Sync the last four days.' : 'Access was not granted.');
}

function runDemo() {
  const ss = getSpreadsheet_();
  const today = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  const daily = ss.getSheetByName('Daily');
  const last = daily && daily.getLastRow() > 1 ? daily.getRange(daily.getLastRow(), 1).getDisplayValue() : '';
  const first = validDay_(last) && last <= today ? shiftDay_(last, -3) : shiftDay_(today, -365);
  for (let start = first; start <= today; start = shiftDay_(start, 366)) {
    const end = shiftDay_(start, 366);
    sync_('sandbox', start, end <= today ? end : shiftDay_(today, 1));
  }
}

function syncRecent() {
  sync_('personal');
}

// First customer shipments began in November 2015. Empty months do not end the scan.
const HISTORY_FLOOR = '2015-11-01';

function startPersonalHistory() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('DATA_MODE') === 'sandbox' || !oauthService_().hasAccess()) {
    throw new Error('Connect your personal Oura account in a separate spreadsheet first.');
  }
  const lock = LockService.getDocumentLock();
  lock.waitLock(10000);
  try {
    if (!props.getProperty('HISTORY_END')) {
      const today = Utilities.formatDate(new Date(), getSpreadsheet_().getSpreadsheetTimeZone() || Session.getScriptTimeZone(), 'yyyy-MM-dd');
      props.setProperty('HISTORY_END', shiftDay_(today, 1));
    }
    if (props.getProperty('HISTORY_END') <= HISTORY_FLOOR) return;
    if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'importHistoryBatch')) {
      ScriptApp.newTrigger('importHistoryBatch').timeBased().everyMinutes(5).create();
    }
    props.deleteProperty('HISTORY_FAILURES');
  } finally { lock.releaseLock(); }
  importHistoryBatch();
}

function pausePersonalHistory() {
  for (const trigger of ScriptApp.getProjectTriggers()) {
    if (trigger.getHandlerFunction() === 'importHistoryBatch') ScriptApp.deleteTrigger(trigger);
  }
}

function historyDays_(saved) {
  const size = Number(saved);
  return Number.isInteger(size) && size >= 1 && size <= 31 ? size : 31;
}

function historyWindow_(end, saved) {
  if (!end || end <= HISTORY_FLOOR) return null;
  const candidate = shiftDay_(end, -historyDays_(saved));
  const first = candidate < HISTORY_FLOOR ? HISTORY_FLOOR : candidate;
  return {first, end, next: first};
}

function historyRetry_(saved, failures, pagination) {
  const days = historyDays_(saved);
  if (pagination && days > 1) return {days: Math.floor(days / 2)};
  return {failures: Number(failures || 0) + 1};
}

// Walk backward in bounded date ranges. Save the cursor only after a batch succeeds.
function importHistoryBatch() {
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(1000)) return;
  const props = PropertiesService.getScriptProperties();
  const started = Date.now();
  try {
    let end = props.getProperty('HISTORY_END');
    if (!end) return;
    // Let the report trigger publish queued data before the next historical write.
    while (end > HISTORY_FLOOR && Date.now() - started < 150000 &&
        !props.getProperty('PENDING_CHART_SOURCE')) {
      const plan = historyWindow_(end, props.getProperty('HISTORY_DAYS'));
      if (sync_('personal', plan.first, end, null, true) === false) return;
      props.setProperty('HISTORY_END', plan.next);
      props.deleteProperty('HISTORY_FAILURES');
      props.deleteProperty('SYNC_ALERT_SENT_HISTORY');
      props.deleteProperty('HISTORY_DAYS');
      end = plan.next;
    }
    if (end <= HISTORY_FLOOR) pausePersonalHistory();
  } catch (error) {
    const retry = historyRetry_(props.getProperty('HISTORY_DAYS'),
      props.getProperty('HISTORY_FAILURES'), /pagination limit/i.test(error.message));
    if (retry.days) {
      props.setProperty('HISTORY_DAYS', String(retry.days));
    } else {
      const failures = retry.failures;
      props.setProperty('HISTORY_FAILURES', String(failures));
      if (failures >= 3) {
        sendSyncFailureAlert_(props, 'HISTORY');
        pausePersonalHistory();
      }
    }
    throw error;
  } finally { lock.releaseLock(); }
}

// A manually mapped, values-only archive. Existing API days always take precedence.
function planArchive_(table, saved) {
  const columns = ['day', 'steps', 'activity_score', 'sleep_score', 'readiness_score'];
  if (!table.length || table[0].length !== columns.length ||
      columns.some((name, i) => table[0][i] !== name)) throw Error('Check the archive header.');
  const seen = new Set(saved.map(row => row[0]));
  const rows = [];
  let rejected = 0, skipped = 0;
  for (const [day, ...values] of table.slice(1)) {
    const nums = values.map(value => value === '' ? '' :
      /^\d+$/.test(String(value)) ? Number(value) : NaN);
    if (!validDay_(day) || nums.length !== 4 || nums.every(n => n === '') ||
        nums.some((n, i) => n !== '' && (!Number.isSafeInteger(n) || (i && n > 100)))) {
      rejected++;
      continue;
    }
    if (seen.has(day)) {
      skipped++;
      continue;
    }
    seen.add(day);
    const [steps, activity, sleep, readiness] = nums;
    rows.push([day, '', sleep, steps, activity, readiness, ...Array(12).fill('')]);
  }
  return {rows, skipped, rejected};
}

function importArchiveDays() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const book = getSpreadsheet_();
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty('DATA_MODE') !== 'personal') throw Error('Run a personal sync first.');
    const staging = book.getSheetByName('Archive import');
    const raw = book.getSheetByName(RAW_TAB);
    if (!staging || !raw || !raw.getLastRow()) throw Error('Check the archive and source tabs.');
    const range = staging.getDataRange();
    if (range.getFormulas().some(row => row.some(Boolean))) throw Error('Paste values only.');
    const saved = readSourceRows_(raw);
    if (saved.length !== raw.getLastRow() - 1 || new Set(saved.map(row => row[0])).size !== saved.length) {
      throw Error('Check the saved date keys before importing.');
    }
    const plan = planArchive_(range.getValues(), saved);
    if (plan.rows.length) saveSourceRows_(book, plan.rows, null);
    if (raw.getLastRow() > 1) queueChartBuild_(book, 'raw', true);
    book.toast('Imported ' + plan.rows.length + ', skipped ' + plan.skipped + ', rejected ' + plan.rejected);
  } finally { lock.releaseLock(); }
}

function importRange() {
  const ui = SpreadsheetApp.getUi();
  const answer = ui.prompt('Import a date range', 'Enter two dates in YYYY-MM-DD format, separated by a space. Both dates are included.', ui.ButtonSet.OK_CANCEL);
  if (answer.getSelectedButton() !== ui.Button.OK) return;
  const [first, last, extra] = answer.getResponseText().trim().split(/\s+/);
  if (extra || !validDay_(first) || !validDay_(last) || first > last || last > shiftDay_(first, 30)) {
    throw new Error('Enter a valid range of at most 31 days.');
  }
  sync_('personal', first, shiftDay_(last, 1), {first, last});
}

function pollPersonalOura() {
  if (PropertiesService.getScriptProperties().getProperty('DATA_MODE') === 'personal') syncRecent();
}

function enableDemoSchedule() {
  if (PropertiesService.getScriptProperties().getProperty('DATA_MODE') !== 'sandbox') throw new Error('Run the demo first.');
  enableDailySync();
}

function enablePersonalPolling() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('DATA_MODE') !== 'personal' || !oauthService_().hasAccess()) {
    throw new Error('Connect Oura and run a personal import first.');
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const triggers = ScriptApp.getProjectTriggers();
    const polls = triggers.filter(t => t.getHandlerFunction() === 'pollPersonalOura');
    if (!polls.length) ScriptApp.newTrigger('pollPersonalOura').timeBased().everyMinutes(30).create();
    const old = triggers.filter(t => ['syncRecent', 'checkDailySync', 'processWebhookQueue'].includes(t.getHandlerFunction()));
    for (const trigger of old.concat(polls.slice(1))) ScriptApp.deleteTrigger(trigger);
    props.setProperty('PERSONAL_SCHEDULE', 'poll');
  } finally { lock.releaseLock(); }
}

function enableDailySync() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const mode = PropertiesService.getScriptProperties().getProperty('DATA_MODE');
    if (!['sandbox', 'personal'].includes(mode)) throw new Error('Run the demo or a personal import first.');
    if (mode === 'personal' && !oauthService_().hasAccess()) throw new Error('Connect your Oura account first.');
    const handler = mode === 'sandbox' ? 'runDemo' : 'syncRecent';
    const existing = ScriptApp.getProjectTriggers().map(trigger => trigger.getHandlerFunction());
    const zone = getSpreadsheet_().getSpreadsheetTimeZone();
    for (const [name, hour] of [[handler, 10], ['checkDailySync', 12]]) {
      if (!existing.includes(name)) {
        ScriptApp.newTrigger(name).timeBased().everyDays(1).atHour(hour).inTimezone(zone).create();
      }
    }
  } finally {
    lock.releaseLock();
  }
}

function checkDailySync() {
  const props = PropertiesService.getScriptProperties();
  const mode = props.getProperty('DATA_MODE');
  const today = Utilities.formatDate(new Date(), getSpreadsheet_().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  if (props.getProperty('LAST_REFRESH_' + mode) === today) return;
  if (mode === 'sandbox') runDemo();
  if (mode === 'personal') syncRecent();
}

function stopDailyDemoSync() {
  if (PropertiesService.getScriptProperties().getProperty('DATA_MODE') !== 'sandbox') return;
  for (const trigger of ScriptApp.getProjectTriggers()) {
    if (['runDemo', 'checkDailySync'].includes(trigger.getHandlerFunction())) ScriptApp.deleteTrigger(trigger);
  }
}

function disconnectLocal() {
  pausePersonalHistory();
  for (const trigger of ScriptApp.getProjectTriggers()) {
    if (['syncRecent', 'pollPersonalOura', 'processWebhookQueue'].includes(trigger.getHandlerFunction()) || (trigger.getHandlerFunction() === 'checkDailySync' && PropertiesService.getScriptProperties().getProperty('DATA_MODE') === 'personal')) ScriptApp.deleteTrigger(trigger);
  }
  oauthService_().reset();
  const props = PropertiesService.getScriptProperties();
  props.deleteProperty('OURA_CLIENT_ID');
  props.deleteProperty('OURA_CLIENT_SECRET');
  SpreadsheetApp.getUi().alert('Local sync disabled and credentials cleared. Revoke the grant in Oura to end access there.');
}

function getSpreadsheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Open the bound spreadsheet and connect Oura first.');
  return ss;
}

function fetchOura_(mode, collection, first, end, token) {
  const prefix = mode === 'sandbox' ? '/sandbox' : '';
  const base = OURA_API + prefix + '/usercollection/' + collection + '?start_date=' + first + '&end_date=' + end;
  return fetchPages_(base, token, collection, item => {
    if (!item || !validDay_(item.day)) throw new Error('Invalid Oura day');
    return item.day >= first && item.day < end ? item : null;
  });
}

function fetchHeartRate_(mode, first, end, token, zone) {
  const root = OURA_API + (mode === 'sandbox' ? '/sandbox' : '') + '/usercollection/heartrate';
  const rows = [];
  for (let start = first; start < end; start = shiftDay_(start, 7)) {
    const next = shiftDay_(start, 7);
    const stop = next < end ? next : end;
    const instant = day => encodeURIComponent(Utilities.parseDate(day, zone, 'yyyy-MM-dd').toISOString());
    const from = mode === 'sandbox' ? shiftDay_(start, -1) + 'T00:00:00Z' : instant(start);
    const until = mode === 'sandbox' ? shiftDay_(stop, 1) + 'T00:00:00Z' : instant(stop);
    const base = root + '?start_datetime=' + from + '&end_datetime=' + until;
    const samples = fetchPages_(base, token, 'heartrate', item => {
      const day = Utilities.formatDate(new Date(item.timestamp), zone, 'yyyy-MM-dd');
      return day >= start && day < stop ? {day, bpm:item.bpm, source:item.source} : null;
    });
    rows.push(...samples);
  }
  return rows;
}

function fetchPages_(base, token, collection, select) {
  const options = {headers: {Authorization: 'Bearer ' + token, 'User-Agent': USER_AGENT}, followRedirects: false, muteHttpExceptions: true};
  const items = [];
  const seen = new Set();
  let next = '';
  do {
    const response = UrlFetchApp.fetch(base + (next ? '&next_token=' + encodeURIComponent(next) : ''), options);
    const status = response.getResponseCode();
    if (status !== 200) throw new Error(collection + ' HTTP ' + status);
    const page = JSON.parse(response.getContentText());
    if (!Array.isArray(page.data)) throw new Error(collection + ' returned unexpected data');
    for (const item of page.data) {
      const selected = select(item);
      if (selected) items.push(selected);
    }
    next = page.next_token || '';
    if (next && (seen.has(next) || seen.size >= 24)) throw new Error(collection + ' pagination limit');
    seen.add(next);
  } while (next);
  return items;
}

function sync_(mode, first, end, replaceRange, history) {
  const lock = LockService.getScriptLock();
  if (history) {
    if (!lock.tryLock(1000)) return false;
  } else {
    lock.waitLock(10000);
  }
  try {
    const properties = PropertiesService.getScriptProperties();
    const sheet = getSpreadsheet_();
    const previousMode = properties.getProperty('DATA_MODE');
    if (previousMode && previousMode !== mode) throw new Error('Use a separate spreadsheet for demo and personal data.');
    const log = sheet.getSheetByName('Sync Runs') || sheet.insertSheet('Sync Runs');
    if (!log.getLastRow()) log.appendRow(['Timestamp', 'Mode', 'From', 'Through', 'Status', 'Details']);
    styleHeading_(log, 1, 6, false);
    let detail = 'Unexpected error. Review configuration and try again.';
    try {
      detail = 'Invalid spreadsheet time zone. Open File → Settings and save a valid time zone.';
      const zone = sheet.getSpreadsheetTimeZone();
      if (!zone) throw new Error(detail);
      const today = Utilities.formatDate(new Date(), zone, 'yyyy-MM-dd');
      if (first === undefined && end === undefined) {
        first = shiftDay_(today, -3);
        end = shiftDay_(today, 1);
      }
      let token = 'demo';
      if (mode === 'personal') {
        detail = 'Oura authentication failed. Check your connection.';
        const service = oauthService_();
        if (!service.hasAccess()) throw new Error(detail);
        token = service.getAccessToken();
      }
      const data = {};
      for (const collection of COLLECTIONS) {
        detail = 'Failed while fetching ' + collection;
        data[collection] = fetchOura_(mode, collection, first, end, token);
      }
      detail = 'Failed while fetching heartrate. Check Oura permissions.';
      data.heartrate = fetchHeartRate_(mode, first, end, token, zone);
      const incoming = normalizeOura_(data);
      if (mode === 'sandbox' && !incoming.length) throw new Error('Sandbox returned no records');
      detail = 'Could not update the spreadsheet. Run the same import again.';
      properties.setProperty('DATA_MODE', mode);
      if (mode === 'personal' && properties.getProperty('PERSONAL_SCHEDULE') !== 'poll' && typeof rememberOuraObjects_ === 'function' && properties.getProperty('WEBHOOK_RECEIVER_URL')) rememberOuraObjects_(sheet, data);
      const raw = saveSourceRows_(sheet, incoming, replaceRange);
      const source = reportSource_(mode, raw);
      const currentSource = properties.getProperty('PENDING_CHART_SOURCE') || properties.getProperty('REPORT_SOURCE');
      if (currentSource !== source || !history) {
        buildSourceReports_(sheet, raw, source);
      } else if (incoming.length) {
        // Coalesce history batches and rebuild from the latest raw rows in the report worker.
        queueChartBuild_(sheet, source, true);
      }
      let summary = incoming.length + (incoming.length === 1 ? ' day received' : ' days received');
      if (history) {
        const count = raw.getLastRow() - 1;
        const dates = count > 0 ? raw.getRange(2, 1, count, 1).getValues() : [];
        const earliest = dates.reduce((min, [key]) => validDay_(key) && (!min || key < min) ? key : min, '');
        summary += '. Earliest saved day: ' + (earliest || 'none');
      }
      log.appendRow([new Date(), history ? 'history' : mode, first, shiftDay_(end, -1), 'OK', summary]);
      SpreadsheetApp.flush();
      if (mode === 'personal' && !history) properties.deleteProperty('SYNC_ALERT_SENT_PERSONAL');
      if (first <= shiftDay_(today, -3) && end > today) properties.setProperty('LAST_REFRESH_' + mode, today);
    } catch (error) {
      let message = /^[a-z_]+ (?:HTTP \d{3}|pagination limit)$/.test(error.message) ? error.message : detail;
      if (mode === 'personal' && /^heartrate HTTP (401|403)$/.test(message)) {
        message += '. Reconnect Oura and grant the heartrate permission.';
      }
      log.appendRow([new Date(), mode, first || '', end ? shiftDay_(end, -1) : '', 'ERROR', message]);
      if (mode === 'personal' && !history) sendSyncFailureAlert_(properties, 'PERSONAL');
      throw new Error(message);
    }
  } finally {
    try {
      SpreadsheetApp.flush();
    } finally {
      lock.releaseLock();
    }
  }
}

// Keep alerts opt-in, single-recipient, and free of account data or error payloads.
function sendSyncFailureAlert_(properties, kind) {
  const recipient = (properties.getProperty('SYNC_ALERT_EMAIL') || '').trim();
  const marker = 'SYNC_ALERT_SENT_' + kind;
  if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(recipient) || properties.getProperty(marker)) return;
  try {
    MailApp.sendEmail(recipient, 'Ring Data Sync: sync needs attention',
      'A personal Oura sync could not complete. Open your private spreadsheet and review Sync Runs.');
    properties.setProperty(marker, '1');
  } catch (_) {
    // The original sync error remains the execution failure even if mail is unavailable.
    console.warn('Ring Data Sync could not deliver a sync alert.');
  }
}

function writeGrid_(sheet, header, rows) {
  const oldRows = sheet.getLastRow();
  const grid = [header, ...rows];
  if (sheet.getMaxRows() < grid.length) sheet.insertRowsAfter(sheet.getMaxRows(), grid.length - sheet.getMaxRows());
  sheet.getRange(1, 1, grid.length, 1).setNumberFormat('@');
  if (header[0] === 'Period') sheet.getRange(1, 13, grid.length, 2).setNumberFormat('@');
  sheet.getRange(1, 1, grid.length, header.length).setValues(grid);
  if (oldRows > grid.length) sheet.getRange(grid.length + 1, 1, oldRows - grid.length, header.length).clearContent();
  sheet.getRange(1, 1, 1, header.length).setFontWeight('bold').setBackground('#e4f1ed');
  sheet.setFrozenRows(1);
  if (rows.length) {
    const daily = header[0] === 'Date';
    sheet.getRange(2, 2, rows.length, 1).setNumberFormat('0.0');
    sheet.getRange(2, 3, rows.length, daily ? 8 : 10).setNumberFormat('#,##0');
    sheet.getRange(2, daily ? 13 : 15, rows.length, daily ? 6 : PERIOD_EXTRA.length).setNumberFormat('#,##0');
  }
}

function removeLegacyCalorieColumns_(sheet, headerRow) {
  const width = sheet.getLastColumn();
  if (!width) return;
  const headers = sheet.getRange(headerRow, 1, 1, width).getDisplayValues()[0];
  for (let i = width-1; i >= 0; i--) {
    if (/^(Active kcal|Total burn kcal)( avg)?$/.test(headers[i])) sheet.deleteColumn(i+1);
  }
}

const RAW_TAB = 'Raw Data from Oura';
const SAMPLE_TAB = 'Example data';

function readSourceRows_(tab) {
  return tab && tab.getLastRow() > 1
    ? tab.getRange(2, 1, tab.getLastRow() - 1, 18).getValues().filter(row => validDay_(row[0]))
    : [];
}

function saveSourceRows_(ss, incoming, replaceRange) {
  let tab = ss.getSheetByName(RAW_TAB);
  if (!tab || !tab.getLastRow()) {
    // Migrate the original live store before the Daily calculation sheet is reused.
    const old = ss.getSheetByName('Daily');
    tab = tab || ss.insertSheet(RAW_TAB, 0);
    const previous = readSourceRows_(old);
    writeSourceRows_(tab, previous);
  }
  if (incoming.length || replaceRange) {
    const previous = readSourceRows_(tab).filter(row => !replaceRange || row[0] < replaceRange.first || row[0] > replaceRange.last);
    writeSourceRows_(tab, mergeDaily_(previous, incoming));
  }
  return tab;
}

function writeSourceRows_(tab, rows) {
  const values = [['Date', ...METRICS, ...DAILY_EXTRA], ...rows];
  if (tab.getMaxRows() < values.length) tab.insertRowsAfter(tab.getMaxRows(), values.length - tab.getMaxRows());
  const old = tab.getLastRow();
  tab.getRange('A:A').setNumberFormat('@');
  tab.getRange('K:L').setNumberFormat('@');
  tab.getRange(1,1,values.length,18).setValues(values);
  if (old > values.length) tab.getRange(values.length+1,1,old-values.length,18).clearContent();
  if (!tab.getFrozenRows()) {
    styleHeading_(tab,1,18,false);
    tab.setFrozenRows(1);
    tab.setColumnWidths(1,18,115);
  }
}

function reportSource_(mode, raw) {
  // A legacy manual refresh can have saved rows before DATA_MODE was introduced.
  if (mode && mode !== 'sandbox' && mode !== 'personal') throw Error('Unknown report source');
  return mode !== 'sandbox' && raw.getLastRow() > 1 ? 'raw' : 'example';
}

function refreshSourceReports() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const ss = getSpreadsheet_();
    const props = PropertiesService.getScriptProperties();
    const raw = saveSourceRows_(ss, [], null);
    const source = reportSource_(props.getProperty('DATA_MODE'), raw);
    const target=ss.getSheetByName(source==='example'?SAMPLE_TAB:RAW_TAB);
    const data=ss.getSheetByName('Daily');
    const years=ss.getSheetByName('Year view');
    const day=ss.getSheetByName('Day view');
    if (!props.getProperty('PENDING_HISTORY_REPORTS') && target && data && years && day && readSourceRows_(target).length &&
        JSON.stringify(readSourceRows_(target))===JSON.stringify(readSourceRows_(data)) &&
        years.getRange('A2').getValue()==='Year' && years.getRange('A3').getDisplayValue() && day.getRange('A3').getValue()==='Date') {
      queueChartBuild_(ss,source);
    } else buildSourceReports_(ss,raw,source);
  } finally { lock.releaseLock(); }
  finishSourceCharts();
}

function buildSourceReports_(ss, raw, source, resume = false) {
  if (!resume) queueChartBuild_(ss, source, true);
  const sample = exampleSource_(ss);
  const example = source === 'example';
  const rows = readSourceRows_(example ? sample : raw).sort((a,b) => a[0].localeCompare(b[0]));
  const daily = ss.getSheetByName('Daily') || ss.insertSheet('Daily');
  daily.getRange('K:L').setNumberFormat('@');
  writeGrid_(daily, ['Date', ...METRICS, ...DAILY_EXTRA], rows);
  const aggregates = summarize_(rows);
  const headers = ['Period', ...METRICS, 'Days with any data', ...METRICS.map(name => name + ' days'), 'First observed', 'Last observed', ...PERIOD_EXTRA.map(name => name + ' avg')];
  PERIODS.forEach((name, i) => {
    const tab = ss.getSheetByName(name) || ss.insertSheet(name);
    removeLegacyCalorieColumns_(tab, 1);
    writeGrid_(tab, headers, aggregates[i]);
  });
  updatePeriodViews_(ss, example ? 'example' : 'personal');
  SpreadsheetApp.flush();
  PropertiesService.getScriptProperties().deleteProperty('PENDING_HISTORY_REPORTS');
}

// Keep the existing handler name so installed triggers can finish queued work.
function queueChartBuild_(ss, source, rebuild = false) {
  const props = PropertiesService.getScriptProperties();
  const revision = String(Number(props.getProperty('REPORT_SEQUENCE') || 0) + 1);
  props.setProperties({
    REPORT_SEQUENCE: revision,
    PENDING_CHART_SOURCE: source,
    PENDING_HISTORY_REPORTS: rebuild ? 'true' : ''
  });
  if (!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='finishSourceCharts')) {
    ScriptApp.newTrigger('finishSourceCharts').timeBased().everyMinutes(5).create();
  }
}

function verifyPeriodRows_(ss, rows) {
  const periods = summarize_(rows);
  return PERIODS.every((name, i) => {
    const tab = ss.getSheetByName(name);
    const expected = periods[i];
    if (!tab || !expected.length || tab.getLastRow() !== expected.length + 1) return false;
    const actual = tab.getRange(2, 1, expected.length, expected[0].length).getValues();
    return expected.every((row, r) => row.every((value, c) => {
      const found = actual[r][c];
      return value === found || (Number.isFinite(value) && Number.isFinite(found) &&
        Math.abs(value - found) <= 1e-12 * Math.max(1, Math.abs(value)));
    }));
  });
}

function finishSourceCharts(event) {
  const lock=LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  const props = PropertiesService.getScriptProperties();
  let source;
  try {
    if (event && event.triggerUid && !ScriptApp.getProjectTriggers().some(t =>
      t.getHandlerFunction() === 'finishSourceCharts' && t.getUniqueId() === String(event.triggerUid))) return;
    source = props.getProperty('PENDING_CHART_SOURCE');
    if (!source) return;
    const revision = props.getProperty('REPORT_SEQUENCE') || '0';
    const ss = getSpreadsheet_();
    if (props.getProperty('PENDING_HISTORY_REPORTS')) {
      buildSourceReports_(ss, ss.getSheetByName(RAW_TAB), source, true);
      SpreadsheetApp.flush();
    }
    const rows=readSourceRows_(ss.getSheetByName('Daily'));
    // Check that the calculation sheet matches the selected source before refreshing the tracker.
    const expectedRows=readSourceRows_(ss.getSheetByName(source==='example'?SAMPLE_TAB:RAW_TAB));
    if (!rows.length || JSON.stringify(rows)!==JSON.stringify(expectedRows) || !verifyPeriodRows_(ss, rows)) {
      props.setProperty('PENDING_HISTORY_REPORTS', 'true');
      throw new Error('Report source mismatch');
    }
    writeYearTracker_(ss, source==='example');
    if (revision !== (props.getProperty('REPORT_SEQUENCE') || '0') ||
        source !== props.getProperty('PENDING_CHART_SOURCE')) return;
    finalizeReportPages_(ss,rows,source,revision);
    SpreadsheetApp.flush();
    if (revision !== (props.getProperty('REPORT_SEQUENCE') || '0') ||
        source !== props.getProperty('PENDING_CHART_SOURCE')) return;
    props.setProperties({REPORT_SOURCE: source, REPORT_REVISION: revision});
    props.deleteProperty('PENDING_CHART_SOURCE');
    if (source === 'raw') props.deleteProperty('SYNC_ALERT_SENT_REPORTS');
    for (const t of ScriptApp.getProjectTriggers()) {
      if(t.getHandlerFunction()==='finishSourceCharts') ScriptApp.deleteTrigger(t);
    }
  } catch (error) {
    if (source === 'raw' && props.getProperty('DATA_MODE') === 'personal') sendSyncFailureAlert_(props, 'REPORTS');
    throw error;
  } finally { lock.releaseLock(); }
}

function verifyTracker_(tab, rows, year) {
  const values = tab.getRange('B6:AF65').getValues();
  const byDay = new Map(rows.map(row => [row[0], row]));
  for (const [section, formula] of yearTrackerFormulas_().entries()) {
    if (tab.getRange(6 + section * 16, 2).getFormula() !== formula) return false;
    for (let month = 1; month <= 12; month++) {
      for (let day = 1; day <= 31; day++) {
        const key = year + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
        const row = byDay.get(key);
        const value = values[section * 16 + month - 1][day - 1];
        if (value !== '' && !Number.isFinite(value)) return false;
        if (!row && value !== '') return false;
        if (section < 2 && value !== (row?.[section === 0 ? 2 : 4] ?? '')) return false;
      }
    }
  }
  return true;
}

// The optional example owns only sheets with its generated explanation.
function verifyScoreComparison_(tab, rows) {
  if (!tab || tab.getRange('A2').getDisplayValue() !==
      '0 = usual · ±1 = 5–9 points · ±2 = 10+ points from your previous 28-day median') return;
  const connected = tab.getCharts().some(chart => {
    const ranges = chart.getRanges().filter(r => r.getSheet().getSheetId() === tab.getSheetId());
    const names = ranges.map(r => r.getA1Notation());
    return names.includes('B18:B32') && names.includes('D18:F32');
  });
  if (!connected) throw Error('Score comparison chart ranges need review');
  const dates = tab.getRange('A19:A32').getDisplayValues();
  const scores = tab.getRange('D19:F32').getValues();
  const byDay = new Map(rows.map(row => [row[0], row]));
  for (let i = 0; i < 14; i++) {
    const day = shiftDay_(rows[rows.length - 1][0], i - 13);
    if (dates[i][0] !== day) throw Error('Score comparison date mismatch');
    const history = Array.from({length:28}, (_, j) => byDay.get(shiftDay_(day, -1 - j)));
    for (const [series, column] of [2,4,5].entries()) {
      const current = byDay.get(day)?.[column];
      const prior = history.map(row => row?.[column]).filter(Number.isFinite).sort((a,b) => a-b);
      let expected = '';
      if (Number.isFinite(current) && prior.length >= 14) {
        const mid = Math.floor(prior.length / 2);
        const median = prior.length % 2 ? prior[mid] : (prior[mid-1] + prior[mid]) / 2;
        const delta = current - median;
        expected = Math.sign(delta) * (Math.abs(delta) >= 10 ? 2 : Math.abs(delta) >= 5 ? 1 : 0);
      }
      if (scores[i][series] !== expected) throw Error('Score comparison value mismatch');
    }
  }
}

function finalizeReportPages_(ss,rows,source,revision) {
  const example=source==='example';
  SpreadsheetApp.flush();
  const day = ss.getSheetByName('Day view');
  const tracker = ss.getSheetByName('Year tracker');
  // Use the sheet's YEAR(TODAY()) result, including at a local year boundary.
  const year = tracker.getRange('A1').getDisplayValue().slice(0, 4);
  if (!/^\d{4}$/.test(year) || !verifyTracker_(tracker, rows, year)) throw Error('Tracker readback failed');
  const expected = rows.length && rows[rows.length-1][0];
  if (expected && day.getRange('A4').getDisplayValue() !== expected &&
      day.getRange('A4').getValue() !== expected) throw new Error('Report date check failed');
  const views = periodViews_('TODAY()', example);
  const periods = summarize_(rows);
  const counts = [rows.length, ...periods.map(group => group.length)];
  const firstRows = [4,4,3,3,3];
  views.forEach((view,i) => {
    const {name, headerRow, width} = view;
    const tab = ss.getSheetByName(name);
    const headers = tab.getRange(headerRow, 1, 1, Math.max(width, tab.getLastColumn())).getDisplayValues()[0];
    const expectedHeaders = view.rows[headerRow - 1];
    if (expectedHeaders.some((value, col) => headers[col] !== value) || headers.slice(width).some(Boolean)) {
      throw new Error('Report column check failed: ' + name);
    }
    const keys = tab.getRange(firstRows[i],1,counts[i]+1,1).getDisplayValues().flat().filter(Boolean);
    if (keys.length !== counts[i] || new Set(keys).size !== counts[i] || keys.some(k => k.startsWith('#'))) {
      throw new Error('Report row check failed: ' + name);
    }
  });
  if (day.getFrozenColumns() !== 0) throw new Error('Daily date column must scroll');
  for (const chart of day.getCharts()) {
    if (chart.getOptions().get('title') === 'Daily balance · latest 31 days') day.removeChart(chart);
  }
  for (const name of ['Daily charts per year','Weekly charts per year','Chart data']) {
    const retired = ss.getSheetByName(name);
    if (retired && !retired.isSheetHidden()) retired.hideSheet();
  }
  const blank=ss.getSheetByName('Sheet1');
  if(blank && !blank.getLastRow() && !blank.isSheetHidden())blank.hideSheet();
  verifyScoreComparison_(ss.getSheetByName('Score comparison'), rows);
  const status = ss.getSheetByName('Sync Runs');
  const statusKey = 'REPORT_STATUS_SHEET_' + status.getSheetId();
  if (!PropertiesService.getDocumentProperties().getProperty(statusKey)) {
    // Keep the run log append-only and use separate columns for status.
    status.setColumnWidth(8, 136);
    status.getRange('H1:I1').setValues([['About this workbook','']]);
    styleHeading_(status,1,9,false);
    PropertiesService.getDocumentProperties().setProperty(statusKey,'1');
  }
  const start = ss.getSheetByName('Start here');
  if (start && start.getRange('A1').getValue()==='Ring Data Sync' && !start.isSheetHidden()) start.hideSheet();
  // Remove only the generated legacy sheets with their expected signature.
  for (const [name,signature] of [['Dashboard','Ring Data Sync'],['Daily balance','Daily balance']]) {
    const tab = ss.getSheetByName(name);
    if (tab && tab.getRange('A1').getValue() === signature) ss.deleteSheet(tab);
  }
  for (const [i,name] of [RAW_TAB,SAMPLE_TAB,'Year tracker','Day view','Week view','Month view','Quarter view','Year view','Cycle inputs','Sync Runs'].entries()) {
    const tab=ss.getSheetByName(name);
    if (tab && tab.getIndex() !== i+1) { ss.setActiveSheet(tab); ss.moveActiveSheet(i+1); }
  }
  status.getRange('H2:I5').setValues([
    ['Report source',example ? 'Fictional example' : 'Raw Data from Oura'],
    ['Dates in reports',rows.length],['Last report check',new Date()],
    ['Checked','Revision ' + revision + ' · source, periods and Year tracker']]);
}

// Formula-backed views stay current when the sync replaces the underlying rows.
// Keep the tracker tied to the active report and the spreadsheet's current year.
function yearTrackerFormulas_() {
  const view = "'Day view'!";
  const lookup = column => 'XLOOKUP(dayKey,reportDates,' + view + column + '4:' + column + ',"")';
  const calendar = (value, bindings = '') =>
    '=LET(reportYear,YEAR(TODAY()),reportDates,' + view + 'A4:A,' + bindings +
    'MAKEARRAY(12,31,LAMBDA(mo,dy,LET(dayValue,DATE(reportYear,mo,dy),dayKey,TEXT(dayValue,"yyyy-mm-dd"),' +
    'IF(MONTH(dayValue)<>mo,"",' + value + ')))))';
  const balance = 'LET(st,' + lookup('N') + ',rec,' + lookup('O') +
    ',IF(AND(ISNUMBER(st),ISNUMBER(rec)),IF(ROUND(st,1)=ROUND(rec,1),1,' +
    'IF(st>rec,IFS(st<0.5,1,st<1,2,st<2,3,st<=3,4,TRUE,5),' +
    'IFS(rec<pctLow,4,rec<pctMid,3,TRUE,1))),""))';
  const cutoffs = 'pctLow,IFERROR(PERCENTILE(' + view + 'O4:O,0.1),0),' +
    'pctMid,IFERROR(PERCENTILE(' + view + 'O4:O,0.25),0),';
  return [calendar(lookup('E')), calendar(lookup('D')), calendar(balance, cutoffs), calendar(lookup('S'))];
}

function writeYearTracker_(ss, example) {
  const title = 'Year tracker';
  const existing = ss.getSheetByName(title);
  const tab = existing || ss.insertSheet(title);
  const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const sections = [3, 19, 35, 51];
  const titles = ['Sleep score', 'Activity score', 'Stress vs recovery', 'Cycle calendar'];
  const palette = ['#b7e0b7','#dbedbf','#ffeaa5','#ffc693','#f4adad'];
  const cycleColors = ['#f3c9d6','#d5c9ee','#bfe2dc'];

  if (!existing) {
    if(tab.getMaxColumns()<32)tab.insertColumnsAfter(tab.getMaxColumns(),32-tab.getMaxColumns());
    tab.setHiddenGridlines(true).setFrozenRows(2);
    tab.setColumnWidth(1,63).setColumnWidths(2,31,24).setRowHeights(1,65,24);
    tab.getRange('A1:AF1').merge().setBackground('#1d354a').setFontColor('#ffffff').setFontWeight('bold');
    tab.getRange('A1').setFormula('=YEAR(TODAY())&" · Wellness calendars"');
    tab.getRange('A2:AF2').merge().setBackground('#edf2f6');
    sections.forEach((row,i) => {
      tab.getRange(row,1,1,32).merge().setBackground('#1d354a').setFontColor('#ffffff').setFontWeight('bold');
      tab.getRange(row,1).setValue(titles[i]);
      tab.getRange(row+2,1,1,32).setValues([['Month',...Array.from({length:31},(_,day)=>day+1)]])
        .setBackground('#edf2f6').setFontWeight('bold').setHorizontalAlignment('center');
      tab.getRange(row+3,1,12,1).setValues(monthNames.map(month=>[month])).setBackground('#edf2f6');
      tab.getRange(row+3,2,12,31).setNumberFormat(';;;')
        .setBorder(true,true,true,true,true,true,'#ffffff',SpreadsheetApp.BorderStyle.SOLID);
      if (i<2) {
        ['85+','80–84','70–79','60–69','Below 60','Missing'].forEach((label,j) => {
          tab.getRange(row+1,j*5+1,1,5).merge().setValue(label).setHorizontalAlignment('center')
            .setBackground(palette[j] || '#e6e9ed');
        });
      } else {
        tab.getRange(row+1,1,1,32).merge().setValue(i===2
          ? 'Equal · green. Otherwise the color represents the larger metric.'
          : 'A change of color marks the start of a new cycle.');
      }
      if(i<3)tab.setRowHeight(row+15,9);
    });
  }

  const cycleSource = example ? "'Example data'!T2:T" : "'Cycle inputs'!A2:A";
  const hint = example ? 'No confirmed example starts.' : 'Enter confirmed start dates in Cycle inputs, column A.';
  const legend = '=IF(COUNT(' + cycleSource + ')=0,"' + hint + '","A change of color marks the start of a new cycle.")';
  const legendCell = tab.getRange('A52');
  const previous = legendCell.getFormula();
  const owned = previous ? previous.startsWith("=IF(COUNT('") && previous.endsWith('marks the start of a new cycle.")')
    : ['', 'A change of color marks the start of a new cycle.'].includes(legendCell.getValue());
  if (owned && previous !== legend) legendCell.setFormula(legend);

  tab.getRange('A2').setValue(example ? 'Fictional data · filled days in the current year' : 'Oura data · filled days in the current year');
  yearTrackerFormulas_().forEach((formula,i) => {
    const anchor = tab.getRange(sections[i]+3,2);
    if (anchor.getFormula() !== formula) anchor.setFormula(formula);
  });

  // Replace only generated tracker rules so owner-defined rules and styling survive a refresh.
  const markers = ['RDS_TRACKER_SCORE','RDS_TRACKER_BALANCE','RDS_TRACKER_CYCLE'];
  const rules = tab.getConditionalFormatRules().filter(rule => {
    const condition = rule.getBooleanCondition();
    return !condition || !condition.getCriteriaValues().some(value => markers.some(marker => String(value).includes(marker)));
  });
  const add = (row, condition, color) => rules.push(SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied(condition).setBackground(color).setRanges([tab.getRange(row,2,12,31)]).build());
  for (const row of [6,22]) {
    const cell = 'B' + row;
    const thresholds = [cell+'>=85',cell+'>=80,'+cell+'<85',cell+'>=70,'+cell+'<80',cell+'>=60,'+cell+'<70',cell+'<60'];
    thresholds.forEach((threshold,i) =>
      add(row,'=AND(ISNUMBER('+cell+'),'+threshold+',N("RDS_TRACKER_SCORE")=0)',palette[i]));
  }
  palette.forEach((color,i) => add(38,'=AND(ISNUMBER(B38),B38='+(i+1)+',N("RDS_TRACKER_BALANCE")=0)',color));
  const starts = example ? "'" + SAMPLE_TAB + "'!T2:T" : "'Cycle inputs'!A2:A";
  const dates = 'INDIRECT("' + starts + '")';
  const date = 'DATE(YEAR(TODAY()),ROW()-53,COLUMN()-1)';
  const count = 'COUNTUNIQUEIFS(' + dates + ',' + dates + ',">0",' + dates + ',"<="&' + date + ')';
  cycleColors.forEach((color,i) => add(54,'=AND(ISNUMBER(B54),MOD(' + count +
    '-1,3)=' + i + ',N("RDS_TRACKER_CYCLE")=0)',color));
  tab.setConditionalFormatRules(rules);
}

function cycleAverageFormula_(quarterly, firstRow, starts) {
  const period = quarterly ? 'YEAR(lastDay)&"-Q"&ROUNDUP(MONTH(lastDay)/3)' : 'TO_TEXT(YEAR(lastDay))';
  return '=IFERROR(LET(dates,SORT(UNIQUE(FILTER(' + starts + ',ISNUMBER(' + starts + ')))),'
    + 'idx,SEQUENCE(ROWS(dates)-1),lengths,MAP(idx,LAMBDA(i,INDEX(dates,i+1)-INDEX(dates,i))),'
    + 'periods,MAP(idx,LAMBDA(i,LET(lastDay,INDEX(dates,i+1)-1,' + period + '))),'
    + 'MAP(A' + firstRow + ':A,LAMBDA(p,IF(p="","",IFERROR(AVERAGE(FILTER(lengths,periods=TO_TEXT(p))),""))))),"")';
}

function periodViews_(anchor, example = false) {
  const starts = example ? "'" + SAMPLE_TAB + "'!T2:T" : "'Cycle inputs'!A2:A";
  const columns = ['Sleep (h)', 'Sleep score', 'Steps', 'Activity score', 'Readiness'];
  return ['Daily', ...PERIODS].map(source => {
    const daily = source === 'Daily';
    const weekly = source === 'Weekly';
    const key = {Daily:'Date', Weekly:'Week', Monthly:'Month', Quarterly:'Quarter', Yearly:'Year'}[source];
    const headers = [key, ...columns.map(name => daily ? name : name + ' avg')];
    if (!daily) headers.push('Days with data', ...columns.map(name => name + ' days'), 'First observed', 'Last observed');
    headers.push(...(daily ? [...DAILY_EXTRA, 'Cycle day'] : PERIOD_EXTRA.map(name => name + ' avg')));
    const headerRow = daily ? 3 : 2;
    const rows = daily ? [['Daily observations'], ['']] : [[]];
    rows.push(headers);
    const dateValues = 'ARRAYFORMULA(IFERROR(DATEVALUE(Daily!A2:A),0))';
    if (weekly) {
      const start = anchor + '-6';
      const keep = dateValues + '>=' + start + ',' + dateValues + '<=' + anchor;
      const average = col => '=IFERROR(AVERAGE(FILTER(Daily!' + col + '2:' + col + ',' + keep + '))' + ('JMN'.includes(col) ? '/60' : '') + ',"")';
      const rolling = ['Last 7 days', ...'BCDEF'.split('').map(average)];
      'GHIJMNROPQ'.split('').forEach((col, i) => { rolling[14 + i] = average(col); });
      rows.push(rolling);
    }
    const a = source + '!A2:A';
    let label = a;
    if (weekly) label = 'IF(' + a + '=TEXT(' + anchor + '-WEEKDAY(' + anchor + ',2)+1,"yyyy-mm-dd"),"Current week",TEXT(DATEVALUE(' + a + '),"dd mmm")&"–"&TEXT(DATEVALUE(' + a + ')+6,"dd mmm yyyy"))';
    if (source === 'Monthly') label = 'IF(' + a + '=TEXT(' + anchor + ',"yyyy-mm"),"Current month",TEXT(DATEVALUE(' + a + '&"-01"),"mmm yyyy"))';
    // Indexes refer to the source headers above. Keep the storage schema stable.
    const order = daily ? [0,3,17,4,2,1,9,8,7,6,10,11,5,12,13,14,15,16,18]
      : [0,3,20,4,2,1,17,16,15,14,5,18,19,21,22,23];
    rows[headerRow-1] = order.map(i => headers[i]
      .replace(/^(Deep sleep|Stress|Recovery) \(min\)/, '$1 (h)')
      .replace(/^Readiness/, 'Readiness score'));
    const sections = [[1,3,'Activity'], [4,daily ? 8 : 6,'Sleep'],
      [daily ? 12 : 10,6,'Recovery and daytime heart rate']];
    const band = Array(order.length).fill('');
    if (weekly) band[0] = 'Week';
    for (const [start,,title] of sections) band[start] = title;
    if (daily) band[18] = 'Cycle';
    rows[headerRow-2] = band;
    if (weekly) rows[headerRow] = order.map(i => rows[headerRow][i]);
    const cycle = "MAP(" + a + ",LAMBDA(d,IF(d=\"\",\"\",IFERROR(LET(n,IF(ISNUMBER(d),d,DATEVALUE(d)),starts," + starts + ",n-MAX(FILTER(starts,ISNUMBER(starts),starts<=n))+1),\"\"))))";
    const duration = range => 'IF(ISNUMBER(' + range + '),' + range + '/60,"")';
    const sourceColumns = daily
      ? 'Daily!B2:I,' + duration('Daily!J2:J') + ',Daily!K2:L,' + duration('Daily!M2:N') + ',Daily!O2:R,' + cycle
      : source + '!B2:Q,' + duration(source + '!R2:T') + ',' + source + '!U2:X';
    if (weekly) {
      // Each metric spills down its own column so moving it cannot block other metrics.
      rows.push(order.map(i => {
        if (i === 0) return '=ARRAYFORMULA(FILTER(' + label + ',' + a + '<>""))';
        const col = String.fromCharCode(65 + i);
        const range = 'Weekly!' + col + '2:' + col;
        return '=FILTER(' + ([17,18,19].includes(i) ? duration(range) : range) + ',' + a + '<>"")';
      }));
    } else {
      rows.push(['=IFERROR(ARRAYFORMULA(CHOOSECOLS(SORT(FILTER({' + a + ',' + label + ',' + sourceColumns + '},' + a + '<>""),1,FALSE),' + order.map(i=>i+2).join(',') + ')),"")']);
    }
    if (source === 'Quarterly' || source === 'Yearly') {
      rows[headerRow-2].push('Cycle');
      rows[headerRow-1].push('Avg cycle length (days)');
      // The period data spills from A. The independent cycle formula belongs in the next column.
    }
    const cycleAverage = source === 'Quarterly' || source === 'Yearly'
      ? cycleAverageFormula_(source === 'Quarterly', headerRow+1, starts) : null;
    return {cycleAverage, name:(daily ? 'Day' : key) + ' view', rows, order, sections, headerRow, width:rows[headerRow-1].length};

  });
}

function updatePeriodViews_(ss, mode) {
  const anchor = mode !== 'personal' ? 'MAX(ARRAYFORMULA(IFERROR(DATEVALUE(Daily!A2:A),0)))' : 'TODAY()';
  if (!ss.getSheetByName('Cycle inputs')) {
    const input = ss.insertSheet('Cycle inputs');
    input.getRange('A1').setValue('Cycle start date');
    input.getRange('B1').setValue(mode === 'sandbox' ? 'Fictional demo dates' : 'Optional: enter the first day of each cycle');
    input.getRange('A2:A').setNumberFormat('yyyy-mm-dd');
  }
  if (mode === 'sandbox') {
    const input = ss.getSheetByName('Cycle inputs');
    const daily = ss.getSheetByName('Daily');
    const last = daily.getRange(daily.getLastRow(), 1).getDisplayValue();
    if (input.getRange('B1').getValue() === 'Fictional demo dates' && validDay_(last)) {
      const first = daily.getRange(2, 1).getDisplayValue();
      const epoch = Date.parse('1899-12-30T00:00:00Z');
      const serial = key => (Date.parse(key + 'T00:00:00Z') - epoch) / 86400000;
      let next = 45294 + 28 * Math.max(0, Math.ceil((serial(first)-45294)/28));
      const count = input.getLastRow()-1;
      const starts = count ? input.getRange(2, 1, count, 1).getDisplayValues() : [];
      if (starts.every(([value], i) => validDay_(value) && serial(value) === next + 28*i)) {
        next += count * 28;
        const added = [];
        for (; next <= serial(last); next += 28) added.push([next]);
        if (added.length) input.getRange(count+2, 1, added.length, 1).setValues(added);
      }
    }
  }
  for (const [index, view] of periodViews_(anchor, mode === 'example').entries()) {
    const tab = ss.getSheetByName(view.name) || ss.insertSheet(view.name, index + 1);
    if (index === 0 && tab.getRange('A2').getValue() === 'Date') tab.insertRowsBefore(1,1);
    if (index === 0 && tab.getRange('A4').getValue() === 'Date' && tab.getRange(2,1,1,view.width).isBlank()) {
      // The retired chart occupied a dedicated blank row in generated workbooks.
      tab.deleteRow(2);
    }
    if (index === 0) view.rows[0] = [mode === 'example' ? 'Daily observations · fictional example' : 'Daily observations · Oura'];
    // Remove the old intro only when both generated rows are present.
    if (index >= 2 && /^(MONTHLY|QUARTERLY|YEARLY) ANALYSIS$/.test(tab.getRange('A1').getValue()) &&
        String(tab.getRange('A2').getValue()).startsWith('Oura observations')) {
      tab.deleteRows(1, 2);
    }
    removeLegacyCalorieColumns_(tab, view.headerRow);
    const sourceTab = ss.getSheetByName(['Daily', ...PERIODS][index]);
    const needed = sourceTab.getLastRow() + view.rows.length;
    if (tab.getMaxRows() < needed) tab.insertRowsAfter(tab.getMaxRows(), needed - tab.getMaxRows());
    if (index === 0 && tab.getRange('O2').getFormula().startsWith('=MAP(')) tab.getRange('O2').clearContent();
    if (index > 0 && tab.getLastColumn() > view.width) {
      tab.getRange(1, view.width+1, view.headerRow + (index === 1 ? 1 : 0), 20-view.width).clear();
    }
    if (index === 0 && tab.getRange('A1').getValue() === 'Date') tab.insertRowBefore(1);
    const sectionRow = view.headerRow - 1;
    tab.getRange(sectionRow, 1, 1, view.width).getMergedRanges().forEach(range => range.breakApart());
    if (view.cycleAverage && tab.getRange('N5').getFormula() === view.cycleAverage) tab.getRange('N5').clearContent();
    view.rows.forEach((row,i) => tab.getRange(i+1,1,1,row.length).setValues([row]));
    if (view.cycleAverage) {
      tab.getRange(view.headerRow+1, view.width).setFormula(view.cycleAverage);
      tab.getRange(view.headerRow+1, view.width, tab.getMaxRows()-view.headerRow, 1).setNumberFormat('0.0');
    }
    initializePeriodLayout_(tab, view, index);
    if (index === 0) setDailyCycleShading_(tab, view.headerRow+1, mode === 'example');
    styleHeading_(tab, sectionRow, view.width, false, true);
    for (const [start, width] of view.sections) {
      tab.getRange(sectionRow, start+1, 1, width).merge().setHorizontalAlignment('center');
    }
    const dataSheet = ss.getSheetByName(['Daily', ...PERIODS][index]);
    if (!dataSheet.isSheetHidden()) dataSheet.hideSheet();
  }
}

// Apply the template once so subsequent imports preserve owner-adjusted dimensions.
function initializePeriodLayout_(tab, view, index) {
  const key = 'REPORT_LAYOUT_V3_' + tab.getSheetId();
  const settings = PropertiesService.getDocumentProperties();
  if (settings.getProperty(key)) return;
  applyPeriodStyle_(tab, view, index);
  tab.setColumnWidth(1, [84, 150, 106, 64, 48][index]);
  tab.setColumnWidths(2, view.width - 1, 48);
  tab.setRowHeightsForced(view.headerRow, 1, 176);
  tab.setRowHeight(view.headerRow - 1, index === 0 ? 24 : 32);
  if (index === 0) {
    tab.getRange(1,1,1,view.width).merge().setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
    tab.setRowHeight(1, 32);
  }
  settings.setProperty(key, '1');
}

function applyPeriodStyle_(tab, view, index) {
  const layout = PERIOD_LAYOUTS[index];
  tab.setFrozenRows(index === 0 ? 1 : view.headerRow);
  tab.setFrozenColumns(index === 0 ? 0 : layout.frozen);
  tab.setHiddenGridlines(false);

  (index === 0 ? [layout.rows[0], layout.rows[0], ...layout.rows] : index >= 2 ? layout.rows.filter((_, row) => row !== 1 && row !== 2) : layout.rows).forEach((columns, row) => {
    const height = row === view.headerRow ? tab.getMaxRows() - row : 1;
    view.order.forEach((source, column) => {
      const styleIndex = columns[source] ?? (row < view.headerRow ? 1 : 4);
      const style = PERIOD_CELL_STYLES[styleIndex];
      tab.getRange(row + 1, column + 1, height, 1)
        .setBackground(style.bg).setFontColor(style.fg).setFontFamily('Arial')
        .setFontSize(style.size).setFontWeight(style.bold ? 'bold' : 'normal')
        .setFontStyle(style.italic ? 'italic' : 'normal')
        .setHorizontalAlignment(style.align === 'normal' ? null : style.align)
        .setWrapStrategy(SpreadsheetApp.WrapStrategy[style.wrap === 'OVERFLOW_CELL' ? 'OVERFLOW' : style.wrap])
        .setNumberFormat(row === view.headerRow ? viewNumberFormat_(source, index, style.number) : style.number);
    });
  });
  if (view.headerRow > 1) styleHeading_(tab, 1, view.width, false);
  styleHeading_(tab, view.headerRow, view.width, true);
  const rules = layout.rules.filter(([, formula]) => !formula.includes('$J') || view.order.includes(9)).map(([column, formula, color]) =>
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(viewRule_(index === 0 ? formula.replace(/(\$[A-Z])2/g, (_, col) => col + (view.headerRow+1)) : index >= 2 ? formula.replace(/(\$[A-Z])5\b/g, (_, col) => col + '3') : formula, view.order))
      .setBackground(color)
      .setRanges([tab.getRange(view.headerRow+1, view.order.indexOf(column)+1, tab.getMaxRows()-view.headerRow, 1)])
      .build());
  const column = view.order.indexOf(index === 0 ? 12 : 18) + 1;
  for (const [formula, color] of stressRules_(column, view.headerRow + 1)) {
    rules.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(formula)
      .setBackground(color).setRanges([tab.getRange(view.headerRow+1, column, tab.getMaxRows()-view.headerRow, 1)]).build());
  }
  if (index === 0) {
    for (const i of HR_METRICS.keys()) {
      const col = view.order.indexOf(14 + i) + 1;
      const body = tab.getRange(view.headerRow + 1, col, tab.getMaxRows()-view.headerRow, 1);
      for (const [formula, color] of heartRateRules_(col, view.headerRow + 1)) {
        rules.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(formula)
          .setBackground(color).setRanges([body]).build());
      }
    }
  }
  view.rows[view.headerRow-1].forEach((header, i) => {
    if (index === 0 && HR_METRICS.includes(header)) return;
    for (const [formula, color] of metricBands_(header, i+1, view.headerRow+1)) {
      rules.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(formula)
        .setBackground(color).setRanges([tab.getRange(view.headerRow+1, i+1, tab.getMaxRows()-view.headerRow, 1)]).build());
    }
  });
  tab.setConditionalFormatRules(rules.map(rule => rule.copy().setRanges(rule.getRanges().map(range => {
    const col = String.fromCharCode(64 + range.getColumn());
    return tab.getRange(col + range.getRow() + ':' + col);
  })).build()));
}

function setDailyCycleShading_(tab, first, example) {
  const marker = 'RDS_DAILY_CYCLE';
  const starts = example ? "'" + SAMPLE_TAB + "'!T2:T" : "'Cycle inputs'!A2:A";
  const rules = tab.getConditionalFormatRules().filter(rule => {
    const condition = rule.getBooleanCondition();
    return !condition || !condition.getCriteriaValues().some(value => String(value).includes(marker));
  });
  const date = 'IF(ISNUMBER($A'+first+'),$A'+first+',DATEVALUE($A'+first+'))';
  const day = '$S'+first;
  const count = 'COUNTIFS(INDIRECT("'+starts+'"),">"&'+date+
    ',INDIRECT("'+starts+'"),"<="&('+date+'+5))';
  const range = tab.getRange(first,1,tab.getMaxRows()-first+1,19);
  for (const [condition,color] of [
    ['AND(ISNUMBER('+day+'),'+day+'>=1,'+day+'<=5)', '#fce6e9'],
    ['IFERROR(AND(ISNUMBER('+day+'),'+day+'>5,'+count+'>0),FALSE)', '#ede7f7'],
  ]) {
    rules.push(SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=AND('+condition+',N("'+marker+'")=0)')
      .setBackground(color).setRanges([range]).build());
  }
  tab.setConditionalFormatRules(rules);
}

function metricBands_(header, column, row) {
  const name = header.replace(/ avg$/, '');
  if (!['Daytime min HR (bpm)', 'Daytime avg HR (bpm)', 'Daytime max HR (bpm)', 'Total burn (kcal)', 'Deep sleep (h)', 'Recovery (h)', 'Sleep HRV (ms)', 'Lowest sleep HR (bpm)', 'Avg sleep HR (bpm)'].includes(name)) return [];
  const letter = '$' + String.fromCharCode(64 + column);
  const cell = letter + row;
  const range = letter + '$' + row + ':' + letter;
  const lower = p => cell + '<PERCENTILE(' + range + ',' + p + ')';
  const upper = p => cell + '>PERCENTILE(' + range + ',' + p + ')';
  const sleepOrRecovery = name === 'Deep sleep (h)' || name === 'Recovery (h)';
  const rare = sleepOrRecovery ? lower(0.1) : 'OR(' + lower(0.1) + ',' + upper(0.9) + ')';
  const unusual = sleepOrRecovery ? lower(0.25) : 'OR(' + lower(0.25) + ',' + upper(0.75) + ')';
  return ['#b7e0b7','#ffeaa5','#ffc693'].map((color, i) => [
    '=IFERROR(AND(ISNUMBER(' + cell + '),COUNT(' + range + ')>=4,IF(' + rare + ',3,IF(' + unusual + ',2,1))=' + (i+1) + '),FALSE)', color]);
}

function heartRateRules_(column, row) {
  const col = '$' + String.fromCharCode(64 + column);
  const current = col + row;
  const history = col + (row+1) + ':' + col + (row+28);
  const outside = (lo, hi) => 'OR(' + current + '<PERCENTILE(' + history + ',' + lo + '),' +
    current + '>PERCENTILE(' + history + ',' + hi + '))';
  const band = 'IF(' + outside(0.1, 0.9) + ',3,IF(' + outside(0.25, 0.75) + ',2,1))';
  return ['#b7e0b7', '#ffeaa5', '#ffc693'].map((color, i) => [
    '=IFERROR(AND(ISNUMBER(' + current + '),COUNT(' + history + ')>=14,' + band + '=' + (i+1) + '),FALSE)', color
  ]);
}

function stressRules_(column, row) {
  const cell = '$' + String.fromCharCode(64 + column) + row;
  return [
    [cell + '<30/60', '#b7e0b7'],
    [cell + '>=30/60,' + cell + '<60/60', '#dbedbf'],
    [cell + '>=60/60,' + cell + '<120/60', '#ffeaa5'],
    [cell + '>=120/60,' + cell + '<=180/60', '#ffc693'],
    [cell + '>180/60', '#f4adad'],
  ].map(([condition, color]) => ['=AND(ISNUMBER(' + cell + '),' + condition + ')', color]);
}

function viewNumberFormat_(source, index, fallback) {
  if ((index === 0 ? [12,13] : [18,19]).includes(source)) return '0.0';
  if (index === 0 && [10,11].includes(source)) return 'hh:mm';
  if (index === 0 && source === 18) return '0';
  if (index > 0 && [12,13].includes(source)) return 'yyyy-mm-dd';
  if (source === 0) return fallback;
  return source === 1 || source === (index === 0 ? 9 : 17) ? '0.0' : '#,##0';
}

function viewRule_(formula, order) {
  return formula.replace(/\$([A-Z])(?=\d)/g, (_, letter) =>
    '$' + String.fromCharCode(65 + order.indexOf(letter.charCodeAt(0) - 65)));
}

// Styles and metric-specific thresholds for the period reports.
const PERIOD_CELL_STYLES = [
  {"bg":"#1e3851","fg":"#ffffff","size":10,"bold":true,"italic":false,"align":"right","wrap":"WRAP","number":"@"},
  {"bg":"#1e3851","fg":"#ffffff","size":10,"bold":true,"italic":false,"align":"left","wrap":"WRAP","number":"@"},
  {"bg":"#ffffff","fg":"#000000","size":10,"bold":false,"italic":false,"align":"normal","wrap":"OVERFLOW_CELL","number":"@"},
  {"bg":"#ffffff","fg":"#000000","size":10,"bold":false,"italic":false,"align":"normal","wrap":"OVERFLOW_CELL","number":"0.0"},
  {"bg":"#ffffff","fg":"#000000","size":10,"bold":false,"italic":false,"align":"normal","wrap":"OVERFLOW_CELL","number":"0"},
  {"bg":"#ffffff","fg":"#000000","size":10,"bold":false,"italic":false,"align":"normal","wrap":"WRAP","number":"#,##0"},
  {"bg":"#1e3851","fg":"#ffffff","size":10,"bold":true,"italic":false,"align":"left","wrap":"OVERFLOW_CELL","number":"@"},
  {"bg":"#1e3851","fg":"#ffffff","size":10,"bold":true,"italic":false,"align":"center","wrap":"OVERFLOW_CELL","number":"@"},
  {"bg":"#ffffff","fg":"#000000","size":10,"bold":false,"italic":false,"align":"normal","wrap":"OVERFLOW_CELL","number":"#,##0"},
  {"bg":"#ffffff","fg":"#000000","size":14,"bold":true,"italic":false,"align":"normal","wrap":"OVERFLOW_CELL","number":"@"},
  {"bg":"#ffffff","fg":"#000000","size":10,"bold":false,"italic":true,"align":"normal","wrap":"OVERFLOW_CELL","number":"@"},
  {"bg":"#ffffff","fg":"#000000","size":10,"bold":true,"italic":false,"align":"normal","wrap":"WRAP","number":"@"},
];
const PERIOD_LAYOUTS = [
  {frozen: 1, rows: [[0,1,1,1,1,1],[2,3,4,5,4,4]], rules: [
    [1,"=AND(ISNUMBER($B2),$B2>=7,$B2<=9)","#b7e0b7"],
    [1,"=AND(ISNUMBER($B2),OR(AND($B2>=6,$B2<7),AND($B2>9,$B2<=10)))","#ffeaa5"],
    [1,"=AND(ISNUMBER($B2),OR(AND($B2>=5,$B2<6),$B2>10))","#ffc693"],
    [1,"=AND(ISNUMBER($B2),$B2<5)","#f4adad"],
    [2,"=AND(ISNUMBER($C2),$C2>=85)","#b7e0b7"],
    [2,"=AND(ISNUMBER($C2),$C2>=80,$C2<85)","#dbedbf"],
    [2,"=AND(ISNUMBER($C2),$C2>=70,$C2<80)","#ffeaa5"],
    [2,"=AND(ISNUMBER($C2),$C2>=60,$C2<70)","#ffc693"],
    [2,"=AND(ISNUMBER($C2),$C2<60)","#f4adad"],
    [3,"=AND(ISNUMBER($D2),$D2=0)","#eaeaea"],
    [3,"=AND(ISNUMBER($D2),$D2>0,$D2<3000)","#f4adad"],
    [3,"=AND(ISNUMBER($D2),$D2>=3000,$D2<5000)","#ffc693"],
    [3,"=AND(ISNUMBER($D2),$D2>=5000,$D2<7000)","#ffeaa5"],
    [3,"=AND(ISNUMBER($D2),$D2>=7000,$D2<10000)","#dbedbf"],
    [3,"=AND(ISNUMBER($D2),$D2>=10000)","#b7e0b7"],
    [4,"=AND(ISNUMBER($E2),$E2<60)","#f4adad"],
    [4,"=AND(ISNUMBER($E2),$E2>=60,$E2<70)","#ffc693"],
    [4,"=AND(ISNUMBER($E2),$E2>=70,$E2<80)","#ffeaa5"],
    [4,"=AND(ISNUMBER($E2),$E2>=80,$E2<85)","#dbedbf"],
    [4,"=AND(ISNUMBER($E2),$E2>=85)","#b7e0b7"],
    [5,"=AND(ISNUMBER($F2),$F2<60)","#f4adad"],
    [5,"=AND(ISNUMBER($F2),$F2>=60,$F2<70)","#ffc693"],
    [5,"=AND(ISNUMBER($F2),$F2>=70,$F2<80)","#ffeaa5"],
    [5,"=AND(ISNUMBER($F2),$F2>=80,$F2<85)","#dbedbf"],
    [5,"=AND(ISNUMBER($F2),$F2>=85)","#b7e0b7"],
  ]},
  {frozen: 0, rows: [[6,7,7,7,7,7,6,6,6,6,6,6,6,6],[1,1,1,1,1,1,1,1,1,1,1,1,1,1],[2,3,4,8,4,4,4,4,4,4,4,4,2,2]], rules: [
    [1,"=AND(ISNUMBER($B3),$B3<5)","#f4adad"],
    [1,"=AND(ISNUMBER($B3),OR(AND($B3>=5,$B3<6),$B3>10))","#ffc693"],
    [1,"=AND(ISNUMBER($B3),OR(AND($B3>=6,$B3<7),AND($B3>9,$B3<=10)))","#ffeaa5"],
    [1,"=AND(ISNUMBER($B3),$B3>=7,$B3<=9)","#b7e0b7"],
    [2,"=AND(ISNUMBER($C3),$C3<60)","#f4adad"],
    [2,"=AND(ISNUMBER($C3),$C3>=60,$C3<70)","#ffc693"],
    [2,"=AND(ISNUMBER($C3),$C3>=70,$C3<80)","#ffeaa5"],
    [2,"=AND(ISNUMBER($C3),$C3>=80,$C3<85)","#dbedbf"],
    [2,"=AND(ISNUMBER($C3),$C3>=85)","#b7e0b7"],
    [3,"=AND(ISNUMBER($D3),$G3>0,$J3/$G3<0.6)","#eaeaea"],
    [3,"=AND(ISNUMBER($D3),$D3>=10000)","#b7e0b7"],
    [3,"=AND(ISNUMBER($D3),$D3>=7000,$D3<10000)","#dbedbf"],
    [3,"=AND(ISNUMBER($D3),$D3>=5000,$D3<7000)","#ffeaa5"],
    [3,"=AND(ISNUMBER($D3),$D3>=3000,$D3<5000)","#ffc693"],
    [3,"=AND(ISNUMBER($D3),$D3<3000)","#f4adad"],
    [4,"=AND(ISNUMBER($E3),$E3<60)","#f4adad"],
    [4,"=AND(ISNUMBER($E3),$E3>=60,$E3<70)","#ffc693"],
    [4,"=AND(ISNUMBER($E3),$E3>=70,$E3<80)","#ffeaa5"],
    [4,"=AND(ISNUMBER($E3),$E3>=80,$E3<85)","#dbedbf"],
    [4,"=AND(ISNUMBER($E3),$E3>=85)","#b7e0b7"],
    [5,"=AND(ISNUMBER($F3),$F3<60)","#f4adad"],
    [5,"=AND(ISNUMBER($F3),$F3>=60,$F3<70)","#ffc693"],
    [5,"=AND(ISNUMBER($F3),$F3>=70,$F3<80)","#ffeaa5"],
    [5,"=AND(ISNUMBER($F3),$F3>=80,$F3<85)","#dbedbf"],
    [5,"=AND(ISNUMBER($F3),$F3>=85)","#b7e0b7"],
  ]},
  {frozen: 0, rows: [[6,7,7,7,7,7,6,6,6,6,6,6,6,6],[2,2,2,2,2,2,2,2,2,2,2,2,2,2],[2,2,2,2,2,2,2,2,2,2,2,2,2,2],[1,1,1,1,1,1,1,1,1,1,1,1,1,1],[2,3,4,8,4,4,4,4,4,4,4,4,2,2]], rules: [
    [1,"=AND(ISNUMBER($B5),$B5<5)","#f4adad"],
    [1,"=AND(ISNUMBER($B5),OR(AND($B5>=5,$B5<6),$B5>10))","#ffc693"],
    [1,"=AND(ISNUMBER($B5),OR(AND($B5>=6,$B5<7),AND($B5>9,$B5<=10)))","#ffeaa5"],
    [1,"=AND(ISNUMBER($B5),$B5>=7,$B5<=9)","#b7e0b7"],
    [2,"=AND(ISNUMBER($C5),$C5<60)","#f4adad"],
    [2,"=AND(ISNUMBER($C5),$C5>=60,$C5<70)","#ffc693"],
    [2,"=AND(ISNUMBER($C5),$C5>=70,$C5<80)","#ffeaa5"],
    [2,"=AND(ISNUMBER($C5),$C5>=80,$C5<85)","#dbedbf"],
    [2,"=AND(ISNUMBER($C5),$C5>=85)","#b7e0b7"],
    [3,"=AND(ISNUMBER($D5),$G5>0,$J5/$G5<0.6)","#eaeaea"],
    [3,"=AND(ISNUMBER($D5),$D5>=10000)","#b7e0b7"],
    [3,"=AND(ISNUMBER($D5),$D5>=7000,$D5<10000)","#dbedbf"],
    [3,"=AND(ISNUMBER($D5),$D5>=5000,$D5<7000)","#ffeaa5"],
    [3,"=AND(ISNUMBER($D5),$D5>=3000,$D5<5000)","#ffc693"],
    [3,"=AND(ISNUMBER($D5),$D5<3000)","#f4adad"],
    [4,"=AND(ISNUMBER($E5),$E5<60)","#f4adad"],
    [4,"=AND(ISNUMBER($E5),$E5>=60,$E5<70)","#ffc693"],
    [4,"=AND(ISNUMBER($E5),$E5>=70,$E5<80)","#ffeaa5"],
    [4,"=AND(ISNUMBER($E5),$E5>=80,$E5<85)","#dbedbf"],
    [4,"=AND(ISNUMBER($E5),$E5>=85)","#b7e0b7"],
    [5,"=AND(ISNUMBER($F5),$F5<60)","#f4adad"],
    [5,"=AND(ISNUMBER($F5),$F5>=60,$F5<70)","#ffc693"],
    [5,"=AND(ISNUMBER($F5),$F5>=70,$F5<80)","#ffeaa5"],
    [5,"=AND(ISNUMBER($F5),$F5>=80,$F5<85)","#dbedbf"],
    [5,"=AND(ISNUMBER($F5),$F5>=85)","#b7e0b7"],
  ]},
  {frozen: 0, rows: [[6,7,7,7,7,7,6,6,6,6,6,6,6,6],[2,2,2,2,2,2,2,2,2,2,2,2,2,2],[2,2,2,2,2,2,2,2,2,2,2,2,2,2],[1,1,1,1,1,1,1,1,1,1,1,1,1,1],[2,3,4,8,4,4,4,4,4,4,4,4,2,2]], rules: [
    [1,"=AND(ISNUMBER($B5),$B5<5)","#f4adad"],
    [1,"=AND(ISNUMBER($B5),OR(AND($B5>=5,$B5<6),$B5>10))","#ffc693"],
    [1,"=AND(ISNUMBER($B5),OR(AND($B5>=6,$B5<7),AND($B5>9,$B5<=10)))","#ffeaa5"],
    [1,"=AND(ISNUMBER($B5),$B5>=7,$B5<=9)","#b7e0b7"],
    [2,"=AND(ISNUMBER($C5),$C5<60)","#f4adad"],
    [2,"=AND(ISNUMBER($C5),$C5>=60,$C5<70)","#ffc693"],
    [2,"=AND(ISNUMBER($C5),$C5>=70,$C5<80)","#ffeaa5"],
    [2,"=AND(ISNUMBER($C5),$C5>=80,$C5<85)","#dbedbf"],
    [2,"=AND(ISNUMBER($C5),$C5>=85)","#b7e0b7"],
    [3,"=AND(ISNUMBER($D5),$G5>0,$J5/$G5<0.6)","#eaeaea"],
    [3,"=AND(ISNUMBER($D5),$D5>=10000)","#b7e0b7"],
    [3,"=AND(ISNUMBER($D5),$D5>=7000,$D5<10000)","#dbedbf"],
    [3,"=AND(ISNUMBER($D5),$D5>=5000,$D5<7000)","#ffeaa5"],
    [3,"=AND(ISNUMBER($D5),$D5>=3000,$D5<5000)","#ffc693"],
    [3,"=AND(ISNUMBER($D5),$D5<3000)","#f4adad"],
    [4,"=AND(ISNUMBER($E5),$E5<60)","#f4adad"],
    [4,"=AND(ISNUMBER($E5),$E5>=60,$E5<70)","#ffc693"],
    [4,"=AND(ISNUMBER($E5),$E5>=70,$E5<80)","#ffeaa5"],
    [4,"=AND(ISNUMBER($E5),$E5>=80,$E5<85)","#dbedbf"],
    [4,"=AND(ISNUMBER($E5),$E5>=85)","#b7e0b7"],
    [5,"=AND(ISNUMBER($F5),$F5<60)","#f4adad"],
    [5,"=AND(ISNUMBER($F5),$F5>=60,$F5<70)","#ffc693"],
    [5,"=AND(ISNUMBER($F5),$F5>=70,$F5<80)","#ffeaa5"],
    [5,"=AND(ISNUMBER($F5),$F5>=80,$F5<85)","#dbedbf"],
    [5,"=AND(ISNUMBER($F5),$F5>=85)","#b7e0b7"],
  ]},
  {frozen: 1, rows: [[9,9,9,9,9,9,9,9,9,9,9,9,9,9],[2,2,2,2,2,2,2,2,2,2,2,2,2,2],[10,2,2,2,2,2,2,2,2,2,2,2,2,2],[11,11,11,11,11,11,11,11,11,11,11,11,11,11],[2,3,3,4,3,3,4,4,4,4,4,4,2,2]], rules: [
    [1,"=AND(ISNUMBER($B5),$B5<5)","#f4adad"],
    [1,"=AND(ISNUMBER($B5),OR(AND($B5>=5,$B5<6),$B5>10))","#ffc693"],
    [1,"=AND(ISNUMBER($B5),OR(AND($B5>=6,$B5<7),AND($B5>9,$B5<=10)))","#ffeaa5"],
    [1,"=AND(ISNUMBER($B5),$B5>=7,$B5<=9)","#b7e0b7"],
    [2,"=AND(ISNUMBER($C5),$C5<60)","#f4adad"],
    [2,"=AND(ISNUMBER($C5),$C5>=60,$C5<70)","#ffc693"],
    [2,"=AND(ISNUMBER($C5),$C5>=70,$C5<80)","#ffeaa5"],
    [2,"=AND(ISNUMBER($C5),$C5>=80,$C5<85)","#dbedbf"],
    [2,"=AND(ISNUMBER($C5),$C5>=85)","#b7e0b7"],
    [3,"=AND(ISNUMBER($D5),$G5>0,$J5/$G5<0.6)","#eaeaea"],
    [3,"=AND(ISNUMBER($D5),$D5>=10000)","#b7e0b7"],
    [3,"=AND(ISNUMBER($D5),$D5>=7000,$D5<10000)","#dbedbf"],
    [3,"=AND(ISNUMBER($D5),$D5>=5000,$D5<7000)","#ffeaa5"],
    [3,"=AND(ISNUMBER($D5),$D5>=3000,$D5<5000)","#ffc693"],
    [3,"=AND(ISNUMBER($D5),$D5<3000)","#f4adad"],
    [4,"=AND(ISNUMBER($E5),$E5<60)","#f4adad"],
    [4,"=AND(ISNUMBER($E5),$E5>=60,$E5<70)","#ffc693"],
    [4,"=AND(ISNUMBER($E5),$E5>=70,$E5<80)","#ffeaa5"],
    [4,"=AND(ISNUMBER($E5),$E5>=80,$E5<85)","#dbedbf"],
    [4,"=AND(ISNUMBER($E5),$E5>=85)","#b7e0b7"],
    [5,"=AND(ISNUMBER($F5),$F5<60)","#f4adad"],
    [5,"=AND(ISNUMBER($F5),$F5>=60,$F5<70)","#ffc693"],
    [5,"=AND(ISNUMBER($F5),$F5>=70,$F5<80)","#ffeaa5"],
    [5,"=AND(ISNUMBER($F5),$F5>=80,$F5<85)","#dbedbf"],
    [5,"=AND(ISNUMBER($F5),$F5>=85)","#b7e0b7"],
  ]},
];

function styleHeading_(tab, row, width, vertical, preserveHeight = false) {
  tab.getRange(row, 1, 1, width)
    .setBackground('#1e3851').setFontColor('white').setFontFamily('Arial')
    .setFontSize(10).setFontWeight('bold').setHorizontalAlignment('left')
    .setVerticalAlignment(vertical ? 'bottom' : 'middle')
    .setTextRotation(vertical ? 90 : 0)
    .setWrapStrategy(vertical ? SpreadsheetApp.WrapStrategy.CLIP : SpreadsheetApp.WrapStrategy.WRAP);
  if (!preserveHeight) tab.setRowHeight(row, vertical ? 145 : 34);
}

function exampleSource_(ss) {
  let tab = ss.getSheetByName(SAMPLE_TAB);
  if (!tab) tab = ss.insertSheet(SAMPLE_TAB);
  if (tab.getLastRow() > 1) return tab;
  // Static fictional workbook fixture, 2022–2026. Compressed so setup stays self-contained.

  const [rows, starts] = JSON.parse(Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(EXAMPLE_FIXTURE), 'application/gzip')).getDataAsString());
  writeSourceRows_(tab,rows);
  tab.getRange('T1').setValue('Fictional cycle starts');
  tab.getRange(2,20,starts.length,1).setValues(starts).setNumberFormat('yyyy-mm-dd');
  return tab;
}

// A day is comparable once it has 14 observations in the preceding 28 calendar days.
const EXAMPLE_FIXTURE = [
    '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'
  ].join('');
