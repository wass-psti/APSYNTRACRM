import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderTimeTrackerLog,timeTrackerLogSummary,filterTimeTrackerLogRows,boundTimeTrackerLogWidth,timeTrackerLogWorkDuration} from '../time-tracker-log.js';

const now=new Date('2026-11-04T05:48:59Z');
const records=[
 {id:'a',ownerId:'cloud:one',name:'Signed Employee',
  clockIn:'2026-11-04T01:00:00Z',clockOut:null,status:'Active',
  location:'Office-Base Duty',department:'Engineering',classification:'Late',creditedMs:null},
 {id:'b',ownerId:'cloud:one',name:'Signed Employee',
  clockIn:'2026-11-03T01:00:00Z',clockOut:'2026-11-03T09:00:00Z',status:'Completed',
  location:'Local Field Works',department:'Engineering',classification:'On time',creditedMs:28800000}
];
const render=(extra={})=>renderTimeTrackerLog({records,now,...extra});
const css=readFileSync('frontend/time-tracker-log-command.css','utf8');
const adminCss=readFileSync('frontend/time-tracker-log-admin.css','utf8');
const pixi=readFileSync('frontend/time-tracker-pixi-scene.js','utf8');
const index=readFileSync('index.html','utf8');
const smoke=readFileSync('scripts/pages-smoke.mjs','utf8');
const styleManifest=readFileSync('scripts/priority5-style-manifest.mjs','utf8');
const styleBundle=readFileSync('frontend/apsyntra-styles.bundle.css','utf8');

test('Log renders one flat summary without decorative hero or Pixi host',()=>{
 const html=render();
 assert.match(html,/class="tt-log tt-log-command"/);
 assert.match(html,/class="tt-log-flat-stats" aria-label="Signed attendance history snapshot"/);
 assert.doesNotMatch(html,/tt-log-command-hero|tt-log-hero-telemetry|tt-pixi-backdrop|<canvas|<script|style=|onclick=/);
});

test('Hero counters use only selected, authorized Log records',()=>{
 const summary=timeTrackerLogSummary(records,now);
 const html=render();
 assert.equal(summary.sessions,2);
 assert.equal(summary.today,1);
 assert.equal(summary.completed,1);
 assert.equal(summary.active,1);
 assert.match(html,/>All sessions<span>2<\/span>/);
 assert.match(html,/>Today<span>1<\/span>/);
 assert.match(html,/>Completed<span>1<\/span>/);
 assert.match(html,/>Active<span>1<\/span>/);
 assert.match(html,/authorized sessions/);
 const filtered=render({filters:{period:'today'}});
 assert.match(filtered,/id="tt-log-visible-count">1<\/span>/);
 assert.equal(filterTimeTrackerLogRows(records,{period:'today'},now).length,1);
});

test('Existing filters, export, audit expansion and GPS authorization remain unchanged',()=>{
 const html=render();
 for(const token of ['tt-log-search','tt-log-period','tt-log-status',
  'tt-log-location','tt-log-sort','tt-log-export','Attendance Records',
  'LOCATION DISTRIBUTION','DAILY OPERATIONS','SHIFT PROGRESS','AUDIT DETAILS',
  'tt-log-detail','tt-log-filterable','tt-log-visible-count']){
  assert.ok(html.includes(token),token);
 }
 assert.match(html,/Precise GPS maps require a privileged signed session/);
 assert.doesNotMatch(html,/latitude|longitude|data-map-scope="log"/);
 const injected=renderTimeTrackerLog({records:[{...records[0],name:'<img src=x onerror=alert(1)>',
  latitude:10.9,longitude:123.8}],now});
 assert.match(injected,/&lt;img/);
 assert.doesNotMatch(injected,/<img src=x|10\.9|123\.8/);
});

