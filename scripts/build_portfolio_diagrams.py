from pathlib import Path
from html import escape
import json, re, math

OUT = Path(__file__).resolve().parents[1] / 'docs' / 'assets'
OUT.mkdir(parents=True, exist_ok=True)
INK='#253148'; MUTED='#627087'; LINE='#8a99ae'; GREEN='#16816d'; PURPLE='#7860ad'

def header(w,h,title,subtitle):
    return [f'''<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" role="img" aria-labelledby="title desc">
<title id="title">{escape(title)}</title><desc id="desc">{escape(subtitle)}</desc>
<defs><pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".8" fill="#dce1e8"/></pattern>
<marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10Z" fill="{GREEN}"/></marker>
<marker id="purple-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0 L10 5 L0 10Z" fill="{PURPLE}"/></marker></defs>
<rect width="{w}" height="{h}" fill="#f7f9fc"/><rect width="{w}" height="{h}" fill="url(#dots)"/>
<g font-family="Arial, sans-serif" fill="{INK}"><text x="44" y="53" font-size="28" font-weight="700">{escape(title)}</text><text x="44" y="84" font-size="16" fill="{MUTED}">{escape(subtitle)}</text>''']

def label(s,x,y,t,color=MUTED,size=15,anchor='middle'):
    s.append(f'<text x="{x}" y="{y}" text-anchor="{anchor}" font-size="{size}" fill="{color}">{escape(t)}</text>')

def path(s,d,dashed=False,purple=False):
    c=PURPLE if purple else GREEN
    s.append(f'<path d="{d}" fill="none" stroke="{c}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"'+(' stroke-dasharray="7 6"' if dashed else '')+f' marker-end="url(#{"purple-arrow" if purple else "arrow"})"/>')
    x=y=0; previous=(0,0)
    for cmd, values in re.findall(r'([MLHV])([^MLHV]+)',d):
      nums=[float(n) for n in re.findall(r'-?\d+(?:\.\d+)?',values)]
      previous=(x,y)
      if cmd in ('M','L'): x,y=nums
      elif cmd=='H': x=nums[0]
      elif cmd=='V': y=nums[0]
    dx=x-previous[0];dy=y-previous[1]; norm=math.hypot(dx,dy)
    if norm:
      ux,uy=dx/norm,dy/norm
      pts=[(x,y),(x-11*ux+5*uy,y-11*uy-5*ux),(x-11*ux-5*uy,y-11*uy+5*ux)]
      s.append('<polygon points="'+' '.join(f'{a},{b}' for a,b in pts)+f'" fill="{c}"/>')

def icon(s,x,y,kind):
    s.append(f'<g transform="translate({x} {y})" fill="none" stroke="{GREEN}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">')
    shapes={
      'code':'<path d="M12 5 L3 15 L12 25 M24 5 L33 15 L24 25 M21 1 L15 29"/>',
      'table':'<rect x="2" y="2" width="32" height="28" rx="4"/><path d="M2 12H34 M13 12V30 M24 12V30 M2 21H34"/>',
      'db':'<ellipse cx="18" cy="6" rx="15" ry="5"/><path d="M3 6V25C3 32 33 32 33 25V6 M3 16C3 23 33 23 33 16"/>',
      'ring':'<circle cx="18" cy="16" r="13"/><circle cx="18" cy="16" r="7"/>',
      'clock':'<circle cx="18" cy="16" r="14"/><path d="M18 7V16L25 20"/>',
      'key':'<circle cx="10" cy="11" r="7"/><path d="M15 16L29 30 M22 23L27 18 M26 27L31 22"/>',
      'mail':'<rect x="1" y="4" width="34" height="25" rx="4"/><path d="M3 7L18 19L33 7"/>',
      'log':'<path d="M7 2H28V31H7Z M12 9H23 M12 16H23 M12 23H21"/>',
      'cloud':'<path d="M8 27C-3 27-1 12 9 13C10-2 32-1 31 15C42 16 39 28 30 27Z"/>',
      'calendar':'<rect x="2" y="5" width="32" height="27" rx="4"/><path d="M2 14H34 M11 1V9 M25 1V9 M10 20H15 M21 20H26 M10 26H15"/>',
    }
    s.append(shapes.get(kind,shapes['code'])+'</g>')

def endpoint(s,x,y,text,kind='start',w=180):
    color=PURPLE if kind=='start' else GREEN
    s.append(f'<rect x="{x}" y="{y}" width="{w}" height="28" rx="14" fill="{color}"/>')
    label(s,x+w/2,y+19,text,'#ffffff',13)

def node(s,x,y,w,h,title,lines,kind='code',tag=None):
    if tag in ('start','result'):
      c=PURPLE if tag=='start' else GREEN
      s.append(f'<rect x="{x-5}" y="{y-5}" width="{w+10}" height="{h+10}" rx="22" fill="none" stroke="{c}" stroke-width="3"/>')
    s.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="17" fill="#fff" stroke="#bdc8d6" stroke-width="1.5"/>')
    icon(s,x+20,y+26,kind)
    label(s,x+70,y+34,title,INK,18,'start')
    for i,line in enumerate(lines): label(s,x+70,y+61+i*23,line,MUTED,15,'start')
    for px,py in [(x,y+h/2),(x+w,y+h/2)]:s.append(f'<circle cx="{px}" cy="{py}" r="5" fill="#fff" stroke="#a6b4c6" stroke-width="1.5"/>')

