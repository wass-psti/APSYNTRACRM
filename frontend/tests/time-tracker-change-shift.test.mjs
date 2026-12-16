import test from 'node:test';
import assert from 'node:assert/strict';
import {
 projectTimeTrackerLatePolicy, timeTrackerArrival, timeTrackerLateMinutes,
 timeTrackerOtStartAt, timeTrackerShiftCreditStart
} from '../apps/TimeTracker/time-tracker-late-policy.js';

const userId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const owner='cloud:'+userId;
const at=time=>'2026-12-16T'+time+':00+08:00';
function plan(time,rule='standard'){
 const context={userId,workspaceId:'ws',boardId:'board'};
 return projectTimeTrackerLatePolicy({...context,actorId:userId,contract:'tt-late-policy-1',
  employees:[{userId,rule,override:null}],otDays:[],shiftChanges:[{userId,expectedAt:at(time)}]},context);
}

test('early arrival waits for the planned start and skips lunch',()=>{
 const p=plan('09:30');
 assert.equal(timeTrackerShiftCreditStart(owner,at('07:10'),p),Date.parse(at('09:30')));
 assert.equal(timeTrackerArrival(owner,at('09:10'),p),'On time');
 assert.equal(timeTrackerOtStartAt(owner,at('07:10'),p),Date.parse(at('19:30')));
});

test('late arrival gets nine credited hours from actual start for every regular policy',()=>{
 for(const rule of ['standard','extended','flexible']){
  const p=plan('09:30',rule);
  assert.equal(timeTrackerArrival(owner,at('09:30'),p),'On time');
  assert.equal(timeTrackerArrival(owner,at('09:42'),p),'Late');
  assert.equal(timeTrackerLateMinutes(owner,at('09:42'),p),12);
  assert.equal(timeTrackerShiftCreditStart(owner,at('09:42'),p),Date.parse(at('09:42')));
  assert.equal(timeTrackerOtStartAt(owner,at('09:42'),p),Date.parse(at('19:42')));
 }
});

test('lunch overlap, overnight work and employee/day isolation',()=>{
 assert.equal(timeTrackerOtStartAt(owner,at('12:10'),plan('12:30')),Date.parse(at('22:00')));
 const p=plan('17:00');
 assert.equal(timeTrackerOtStartAt(owner,at('16:00'),p),Date.parse('2026-12-17T02:00:00+08:00'));
 assert.equal(timeTrackerArrival('cloud:other',at('09:10'),p),'Late');
 assert.equal(timeTrackerArrival(owner,'2026-12-17T09:10:00+08:00',p),'Late');
});