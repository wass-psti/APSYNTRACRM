import test from 'node:test';
import assert from 'node:assert/strict';
import {leaveDuration,renderLeaveManager,canFileForOthers,mountLeaveManager,filterLeaveRequests,leaveDateWindow,leaveStatusLabel} from '../apps/TimeTracker/time-tracker-leave.js';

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
 const html=renderLeaveManager({...snapshot,role:'HR',can_review:true},{tab:'requests'});
 assert.equal((html.match(/data-lrm-action="approve"/g)||[]).length,1);
 const modal=renderLeaveManager({...snapshot,role:'HR',can_review:true},{tab:'requests',modal:{kind:'approve',id:'b'}});
 assert.match(modal,/Approve with Pay/);
 assert.match(modal,/Approve without Pay/);
 assert.match(html,/Reject/);
 assert.match(html,/Cancel/);
});
test('System Admin retains read-only visibility of all leave balances',()=>{
 const admin={
  ...snapshot,role:'System Admin',can_review:false,can_view_all_balances:true,
  balances:[
   ...snapshot.balances,
   {employee_id:'other',type_id:'vacation',allocated:12,used:3,remaining:9}
  ],
  ledger:[{employee_id:'other',kind:'deduction',used_delta:1,created_at:'2026-01-01T00:00:00Z'}]
 };
 const html=renderLeaveManager(admin,{tab:'balances'});
 assert.match(html,/Other/);
 assert.match(html,/Employees/);
 assert.doesNotMatch(html,/data-lrm-action="adjust"/);
});
test('HR retains full leave balance administration',()=>{
 const hr={...snapshot,role:'HR',can_review:true,can_view_all_balances:true};
 const html=renderLeaveManager(hr,{tab:'balances'});
 assert.match(html,/data-lrm-action="adjust"/);
});
test('pending work days remain separate from used credits',()=>{
 const html=renderLeaveManager({...snapshot,can_view_all_balances:true},{tab:'balances',modal:{kind:'file'}});
 assert.match(html,/<strong>8<\/strong> \/ 10 left/);
 assert.match(html,/Pending requests do not deduct credits/);
 assert.match(html,/name="reason" maxlength="2000" required/);
});

test('navigation: Dashboard, My Profile, All Requests, and Balances only for HR and System Admin',()=>{
 const html=renderLeaveManager({...snapshot,role:'HR',can_review:true,can_view_all_balances:true},{modal:{kind:'file'}});
 assert.deepEqual([...html.matchAll(/data-tab="([a-z]+)"/g)].map(m=>m[1]),['dashboard','profile','requests','balances']);
 assert.match(html,/>All Requests 2</);
 assert.doesNotMatch(html,/data-tab="history"|User Guide/);
 assert.match(html,/<dialog/);
 assert.match(html,/select name="employee"/);
 const employee=renderLeaveManager({...snapshot,role:'Employee',can_view_all_balances:false});
 assert.deepEqual([...employee.matchAll(/data-tab="([a-z]+)"/g)].map(m=>m[1]),['dashboard','profile','requests']);
 // A stale Balances tab falls back to the employee's own profile.
 assert.match(renderLeaveManager({...snapshot,can_view_all_balances:false},{tab:'balances'}),/tt-lrm-profile/);
});

test('My Profile shows only the signed-in employee’s requests and balances',()=>{
 const html=renderLeaveManager({...snapshot,role:'Employee',can_view_all_balances:false,
  balances:[...snapshot.balances,{employee_id:'other',type_id:'vacation',allocated:15,used:0,remaining:15}]},{tab:'profile'});
 assert.match(html,/Leave balances/);
 assert.match(html,/<strong>Vacation Leave<\/strong><small>2 used \/ 10 total<\/small><\/div><b class="">8<\/b>/);
 assert.doesNotMatch(html,/>15</);
 assert.match(html,/My leave requests <small>1<\/small>/);
 assert.doesNotMatch(html,/>Other</);
 assert.match(html,/<dt>Pending<\/dt><dd>1<\/dd>/);
});

test('dashboard lists who is away today, not this week',()=>{
 const html=renderLeaveManager({...snapshot,today:'2026-12-03',requests:[
  {...snapshot.requests[1],status:'Approved',start_date:'2026-12-02',end_date:'2026-12-04'},
  {...snapshot.requests[0],status:'Approved',start_date:'2026-12-04',end_date:'2026-12-04'}]});
 assert.match(html,/Away today · /);
 assert.doesNotMatch(html,/Away this week/);
 const away=html.slice(html.indexOf('Away today'));
 assert.match(away,/<strong>Other<\/strong>/);
 assert.match(away,/Back after/);
 assert.doesNotMatch(away,/<strong>Employee<\/strong>/);
 assert.match(renderLeaveManager({...snapshot,requests:[]}),/Everyone is in today/);
});
test('pending records do not inflate approved leave statistics',()=>{
 const html=renderLeaveManager({...snapshot,role:'HR',can_review:true});
 assert.match(html,/Approved this month<\/span><strong>0 days/);
 assert.match(html,/Team availability<\/span><strong>100%/);
});

