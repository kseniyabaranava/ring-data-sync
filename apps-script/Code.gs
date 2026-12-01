const OURA_API = 'https://api.ouraring.com/v2';
const USER_AGENT = 'RingDataSync/0.1';
const COLLECTIONS = ['sleep', 'daily_sleep', 'daily_activity', 'daily_readiness'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Wellness Sync')
    .addItem('Run demo', 'runDemo')
    .addItem('Connect personal account', 'connectOura')
    .addItem('Sync the last four days', 'syncRecent')
    .addItem('Import a date range', 'importRange')
    .addItem('Enable daily sync', 'enableDailySync')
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
    .setScope('daily')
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
  sync_('sandbox', '2023-12-25', '2024-01-08');
}

function syncRecent() {
  const ss = getSpreadsheet_();
  const today = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  sync_('personal', shiftDay_(today, -3), shiftDay_(today, 1));
}

function importRange() {
  const ui = SpreadsheetApp.getUi();
  const answer = ui.prompt('Import a date range', 'Enter two dates in YYYY-MM-DD format, separated by a space. Both dates are included.', ui.ButtonSet.OK_CANCEL);
  if (answer.getSelectedButton() !== ui.Button.OK) return;
  const [first, last, extra] = answer.getResponseText().trim().split(/\s+/);
  if (extra || !validDay_(first) || !validDay_(last) || first > last || last > shiftDay_(first, 30)) {
    throw new Error('Enter a valid range of at most 31 days.');
  }
  sync_('personal', first, shiftDay_(last, 1));
}

function enableDailySync() {
  if (!oauthService_().hasAccess()) throw new Error('Connect your Oura account first.');
  if (PropertiesService.getScriptProperties().getProperty('DATA_MODE') !== 'personal') {
    throw new Error('Run a successful personal import first.');
  }
  if (!ScriptApp.getProjectTriggers().some(trigger => trigger.getHandlerFunction() === 'syncRecent')) {
    ScriptApp.newTrigger('syncRecent').timeBased().everyDays(1).atHour(10)
      .inTimezone(getSpreadsheet_().getSpreadsheetTimeZone()).create();
  }
}

