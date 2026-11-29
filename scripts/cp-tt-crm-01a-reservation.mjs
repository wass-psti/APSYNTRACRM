import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawn,spawnSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';

const workspace='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const actors=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'];
function sql(query,{ok=true}={}){
 const result=spawnSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-c',query],{encoding:'utf8'});
 if(ok&&result.status!==0)throw Error(result.stderr||'psql failed');
 return result;
}
function file(path){
 const result=spawnSync('psql',['-X','-q','-v','ON_ERROR_STOP=1','-f',path],{encoding:'utf8'});
 if(result.status!==0)throw Error(result.stderr);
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
 const child=spawn('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-c',query(actors[index],id,ref)],{env:{...process.env,PGAPPNAME:'tt-race-'+index},stdio:['ignore','pipe','pipe']});
 let out='',err='';
 child.stdout.on('data',x=>out+=x);child.stderr.on('data',x=>err+=x);
 const done=new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',code=>resolve({code,out,err}));});
 return {child,done};
}
function activeCount(id){
 return Number(sql("select count(*) from public.tool_traceability_request_tools where tool_id='"+id+"' and returned_at is null").stdout.trim());
}
file('sql/tests/cp-tt-crm-01a-reservation-setup.sql');
// Load the actual versioned wrapper functions, not rewritten copies.
const runtime='supabase/migrations/20261005030406_tool_traceability_runtime_contract_completion.sql';
extract(runtime,'private.tool_traceability_can_create');
extract(runtime,'private.tool_traceability_can_manage');
extract(runtime,'public.tool_traceability_create_item');
const roster='supabase/migrations/20261010013908_tool_traceability_corrected_workspace_personnel_directory_cp06.sql';
const rosterSource=readFileSync(roster,'utf8');
const table=rosterSource.match(/CREATE TABLE IF NOT EXISTS public\.tool_traceability_personnel_v2\s*\([\s\S]*?\n\);/);
assert.ok(table);sql(table[0]);
sql("insert into public.tool_traceability_personnel_v2(workspace_id,id,name,role,team) values('"+workspace+"','eng-1','Fixture leader','Team Leader','Fixture team')");
extract('supabase/migrations/20261010014117_tool_traceability_request_roster_authority_native_cp06.sql','public.tool_traceability_create_request_with_team_v2');
extract(roster,'public.tool_traceability_personnel_list_v2');
extract('supabase/migrations/20261010004227_tool_traceability_my_requests_native_cp02.sql','public.tool_traceability_list_my_requests_v1');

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
 assert.deepEqual(results.map(r=>r.code),[0,0],results.map(r=>r.err).join('\n'));
 assert.equal(activeCount('fixture-race'),2);
 const qty=Number(sql("select borrowed_quantity from public.tool_traceability_tools where id='fixture-race'").stdout.trim());
 console.log('REPRODUCED: caller-supplied references permit two active reservations of one unit; persisted borrowed_quantity='+qty);
}finally{if(!gate.killed)gate.kill();for(const w of workers)if(w.child.exitCode===null)w.child.kill();}

// Generated references take the shared counter lock and must still reject the loser.
const generated=await Promise.all([worker(0,'fixture-counter',null).done,worker(1,'fixture-counter',null).done]);
assert.equal(generated.filter(x=>x.code===0).length,1,generated.map(r=>r.err).join('\n'));
assert.equal(activeCount('fixture-counter'),1);
console.log('PASS: generated references serialize through the counter in the current source contract');

// Oversized quantity is accepted by the current creation contract.
const oversized=sql(query(actors[0],'fixture-quantity','FIXTURE-QTY',2));
assert.equal(oversized.status,0);
assert.equal(Number(sql("select borrowed_quantity from public.tool_traceability_tools where id='fixture-quantity'").stdout.trim()),2);
console.log('REPRODUCED: request quantity 2 accepted against stock quantity 1');

// Existing signed read contract isolates creator histories, using two fixture identities.
for(const actor of actors){
 const result=sql("select set_config('test.actor','"+actor+"',false); select public.tool_traceability_list_my_requests_v1('"+workspace+"');");
 const page=JSON.parse(result.stdout.trim().split('\n').at(-1));
 assert.ok(page.items.length>0);
 assert.ok(page.items.every(row=>row.loggedBy[0].id===actor));
}
console.log('PASS: My Requests creator scope on two disposable identities');
