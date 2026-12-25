import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {timeTrackerWorkNoteRule,isTimeTrackerWorkNoteRequired,isTimeTrackerFieldLocation,
 timeTrackerWorkNoteLabel,isTimeTrackerHomeNoteRequired,TT_FIELD_LOCATIONS}
 from '../time-tracker-offsite-note.js';
import {timeTrackerLogLeaveRows,timeTrackerReportLeaveRows,TT_LEAVE_PAID_SHIFT_MS}
 from '../apps/TimeTracker/time-tracker-report-leave.js';
import {timeTrackerLogRowsForSnapshot,timeTrackerLogRowsWithLeave,filterTimeTrackerLogRows,timeTrackerLogSummary,
 timeTrackerLogCsv,TT_LOG_STATUSES,renderTimeTrackerLog} from '../time-tracker-log.js';
import {buildManualAttendanceEntry} from '../apps/TimeTracker/time-tracker-manual-attendance.js';

// ---------------------------------------------------------------------------
// CP-TT-FIELD-LOCATION-01 — the Specific Field Works Location rule.
// ---------------------------------------------------------------------------

test('every field work location requires the place, with no account exemption',()=>{
 assert.deepEqual([...TT_FIELD_LOCATIONS],
  ['Local Field Works','Out of Town Assignment','International Field Assignments']);
 for(const location of TT_FIELD_LOCATIONS){
  const rule=timeTrackerWorkNoteRule(location,'asenagan@watchdogautomation.com.ph');
  assert.equal(rule.kind,'field-location');
  assert.equal(rule.required,true,location+' must require a place');
  assert.equal(rule.visible,true);
  assert.equal(rule.label,'Specific Field Works Location');
  assert.equal(rule.message,'Specific Field Works Location is required for '+location+'.');
  assert.equal(isTimeTrackerFieldLocation(location),true);
  assert.equal(timeTrackerWorkNoteLabel(location),'Specific Field Works Location');
 }
});

test('Offsite (Home) keeps its work plan and its two account exemptions',()=>{
 const rule=timeTrackerWorkNoteRule('Offsite (Home)','someone@watchdogautomation.com.ph');
 assert.equal(rule.kind,'work-plan');
 assert.equal(rule.required,true);
 assert.equal(rule.label,'Work Plan');
 assert.equal(rule.message,'Work Plan is required for Offsite (Home).');
 const exempt=timeTrackerWorkNoteRule('Offsite (Home)','asenagan@watchdogautomation.com.ph');
 assert.equal(exempt.required,false);
 assert.equal(exempt.visible,false,'an exempt account sees no work plan field');
 // The original helper keeps working for callers that have not migrated.
 assert.equal(isTimeTrackerHomeNoteRequired('Offsite (Home)','mvasquez@watchdogautomation.com.ph'),false);
 assert.equal(isTimeTrackerHomeNoteRequired('Local Field Works'),false,
  'the home helper must not claim field locations');
});

test('Office-Base Duty asks for nothing',()=>{
 const rule=timeTrackerWorkNoteRule('Office-Base Duty','someone@watchdogautomation.com.ph');
 assert.equal(rule.kind,null);
 assert.equal(rule.visible,false);
 assert.equal(rule.required,false);
 assert.equal(isTimeTrackerWorkNoteRequired('Office-Base Duty'),false);
 assert.equal(timeTrackerWorkNoteLabel('Office-Base Duty'),'Work Plan');
});

test('HR and System Admin manual entries must carry the place for field work',()=>{
 const roster=[{id:'5f1d4e9c-0b3a-4c2d-9e7f-1a2b3c4d5e6f',type:'regular',active:true}];
 const base={employeeId:roster[0].id,employeeType:'regular',date:'2026-12-21',
  clockInTime:'08:00',status:'completed',clockOutMode:'actual',clockOutTime:'17:00',
  reason:'Employee forgot to clock in'};
 const now=new Date('2026-12-22T10:00:00+08:00');
 assert.throws(()=>buildManualAttendanceEntry({...base,location:'Local Field Works'},{now,roster}),
  /Specific Field Works Location is required for Local Field Works\./);
 const entry=buildManualAttendanceEntry(
  {...base,location:'Local Field Works',workNote:'Shangri-La Mactan, Cebu'},{now,roster});
 assert.equal(entry.workNote,'Shangri-La Mactan, Cebu');
 assert.equal(entry.location,'Local Field Works');
 // Office work is unchanged.
 assert.equal(buildManualAttendanceEntry({...base,location:'Office-Base Duty'},{now,roster}).workNote,null);
});

test('the clock screens label one note field by work location',()=>{
 const legacy=readFileSync(new URL('../time-tracker-ui.js',import.meta.url),'utf8');
 const react=readFileSync(new URL('../apps/TimeTracker/ui/components/TimeTrackerClockScreen.js',import.meta.url),'utf8');
 for(const [name,source] of [['legacy',legacy],['react',react]]){
  assert.match(source,/timeTrackerWorkNoteRule/,name+' clock screen must use the shared rule');
  assert.doesNotMatch(source,/placeholder: "Describe your offsite work plan"/,
   name+' must not hard-code the work-plan placeholder');
 }
});

