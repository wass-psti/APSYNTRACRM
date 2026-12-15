import test from 'node:test';
import assert from 'node:assert/strict';
import {projectTimeTrackerOjtView,renderTimeTrackerNative,timeTrackerOjtLiveCredit,timeTrackerSessionElapsed,timeTrackerGoalRemaining} from '../time-tracker-ui.js';
import {timeTrackerLogHours,timeTrackerLogRowsForSnapshot,timeTrackerLogCsv,timeTrackerLogOtDays,timeTrackerLogOtState,timeTrackerLogApprovedOtRecords} from '../time-tracker-log.js';
import {mergeTimeTrackerOjtOverview,projectTimeTrackerOverview,timeTrackerOverviewCsv} from '../time-tracker-overview.js';
import {renderReferenceReports,renderReferenceHours} from '../time-tracker-reference-pages.js';
import {formatTimeTrackerHoursMinutes} from '../time-tracker-duration-format.js';
import {renderTimeTrackerOjtSharedRead} from '../time-tracker-ui.js';
import {projectOjtAttendanceMetadata,projectOjtShiftPolicy,reconcileOjtAttendanceSnapshot} from '../apps/TimeTracker/time-tracker-ojt.js';

const internA='21000000-0000-4000-8000-000000000001';
const internB='21000000-0000-4000-8000-000000000002';
const selected={id:internA,name:'Clive Owen N. Delima'};
const other={id:internB,name:'Other Intern'};
const roster={mode:'SHARED_LOGIN',interns:[selected,other]};
const result={status:'VERIFIED_READ',access:{userId:'shared',moduleRole:'Employee',attendanceWritesAccepted:false},
 ojtRoster:roster,records:[{id:'shared-record'}]};
const now=new Date('2026-11-30T07:21:00.000Z');
const cliveRow={id:'41000000-0000-4000-8000-000000000001',internId:internA,
 name:selected.name,clockIn:'2026-11-30T01:00:57.000Z',clockOut:null,
 location:'Offsite (Home)',workNote:'Working on UI design for boards'};
const otherRow={id:'41000000-0000-4000-8000-000000000002',internId:internB,
 name:other.name,clockIn:'2026-11-30T02:00:00.000Z',clockOut:'2026-11-30T06:00:00.000Z',
 location:'Office-Base Duty',workNote:''};
const sharedRead={internId:internA,log:{scope:'AUTHORIZED_WORKSPACE_TEAM',rows:[]},
 internAttendance:[cliveRow,otherRow],overtime:[]};
const personalEmpty={internId:internA,name:selected.name,records:[],active:null};

test('Clive Clock hydrates an existing active session from the signed Log snapshot',()=>{
 const attendance=reconcileOjtAttendanceSnapshot(personalEmpty,sharedRead,internA);
 const view=projectTimeTrackerOjtView(result,selected,attendance,now);
 assert.equal(view.active.id,'ojt:'+cliveRow.id);
 assert.equal(view.records.length,1);
 assert.equal(view.access.attendanceWritesAccepted,false);
 assert.equal(view.access.ojtReadOnly,true);
 const html=renderTimeTrackerNative({result,ojtSelected:selected,ojtAttendance:attendance,now});
 assert.match(html,/data-session-state="active"/);
 assert.match(html,/End session/);
 assert.doesNotMatch(html,/Not clocked in/);
 assert.match(html,/Sessions today<\/span><strong>1<\/strong>/);
 assert.match(html,/data-tt-live-total=/);
 for(const tab of ['overview','clock','log','ot','reports','calendar','hours','monitor'])
  assert.ok(html.includes('data-target="'+tab+'"'),tab);
 assert.match(html,/data-action="tt-ojt-clock"/);
 assert.doesNotMatch(html,/tt-ojt-intern-select|Intern attendance|data-target="employees"|data-target="gps"/);
});

