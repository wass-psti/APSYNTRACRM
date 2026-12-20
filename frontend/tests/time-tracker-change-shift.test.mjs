import test from 'node:test';
import assert from 'node:assert/strict';
import {
 projectTimeTrackerLatePolicy, shiftChangeInfo, timeTrackerArrival, timeTrackerLateMinutes,
 timeTrackerOtStartAt, timeTrackerShiftCreditStart
} from '../apps/TimeTracker/time-tracker-late-policy.js';
import {paidStartCreditedMs, shiftChangeCreditedMs, TT_SHIFT_CHANGE_MARK} from '../apps/TimeTracker/time-tracker-policy.js';

const userId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const owner='cloud:'+userId;
const at=time=>'2026-12-19T'+time+':00+08:00';
const H=3600000;
function plan(time,rule='standard',setAt=at('09:12')){
 const context={userId,workspaceId:'ws',boardId:'board'};
 return projectTimeTrackerLatePolicy({...context,actorId:userId,contract:'tt-late-policy-1',
  employees:[{userId,rule,override:null}],otDays:[],shiftChanges:[{userId,expectedAt:at(time),setAt}]},context);
}

test('early arrival is paid from the changed time; shift spans 10 hours',()=>{
 const p=plan('14:00');
 assert.equal(timeTrackerShiftCreditStart(owner,at('13:20'),p),Date.parse(at('14:00')));
 assert.equal(timeTrackerArrival(owner,at('13:20'),p),'On time');
 assert.equal(timeTrackerOtStartAt(owner,at('13:20'),p),Date.parse('2026-12-20T00:00:00+08:00'));
});

test('late after the changed time, still a full 10-hour shift from clock-in, for every rule',()=>{
 for(const rule of ['standard','extended','flexible']){
  const p=plan('14:00',rule);
  assert.equal(timeTrackerArrival(owner,at('14:00'),p),'On time');
  assert.equal(timeTrackerArrival(owner,at('14:25'),p),'Late');
  assert.equal(timeTrackerLateMinutes(owner,at('14:25'),p),25);
  assert.equal(timeTrackerOtStartAt(owner,at('14:25'),p),Date.parse('2026-12-20T00:25:00+08:00'));
 }
});

test('the break is the 5th hour of a changed shift, not 12-1 PM',()=>{
 const start=at('08:00');
 assert.equal(shiftChangeCreditedMs(start,'2026-12-19T18:00:00+08:00'),9*H);
 assert.equal(shiftChangeCreditedMs(at('14:00'),'2026-12-20T00:00:00+08:00'),9*H);
 assert.equal(shiftChangeCreditedMs(at('10:30'),at('14:00')),3.5*H); // spans noon, nothing deducted
 assert.equal(shiftChangeCreditedMs(at('14:00'),at('18:30')),4*H);  // inside the break hour
 assert.equal(paidStartCreditedMs(new Date(at('10:30')).toISOString()+TT_SHIFT_CHANGE_MARK,at('14:00')),3.5*H);
 assert.equal(paidStartCreditedMs(at('10:30'),at('14:00')),2.5*H); // regular: lunch deducted
});

test('the change covers that day and employee only, and reports when it was set',()=>{
 const p=plan('14:00');
 assert.deepEqual(shiftChangeInfo(owner,at('14:05'),p),{expectedAt:at('14:00'),setAt:at('09:12')});
 assert.equal(shiftChangeInfo(owner,'2026-12-20T14:05:00+08:00',p),null);
 assert.equal(timeTrackerArrival(owner,'2026-12-20T09:10:00+08:00',p),'Late');
 assert.equal(timeTrackerArrival('cloud:other',at('09:10'),p),'Late');
});