// ---------------------------------------------------------------------------
// CP-TT-LOG-LEAVE-01 — approved leave as read-only rows in the Log.
// ---------------------------------------------------------------------------

const employee='7c9b2a10-3d4e-4f58-9a6b-0c1d2e3f4a5b';
const leaveSnapshot={
 types:[{id:'vacation',name:'Vacation Leave'},{id:'sick',name:'Sick Leave'}],
 employees:[{id:employee,department:'Engineering'}],
 requests:[
  // Thu 17 Dec 2026 to Mon 21 Dec 2026: Sat 19 and Sun 20 are not working days.
  {id:'r1',employee_id:employee,employee_name:'Fabian D. Cataytay',type_id:'vacation',
   status:'Approved',start_date:'2026-12-17',end_date:'2026-12-21'},
  {id:'r2',employee_id:employee,employee_name:'Fabian D. Cataytay',type_id:'sick',
   status:'Approved Without Pay',start_date:'2026-12-22',end_date:'2026-12-22'},
  {id:'r3',employee_id:employee,employee_name:'Fabian D. Cataytay',type_id:'vacation',
   status:'Pending',start_date:'2026-12-23',end_date:'2026-12-23'},
  {id:'r4',employee_id:employee,employee_name:'Fabian D. Cataytay',type_id:'vacation',
   status:'Rejected',start_date:'2026-12-24',end_date:'2026-12-24'},
  {id:'r5',employee_id:employee,employee_name:'Fabian D. Cataytay',type_id:'vacation',
   status:'Cancelled',start_date:'2026-12-28',end_date:'2026-12-28'}
 ]
};

test('only approved leave is projected, and weekends inside it are not',()=>{
 const rows=timeTrackerLogLeaveRows(leaveSnapshot);
 const days=rows.map(r=>String(r.clockIn).slice(0,10)).sort();
 assert.deepEqual(days,['2026-12-17','2026-12-18','2026-12-21','2026-12-22'],
  'Sat 19 and Sun 20 are excluded; pending, rejected and cancelled never appear');
 for(const row of rows){
  assert.equal(row.isLeave,true);
  assert.equal(row.isReadOnly,true);
  assert.equal(row.status,'Leave','never Active or Completed');
  assert.equal(row.clockOut,null,'a leave day has no clock-out');
  assert.equal(row.location,'Leave');
  assert.equal(row.department,'Engineering');
 }
});

test('paid leave counts nine hours; approved-without-pay counts none',()=>{
 const rows=timeTrackerLogLeaveRows(leaveSnapshot);
 const paid=rows.find(r=>r.clockIn.startsWith('2026-12-17'));
 const unpaid=rows.find(r=>r.clockIn.startsWith('2026-12-22'));
 assert.equal(paid.creditedMs,TT_LEAVE_PAID_SHIFT_MS);
 assert.equal(paid.workDurationMs,TT_LEAVE_PAID_SHIFT_MS);
 assert.equal(paid.statusLabel,'Vacation Leave · Paid');
 assert.equal(unpaid.creditedMs,0);
 assert.equal(unpaid.statusLabel,'Sick Leave · Unpaid');
});

test('a leave day with a clock-in is flagged for HR and counts nothing',()=>{
 const attendance=[{id:'a1',ownerId:'cloud:'+employee,name:'Fabian D. Cataytay',
  clockIn:'2026-12-17T08:52:41+08:00',clockOut:'2026-12-17T18:00:00+08:00',
  status:'Completed',location:'Local Field Works',department:'Engineering'}];
 const row=timeTrackerLogLeaveRows(leaveSnapshot,attendance)
  .find(r=>r.clockIn.startsWith('2026-12-17'));
 assert.equal(row.leave.conflict,true);
 assert.equal(row.creditedMs,0,'the day is never paid twice');
 assert.equal(row.statusLabel,'Vacation Leave · clocked in — HR review');
});

test('the Log merges leave with attendance and leaves mutation rows untouched',()=>{
 const snapshot={status:'VERIFIED_READ',log:{rows:[{id:'a1',ownerId:'cloud:'+employee,
  name:'Fabian D. Cataytay',clockIn:'2026-12-16T08:07:00+08:00',clockOut:'2026-12-16T18:00:00+08:00',
  status:'Completed',location:'Office-Base Duty',department:'Engineering'}]}};
 const merged=timeTrackerLogRowsWithLeave(snapshot,leaveSnapshot);
 assert.equal(merged.length,5,'one attendance row plus four approved leave days');
 assert.equal(timeTrackerLogRowsWithLeave(snapshot,null).length,1,
  'without a leave read the Log is exactly as before');
 // The actual mutation projection remains attendance-only, even after rendering leave.
 assert.deepEqual(timeTrackerLogRowsForSnapshot(snapshot).map(r=>r.id),['a1']);
 assert.equal(merged.filter(r=>r.leave).every(r=>r.id.startsWith('leave:')),true);
 assert.equal(timeTrackerLogRowsForSnapshot(snapshot).some(r=>r.leave),false);
});

