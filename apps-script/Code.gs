const OURA_API = 'https://api.ouraring.com/v2';
const USER_AGENT = 'RingDataSync/0.1';
const COLLECTIONS = ['sleep', 'daily_sleep', 'daily_activity', 'daily_readiness', 'daily_stress'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Wellness Sync')
    .addItem('Run demo', 'runDemo')
    .addItem('Connect personal account', 'connectOura')
    .addItem('Sync the last four days', 'syncRecent')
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

function sync_(mode, first, end, replaceRange) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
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
      data.heartrate = fetchHeartRate_(mode, first, end, token, sheet.getSpreadsheetTimeZone());
      const incoming = normalizeOura_(data);
      if (mode === 'sandbox' && !incoming.length) throw new Error('Sandbox returned no records');
      detail = 'Could not update the spreadsheet. Run the same import again.';
      properties.setProperty('DATA_MODE', mode);
      if (mode === 'personal' && properties.getProperty('PERSONAL_SCHEDULE') !== 'poll' && typeof rememberOuraObjects_ === 'function' && properties.getProperty('WEBHOOK_RECEIVER_URL')) rememberOuraObjects_(sheet, data);
      writeWellness_(sheet, incoming, mode, replaceRange);
      updatePeriodViews_(sheet, mode);
      ensureBalanceChart_(sheet);
      log.appendRow([new Date(), mode, first, shiftDay_(end, -1), 'OK', incoming.length + ' days received']);
      SpreadsheetApp.flush();
      const today = Utilities.formatDate(new Date(), sheet.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
      if (first <= shiftDay_(today, -3) && end > today) properties.setProperty('LAST_REFRESH_' + mode, today);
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

function writeWellness_(ss, incoming, mode, replaceRange) {
  const daily = ss.getSheetByName('Daily') || ss.insertSheet('Daily');
  removeLegacyCalorieColumns_(daily, 1);
  const existing = daily.getLastRow() > 1
    ? daily.getRange(2, 1, daily.getLastRow() - 1, METRICS.length + DAILY_EXTRA.length + 1).getValues().filter(row => validDay_(row[0]))
    : [];
  if (daily.getRange('O1').getValue() === '24h min HR (bpm)') {
    for (const row of existing) row.splice(14, 3, '', '', '');
  }
  const rows = mergeDaily_(existing.filter(row => !replaceRange || row[0] < replaceRange.first || row[0] > replaceRange.last), incoming);
  daily.getRange('K:L').setNumberFormat('@');
  writeGrid_(daily, ['Date', ...METRICS, ...DAILY_EXTRA], rows);
  const aggregates = summarize_(rows);
  const headers = ['Period', ...METRICS, 'Days with any data', ...METRICS.map(name => name + ' days'), 'First observed', 'Last observed', ...PERIOD_EXTRA.map(name => name + ' avg')];
  PERIODS.forEach((name, i) => {
    const tab = ss.getSheetByName(name) || ss.insertSheet(name);
    removeLegacyCalorieColumns_(tab, 1);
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
  dashboard.getRange('B6:B33').setNumberFormat('0.0');
  dashboard.getRange('C6:D33').setNumberFormat('#,##0');
  styleHeading_(dashboard, 1, 4, false);
  dashboard.getRange('A1:D1').setFontSize(18);
  styleHeading_(dashboard, 5, 4, false);
  const chartRules = dashboardRules_().map(([column, formula, color]) =>
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(formula)
      .setBackground(color).setRanges([dashboard.getRange(6, column, 28, 1)]).build());
  dashboard.setConditionalFormatRules(chartRules);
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

// Formula-backed views stay current when the sync replaces the underlying rows.
function cycleAverageFormula_(quarterly, firstRow) {
  const starts = "'Cycle inputs'!A2:A";
  const period = quarterly ? 'YEAR(lastDay)&"-Q"&ROUNDUP(MONTH(lastDay)/3)' : 'TO_TEXT(YEAR(lastDay))';
  return '=IFERROR(LET(dates,SORT(UNIQUE(FILTER(' + starts + ',ISNUMBER(' + starts + ')))),'
    + 'idx,SEQUENCE(ROWS(dates)-1),lengths,MAP(idx,LAMBDA(i,INDEX(dates,i+1)-INDEX(dates,i))),'
    + 'periods,MAP(idx,LAMBDA(i,LET(lastDay,INDEX(dates,i+1)-1,' + period + '))),'
    + 'MAP(A' + firstRow + ':A,LAMBDA(p,IF(p="","",IFERROR(AVERAGE(FILTER(lengths,periods=TO_TEXT(p))),""))))),"")';
}

function periodViews_(anchor) {
  const columns = ['Sleep (h)', 'Sleep score', 'Steps', 'Activity score', 'Readiness'];
  return ['Daily', ...PERIODS].map(source => {
    const daily = source === 'Daily';
    const weekly = source === 'Weekly';
    const key = {Daily:'Date', Weekly:'Week', Monthly:'Month', Quarterly:'Quarter', Yearly:'Year'}[source];
    const headers = [key, ...columns.map(name => daily ? name : name + ' avg')];
    if (!daily) headers.push('Days with data', ...columns.map(name => name + ' days'), 'First observed', 'Last observed');
    headers.push(...(daily ? [...DAILY_EXTRA, 'Cycle day'] : PERIOD_EXTRA.map(name => name + ' avg')));
    const headerRow = daily || weekly ? 2 : 4;
    const rows = daily ? [[...Array(10).fill(''), 'Readiness and heart rate']] : [[source.toUpperCase() + ' ANALYSIS']];
    if (!daily && !weekly) rows.push(['Oura observations · averages use recorded days only.'], ['']);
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
    const cycle = "MAP(" + a + ",LAMBDA(d,IF(d=\"\",\"\",IFERROR(LET(n,IF(ISNUMBER(d),d,DATEVALUE(d)),starts,'Cycle inputs'!A2:A,n-MAX(FILTER(starts,ISNUMBER(starts),starts<=n))+1),\"\"))))";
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
      ? cycleAverageFormula_(source === 'Quarterly', headerRow+1) : null;
    return {cycleAverage, name:(daily ? 'Day' : key) + ' view', rows, order, sections, headerRow, width:rows[headerRow-1].length};

  });
}

function updatePeriodViews_(ss, mode) {
  const anchor = mode === 'sandbox' ? 'MAX(ARRAYFORMULA(IFERROR(DATEVALUE(Daily!A2:A),0)))' : 'TODAY()';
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
  for (const [index, view] of periodViews_(anchor).entries()) {
    const tab = ss.getSheetByName(view.name) || ss.insertSheet(view.name, index + 1);
    removeLegacyCalorieColumns_(tab, view.headerRow);
    const needed = ss.getSheetByName('Daily').getLastRow() + view.rows.length;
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
    applyPeriodStyle_(tab, view, index);
    styleHeading_(tab, sectionRow, view.width, false);
    for (const [start, width] of view.sections) {
      tab.getRange(sectionRow, start+1, 1, width).merge().setHorizontalAlignment('center');
    }
    const dataSheet = ss.getSheetByName(['Daily', ...PERIODS][index]);
    if (!dataSheet.isSheetHidden()) dataSheet.hideSheet();
  }
}

function applyPeriodStyle_(tab, view, index) {
  const layout = PERIOD_LAYOUTS[index];
  tab.setFrozenRows(view.headerRow);
  tab.setFrozenColumns(layout.frozen);
  tab.setHiddenGridlines(false);
  tab.setColumnWidth(1,185);
  tab.setColumnWidths(2,view.width-1,115);
  (index === 0 ? [layout.rows[0], ...layout.rows] : layout.rows).forEach((columns, row) => {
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
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(viewRule_(index === 0 ? formula.replace(/(\$[A-Z])2/g, (_, col) => col + '3') : formula, view.order))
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
  tab.setConditionalFormatRules(rules);
}

// Fourteen calendar days, with each score compared to its own preceding four weeks.
function balanceChartRows_() {
  const rows = [];
  for (let i = 0; i < 14; i++) {
    const row = 19 + i;
    const date = i === 0
      ? '=IF(COUNTIF(Daily!A2:A,"????-??-??"),DATEVALUE(INDEX(Daily!A:A,COUNTA(Daily!A:A)))-13,"")'
      : '=IF(A' + (row - 1) + '="","",A' + (row - 1) + '+1)';
    const cycle = '=IF(A' + row + '="","",IFERROR(A' + row + '-MAX(FILTER(\'Cycle inputs\'!A$2:A,ISNUMBER(\'Cycle inputs\'!A$2:A),\'Cycle inputs\'!A$2:A<=A' + row + '))+1,""))';
    const label = '=IF(A' + row + '="","",TEXT(A' + row + ',"dd mmm")&IF(C' + row + '="",""," · CD"&C' + row + '))';
    const scores = ['C', 'E', 'F'].map(col => {
      const values = 'Daily!' + col + '$2:' + col;
      const days = 'Daily!A$2:A';
      return '=IFERROR(LET(d,A' + row + ',k,TEXT(d,"yyyy-mm-dd"),v,INDEX(FILTER(' + values + ',' + days + '=k,ISNUMBER(' + values + ')),1),'
        + 'history,FILTER(' + values + ',ARRAYFORMULA(IFERROR(DATEVALUE(' + days + '),0))>=d-28,ARRAYFORMULA(IFERROR(DATEVALUE(' + days + '),0))<d,ISNUMBER(' + values + ')),'
        + 'delta,v-MEDIAN(history),IF(COUNT(history)<14,"",SIGN(delta)*IFS(ABS(delta)>=10,2,ABS(delta)>=5,1,TRUE,0))),"")';
    });
    rows.push([date, label, cycle, ...scores]);
  }
  return rows;
}

function ensureBalanceChart_(ss) {
  if (ss.getSheetByName('Daily balance')) return;
  const tab = ss.insertSheet('Daily balance', 1);
  tab.getRange('A1').setValue('Daily balance');
  tab.getRange('A2').setValue('0 = usual · ±1 = 5–9 points · ±2 = 10+ points from your previous 28-day median');
  tab.getRange('A3').setValue('CD = cycle day · A gap means the score is missing or fewer than 14 prior days have a score.');
  tab.setColumnWidths(1, 6, 125);
  tab.getRange('A18:F18').setValues([['Date', 'Date · cycle', 'Cycle day', 'Sleep', 'Activity', 'Readiness']]);
  styleHeading_(tab, 18, 6, false);
  tab.getRange('A19:F32').setFormulas(balanceChartRows_());
  tab.getRange('A19:A32').setNumberFormat('yyyy-mm-dd');
  tab.insertChart(tab.newChart().asLineChart().addRange(tab.getRange('B18:B32'))
    .addRange(tab.getRange('D18:F32')).setNumHeaders(1).setPosition(4,1,0,0)
    .setOption('title', 'Last 14 days · relative to your usual scores')
    .setOption('height', 275).setOption('width', 945).setOption('pointSize', 5)
    .setOption('series', {0:{pointShape:'circle',pointSize:9},1:{pointShape:'diamond',pointSize:7},2:{pointShape:'square',pointSize:4}})
    .setOption('colors', ['#5347a5','#157962','#b24d15']).setOption('interpolateNulls', false)
    .setOption('vAxis', {ticks:[-2,-1,0,1,2],viewWindow:{min:-2,max:2}})
    .setOption('legend', {position:'top'}).build());
}

function dashboardRules_() {
  const order = [0,1,3,5];
  return PERIOD_LAYOUTS[0].rules.filter(([column]) => order.includes(column))
    .map(([column, formula, color]) => [order.indexOf(column)+1,
      viewRule_(formula.replace(/(\$[A-Z])2/g, (_, col) => col + '6'), order), color]);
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

function styleHeading_(tab, row, width, vertical) {
  tab.getRange(row, 1, 1, width)
    .setBackground('#1e3851').setFontColor('white').setFontFamily('Arial')
    .setFontSize(10).setFontWeight('bold').setHorizontalAlignment('left')
    .setVerticalAlignment(vertical ? 'bottom' : 'middle')
    .setTextRotation(vertical ? 90 : 0)
    .setWrapStrategy(vertical ? SpreadsheetApp.WrapStrategy.CLIP : SpreadsheetApp.WrapStrategy.WRAP);
  tab.setRowHeight(row, vertical ? 145 : 34);
}