test('only HR gets the employee selector; System Admin and other roles self-file',()=>{
 for(const role of ['System Admin','Employee','Supervisor','IT Administrator']){
  const data={...snapshot,role,can_review:false};
  assert.equal(canFileForOthers(data),false);
  assert.match(renderLeaveManager(data,{modal:{kind:'file'}}),/value="Myself" readonly/);
  assert.doesNotMatch(renderLeaveManager(data,{modal:{kind:'file'}}),/select name="employee"/);
 }
 const hr={...snapshot,role:'HR',can_review:true};
 assert.equal(canFileForOthers(hr),true);
 const html=renderLeaveManager(hr,{modal:{kind:'file'}});
 assert.match(html,/select name="employee"/);
 assert.match(html,/<option value="employee" selected>Myself<\/option>/);
 assert.match(html,/<option value="other">Other<\/option>/);
 assert.equal(canFileForOthers({...hr,can_review:false}),false);
});
test('System Admin cannot review or file for others even if a stale reviewer flag is true',()=>{
 const data={...snapshot,role:'System Admin',can_review:true};
 assert.equal(canFileForOthers(data),false);
 const html=renderLeaveManager(data,{tab:'requests'});
 assert.doesNotMatch(html,/data-lrm-action="approve"/);
 assert.doesNotMatch(html,/data-lrm-action="reject"/);
});

