// CP-TT-CLOCKOUT-CONFIRM-01
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {clockOutConfirmPrompt,clockOutConfirmView,projectClockOutConfirmSnapshot,
 projectOwnClockOutConfirm,withClockOutConfirm} from '../apps/TimeTracker/time-tracker-clockout-confirm.js';
import {renderTimeTrackerNative} from '../time-tracker-ui.js';
import {renderTimeTrackerLog,timeTrackerLogActivity,timeTrackerLogCsv,timeTrackerLogDetailModel} from '../time-tracker-log.js';
import {TimeTrackerNativeClient} from '../time-tracker-native.js';

const user='a1208d7e-8d27-4f77-947a-9c6fcd742ed0',ws='00000000-0000-4000-8000-000000000001',
 board='46bf4ee7-368a-4c35-842c-8593ea1f6ac3',id='00000000-0000-4000-8000-000000000099';
const at=(d,t)=>new Date('2026-12-'+d+'T'+t+':00+08:00').toISOString();
const IN=at(17,'08:00'),OUT=at(17,'18:00');
const pending={recordId:id,clockInAt:IN,clockOutAt:OUT};
const row=(clockOutConfirm,extra={})=>({id,ownerId:'cloud:'+user,name:'Ana <b>Cruz</b>',clockIn:IN,clockOut:OUT,
 department:'Engineering',location:'Office-Base Duty',status:'Completed',classification:'On time',
 clockOutMethod:'automatic',clockOutBasis:'Automatic',creditedMs:32400000,workDurationMs:32400000,overtimeMinutes:0,
 ...(clockOutConfirm?{clockOutConfirm}:{}),...extra});
const snapshot=(confirm={enabled:true,pending},extra={})=>({status:'VERIFIED_READ',clockOnly:true,revision:5,
 access:{userId:user,workspaceId:ws,boardId:board,moduleRole:'Employee',attendanceWritesAccepted:true,
  employeeDepartment:'Engineering',shiftChanges:new Map()},
 records:[{...row(),adminRecorded:false}],otRequests:[],active:null,autoClockout:null,clockOutConfirm:confirm,...extra});

test('own state fails open: anything missing or malformed never blocks attendance',()=>{
 for(const bad of [null,undefined,{},{enabled:'true',pending},{enabled:true,pending:{recordId:'',clockInAt:IN,clockOutAt:OUT}},
  {enabled:true,pending:{recordId:id,clockInAt:'x',clockOutAt:OUT}},{enabled:false,pending}])
  assert.equal(projectOwnClockOutConfirm(bad).pending,null);
 assert.deepEqual(projectOwnClockOutConfirm({enabled:true,pending}).pending,pending);
});
test('workspace read is bound to the signed actor, workspace and board; rows to their owner',()=>{
 const raw={contract:'tt-clockout-confirm-snapshot-1',actorId:user,workspaceId:ws,boardId:board,own:{enabled:true,pending:null},
  rows:[{recordId:id,employeeId:user,confirmedAt:at(17,'19:42'),required:false}]};
 const access={userId:user,workspaceId:ws,boardId:board};
 const good=projectClockOutConfirmSnapshot(raw,access);
 assert.equal(withClockOutConfirm([row()],good)[0].clockOutConfirm.confirmedAt,at(17,'19:42'));
 assert.equal(withClockOutConfirm([row(null,{ownerId:'cloud:'+ws})],good)[0].clockOutConfirm,undefined);
 for(const k of ['actorId','workspaceId','boardId'])
  assert.equal(projectClockOutConfirmSnapshot({...raw,[k]:id},access),null);
 assert.equal(projectClockOutConfirmSnapshot({...raw,rows:[{...raw.rows[0],confirmedAt:'soon'}]},access),null);
});
test('wording: late, on time, later day, before the recorded time, and still waiting',()=>{
 const view=(d,t)=>clockOutConfirmView(row({confirmedAt:at(d,t),required:false}));
 assert.equal(view(17,'19:42').note,'1h 42m after the recorded clock-out. Not added to hours.');
 assert.equal(view(17,'19:42').badge,'Actual 07:42 PM');
 assert.equal(view(17,'18:00').badge,'');
 const next=view(18,'07:55');
 assert.ok(next.laterDay&&next.tone==='amber');assert.equal(next.badge,'Actual Dec 18');
 assert.match(next.note,/location may not be where the shift ended/);
 // Overtime approved afterwards moves the recorded time past the real one.
 assert.equal(view(17,'17:30').note,'0h 30m before the recorded clock-out.');
 assert.equal(clockOutConfirmView(row({confirmedAt:null,required:true})).badge,'No clock-out yet');
 assert.equal(clockOutConfirmView(row({confirmedAt:null,required:false})),null);
 assert.equal(clockOutConfirmView(row()),null);
 assert.match(clockOutConfirmPrompt(pending,new Date(at(17,'19:00'))).description,/Your shift was closed automatically at 06:00 PM/);
 assert.match(clockOutConfirmPrompt(pending,new Date(at(18,'07:00'))).description,/Dec 17, 08:00 AM shift .* Dec 17, 06:00 PM/);
});

