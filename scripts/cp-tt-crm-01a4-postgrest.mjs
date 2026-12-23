import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHmac} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
const workspace='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const actors=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'];
const secret=process.env.TT_FIXTURE_JWT_SECRET;
const url='http://127.0.0.1:3100';
assert.ok(secret?.length>=32);
function run(command,args){const x=spawnSync(command,args,{encoding:'utf8'});if(x.status!==0)throw Error(x.stderr);return x.stdout.trim();}
function sql(query){return run('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-c',query]);}
function apply(path){run('psql',['-X','-q','-v','ON_ERROR_STOP=1','-f',path]);}
function token(actor){
 const enc=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
 const unsigned=enc({alg:'HS256',typ:'JWT'})+'.'+enc({role:'authenticated',sub:actor,exp:Math.floor(Date.now()/1000)+600});
 return unsigned+'.'+createHmac('sha256',secret).update(unsigned).digest('base64url');
}
async function call(actor,id,marker,qty=1,signal=AbortSignal.timeout(8000)){
 const fields={name:'Fixture',tools:{linkedItems:[{id}]},_toolQuantities:{[id]:qty},teamLeader:[{id:'eng-1'}],teamMembers:[],borrowWindow:{from:'2026-11-29',to:'2026-11-30'},clientSubmissionId:marker};
 const response=await fetch(url+'/rpc/tool_traceability_create_request_with_team_v2',{method:'POST',headers:{Authorization:'Bearer '+token(actor),'Content-Type':'application/json'},body:JSON.stringify({p_workspace_id:workspace,p_fields:fields}),signal});
 return {status:response.status,body:await response.json()};
}
function metadata(){return JSON.parse(sql("select jsonb_agg(jsonb_build_object('name',p.proname,'oid',p.oid,'owner',pg_get_userbyid(p.proowner),'acl',p.proacl::text,'def',pg_get_functiondef(p.oid)) order by p.proname) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where (n.nspname='private' and p.proname='tool_traceability_recalc_inventory') or (n.nspname='public' and p.proname='tool_traceability_create_request')"));}
async function ready(){for(let i=0;i<60;i++){try{const r=await fetch(url+'/',{headers:{Authorization:'Bearer '+token(actors[0])},signal:AbortSignal.timeout(1000)});if(r.ok)return;}catch{}await delay(250);}throw Error('PostgREST startup deadline');}
const baseline=metadata();assert.equal(baseline.length,2);
await ready();
const first=await call(actors[0],'fixture-gateway-baseline','baseline-winner');
assert.equal(first.status,200,JSON.stringify(first));
const old=await call(actors[1],'fixture-gateway-baseline','baseline-loser',1,AbortSignal.timeout(1500)).catch(error=>({timeout:error.name==='TimeoutError'||error.name==='AbortError'}));
assert.equal(old.timeout,true,'PostgREST 14.5 retry reproduction: '+JSON.stringify(old));
assert.equal(sql("select count(*) from public.tool_traceability_request_tools where tool_id='fixture-gateway-baseline' and returned_at is null"),'1');
console.log('REPRODUCED: existing 40001 does not deliver terminal conflict within 1.5 seconds; winner remains held');
run('docker',['rm','-f','tt-conflict-gateway']);
apply('supabase/migration-candidates/cp-tt-crm-01a4-terminal-conflict.sql');
const after=metadata();
assert.deepEqual(after.map(({def,...rest})=>rest),baseline.map(({def,...rest})=>rest));
assert.deepEqual(after.map(row=>row.def),baseline.map(row=>row.def.replace(/errcode='40001'/ig,"errcode='PT409'")));
run('bash',['scripts/cp-tt-crm-01a4-start-gateway.sh']);await ready();
const race=await Promise.all([call(actors[0],'fixture-gateway-race','race-1'),call(actors[1],'fixture-gateway-race','race-2')]);
assert.equal(race.filter(row=>row.status===200).length,1,JSON.stringify(race));
const loss=race.filter(row=>row.status===409);assert.equal(loss.length,1,JSON.stringify(race));assert.equal(loss[0].body.code,'PT409');
assert.equal(sql("select count(*) from public.tool_traceability_request_tools where tool_id='fixture-gateway-race' and returned_at is null"),'1');
assert.equal(sql("select borrowed_quantity from public.tool_traceability_tools where id='fixture-gateway-race'"),'1');
assert.equal(sql("select count(*) from public.tool_traceability_requests where payload->>'clientSubmissionId' in ('race-1','race-2')"),'1');
console.log('PASS: PostgREST 14.5, two JWT identities, one commit and definitive HTTP 409/PT409 before release');
for(const [id,marker,qty] of [['fixture-gateway-quantity','oversized',2],['fixture-gateway-race','already-held',1]]){
 const r=await call(actors[0],id,marker,qty);assert.equal(r.status,409);assert.equal(r.body.code,'PT409');
 assert.equal(sql("select count(*) from public.tool_traceability_requests where payload->>'clientSubmissionId'='"+marker+"'"),'0');
}
console.log('PASS: insufficient stock and occupied-tool conflicts terminal, no request residue');
apply('supabase/migration-candidates/cp-tt-crm-01a4-rollback.sql');assert.deepEqual(metadata(),baseline);
console.log('PASS: rollback restores exact definitions, identities, ownership and ACLs');
