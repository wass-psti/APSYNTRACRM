import test from 'node:test';
import assert from 'node:assert/strict';
import {renderTimeTrackerOvertime} from '../time-tracker-overtime.js';
import {ojtClosureLabel} from '../apps/TimeTracker/time-tracker-ojt.js';
import {buildTimeTrackerOjtAdminPatch} from '../apps/TimeTracker/time-tracker-ojt-admin-editor.js';
import {timeTrackerSessionElapsed} from '../time-tracker-ui.js';
import {creditedAttendanceMs} from '../time-tracker-policy.js';

// CP-TT-OT-UI-02: the screen opens on "Filed today"; these tests inspect every request.
const {renderTimeTrackerOvertime:renderOvertimeScreen}=await import('../time-tracker-overtime.js');
const renderAll=(opts={})=>renderOvertimeScreen({...opts,filters:{status:'All',...(opts.filters||{})}});

test('intern filing identifies the exact session, including two clock-ins on the same day',()=>{
 const html=renderAll({modalOpen:true,access:{otContractActive:true,
  durationOtContractActive:true,internSessions:[
   {id:'ojt:first',clockIn:'2026-11-23T00:00Z',status:'Completed'},
   {id:'ojt:second',clockIn:'2026-11-23T05:00Z',status:'Active'}
  ]},form:{recordId:'ojt:second'}});
 assert.match(html,/name="recordId" required/);
 assert.match(html,/value="ojt:first"/);
 assert.match(html,/value="ojt:second" selected/);
 assert.doesNotMatch(html,/id="tt-ot-date"/);
});
test('wall time advances through PHT lunch while credited time pauses',()=>{
 const start='2026-11-23T00:00Z', noon='2026-11-23T04:00Z', half='2026-11-23T04:30Z';
 assert.notEqual(timeTrackerSessionElapsed(start,noon).label,timeTrackerSessionElapsed(start,half).label);
 assert.equal(creditedAttendanceMs(start,noon),creditedAttendanceMs(start,half));
 assert.equal(creditedAttendanceMs(start,'2026-11-23T10:00Z'),9*3600000);
});
test('closure labels require explicit evidence, including historically missing metadata',()=>{
 assert.deepEqual(['nine_credited_hours','approved_overtime','intern','administrator',undefined].map(ojtClosureLabel),[
  'Automatic – Nine credited hours','Automatic – Approved overtime','Manual – Intern','Manual – Administrator',
  'Unknown – Historical record without sufficient provenance'
 ]);
});
test('a timestamp correction requires a nonblank reason',()=>{
 const form=new FormData();
 form.set('clockInAt','2026-11-23 08:30 AM');
 form.set('reason','  ');
 assert.throws(()=>buildTimeTrackerOjtAdminPatch(form,{timeOnly:true,
  record:{clockIn:'2026-11-23T00:00:00Z',clockOut:null}}),/correction reason/);
});
