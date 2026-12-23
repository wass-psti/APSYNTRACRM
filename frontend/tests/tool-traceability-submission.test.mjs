import test from 'node:test';
import assert from 'node:assert/strict';
import {createToolTraceabilityRepository} from '../apps/ToolTraceability/repository.js';
const fields={name:'Leader',tools:{linkedItems:[{id:'t1'}]},_toolQuantities:{t1:1},teamLeader:[{id:'p1'}],teamMembers:[],borrowWindow:{from:'2026-11-29',to:'2026-11-30'},purpose:'Fixture'};
function setup() {
 const auth={isSignedIn:true,userId:'u1'}, map=new Map(), calls=[], rows=[];
 const storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 let behavior='ok', finish;
 const api={async rpc(name,args,options){
  calls.push({name,args,options});
  if(name.endsWith('create_request_with_team_v2')){
   if(behavior==='conflict'||behavior==='terminal')throw Object.assign(new Error('Tool unavailable'),{status:409,code:behavior==='terminal'?'PT409':'40001'});
   const row={id:'r1',reference:'TRC-0001',loggedBy:[{id:'u1'}],clientSubmissionId:args.p_fields.clientSubmissionId};
   if(behavior==='delayed')await new Promise(resolve=>{finish=resolve;});
   rows.push(row);
   if(behavior==='lost')throw Object.assign(new Error('timeout'),{mayHaveCommitted:true});
   return row;
  }
  return name.endsWith('list_my_requests_v1')?{items:rows.slice(),total:rows.length,cursor:null}:{items:[],total:0,cursor:null};
 }};
 const build=(workspaceId='w')=>createToolTraceabilityRepository({auth,api,workspaceId,storage,createId:()=> 'attempt-1'});
 return {auth,calls,rows,build,set:v=>behavior=v,finish:()=>finish()};
}
test('signed submission preserves field mapping, generated reference and one mutation call',async()=>{
 const x=setup(), repo=x.build();
 const result=await repo.submit(fields);
 assert.equal(result.reference,'TRC-0001');
 assert.deepEqual(x.calls[0],{name:'tool_traceability_create_request_with_team_v2',args:{p_workspace_id:'w',p_fields:{...fields,clientSubmissionId:'attempt-1'}},options:{requestKind:'mutation',retryUnauthorized:false}});
 assert.equal(repo.pendingSubmission(),null);
 assert.equal((await repo.load()).myRequests[0].id,'r1');
});
test('double submission during pending write cannot send twice',async()=>{
 const x=setup(),repo=x.build();x.set('delayed');
 const first=repo.submit(fields);await assert.rejects(repo.submit(fields),/earlier submission/i);
 x.finish();await first;
 assert.equal(x.calls.length,1);
});
test('definite server conflict releases pending marker without discarding reviewed fields',async()=>{
 const x=setup(),repo=x.build();x.set('conflict');
 await assert.rejects(repo.submit(fields),/unavailable/);
 assert.equal(repo.pendingSubmission(),null);assert.equal(x.rows.length,0);
 x.set('ok');await repo.submit(fields);
 assert.equal(x.rows.length,1);
});
test('lost receipt survives reload, is recovered through creator-scoped read and never resubmitted',async()=>{
 const x=setup(),repo=x.build();x.set('lost');
 await assert.rejects(repo.submit(fields),/unconfirmed/);
 const reloaded=x.build();await assert.rejects(reloaded.submit(fields),/earlier submission/i);
 assert.equal(x.build('other').pendingSubmission(),null);
 const snapshot=await reloaded.load();assert.equal(snapshot.recoveredRequest.reference,'TRC-0001');
 assert.equal(reloaded.pendingSubmission(),null);
 assert.equal(x.calls.filter(c=>c.name.endsWith('create_request_with_team_v2')).length,1);
});
test('session change during mutation does not return receipt to changed identity',async()=>{
 const x=setup(),repo=x.build();x.set('delayed');
 const pending=repo.submit(fields);x.auth.userId='u2';x.finish();
 await assert.rejects(pending,/unconfirmed/);
 await assert.rejects(repo.load(),/session changed/);
 assert.equal(x.build().pendingSubmission(),null);
 x.auth.userId='u1';assert.equal((await x.build().load()).recoveredRequest.reference,'TRC-0001');
});

test('PT409 stock conflict clears pending marker without automatic replay',async()=>{
 const x=setup(),repo=x.build();x.set('terminal');
 await assert.rejects(repo.submit(fields),e=>e.code==='PT409'&&e.status===409);
 assert.equal(repo.pendingSubmission(),null);assert.equal(x.calls.length,1);assert.equal(x.rows.length,0);
 x.set('ok');await repo.submit(fields);assert.equal(x.rows.length,1);
});