def end(s,name):
    s.append('</g></svg>'); (OUT/name).write_text('\n'.join(s))

def ring_map():
    s=header(1440,950,'Ring Data Sync · component workflow','Architecture view — personal installation. Nodes describe components, not a live execution.')
    s.append('<rect x="40" y="120" width="1360" height="730" rx="24" fill="#eef4f7" fill-opacity=".8" stroke="#d7e1ea"/>')
    label(s,64,145,'RING DATA SYNC · PERSONAL MODE',MUTED,13,'start')
    endpoint(s,70,153,'START · RUN IMPORT')
    endpoint(s,1000,378,'RESULT · REPORTS',kind='result',w=200)
    path(s,'M340 252H465');label(s,402,233,'run / resume')
    path(s,'M795 232H1000');label(s,895,211,'HTTPS request')
    path(s,'M1000 278H795');label(s,894,306,'JSON / error')
    path(s,'M630 320V420');label(s,649,376,'normalize',MUTED,14,'start')
    path(s,'M795 480H1000');label(s,896,460,'report source')
    path(s,'M340 480H390V290H465',True,True);label(s,392,406,'OAuth 2.0',PURPLE,14)
    path(s,'M465 277H410V688H340',True);label(s,391,623,'outcome',MUTED,14)
    path(s,'M340 688H465');label(s,401,666,'on failure')
    path(s,'M795 688H890V600H1150V540',True);label(s,1013,620,'owner checks log / report',MUTED,14)
    node(s,70,190,270,124,'Run controls',['Manual menu action','30-minute polling','Resumable history'],kind='clock',tag='start')
    node(s,465,190,330,130,'Import & orchestration',['Apps Script · JavaScript V8','Fetch / normalize / update','LockService prevents overlap'],tag='Code.gs')
    node(s,1000,190,340,130,'Oura API',['Daily + heart-rate data','Authorized personal account','Paginated responses'],kind='ring',tag='external service')
    node(s,70,420,270,120,'Private credentials',['OAuth2 library','Script Properties'],kind='key')
    node(s,465,420,330,120,'Normalized history',['Google Sheets','Date-based upsert','One row per date'],kind='table')
    node(s,1000,420,340,120,'Reports & Year tracker',['Day / week / month','Quarter / year','Missing values stay distinct'],kind='calendar',tag='result')
    node(s,70,630,270,116,'Sync Runs',['Status, dates and outcome','Sanitized error category'],kind='log')
    node(s,465,630,330,116,'Optional failure email',['MailApp · opt-in','Repeated alerts suppressed','Success resets alert marker'],kind='mail')
    label(s,70,808,'Demo uses a separate workbook: Sandbox raw rows and fictional reports are separate sources.',MUTED,16,'start')
    label(s,45,897,'Solid lines: execution / data path. Dashed lines: credentials, monitoring or owner inspection.',MUTED,15,'start')
    label(s,45,925,'Source: apps-script/Code.gs, Metrics.gs, appsscript.json and docs/setup.md · checked 7 Dec 2026',MUTED,13,'start')
    end(s,'ring-data-flow.svg')

def wrapped_map():
    s=header(1440,830,'My Life in Data → Wrapped 2026','A separate private export reuses the data in the advent calendar. It is not a direct Ring-repository backend.')
    s.append('<rect x="40" y="135" width="670" height="520" rx="24" fill="#eef4f7" stroke="#d7e1ea"/><rect x="745" y="135" width="655" height="520" rx="24" fill="#f2eff9" stroke="#dfd6ed"/>')
    label(s,65,167,'PRIVATE COLLECTION & AGGREGATION',MUTED,13,'start');label(s,770,167,'WRAPPED BACKEND & PUBLIC OUTPUT',MUTED,13,'start')
    endpoint(s,70,195,'INPUT · HISTORY')
    endpoint(s,1095,495,'RESULT · CALENDAR',kind='result',w=210)
    path(s,'M350 298H410');label(s,380,278,'read')
    path(s,'M690 298H790');label(s,739,253,'HTTPS',MUTED,14);label(s,739,276,'JSON',MUTED,14)
    path(s,'M1070 298H1130');label(s,1100,278,'upsert',MUTED,13)
    path(s,'M1130 335H1070');label(s,1100,365,'read',MUTED,13)
    path(s,'M930 365V455');label(s,948,415,'GET API',MUTED,14,'start')
    path(s,'M550 455V365',True,True);label(s,570,416,'schedule',PURPLE,14,'start')
    node(s,70,235,280,130,'MAIN workbook',['Shared daily history','Oura + nutrition context','Source stays private'],kind='table',tag='start')
    node(s,410,235,280,130,'Aggregate exporter',['Apps Script','Calculate allowed metrics','Attach time / coverage'],kind='code',tag='separate integration')
    node(s,790,235,280,130,'Cloudflare Worker',['Authenticated ingestion','Validate snapshot schema','Apply publication rules'],kind='cloud')
    node(s,1130,235,210,130,'Cloudflare D1',['SQL snapshots','Freshness checks'],kind='db')
    node(s,410,455,280,130,'Export schedule',['Weekly wellness snapshot','Finalization after year end'],kind='clock')
    node(s,790,455,280,130,'Wrapped 2026',['Public advent calendar','Read published aggregates','No source diary exposed'],kind='calendar',tag='result')
    label(s,72,618,'Producer: syncWrappedWellness() → sendWrappedLiveStats()',MUTED,15,'start')
    label(s,47,711,'POST /api/internal/live-stats → D1 → GET /api/live-stats → calendar',INK,18,'start')
    label(s,47,748,'The diagram shows the interface and storage flow; it does not expose keys, workbook identifiers or personal values.',MUTED,15,'start')
    label(s,47,788,'Source: private exporter code, Worker and D1 binding configuration · checked 7 Dec 2026',MUTED,13,'start')
    end(s,'wrapped-integration.svg')

