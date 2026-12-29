/** Genuine isolated GoTrue + PostgREST OT acceptance; no production credentials. */
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const [authPort,restPort,db] = process.argv.slice(2);
assert.match(authPort||'',/^\d{2,5}$/);
assert.match(restPort||'',/^\d{2,5}$/);
assert.match(db||'',/^cpttot02-\d+-pg$/);
const auth=`http://127.0.0.1:${authPort}`;
const rest=`http://127.0.0.1:${restPort}`;
const board='10000000-0000-4000-8000-000000000021';
const workspace='10000000-0000-4000-8000-000000000001';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const password='D1!'+randomBytes(24).toString('base64url');
const nonce=randomBytes(8).toString('hex');
const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const shiftDay=(day,offset)=>{const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10);};
let checks=0;
function sql(statement){
 return execFileSync('docker',['exec',db,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres','-c',statement],
  {encoding:'utf8',timeout:12000,maxBuffer:10240}).trim();
}
async function call(base,path,body,token){
 const response=await fetch(base+path,{method:body===undefined?'GET':'POST',
  headers:{accept:'application/json',...(body===undefined?{}:{'content-type':'application/json'}),
   ...(token?{Authorization:`Bearer ${token}`}:{})},
  ...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(10000)});
 const raw=await response.text();let data;
 try{data=JSON.parse(raw);}catch{data=raw;}
 return {status:response.status,data};
}
async function ready(){
 for(let i=0;i<45;i++){
  try{const a=await call(auth,'/health'),r=await call(rest,'/');if(a.status===200&&r.status<500)return;}catch{}
  await new Promise(resolve=>setTimeout(resolve,300));
 }
 throw Error('Isolated Auth/Rest readiness failed');
}
function expect(res,status,label){
 assert.equal(res.status,status,`${label} returned HTTP ${res.status}: ${JSON.stringify(res.data).slice(0,250)}`);
 checks++;
 return res.data;
}
async function actor(label,emailOverride){
 const email=emailOverride||`cpttot02-${nonce}-${label}@example.invalid`;
 const signup=expect(await call(auth,'/signup',{email,password}),200,`${label} signup`);
 const id=signup?.user?.id||signup?.id;
 assert.match(id,uuid);
 const login=expect(await call(auth,'/token?grant_type=password',{email,password}),200,`${label} login`);
 const token=login.access_token;
 assert.match(token||'',/^[\w-]+\./);
 const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'));
 assert.equal(claims.sub,id);assert.match(claims.session_id,uuid);assert.equal(claims.role,'authenticated');
 const self=expect(await call(auth,'/user',undefined,token),200,`${label} signed user`);
 assert.equal(self.id,id);
 return {email,id,sessionId:claims.session_id,token};
}
function link(actor,label,bootstrap=false,systemAdmin=false,moduleRole=systemAdmin?'System Admin':'Employee'){
 assert.match(actor.id,uuid);
 const role=bootstrap?'admin_general_manager':'employee';
 sql(`INSERT INTO public.profiles(id,display_name,status,platform_role) VALUES ('${actor.id}','Synthetic ${label}','active','${role}');
 INSERT INTO public.workspace_members VALUES ('${workspace}','${actor.id}',true);
 INSERT INTO public.work_board_members VALUES ('${board}','${actor.id}','viewer');
 INSERT INTO public.module_role_assignments VALUES ('${actor.id}','time-tracker',true,'${moduleRole}');
 ${bootstrap?`INSERT INTO public.apsyntra_role_bootstrap_identities VALUES ('${actor.id}');`:''}`);
}
async function rpc(actor,method,args){
 return call(rest,`/rpc/${method}`,args,actor.token);
}
function receipt(res,label){const result=expect(res,200,label);assert.equal(typeof result,'object');return result;}
function submit(actor,start,end,label,workDate=date){
 // New duration policy deliberately revokes employee access to the retired
 // time-range submit RPC. Create legacy rows only as isolated fixtures so this
 // suite can continue protecting historical bootstrap decision/withdrawal rules.
 const [sh,sm]=start.split(':').map(Number),[eh,em]=end.split(':').map(Number);
 const minutes=(eh*60+em)-(sh*60+sm);
 assert.ok(minutes>=30&&minutes<=360);
 const reason=`Isolated ${label} overtime work performed for testing`;
 const id=sql(`INSERT INTO public.timetracker_ot_requests
  (workspace_id,owner_id,ot_date,start_time,end_time,duration_minutes,reason,submitted_by,submission_source)
  VALUES ('${workspace}','${actor.id}','${workDate}','${start}','${end}',${minutes},
   '${reason}','${actor.id}','employee') RETURNING id::text`);
 assert.match(id,uuid);
 sql(`INSERT INTO public.timetracker_ot_audit(workspace_id,request_id,actor_id,event,details)
  VALUES ('${workspace}','${id}','${actor.id}','submitted',
   jsonb_build_object('submissionSource','employee','fixture','legacy-range'))`);
 return {status:200,data:{id,workspaceId:workspace,ownerId:`cloud:${actor.id}`,status:'Submitted'}};
}
async function decision(actor,id,status,label){
 const result=receipt(await rpc(actor,'timetracker_ot_decide',{p_board_id:board,p_request_id:id,p_decision:status}),label);
 assert.equal(result.id,id);assert.equal(result.status,status);assert.equal(result.decidedBy,actor.id);
 return result;
}
function assertDatabase(id,status,decider,submitter=null){
 assert.match(id,uuid);assert.match(decider,uuid);
 const row=sql(`SELECT status||'|'||decided_by::text||'|'||(decided_at IS NOT NULL)::text FROM public.timetracker_ot_requests WHERE id='${id}'`);
 assert.equal(row,`${status}|${decider}|true`);
 const owner=sql(`SELECT owner_id::text FROM public.timetracker_ot_requests WHERE id='${id}'`);
 const audit=sql(`SELECT event||'|'||actor_id::text FROM public.timetracker_ot_audit WHERE request_id='${id}' ORDER BY event_id`);
 const submittedBy=submitter||owner;
 assert.equal(audit,`submitted|${submittedBy}\n${status.toLowerCase()}|${decider}`);
 checks++;
}
await ready();
const bootstrap=await actor('bootstrap');
const worker=await actor('worker','lmsenagan@watchdogautomation.com.ph');
const worker2=await actor('worker2');
const admin=await actor('system-admin');
const hr=await actor('hr');
const ojt=await actor('ojt');
assert.equal(new Set([bootstrap.id,worker.id,worker2.id,admin.id,hr.id,ojt.id]).size,6);
link(bootstrap,'Bootstrap',true);
link(worker,'Worker');
link(worker2,'Worker Two');
link(admin,'System Admin',false,true);
assert.equal(sql(`SELECT role FROM public.module_role_assignments WHERE user_id='${admin.id}' AND module_id='time-tracker'`),'System Admin','manual OT actor must hold the actual module role');
link(hr,'HR',false,false,'HR');
link(ojt,'OJT',false,false,'OJT');
// Execute rollback-only SQL assertions after GoTrue has issued real sessions.
// UUIDs come from verified JWT claims, not synthetic auth.sessions inserts.
const signedFixtures={emp:worker,hr,ojt};
const fixtureSettings=Object.entries(signedFixtures).map(([key,account])=>{
 assert.match(account.id,uuid);assert.match(account.sessionId,uuid);
 return `SELECT set_config('apsyntra.test_${key}','${account.id}',false),
  set_config('apsyntra.test_${key}_session','${account.sessionId}',false);`;
}).join('\n');
const durationSql=execFileSync('docker',['exec','-i',db,'psql','-X','-q','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],{
 input:`SET apsyntra.test_disposable='on';\n${fixtureSettings}\n\\i /repo/supabase/tests/tt_duration_overtime_staged.integration.sql\n`,
 encoding:'utf8',timeout:30000,maxBuffer:1024*1024
});
console.log(durationSql.trim());
console.log('CP_TT_DURATION_OT_STAGED_SQL_PASS');
sql(`INSERT INTO public.module_state_entries(workspace_id,module_id,state_key,scope,owner_key,value,revision)
 VALUES ('${workspace}','time-tracker','timetracker.attendance.v1','shared','*','{"version":"1","records":[]}',1)
 ON CONFLICT(workspace_id,module_id,state_key,scope,owner_key)
 DO UPDATE SET value=EXCLUDED.value,revision=public.module_state_entries.revision+1`);
console.log('GOTRUE_FIVE_REAL_SIGNED_PROFILES_AND_CANONICAL_ATTENDANCE_STATE PASS');
const durationRequest=receipt(await rpc(worker,'timetracker_ot_submit_duration',{
 p_board_id:board,p_date:date,p_duration_minutes:180,
 p_reason:'Additional engineering work requested for the project'
}),'employee duration OT submission');
assert.equal(durationRequest.otPolicy,'duration-v1');
assert.equal(durationRequest.durationMinutes,180);
// Use a synthetic canonical record bound to the genuine signed employee
// identity for OT cutoff evaluation. The OT test performs no attendance writes.
const manualClockInAt=new Date(`${date}T04:00:00.000Z`).toISOString();
const idHex=randomBytes(16).toString('hex');
const otRecordId=`${idHex.slice(0,8)}-${idHex.slice(8,12)}-4${idHex.slice(13,16)}-8${idHex.slice(17,20)}-${idHex.slice(20)}`;
const otState=JSON.stringify({version:'1',records:[{
 id:otRecordId,ownerId:`cloud:${worker.id}`,
 clockIn:{timestamp:manualClockInAt,location:'Office-Base Duty',department:'Information Technology'}
}]});

// Yesterday is within the employee filing window. Midnight has already passed
// even when the runner starts during the first two hours of the Manila day.
const overnightDate=shiftDay(date,-1);
const overnightStart=new Date(overnightDate+'T20:00:00+08:00').toISOString();
const overnightEnd=new Date(date+'T00:00:00+08:00').toISOString();
const overnightEmployeeRequest=receipt(await rpc(worker,'timetracker_ot_submit_interval',{
 p_board_id:board,p_date:overnightDate,p_start_time:'20:00',p_end_time:'00:00',
 p_reason:'Overnight maintenance and service completion across midnight'
}),'signed employee overnight interval submission');
assert.equal(overnightEmployeeRequest.otPolicy,'duration-v1');
assert.equal(overnightEmployeeRequest.durationMinutes,240);
assert.equal(Date.parse(overnightEmployeeRequest.intervalStartAt),Date.parse(overnightStart));
assert.equal(Date.parse(overnightEmployeeRequest.intervalEndAt),Date.parse(overnightEnd));
const overnightManualRequest=receipt(await rpc(admin,'timetracker_ot_submit_manual_interval',{
 p_board_id:board,p_owner_id:worker2.id,p_date:overnightDate,p_start_time:'20:00',p_end_time:'00:00',
 p_reason:'Administrative overnight maintenance entry for employee'
}),'signed administrative overnight interval submission');
assert.equal(overnightManualRequest.otPolicy,'manual-duration-v1');
assert.equal(overnightManualRequest.durationMinutes,240);
assert.equal(Date.parse(overnightManualRequest.intervalStartAt),Date.parse(overnightStart));
assert.equal(Date.parse(overnightManualRequest.intervalEndAt),Date.parse(overnightEnd));

const overnightManualAdjacent=receipt(await rpc(admin,'timetracker_ot_submit_manual_interval',{
 p_board_id:board,p_owner_id:worker2.id,p_date:overnightDate,p_start_time:'18:00',p_end_time:'20:00',
 p_reason:'Second adjacent administrative overtime interval'
}),'second adjacent administrative interval');
assert.equal(overnightManualAdjacent.durationMinutes,120);
const overnightEmployeeAdjacent=receipt(await rpc(worker2,'timetracker_ot_submit_interval',{
 p_board_id:board,p_date:overnightDate,p_start_time:'16:00',p_end_time:'18:00',
 p_reason:'Third adjacent employee overtime interval'
}),'third adjacent employee interval');
assert.equal(overnightEmployeeAdjacent.durationMinutes,120);
const overnightManualApproval=receipt(await rpc(hr,'timetracker_ot_decide_manual_duration',{
 p_board_id:board,p_request_id:overnightManualRequest.id,p_decision:'Approved'
}),'HR approves first administrative overnight interval');
assert.equal(overnightManualApproval.status,'Approved');
const overlappingSameDate=await rpc(worker2,'timetracker_ot_submit_interval',{
 p_board_id:board,p_date:overnightDate,p_start_time:'19:30',p_end_time:'21:30',
 p_reason:'Overlapping employee interval must be rejected'
});
assert.equal(overlappingSameDate.status,400,'same-date overlap must be rejected');
assert.equal(overlappingSameDate.data?.code,'23P01');
assert.match(overlappingSameDate.data?.message||'',/Overtime interval overlaps/);

// Use a fully elapsed 22:00–02:00 interval for the cross-date conflict.
receipt(await rpc(admin,'timetracker_ot_submit_manual_interval',{
 p_board_id:board,p_owner_id:worker2.id,p_date:shiftDay(overnightDate,-1),
 p_start_time:'22:00',p_end_time:'02:00',
 p_reason:'Historical overnight maintenance spanning two work dates'
}),'historical overnight interval for cross-date overlap');
const overlappingCrossDate=await rpc(worker2,'timetracker_ot_submit_interval',{
 p_board_id:board,p_date:overnightDate,p_start_time:'01:00',p_end_time:'03:00',
 p_reason:'Next work date interval overlaps the previous overnight request'
});
assert.equal(overlappingCrossDate.status,400,'cross-work-date overlap must be rejected');
assert.equal(overlappingCrossDate.data?.code,'23P01');
assert.match(overlappingCrossDate.data?.message||'',/Overtime interval overlaps/);
checks++;
console.log('SIGNED_GOTRUE_CROSS_DATE_OVERLAP_REJECTION_PASS');

// A rejected request may be corrected, but the edit path must not bypass the
// same interval conflict rule used by new employee/admin submissions.
const rejectedCorrectionFixture=sql(`WITH request AS (
 INSERT INTO public.timetracker_ot_requests
  (workspace_id,owner_id,ot_date,duration_minutes,reason,status,submitted_by,
   submission_source,ot_policy,interval_start_at,interval_end_at,decided_by,decided_at)
 VALUES ('${workspace}','${worker2.id}','${overnightDate}',120,
  'Rejected overlapping decision-correction fixture','Rejected','${admin.id}',
  'manual_admin','manual-duration-v1',
  ('${overnightDate}'::date+time '19:00') AT TIME ZONE 'Asia/Manila',
  ('${overnightDate}'::date+time '21:00') AT TIME ZONE 'Asia/Manila',
  '${admin.id}',pg_catalog.clock_timestamp())
 RETURNING id,decided_at
), audit AS (
 INSERT INTO public.timetracker_ot_audit(workspace_id,request_id,actor_id,event,details)
 SELECT '${workspace}',id,'${admin.id}','submitted',
  pg_catalog.jsonb_build_object('fixture','rejected-overlap-correction')
 FROM request
 RETURNING request_id
)
SELECT request.id::text||'|'||request.decided_at::text
FROM request JOIN audit ON audit.request_id=request.id`);
const [rejectedCorrectionId,rejectedCorrectionAt]=rejectedCorrectionFixture.split('|');
assert.match(rejectedCorrectionId,uuid);
const rejectedCorrection=await rpc(admin,'timetracker_ot_edit_decision',{
 p_board_id:board,p_request_id:rejectedCorrectionId,p_expected_status:'Rejected',
 p_expected_decided_at:rejectedCorrectionAt,p_decision:'Approved'
});
assert.equal(rejectedCorrection.status,409,'overlapping rejected request cannot be re-approved');
assert.equal(rejectedCorrection.data?.code,'PT409');
assert.match(rejectedCorrection.data?.message||'',/overlaps another active overtime request/i);
assert.equal(sql(`SELECT status FROM public.timetracker_ot_requests WHERE id='${rejectedCorrectionId}'`),'Rejected');
checks++;
console.log('SIGNED_GOTRUE_REAPPROVAL_OVERLAP_PROTECTION_PASS');

// Two overlapping submissions for the same employee are deliberately issued
// at the same time. The existing employee advisory lock must allow exactly one.
const concurrencyDate=shiftDay(date,5);
const concurrentSubmissions=await Promise.all([
 rpc(worker,'timetracker_ot_submit_interval',{
  p_board_id:board,p_date:concurrencyDate,p_start_time:'18:00',p_end_time:'20:00',
  p_reason:'Concurrent interval submission A'
 }),
 rpc(worker,'timetracker_ot_submit_interval',{
  p_board_id:board,p_date:concurrencyDate,p_start_time:'19:00',p_end_time:'21:00',
  p_reason:'Concurrent interval submission B'
 })
]);
const concurrentSuccesses=concurrentSubmissions.filter(result=>result.status===200);
const concurrentConflicts=concurrentSubmissions.filter(result=>result.status===400&&result.data?.code==='23P01');
assert.equal(concurrentSuccesses.length,1,'exactly one overlapping concurrent submission must succeed');
assert.equal(concurrentConflicts.length,1,'the competing overlapping submission must be rejected');
assert.equal(sql(`SELECT count(*)::text FROM public.timetracker_ot_requests
 WHERE workspace_id='${workspace}' AND owner_id='${worker.id}' AND ot_date='${concurrencyDate}'
  AND status IN ('Submitted','Approved')`),'1');
checks++;
console.log('SIGNED_GOTRUE_CONCURRENT_OVERLAP_SERIALIZATION_PASS');

console.log('SIGNED_GOTRUE_MULTIPLE_ADJACENT_INTERVALS_AND_OVERLAP_REJECTION_PASS');
const overnightApproval=receipt(await rpc(hr,'timetracker_ot_decide_duration',{
 p_board_id:board,p_request_id:overnightEmployeeRequest.id,p_decision:'Approved'
}),'HR approves signed overnight employee request');
assert.equal(overnightApproval.status,'Approved');
console.log('SIGNED_GOTRUE_EMPLOYEE_AND_ADMIN_OVERNIGHT_INTERVAL_SUBMISSION_PASS');

const bootstrapDurationRequest=receipt(await rpc(bootstrap,'timetracker_ot_submit_duration',{
 p_board_id:board,p_date:date,p_duration_minutes:90,
 p_reason:'Additional engineering work for Bootstrap Administrator self-review'
}),'Bootstrap self-filed duration OT');
assert.equal(bootstrapDurationRequest.otPolicy,'duration-v1');
const hrOwnRequest=receipt(await rpc(hr,'timetracker_ot_submit_duration',{
 p_board_id:board,p_date:date,p_duration_minutes:60,
 p_reason:'Additional HR system reconciliation work'
}),'HR self-filed duration OT');
const hrPendingSnapshot=receipt(await rpc(hr,'timetracker_ot_snapshot',{p_board_id:board}),'HR duration snapshot');
assert.equal(hrPendingSnapshot.durationOtContract,'tt-duration-ot-1');
assert.equal(hrPendingSnapshot.durationOtHrApprover,true);
assert.equal(hrPendingSnapshot.durationOtApprover,true);
assert.equal(hrPendingSnapshot.scope,'AUTHORIZED_WORKSPACE_TEAM');
assert.equal(hrPendingSnapshot.rows.find(row=>row.id===durationRequest.id).canReviewOt,true);
assert.equal(hrPendingSnapshot.rows.find(row=>row.id===durationRequest.id).canReviewDuration,true);
assert.equal(hrPendingSnapshot.rows.find(row=>row.id===hrOwnRequest.id).canReviewOt,false);
const bootstrapOwnDurationSnapshot=receipt(await rpc(bootstrap,'timetracker_ot_snapshot',{p_board_id:board}),'Bootstrap self-review duration snapshot');
const bootstrapOwnDurationRow=bootstrapOwnDurationSnapshot.rows.find(row=>row.id===bootstrapDurationRequest.id);
assert.equal(bootstrapOwnDurationRow?.canReviewOt,true);
assert.equal(bootstrapOwnDurationRow?.canReviewDuration,true);
const bootstrapOwnDurationApproval=receipt(await rpc(bootstrap,'timetracker_ot_decide_duration',{
 p_board_id:board,p_request_id:bootstrapDurationRequest.id,p_decision:'Approved'
}),'Bootstrap approves own duration OT');
assert.equal(bootstrapOwnDurationApproval.status,'Approved');
assert.equal(bootstrapOwnDurationApproval.decidedBy,bootstrap.id);
assertDatabase(bootstrapDurationRequest.id,'Approved',bootstrap.id);
const workerDurationSnapshot=receipt(await rpc(worker,'timetracker_ot_snapshot',{p_board_id:board}),'employee duration snapshot');
assert.equal(workerDurationSnapshot.rows.find(row=>row.id===durationRequest.id).canReviewOt,false);
assert.ok(workerDurationSnapshot.rows.every(row=>row.ownerId===`cloud:${worker.id}`));
const adminDirectory=receipt(await rpc(bootstrap,'list_module_directory',{p_module_id:'time-tracker'}),'platform Admin TimeTracker directory');
assert.ok(adminDirectory.some(row=>row.id===worker.id),'platform Admin directory includes active employees');
const adminSnapshot=receipt(await rpc(admin,'timetracker_ot_snapshot',{p_board_id:board}),'System Admin duration snapshot');
assert.equal(adminSnapshot.durationOtApprover,true);
assert.equal(adminSnapshot.scope,'AUTHORIZED_WORKSPACE_TEAM');
assert.equal(adminSnapshot.rows.find(row=>row.id===durationRequest.id).canReviewOt,true);

const adminDurationRequest=receipt(await rpc(worker,'timetracker_ot_submit_duration',{
 p_board_id:board,p_date:shiftDay(date,1),p_duration_minutes:120,
 p_reason:'Additional inspection work requested for System Admin approval'
}),'System Admin duration approval fixture');
const adminDurationApproval=receipt(await rpc(admin,'timetracker_ot_decide_duration',{
 p_board_id:board,p_request_id:adminDurationRequest.id,p_decision:'Approved'
}),'System Admin approves employee duration OT');
assert.equal(adminDurationApproval.status,'Approved');
assertDatabase(adminDurationRequest.id,'Approved',admin.id);

const platformAdminDurationRequest=receipt(await rpc(worker,'timetracker_ot_submit_duration',{
 p_board_id:board,p_date:shiftDay(date,2),p_duration_minutes:60,
 p_reason:'Additional inspection work requested for platform Admin approval'
}),'platform Admin duration approval fixture');
const platformAdminApproval=receipt(await rpc(bootstrap,'timetracker_ot_decide_duration',{
 p_board_id:board,p_request_id:platformAdminDurationRequest.id,p_decision:'Approved'
}),'platform Admin approves employee duration OT');
assert.equal(platformAdminApproval.status,'Approved');
assertDatabase(platformAdminDurationRequest.id,'Approved',bootstrap.id);

expect(await rpc(worker,'timetracker_ot_decide_duration',{
 p_board_id:board,p_request_id:durationRequest.id,p_decision:'Approved'
}),403,'employee self-approval denied');
expect(await rpc(hr,'timetracker_ot_decide_duration',{
 p_board_id:board,p_request_id:hrOwnRequest.id,p_decision:'Approved'
}),403,'HR self-approval denied');
const legacyBypass=await rpc(hr,'timetracker_ot_decide',{
 p_board_id:board,p_request_id:durationRequest.id,p_decision:'Approved'
});
assert.ok(legacyBypass.status>=400&&legacyBypass.status<500,
 'legacy decision RPC cannot bypass duration-specific approval');
checks++;
assert.equal(sql(`SELECT status FROM public.timetracker_ot_requests WHERE id='${durationRequest.id}'`),'Submitted');
const retiredSubmit=await rpc(worker,'timetracker_ot_submit',{
 p_board_id:board,p_date:date,p_start:'18:00',p_end:'19:00',
 p_reason:'Legacy time range submission must be disabled'
});
assert.ok(retiredSubmit.status>=400&&retiredSubmit.status<500,'legacy time-range filing remains disabled');checks++;
console.log('SIGNED_DURATION_SUBMISSION_HR_SCOPE_SELF_APPROVAL_DENIAL_AND_LEGACY_CUTOFF PASS');
const a=receipt(await submit(bootstrap,'18:00','19:00','bootstrap self approval'),'bootstrap submit A');
await decision(bootstrap,a.id,'Approved','bootstrap self approval');
assertDatabase(a.id,'Approved',bootstrap.id);
const b=receipt(await submit(bootstrap,'19:00','20:00','bootstrap self decline'),'bootstrap submit B');
await decision(bootstrap,b.id,'Rejected','bootstrap self decline');
assertDatabase(b.id,'Rejected',bootstrap.id);
const c=receipt(await submit(worker,'20:00','21:00','worker request'),'worker submit C');
await decision(bootstrap,c.id,'Approved','bootstrap approves worker');
assertDatabase(c.id,'Approved',bootstrap.id);
const d=receipt(await submit(worker,'21:00','22:00','worker decline'),'worker submit D');
await decision(bootstrap,d.id,'Rejected','bootstrap declines worker');
assertDatabase(d.id,'Rejected',bootstrap.id);
console.log('SIGNED_SELF_AND_OTHER_DECISIONS_PERSISTED_WITH_AUDIT PASS');
const snap=receipt(await rpc(bootstrap,'timetracker_ot_snapshot',{p_board_id:board}),'bootstrap snapshot');
assert.equal(snap.bootstrapApprover,true);
for(const x of [a,b,c,d])assert.ok(snap.rows.find(row=>row.id===x.id));
const workerSnap=receipt(await rpc(worker,'timetracker_ot_snapshot',{p_board_id:board}),'worker snapshot');
assert.equal(workerSnap.bootstrapApprover,false);
assert.ok(workerSnap.rows.every(row=>row.ownerId===`cloud:${worker.id}`));
const reLogin=expect(await call(auth,'/token?grant_type=password',{email:bootstrap.email,password}),200,'bootstrap reconnect login');
const fresh={...bootstrap,token:reLogin.access_token};
const freshSnap=receipt(await rpc(fresh,'timetracker_ot_snapshot',{p_board_id:board}),'reconnected bootstrap readback');
for(const x of [a,b,c,d,bootstrapDurationRequest])assert.ok(freshSnap.rows.find(row=>row.id===x.id));
expect(await rpc(worker,'timetracker_ot_decide',{p_board_id:board,p_request_id:a.id,p_decision:'Rejected'}),403,'worker denial');
const legacyHrPending=receipt(await submit(worker,'15:00','16:00',
 'legacy employee request visible to HR',shiftDay(date,3)),'legacy employee pending');
const legacyHrSnapshot=receipt(await rpc(hr,'timetracker_ot_snapshot',{p_board_id:board}),'HR legacy OT snapshot');
assert.equal(legacyHrSnapshot.rows.find(row=>row.id===legacyHrPending.id).canReviewOt,true);
await decision(hr,legacyHrPending.id,'Approved','HR approves legacy employee OT');
assertDatabase(legacyHrPending.id,'Approved',hr.id);

const legacyAdminPending=receipt(await submit(worker,'16:00','17:00',
 'legacy employee request visible to System Admin',shiftDay(date,4)),'legacy System Admin pending');
const legacyAdminSnapshot=receipt(await rpc(admin,'timetracker_ot_snapshot',{p_board_id:board}),'System Admin legacy OT snapshot');
assert.equal(legacyAdminSnapshot.rows.find(row=>row.id===legacyAdminPending.id).canReviewOt,true);
await decision(admin,legacyAdminPending.id,'Approved','System Admin approves legacy employee OT');
assertDatabase(legacyAdminPending.id,'Approved',admin.id);

const pending=receipt(await submit(worker,'16:00','17:00','remaining worker pending'),'worker pending');
expect(await rpc(worker,'timetracker_ot_decide',{p_board_id:board,p_request_id:pending.id,p_decision:'Approved'}),
 403,'employee self-approval denied');
const dup=await rpc(bootstrap,'timetracker_ot_decide',{p_board_id:board,p_request_id:a.id,p_decision:'Rejected'});
assert.ok(dup.status>=400&&dup.status<500,'repeated status must be rejected');checks++;
console.log('SIGNED_RECONNECT_VISIBILITY_AND_EXISTING_DENIALS PASS');
const withdraw=(actor,id)=>rpc(actor,'timetracker_ot_withdraw',{p_board_id:board,p_request_id:id});
const workerPendingSnapshot=receipt(await rpc(worker,'timetracker_ot_snapshot',{p_board_id:board}),'worker pending capability');
assert.equal(workerPendingSnapshot.rows.find(row=>row.id===pending.id).canWithdraw,true);
const adminPendingSnapshot=receipt(await rpc(bootstrap,'timetracker_ot_snapshot',{p_board_id:board}),'bootstrap pending capability');
assert.equal(adminPendingSnapshot.rows.find(row=>row.id===pending.id).canWithdraw,false);
expect(await withdraw(bootstrap,pending.id),403,'other actor withdrawal denied even for bootstrap');
expect(await withdraw(worker,c.id),403,'approved request withdrawal denied');
expect(await withdraw(worker,d.id),403,'rejected request withdrawal denied');
const removed=receipt(await withdraw(worker,pending.id),'creator withdraws pending request');
assert.equal(removed.status,'Withdrawn');assert.equal(removed.withdrawnBy,worker.id);
assertDatabase(pending.id,'Withdrawn',worker.id);
expect(await withdraw(worker,pending.id),403,'repeated withdrawal denied');
const afterWithdrawal=receipt(await rpc(worker,'timetracker_ot_snapshot',{p_board_id:board}),'read after withdrawal');
assert.ok(!afterWithdrawal.rows.some(row=>row.id===pending.id));
const manual=receipt(await rpc(admin,'timetracker_ot_submit_manual',{
 p_board_id:board,p_owner_id:worker.id,p_date:'2025-01-02',p_start:'18:00',p_end:'19:00',
 p_reason:'Manual historical work entered by the administrator'
}),'manual creator entry');
expect(await withdraw(worker,manual.id),403,'manual beneficiary cannot remove administrator-created request');
const manualRemoved=receipt(await withdraw(admin,manual.id),'manual creator withdrawal');
assert.equal(manualRemoved.withdrawnBy,admin.id);
assert.equal(sql(`SELECT event||'|'||actor_id::text FROM public.timetracker_ot_audit WHERE request_id='${manual.id}' ORDER BY event_id`),
 `submitted|${admin.id}\nwithdrawn|${admin.id}`);
const manualDate=shiftDay(date,-2);
const bootstrapManualDurationRequest=receipt(await rpc(admin,'timetracker_ot_submit_manual_duration',{
 p_board_id:board,p_owner_id:bootstrap.id,p_date:shiftDay(date,-3),p_duration_minutes:90,
 p_reason:'Historical work entered for Bootstrap Administrator self-review'
}),'Bootstrap-owned manual duration OT entry');
assert.equal(bootstrapManualDurationRequest.otPolicy,'manual-duration-v1');
const bootstrapManualSnapshot=receipt(await rpc(bootstrap,'timetracker_ot_snapshot',{p_board_id:board}),'Bootstrap self-review manual duration snapshot');
const bootstrapManualRow=bootstrapManualSnapshot.rows.find(row=>row.id===bootstrapManualDurationRequest.id);
assert.equal(bootstrapManualRow?.canReviewOt,true);
assert.equal(bootstrapManualRow?.canReviewDuration,true);
const bootstrapManualDecision=receipt(await rpc(bootstrap,'timetracker_ot_decide_manual_duration',{
 p_board_id:board,p_request_id:bootstrapManualDurationRequest.id,p_decision:'Rejected'
}),'Bootstrap rejects own manual duration OT');
assert.equal(bootstrapManualDecision.status,'Rejected');
assert.equal(bootstrapManualDecision.decidedBy,bootstrap.id);
assertDatabase(bootstrapManualDurationRequest.id,'Rejected',bootstrap.id,admin.id);
const manualDuration=receipt(await rpc(admin,'timetracker_ot_submit_manual_duration',{
 p_board_id:board,p_owner_id:worker.id,p_date:manualDate,p_duration_minutes:150,
 p_reason:'Historical engineering work entered as a duration-only manual request'
}),'manual duration OT entry');
assert.equal(manualDuration.otPolicy,'manual-duration-v1');
assert.equal(manualDuration.durationMinutes,150);
const hrManualSnapshot=receipt(await rpc(hr,'timetracker_ot_snapshot',{p_board_id:board}),'HR manual duration snapshot');
assert.equal(hrManualSnapshot.rows.find(row=>row.id===manualDuration.id).canReviewOt,true);
const bootstrapManualOtherSnapshot=receipt(await rpc(bootstrap,'timetracker_ot_snapshot',{p_board_id:board}),
 'Bootstrap snapshot includes another employee manual-duration OT');
const bootstrapManualOtherRow=bootstrapManualOtherSnapshot.rows.find(row=>row.id===manualDuration.id);
assert.equal(bootstrapManualOtherRow?.canReviewOt,true);
assert.equal(bootstrapManualOtherRow?.canReviewDuration,true);
const bootstrapManualOtherApproval=receipt(await rpc(bootstrap,'timetracker_ot_decide_manual_duration',{
 p_board_id:board,p_request_id:manualDuration.id,p_decision:'Approved'
}),'Bootstrap approves another employee manual-duration OT');
assert.equal(bootstrapManualOtherApproval.status,'Approved');
assert.equal(bootstrapManualOtherApproval.decidedBy,bootstrap.id);
assertDatabase(manualDuration.id,'Approved',bootstrap.id,admin.id);
const systemAdminManualSelfRequest=receipt(await rpc(admin,'timetracker_ot_submit_manual_duration',{
 p_board_id:board,p_owner_id:admin.id,p_date:shiftDay(date,-6),p_duration_minutes:60,
 p_reason:'Historical manual duration entry for existing System Admin self-review regression'
}),'System Admin self-filed manual duration OT');
const systemAdminManualSelfSnapshot=receipt(await rpc(admin,'timetracker_ot_snapshot',{p_board_id:board}),
 'System Admin manual-duration self-review snapshot');
const systemAdminManualSelfRow=systemAdminManualSelfSnapshot.rows.find(row=>row.id===systemAdminManualSelfRequest.id);
assert.equal(systemAdminManualSelfRow?.canReviewOt,false);
assert.equal(systemAdminManualSelfRow?.canReviewDuration,false);
expect(await rpc(admin,'timetracker_ot_decide_manual_duration',{
 p_board_id:board,p_request_id:systemAdminManualSelfRequest.id,p_decision:'Approved'
}),403,'non-bootstrap System Admin manual-duration self-review remains denied');
assert.equal(sql(`SELECT status FROM public.timetracker_ot_requests WHERE id='${systemAdminManualSelfRequest.id}'`),'Submitted');
const ojtManualSnapshot=receipt(await rpc(ojt,'timetracker_ot_snapshot',{p_board_id:board}),'non-approver manual OT privacy snapshot');
assert.ok(!ojtManualSnapshot.rows.some(row=>row.id===manualDuration.id),
 'non-approver employees do not see another employee manual OT history');
assert.equal(sql(`SELECT (start_time IS NULL)::text||'|'||(end_time IS NULL)::text||'|'||duration_minutes::text||'|'||ot_policy FROM public.timetracker_ot_requests WHERE id='${manualDuration.id}'`),
 'true|true|150|manual-duration-v1');
const platformManualDuration=receipt(await rpc(bootstrap,'timetracker_ot_submit_manual_duration',{
 p_board_id:board,p_owner_id:worker.id,p_date:shiftDay(date,-3),p_duration_minutes:90,
 p_reason:'Historical maintenance work entered by a platform Admin'
}),'platform Admin manual duration OT entry');
assert.equal(platformManualDuration.otPolicy,'manual-duration-v1');
const platformManualSnapshot=receipt(await rpc(hr,'timetracker_ot_snapshot',{p_board_id:board}),'HR sees platform Admin manual OT');
assert.equal(platformManualSnapshot.rows.find(row=>row.id===platformManualDuration.id).canReviewOt,true);
const platformManualApproval=receipt(await rpc(hr,'timetracker_ot_decide_manual_duration',{
 p_board_id:board,p_request_id:platformManualDuration.id,p_decision:'Approved'
}),'HR approves platform Admin manual duration OT');
assert.equal(platformManualApproval.status,'Approved');
const reconnectedBootstrap=expect(await call(auth,'/token?grant_type=password',{
 email:bootstrap.email,password
}),200,'Bootstrap reconnect after duration policy decisions');
const reconnectedBootstrapActor={...bootstrap,token:reconnectedBootstrap.access_token};
const reconnectedBootstrapSnapshot=receipt(await rpc(reconnectedBootstrapActor,'timetracker_ot_snapshot',{p_board_id:board}),
 'Bootstrap manual-duration reauthentication readback');
const reconnectedManualRow=reconnectedBootstrapSnapshot.rows.find(row=>row.id===bootstrapManualDurationRequest.id);
assert.equal(reconnectedManualRow?.status,'Rejected');
assert.equal(reconnectedManualRow?.decidedBy,bootstrap.id);
const ojtPlatformManualSnapshot=receipt(await rpc(ojt,'timetracker_ot_snapshot',{p_board_id:board}),'OJT cannot see platform Admin manual OT');
assert.ok(!ojtPlatformManualSnapshot.rows.some(row=>row.id===platformManualDuration.id));
const racing=receipt(await submit(worker,'14:00','15:00','concurrent decision'),'race request');
const outcomes=await Promise.all([
 withdraw(worker,racing.id),
 rpc(bootstrap,'timetracker_ot_decide',{p_board_id:board,p_request_id:racing.id,p_decision:'Approved'})
]);
assert.equal(outcomes.filter(x=>x.status===200).length,1,'withdrawal and approval must not both commit');
assert.equal(outcomes.filter(x=>x.status>=400&&x.status<500).length,1);
const winner=outcomes.find(x=>x.status===200).data;
assertDatabase(racing.id,winner.status,winner.status==='Approved'?bootstrap.id:worker.id);
console.log('SIGNED_CREATOR_WITHDRAWAL_AUTHORIZATION_AUDIT_AND_RACE PASS');
console.log(`SIGNED_OT_HTTP_AND_SQL_CHECKS_PASS count=${checks}`);
if(process.env.CP_TT_OT03_BROWSER==='1'){
 const selfPending=receipt(await submit(bootstrap,'22:00','23:00','browser self approval'),'browser self submit');
 const workerPending=receipt(await submit(worker,'17:00','18:00','browser other decline'),'browser worker submit');
 const bootstrapBrowserDurationRequest=receipt(await rpc(bootstrap,'timetracker_ot_submit_duration',{
  p_board_id:board,p_date:shiftDay(date,1),p_duration_minutes:60,
  p_reason:'Additional Bootstrap Administrator work for browser self-review acceptance'
 }),'Bootstrap browser duration self-review fixture');
 const bootstrapBrowserManualDurationRequest=receipt(await rpc(admin,'timetracker_ot_submit_manual_duration',{
  p_board_id:board,p_owner_id:bootstrap.id,p_date:shiftDay(date,-4),p_duration_minutes:60,
  p_reason:'Historical Bootstrap Administrator work for browser self-review acceptance'
 }),'Bootstrap browser manual-duration self-review fixture');
 const bootstrapBrowserOtherManualRequest=receipt(await rpc(admin,'timetracker_ot_submit_manual_duration',{
  p_board_id:board,p_owner_id:worker.id,p_date:shiftDay(date,-5),p_duration_minutes:60,
  p_reason:'Historical employee work for Bootstrap Administrator browser review'
 }),'Bootstrap browser other-employee manual-duration fixture');
 const {runSignedOtBrowserAcceptance}=await import('./cp-tt-bootstrap-ot03-browser.mjs');
 await runSignedOtBrowserAcceptance({restUrl:rest,bootstrap,worker,admin,hr,board,selfPending,workerPending,
  durationRequest,hrOwnRequest,bootstrapDurationRequest:bootstrapBrowserDurationRequest,
  bootstrapManualDurationRequest:bootstrapBrowserManualDurationRequest,
  bootstrapOtherManualDurationRequest:bootstrapBrowserOtherManualRequest,
  overnightEmployeeRequest,overnightManualRequest,overnightDate,overnightStart,overnightEnd,worker2});
 assertDatabase(bootstrapBrowserDurationRequest.id,'Approved',bootstrap.id);
 assertDatabase(bootstrapBrowserManualDurationRequest.id,'Rejected',bootstrap.id,admin.id);
 assertDatabase(bootstrapBrowserOtherManualRequest.id,'Approved',bootstrap.id,admin.id);
 const approved=receipt(await rpc(hr,'timetracker_ot_snapshot',{p_board_id:board}),'HR duration post-browser readback');
 assert.equal(approved.rows.find(row=>row.id===durationRequest.id).status,'Approved');
}else{
 const approved=receipt(await rpc(hr,'timetracker_ot_decide_duration',{
  p_board_id:board,p_request_id:durationRequest.id,p_decision:'Approved'
 }),'HR approves duration OT');
 assert.equal(approved.status,'Approved');
}

const extension=sql(`WITH state AS (SELECT '${otState}'::jsonb AS value),
 threshold AS (
  SELECT private.tt_auto_clockout_session_threshold(
   '${board}'::uuid,'${otRecordId}'::uuid,'${workspace}'::uuid,
   '${worker.id}'::uuid,'${manualClockInAt}'::timestamptz) AS at
 ), minutes AS (
  SELECT private.tt_duration_ot_worker_minutes(
   '${workspace}'::uuid,'${worker.id}'::uuid,'${otRecordId}'::uuid,
   '${manualClockInAt}'::timestamptz,threshold.at,state.value) AS value
  FROM state,threshold
 )
 SELECT minutes.value::text||'|'||
  (private.tt_session_ot_cutoff('${workspace}'::uuid,'${worker.id}'::uuid,
   '${manualClockInAt}'::timestamptz,threshold.at,minutes.value)>threshold.at)::text
 FROM minutes,threshold`);
// CP-TT-AUTO-CLOCKOUT-CLOSE-AT-CAP-01: automatic clock-out has no account list.
assert.equal(sql(`SELECT (to_regprocedure('private.tt_auto_clockout_account_allowed(uuid)') IS NULL)::text`),'true');
assert.equal(extension,'180|true','approved signed OT must extend the attendance threshold');
console.log('SIGNED_GOTRUE_APPROVED_OT_EXTENDS_ATTENDANCE_PASS');

// Exercise an ordinary employee clock-out through a genuine GoTrue JWT and
// the production attendance RPC. The isolated raw engine persists only its
// test source row; the signed wrapper, session check and mutation audit are real.
sql(`INSERT INTO private.tt_employee_departments(workspace_id,user_id,department,changed_by)
 VALUES ('${workspace}','${worker.id}','Information Technology','${admin.id}')
 ON CONFLICT(workspace_id,user_id) DO UPDATE
 SET department=EXCLUDED.department,changed_by=EXCLUDED.changed_by`);
const manualRecordId=`${idHex.slice(0,8)}-${idHex.slice(8,12)}-4${idHex.slice(13,16)}-8${idHex.slice(17,20)}-${idHex.slice(20)}`;
const signedClockInAt=new Date(Date.now()-60*60*1000).toISOString();
const clockInGeo={status:'captured',source:'browser-geolocation',latitude:10.3157,
 longitude:123.8854,accuracy:12,capturedAt:signedClockInAt};
const signedManualRecord=JSON.stringify({
 id:manualRecordId,ownerId:`cloud:${worker.id}`,
 clockIn:{timestamp:signedClockInAt,location:'Office-Base Duty',
  department:'Information Technology',geo:clockInGeo},clockOut:null
}).replace(/'/g,"''");
sql(`INSERT INTO public.tt_test_attendance_source(employee_id,record,revision)
 VALUES ('${worker.id}','${signedManualRecord}'::jsonb,1)
 ON CONFLICT(employee_id) DO UPDATE
 SET record=EXCLUDED.record,revision=EXCLUDED.revision`);
const manualClockOut=receipt(await rpc(worker,'timetracker_attendance_commit_v2',{
 p_board_id:board,p_action:'clock-out',p_record_id:manualRecordId,
 p_location:'Office-Base Duty',p_department:'Information Technology',
 p_geo:{status:'captured',source:'browser-geolocation',latitude:10.3158,
  longitude:123.8855,accuracy:9,capturedAt:new Date().toISOString()},
 p_work_note:null
}),'real signed employee manual clock-out');
assert.equal(manualClockOut.action,'clock-out');
assert.equal(manualClockOut.recordId,manualRecordId);
const manualClockOutState=sql(`SELECT
 (record->'clockOut' IS NOT NULL AND record->'clockOut'<>'null'::jsonb)::text||'|'||
 (record#>>'{clockOut,geo,status}')||'|'||
 COALESCE(record#>>'{clockOut,automatic}','false')||'|'||revision::text
 FROM public.tt_test_attendance_source
 WHERE employee_id='${worker.id}' AND record->>'id'='${manualRecordId}'`);
assert.equal(manualClockOutState,'true|captured|false|2');
assert.equal(sql(`SELECT count(*)::text FROM public.timetracker_attendance_mutation_audit
 WHERE actor_id='${worker.id}' AND record_id='${manualRecordId}' AND action='clock-out'`),'1');
console.log('SIGNED_GOTRUE_MANUAL_ATTENDANCE_CLOCKOUT_PASS');

if(process.env.CP_CRM_PERF_01A_MODE){
 const {runSignedPerformanceBaseline}=await import('./cp-crm-perf-01a-signed.mjs');
 await runSignedPerformanceBaseline({authUrl:auth,restUrl:rest,db,worker,worker2,hr,board,workspace,
  integrityRead:()=>sql("SELECT json_build_array((SELECT md5(coalesce(string_agg(to_jsonb(r)::text, ',' ORDER BY id),'')) FROM public.timetracker_ot_requests r),(SELECT md5(coalesce(string_agg(to_jsonb(a)::text, ',' ORDER BY event_id),'')) FROM public.timetracker_ot_audit a))::text")});
}
