import test from 'node:test';
import assert from 'node:assert/strict';
import {leaveDuration,renderLeaveManager,canFileForOthers,mountLeaveManager} from '../apps/TimeTracker/time-tracker-leave.js';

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

test('only System Admin gets the employee selector; HR and other roles self-file',()=>{
 for(const role of ['HR','Employee','Supervisor','IT Administrator']){
  const data={...snapshot,role,can_review:role==='HR'};
  assert.equal(canFileForOthers(data),false);
  assert.match(renderLeaveManager(data,{modal:{kind:'file'}}),/value="Myself" readonly/);
  assert.doesNotMatch(renderLeaveManager(data,{modal:{kind:'file'}}),/select name="employee"/);
 }
 const admin={...snapshot,role:'System Admin',can_review:true};
 assert.equal(canFileForOthers(admin),true);
 const html=renderLeaveManager(admin,{modal:{kind:'file'}});
 assert.match(html,/select name="employee"/);
 assert.match(html,/<option value="employee" selected>Myself<\/option>/);
 assert.match(html,/<option value="other">Other<\/option>/);
 assert.equal(canFileForOthers({...admin,can_review:false}),false);
});

test('same mounted scope retains content, filters and open filing modal during background reads',async t=>{
 let now=100000,reads=0,writes=0,connected=true,current=true;
 t.mock.method(Date,'now',()=>now);
 const listeners={},scope={userId:'employee',workspaceId:'workspace'};
 let receipt={...snapshot,contract:'tt-lrm-1',workspace_id:'workspace',role:'System Admin',can_review:true};
 const doc={activeElement:null,hidden:false};
 let markup='';
 const host={
  ownerDocument:doc,get isConnected(){return connected;},
  set innerHTML(v){markup=v;writes++;},get innerHTML(){return markup;},
  set textContent(v){markup=v;writes++;},
  contains(el){return !!el;},
  querySelectorAll(){return [];},
  querySelector(selector){return selector==='dialog'&&markup.includes('<dialog')?{showModal(){},addEventListener(){}}:null;},
  addEventListener(name,fn){listeners[name]=fn;}
 };
 const api={async rpc(name){assert.equal(name,'timetracker_lrm_snapshot');reads++;return receipt;}};
 const opts={api,scope,isCurrent:()=>current};
 await mountLeaveManager(host,opts);
 assert.equal(reads,1);
 const first=writes;
 now+=16000;await mountLeaveManager(host,opts);
 assert.equal(reads,2);assert.equal(writes,first);
 const click=(action,extra={})=>listeners.click({target:{closest:()=>({dataset:{lrmAction:action,...extra}})}});
 click('tab',{tab:'requests'});click('status',{status:'Pending'});
 click('file');assert.match(markup,/<dialog/);
 const openWrites=writes;
 receipt={...receipt,requests:[...receipt.requests,{...receipt.requests[0],id:'c'}]};
 now+=16000;await mountLeaveManager(host,opts);
 assert.equal(reads,3);assert.equal(writes,openWrites);assert.match(markup,/<dialog/);
 click('close');assert.doesNotMatch(markup,/<dialog/);assert.match(markup,/Pending 3/);
 assert.match(markup,/data-status="Pending" aria-pressed="true"/);
 click('file');receipt={...receipt,role:'Employee',can_review:false,employees:[],requests:receipt.requests.filter(r=>r.employee_id==='employee')};
 now+=16000;await mountLeaveManager(host,opts);
 assert.doesNotMatch(markup,/<dialog/);assert.doesNotMatch(markup,/data-lrm-action="approve"/);
 current=false;connected=false;const before=reads;
 now+=16000;await mountLeaveManager(host,opts);assert.equal(reads,before);
});