test('another intern cannot inherit Clive active session; switching back restores Clive only',()=>{
 const otherPersonal={internId:internB,name:other.name,records:[],active:null};
 const otherShared={...sharedRead,internId:internB};
 const otherAttendance=reconcileOjtAttendanceSnapshot(otherPersonal,otherShared,internB);
 const otherView=projectTimeTrackerOjtView(result,other,otherAttendance,now);
 assert.equal(otherView.active,null);
 assert.deepEqual(otherView.records.map(row=>row.id),['ojt:'+otherRow.id]);
 assert.equal(otherView.records.some(row=>row.id==='ojt:'+cliveRow.id),false);
 const otherHtml=renderTimeTrackerNative({result,ojtSelected:other,ojtAttendance:otherAttendance,now});
 assert.match(otherHtml,/data-session-state="idle"/);
 assert.match(otherHtml,/Not clocked in/);
 assert.doesNotMatch(otherHtml,/End session/);
 const cliveAgain=reconcileOjtAttendanceSnapshot(personalEmpty,sharedRead,internA);
 assert.equal(projectTimeTrackerOjtView(result,selected,cliveAgain,now).active.id,'ojt:'+cliveRow.id);
});

test('missing authoritative shared-read does not render a false idle Clock',()=>{
 const html=renderTimeTrackerNative({result,ojtSelected:selected,ojtAttendance:null,
  ojtError:'The signed shared OJT attendance read is not deployed. Apply the migration, then refresh.'});
 assert.match(html,/signed shared OJT attendance read is not deployed/i);
 assert.match(html,/data-action="tt-refresh"/);
 assert.doesNotMatch(html,/data-session-state="idle"/);
});
test('signed shared-read completion overrides a stale active personal snapshot',()=>{
 const personal={internId:internA,name:selected.name,records:[{
  id:cliveRow.id,clockIn:cliveRow.clockIn,clockOut:null,location:cliveRow.location,
  workNote:cliveRow.workNote,status:'Active'
 }],active:{id:cliveRow.id,status:'Active'}};
 const completed={...cliveRow,clockOut:'2026-11-30T07:00:00.000Z'};
 const attendance=reconcileOjtAttendanceSnapshot(personal,
  {...sharedRead,internAttendance:[completed,otherRow]},internA);
 const view=projectTimeTrackerOjtView(result,selected,attendance,now);
 assert.equal(view.active,null);
 assert.equal(view.records[0].status,'Completed');
});


test('signed OJT policy supplies the same shift-start indicator and cutoff without borrowing a shared-account policy',()=>{
 const policy={rule:'standard',shiftCreditStart:'2026-11-30T00:00:00.000Z',
  regularShiftEnd:'2026-11-30T10:00:00.000Z',scheduledCutoff:'2026-11-30T14:30:00.000Z',
  requestedOtMinutes:300,paidOtMinutes:270,scheduledRegularMs:32400000,
  scheduledOtMs:16200000,scheduledTotalMs:48600000};
 const row={...cliveRow,clockIn:'2026-11-29T23:46:33.000Z',shiftPolicy:policy};
 const attendance=reconcileOjtAttendanceSnapshot(personalEmpty,{...sharedRead,internAttendance:[row,otherRow]},internA);
 const view=projectTimeTrackerOjtView(result,selected,attendance,now);
 assert.equal(view.active.shiftPolicy.shiftCreditStart,policy.shiftCreditStart);
 assert.equal(view.autoClockout.cutoffAt,policy.scheduledCutoff);
 assert.equal(view.autoClockout.overtimeCutoffAt,policy.scheduledCutoff);
 const html=renderTimeTrackerNative({result,ojtSelected:selected,ojtAttendance:attendance,now});
 assert.match(html,/data-tt-ojt-shift-start>9-Hour Shift Starts At:/);
 assert.match(html,/9-Hour Shift Starts At: <strong>0?8:00\s*AM/i);
});
test('missing or invalid signed OJT policy does not invent a shift start',()=>{
 const row={...cliveRow,shiftPolicy:{rule:'standard',shiftCreditStart:'invalid'}};
 const attendance=reconcileOjtAttendanceSnapshot(personalEmpty,{...sharedRead,internAttendance:[row]},internA);
 const html=renderTimeTrackerNative({result,ojtSelected:selected,ojtAttendance:attendance,now});
 assert.match(html,/9-Hour Shift Starts At: <strong>Policy unavailable/);
});