function disconnectLocal() {
  for (const trigger of ScriptApp.getProjectTriggers()) {
    if (trigger.getHandlerFunction() === 'syncRecent') ScriptApp.deleteTrigger(trigger);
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
  const options = {headers: {Authorization: 'Bearer ' + token, 'User-Agent': USER_AGENT}, followRedirects: false, muteHttpExceptions: true};
  const items = [];
  const seen = new Set();
  let next = '';
  do {
    const response = UrlFetchApp.fetch(base + (next ? '&next_token=' + encodeURIComponent(next) : ''), options);
    const status = response.getResponseCode();
    if (status !== 200) throw new Error(collection + ' HTTP ' + status);
    const page = JSON.parse(response.getContentText());
    if (!Array.isArray(page.data) || page.data.some(item => !item || !validDay_(item.day))) {
      throw new Error(collection + ' returned unexpected data');
    }
    items.push(...page.data.filter(item => item.day >= first && item.day < end));
    next = page.next_token || '';
    if (next && (seen.has(next) || seen.size >= 24)) throw new Error(collection + ' pagination limit');
    seen.add(next);
  } while (next);
  return items;
}

function sync_(mode, first, end) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const properties = PropertiesService.getScriptProperties();
    const sheet = getSpreadsheet_();
    const previousMode = properties.getProperty('DATA_MODE');
    if (previousMode && previousMode !== mode) throw new Error('Use a separate spreadsheet for demo and personal data.');
    const log = sheet.getSheetByName('Sync Runs') || sheet.insertSheet('Sync Runs');
    if (!log.getLastRow()) log.appendRow(['Timestamp', 'Mode', 'From', 'Through', 'Status', 'Details']);
    let detail = 'Unexpected error. Review configuration and try again.';
    try {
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
      const incoming = normalizeOura_(data);
      if (mode === 'sandbox' && !incoming.length) throw new Error('Sandbox returned no records');
      detail = 'Could not update the spreadsheet. Run the same import again.';
      properties.setProperty('DATA_MODE', mode);
      writeWellness_(sheet, incoming, mode);
      log.appendRow([new Date(), mode, first, shiftDay_(end, -1), 'OK', incoming.length + ' days received']);
    } catch (error) {
      const message = /^[a-z_]+ HTTP \d{3}$/.test(error.message) ? error.message : detail;
      log.appendRow([new Date(), mode, first, shiftDay_(end, -1), 'ERROR', message]);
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

function writeGrid_(sheet, header, rows) {
  const oldRows = sheet.getLastRow();
  const grid = [header, ...rows];
  if (sheet.getMaxRows() < grid.length) sheet.insertRowsAfter(sheet.getMaxRows(), grid.length - sheet.getMaxRows());
  sheet.getRange(1, 1, grid.length, 1).setNumberFormat('@');
  sheet.getRange(1, 1, grid.length, header.length).setValues(grid);
  if (oldRows > grid.length) sheet.getRange(grid.length + 1, 1, oldRows - grid.length, header.length).clearContent();
  sheet.getRange(1, 1, 1, header.length).setFontWeight('bold').setBackground('#e4f1ed');
  sheet.setFrozenRows(1);
  if (rows.length) sheet.getRange(2, 2, rows.length, METRICS.length).setNumberFormat('0.00');
}

function writeWellness_(ss, incoming, mode) {
  const daily = ss.getSheetByName('Daily') || ss.insertSheet('Daily');
  const existing = daily.getLastRow() > 1
    ? daily.getRange(2, 1, daily.getLastRow() - 1, METRICS.length + 1).getValues().filter(row => validDay_(row[0]))
    : [];
  const rows = mergeDaily_(existing, incoming);
  writeGrid_(daily, ['Date', ...METRICS], rows);
  const aggregates = summarize_(rows);
  const headers = ['Period', ...METRICS, 'Days with any data', ...METRICS.map(name => name + ' days'), 'First observed', 'Last observed'];
  PERIODS.forEach((name, i) => {
    const tab = ss.getSheetByName(name) || ss.insertSheet(name);
    writeGrid_(tab, headers, aggregates[i]);
  });
  const dashboard = ss.getSheetByName('Dashboard') || ss.insertSheet('Dashboard', 0);
  dashboard.getRange('A1:B3').setValues([
    ['Ring Data Sync', ''],
    ['Source', mode === 'sandbox' ? 'Synthetic Oura Sandbox data' : 'Personal Oura data'],
    ['Last sync', new Date()],
  ]);
  dashboard.getRange('A1').setFontSize(18).setFontWeight('bold');
  dashboard.getRange('A1:B3').setBackground('#e4f1ed');
  const recent = rows.slice(-28);
  dashboard.getRange('A5:D33').clearContent();
  const points = [['Date', 'Sleep (h)', 'Steps', 'Readiness'], ...recent.map(row => [row[0], row[1], row[3], row[5]])];
  dashboard.getRange(5, 1, points.length, 1).setNumberFormat('@');
  dashboard.getRange(5, 1, points.length, 4).setValues(points);
  if (!dashboard.getCharts().length) {
    for (const [index, title] of ['Sleep duration', 'Steps', 'Readiness'].entries()) {
      dashboard.insertChart(dashboard.newChart().asLineChart()
        .addRange(dashboard.getRange('A5:A33')).addRange(dashboard.getRange(5, index + 2, 29, 1))
        .setNumHeaders(1).setPosition(5 + index * 17, 6, 0, 0)
        .setOption('title', title).setOption('interpolateNulls', false).setOption('legend', {position: 'none'})
        .build());
    }
  }
}
