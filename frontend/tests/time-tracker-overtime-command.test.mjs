import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 renderTimeTrackerOvertime,timeTrackerOtMetrics,TT_OT_WRITES_ACCEPTED
} from '../time-tracker-overtime.js';

// CP-TT-OT-UI-02: the screen opens on "Filed today"; these tests inspect every request.
const {renderTimeTrackerOvertime:renderOvertimeScreen}=await import('../time-tracker-overtime.js');
const renderAll=(opts={})=>renderOvertimeScreen({...opts,filters:{status:'All',...(opts.filters||{})}});

const now=new Date('2026-11-04T08:00:00.000Z');
const rows=[
 {id:'sub',name:'Employee One',ownerId:'cloud:one',date:'2026-11-04',
  status:'Submitted',start:'18:00',end:'20:00',durationMinutes:120,
  task:'Emergency engineering work'},
 {id:'approved',name:'Employee Two',ownerId:'cloud:two',date:'2026-11-02',
  status:'Approved',start:'18:00',end:'20:00',durationMinutes:120,
  task:'Extra site inspection'},
 {id:'rejected',name:'Employee Three',ownerId:'cloud:three',date:'2026-11-03',
  status:'Rejected',start:'18:00',end:'19:00',durationMinutes:60,
  task:'Nonessential overtime'},
 {id:'outside',name:'Outside Member',ownerId:'cloud:outside',date:'2026-10-20',
  status:'Approved',start:'18:00',end:'19:00',durationMinutes:60,
  task:'Outside this week'}
];
const render=opts=>renderAll({requests:rows,now,...opts});
const css=readFileSync('frontend/time-tracker-overtime-command.css','utf8');
const referenceCss=readFileSync('frontend/time-tracker-ot-reference.css','utf8');
const scene=readFileSync('frontend/time-tracker-pixi-scene.js','utf8');
const index=readFileSync('index.html','utf8');
const smoke=readFileSync('scripts/pages-smoke.mjs','utf8');
const app=readFileSync('frontend/app.js','utf8');

