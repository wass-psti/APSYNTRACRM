import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {spawnSync} from 'node:child_process';
import {syncTimeTrackerClock,timeTrackerSessionElapsed} from '../time-tracker-ui.js';
import {creditedAttendanceMs} from '../time-tracker-policy.js';
import {timeTrackerNineHourThreshold} from '../time-tracker-auto-clockout.js';

const start='2026-12-02T09:21:26+08:00';
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');

test('noon screenshot reproduction: elapsed keeps moving while credited work pauses',()=>{
 const noon='2026-12-02T12:00:00+08:00';
 const now='2026-12-02T12:27:26+08:00';
 assert.equal(creditedAttendanceMs(start,noon),9514000);
 assert.equal(creditedAttendanceMs(start,now),9514000); // Original frozen 02:38:34.
 assert.equal(timeTrackerSessionElapsed(start,noon).label,'02:38:34');
 assert.equal(timeTrackerSessionElapsed(start,now).label,'03:06:00');
 assert.equal(timeTrackerSessionElapsed(start,now).progress,9514000/32400000);
 assert.equal(timeTrackerSessionElapsed(start,'2026-12-02T13:00:01+08:00').label,'03:38:35');
 assert.equal(timeTrackerNineHourThreshold(start),'2026-12-02T11:21:26.000Z');
});

test('UTC and explicit offsets represent the same instant in different device timezones',()=>{
 const moduleUrl=new URL('../time-tracker-ui.js',import.meta.url).href;
 const script=`import {timeTrackerSessionElapsed as elapsed} from ${JSON.stringify(moduleUrl)};
  const starts=['2026-12-02T01:21:26.123Z','2026-12-02T01:21:26.123+00:00',
   '2026-12-02T09:21:26.123+08:00','2026-12-01T20:21:26.123-05:00'];
  console.log(JSON.stringify(starts.map(start=>elapsed(start,'2026-12-02T04:27:26.123Z'))));`;
 for(const timezone of ['UTC','Asia/Manila','America/New_York']){
  const child=spawnSync(process.execPath,['--input-type=module','-e',script],{
   env:{...process.env,TZ:timezone},encoding:'utf8'
  });
  assert.equal(child.status,0,child.stderr);
  const values=JSON.parse(child.stdout);
  for(const value of values){
   assert.equal(value.label,'03:06:00',timezone);
   assert.deepEqual(value,values[0],timezone);
  }
 }
 assert.deepEqual(timeTrackerSessionElapsed('invalid',new Date()),{label:'00:00:00',progress:0});
 assert.deepEqual(timeTrackerSessionElapsed(start,'invalid'),{label:'00:00:00',progress:0});
 assert.deepEqual(timeTrackerSessionElapsed(start,'2026-12-02T01:00:00Z'),{label:'00:00:00',progress:0});
 assert.equal(timeTrackerSessionElapsed('2026-12-01T23:59:59+08:00','2026-12-02T00:00:01+08:00').label,'00:00:02');
});

