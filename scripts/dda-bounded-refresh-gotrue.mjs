// Real disposable GoTrue JWTs, PostgREST RPCs and actual WorkTracer repository.
// Native browser presentation has its own four-layout fixture. No credentials,
// tokens or user payloads are logged, and no production services are contacted.
import assert from 'node:assert/strict';
import {randomUUID, randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createActivityRepository} from '../frontend/apps/DailyDepartmentActivity/activity-repository.js';
import {createActivityController} from '../frontend/apps/DailyDepartmentActivity/activity-controller.js';

const [authPort,restPort,dbName]=process.argv.slice(2);
assert.match(authPort,/^\d{2,5}$/);assert.match(restPort,/^\d{2,5}$/);
const local=dbName==='--local';
if(local){
 assert.equal(process.env.PGHOST,'127.0.0.1');
 assert.equal(process.env.PGDATABASE,'dda_gotrue_fixture');
 assert.match(process.env.PGPORT||'',/^\d{2,5}$/);
}else assert.match(dbName,/^ddarefresh-\d+-pg$/);
const authBase='http://127.0.0.1:'+authPort,restBase='http://127.0.0.1:'+restPort;
const w='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002';
const password=randomBytes(24).toString('base64url')+'Aa1!';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
function sql(query){
 const args=['-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-c',query];
 return execFileSync(local?'psql':'docker',local?args:['exec',dbName,'psql',...args],{encoding:'utf8',timeout:12000}).trim();
}
assert.equal(sql('select marker from private.dda_signed_disposable_fixture'),'dda-bounded-refresh-gotrue-only');
assert.ok(Number(sql("select current_setting('server_version_num')"))>=170000);
async function call(base,path,{method='GET',body,token}={}){
 const response=await fetch(base+path,{method,headers:{Accept:'application/json',
  ...(body===undefined?{}:{'Content-Type':'application/json'}),
  ...(token?{Authorization:'Bearer '+token}:{})},
  ...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(12000)});
 const raw=await response.text();
 let data;try{data=JSON.parse(raw);}catch{data=raw;}
 return {status:response.status,data,bytes:Buffer.byteLength(raw)};
}
async function ready(base,path){
 for(let i=0;i<45;i++){
  try{if((await call(base,path)).status<500)return;}catch{}
  await new Promise(resolve=>setTimeout(resolve,350));
 }
 throw Error('Disposable service unavailable: '+path);
}
async function login(){
 const email='fixture-'+randomBytes(8).toString('hex')+'@example.test';
 const signup=await call(authBase,'/signup',{method:'POST',body:{email,password}});
 assert.equal(signup.status,200,'fixture GoTrue signup');
 const session=await call(authBase,'/token?grant_type=password',{method:'POST',body:{email,password}});
 assert.equal(session.status,200,'fixture GoTrue password token');
 assert.match(session.data.user.id,uuid);assert.ok(session.data.access_token&&session.data.refresh_token);
 const fresh=await call(authBase,'/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:session.data.refresh_token}});
 assert.equal(fresh.status,200,'fixture GoTrue refresh token');
 assert.equal(fresh.data.user.id,session.data.user.id);
 const actor={id:session.data.user.id,token:fresh.data.access_token};
 const claims=JSON.parse(Buffer.from(actor.token.split('.')[1],'base64url'));
 assert.equal(claims.sub,actor.id);assert.equal(claims.role,'authenticated');assert.match(claims.session_id,uuid);
 actor.sessionId=claims.session_id;
 assert.equal((await call(authBase,'/user',{token:actor.token})).data.id,actor.id);
 assert.equal(sql("select count(*) from auth.sessions where id='"+actor.sessionId+"'::uuid and user_id='"+actor.id+"'::uuid"),'1');
 return actor;
}
const rpc=(actor,name,args)=>call(restBase,'/rpc/'+name,{method:'POST',body:args,token:actor?.token});
const refresh=(actor,workspaceId=w,revision=null,directoryDigest=null)=>rpc(actor,'dda_refresh_v1',{
 p_workspace_id:workspaceId,p_known_revision:revision,p_known_directory_digest:directoryDigest
});
function successful(receipt){
 assert.equal(receipt.status,200,'signed DDA RPC returned '+receipt.status+' '+(receipt.data?.code||''));
 return receipt.data;
}
function denied(receipt,code){
 assert.ok([401,403].includes(receipt.status),'Expected HTTP denial; actual '+receipt.status);
 if(code)assert.equal(receipt.data?.code,code);
 assert.equal(Boolean(receipt.data?.snapshot),false);
}
function fingerprint(){
 // Read-only invariant for every DDA table, including commands and audit
 // history. Only expose a hash internally, never contents.
 return sql(`select encode(sha256(convert_to(jsonb_build_object(
  'state',(select jsonb_agg(to_jsonb(t) order by workspace_id) from dda.workspace_state t),
  'tasks',(select jsonb_agg(to_jsonb(t) order by workspace_id,id) from dda.activity t),
  'people',(select jsonb_agg(to_jsonb(t) order by workspace_id,id) from dda.person t),
  'departments',(select jsonb_agg(to_jsonb(t) order by workspace_id,id) from dda.department t),
  'categories',(select jsonb_agg(to_jsonb(t) order by workspace_id,id) from dda.category t),
  'receipts',(select jsonb_agg(to_jsonb(t) order by workspace_id,request_id) from dda.command_receipt t),
  'events',(select jsonb_agg(to_jsonb(t) order by workspace_id,request_id) from dda.activity_event t)
 )::text,'UTF8')),'hex')`);
}
function native(actor){
 const values=new Map(),calls=[];
 let organizationReads=0;
 const auth={isSignedIn:true,userId:actor.id};
 const storage={get length(){return values.size;},key(i){return [...values.keys()][i]??null;},
  getItem(k){return values.get(k)??null;},setItem(k,v){values.set(k,v);},removeItem(k){values.delete(k);}};
 const repository=createActivityRepository({auth,workspaceId:w,storage,loadOrganization:async()=>{organizationReads++;return null;},api:{
  async rpc(name,args){
   calls.push(name);
   const result=await rpc(actor,name,args);
   if(result.status!==200)throw Object.assign(Error('Signed DDA RPC failed'),{status:result.status,code:result.data?.code});
   return result.data;
  }
 }});
 const controller=createActivityController({repository,workspaceId:w,userId:actor.id,draftStorage:storage});
 return {repository,controller,calls,values,get organizationReads(){return organizationReads;}};
}
function seedActor(actor,workspaceId,label,{assigned=true}={}){
 assert.match(actor.id,uuid);assert.match(workspaceId,uuid);assert.match(label,/^[A-Za-z ]+$/);
 sql(`insert into public.profiles values('${actor.id}','${label}','active');
 insert into public.workspace_members(workspace_id,user_id,active) values('${workspaceId}','${actor.id}',true);
 ${assigned?`insert into agt.person values('${workspaceId}','${actor.id}','ops','${label}','crm-user');
 insert into dda.person(workspace_id,id,name,department_id) values('${workspaceId}','${actor.id}','${label}','ops');`:''}`);
}
const exactProjection=(a,b)=>{
 for(const key of ['workspaceId','revision','directory','categories','records','taskManagementEnabled','multiTaskOwnersEnabled'])
  assert.deepEqual(a[key],b[key],'projection '+key);
};

await ready(authBase,'/health');await ready(restBase,'/');
assert.equal(sql(`select has_function_privilege('authenticated','public.dda_refresh_v1(uuid,bigint,text)','execute'),
 has_function_privilege('anon','public.dda_refresh_v1(uuid,bigint,text)','execute'),
 has_function_privilege('service_role','public.dda_refresh_v1(uuid,bigint,text)','execute'),
 has_function_privilege('authenticated','dda.refresh_capacity(uuid,boolean)','execute'),
 has_table_privilege('authenticated','dda.activity','select')`),'t|f|f|f|f');
const a=await login(),b=await login(),foreign=await login();
seedActor(a,w,'Fixture actor');seedActor(b,w,'Fixture peer');seedActor(foreign,other,'Foreign actor');
sql(`insert into dda.workspace_state values('${w}',0),('${other}',0);
 insert into dda.activity(workspace_id,id,person_id,department_id,activity_date,title,details,status)
 select '${w}',gen_random_uuid(),'${a.id}','ops','2026-12-28','Fixture task '||i,'Synthetic details','Pending' from generate_series(1,17) i;`);
const baseline=fingerprint(),initialResponse=await refresh(a),initial=successful(initialResponse);
assert.equal(initial.state,'changed');assert.equal(initial.actorId,a.id);assert.equal(initial.workspaceId,w);
assert.equal(initial.snapshot.records.length,17);assert.match(initial.directoryDigest,/^[a-f0-9]{64}$/);
assert.deepEqual(initial.snapshot,successful(await rpc(a,'dda_snapshot_v1',{p_workspace_id:w})));
const receipt=successful(await refresh(b,w,initial.revision,initial.directoryDigest));
assert.equal(receipt.state,'unchanged');assert.equal(receipt.actorId,b.id);assert.equal(Object.hasOwn(receipt,'snapshot'),false);
denied(await refresh(null),null);
denied(await refresh(a,other),'42501');denied(await refresh(foreign,w),'42501');
assert.equal(fingerprint(),baseline);
const ui=native(a),current=await ui.controller.load();
assert.equal(current.records.length,17);
const timings=[];
for(let i=0;i<20;i++){
 const start=performance.now();assert.equal(await ui.controller.refreshQuiet(),null);timings.push(performance.now()-start);
}
assert.deepEqual(ui.calls,['dda_snapshot_v1',...Array(20).fill('dda_refresh_v1')]);
assert.equal(ui.organizationReads,1);assert.equal(ui.values.size,0);assert.equal(fingerprint(),baseline);
const unchangedHttp=await refresh(a,w,initial.revision,initial.directoryDigest);
assert.equal(successful(unchangedHttp).state,'unchanged');assert.ok(unchangedHttp.bytes<=512);
const ms=[...timings].sort((x,y)=>x-y);
console.log('DDA_GOTRUE_UNCHANGED_PASS',JSON.stringify({requests:20,bytes:unchangedHttp.bytes,p95Ms:Math.round(ms[Math.ceil(ms.length*.95)-1]*100)/100,records:17,readsOnly:true}));

// One explicit ordinary signed save by the peer, then read-only refresh and
// exact authoritative readback. The refresh itself must not mutate any DDA row.
const taskId=randomUUID(),saved=successful(await rpc(b,'dda_submit_v1',{
 p_workspace_id:w,p_request_id:randomUUID(),p_expected_revision:initial.revision,p_action:'save-activity',
 p_record:{id:taskId,personId:a.id,departmentId:'ops',date:'2026-12-28',title:'Signed changed task',details:'',status:'Pending',categoryId:null,ownerIds:[]}
}));
assert.ok(saved.acknowledgedRequestId);assert.equal(saved.revision,initial.revision+1);
const postSave=fingerprint();
const changed=await ui.controller.refreshQuiet();
assert.equal(changed.state,'changed');assert.equal(changed.snapshot.records.length,18);
assert.ok(changed.snapshot.records.some(row=>row.id===taskId));
exactProjection(changed.snapshot,successful(await rpc(a,'dda_snapshot_v1',{p_workspace_id:w})));
assert.equal(fingerprint(),postSave);assert.equal(ui.organizationReads,1);

// A new real signed workspace member changes the unassigned projection but
// not DDA's revision, activities, journals or any other DDA table.
const extra=await login();seedActor(extra,w,'New fixture member',{assigned:false});
const directory=await ui.controller.refreshQuiet();
assert.equal(directory.state,'changed');assert.equal(directory.snapshot.revision,saved.revision);
assert.ok(directory.snapshot.directory.unassigned.some(row=>row.id===extra.id));
exactProjection(directory.snapshot,successful(await rpc(a,'dda_snapshot_v1',{p_workspace_id:w})));
assert.equal(fingerprint(),postSave);assert.equal(ui.organizationReads,1);
sql(`update public.workspace_members set active=false where workspace_id='${w}' and user_id='${extra.id}'`);
const removed=await ui.controller.refreshQuiet();assert.equal(removed.state,'changed');
assert.equal(removed.snapshot.revision,saved.revision);assert.ok(!removed.snapshot.directory.unassigned.some(row=>row.id===extra.id));
assert.equal(fingerprint(),postSave);
console.log('DDA_GOTRUE_CHANGE_PASS',JSON.stringify({signedSave:true,exactSnapshot:true,independentDirectoryChanges:2,refreshWrites:0}));

// Explicit application-entry revocation, membership revocation, and actual
// GoTrue logout each deny the new read. Never rely solely on a decoded JWT.
sql(`insert into public.apsyntra_workspace_module_roles values('${w}','${b.id}','daily-department-activity','access-only',false)`);
denied(await refresh(b),'42501');denied(await rpc(b,'dda_snapshot_v1',{p_workspace_id:w}),'42501');
sql(`delete from public.apsyntra_workspace_module_roles where workspace_id='${w}' and user_id='${b.id}';
 update public.workspace_members set active=false where workspace_id='${w}' and user_id='${b.id}'`);
denied(await refresh(b),'42501');
const logout=await call(authBase,'/logout',{method:'POST',token:a.token});
assert.ok([200,204].includes(logout.status),'fixture GoTrue logout');
assert.equal(sql("select count(*) from auth.sessions where id='"+a.sessionId+"'::uuid"),'0');
denied(await refresh(a),'28000');
assert.deepEqual(await ui.controller.refreshQuiet(),{state:'denied'});
assert.throws(()=>ui.controller.getSnapshot(),/Load DDA/);
assert.equal(fingerprint(),postSave);
assert.equal(ui.values.size,0);
assert.ok(!ui.calls.includes('dda_submit_v1'));
console.log('DDA_GOTRUE_SIGNED_REFRESH_PASS',JSON.stringify({realSignedAccounts:4,active:true,anonymousDenied:true,foreignDenied:true,
 applicationRevokedDenied:true,membershipRevokedDenied:true,loggedOutSessionDenied:true,repositoryDenialClears:true,refreshWrites:0}));