// The React Clock and Log run the same checks in cp-tt-clockout-confirm-react.test.mjs.
const render=(s,extra={})=>renderTimeTrackerNative({result:s,view:'clock',now:new Date(at(17,'19:00')),...extra});
test('designated accounts never see the manual confirmation button; GPS completion is automatic',()=>{
 const s=snapshot();
 s.access.email='asenagan@watchdogautomation.com.ph';
 const html=render(s);
 assert.match(html,/Automatic clock-out pending/);
 assert.match(html,/obtaining a fresh GPS location/);
 assert.doesNotMatch(html,/data-action="tt-clockout-confirm"/);
 assert.doesNotMatch(html,/You still need to clock out/);
 const other=snapshot();
 other.access.email='employee@example.com';
 assert.match(render(other),/data-action="tt-clockout-confirm"/);
});

test('Clock: the only action is Clock out until it is done',()=>{
 const due=render(snapshot());
 assert.match(due,/You still need to clock out/);
 assert.match(due,/data-action="tt-clockout-confirm"[^>]*>Clock out</);
 assert.doesNotMatch(due,/Start session|id="tt-location"|tt-change-shift|value="clock-in"/);
 assert.doesNotMatch(due.match(/<button[^>]*tt-clockout-confirm[^>]*>/)[0],/disabled/);
 // An unassigned department blocks a clock-in, never a clock-out.
 const s=snapshot();
 assert.doesNotMatch(render({...s,access:{...s.access,employeeDepartment:null}}).match(/<button[^>]*tt-clockout-confirm[^>]*>/)[0],/disabled/);
 assert.match(render(snapshot(),{busy:true,clockStage:'location'}).match(/<button[^>]*tt-clockout-confirm[^>]*>/)[0],/disabled/);
 const clear=render(snapshot({enabled:true,pending:null}));
 assert.match(clear,/Start session/);assert.doesNotMatch(clear,/tt-clockout-confirm/);
 const before=render(snapshot(undefined,{clockOutConfirm:undefined}));
 assert.match(before,/Start session/);
 const active={...row(),clockOut:null,status:'Active',creditedMs:null};
 assert.match(render(snapshot({enabled:true,pending:null},{active,records:[active]})),/Clock out yourself when you finish/);
 assert.match(render(snapshot({enabled:false,pending:null},{active,records:[active]})),/End the current signed attendance session/);
});

