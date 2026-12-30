import test from 'node:test';
import assert from 'node:assert/strict';
import {projectTimeTrackerLatePolicy,setTimeTrackerLatePolicy,timeTrackerArrival,timeTrackerLateMinutes,
 timeTrackerLateCutoffMinutes,timeTrackerArrivalCutoffMinutes} from '../apps/TimeTracker/time-tracker-late-policy.js';
import {renderTimeTrackerEmployees} from '../apps/TimeTracker/time-tracker-application.js';

const ws='10000000-0000-4000-8000-000000000001',board='30000000-0000-4000-8000-000000000001';
const admin='20000000-0000-4000-8000-000000000001',eng='20000000-0000-4000-8000-000000000002',
 sales='20000000-0000-4000-8000-000000000003',flex='20000000-0000-4000-8000-000000000004',ot='20000000-0000-4000-8000-000000000006';
const raw=()=>({contract:'tt-late-policy-1',workspaceId:ws,boardId:board,actorId:admin,canManage:true,
 employees:[{userId:admin,rule:'standard',override:null,department:'Information Technology'},
  {userId:eng,rule:'standard',override:null,department:'Engineering'},
  {userId:sales,rule:'extended',override:null,department:'Sales and Marketing'},
  {userId:flex,rule:'flexible',override:'flexible',department:'Engineering'},
  {userId:ot,rule:'standard',override:null,department:'Engineering'}],
 otDays:[{userId:ot,date:'2026-12-06'}]});
const scope={userId:admin,workspaceId:ws,boardId:board};
// Clock-ins in UTC; PHT = UTC+8.
const at=hhmm=>{const [h,m]=hhmm.split(':').map(Number);return new Date(Date.UTC(2026,11,7,h-8,m)).toISOString();};

test('late policy snapshot is accepted only for the signed scope',()=>{
 assert.ok(projectTimeTrackerLatePolicy(raw(),scope));
 assert.equal(projectTimeTrackerLatePolicy({...raw(),actorId:eng},scope),null);
 assert.equal(projectTimeTrackerLatePolicy({...raw(),employees:[{userId:eng,rule:'sometimes',override:null}]},scope),null);
 assert.equal(projectTimeTrackerLatePolicy({...raw(),otDays:[{userId:ot,date:'yesterday'}]},scope),null);
});
test('arrival labels follow each employee\'s late time',()=>{
 const p=projectTimeTrackerLatePolicy(raw(),scope);
 const cases=[[eng,'07:59','On time'],[eng,'08:00','On time'],[eng,'08:01','Late'],
  [sales,'09:59','On time'],[sales,'10:00','On time'],[sales,'10:01','Late'],
  [flex,'13:00','Flexible'],
  // CP-TT-LOG-05: approved overtime the day before never relabels a late arrival.
  [ot,'08:01','Late'],[ot,'09:45','Late'],[ot,'10:15','Late']];
 for(const [user,time,label] of cases)assert.equal(timeTrackerArrival('cloud:'+user,at(time),p),label,user+' '+time);
 assert.equal(timeTrackerLateMinutes('cloud:'+eng,at('08:30'),p),30);
 assert.equal(timeTrackerLateMinutes('cloud:'+sales,at('10:20'),p),20);
 assert.equal(timeTrackerLateMinutes('cloud:'+flex,at('11:00'),p),0);
 assert.equal(timeTrackerLateMinutes('cloud:'+ot,at('09:45'),p),105);
 // The next-day grace still moves the basis the shift end is measured from, so nothing is
 // deducted; it is only the Arrival label that ignores it.
 assert.equal(timeTrackerArrivalCutoffMinutes('cloud:'+ot,p),480);
 assert.equal(timeTrackerLateCutoffMinutes('cloud:'+ot,at('09:00'),p),600);
 // OT two days earlier does not move the late time.
 assert.equal(timeTrackerLateCutoffMinutes('cloud:'+ot,new Date(Date.UTC(2026,11,8,1,0)).toISOString(),p),480);
 assert.equal(timeTrackerArrivalCutoffMinutes('cloud:'+sales,p),600);
 assert.equal(timeTrackerArrivalCutoffMinutes('cloud:'+flex,p),null);
});
test('without a signed policy everyone keeps the standard 8:00 AM rule',()=>{
 setTimeTrackerLatePolicy(null);
 assert.equal(timeTrackerArrival('cloud:'+sales,at('09:00')),'Late');
 assert.equal(timeTrackerArrival('ojt:abc',at('07:30')),'On time');
 setTimeTrackerLatePolicy(projectTimeTrackerLatePolicy(raw(),scope));
 assert.equal(timeTrackerArrival('cloud:'+sales,at('09:00')),'On time');
 setTimeTrackerLatePolicy(null);
});
test('Employees shows each late rule and the editor only to managers',()=>{
 const policy=projectTimeTrackerLatePolicy(raw(),scope);
 const directory={scope:'SIGNED_TIMETRACKER_EMPLOYEES',userId:admin,workspaceId:ws,boardId:board,departmentsReady:false,
  members:[{id:sales,name:'Sam Sales',role:'Employee',department:null},{id:flex,name:'Flo Flex',role:'Employee',department:null}]};
 const access={moduleRole:'System Admin',...scope,latePolicy:policy};
 const html=renderTimeTrackerEmployees({directory,access});
 assert.match(html,/Extended · late after 10:00 AM/);
 assert.match(html,/>Flexible<\/span>/);
 assert.doesNotMatch(html,/Flexible \*|Standard ·/,'every rule is explicit and Standard is shown as Regular');
 assert.match(html,/data-action="tt-employees-late-rule" data-user-id="20000000-0000-4000-8000-000000000003"/);
 const readOnly=renderTimeTrackerEmployees({directory,access:{...access,latePolicy:{...policy,canManage:false}}});
 assert.doesNotMatch(readOnly,/tt-employees-late-rule/);
 assert.match(readOnly,/Extended · late after 10:00 AM/);
});
test('migration keeps one department source and patches the live scheduler',async()=>{
 const {readFileSync}=await import('node:fs');
 const sql=readFileSync(new URL('../../supabase/migrations/20261207120000_cp_tt_late_policy_01.sql',import.meta.url),'utf8');
 assert.match(sql,/FROM private\.tt_employee_departments d/);
 assert.doesNotMatch(sql,/CREATE TABLE[^;]*department/i);
 assert.match(sql,/BEFORE INSERT OR UPDATE OF threshold_at,clock_in_at ON private\.tt_auto_clockout_sessions/);
 assert.match(sql,/'private\.tt_process_auto_clockouts\(\)'/);
 assert.match(sql,/RAISE EXCEPTION 'Auto clock-out scheduler baseline differs/);
});
