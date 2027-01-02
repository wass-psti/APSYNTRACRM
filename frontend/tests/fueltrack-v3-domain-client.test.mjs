import test from 'node:test';
import assert from 'node:assert/strict';
import {FuelTrackV3DomainClient,verifyFuelTrackSubmission,verifyFuelTrackDecision} from '../fueltrack-v3-domain-client.js';
import {DomainApi} from '../data.js';
const board='7af78b3f-67bf-4600-9aa1-9006d19d486e';
const workspace='11111111-1111-4111-8111-111111111111';
const id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const key='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const snapshot={status:'VERIFIED_READ',boardId:board,workspaceId:workspace,
 rows:[],summary:{total:0,submitted:0,approved:0,rejected:0,refuelingDone:0,completed:0}};
const calls=[];
const auth={isSignedIn:true};
const api={rpc:async(name,args)=>{calls.push({name,args});
 return name==='fueltrack_v3_read'?snapshot:{id,state:name==='fueltrack_v3_submit'?'submitted':
 name==='fueltrack_v3_decide'?'approved':name==='fueltrack_v3_mark_refueled'?'refueling_done':'completed',revision:1};}};
const client=()=>new FuelTrackV3DomainClient({api,auth,workspaceId:workspace,boardId:board});
test('signed request read checks exact authoritative workspace and board scopes',async()=>{
 calls.length=0;const result=await client().read({limit:50});
 assert.equal(result.status,'VERIFIED_READ');
 assert.deepEqual(calls[0],{name:'fueltrack_v3_read',args:{p_board_id:board,p_limit:50}});
 const foreign=new FuelTrackV3DomainClient({api:{rpc:async()=>({...snapshot,workspaceId:id})},auth,workspaceId:workspace,boardId:board});
 await assert.rejects(foreign.read(),/Invalid signed/);
});
test('submission forwards caller-preserved idempotency key, no generated identifiers',async()=>{
 calls.length=0;await client().submit({clientKey:key,kind:'vehicle',details:{plate:'GAN 8289'}});
 assert.equal(calls[0].name,'fueltrack_v3_submit');
 assert.equal(calls[0].args.p_client_key,key);
});
test('review, refuel and completion route to distinct transactional RPCs',async()=>{
 calls.length=0;
 await client().decide({requestId:id,expectedRevision:1,decision:'approved'});
 await client().markRefueled({requestId:id,expectedRevision:2});
 await client().complete({requestId:id,expectedRevision:3,actualAmount:500,fuelLiters:10});
 assert.deepEqual(calls.map(x=>x.name),[
 'fueltrack_v3_decide','fueltrack_v3_mark_refueled','fueltrack_v3_complete']);
});
test('signed-out, malformed payload, and invalid revisions fail before backend request',async()=>{
 calls.length=0;const c=client();
 auth.isSignedIn=false;
 await assert.rejects(c.read(),/signed session required/);
 auth.isSignedIn=true;
 await assert.rejects(c.submit({clientKey:'invalid',kind:'vehicle',details:{}}),/Invalid clientKey/);
 await assert.rejects(c.decide({requestId:id,expectedRevision:0,decision:'approved'}),/Invalid decision/);
 await assert.rejects(c.complete({requestId:id,expectedRevision:1,actualAmount:-10,fuelLiters:5}),/Invalid refueling receipt/);
 assert.equal(calls.length,0);
});
test('rejection requires a non-empty bounded reason before the signed RPC',async()=>{
 calls.length=0;
 await assert.rejects(client().decide({requestId:id,expectedRevision:1,decision:'rejected',reason:'   '}),
  /Invalid decision/);
 await assert.rejects(client().decide({requestId:id,expectedRevision:1,decision:'rejected',reason:'x'.repeat(1001)}),
  /Invalid decision/);
 assert.equal(calls.length,0);
 await client().decide({requestId:id,expectedRevision:1,decision:'rejected',reason:'  Duplicate request  '});
 assert.equal(calls[0].name,'fueltrack_v3_decide');
 assert.equal(calls[0].args.p_decision,'rejected');
 assert.equal(calls[0].args.p_reason,'Duplicate request');
});

