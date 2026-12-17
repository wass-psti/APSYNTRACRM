import test from 'node:test';
import assert from 'node:assert/strict';
import {timeTrackerReportLeaveRows,timeTrackerReportLeaveLabel,TT_LEAVE_PAID_SHIFT_MS} from '../apps/TimeTracker/time-tracker-report-leave.js';
import {renderReferenceReports} from '../time-tracker-reference-pages.js';
import {timeTrackerLogCsv} from '../time-tracker-log.js';

const leave={
 types:[{id:'vl',name:'Vacation Leave'},{id:'sl',name:'Sick Leave'}],
 employees:[{id:'u1',name:'Ana Cruz',department:'Engineering'},{id:'u2',name:'Ben Reyes',department:'Finance and Accounting'}],
 requests:[
  // Fri Dec 11 → Mon Dec 14: weekend skipped, 2 working days.
  {id:'r1',employee_id:'u1',employee_name:'Ana Cruz',type_id:'vl',status:'Approved',start_date:'2026-12-11',end_date:'2026-12-14'},
  {id:'r2',employee_id:'u2',employee_name:'Ben Reyes',type_id:'sl',status:'Approved Without Pay',start_date:'2026-12-15',end_date:'2026-12-15'},
  {id:'r3',employee_id:'u2',employee_name:'Ben Reyes',type_id:'vl',status:'Pending',start_date:'2026-12-16',end_date:'2026-12-16'},
  {id:'r4',employee_id:'u1',employee_name:'Ana Cruz',type_id:'sl',status:'Rejected',start_date:'2026-12-16',end_date:'2026-12-16'},
  {id:'r5',employee_id:'u1',employee_name:'Ana Cruz',type_id:'sl',status:'Approved',start_date:'2026-12-15',end_date:'2026-12-15'}
 ]
};
const clocked={id:'a1',ownerId:'cloud:u1',name:'Ana Cruz',department:'Engineering',location:'Office-Base Duty',
 clockIn:'2026-12-15T00:00:00Z',clockOut:'2026-12-15T10:00:00Z',classification:'On time',status:'Completed',creditedMs:9*3600000,lateMinutes:0};

test('approved leave becomes one row per working day; pending and rejected are ignored',()=>{
 const rows=timeTrackerReportLeaveRows(leave,[]);
 assert.deepEqual(rows.map(r=>r.id),['leave:r1:2026-12-11','leave:r1:2026-12-14','leave:r2:2026-12-15','leave:r5:2026-12-15']);
 assert.equal(rows[0].ownerId,'cloud:u1');
 assert.equal(rows[0].department,'Engineering');
 assert.equal(rows[0].creditedMs,TT_LEAVE_PAID_SHIFT_MS);
 assert.equal(rows[2].creditedMs,0,'without pay counts 0');
 assert.equal(timeTrackerReportLeaveLabel(rows[0]),'Vacation Leave · Paid');
 assert.equal(timeTrackerReportLeaveLabel(rows[2]),'Sick Leave · Unpaid');
 assert.deepEqual(timeTrackerReportLeaveRows(null),[]);
});

test('a paid leave day with a clock-in is flagged and counts no leave hours',()=>{
 const rows=timeTrackerReportLeaveRows(leave,[clocked]);
 const flagged=rows.find(r=>r.id==='leave:r5:2026-12-15');
 assert.equal(flagged.leave.conflict,true);
 assert.equal(flagged.creditedMs,0);
 assert.match(timeTrackerReportLeaveLabel(flagged),/clocked in — HR review/);
});

test('Reports shows leave rows with 9h regular and adds them to the totals',()=>{
 const snapshot={access:{userId:'u1',otContractActive:true,overviewDirectory:[]},records:[clocked],log:{rows:[clocked]},otRequests:[],overview:{rows:[clocked],people:[clocked]}};
 const html=renderReferenceReports(snapshot,new Date('2026-12-16T06:00:00Z'),'all',{},false,{data:leave});
 assert.match(html,/Vacation Leave · Paid/);
 assert.match(html,/Sick Leave · Unpaid/);
 assert.match(html,/On leave/);
 // 9h attendance + 2 paid leave days (18h); the conflicting leave day and unpaid day add 0.
 assert.match(html,/Regular hours<\/span><strong>27:00:00|>27:00:00</);
 assert.match(html,/Includes 2 paid leave days/);
 assert.match(html,/1 matching sessions · 4 leave days/);
 // Employee filter narrows leave rows too.
 const only=renderReferenceReports(snapshot,new Date('2026-12-16T06:00:00Z'),'all',{ownerId:'cloud:u2'},false,{data:leave});
 assert.doesNotMatch(only,/Vacation Leave · Paid/);
 assert.match(only,/Sick Leave · Unpaid/);
});

test('Reports explains when leave is still loading or failed',()=>{
 const snapshot={access:{userId:'u1',otContractActive:true,overviewDirectory:[]},records:[clocked],log:{rows:[clocked]},otRequests:[],overview:{rows:[clocked],people:[clocked]}};
 assert.match(renderReferenceReports(snapshot,new Date('2026-12-16T06:00:00Z'),'all',{},false,{data:null,error:''}),/Loading approved leave/);
 assert.match(renderReferenceReports(snapshot,new Date('2026-12-16T06:00:00Z'),'all',{},false,{data:null,error:'unavailable'}),/Leave could not be loaded/);
});

test('CSV exports leave rows in the Log columns',()=>{
 const rows=timeTrackerReportLeaveRows(leave,[]);
 const csv=timeTrackerLogCsv(rows);
 assert.match(csv,/"Ana Cruz","Engineering","Leave","2026-12-11","","","Leave","Vacation Leave \(Paid\)","09:00:00","","09:00:00","00:00:00","","09:00:00"/);
 assert.match(csv,/"Ben Reyes","Finance and Accounting","Leave","2026-12-15","","","Leave","Sick Leave \(Unpaid\)","00:00:00","","00:00:00","00:00:00","","00:00:00"/);
});