test('OJT live credit excludes pre-shift time and lunch and stops at signed cutoff',()=>{
 const p={shiftCreditStart:'2026-11-30T00:00:00Z',regularShiftEnd:'2026-11-30T10:00:00Z',
  scheduledCutoff:'2026-11-30T14:30:00Z',scheduledTotalMs:48600000};
 const inAt='2026-11-29T23:46:33Z';
 assert.equal(timeTrackerOjtLiveCredit(p,'2026-11-29T23:55:00Z'),0);
 assert.equal(timeTrackerOjtLiveCredit(p,'2026-11-30T04:30:00Z'),4*3600000);
 assert.equal(timeTrackerOjtLiveCredit(p,'2026-11-30T16:00:00Z'),48600000);
 assert.equal(timeTrackerSessionElapsed(inAt,'2026-11-30T10:00:00Z',p.scheduledTotalMs,p).progress,2/3);
 assert.equal(timeTrackerGoalRemaining(inAt,'2026-11-30T10:00:00Z',p.scheduledTotalMs,p),'4h 30m to goal');
});
test('signed late and long-OT goals are not forced into regular 9–15 hour display range',()=>{
 const late={shiftCreditStart:'2026-11-30T01:00:00Z',scheduledCutoff:'2026-11-30T10:00:00Z'};
 assert.equal(timeTrackerSessionElapsed(late.shiftCreditStart,late.scheduledCutoff,8*3600000,late).progress,1);
 const long={shiftCreditStart:'2026-11-30T00:00:00Z',scheduledCutoff:'2026-12-01T06:30:00Z'};
 assert.equal(timeTrackerGoalRemaining(long.shiftCreditStart,'2026-11-30T10:00:00Z',28.5*3600000,long),'19h 30m to goal');
});


test('active OJT Log receives signed shift and OT start from admin or shared snapshot',()=>{
 const policy={shiftCreditStart:'2026-11-30T00:00:00Z',regularShiftEnd:'2026-11-30T10:00:00Z',
  scheduledCutoff:'2026-11-30T14:30:00Z',paidOtMinutes:270};
 const row={...cliveRow,shiftPolicy:policy};
 for(const snapshot of [
  {status:'VERIFIED_READ',access:{moduleRole:'System Admin'},ojtAdminAttendance:{records:[row]}},
  {status:'VERIFIED_READ',access:{moduleRole:'Employee'},sharedRead:{internAttendance:[row],log:{rows:[]}}}
 ]){
  const hours=timeTrackerLogHours(timeTrackerLogRowsForSnapshot(snapshot)[0]);
  assert.equal(hours.shiftStartAt,Date.parse(policy.shiftCreditStart));
  assert.equal(hours.otStartAt,Date.parse(policy.regularShiftEnd));
  assert.equal(hours.totalMs,null);
 }
});


