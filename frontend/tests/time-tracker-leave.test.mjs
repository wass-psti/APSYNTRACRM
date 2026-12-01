import test from 'node:test';
import assert from 'node:assert/strict';
import {leaveDuration,renderLeaveManager} from '../apps/TimeTracker/time-tracker-leave.js';

test('inclusive date-only calculations exclude weekends in every browser timezone',()=>{
 assert.deepEqual(leaveDuration('2026-12-04','2026-12-07'),{calendarDays:4,workingDays:2});
 assert.deepEqual(leaveDuration('2026-12-05','2026-12-06'),{calendarDays:2,workingDays:0});
 assert.deepEqual(leaveDuration('2024-02-29','2024-02-29'),{calendarDays:1,workingDays:1});
 assert.equal(leaveDuration('2026-02-30','2026-03-01'),null);
 assert.equal(leaveDuration('2026-12-07','2026-12-04'),null);
});
const snapshot={
 actor_id:'employee',profile:{name:'Employee',department:'Engineering'},today:'2026-12-01',
 types:[{id:'vacation',name:'Vacation Leave',deduction:'working_days'}],
 employees:[{id:'employee',name:'Employee'},{id:'other',name:'Other'}],
 balances:[{employee_id:'employee',type_id:'vacation',allocated:10,used:2,remaining:8}],
 requests:[
  {id:'a',employee_id:'employee',employee_name:'Employee',department:'Engineering',type_id:'vacation',start_date:'2026-12-03',end_date:'2026-12-04',working_days:2,calendar_days:2,status:'Pending',reason:'<script>bad</script>'},
  {id:'b',employee_id:'other',employee_name:'Other',department:'HR',type_id:'vacation',start_date:'2026-12-03',end_date:'2026-12-04',working_days:2,calendar_days:2,status:'Pending',reason:'Test'}
 ],
 history:[],ledger:[],notifications:[]
};
test('employee requests expose cancellation but not reviewer controls, and escape reasons',()=>{
 const html=renderLeaveManager({...snapshot,can_review:false,requests:snapshot.requests.slice(0,1)},{tab:'requests'});
 assert.match(html,/data-status="Cancelled"/);
 assert.doesNotMatch(html,/data-lrm-action="approve"/);
 assert.doesNotMatch(html,/<script>/);
 assert.match(html,/&lt;script&gt;/);
});
test('reviewers can decide other requests, never their own',()=>{
 const html=renderLeaveManager({...snapshot,can_review:true},{tab:'requests'});
 assert.equal((html.match(/data-lrm-action="approve"/g)||[]).length,1);
 const modal=renderLeaveManager({...snapshot,can_review:true},{tab:'requests',modal:{kind:'approve',id:'b'}});
 assert.match(modal,/Approve with Pay/);
 assert.match(modal,/Approve without Pay/);
 assert.match(html,/Reject/);
 assert.match(html,/Cancel/);
});
test('pending work days remain separate from used credits',()=>{
 const html=renderLeaveManager(snapshot,{tab:'balances',modal:{kind:'file'}});
 assert.match(html,/<strong>8<\/strong> \/ 10 left/);
 assert.match(html,/Pending requests do not deduct credits/);
 assert.match(html,/name="reason" maxlength="2000" required/);
});

test('reference navigation contains four tabs and file modal is shared',()=>{
 const html=renderLeaveManager({...snapshot,can_review:true},{modal:{kind:'file'}});
 assert.equal((html.match(/data-lrm-action="tab"/g)||[]).length,4);
 assert.match(html,/Leave Manager/);
 assert.match(html,/<dialog/);
 assert.match(html,/value="Myself" readonly/);
 assert.doesNotMatch(html,/My Profile|User Guide/);
});
test('pending records do not inflate approved leave statistics',()=>{
 const html=renderLeaveManager({...snapshot,can_review:true});
 assert.match(html,/Approved this month<\/span><strong>0 days/);
 assert.match(html,/Team availability<\/span><strong>100%/);
});
