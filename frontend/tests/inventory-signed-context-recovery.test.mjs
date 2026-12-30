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
  ['supabase/migrations/20261208024100_cp_shell_04_workspace_app_order.sql','apsyntra_app_order_read'],
  ['supabase/migrations/20261205090000_cp_tt_avatars_01_workspace_member_avatars.sql','apsyntra_workspace_member_avatars'],
  ['supabase/migrations/20261203170000_cp_tt_ot_interns_hr_notifications.sql','timetracker_notifications'],
  ['supabase/migrations/20261230110000_cp_ws_teams_directory_02.sql','apsyntra_workspace_people_v1']
 ];
 for(const [path,name] of sources){
  const source=readFileSync(path,'utf8');
  const declaration=source.match(new RegExp('(?:create or replace function|create function) public\\.'+name+'\\([^)]*\\)[\\s\\S]{0,160}?\\bstable\\b','i'));
  assert.ok(declaration,name+' must retain its reviewed STABLE declaration');
 }
});

test('initial startup can recover once only if the original signed workspace is confirmed again',async()=>{
 for(const scope of [workspace,foreign]){
  const {api,reads}=fixture();
  const pending=api.context({allowInitialRecovery:true,source:'startup'});
  const outcome=pending.then(value=>({value}),error=>({error}));
  api.invalidateBoardCache(null,{reason:'uncategorized-operation'});
  reads[0].resolve(ctx(workspace,'discarded'));await tick();
  assert.equal(reads.length,2);
  reads[1].resolve(ctx(scope));
  const result=await outcome;
  if(scope===workspace)assert.deepEqual(result.value,ctx());
  else assert.equal(result.error?.code,'WORKSPACE_CONTEXT_CHANGED');
 }
});

test('normal scoped reads reject a different workspace without a recovery attempt',async()=>{
 const {api,reads}=fixture();
 const pending=api.context(expected);
 const rejected=assert.rejects(pending,error=>error.code==='WORKSPACE_CONTEXT_CHANGED');
 reads[0].resolve(ctx(foreign));await rejected;
 assert.equal(reads.length,1);
});

test('identity replacement and token replacement on invalidation have distinct machine codes',async()=>{
 for(const change of ['identity','token']){
  const {api,auth,reads}=fixture();
  const pending=api.context(expected);
  const code=change==='identity'?'SIGNED_CONTEXT_IDENTITY_CHANGED':'SIGNED_CONTEXT_SESSION_CHANGED';
  const rejected=assert.rejects(pending,error=>error.status===409&&error.code===code);
  api.invalidateBoardCache();
  if(change==='identity')auth.userId=other;
  else auth.accessToken='rotated-fixture-token';
  reads[0].resolve(ctx());await rejected;
  assert.equal(reads.length,1);
 }
});

test('native recovery keeps the original signed workspace and does not retry a denied board RPC',async()=>{
 const {api,reads}=fixture();
 const pending=api.nativeApplicationBoardContext('tradelink');
 const denied=Object.assign(new Error('board denied'),{status:403});
 const rejected=assert.rejects(pending,error=>error===denied);
 api.invalidateBoardCache();
 reads[0].resolve(ctx());
 reads[1].reject(denied);
 await rejected;
 assert.equal(reads.length,2);

 const next=api.nativeApplicationBoardContext('tradelink');
 const moved=assert.rejects(next,error=>error.code==='WORKSPACE_CONTEXT_CHANGED');
 api.invalidateBoardCache();
 reads[2].resolve(ctx());
 reads[3].resolve({});
 await tick();
 assert.equal(reads.length,6);
 reads[4].resolve(ctx(foreign));
 reads[5].resolve({});
 await moved;
 assert.equal(reads.length,6);
});

test('verified workspace selection invalidates old loads at commit without retrying selection',async()=>{
 const {api,reads}=fixture();
 const read=api.context();
 const rejected=assert.rejects(read,error=>error.code==='SIGNED_CONTEXT_INVALIDATED');
 const epoch=api.contextReadGeneration;
 const select=api.rpc('wm_ws01_select',{});
 assert.equal(api.contextReadGeneration,epoch);
 reads[1].resolve({switched:true});
 await select;
 assert.equal(api.contextReadGeneration,epoch+1);
 reads[0].resolve(ctx());await rejected;
 assert.equal(reads.map(entry=>entry.name).filter(name=>name==='wm_ws01_select').length,1);
 const unchanged=api.rpc('wm_ws01_select',{});
 reads[2].resolve({switched:false});await unchanged;
 assert.equal(api.contextReadGeneration,epoch+1);
});

test('workspace diagnostics have bounded allowlisted fields and no user, token or workspace identifiers',async()=>{
 const {api,reads}=fixture();
 for(let i=0;i<35;i++){
  const pending=api.context({source:'untrusted:'+user});
  reads[i].resolve(ctx());
  await pending;
 }
 const reported=api.getWorkspaceContextDiagnostics();
 assert.equal(reported.length,32);
 assert.ok(reported.every(check=>check.source==='context'&&check.outcome==='verified'));
 const serialized=JSON.stringify(reported);
 for(const privateValue of [user,workspace,'fixture-token','untrusted:'])assert.ok(!serialized.includes(privateValue));
 reported[0].outcome='edited';
 assert.equal(api.getWorkspaceContextDiagnostics()[0].outcome,'verified');
});

test('workspace people refreshes cannot invalidate the signed post-join context or replay the join',async()=>{
 const {api,auth,reads}=fixture();
 const client=new WorkspaceLifecycleClient({auth,api});
 const result=client.enter(foreign,workspace).then(value=>({value}),error=>({error}));
 await tick();
 assert.equal(reads[0].name,'wm_auth_access_context');
 reads[0].resolve(ctx(workspace));await tick();
 assert.equal(reads[1].name,'wm_ws_mgmt_enter');
 reads[1].resolve({schemaVersion:1,workspaceId:foreign,previousWorkspaceId:workspace,switched:true,joined:true});
 await tick();
 assert.equal(reads[2].name,'wm_auth_access_context');
 const generation=api.contextReadGeneration;
 // The old workspace page and the new page can both request the directory
 // while the verified post-join context is still being read.
 const previous=api.rpc('apsyntra_workspace_people_v1',{p_workspace_id:workspace},{freshRead:true});
 const current=api.rpc('apsyntra_workspace_people_v1',{p_workspace_id:foreign},{freshRead:true});
 reads[3].resolve({});reads[4].resolve({});
 await Promise.all([previous,current]);
 reads[2].resolve(ctx(foreign));
 const outcome=await result;
 assert.ifError(outcome.error);
 assert.deepEqual(outcome.value,{workspaceId:foreign,previousWorkspaceId:workspace,switched:true,joined:true});
 assert.equal(api.contextReadGeneration,generation);
 assert.deepEqual(reads.slice(3).map(read=>read.options.requestKind),['read','read']);
 assert.equal(reads.filter(read=>read.name==='wm_ws_mgmt_enter').length,1);
 assert.equal(reads.filter(read=>read.name==='wm_auth_access_context').length,2);
});