// Execute the actual application lifecycle and event handlers with a suspended
// interval queue. Advancing wall time never runs missed callbacks on our behalf.
function harness(){
 let now=Date.parse('2026-12-02T11:59:59+08:00'),nextId=0,reads=0;
 const intervals=new Map(),nodes=new Map();
 for(const id of ['tt-clock-hours','tt-clock-minutes','tt-clock-seconds',
  'tt-session-elapsed','tt-session-progress'])
  nodes.set('#'+id,{textContent:'',dataset:{},setAttribute(key,value){this[key]=value;}});
 nodes.get('#tt-session-elapsed').dataset={clockIn:start,goalTargetMs:'32400000'};
 const total={textContent:''};
 nodes.set('[data-tt-live-total]',{dataset:{ttLiveTotal:start,creditedBase:'0'},querySelector:()=>total});
 const root={querySelector:selector=>nodes.get(selector)||null};
 const document=new EventTarget();document.hidden=false;
 const window=new EventTarget();
 const state={view:'board',tab:'attendance',ttView:'clock',
  ttAttendance:{status:'VERIFIED_READ'},context:{workspace_id:'ws',user_id:'user'},boardId:'board'};
 class ClockDate extends Date{
  constructor(...args){super(...(args.length?args:[now]));}
  static now(){return now;}
 }
 const context={state,root,document,window,Date:ClockDate,
  setInterval:callback=>{const id=++nextId;intervals.set(id,callback);return id;},
  clearInterval:id=>intervals.delete(id),isSharedOjtActor:()=>false,
  timeTrackerUi:{read:()=>({syncTimeTrackerClock:root=>syncTimeTrackerClock(root,new Date(now))})},
  syncTimeTrackerOverviewClock:()=>{},
  refreshCorrectedTimeTrackerClock:()=>{reads++;return new Promise(()=>{});},
  refreshTimeTrackerEmployeeDirectory:()=>{},checkpointTradeLinkRecovery:()=>{},
  platformSync:{visibilityChanged(){},focusChanged(){}},setBoardLoadingVisibility:()=>{},
  readMobileHomeClock:()=>{},mobileClockRead:null
 };
 const lifecycle=app.slice(app.indexOf('function maintainTimeTrackerClock(){'),
  app.indexOf('/** A periodic signed read reconciles'));
 const stop=app.slice(app.indexOf('function stopTimeTrackerClock(){'),
  app.indexOf('let ttEmployeeDirectoryInFlight'));
 const visibility=app.slice(app.indexOf("document.addEventListener('visibilitychange',()=>{"),
  app.indexOf('// An additional tab may begin a Clock action;'));
 const pageShow=app.slice(app.indexOf("window.addEventListener('pageshow',event=>{"),
  app.indexOf("window.addEventListener('resize',syncSidebarLayout)"));
 runInNewContext(`let ttClockTimer=null,ttClockSyncScope='',ttClockLastCheckAt=0;
  ${stop}\n${lifecycle}\n${visibility}\n${pageShow}
  globalThis.maintain=maintainTimeTrackerClock;globalThis.stop=stopTimeTrackerClock;`,context);
 return {context,state,document,window,nodes,total,intervals,
  elapsed:()=>nodes.get('#tt-session-elapsed').textContent,
  jump:instant=>{now=Date.parse(instant);},
  tick:()=>{for(const callback of intervals.values())callback();},
  reads:()=>reads};
}

for(const eventName of ['visibilitychange','focus','pageshow','resume']){
 test(`${eventName} immediately catches up after suspension without waiting for an API response`,()=>{
  const h=harness();h.context.maintain();
  assert.equal(h.elapsed(),'02:38:33');
  h.document.hidden=true;h.document.dispatchEvent(new Event('visibilitychange'));
  h.jump('2026-12-02T12:27:26+08:00');h.tick();
  assert.equal(h.elapsed(),'02:38:33');
  h.document.hidden=false;
  const event=new Event(eventName);if(eventName==='pageshow')event.persisted=true;
  const target=['visibilitychange','resume'].includes(eventName)?h.document:h.window;
  target.dispatchEvent(event);
  assert.equal(h.elapsed(),'03:06:00');
  assert.equal(h.total.textContent,'02:38:34');
  assert.equal(h.intervals.size,1);
  assert.ok(h.reads()>0);
  target.dispatchEvent(event);h.context.maintain();
  assert.equal(h.intervals.size,1);
 });
}

test('late ticks use wall time and the current signed session; unmount and remount do not leak intervals',()=>{
 const h=harness();h.context.maintain();
 h.jump('2026-12-02T13:30:00+08:00');h.tick();
 assert.equal(h.elapsed(),'04:08:34');
 h.nodes.get('#tt-session-elapsed').dataset.clockIn='2026-12-02T13:00:00+08:00';
 h.tick();assert.equal(h.elapsed(),'00:30:00');
 h.state.ttView='log';h.context.maintain();assert.equal(h.intervals.size,0);
 h.window.dispatchEvent(new Event('focus'));assert.equal(h.intervals.size,0);
 h.state.ttView='clock';h.context.maintain();assert.equal(h.intervals.size,1);
 h.context.stop();h.context.stop();assert.equal(h.intervals.size,0);
 h.state.ttAttendance=null;h.window.dispatchEvent(new Event('focus'));
 assert.equal(h.intervals.size,0);
});
