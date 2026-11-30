import test from 'node:test';
import assert from 'node:assert/strict';
import {DomainApi} from '../data.js';
import {connectFuelTrans,currentSession,insertTicket,updateFuelTransMembership} from '../fueltrans/supabase-client.js';

const workspaceId='00000000-0000-4000-8000-000000000001';
const userId='11111111-1111-4111-8111-111111111111';
const targetId='22222222-2222-4222-8222-222222222222';
const revision='2026-11-30T08:00:00Z';
const contract='cp-native-access-split-02d2-v1';
const changes={role:'unioil',client_code:'UNIOIL',enabled:false,status:'inactive'};

function host({edit=false,manage=false,receipt={contract,workspaceId,allowed:true},rpcError=null}={}){
 const calls=[];
 const context={workspaceId,userId,boardId:'b520cefe-6abb-446a-abec-ae5589329a99',isCurrent:()=>true,
  auth:{getVerifiedUser:async()=>({id:userId}),token:async()=>'synthetic-token'},
  api:{context:async()=>({user_id:userId,workspace_id:workspaceId}),
   board:async()=>({board:{workspace_id:workspaceId,name:'FuelTrans Standalone'}}),
   allowed:async(_,required)=>required==='view'||(required==='edit'&&edit)||(required==='manage'&&manage),
   rpc:async(name,args)=>{
    calls.push({name,args});
    if(name==='has_module_access')return true;
    assert.equal(name,'apsyntra_fueltrans_native_edit_access');
    assert.deepEqual(args,{p_workspace_id:workspaceId});
    if(rpcError)throw rpcError;
    return receipt;
   }}};
 return {context,calls};
}

test('provisioned native role uses signed edit receipt, without granting generic board manage',async()=>{
 const old=globalThis.fetch;let writes=0;
 const fixture=host();const disconnect=connectFuelTrans(fixture.context);
 globalThis.fetch=async()=>{writes++;return new Response(JSON.stringify([{id:'synthetic-ticket'}]),{status:201});};
 try{
  assert.equal((await currentSession('edit')).workspaceId,workspaceId);
  assert.equal((await insertTicket({workspace_id:workspaceId})).id,'synthetic-ticket');
  await assert.rejects(currentSession('manage'),/board access changed/);
  await assert.rejects(updateFuelTransMembership({workspaceId,userId:targetId,expectedUpdatedAt:revision,changes}),/Board editing permission/);
  assert.equal(writes,1);
  assert.equal(fixture.calls.filter(c=>c.name==='apsyntra_fueltrans_native_edit_access').length,2);
 }finally{disconnect();globalThis.fetch=old;}
});

test('missing, denied or malformed native edit receipt preserves preactivation denial',async()=>{
 const old=globalThis.fetch;let writes=0;
 globalThis.fetch=async()=>{writes++;throw Error('Unexpected transmission');};
 try{
  for(const receipt of [true,null,{contract,workspaceId,allowed:false},
   {contract,workspaceId:'foreign',allowed:true},{contract:'old',workspaceId,allowed:true}]){
   const f=host({receipt});const disconnect=connectFuelTrans(f.context);
   try{await assert.rejects(insertTicket({workspace_id:workspaceId}),/editing permission/);}
   finally{disconnect();}
  }
  const f=host({rpcError:Object.assign(Error('missing'),{code:'PGRST202',status:404})});
  const disconnect=connectFuelTrans(f.context);
  try{await assert.rejects(insertTicket({workspace_id:workspaceId}),/editing permission/);}
  finally{disconnect();}
  assert.equal(writes,0);
 }finally{globalThis.fetch=old;}
});

test('existing editor path is unchanged and new RPC errors are not silently retried',async()=>{
 const old=globalThis.fetch;let writes=0;
 globalThis.fetch=async()=>{writes++;return new Response(JSON.stringify([{id:'ok'}]),{status:201});};
 try{
  const legacy=host({edit:true,rpcError:Error('Should not call')});
  const disconnect=connectFuelTrans(legacy.context);
  try{await insertTicket({workspace_id:workspaceId});assert.equal(legacy.calls.some(c=>c.name==='apsyntra_fueltrans_native_edit_access'),false);}
  finally{disconnect();}
  const denied=host({rpcError:Object.assign(Error('server unavailable'),{status:503})});
  const stop=connectFuelTrans(denied.context);
  try{await assert.rejects(insertTicket({workspace_id:workspaceId}),/server unavailable/);}
  finally{stop();}
  assert.equal(writes,1);
 }finally{globalThis.fetch=old;}
});