test('same mounted scope retains content, filters and open filing modal during background reads',async t=>{
 let now=100000,reads=0,writes=0,connected=true,current=true;
 t.mock.method(Date,'now',()=>now);
 const listeners={},scope={userId:'employee',workspaceId:'workspace'};
 let receipt={...snapshot,contract:'tt-lrm-1',workspace_id:'workspace',role:'HR',can_review:true};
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

const decided={...snapshot,can_review:true,actor_id:'hr',role:'HR',
 types:[...snapshot.types,{id:'official',name:'Official Business / Leave',deduction:'none'},{id:'paternity_maternity',name:'Paternity/Maternity Leave',deduction:'unconfigured'}],
 requests:[
  ...snapshot.requests,
  {id:'c',employee_id:'other',employee_name:'Other',type_id:'vacation',start_date:'2026-11-03',end_date:'2026-11-04',working_days:2,calendar_days:2,status:'Approved Without Pay',reason:'Family trip',reviewed_by:'hr',reviewed_at:'2026-11-01T02:00:00Z'},
  {id:'d',employee_id:'other',employee_name:'Other',type_id:'vacation',start_date:'2026-10-05',end_date:'2026-10-05',working_days:1,calendar_days:1,status:'Rejected',reason:'Errand',reviewed_by:'hr',reviewed_at:'2026-10-01T02:00:00Z',review_comment:'Peak week'}
 ],
 history:[{request_id:'c',new_status:'Approved Without Pay',actor_name:'Helen HR',created_at:'2026-11-01T02:00:00Z'},{request_id:'d',new_status:'Rejected',actor_name:'Helen HR',created_at:'2026-10-01T02:00:00Z',comment:'Peak week'}]
};
test('Requests shows reason before dates and who decided each request',()=>{
 const html=renderLeaveManager(decided,{tab:'requests'});
 const head=html.slice(html.indexOf('<thead>'),html.indexOf('</thead>'));
 assert.ok(head.indexOf('Reason')<head.indexOf('Dates'));
 assert.match(head,/Decided by/);
 assert.match(html,/Helen HR/);
 assert.match(html,/Awaiting review/);
 assert.match(html,/Approved without Pay/);
 assert.match(html,/How leave approval works/);
 assert.match(html,/data-lrm-action="export"/);
});
test('Requests carries the former History filters with a simple date preset',()=>{
 const html=renderLeaveManager(decided,{tab:'requests'});
 assert.match(html,/data-lrm-range/);
 assert.match(html,/data-lrm-type/);
 assert.doesNotMatch(html,/data-lrm-from/);
 assert.match(renderLeaveManager(decided,{tab:'requests',range:'custom'}),/data-lrm-from/);
 assert.deepEqual(leaveDateWindow('last_month','2026-12-07'),['2026-11-01','2026-11-30']);
 assert.deepEqual(leaveDateWindow('this_year','2026-12-07'),['2026-01-01','2026-12-31']);
 assert.deepEqual(leaveDateWindow('upcoming','2026-12-07'),['2026-12-07','']);
 const ids=opts=>filterLeaveRequests(decided,opts).map(r=>r.id).sort();
 assert.deepEqual(ids({range:'last_month'}),['c']);
 assert.deepEqual(ids({status:'Approved Without Pay'}),['c']);
 assert.deepEqual(ids({status:'Approved'}),[]);
 assert.deepEqual(ids({status:'Rejected',filter:'errand'}),['d']);
 assert.deepEqual(ids({range:'custom',from:'2026-10-01',to:'2026-10-31'}),['d']);
});
test('approval dialog specifies paid and unpaid outcomes and blocks paid approval without credits',()=>{
 const ok=renderLeaveManager({...decided,balances:[{employee_id:'other',type_id:'vacation',allocated:10,used:0,remaining:10}]},{tab:'requests',modal:{kind:'approve',id:'b'}});
 assert.match(ok,/Deducts 2 days from Vacation Leave credits \(10 left → 8 left\)/);
 assert.match(ok,/No leave credits are deducted/);
 assert.doesNotMatch(ok,/data-status="Approved" disabled/);
 const short=renderLeaveManager({...decided,balances:[{employee_id:'other',type_id:'vacation',allocated:1,used:0,remaining:1}]},{tab:'requests',modal:{kind:'approve',id:'b'}});
 assert.match(short,/data-status="Approved" disabled/);
 assert.match(short,/data-status="Approved Without Pay"/);
 const unconfigured=renderLeaveManager({...decided,requests:[{...decided.requests[1],type_id:'paternity_maternity'}]},{tab:'requests',modal:{kind:'approve',id:'b'}});
 assert.match(unconfigured,/paid policy .* is not configured/);
});
test('rejection is final and requires feedback; reviewers cannot open dialogs for their own request',()=>{
 const html=renderLeaveManager(decided,{tab:'requests',modal:{kind:'reject',id:'b'}});
 assert.match(html,/Rejection is final/);
 assert.match(html,/data-lrm-note maxlength="2000" required/);
 assert.match(html,/data-status="Rejected"/);
 const own=renderLeaveManager({...decided,actor_id:'other'},{tab:'requests',modal:{kind:'reject',id:'b'}});
 assert.doesNotMatch(own,/<dialog/);
 const rows=renderLeaveManager(decided,{tab:'requests',status:'Rejected'});
 assert.doesNotMatch(rows.slice(rows.indexOf('<tbody>')),/data-lrm-action="approve"/);
 assert.equal(leaveStatusLabel('Approved'),'Approved with Pay');
});

test('Requests shows the filing date and time under the employee name, and in the export columns',()=>{
 const data={...decided,requests:decided.requests.map(r=>({...r,submitted_at:'2026-12-03T03:02:58Z'}))};
 const html=renderLeaveManager(data,{tab:'requests'});
 assert.match(html,/<strong>Other<\/strong><small class="tt-lrm-filed">Filed <time datetime="2026-12-03T03:02:58Z">Dec 3, 2026, 11:02 AM<\/time><\/small>/);
 const dash=renderLeaveManager(data,{tab:'dashboard'});
 assert.match(dash,/class="tt-lrm-filed"/);
});
test('leave details show a short summary with history folded away and context-appropriate actions',()=>{
 const data={...decided,requests:decided.requests.map(r=>({...r,submitted_at:'2026-11-01T01:00:00Z'}))};
 const approved=renderLeaveManager(data,{tab:'requests',modal:{kind:'view',id:'c'}});
 assert.match(approved,/<dt>Leave dates<\/dt>/);
 assert.match(approved,/<dt>Filed<\/dt><dd>Nov 1, 2026, 9:00 AM/);
 assert.match(approved,/<dt>Decision<\/dt><dd>Helen HR/);
 assert.match(approved,/Unpaid · no leave credits deducted/);
 assert.match(approved,/<details class="tt-lrm-detail-activity"><summary>Activity \(1\)/);
 assert.doesNotMatch(approved.slice(approved.indexOf('<dialog')),/<table/);
 const rejected=renderLeaveManager(data,{tab:'requests',modal:{kind:'view',id:'d'}});
 assert.match(rejected,/Rejection feedback<\/h4><p>Peak week/);
 const pending=renderLeaveManager(data,{tab:'requests',modal:{kind:'view',id:'b'}});
 assert.match(pending,/data-lrm-action="approve"[^>]*>Approve…/);
 assert.match(pending,/data-lrm-action="reject"/);
 const own=renderLeaveManager({...data,can_review:false,actor_id:'employee'},{tab:'requests',modal:{kind:'view',id:'a'}});
 assert.match(own,/Cancel request/);
 assert.doesNotMatch(own,/Approve…/);
});
