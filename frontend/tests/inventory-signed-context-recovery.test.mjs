import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DomainApi } from '../data.js';
import { BoardCacheChannel } from '../board/cache-channel.js';
import { WorkspaceLifecycleClient } from '../workspace-lifecycle-client.js';

const user='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const other='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const workspace='00000000-0000-4000-8000-000000000001';
const foreign='00000000-0000-4000-8000-000000000002';
const expected={expectedWorkspaceId:workspace};
const ctx=(scope=workspace,marker='fresh')=>({user_id:user,workspace_id:scope,profile:{status:'active'},marker});
function fixture(){
 const reads=[];
 const auth={userId:user,isSignedIn:true,accessToken:'fixture-token',getVerifiedUser:async()=>({id:user}),
  authorized:(path,options)=>{
   let resolve,reject;
   const pending=new Promise((r,j)=>{resolve=r;reject=j;});
   reads.push({name:path.split('/').at(-1),options,resolve,reject});
   return pending;
  }};
 return {auth,api:new DomainApi(auth),reads};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('three reviewed STABLE presentation RPCs cannot invalidate an overlapping signed context',async()=>{
 const {api,reads}=fixture();
 const first=api.context(expected);
 for(const name of ['apsyntra_app_order_read','apsyntra_workspace_member_avatars','timetracker_notifications']){
  const generation=api.contextReadGeneration;
  const request=api.rpc(name,{});
  assert.equal(reads.at(-1).options.requestKind,'read');
  assert.equal(api.contextReadGeneration,generation);
  reads.at(-1).resolve({});
  await request;
 }
 reads[0].resolve(ctx());
 assert.deepEqual(await first,ctx());
 assert.equal(reads.filter(r=>r.name==='wm_auth_access_context').length,1);
});

test('an actual invalidation discards the stale response and performs exactly one fresh scoped read',async()=>{
 const {api,reads}=fixture();
 const first=api.context(expected);
 api.invalidateBoardCache();
 reads[0].resolve(ctx(workspace,'discarded'));
 await tick();
 assert.equal(reads.length,2);
 reads[1].resolve(ctx());
 assert.deepEqual(await first,ctx());
 assert.equal(reads.length,2);
});

test('the second generation conflict is terminal for this read; no third RPC',async()=>{
 const {api,reads}=fixture();
 const first=api.context(expected);
 const rejection=assert.rejects(first,error=>error.code==='SIGNED_CONTEXT_INVALIDATED');
 api.invalidateBoardCache();reads[0].resolve(ctx());await tick();
 api.invalidateBoardCache();reads[1].resolve(ctx());await rejection;
 assert.equal(reads.length,2);
});

test('a changed actor, token, signed-out session or unspecified expected scope cannot trigger recovery',async()=>{
 for(const change of ['actor','token','logout','unscoped']){
  const {api,auth,reads}=fixture();
  const first=api.context(change==='unscoped'?{}:expected);
  const rejection=assert.rejects(first,/Signed workspace context changed/);
  api.invalidateBoardCache();
  if(change==='actor')auth.userId=other;
  if(change==='token')auth.accessToken='changed-token';
  if(change==='logout')auth.isSignedIn=false;
  reads[0].resolve(ctx());await rejection;
  assert.equal(reads.length,1,change);
 }
});

test('a changed workspace or token during the recovery read is not accepted',async()=>{
 for(const change of ['workspace','token']){
  const {api,auth,reads}=fixture();
  const first=api.context(expected);
  const rejection=assert.rejects(first,/Signed workspace/);
  api.invalidateBoardCache();reads[0].resolve(ctx());await tick();
  if(change==='token')auth.accessToken='changed-token';
  reads[1].resolve(ctx(change==='workspace'?foreign:workspace));
  await rejection;assert.equal(reads.length,2);
 }
});

test('server authorization denial, unrelated conflict and invalid active profile are never retried',async()=>{
 for(const status of [401,403,409,503]){
  const {api,reads}=fixture();
  const first=api.context(expected);
  const failure=Object.assign(Error('server failure'),{status});
  const rejection=assert.rejects(first,error=>error===failure);
  api.invalidateBoardCache();reads[0].reject(failure);await rejection;
  assert.equal(reads.length,1);
 }
 const {api,reads}=fixture();
 const first=api.context(expected);
 const rejection=assert.rejects(first,/Signed workspace context changed/);
 api.invalidateBoardCache();reads[0].resolve({...ctx(),profile:{status:'inactive'}});
 await rejection;assert.equal(reads.length,1);
});

test('genuine cross-tab BroadcastChannel invalidation recovers the same signed workspace and rejects a changed one',async()=>{
 for(const changed of [false,true]){
  const {api,auth,reads}=fixture();
  const scope={userId:user,workspaceId:workspace};
  let resolveHint;
  const hint=new Promise(resolve=>{resolveHint=resolve;});
  const sender=new BoardCacheChannel({auth,sender:'inventory-scope-a'});
  const receiver=new BoardCacheChannel({auth,sender:'inventory-scope-b',onInvalidate:event=>{
   api.invalidateBoardCache(event.boardId,{revision:event.revision});resolveHint(event);
  }});
  sender.start(scope);receiver.start(scope);
  try{
   const first=api.context(expected);
   const rejection=changed?assert.rejects(first,error=>error.code==='WORKSPACE_CONTEXT_CHANGED'):null;
   assert.equal(sender.publish(null,null),true);
   let timer;
   try{await Promise.race([hint,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('BroadcastChannel hint timeout')),2000);})]);}
   finally{clearTimeout(timer);}
   reads[0].resolve(ctx(workspace,'discarded'));await tick();
   assert.equal(reads.length,2);
   reads[1].resolve(ctx(changed?foreign:workspace));
   if(changed)await rejection;else assert.deepEqual(await first,ctx());
  }finally{sender.stop();receiver.stop();}
 }
});

