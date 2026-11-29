import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawn,spawnSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';

const workspace='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const actors=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'];
function sql(query,{ok=true}={}){
 const result=spawnSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose','-c',query],{encoding:'utf8'});
 if(ok&&result.status!==0)throw Error(result.stderr||'psql failed');
 return result;
}
function file(path,variables=[]){
 const result=spawnSync('psql',['-X','-q','-v','ON_ERROR_STOP=1',...variables,'-f',path],{encoding:'utf8'});
 if(result.status!==0)throw Error(result.stderr);
 for(const line of result.stderr.split('\n'))if(/NOTICE:.*(?:PASS:|REPRODUCED:)/.test(line))console.log(line);
}
function extract(path,name){
 const source=readFileSync(path,'utf8');
 const escaped=name.replaceAll('.','\\.');
 const match=source.match(new RegExp('create or replace function '+escaped+'\\([\\s\\S]*?as\\s+(\\$[a-zA-Z0-9_]*\\$)[\\s\\S]*?\\1;','i'));
 if(!match)throw Error('Missing exact source function '+name);
 sql(match[0]);
}
function fields(id,ref,qty=1){
 return JSON.stringify({...(ref?{reference:ref}:{}),name:'Fixture borrow',borrowWindow:{from:'2026-11-29',to:'2026-11-30'},tools:{linkedItems:[{id}]},_toolQuantities:{[id]:qty},teamLeader:[{id:'eng-1'}],teamMembers:[]});
}
function query(actor,id,ref,qty){
 return "select set_config('test.actor','"+actor+"',false); select public.tool_traceability_create_request_with_team_v2('"+workspace+"','"+fields(id,ref,qty)+"'::jsonb);";
}
function worker(index,id,ref){
 const child=spawn('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose','-c',query(actors[index],id,ref)],{env:{...process.env,PGAPPNAME:'tt-race-'+index},stdio:['ignore','pipe','pipe']});
 let out='',err='';
 child.stdout.on('data',x=>out+=x);child.stderr.on('data',x=>err+=x);
 const done=new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',code=>resolve({code,out,err}));});
 return {child,done};
}
function expectConflict(result){
 assert.notEqual(result.status,0,'expected a rejected transaction');
 assert.match(result.stderr,/40001/);
}
function activeCount(id){
 return Number(sql("select count(*) from public.tool_traceability_request_tools where tool_id='"+id+"' and returned_at is null").stdout.trim());
}
file('sql/tests/cp-tt-crm-01a-reservation-setup.sql');
const corrected=process.argv.includes('--candidate');
// Load the actual versioned wrapper functions, not rewritten copies.
const runtime='supabase/migrations/20261005030406_tool_traceability_runtime_contract_completion.sql';
extract(runtime,'private.tool_traceability_can_create');
extract(runtime,'private.tool_traceability_can_manage');
extract(runtime,'public.tool_traceability_create_item');
extract(runtime,'public.tool_traceability_inventory_snapshot');
extract(runtime,'public.tool_traceability_inventory_reserve');
file('supabase/migrations/20261005023150_tool_traceability_request_transition_hardening.sql');
const roster='supabase/migrations/20261010013908_tool_traceability_corrected_workspace_personnel_directory_cp06.sql';
const rosterSource=readFileSync(roster,'utf8');
const table=rosterSource.match(/CREATE TABLE IF NOT EXISTS public\.tool_traceability_personnel_v2\s*\([\s\S]*?\n\);/);
assert.ok(table);sql(table[0]);
sql("insert into public.tool_traceability_personnel_v2(workspace_id,id,name,role,team) values('"+workspace+"','eng-1','Fixture leader','Team Leader','Fixture team')");
extract('supabase/migrations/20261010014117_tool_traceability_request_roster_authority_native_cp06.sql','public.tool_traceability_create_request_with_team_v2');
extract(roster,'public.tool_traceability_personnel_list_v2');
extract('supabase/migrations/20261010004227_tool_traceability_my_requests_native_cp02.sql','public.tool_traceability_list_my_requests_v1');

