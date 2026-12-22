function balanceChartRows_() {
  const rows = [];
  for (let i = 0; i < 14; i++) {
    const row = 19 + i;
    const date = i === 0
      ? '=IF(COUNTIF(Daily!A2:A,"????-??-??"),MAX(ARRAYFORMULA(IFERROR(DATEVALUE(Daily!A2:A),0)))-13,"")'
      : '=IF(A' + (row - 1) + '="","",A' + (row - 1) + '+1)';
    const cycle = `=IFERROR(LET(cd,XLOOKUP(TEXT(A${row},"yyyy-mm-dd"),'Day view'!A$4:A,'Day view'!S$4:S,""),IF(AND(ISNUMBER(cd),cd>0),cd,"")),"")`;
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

function addScoreComparison() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss.getSheetByName('Daily') || !ss.getSheetByName('Day view')) {
    throw new Error('Refresh reports before adding the chart.');
  }
  if (ss.getSheetByName('Score comparison')) return;
  const tab = ss.insertSheet('Score comparison');
  tab.getRange('A1').setValue('Score comparison');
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
    .setOption('vAxis', {ticks:[-2,-1,0,1,2],viewWindow:{min:-2.2,max:2.2}})
    .setOption('legend', {position:'top'}).build());
}
