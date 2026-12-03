import test from 'node:test';import assert from 'node:assert/strict';
import {overtimeDurationMinutes,validateDurationOvertimeDraft,validateManualDurationOvertimeDraft} from '../time-tracker-overtime.js';
const worker='ed2ef1bc-50ea-4eea-8b83-2d6ec8434797',now=new Date('2026-11-02T08:00:00Z');
test('cross-midnight duration is computed over the next calendar day',()=>{
 assert.equal(overtimeDurationMinutes('22:00','02:00'),240);
 assert.equal(overtimeDurationMinutes('23:00','01:00'),120);
 assert.equal(overtimeDurationMinutes('18:00','01:00'),null);
 assert.equal(overtimeDurationMinutes('22:00','22:00'),null);
});
test('employee overnight request keeps the original work date and requires elapsed end for yesterday',()=>{
 const r=validateDurationOvertimeDraft({date:'2026-11-01',start:'22:00',end:'02:00',reason:'Additional planned inspection work'},now);
 assert.equal(r.valid,true);assert.equal(r.date,'2026-11-01');assert.equal(r.durationMinutes,240);
 assert.equal(r.startAt,'2026-11-01T14:00:00.000Z');
 assert.equal(validateDurationOvertimeDraft({date:'2026-11-01',durationMinutes:240,reason:'Additional planned inspection work'},now).valid,false);assert.equal(r.endAt,'2026-11-01T18:00:00.000Z');
 assert.equal(validateDurationOvertimeDraft({date:'2026-11-01',start:'22:00',end:'02:00',reason:'Additional planned inspection work'},new Date('2026-11-01T17:00:00Z')).valid,false);
});
test('administrative overnight entry accepts completed historical intervals',()=>{
 const directory=[{id:worker,status:'active'}];
 const r=validateManualDurationOvertimeDraft({employeeId:worker,date:'2026-11-01',start:'22:00',end:'02:00',reason:'Emergency preparation overtime entered by an administrator'},directory,now);
 assert.equal(r.valid,true);assert.equal(r.durationMinutes,240);assert.equal(r.date,'2026-11-01');
});