const lifecycle=process.argv.includes('--lifecycle');
const revised=process.argv.includes('--revised');
if(lifecycle){
 const source=readFileSync(runtime,'utf8');
 const table=source.match(/create table if not exists public\.tool_traceability_notifications\([^\n]+;/i);
 assert.ok(table);sql(table[0]);
 extract(runtime,'private.tool_traceability_can_comment');
 extract(runtime,'public.tool_traceability_return_request');
 for(const name of [
 '20261010010519_tool_traceability_partial_return_native_cp04.sql',
 '20261010015657_tool_traceability_defects_quarantine_inspection_cp07.sql',
 '20261010151145_tool_traceability_private_notification_inbox_preferences_harden_sender_cp15.sql',
 '20261010151336_tool_traceability_notification_viewer_readonly_fix_cp15.sql',
 '20261010152420_tool_traceability_workflow_notification_delivery_cp16.sql',
 '20261022080839_tt_partial_return_numeric_catalog_identifiers_20261022.sql',
 '20261022083846_tt_inspection_release_numeric_ids_20261022.sql',
 '20261022084204_tt_defect_report_numeric_ids_20261022.sql',
 '20261023053533_tool_traceability_generic_request_extension_guard_20261023.sql',
 '20261023053905_tool_traceability_private_trigger_execute_hardening_20261023.sql'
 ])file('supabase/migrations/'+name);
 sql("insert into public.profiles values('33333333-3333-4333-8333-333333333333','Fixture manager','manager@example.invalid','active','member'); insert into public.workspace_members values('"+workspace+"','33333333-3333-4333-8333-333333333333',true); insert into public.tool_traceability_memberships(workspace_id,user_id,role) values('"+workspace+"','33333333-3333-4333-8333-333333333333','ADMIN')");
}
let rollbackBaseline;
function functionMetadata(){
 return JSON.parse(sql("select jsonb_agg(jsonb_build_object('schema',n.nspname,'name',p.proname,'args',pg_get_function_identity_arguments(p.oid),'owner',pg_get_userbyid(p.proowner),'acl',p.proacl::text,'definition',pg_get_functiondef(p.oid)) order by n.nspname,p.proname) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname='private' and p.proname='tool_traceability_recalc_inventory') or (n.nspname='public' and p.proname in ('tool_traceability_create_request','tool_traceability_update_request','tool_traceability_return_request'))").stdout.trim());
}
function onlyAcl(rows){return rows.map(({definition,...metadata})=>metadata);}
if(lifecycle){
 // Reproduce the inspected production execution grants in the disposable DB.
 sql("revoke all on function private.tool_traceability_recalc_inventory(uuid,text),public.tool_traceability_create_request(uuid,jsonb),public.tool_traceability_update_request(uuid,text,jsonb,bigint),public.tool_traceability_return_request(uuid,text,jsonb,boolean,date,bigint) from public,anon,authenticated; grant execute on function public.tool_traceability_create_request(uuid,jsonb),public.tool_traceability_update_request(uuid,text,jsonb,bigint),public.tool_traceability_return_request(uuid,text,jsonb,boolean,date,bigint) to authenticated");
 rollbackBaseline=functionMetadata();
 assert.equal(rollbackBaseline.length,4);
}
if(corrected)file(revised?'supabase/migration-candidates/cp-tt-crm-01a1-atomic-custody.sql':'supabase/migration-candidates/cp-tt-crm-01a-atomic-reservation.sql');
if(lifecycle){
 assert.deepEqual(onlyAcl(functionMetadata()),onlyAcl(rollbackBaseline));
 console.log('PASS: candidate preserves four function signatures, owners and execute ACLs');
}
sql("insert into public.tool_traceability_tools(id,workspace_id,name,creator_user_id) select id,'"+workspace+"',id,'"+actors[0]+"' from unnest(array['fixture-resubmit','fixture-reserve','fixture-rollback-a','fixture-rollback-z','fixture-multi-a','fixture-multi-z']) id");
function requestId(actor,id,ref){
 const result=sql(query(actor,id,ref));
 return JSON.parse(result.stdout.trim().split('\n').at(-1)).id;
}
function requestUpdate(actor,id,status,ok=true){
 return sql("select set_config('test.actor','"+actor+"',false); select public.tool_traceability_update_request('"+workspace+"','"+id+"',jsonb_build_object('requestStatus','"+status+"'),null);",{ok});
}

// Force both transactions to pass the nonlocking availability read before UPDATE.
const gate=spawn('psql',['-X','-qAt','-v','ON_ERROR_STOP=1'],{env:{...process.env,PGAPPNAME:'tt-race-gate'},stdio:['pipe','pipe','pipe']});
let gateOutput='',gateError='';
gate.stdout.on('data',x=>gateOutput+=x);gate.stderr.on('data',x=>gateError+=x);
gate.stdin.write("begin; select id from public.tool_traceability_tools where id='fixture-race' for no key update;\n");
const workers=[];
try{
 for(let i=0;i<100&&!gateOutput.includes('fixture-race');i++)await delay(50);
 assert.match(gateOutput,/fixture-race/,gateError);
 workers.push(worker(0,'fixture-race','FIXTURE-A'),worker(1,'fixture-race','FIXTURE-B'));
 let blocked=0;
 for(let i=0;i<150;i++){
  blocked=Number(sql("select count(*) from pg_stat_activity where application_name in ('tt-race-0','tt-race-1') and wait_event_type='Lock'").stdout.trim());
  if(blocked===2)break;
  await delay(50);
 }
 assert.equal(blocked,2,'both independent sessions must be blocked on the held tool row');
 gate.stdin.end('commit;\\q\n');
 const results=await Promise.all(workers.map(w=>w.done));
 assert.equal(results.filter(r=>r.code===0).length,corrected?1:2,results.map(r=>r.err).join('\n'));
 assert.equal(activeCount('fixture-race'),corrected?1:2);
 const qty=Number(sql("select borrowed_quantity from public.tool_traceability_tools where id='fixture-race'").stdout.trim());
 assert.equal(qty,corrected?1:2);
 console.log((corrected?'PASS: atomic caller-supplied reference contention; one reservation, borrowed_quantity=':'REPRODUCED: caller-supplied references permit two active reservations of one unit; persisted borrowed_quantity=')+qty);
}finally{if(!gate.killed)gate.kill();for(const w of workers)if(w.child.exitCode===null)w.child.kill();}

// Generated references take the shared counter lock and must still reject the loser.
const generated=await Promise.all([worker(0,'fixture-counter',null).done,worker(1,'fixture-counter',null).done]);
assert.equal(generated.filter(x=>x.code===0).length,1,generated.map(r=>r.err).join('\n'));
assert.equal(activeCount('fixture-counter'),1);
console.log('PASS: generated references serialize through the counter in the current source contract');

// Oversized quantity is accepted by the current creation contract.
const oversized=sql(query(actors[0],'fixture-quantity','FIXTURE-QTY',2),{ok:false});
if(corrected)expectConflict(oversized);else assert.equal(oversized.status,0,oversized.stderr);
assert.equal(activeCount('fixture-quantity'),corrected?0:1);
assert.equal(Number(sql("select borrowed_quantity from public.tool_traceability_tools where id='fixture-quantity'").stdout.trim()),corrected?0:2);
console.log(corrected?'PASS: oversized reservation rejected with complete rollback':'REPRODUCED: request quantity 2 accepted against stock quantity 1');

const rejected=requestId(actors[0],'fixture-resubmit','FIXTURE-REJECTED');
requestUpdate(actors[0],rejected,'Rejected');
requestId(actors[1],'fixture-resubmit','FIXTURE-NEW-OWNER');
const resubmit=requestUpdate(actors[0],rejected,'Pending Approval',false);
if(corrected)expectConflict(resubmit);else assert.equal(resubmit.status,0,resubmit.stderr);
assert.equal(activeCount('fixture-resubmit'),corrected?1:2);
console.log(corrected?'PASS: resubmission cannot reclaim another request’s tool':'REPRODUCED: rejected request can reclaim a tool already reserved by another request');

const reserveId=requestId(actors[0],'fixture-reserve','FIXTURE-RESERVE');
const reserve=sql("select set_config('test.actor','"+actors[0]+"',false); select public.tool_traceability_inventory_reserve('"+workspace+"','"+reserveId+"',jsonb_build_object('fixture-reserve',2));",{ok:false});
if(corrected)expectConflict(reserve);else assert.equal(reserve.status,0,reserve.stderr);
assert.equal(Number(sql("select quantity from public.tool_traceability_request_tools where tool_id='fixture-reserve'").stdout.trim()),corrected?1:2);
console.log(corrected?'PASS: existing quantity update cannot exceed stock':'REPRODUCED: existing inventory reservation adjustment accepts excess quantity');

if(corrected){
 // A multi-tool failure must roll back the earlier successful claim and request.
 requestId(actors[1],'fixture-rollback-z','FIXTURE-BLOCKED');
 const rollbackFields=JSON.stringify({reference:'FIXTURE-ROLLBACK',name:'Fixture',tools:{linkedItems:[{id:'fixture-rollback-a'},{id:'fixture-rollback-z'}]},_toolQuantities:{'fixture-rollback-a':1,'fixture-rollback-z':1},teamLeader:[{id:'eng-1'}],teamMembers:[]});
 const deliveryBefore=lifecycle?sql("select (select count(*) from public.tool_traceability_delivery_ledger16)||( ':' )||(select count(*) from public.tool_traceability_notifications)").stdout.trim():null;
 const result=sql("select set_config('test.actor','"+actors[0]+"',false); select public.tool_traceability_create_request_with_team_v2('"+workspace+"','"+rollbackFields+"'::jsonb);",{ok:false});
 if(lifecycle){
  assert.equal(sql("select (select count(*) from public.tool_traceability_delivery_ledger16)||( ':' )||(select count(*) from public.tool_traceability_notifications)").stdout.trim(),deliveryBefore);
  console.log('PASS: failed multi-tool request rolls back real notification delivery and ledger');
 }
 expectConflict(result);
 assert.equal(activeCount('fixture-rollback-a'),0);
 assert.equal(sql("select availability from public.tool_traceability_tools where id='fixture-rollback-a'").stdout.trim(),'Available');
 assert.equal(sql("select count(*) from public.tool_traceability_requests where reference='FIXTURE-ROLLBACK'").stdout.trim(),'0');
 assert.equal(sql("select count(*) from public.tool_traceability_activity where detail->>'reference'='FIXTURE-ROLLBACK'").stdout.trim(),'0');
 console.log('PASS: multi-tool request failure rolls back all custody and audit changes');
}


// Verify the native submission recovery marker survives the existing payload
// contract and is returned by creator-scoped My Requests. No new database fields.
if(corrected){
 const marker='fixture-client-submission-01';
 const marked=JSON.parse(fields('fixture-multi-a','FIXTURE-MARKER'));
 marked.clientSubmissionId=marker;
 const result=sql("select set_config('test.actor','"+actors[0]+"',false); select public.tool_traceability_create_request_with_team_v2('"+workspace+"','"+JSON.stringify(marked)+"'::jsonb);");
 const receipt=JSON.parse(result.stdout.trim().split('\n').at(-1));
 assert.equal(receipt.clientSubmissionId,marker);
 assert.equal(receipt.loggedBy[0].id,actors[0]);
 const mine=sql("select set_config('test.actor','"+actors[0]+"',false); select public.tool_traceability_list_my_requests_v1('"+workspace+"');");
 const page=JSON.parse(mine.stdout.trim().split('\n').at(-1));
 assert.equal(page.items.find(row=>row.id===receipt.id).clientSubmissionId,marker);
 const other=sql("select set_config('test.actor','"+actors[1]+"',false); select public.tool_traceability_list_my_requests_v1('"+workspace+"');");
 assert.ok(!JSON.parse(other.stdout.trim().split('\n').at(-1)).items.some(row=>row.clientSubmissionId===marker));
 console.log('PASS: native client receipt marker persists through real RPC and creator-scoped readback');
}

// Existing signed read contract isolates creator histories, using two fixture identities.
for(const actor of actors){
 const result=sql("select set_config('test.actor','"+actor+"',false); select public.tool_traceability_list_my_requests_v1('"+workspace+"');");
 const page=JSON.parse(result.stdout.trim().split('\n').at(-1));
 assert.ok(page.items.length>0);
 assert.ok(page.items.every(row=>row.loggedBy[0].id===actor));
}
console.log('PASS: My Requests creator scope on two disposable identities');

if(lifecycle){
 file('sql/tests/cp-tt-crm-01a1-lifecycle.sql',['-v','revised='+String(revised)]);
 const countSql="select (select count(*) from public.tool_traceability_tools)||( ':' )||(select count(*) from public.tool_traceability_requests)||( ':' )||(select count(*) from public.tool_traceability_request_tools)";
 const recordCounts=sql(countSql).stdout.trim();
 file('supabase/migration-candidates/cp-tt-crm-01a1-rollback.sql');
 assert.deepEqual(functionMetadata(),rollbackBaseline);
 assert.equal(sql(countSql).stdout.trim(),recordCounts);
 console.log('PASS: exact preflight rollback restores four original definitions and ACLs without deleting records');
}