def activity():
    s=header(1440,1590,'Ring Data Sync · UML activity view','Personal import: start, bounded request, date-based update, reports, error logging and retry.')
    lanes=[('User',40),('Google Sheets',380),('Apps Script',720),('Oura API',1060)]
    for name,x in lanes:
      s.append(f'<rect x="{x}" y="125" width="340" height="1380" fill="{("#f3f6fa" if x in (40,720) else "#fbfcfe")}" stroke="#b6c3d3"/><rect x="{x}" y="125" width="340" height="48" fill="#e6edf5" stroke="#b6c3d3"/>')
      label(s,x+18,156,name,INK,18,'start')
    def box(x,y,title,sub=None,w=290,h=68):
      s.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="#fff" stroke="#536e90" stroke-width="1.6"/>')
      label(s,x+14,y+26,title,INK,16,'start')
      if sub:label(s,x+14,y+49,sub,MUTED,14,'start')
    def diamond(x,y):s.append(f'<path d="M{x} {y-16} L{x+23} {y} L{x} {y+16} L{x-23} {y}Z" fill="#fff" stroke="#536e90" stroke-width="1.8"/>')
    def final(x,y):s.append(f'<circle cx="{x}" cy="{y}" r="12" fill="#fff" stroke="{INK}" stroke-width="2"/><circle cx="{x}" cy="{y}" r="7" fill="{INK}"/>')
    s.append(f'<circle cx="210" cy="207" r="7" fill="{INK}"/>')
    endpoint(s,235,191,'START',w=100)
    path(s,'M210 215V240');box(65,240,'Connect a personal account','Separate private workbook')
    path(s,'M210 308V354');box(65,354,'Choose import or enable polling','History / range / recent dates')
    path(s,'M355 388H890V452');box(745,452,'Acquire lock; select date window','History cursor / recent four days')
    path(s,'M890 520V554');box(745,554,'Request authorized Oura records','Collections + heart-rate pages')
    path(s,'M1035 588H1085');box(1085,554,'Return records or API error','Available dates and metrics')
    path(s,'M1230 622V666H913');diamond(890,666)
    path(s,'M890 682V725');label(s,938,710,'[success]',GREEN,14)
    box(745,725,'Normalize returned records','Preserve zero / missing semantics')
    path(s,'M745 759H695');box(405,725,'Upsert raw rows by date','Update existing dates, keep history')
    path(s,'M550 793V828H890V857');box(745,857,'Rebuild or queue report refresh','Choose personal source by mode')
    path(s,'M745 891H695');box(405,857,'Show reports and Year tracker','Five periods; selected data source')
    path(s,'M550 925V971');box(405,971,'Record OK in Sync Runs','History cursor advances on success')
    path(s,'M550 1039V1080H890V1116');box(745,1116,'Release lock; reset alert marker','Polling or next history batch')
    path(s,'M890 1184V1234');final(890,1248)
    endpoint(s,919,1234,'END · RUN COMPLETE',kind='result',w=225)
    path(s,'M867 666H390V1170H405');label(s,593,653,'[request failed]',MUTED,13)
    box(405,1136,'Record ERROR in Sync Runs','Failure may follow a partial write')
    path(s,'M550 1204V1320H745');box(745,1286,'Apply failure policy; release lock','Optional email; history retry / pause')
    path(s,'M890 1354V1390H210V422');label(s,224,1374,'Retry after resolving the error; repeated import updates dates',MUTED,14,'start')
    label(s,47,1546,'Simplified view: later normalize/write/report errors use the same failure handler; a partial write is possible.',MUTED,14,'start')
    label(s,47,1572,'History pauses after three non-pagination failures. Credentials and personal values are omitted.',MUTED,14,'start')
    end(s,'ring-import-activity.svg')

ring_map(); wrapped_map(); activity()
print(json.dumps({p.name:p.stat().st_size for p in OUT.glob('*.svg')}))