test('decision success requires the exact RPC receipt and matching fresh signed row',()=>{
 const approved={id,state:'approved',revision:2};
 const approvedRead={status:'VERIFIED_READ',rows:[{id,state:'approved',revision:2}]};
 assert.equal(verifyFuelTrackDecision(approved,approvedRead,
  {requestId:id,expectedRevision:1,decision:'approved'}).state,'approved');
 const rejected={id,state:'rejected',revision:4};
 const rejectedRead={status:'VERIFIED_READ',rows:[{id,state:'rejected',revision:4}]};
 assert.equal(verifyFuelTrackDecision(rejected,rejectedRead,
  {requestId:id,expectedRevision:3,decision:'rejected'}).state,'rejected');
 assert.throws(()=>verifyFuelTrackDecision(approved,approvedRead,
  {requestId:id,expectedRevision:1,decision:'rejected'}),/could not be reconciled/);
 assert.throws(()=>verifyFuelTrackDecision(approved,{...approvedRead,rows:[]},
  {requestId:id,expectedRevision:1,decision:'approved'}),/could not be reconciled/);
 assert.throws(()=>verifyFuelTrackDecision({...approved,revision:1},approvedRead,
  {requestId:id,expectedRevision:1,decision:'approved'}),/could not be reconciled/);
});

test('administrator deletion submits one or many unique request IDs to the signed RPC',async()=>{
 const deleted={status:'VERIFIED_DELETED',boardId:board,workspaceId:workspace,
  deletedIds:[id],deletedCount:1,storagePaths:[]};
 const seen=[];
 const c=new FuelTrackV3DomainClient({api:{rpc:async(name,args)=>{
  seen.push({name,args});return deleted;
 }},auth,workspaceId:workspace,boardId:board});
 const result=await c.deleteRequests({requestIds:[id]});
 assert.equal(result.deletedCount,1);
 assert.deepEqual(seen,[{name:'fueltrack_v3_delete_requests',
  args:{p_board_id:board,p_request_ids:[id]}}]);
 await assert.rejects(c.deleteRequests({requestIds:[]}),/1 and 100/);
 await assert.rejects(c.deleteRequests({requestIds:[id,id]}),/unique/);
 assert.equal(seen.length,1);
});
test('deletion response must reconcile exact Board, workspace and requested IDs',async()=>{
 const c=new FuelTrackV3DomainClient({api:{rpc:async()=>({
  status:'VERIFIED_DELETED',boardId:board,workspaceId:id,
  deletedIds:[id],deletedCount:1,storagePaths:[]
 })},auth,workspaceId:workspace,boardId:board});
 await assert.rejects(c.deleteRequests({requestIds:[id]}),/Invalid signed FuelTrack deletion response/);
});
test('pending receipt cleanup read is signed and Board/workspace scoped',async()=>{
 const c=new FuelTrackV3DomainClient({api:{rpc:async(name,args)=>{
  assert.equal(name,'fueltrack_v3_pending_delete_cleanup');
  assert.deepEqual(args,{p_board_id:board});
  return {status:'VERIFIED_CLEANUP_PENDING',boardId:board,workspaceId:workspace,storagePaths:[]};
 }},auth,workspaceId:workspace,boardId:board});
 assert.deepEqual(await c.pendingDeleteCleanup(),{
  status:'VERIFIED_CLEANUP_PENDING',boardId:board,workspaceId:workspace,storagePaths:[]
 });
});
test('receipt cleanup finalization accepts only paths scoped to the FuelTrack Board',async()=>{
 const seen=[];
 const c=new FuelTrackV3DomainClient({api:{rpc:async(name,args)=>{
  seen.push({name,args});return {status:'VERIFIED_CLEANUP_FINALIZED',removedCount:1};
 }},auth,workspaceId:workspace,boardId:board});
 await c.finalizeDelete({storagePaths:[board+'/cccccccc-cccc-4ccc-8ccc-cccccccccccc/dddddddd-dddd-4ddd-8ddd-dddddddddddd.png']});
 assert.equal(seen[0].name,'fueltrack_v3_finalize_delete');
 await assert.rejects(c.finalizeDelete({storagePaths:['foreign/path']}),/Invalid FuelTrack receipt cleanup paths/);
});
test('backend denials and errors are propagated without fabricated local success',async()=>{
 const c=new FuelTrackV3DomainClient({api:{rpc:async()=>{throw Object.assign(new Error('Denied'),{status:403});}},
  auth,workspaceId:workspace,boardId:board});
 await assert.rejects(c.read(),{status:403});
});