test('User Directory save verifies exact workspace, target, role, status, access and client receipt',async()=>{
 const old=globalThis.fetch;const f=host({manage:true});const disconnect=connectFuelTrans(f.context);
 const expected={workspace_id:workspaceId,user_id:targetId,...changes,updated_at:'2026-11-30T08:01:00Z'};
 let row=expected;let calls=0;
 globalThis.fetch=async(url,options)=>{
  calls++;
  const q=new URL(url).searchParams;
  assert.equal(q.get('workspace_id'),'eq.'+workspaceId);
  assert.equal(q.get('user_id'),'eq.'+targetId);
  assert.equal(q.get('updated_at'),'eq.'+revision);
  assert.equal(options.method,'PATCH');
  const body=JSON.parse(options.body);
  assert.deepEqual(Object.fromEntries(Object.keys(changes).map(k=>[k,body[k]])),changes);
  return new Response(JSON.stringify([row]),{status:200});
 };
 try{
  const args={workspaceId,userId:targetId,expectedUpdatedAt:revision,changes};
  assert.deepEqual(await updateFuelTransMembership(args),expected);
  for(const drift of [{workspace_id:'wrong'},{user_id:'wrong'},{role:'viewer'},{status:'active'},
   {enabled:true},{client_code:'ARAMCO'},{updated_at:'invalid'}]){
   row={...expected,...drift};
   await assert.rejects(updateFuelTransMembership(args),/outcome unverified/);
  }
  assert.equal(calls,8);
  assert.equal(f.calls.some(c=>c.name==='apsyntra_fueltrans_native_edit_access'),false);
 }finally{disconnect();globalThis.fetch=old;}
});

test('FuelTrans uses shell-only board identity and retries one invalidated preflight before any write',async()=>{
 const old=globalThis.fetch;const f=host({manage:true});
 let attempts=0,writes=0;
 f.context.api.board=async(id,options)=>{
  assert.equal(id,f.context.boardId);
  assert.deepEqual(options,{complete:false,includeItems:false});
  attempts++;
  assert.equal(writes,0);
  if(attempts===1)throw Object.assign(Error('Board changed while its pages were loading.'),{code:'BOARD_READ_INVALIDATED'});
  return {board:{workspace_id:workspaceId,name:'FuelTrans Standalone'}};
 };
 const disconnect=connectFuelTrans(f.context);
 globalThis.fetch=async()=>{writes++;return new Response(JSON.stringify([{workspace_id:workspaceId,user_id:targetId,...changes,updated_at:'2026-11-30T08:01:00Z'}]),{status:200});};
 try{
  await updateFuelTransMembership({workspaceId,userId:targetId,expectedUpdatedAt:revision,changes});
  assert.equal(attempts,2);
  assert.equal(writes,1);
 }finally{disconnect();globalThis.fetch=old;}
});

test('repeated invalidation or host replacement cannot trigger a write or unbounded retry',async()=>{
 const old=globalThis.fetch;let writes=0;
 globalThis.fetch=async()=>{writes++;throw Error('Unexpected write');};
 try{
  for(const replace of [false,true]){
   const f=host({manage:true});let attempts=0,live=true;
   f.context.isCurrent=()=>live;
   f.context.api.board=async()=>{
    attempts++;
    if(replace)live=false;
    throw Object.assign(Error('Board read invalidated'),{code:'BOARD_READ_INVALIDATED'});
   };
   const disconnect=connectFuelTrans(f.context);
   try{await assert.rejects(updateFuelTransMembership({workspaceId,userId:targetId,expectedUpdatedAt:revision,changes}),/invalidated/);}
   finally{disconnect();}
   assert.equal(attempts,replace?1:2);
  }
  assert.equal(writes,0);
 }finally{globalThis.fetch=old;}
});

test('native edit receipt is a known signed read and never invalidates parallel board snapshots',async()=>{
 const calls=[];
 const api=new DomainApi({userId,accessToken:'synthetic-token',authorized:async(path,opts)=>{calls.push({path,opts});return {contract,workspaceId,allowed:true};}});
 const generation=api.boardReadGeneration;
 await api.rpc('apsyntra_fueltrans_native_edit_access',{p_workspace_id:workspaceId});
 assert.equal(api.boardReadGeneration,generation);
 assert.equal(calls[0].opts.requestKind,'read');
 assert.equal(calls[0].opts.retryableRead,true);
 assert.equal(calls[0].opts.preflightCacheEligible,true);
});