test('OT uses a compact, data-driven weekly reference layout without a decorative scene',()=>{
 const markup=render();
 assert.match(markup,/tt-overtime tt-overtime-command tt-ot-reference/);
 assert.match(markup,/<span>Approved \(final\)<\/span><strong>2h<\/strong>/);
 assert.match(markup,/<span>Requested<\/span><strong>5h<\/strong>/);
 assert.equal((markup.match(/class="tt-ot-reference-metric /g)||[]).length,4);
 assert.match(markup,/Awaiting approval/);
 assert.match(markup,/Rejected/);
 assert.match(markup,/tt-ot-reference-table/);
 assert.match(markup,/tt-ot-reference-avatar/);
 assert.match(markup,/Read-only workflow/);
 assert.match(markup,/data-status="All" aria-pressed="true"/);
 assert.equal((markup.match(/data-action="tt-refresh"/g)||[]).length,1);
 assert.doesNotMatch(markup,/<canvas|<script|style=|onclick=|tt-pixi-backdrop/);
 const m=timeTrackerOtMetrics(rows,{status:'All'},now);
 assert.equal(m.all.length,3);
 assert.equal(m.approvedMinutes,120);
 assert.equal(m.pendingMinutes,120);
 assert.equal(m.rejectedMinutes,60);
 assert.equal(m.visible.length,3);
 assert.match(markup,/>2h<\/strong>/);
 assert.doesNotMatch(markup,/Outside Member/);
});
test('manual historical entries remain accessible through weekly navigation',()=>{
 const history={id:'manual-history',name:'Historical Employee',ownerId:'cloud:manual',
  date:'2026-10-21',status:'Approved',start:'18:00',end:'19:00',durationMinutes:60,
  task:'Historical manual overtime record',submissionSource:'manual_admin'};
 const current=render({requests:[...rows,history],access:{moduleRole:'HR',manualOtManager:false}});
 assert.doesNotMatch(current,/Historical Employee/);
 assert.doesNotMatch(current,/tt-ot-manual-form/);
 const historical=render({requests:[...rows,history],filters:{weekOffset:-2,status:'All'}});
 assert.match(historical,/Historical Employee/);
 assert.match(historical,/Manual Entry/);
 assert.match(historical,/2 of 2 total/);
});

test('existing OT navigation, role checks, search and staged write restrictions remain',()=>{
 const employee=render({modalOpen:true,filters:{status:'Approved'}});
 for(const token of ['tt-ot-prev','tt-ot-next','tt-ot-current','tt-ot-status',
  'tt-ot-sort','tt-ot-search','tt-ot-open','tt-ot-reference-metrics','tt-ot-reference-table',
  'tt-ot-form','tt-ot-date','tt-ot-duration-hours'])
  assert.ok(employee.includes(token),token);
 assert.doesNotMatch(employee,/tt-ot-start|tt-ot-end|Overtime starts|Overtime ends/);
 assert.match(employee,/type="submit" disabled/);
 assert.doesNotMatch(employee,/data-action="tt-ot-approve"/);
 const bootstrap=render({requests:[{...rows[0],canReviewOt:true},...rows.slice(1)],access:{bootstrapApprover:true},filters:{status:'Submitted'}});
 assert.match(bootstrap,/Read-only workflow/);
 assert.match(bootstrap,/data-action="tt-ot-approve"/);
 assert.match(bootstrap,/data-action="tt-ot-approve"[^>]* disabled/);
 assert.match(bootstrap,/data-action="tt-ot-reject"[^>]* disabled/);
 assert.equal(TT_OT_WRITES_ACCEPTED,true);
 assert.match(app,/TT_OT_WRITES_ACCEPTED/);
});
test('OT metrics and request details remain escaped and accessible',()=>{
 const attack=render({requests:[{...rows[0],name:'<img src=x onerror=alert(1)>',
  task:'<svg onload=alert(1)>'}],filters:{status:'Submitted'}});
 assert.match(attack,/&lt;img/);
 assert.doesNotMatch(attack,/<img src=x|<svg onload/);
 assert.match(attack,/aria-label="Overtime records"/);
 assert.match(attack,/aria-label="TimeTracker overtime requests"/);
 assert.match(attack,/aria-pressed="true"/);
 assert.match(attack,/aria-label="Previous week"/);
 const earliest=render({filters:{weekOffset:-5200}});
 assert.match(earliest,/data-action="tt-ot-prev"[^>]* disabled/);
 const latest=render({filters:{weekOffset:5200}});
 assert.match(latest,/data-action="tt-ot-next"[^>]* disabled/);
});
test('OT stylesheet is scoped, responsive, keyboard accessible and motion safe',()=>{
 assert.match(referenceCss,/\.tt-ot-reference-row/);
 assert.match(referenceCss,/@media\(max-width:560px\)/);
 assert.match(referenceCss,/data-aps-monday-theme="dark"/);
 assert.match(css,/\.tt-ot-header\.tt-ot-command-hero\{\s*display:grid/);
 assert.match(css,/linear-gradient\(120deg,#0a1938/);
 assert.match(css,/\.tt-ot-graphics \.tt-pixi-backdrop canvas/);
 assert.match(css,/\.tt-overtime-command \.tt-ot-metrics/);
 assert.match(css,/:focus-visible/);
 assert.match(css,/@media\(max-width:1100px\)/);
 assert.match(css,/@media\(max-width:720px\)/);
 assert.match(css,/@media\(max-width:400px\)/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(css,/@media\(prefers-contrast:more\)/);
 assert.doesNotMatch(css,/@keyframes|animation:.*infinite|will-change|@import|url\(https?:/);
 assert.ok(css.split('\n').filter(x=>x.trim().startsWith('#app '))
  .every(x=>x.includes('.aps-board-shell .tt-native .tt-overtime-command')||
   x.includes('.aps-board-shell .tt-native .tt-overtime.tt-overtime-command')));
});
test('shared one-scene Pixi prioritizes Calendar and OT, preserving disposal',()=>{
 const names=['calendar-command','overtime-command','reports-command','log-command',
  'overview','clock-stage','app-header'];
 const indexes=names.map(n=>scene.indexOf("'.tt-native .tt-"+n+" .tt-pixi-backdrop'"));
 assert.ok(indexes.every(n=>n>=0),indexes.join(','));
 assert.ok(indexes.every((n,i)=>!i||n>indexes[i-1]));
 assert.match(scene,/if\(current\?\.host===host\)return current\.app!==null/);
 assert.match(scene,/stopTimeTrackerPixi\(\)/);
 assert.match(scene,/PIXI_DECORATION_FPS=30/);
 assert.match(scene,/canRunTimeTrackerPixi/);
 assert.doesNotMatch(scene,/new Worker|WebAssembly|\.style\./);
});
test('GitHub Pages registers and verifies OT CSS under strict CSP',()=>{
 assert.ok(index.indexOf('frontend/time-tracker-overtime-command.css')>
  index.indexOf('frontend/time-tracker-calendar-command.css'));
 assert.match(smoke,/'frontend\/time-tracker-overtime-command\.css'/);
 assert.match(smoke,/'frontend\/time-tracker-ot-reference\.css'/);
 assert.match(index,/style-src-attr 'none'/);
 assert.match(index,/script type="module" src="\.\/frontend\/app\.js(?:\?v=[^"]+)?"/);
});

test('OT request table adapts to its available content width',()=>{
 assert.ok(referenceCss.includes('.tt-ot-reference-table{min-width:0;container-name:tt-ot-reference-table;container-type:inline-size;'));
 assert.ok(referenceCss.includes('@container tt-ot-reference-table (max-width:1050px){'));
 assert.ok(referenceCss.includes('@container tt-ot-reference-table (max-width:560px){'));
 assert.ok(referenceCss.includes('.tt-ot-reference-labels{display:none}'));
 assert.ok(referenceCss.includes('grid-template-columns:repeat(3,minmax(0,1fr))'));
 assert.ok(referenceCss.includes('grid-template-columns:repeat(2,minmax(0,1fr))'));
});

test('OT Reason has a dedicated desktop grid track and remains readable on mobile',()=>{
 const gridLine=referenceCss.split(String.fromCharCode(10)).find(line=>line.includes('.tt-ot-reference-row{min-height:56px;grid-template-columns:'));
 const grid=gridLine?.split('grid-template-columns:')[1]?.split('}')[0]||'';
 assert.equal(grid.split('minmax(').length-1,8);
 assert.ok(referenceCss.includes('.tt-ot-reference-reason{display:grid;gap:4px;min-width:0;overflow-wrap:anywhere;line-height:1.4}'));
 assert.ok(referenceCss.includes('.tt-ot-reference-reason small{color:var(--ot-muted);font-size:11px;font-weight:600}'));
 assert.ok(referenceCss.includes('.tt-ot-reference-reason{grid-column:1/-1}'));
});