test('signed catalog uses one fresh stable reread without replaying discovery or mutation',async()=>{
 const {api,auth,reads}=fixture();
 const lifecycle=new WorkspaceLifecycleClient({api,auth});
 const pending=lifecycle.discover(workspace);
 await tick();reads[0].resolve(ctx());await tick();
 assert.equal(reads[1].name,'wm_ws01_list');
 reads[1].resolve({schemaVersion:1,userId:user,activeWorkspaceId:workspace,rows:[
  {id:workspace,name:'Work Management',relation:'member',privacy:'closed',active:true}
 ]});
 await tick();assert.equal(reads[2].name,'wm_auth_access_context');
 api.invalidateBoardCache();reads[2].resolve(ctx());await tick();
 reads[3].resolve(ctx());assert.equal((await pending).status,'SIGNED_MEMBER_DISCOVERY');
 assert.deepEqual(reads.map(r=>r.name),['wm_auth_access_context','wm_ws01_list','wm_auth_access_context','wm_auth_access_context']);
});

test('existing write and unknown operation invalidation remain in place',async()=>{
 const {api,reads}=fixture();
 const generation=api.contextReadGeneration;
 const request=api.rpc('apsyntra_app_order_set',{});
 assert.equal(api.contextReadGeneration,generation+1);
 reads[0].resolve({});await request;
 const sources=[
  ['supabase/migrations/20261204140000_cp_shell_04_workspace_app_order.sql','apsyntra_app_order_read'],
  ['supabase/migrations/20261205090000_cp_tt_avatars_01_workspace_member_avatars.sql','apsyntra_workspace_member_avatars'],
  ['supabase/migrations/20261203170000_cp_tt_ot_interns_hr_notifications.sql','timetracker_notifications']
 ];
 for(const [path,name] of sources){
  const source=readFileSync(path,'utf8');
  const declaration=source.match(new RegExp('(?:create or replace function|create function) public\\.'+name+'\\([^)]*\\)[\\s\\S]{0,160}?\\bstable\\b','i'));
  assert.ok(declaration,name+' must retain its reviewed STABLE declaration');
 }
});