test('completed OJT projections use frozen signed Regular, OT and Total instead of raw elapsed time',()=>{
 const p={rule:'standard',shiftCreditStart:'2026-11-30T00:00:00Z',regularShiftEnd:'2026-11-30T10:00:00Z',
  scheduledCutoff:'2026-11-30T14:30:00Z',requestedOtMinutes:300,paidOtMinutes:270,
  scheduledRegularMs:32400000,scheduledOtMs:16200000,scheduledTotalMs:48600000,
  policyVersion:'CP-TT-UNIFIED-OJT-POLICY-01',creditedRegularMs:32400000,creditedOtMs:7200000,creditedTotalMs:39600000};
 const row={...cliveRow,clockIn:'2026-11-29T23:46:33Z',clockOut:'2026-11-30T12:00:00Z',shiftPolicy:p};
 const attendance=reconcileOjtAttendanceSnapshot(personalEmpty,{...sharedRead,internAttendance:[row]},internA);
 const view=projectTimeTrackerOjtView(result,selected,attendance,now);
 assert.equal(view.records[0].creditedMs,39600000);
 assert.equal(view.records[0].workDurationMs,39600000);
 const hours=timeTrackerLogHours(view.log.rows.find(r=>r.id==='ojt:'+row.id));
 assert.deepEqual(hours,{regularMs:32400000,overtimeMs:7200000,totalMs:39600000,
  shiftStartAt:Date.parse(p.shiftCreditStart),otStartAt:Date.parse(p.regularShiftEnd)});
 assert.equal(projectOjtShiftPolicy({...p,creditedTotalMs:39600001}),null);
 assert.equal(projectOjtShiftPolicy({...p,creditedOtMs:18000000,creditedTotalMs:50400000}),null);
});


test('OJT attendance audit metadata is display-only and limited to twenty note changes',()=>{
 const metadata=projectOjtAttendanceMetadata({revision:3,
  manualEntry:{addedByName:'Administrator',addedByRole:'System Admin',reason:'Verified entry',addedAt:'2026-11-30T00:00:00Z',actor_id:'private-id'},
  noteHistory:Array.from({length:25},(_,i)=>({previous:'Before '+i,note:'After '+i,changedByName:'HR reviewer',changedByRole:'HR',changedAt:'2026-11-30T01:00:00Z',actor_id:'private-id'}))});
 assert.equal(metadata.revision,3);
 assert.equal(metadata.noteCorrectionAvailable,true);
 assert.equal(metadata.manualEntry.reason,'Verified entry');
 assert.equal(metadata.noteHistory.length,20);
 assert.equal(metadata.noteHistory[0].previous,'Before 5');
 assert.ok(!JSON.stringify(metadata).includes('private-id'));
 const rows=timeTrackerLogRowsForSnapshot({status:'VERIFIED_READ',access:{moduleRole:'HR'},sharedRead:{internAttendance:[{...cliveRow,...metadata}],log:{rows:[]}}});
 assert.equal(rows[0].manualEntry.addedByRole,'System Admin');
 assert.equal(rows[0].noteHistory.length,20);
 assert.equal(rows[0].revision,3);
 assert.equal(rows[0].noteCorrectionAvailable,true);
});


