import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatTimeTrackerClock,formatTimeTrackerDateTime,formatTimeTrackerShortDateTime,
  formatTimeTrackerWallClock,parseTimeTrackerClockInput,
  formatTimeTrackerAdminWallDateTime,parseTimeTrackerAdminWallDateTime
} from '../time-tracker-time-format.js';
import {renderTimeTrackerOvertime} from '../time-tracker-overtime.js';
import {renderTimeTrackerAdminEditor,parseTimeTrackerAdminDateTime,buildTimeTrackerAdminPatch} from '../time-tracker-record-management.js';
import {ownAttendanceCsv} from '../time-tracker-ui.js';
import {timeTrackerOverviewCsv} from '../time-tracker-overview.js';
import {timeTrackerLogCsv,timeTrackerLogApprovedOtRecords} from '../time-tracker-log.js';

test('Philippine times display hh:mm AM/PM at midnight, noon and evening',()=>{
 assert.equal(formatTimeTrackerClock('2026-11-20T16:00:00Z'),'12:00 AM');
 assert.equal(formatTimeTrackerClock('2026-11-20T04:00:00Z'),'12:00 PM');
 assert.equal(formatTimeTrackerClock('2026-11-20T10:05:07Z',{seconds:true}),'06:05:07 PM');
 assert.equal(formatTimeTrackerDateTime('2026-11-20T10:05:00Z'),'Nov 20, 2026, 06:05 PM');
 assert.equal(formatTimeTrackerShortDateTime('2026-11-20T10:05:00Z'),'Nov 20, 06:05 PM');
 assert.equal(formatTimeTrackerClock('invalid'),'—');
});
test('wall clock format remains reversible while OT filing uses requested hours directly',()=>{
 for(const [raw,shown] of [['00:00','12:00 AM'],['12:00','12:00 PM'],['18:05','06:05 PM']]){
  assert.equal(formatTimeTrackerWallClock(raw),shown);
  assert.equal(parseTimeTrackerClockInput(shown),raw);
 }
 assert.throws(()=>parseTimeTrackerClockInput('25:12'));
 assert.throws(()=>parseTimeTrackerClockInput('13:00 PM'));
 const html=renderTimeTrackerOvertime({modalOpen:true,now:new Date('2026-11-20T04:00:00Z'),
  requests:[{id:'ot',name:'Employee',date:'2026-11-20',status:'Submitted',durationMinutes:120,task:'Job'}]});
 assert.match(html,/id="tt-ot-duration-hours" name="durationHours" type="number"/);
 assert.match(html,/min="0\.5" max="6" step="0\.5"/);
 assert.match(html,/>2h<\/strong>/);
 assert.doesNotMatch(html,/tt-ot-start|tt-ot-end|Overtime starts|Overtime ends/);
 assert.doesNotMatch(html,/06:00 PM|08:00 PM|18:00|20:00/);
});
test('admin date-time display is 12-hour and converts to same server instant',()=>{
 const value='2026-11-20T18:05';
 const shown=formatTimeTrackerAdminWallDateTime(value);
 assert.equal(shown,'2026-11-20 06:05 PM');
 assert.equal(parseTimeTrackerAdminWallDateTime(shown),value);
 assert.equal(parseTimeTrackerAdminDateTime(shown),'2026-11-20T10:05:00.000Z');
 assert.equal(parseTimeTrackerAdminDateTime(value),'2026-11-20T10:05:00.000Z');
 const html=renderTimeTrackerAdminEditor({editor:{mode:'single',records:[{
  id:'id',ownerId:'cloud:user',ownerName:'Employee',
  clockIn:{timestamp:'2026-11-20T10:05:00.000Z'},clockOut:null
 }]},timeOnly:true});
 assert.match(html,/name="clockInDate" type="date" value="2026-11-20"/);
 assert.match(html,/name="clockInAt" type="text" value="06:05 PM"/);
 const form=new FormData();
 form.set('clockInDate','2026-11-20');
 form.set('clockInAt','06:06 PM');
 assert.deepEqual(buildTimeTrackerAdminPatch(form,{mode:'single',record:{
  clockIn:{timestamp:'2026-11-20T10:05:00.000Z'},clockOut:null
 }}).patch,{clockInAt:'2026-11-20T10:06:00.000Z'});
 assert.doesNotMatch(html,/datetime-local/);
});
test('all attendance CSV exports present AM/PM rather than raw ISO clock stamps',()=>{
 const row={name:'Employee',department:'Engineering',location:'Office-Base Duty',
  clockIn:'2026-11-20T10:05:00.000Z',clockOut:'2026-11-20T12:05:00.000Z',
  status:'Completed',classification:'On time',creditedMs:7200000};
 for(const csv of [ownAttendanceCsv([row]),timeTrackerOverviewCsv([row]),
   timeTrackerLogCsv([row])]){
  assert.match(csv,/06:05 PM/);
  assert.match(csv,/08:05 PM/);
  assert.doesNotMatch(csv,/2026-11-20T10:05:00/);
 }
});


test('overtime intervals display Philippine AM/PM and retain next-day indicator',()=>{
 const html=renderTimeTrackerOvertime({now:new Date('2026-11-20T04:00:00Z'),requests:[
  {id:'midnight',name:'Employee',date:'2026-11-20',status:'Approved',durationMinutes:120,task:'Midnight maintenance',intervalStartAt:'2026-11-19T16:00:00Z',intervalEndAt:'2026-11-19T18:00:00Z'},
  {id:'noon',name:'Employee',date:'2026-11-20',status:'Submitted',durationMinutes:120,task:'Noon maintenance',intervalStartAt:'2026-11-20T04:00:00Z',intervalEndAt:'2026-11-20T06:00:00Z'},
  {id:'overnight',name:'Employee',date:'2026-11-20',status:'Approved',durationMinutes:240,task:'Overnight maintenance',intervalStartAt:'2026-11-20T14:00:00Z',intervalEndAt:'2026-11-20T18:00:00Z'}]});
 assert.match(html,/12:00 AM–02:00 AM/);
 assert.match(html,/12:00 PM–02:00 PM/);
 assert.match(html,/10:00 PM–02:00 AM \(\+1 day\)/);
 assert.doesNotMatch(html,/22:00–02:00/);
});

test('attendance Log recognizes exact prior-day overnight OT binding without labeling unrelated intervals',()=>{
 const row={id:'attendance-1',ownerId:'cloud:employee',clockIn:'2026-11-26T13:00:00Z',clockOut:'2026-11-27T00:00:00Z',status:'Completed',classification:'On time'};
 const request={ownerId:row.ownerId,date:'2026-11-27',status:'Approved',durationMinutes:60,
  otPolicy:'duration-v1',attendanceRecordId:row.id,attendanceClockInAt:row.clockIn,
  intervalStartAt:'2026-11-26T23:00:00Z',intervalEndAt:'2026-11-27T00:00:00Z'};
 assert.equal(timeTrackerLogApprovedOtRecords([row],[request],true).has(row),true);
 assert.equal(timeTrackerLogApprovedOtRecords([row],[{...request,attendanceRecordId:'wrong'}],true).size,0);
 assert.equal(timeTrackerLogApprovedOtRecords([row],[{...request,intervalStartAt:'2026-11-27T03:00:00Z',intervalEndAt:'2026-11-27T04:00:00Z'}],true).size,0);
});