test('Log: row badge, details card, Activity and CSV show the actual clock-out; hours do not move',()=>{
 const r=row({confirmedAt:at(17,'19:42'),required:false}),now=new Date(at(17,'20:00'));
 const html=renderTimeTrackerLog({records:[r],now,filters:{period:'all'},expandedRecordIds:[id]});
 assert.match(html,/tt-log-clockout-green[^>]*>Actual 07:42 PM</);
 assert.match(html,/data-tt-clockout-confirm[\s\S]*Dec 17, 07:42 PM[\s\S]*1h 42m after the recorded clock-out/);
 assert.ok(!html.includes('<b>Cruz</b>'));
 assert.deepEqual(timeTrackerLogActivity(r).map(i=>i.title).slice(1),
  ['Clocked out automatically at the end of the shift','Clocked out by Ana <b>Cruz</b>']);
 const [head,line]=timeTrackerLogCsv([r]).trim().split('\r\n');
 assert.match(head,/"Actual Clock Out","Holiday"$/);assert.match(line,/"09:00:00","Dec 17, 2026, 07:42 PM",""$/);
 assert.equal(line.replace(/,"[^"]*","[^"]*"$/,''),timeTrackerLogCsv([row()]).trim().split('\r\n')[1].replace(/,"[^"]*","[^"]*"$/,''));
 assert.match(renderTimeTrackerLog({records:[row({confirmedAt:null,required:true})],now,filters:{period:'all'}}),/No clock-out yet/);
 assert.doesNotMatch(renderTimeTrackerLog({records:[row()],now,filters:{period:'all'},expandedRecordIds:[id]}),/data-tt-clockout-confirm|tt-log-clockout-/);
});
test('a next-day fix is not reported as missing until that day was loaded',()=>{
 const r=row({confirmedAt:at(18,'07:55'),required:false});
 const read=to=>timeTrackerLogDetailModel(r,new Date(at(18,'09:00')),{gpsEligible:true,gpsData:{events:[],ranges:[{from:'2026-12-17',to}]}}).covered;
 assert.equal(read('2026-12-17'),false);assert.equal(read('2026-12-18'),true);
});

const geo={status:'captured',source:'browser-geolocation',latitude:10.3,longitude:123.9,accuracy:9,capturedAt:at(17,'19:42')};
function client(reply){
 const calls=[],context={user_id:user,workspace_id:ws,profile:{status:'active',platform_role:'employee'}};
 const api={context:async()=>context,nativeApplicationBoardContext:async()=>({userId:user,workspaceId:ws,role:'Employee',
   board:{id:board,workspace_id:ws,name:'TimeTracker Attendance'}}),
  rpc:async(name,args,options)=>{calls.push([name,args,options]);return reply;}};
 return {calls,client:new TimeTrackerNativeClient({auth:{userId:user,getVerifiedUser:async()=>({id:user,email:'a@b.c'})},api})};
}
test('client sends one write, never auto-retries it, and rejects a receipt for anyone else',async()=>{
 const receipt={contract:'tt-clockout-confirm-1',mode:'COMMITTED',actorId:user,workspaceId:ws,boardId:board,recordId:id,confirmedAt:at(17,'19:42'),clockOutAt:OUT};
 const ok=client(receipt);
 assert.equal((await ok.client.confirmClockOut(board,{recordId:id,geo})).confirmedAt,at(17,'19:42'));
 assert.equal(ok.calls.length,1);
 assert.deepEqual(ok.calls[0].slice(0,2),['timetracker_clockout_confirm',{p_board_id:board,p_record_id:id,p_geo:geo}]);
 assert.equal(ok.calls[0][2].retryUnauthorized,false);
 await assert.rejects(client({...receipt,actorId:ws}).client.confirmClockOut(board,{recordId:id,geo}),/unverified/);
 const none=client(receipt);
 await assert.rejects(none.client.confirmClockOut(board,{recordId:id,geo:{status:'denied'}}),/GPS/);
 assert.equal(none.calls.length,0);
});