test('Flat styling is scoped, adaptive and dark-mode aware',()=>{
 assert.match(css,/\.tt-log-flat-stats/);
 assert.match(css,/\.tt-log-command \.tt-log-controls/);
 assert.match(css,/\.tt-log-command \.tt-log-table/);
 assert.match(css,/data-aps-monday-theme="dark"/);
 assert.match(css,/@media\(max-width:650px\)/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(css,/@media\(prefers-contrast:more\)/);
 assert.doesNotMatch(css,/@keyframes|animation:.*infinite|will-change|@import|url\(https?:/);
});

test('Record list has eleven data columns plus selection, initials and a single live results count',()=>{
 const html=render();
 assert.deepEqual([...html.matchAll(/<th>([^<]+)<span class="tt-log-resize"/g)].map(m=>m[1]),['Clock In','Employee','Working Location','Department','Arrival','Clock Out','Regular','OT','Total','Status','Holiday']);
 assert.match(html,/class="tt-log-avatar" aria-hidden="true">SE<\/span>/);
 assert.equal((html.match(/id="tt-log-visible-count"/g)||[]).length,1);
 assert.ok(html.indexOf('tt-log-table')<html.indexOf('tt-log-secondary-analytics'));
 assert.match(html,/<details class="tt-log-secondary-analytics">/);
});

test('Attendance Log renders only the applicable empty state',()=>{
 const noRecords=renderTimeTrackerLog({records:[],now,adminEligible:true});
 assert.match(noRecords,/No authorized attendance sessions match these filters/);
 assert.doesNotMatch(noRecords,/No sessions match the current search/);
 const searchMiss=renderTimeTrackerLog({records,now,filters:{search:'no-such-employee'}});
 assert.match(searchMiss,/No sessions match the current search/);
 assert.doesNotMatch(searchMiss,/No authorized attendance sessions match these filters/);
 const filterMiss=renderTimeTrackerLog({records,now,filters:{period:'today',status:'Completed',search:'no-such-employee'}});
 assert.match(filterMiss,/No authorized attendance sessions match these filters/);
 assert.doesNotMatch(filterMiss,/No sessions match the current search/);
});

test('Single Pixi context prefers Log over header while preserving Clock and Overview',()=>{
 const log=pixi.indexOf("'.tt-native .tt-log-command .tt-pixi-backdrop'");
 const overview=pixi.indexOf("'.tt-native .tt-overview .tt-pixi-backdrop'");
 const clock=pixi.indexOf("'.tt-native .tt-clock-stage .tt-pixi-backdrop'");
 const header=pixi.indexOf("'.tt-native .tt-app-header .tt-pixi-backdrop'");
 assert.ok(log>0&&overview>log&&clock>overview&&header>clock);
 assert.match(pixi,/stopTimeTrackerPixi\(\)/);
 assert.match(pixi,/PIXI_DECORATION_FPS=30/);
 assert.match(pixi,/canRunTimeTrackerPixi/);
 assert.doesNotMatch(pixi,/new Worker|WebAssembly|\.style\./);
});

test('Pages includes new style after Overview without requiring a new build tool',()=>{
 assert.ok(index.indexOf('frontend/time-tracker-log-command.css')>
  index.indexOf('frontend/time-tracker-overview-command.css'));
 assert.ok(index.indexOf('frontend/time-tracker-log-admin.css')>
  index.indexOf('frontend/time-tracker-log-command.css'));
 assert.ok(styleManifest.indexOf('"frontend/time-tracker-log-admin.css"')>
  styleManifest.indexOf('"frontend/time-tracker-log-command.css"'),
  'Admin stylesheet must be included in the generated CSS bundle manifest');
 assert.match(styleBundle,/tt-log-admin-toolbar-copy/);
 assert.match(styleBundle,/tt-admin-delete-dialog/);
 assert.match(smoke,/'frontend\/time-tracker-log-admin\.css'/);
 assert.match(adminCss,/\.tt-log-admin-toolbar/);
 assert.match(adminCss,/\.tt-admin-delete-dialog/);
 assert.match(adminCss,/\.tt-admin-bulk-guidance/);
 assert.match(adminCss,/\.tt-admin-record-context/);
 assert.match(adminCss,/\.tt-admin-editor-backdrop/);
 assert.match(adminCss,/@media\(max-width:650px\)/);
 assert.match(smoke,/'frontend\/time-tracker-log-command\.css'/);
 assert.match(index,/script type="module" src="\.\/frontend\/app\.js(?:\?v=[^"]+)?"/);
});

test('Reference Log filters combine signed view, department, location, and inclusive Manila dates',()=>{
 assert.deepEqual(filterTimeTrackerLogRows(records,{view:'Active',department:'Engineering',period:'custom',start:'2026-11-04',end:'2026-11-04'},now).map(r=>r.id),['a']);
 assert.deepEqual(filterTimeTrackerLogRows(records,{view:'Completed',location:'Local Field Works',period:'last7'},now).map(r=>r.id),['b']);
 assert.equal(filterTimeTrackerLogRows(records,{department:'Finance'},now).length,0);
 const html=render({adminFullAccess:true,selectedIds:['a']});
 for(const token of ['tt-log-filter-popover','tt-log-department','tt-log-filter-apply','tt-log-filter-reset','tt-log-row-select','aria-checked="mixed"','tt-log-reference-header','tt-log-row-date'])assert.ok(html.includes(token),token);
 assert.match(html,/09:00:00 AM/);
 assert.match(html,/Nov 4, 2026/);
 assert.doesNotMatch(render(),/data-action="tt-log-row-select"/);
});


test('Attendance Log keeps status separate from clock-out time and defines every column',()=>{
 const source=readFileSync('frontend/time-tracker-log.js','utf8');
 const css=readFileSync('frontend/apps/TimeTracker/time-tracker-reference-shell.css','utf8');
 const html=render();
 assert.match(html,/<colgroup><col class="tt-log-col-check">(?:<col class="tt-log-col-[a-z]+">){11}<\/colgroup>/);
 assert.match(html,/<td colspan="11"><details class="tt-log-detail"/);
 assert.match(source,/<\/span><span class="tt-log-row-status"><span class="tt-log-badge /);
 assert.match(css,/\.tt-log-search:has\(> \.aps-search-field\) > svg \{display:none\}/);
 assert.match(css,/\.tt-log-row-clock strong \{font-size:inherit/);
 assert.match(css,/grid-template-columns:minmax\(0,9fr\) minmax\(0,12fr\) minmax\(0,9fr\) minmax\(0,9fr\) minmax\(0,10fr\) minmax\(0,8fr\) minmax\(0,10fr\) minmax\(0,8fr\) minmax\(0,6fr\) minmax\(0,6fr\) minmax\(0,10fr\)/);
 assert.match(source,/<\/span><\/span>'\+holidayCell\(r\)\+/);
});

 test('Exact Manila date intersects signed status and filters, including midnight boundary',()=>{
 const extra=[...records,{...records[0],id:'midnight',clockIn:'2026-11-03T16:00:00Z'}];
 assert.deepEqual(filterTimeTrackerLogRows(extra,{date:'2026-11-04',view:'Active'},now).map(r=>r.id),['a','midnight']);
 assert.deepEqual(filterTimeTrackerLogRows(extra,{date:'2026-11-03'},now).map(r=>r.id),['b']);
 assert.match(render({filters:{date:'2026-11-04'}}),/id="tt-log-from"[^>]*value="2026-11-04"[\s\S]*id="tt-log-to"[^>]*value="2026-11-04"/);
 });
 test('Work plan uses escaped signed text and only appears on offsite rows',()=>{
 const note='<script>plan & review</script>';
 const html=render({records:[{...records[0],location:'Offsite (Home)',workNote:note}]});
 assert.match(html,/class="tt-log-work-plan" title="&lt;script&gt;plan &amp; review&lt;\/script&gt;">&lt;script&gt;/);
 assert.doesNotMatch(html,/<script>|\[Work Plan\]/);
 assert.doesNotMatch(render({records:[{...records[0],workNote:note}]}),/class="tt-log-work-plan"/);
 });
 test('Eleven independent width-only handles use bounded static tokens',()=>{
 assert.equal((render().match(/data-tt-log-resize="/g)||[]).length,11);
 assert.equal(boundTimeTrackerLogWidth(1),96);
 assert.equal(boundTimeTrackerLogWidth(99999),960);
 assert.equal(boundTimeTrackerLogWidth(207),208);
 });

test('Log clock-in and clock-out use Philippine 12-hour time with seconds and preserve the active clock-out placeholder',()=>{
 const rows=[...records,{...records[1],id:'noon',clockOut:'2026-11-03T04:00:00Z'},
  {...records[1],id:'midnight',clockOut:'2026-11-03T16:00:00Z'}];
 const html=render({records:rows});
 const times=[...html.matchAll(/class="tt-log-row-out"[^>]*>([^<]+)<\/span>/g)].map(match=>match[1]);
 assert.deepEqual(times.sort(),['—','05:00:00 PM','12:00:00 AM','12:00:00 PM'].sort());
 assert.match(html,/class="tt-log-row-clock"[^>]*><strong>09:00:00 AM<\/strong>/);
 const clockInRows=[records[0],{...records[0],id:'in-pm',clockIn:'2026-11-04T05:30:00Z'},
  {...records[0],id:'in-noon',clockIn:'2026-11-04T04:00:00Z'},
  {...records[0],id:'in-midnight',clockIn:'2026-11-03T16:00:00Z'}];
 const clockInHtml=render({records:clockInRows});
 const clockInTimes=[...clockInHtml.matchAll(/class="tt-log-row-clock"[^>]*><strong>([^<]+)<\/strong>/g)].map(match=>match[1]);
 assert.deepEqual(clockInTimes.sort(),['09:00:00 AM','01:30:00 PM','12:00:00 PM','12:00:00 AM'].sort());
});

test('Clock-In keeps AM/PM labels correct immediately around noon and midnight in Manila',()=>{
 const rows=[
  {...records[0],id:'before-noon',clockIn:'2026-11-04T03:59:59Z'},
  {...records[0],id:'after-noon',clockIn:'2026-11-04T04:00:01Z'},
  {...records[0],id:'before-midnight',clockIn:'2026-11-04T15:59:59Z'},
  {...records[0],id:'after-midnight',clockIn:'2026-11-04T16:00:01Z'}
 ];
 const html=render({records:rows});
 const times=[...html.matchAll(/class="tt-log-row-clock"[^>]*><strong>([^<]+)<\/strong>/g)]
  .map(match=>match[1]);
 assert.deepEqual(times.sort(),[
  '11:59:59 AM','12:00:01 PM','11:59:59 PM','12:00:01 AM'
 ].sort());
});

test('Work Duration is blank until completion and deducts only actual lunch overlap',()=>{
 const active={...records[0],clockIn:'2026-11-04T00:00:00Z'};
 assert.equal(timeTrackerLogWorkDuration(active),'');
 const close=(clockOut,creditedMs)=>({...active,clockOut,status:'Completed',creditedMs});
 assert.equal(timeTrackerLogWorkDuration(close('2026-11-04T03:30:00Z',12600000)),'03:30:00');
 assert.equal(timeTrackerLogWorkDuration(close('2026-11-04T04:30:00Z',14400000)),'04:00:00');
 assert.equal(timeTrackerLogWorkDuration(close('2026-11-04T05:30:00Z',16200000)),'04:30:00');
 assert.equal(timeTrackerLogWorkDuration(close('2026-11-04T08:59:59Z',28799000)),'07:59:59');
 assert.equal(timeTrackerLogWorkDuration(close('2026-11-04T09:00:00Z',28800000)),'08:00:00');
 assert.equal(timeTrackerLogWorkDuration(close('2026-11-04T09:30:00Z',30600000)),'08:30:00');
 assert.equal(timeTrackerLogWorkDuration({...active,clockIn:'2026-11-27T00:24:12Z',
  clockOut:'2026-11-27T09:52:13Z',status:'Completed'}),'08:28:01');
 assert.equal(timeTrackerLogWorkDuration({...active,clockIn:'2026-11-04T05:00:00Z',
  clockOut:'2026-11-04T07:00:00Z',status:'Completed'}),'02:00:00');
 const closed=close('2026-11-04T10:00:00Z',32400000);
 assert.equal(timeTrackerLogWorkDuration(closed),'09:00:00');
 assert.equal(timeTrackerLogWorkDuration(close('2026-11-04T11:00:00Z',36000000)),'10:00:00');
 assert.equal(timeTrackerLogWorkDuration({...closed,workDurationMs:3600000}),'01:00:00');
 const html=render({records:[active,close('2026-11-04T05:30:00Z',16200000)]});
 assert.match(html,/class="tt-log-row-duration"[^>]*><\/span>/);
 assert.match(html,/class="tt-log-row-duration"[^>]*>04:30:00<\/span>/);
 assert.doesNotMatch(html,/data-tt-log-active-duration/);
 const styles=readFileSync('frontend/apps/TimeTracker/time-tracker-reference-shell.css','utf8');
 assert.match(styles,/data-tt-log-width-duration="96"/);
 assert.match(styles,/data-tt-log-width-duration="960"/);
});

test('Manual clock-out is limited to active records and full System Admin controls',()=>{
 const active=records[0],complete=records[1];
 const html=render({records:[active],adminEligible:true,adminFullAccess:true});
 assert.match(html,/data-action="tt-log-admin-manual-clock-out"/);
 assert.doesNotMatch(render({records:[complete],adminEligible:true,adminFullAccess:true}),/data-action="tt-log-admin-manual-clock-out"/);
 assert.doesNotMatch(render({records:[active],adminEligible:true,adminFullAccess:false}),/data-action="tt-log-admin-manual-clock-out"/);
 assert.doesNotMatch(render({records:[active]}),/data-action="tt-log-admin-manual-clock-out"/);
});

test('Clock Out appends OT only for a signed matching approved request beyond nine credited hours',()=>{
 const employee={...records[1],id:'extended',clockIn:'2026-11-03T00:00:00Z',
  clockOut:'2026-11-03T12:00:00Z',creditedMs:39600000};
 const approval={ownerId:employee.ownerId,date:'2026-11-03',status:'Approved',durationMinutes:120};
 const clockOut=(rows,requests,active=true,filters={})=>[...render({
  records:rows,otRequests:requests,otContractActive:active,filters
 }).matchAll(/class="tt-log-row-out"[^>]*>([^<]+)<\/span>/g)].map(match=>match[1]);
 assert.deepEqual(clockOut([employee],[approval]),['08:00:00 PM - OT']);
 for(const request of [
  {...approval,status:'Submitted'},{...approval,status:'Rejected'},
  {...approval,status:'Withdrawn'},{...approval,ownerId:'cloud:two'},
  {...approval,date:'2026-11-02'},{...approval,durationMinutes:0},
  {...approval,attendanceRecordId:'other-record'},
  {...approval,attendanceRecordId:employee.id,attendanceClockInAt:'2026-11-03T01:00:00Z'}
 ]){
  assert.deepEqual(clockOut([employee],[request]),['08:00:00 PM']);
 }
 assert.deepEqual(clockOut([employee],[approval],false),['08:00:00 PM']);
 assert.deepEqual(clockOut([employee],[]),['08:00:00 PM']);
 assert.deepEqual(clockOut([{...employee,clockOut:'2026-11-03T10:00:00Z'}],[approval]),['06:00:00 PM']);
 assert.deepEqual(clockOut([{...employee,workDurationMs:32400000}],[approval]),['08:00:00 PM']);
 assert.deepEqual(clockOut([{...employee,status:'Active',clockOut:null}],[approval]),['—']);
 assert.deepEqual(clockOut([{...employee,classification:'Administrative closure'}],[approval]),['08:00:00 PM']);
 assert.deepEqual(clockOut([{...employee,isOjt:true,department:'OJT'}],[approval]),['08:00:00 PM']);
 const second={...employee,id:'second',clockIn:'2026-11-03T01:00:00Z',
  clockOut:'2026-11-03T09:00:00Z',status:'Completed'};
 assert.ok(clockOut([employee,second],[approval]).every(t=>!t.endsWith(' - OT')));
 assert.ok(clockOut([employee,{...second,department:'HR'}],[approval],true,{department:'Engineering'})
  .every(t=>!t.endsWith(' - OT')));
 assert.deepEqual(clockOut([employee,second],[{...approval,attendanceRecordId:employee.id,
  attendanceClockInAt:employee.clockIn}]),['05:00:00 PM','08:00:00 PM - OT']);
 assert.deepEqual(clockOut([employee],[{...approval,otPolicy:'manual-duration-v1',isManual:true}]),
  ['08:00:00 PM - OT']);
 const overnight={...employee,clockIn:'2026-11-02T23:00:00Z',clockOut:'2026-11-03T16:00:00Z'};
 assert.deepEqual(clockOut([overnight],[approval]),['12:00:00 AM - OT']);
 assert.deepEqual(clockOut([overnight],[{...approval,date:'2026-11-04'}]),['12:00:00 AM']);
});
test('native Log route receives only signed OT snapshot data and preserves the binding timestamp',()=>{
 const ui=readFileSync('frontend/time-tracker-ui.js','utf8');
 // CP-TT-LOG-LEAVE-01: the Log also displays approved leave from the signed
 // Leave Manager snapshot. OT still comes only from the attendance snapshot.
 assert.match(ui,/renderTimeTrackerLog\(\{[\s\S]{0,120}?records:timeTrackerLogRowsWithLeave\(result,reportLeave\?\.data\),\s*otRequests:result\.otRequests\|\|\[\],otContractActive:result\.access\?\.otContractActive===true/);
 const overtime=readFileSync('frontend/time-tracker-overtime.js','utf8');
 assert.match(overtime,/attendanceClockInAt:typeof r\.attendanceClockInAt==='string'\?r\.attendanceClockInAt:null/);
});

test('reference Log keeps its grid tracks content-sized and badge widths stable at every result count',()=>{
 const reference=readFileSync('frontend/apps/TimeTracker/time-tracker-reference-shell.css','utf8');
 assert.match(reference,/\.tt-log\[data-tt-log-reference\]\s*\{[^}]*align-content:start;grid-auto-rows:max-content/);
 assert.match(reference,/\.tt-log-view-tab span\s*\{[^}]*min-inline-size:5ch[^}]*font-variant-numeric:tabular-nums/);
 assert.match(reference,/scrollbar-gutter:stable/);
 for(const filters of [{},{view:'Active'},{view:'Completed'},{view:'today'},{date:'2026-11-01'}]){
  const html=render({filters,adminFullAccess:true});
  assert.match(html,/tt-log-reference-header/);
  assert.match(html,/tt-log-flat-stats/);
  assert.match(html,/tt-log-reference-toolbar/);
 }
});

test('mobile reference Log keeps Search and Filter adjacent and expands the open panel without covering view tabs',()=>{
 const reference=readFileSync('frontend/apps/TimeTracker/time-tracker-reference-shell.css','utf8');
 const mobile=reference.slice(reference.lastIndexOf('@media(max-width:650px)'));
 assert.match(mobile,/\.tt-log-controls\s*\{[^}]*height:auto[^}]*flex-wrap:wrap/);
 assert.match(mobile,/\.tt-log-search\s*\{[^}]*flex:0 1 calc\(100% - 128px\)/);
 assert.match(mobile,/\.tt-log-filter-popover\[open\]\s*\{[^}]*position:relative[^}]*flex:1 1 100%/);
 assert.match(mobile,/\.tt-log-filter-popover\[open\]>\s*summary\s*\{[^}]*top:-47px/);
 assert.match(mobile,/\.tt-log-filter-popover\[open\]\s*\.tt-log-filter-panel\s*\{[^}]*position:static/);
});