test('analytics and immutable audit reads use distinct signed RPCs',async()=>{
 const c=new FuelTrackV3DomainClient({api:{rpc:async(name,args)=>{
  calls.push({name,args});
  return name==='fueltrack_v3_analytics'?
   {status:'VERIFIED_READ',boardId:board,workspaceId:workspace,daily:[]}:
   {status:'VERIFIED_READ',boardId:board,workspaceId:workspace,events:[],hasMore:false};
 }},auth,workspaceId:workspace,boardId:board});
 calls.length=0;
 await c.analytics({days:30});
 await c.audit({beforeId:20,limit:40});
 assert.deepEqual(calls.map(x=>x.name),['fueltrack_v3_analytics','fueltrack_v3_audit_read']);
 assert.equal(calls[1].args.p_before_id,20);
 await assert.rejects(c.audit({beforeId:-1}),/Invalid audit cursor/);
});

test('a signed session invalidated during a pending read rejects the response',async()=>{
 const localAuth={isSignedIn:true,userId:id};
 const c=new FuelTrackV3DomainClient({
  api:{rpc:async()=>{localAuth.isSignedIn=false;return snapshot;}},
  auth:localAuth,workspaceId:workspace,boardId:board
 });
 await assert.rejects(c.read(),/signed session required/);
});

test('FuelTrack signed reads preserve Board cache and successful writes invalidate it',async()=>{
 const calls=[];
 const domain=new DomainApi({authorized:async(url)=>{calls.push(url);return {ok:true};}});
 domain.boardReadCache.set(board,{value:{board:{updated_at:'2026-11-09T00:00:00Z'}}});
 await domain.rpc('fueltrack_v3_read',{p_board_id:board,p_limit:50});
 await domain.rpc('fueltrack_v3_analytics',{p_board_id:board,p_days:30});
 await domain.rpc('fueltrack_v3_audit_read',{p_board_id:board,p_limit:20});
 assert.equal(domain.boardReadCache.has(board),true);
 await domain.rpc('fueltrack_v3_submit',{p_board_id:board});
 assert.equal(domain.boardReadCache.has(board),false);
 assert.equal(calls.length,4);
});

test('signed submit postflight refuses missing or mismatched authoritative row',()=>{
 const id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 const result={id,state:'submitted',revision:1};
 const valid={status:'VERIFIED_READ',rows:[{id,state:'submitted',revision:1}]};
 assert.equal(verifyFuelTrackSubmission(result,valid).id,id);
 assert.throws(()=>verifyFuelTrackSubmission(result,{...valid,rows:[]}),/reconciled/);
 assert.throws(()=>verifyFuelTrackSubmission(result,{...valid,rows:[{id,state:'approved',revision:2}]}),/reconciled/);
 assert.throws(()=>verifyFuelTrackSubmission(result,{...valid,status:'UNKNOWN'}),/reconciled/);
});


test('signed replay reconciles an already-processed request without claiming a fresh submission',()=>{
 const id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 for(const state of ['approved','rejected','refueling_done','completed']){
  const result={id,state,revision:3,idempotent:true};
  const snapshot={status:'VERIFIED_READ',rows:[{id,state,revision:3}]};
  assert.equal(verifyFuelTrackSubmission(result,snapshot).state,state);
  assert.throws(()=>verifyFuelTrackSubmission({...result,idempotent:false},snapshot),/reconciled/);
  assert.throws(()=>verifyFuelTrackSubmission(result,{...snapshot,rows:[{id,state,revision:4}]}),/reconciled/);
 }
});