test('leave rows answer the Log filters, counts and totals correctly',()=>{
 const snapshot={status:'VERIFIED_READ',log:{rows:[{id:'a1',ownerId:'cloud:'+employee,
  name:'Fabian D. Cataytay',clockIn:'2026-12-16T08:07:00+08:00',clockOut:'2026-12-16T18:00:00+08:00',
  status:'Completed',classification:'Late',location:'Office-Base Duty',department:'Engineering',
  creditedMs:8*3600000}]}};
 const rows=timeTrackerLogRowsWithLeave(snapshot,leaveSnapshot);
 const now=new Date('2026-12-23T09:00:00+08:00');
 const summary=timeTrackerLogSummary(rows,now);
 assert.equal(summary.sessions,5,'All sessions includes leave days');
 assert.equal(summary.completed,1,'Completed counts only real sessions');
 assert.equal(summary.active,0,'leave is never Active');
 assert.equal(summary.leave,4);
 assert.equal(summary.creditedMs,8*3600000+3*TT_LEAVE_PAID_SHIFT_MS,
  'three paid leave days are counted hours; the unpaid day is not');
 // The new status filter isolates leave.
 assert.equal(TT_LOG_STATUSES.some(([id,label])=>id==='Leave'&&label==='On leave'),true);
 const onlyLeave=filterTimeTrackerLogRows(rows,{status:'Leave',view:'all'},now);
 assert.equal(onlyLeave.length,4);
 assert.equal(filterTimeTrackerLogRows(rows,{status:'Completed',view:'all'},now).length,1);
 assert.equal(filterTimeTrackerLogRows(rows,{view:'Active'},now).length,0);
 // Searching by leave type finds the day.
 assert.equal(filterTimeTrackerLogRows(rows,{search:'sick leave',view:'all'},now).length,1);
 // A specific date shows that day only.
 assert.equal(filterTimeTrackerLogRows(rows,{date:'2026-12-21',view:'all'},now).length,1);
});

test('exported CSV names the leave type and its hours',()=>{
 const csv=timeTrackerLogCsv(timeTrackerLogLeaveRows(leaveSnapshot));
 assert.match(csv,/"Vacation Leave \(Paid\)"/);
 assert.match(csv,/"Sick Leave \(Unpaid\)"/);
 assert.match(csv,/"Leave"/);
 assert.doesNotMatch(csv,/Pending/);
});

test('Reports and the Log project the same approved leave',()=>{
 const report=timeTrackerReportLeaveRows(leaveSnapshot);
 const log=timeTrackerLogLeaveRows(leaveSnapshot);
 assert.deepEqual(log.map(r=>r.id),report.map(r=>r.id));
 assert.deepEqual(log.map(r=>r.creditedMs),report.map(r=>r.creditedMs));
});

// CP-TT-LOG-ROW-UNDEFINED-01: "All sessions" with a leave day in range threw
// "row is not defined" (the leave row's Holiday cell used the wrong variable).
test('the Log renders leave rows with an (empty) Holiday cell in both renderers',async()=>{
 const snapshot={status:'VERIFIED_READ',log:{rows:[{id:'a1',ownerId:'cloud:'+employee,
  name:'Fabian D. Cataytay',clockIn:'2026-12-16T08:07:00+08:00',clockOut:'2026-12-16T18:00:00+08:00',
  status:'Completed',location:'Office-Base Duty',department:'Engineering'}]}};
 const records=timeTrackerLogRowsWithLeave(snapshot,leaveSnapshot);
 records[1]={...records[1],holiday:{name:'Rizal Day',kind:'regular',label:'Regular holiday',short:'Regular holiday',tone:'regular',local:false}};
 const now=new Date('2026-12-26T04:00:00Z');
 for(const view of ['all','completed','today']){
  const html=renderTimeTrackerLog({records,now,filters:{view},scope:'AUTHORIZED_HISTORY'});
  assert.doesNotMatch(html,/is not defined/);
  if(view==='all'){
   assert.equal((html.match(/data-tt-leave="true"/g)||[]).length,4);
   assert.equal((html.match(/<span class="tt-log-row-holiday"/g)||[]).length,5,'every row keeps the Holiday cell');
   assert.match(html,/tt-log-leave-row[\s\S]*?<span class="tt-log-row-holiday" title="[^"]*Rizal Day/);
  }
 }
 const {createElement}=await import('react');
 const {renderToStaticMarkup}=await import('react-dom/server');
 const {LogLeaveRow}=await import('../apps/TimeTracker/ui/components/TimeTrackerLogRegister.js');
 const react=renderToStaticMarkup(createElement('table',null,createElement('tbody',null,
  createElement(LogLeaveRow,{row:records[1],visible:true}))));
 assert.match(react,/data-tt-leave="true"/);
 assert.match(react,/<span class="tt-log-row-holiday" title="[^"]*Rizal Day/);
});