// The shipped controller functions from app.js, with their services injected.
const app=readFileSync('frontend/app.js','utf8');
const cut=(from,to)=>app.slice(app.indexOf(from),app.indexOf(to,app.indexOf(from)));
function controller({confirm,capture,reads=[],attendance=snapshot(),commit}={}){
 const state={view:'board',tab:'attendance',boardId:board,board:{board:{name:'TimeTracker Attendance'}},context:{user_id:user,workspace_id:ws},
  ttAttendance:attendance,ttBusy:false,ttRunId:0,ttClockPending:null,ttError:'',ttSuccess:''};
 const log=[];
 const deps={state,auth:{isSignedIn:true},navigator:{geolocation:{}},routeSerial:1,isSharedOjtActor:()=>false,
  captureAttendanceGeo:async()=>{log.push('gps');if(capture)throw capture;return geo;},render:()=>{},
  timeTracker:{confirmClockOut:async(_b,a)=>{log.push(['confirm',a]);return confirm?confirm():{confirmedAt:at(17,'19:42')};},
   snapshot:async()=>{log.push('read');return reads.shift()||snapshot({enabled:true,pending:null});},
   commit:async()=>{log.push('commit');return commit();}},
  formatTimeTrackerAutoClockoutTime:v=>new Date(Date.parse(v)+288e5).toISOString().slice(11,16),errorMessage:e=>e.message,
  recordTimeTrackerGpsDiagnostic:()=>{},attendanceAuthFailure:()=>false,attendanceClockError:e=>e.message,
  restoreTimeTrackerClockPending:()=>{},moduleByBoardName:()=>({key:'timetracker'}),TT_LIVE_ATTENDANCE_WRITES_ACCEPTED:true,
  isTimeTrackerHomeNoteRequired:()=>false,
  // CP-TT-FIELD-LOCATION-01: the clock-in path reads the shared work-note rule.
  timeTrackerWorkNoteRule:()=>({kind:null,visible:false,required:false,label:'Work Plan',placeholder:'',message:''}),
  FormData:class{get(){return '';}},
  rememberTimeTrackerClockPending:c=>{state.ttClockPending=c;},clearTimeTrackerClockPending:()=>{state.ttClockPending=null;},
  attendanceSnapshotOutcome:s=>s.active?'STILL_ACTIVE':'CONFIRMED',ttWorkNoteDraft:{clear(){}},timeTrackerWorkNoteScope:()=>null};
 const src=cut('function reconcileTimeTrackerClock(','async function verifyTimeTrackerAttendance')+
  cut('async function submitTimeTrackerAction(',"/** Refresh only the selected intern's");
 const fns=new Function(...Object.keys(deps),src+';return {submitTimeTrackerAction,confirmTimeTrackerClockOut};')(...Object.values(deps));
 return {state,log,...fns};
}
test('Clock out records the press, refreshes, and says the hours did not change',async()=>{
 const c=controller();await c.confirmTimeTrackerClockOut();
 assert.deepEqual(c.log,['gps',['confirm',{recordId:id,geo}],'read']);
 assert.equal(c.state.ttSuccess,'Clock Out recorded at 19:42 with your location. Your shift hours still end at 18:00.');
 assert.equal(c.state.ttAttendance.clockOutConfirm.pending,null);assert.equal(c.state.ttBusy,false);
});
test('blocked location sends nothing and keeps the clock-out due',async()=>{
 const c=controller({capture:Object.assign(new Error('x'),{code:'TT_GEO_DENIED'})});await c.confirmTimeTrackerClockOut();
 assert.deepEqual(c.log,['gps']);assert.match(c.state.ttError,/location is unavailable/);
 assert.ok(c.state.ttAttendance.clockOutConfirm.pending);assert.equal(c.state.ttBusy,false);
});
test('a lost response is settled by a signed read, in both directions',async()=>{
 const lost=()=>{throw new Error('network');};
 const saved=controller({confirm:lost});await saved.confirmTimeTrackerClockOut();
 assert.match(saved.state.ttSuccess,/Clock Out recorded/);assert.equal(saved.state.ttError,'');
 const not=controller({confirm:lost,reads:[snapshot()]});await not.confirmTimeTrackerClockOut();
 assert.match(not.state.ttError,/was not recorded/);assert.equal(not.state.ttSuccess,'');
});
test('End session pressed just after the automatic closure is kept as the clock-out',async()=>{
 const active={id,location:'Office-Base Duty',department:'Engineering'};
 const c=controller({attendance:snapshot({enabled:true,pending:null},{active}),
  commit:()=>{throw new Error('No active clock-in session');},reads:[snapshot()]});
 await c.submitTimeTrackerAction({querySelector:()=>null},'clock-out');
 assert.deepEqual(c.log,['gps','commit','read',['confirm',{recordId:id,geo}],'read']);
 assert.match(c.state.ttSuccess,/^Clock Out recorded at 19:42/);
 assert.equal(c.state.ttBusy,false);assert.equal(c.state.ttClockPending,null);
});
test('a clock-in is never sent while a clock-out is due',async()=>{
 const c=controller();await c.submitTimeTrackerAction({querySelector:()=>null},'clock-in');
 assert.deepEqual(c.log,[]);
});