test('signed late rules and finalized credit agree across Log, Overview, My Hours, Reports and CSV',()=>{
 const policy={rule:'extended',shiftCreditStart:'2026-11-30T01:00:00Z',regularShiftEnd:'2026-11-30T11:00:00Z',
  scheduledCutoff:'2026-11-30T15:30:00Z',requestedOtMinutes:300,paidOtMinutes:270,
  scheduledRegularMs:32400000,scheduledOtMs:16200000,scheduledTotalMs:48600000,
  policyVersion:'CP-TT-UNIFIED-OJT-POLICY-01',creditedRegularMs:32400000,creditedOtMs:7200000,creditedTotalMs:39600000};
 const completed={...cliveRow,clockIn:'2026-11-30T01:00:00Z',clockOut:'2026-11-30T13:00:00Z',shiftPolicy:policy};
 const req={id:'ojt:request-a',ownerId:'ojt:'+internA,attendanceRecordId:'ojt:'+completed.id,
  name:selected.name,date:'2026-11-30',status:'Approved',durationMinutes:300};
 const signed={...sharedRead,ojtParity:true,internAttendance:[completed,otherRow],overtime:[req]};
 const attendance=reconcileOjtAttendanceSnapshot(personalEmpty,signed,internA);
 const at=new Date('2026-11-30T14:00:00Z');
 const view=projectTimeTrackerOjtView(result,selected,attendance,at);
 assert.equal(view.records[0].classification,'On time');
 assert.equal(view.overview.peopleCount,1);
 assert.equal(view.overview.rows[0].creditedMs,39600000);
 assert.equal(view.overview.rows[0].lateMinutes,0);
 const row=timeTrackerLogRowsForSnapshot(view).find(r=>r.ownerId==='ojt:'+internA);
 assert.deepEqual([timeTrackerLogHours(row).regularMs,timeTrackerLogHours(row).overtimeMs,timeTrackerLogHours(row).totalMs],
  [32400000,7200000,39600000]);
 assert.match(timeTrackerLogCsv([row],timeTrackerLogOtDays([req])),/"09:00:00","02:00:00"/);
 assert.match(timeTrackerOverviewCsv(view.overview.rows),/"11:00:00"/);
 assert.match(renderReferenceReports(view,at,'all',{ownerId:'ojt:'+internA}),/11:00:00/);
 assert.match(renderReferenceHours(view,at,0,'2026-11','2026-11-30'),/5h 00m/);
 assert.match(renderTimeTrackerOjtSharedRead(signed),/5 hr 00 min/);
 const days=timeTrackerLogOtDays([req]);
 assert.equal(timeTrackerLogOtState(row,days),'approved');
 assert.equal(timeTrackerLogOtState({...row,ownerId:'ojt:'+internB},days),'');
 assert.equal(timeTrackerLogOtState({...row,id:'ojt:another-record'},days),'');
 assert.equal(formatTimeTrackerHoursMinutes(1265),'21h 05m');
 assert.equal(formatTimeTrackerHoursMinutes(null),'—');
});

test('workspace Overview includes signed interns without broadening a personal scope',()=>{
 const at=new Date('2026-11-30T07:21:00Z');
 const user='31000000-0000-4000-8000-000000000001';
 const props={value:{version:1,records:[]},directory:[{id:user,display_name:'Manager',status:'active'}],userId:user,now:at};
 const base=projectTimeTrackerOverview({...props,moduleRole:'System Admin'});
 const p={rule:'standard',shiftCreditStart:'2026-11-30T00:00:00Z',regularShiftEnd:'2026-11-30T10:00:00Z',
  scheduledCutoff:'2026-11-30T10:00:00Z',requestedOtMinutes:0,paidOtMinutes:0,scheduledRegularMs:32400000,scheduledOtMs:0,scheduledTotalMs:32400000};
 const row={...cliveRow,clockIn:'2026-11-29T23:46:33Z',shiftPolicy:p};
 const broad=mergeTimeTrackerOjtOverview(base,[row,otherRow,row],at);
 assert.equal(broad.peopleCount,2);
 assert.equal(broad.activeCount,1);
 assert.equal(broad.rows.find(r=>r.ownerId==='ojt:'+internA).creditedMs,22860000);
 assert.equal(broad.rows.find(r=>r.ownerId==='ojt:'+internA).classification,'On time');
 const personal=projectTimeTrackerOverview({...props,moduleRole:'Employee'});
 assert.equal(mergeTimeTrackerOjtOverview(personal,[row,otherRow],at),personal);
});

test('a late OJT with actual credited overtime below a nine-hour total still shows OT',()=>{
 const row={id:'ojt:'+cliveRow.id,ownerId:'ojt:'+internA,isOjt:true,status:'Completed',
  clockIn:'2026-11-30T02:00:00Z',clockOut:'2026-11-30T11:00:00Z',classification:'Late',
  workDurationMs:28800000,shiftPolicy:{policyVersion:'CP-TT-UNIFIED-OJT-POLICY-01',creditedOtMs:3600000}};
 const req={ownerId:row.ownerId,attendanceRecordId:row.id,date:'2026-11-30',status:'Approved',durationMinutes:60};
 assert.equal(timeTrackerLogApprovedOtRecords([row],[req],true).has(row),true);
});
