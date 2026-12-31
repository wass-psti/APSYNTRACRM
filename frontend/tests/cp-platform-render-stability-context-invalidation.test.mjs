import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DomainApi} from '../data.js';
import {WorkspaceLifecycleClient} from '../workspace-lifecycle-client.js';

const user='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const workspace='00000000-0000-4000-8000-000000000001';
const foreign='00000000-0000-4000-8000-000000000002';
const ctx=(scope=workspace,marker='fresh')=>({user_id:user,workspace_id:scope,profile:{status:'active'},marker});
function fixture(){
 const reads=[];
 const auth={userId:user,isSignedIn:true,accessToken:'fixture-token',getVerifiedUser:async()=>({id:user}),
  authorized:(path,options)=>{
   let resolve,reject;
   const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
   reads.push({name:path.split('/').at(-1),options,resolve,reject});
   return promise;
  }};
 return {auth,api:new DomainApi(auth),reads};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('verified Fund Tracker and Material Sourcing STABLE reads do not invalidate an in-flight signed context',async()=>{
 const {api,reads}=fixture();
 const pendingContext=api.context({expectedWorkspaceId:workspace});
 const names=['frt_assignable_people','frt_request_assignment','frt_liquidation_snapshot','frt_list_saved_recipients',
  'mrh_board_item_tasks_read','mrh_pricing_board_projection','mrh_pricing_context','mrh_procurement_read',
  'mrh_read_forex_board_rates','mrh_read_quote_pricing_links','mrh_review_selected_quote_pricing'];
 for(const name of names){
  const generation=api.contextReadGeneration;
  const pending=api.rpc(name,{});
  const call=reads.at(-1);
  assert.equal(call.name,name);
  assert.equal(call.options.requestKind,'read',name);
  assert.equal(call.options.retryableRead,true,name);
  assert.equal(api.contextReadGeneration,generation,name);
  call.resolve({});await pending;
 }
 reads[0].resolve(ctx());
 assert.deepEqual(await pendingContext,ctx());
 assert.equal(reads.filter(call=>call.name==='wm_auth_access_context').length,1);
});

test('signed Fund Tracker startup and inbox reads may overlap a workspace read',async()=>{
 const {api,reads}=fixture();
 const generation=api.contextReadGeneration;
 const context=api.context({expectedWorkspaceId:workspace});
 const pending=['native_fund_tracker_context','intracom_list_v1','tl03_quotation_pending_approvals']
  .map(name=>api.rpc(name,{}));
 assert.equal(api.contextReadGeneration,generation);
 for(const call of reads){
  assert.equal(call.options.requestKind,'read',call.name);
  call.resolve(call.name==='wm_auth_access_context'?ctx():{});
 }
 await Promise.all(pending);
 assert.deepEqual(await context,ctx());
 assert.equal(reads.filter(call=>call.name==='wm_auth_access_context').length,1);
});

test('FRT and Material Sourcing board writes invalidate board snapshots only after success',async()=>{
 const {api,reads}=fixture();const hints=[];api.onBoardMutation=hint=>hints.push(hint);
 const operations=[['frt_create_request',{p_workspace_id:workspace,p_payload:{}}],
  ['mrh_edit_material_atomic',{p_item_id:'44444444-4444-4444-8444-444444444444',p_public_changes:[],p_private_changes:[{}]}],
  ['mrh_save_pricing_atomic',{p_item:'44444444-4444-4444-8444-444444444444'}],
  ['mrh_save_selected_quote_pricing',{p_item:'44444444-4444-4444-8444-444444444444'}]];
 for(const [name,args] of operations){
  const contextGeneration=api.contextReadGeneration,boardGeneration=api.boardReadGeneration;
  const pending=api.rpc(name,args),call=reads.at(-1);
  assert.equal(call.name,name);assert.equal(call.options.requestKind,'mutation',name);
  assert.equal(call.options.retryableRead,false,name);
  call.resolve({ok:true});await pending;
  assert.equal(api.contextReadGeneration,contextGeneration,name);
  assert.equal(api.boardReadGeneration,boardGeneration+1,name);
  assert.deepEqual(hints.at(-1),{boardId:null,revision:null},name);
 }
});

test('FRT company-profile and Material Sourcing FX/procurement writes are non-board mutations',async()=>{
 const {api,reads}=fixture();
 for(const name of ['frt_update_company_profile_v2','mrh_capture_forex_board_fx','mrh_capture_latest_fx','mrh_procurement_apply']){
  const contextGeneration=api.contextReadGeneration,boardGeneration=api.boardReadGeneration;
  const pending=api.rpc(name,{}),call=reads.at(-1);
  assert.equal(call.name,name);assert.equal(call.options.requestKind,'mutation',name);
  assert.equal(call.options.retryableRead,false,name);
  call.resolve({ok:true});await pending;
  assert.equal(api.contextReadGeneration,contextGeneration,name);
  assert.equal(api.boardReadGeneration,boardGeneration,name);
 }
});

test('volatile Material Sourcing receipt lookup is not retried but cannot invalidate signed context',async()=>{
 const {api,reads}=fixture();const context=api.context({expectedWorkspaceId:workspace});
 const generation=api.contextReadGeneration;
 const receipt=api.rpc('mrh_material_create_receipt',{p_request_id:'55555555-5555-4555-8555-555555555555'});
 const call=reads.at(-1);
 assert.equal(call.name,'mrh_material_create_receipt');assert.equal(call.options.requestKind,'unknown');
 assert.equal(call.options.retryableRead,false);assert.equal(api.contextReadGeneration,generation);
 call.resolve({status:'committed'});await receipt;reads[0].resolve(ctx());
 assert.deepEqual(await context,ctx());
});

test('unreviewed RPCs retain conservative invalidation before execution',async()=>{
 const {api,reads}=fixture();const generation=api.contextReadGeneration;
 const pending=api.rpc('future_unreviewed_domain_rpc',{});
 assert.equal(api.contextReadGeneration,generation+1);
 assert.equal(reads[0].options.requestKind,'unknown');assert.equal(reads[0].options.retryableRead,false);
 reads[0].resolve({ok:true});await pending;
});

test('uncategorized invalidation permits one fresh read only when the original signed workspace is confirmed',async()=>{
 const {api,reads}=fixture();const pending=api.context();
 const outcome=pending.then(value=>({value}),error=>({error}));
 const unknown=api.rpc('future_unreviewed_domain_rpc',{});reads[1].resolve({ok:true});await unknown;
 reads[0].resolve(ctx(workspace,'discarded'));await tick();
 assert.equal(reads.length,3);assert.equal(reads[2].name,'wm_auth_access_context');
 reads[2].resolve(ctx(workspace,'fresh'));
 const result=await outcome;assert.deepEqual(result.value,ctx(workspace,'fresh'));
 assert.equal(reads.filter(call=>call.name==='wm_auth_access_context').length,2);
 const outcomes=api.getWorkspaceContextDiagnostics().map(event=>event.outcome);
 assert.ok(outcomes.includes('superseded-retrying'));assert.ok(outcomes.includes('recovered'));
});

test('unscoped recovery rejects a fresh workspace change and does not perform a third read',async()=>{
 const {api,reads}=fixture();const pending=api.context();
 const outcome=pending.then(value=>({value}),error=>({error}));
 const unknown=api.rpc('future_unreviewed_domain_rpc',{});reads[1].resolve({ok:true});await unknown;
 reads[0].resolve(ctx(workspace,'discarded'));await tick();assert.equal(reads.length,3);
 reads[2].resolve(ctx(foreign,'changed'));
 const result=await outcome;assert.equal(result.error?.code,'WORKSPACE_CONTEXT_CHANGED');
 assert.equal(reads.filter(call=>call.name==='wm_auth_access_context').length,2);
});

test('multiple unknown operations during one context read do not receive an extra recovery attempt',async()=>{
 const {api,reads}=fixture();const initialGeneration=api.contextReadGeneration;
 const pending=api.context();
 const outcome=pending.then(value=>({value}),error=>({error}));
 const first=api.rpc('future_unreviewed_domain_rpc_one',{});
 const second=api.rpc('future_unreviewed_domain_rpc_two',{});
 assert.equal(api.contextReadGeneration,initialGeneration+2);
 reads[1].resolve({ok:true});reads[2].resolve({ok:true});
 await Promise.all([first,second]);
 reads[0].resolve(ctx(workspace,'before-recovery'));
 const result=await outcome;
 assert.equal(result.error?.code,'SIGNED_CONTEXT_INVALIDATED');
 assert.equal(reads.filter(call=>call.name==='wm_auth_access_context').length,1);
});
test('a token change while waiting for an unknown operation is reported as a session change',async()=>{
 const {api,reads,auth}=fixture();
 const pending=api.context({expectedWorkspaceId:workspace});
 const outcome=pending.then(value=>({value}),error=>({error}));
 const unknown=api.rpc('future_unreviewed_domain_rpc',{});
 reads[0].resolve(ctx());await tick();
 auth.accessToken='changed-fixture-token';
 reads[1].resolve({ok:true});await unknown;
 const result=await outcome;
 assert.equal(result.error?.code,'SIGNED_CONTEXT_SESSION_CHANGED');
 assert.equal(reads.filter(call=>call.name==='wm_auth_access_context').length,1);
});

test('an invalidated read cannot recover into a different expected workspace',async()=>{
 const {api,reads}=fixture();
 const pending=api.context({expectedWorkspaceId:foreign});
 const outcome=pending.then(value=>({value}),error=>({error}));
 const unknown=api.rpc('future_unreviewed_domain_rpc',{});
 reads[0].resolve(ctx(workspace,'original-scope'));await tick();
 reads[1].resolve({ok:true});await unknown;
 const result=await outcome;
 assert.equal(result.error?.code,'WORKSPACE_CONTEXT_CHANGED');
 assert.equal(reads.filter(call=>call.name==='wm_auth_access_context').length,1);
});

test('a second invalidation terminates bounded recovery without another signed read',async()=>{
 const {api,reads}=fixture();const pending=api.context();
 const outcome=pending.then(value=>({value}),error=>({error}));
 const unknown=api.rpc('future_unreviewed_domain_rpc',{});reads[1].resolve({ok:true});await unknown;
 reads[0].resolve(ctx());await tick();assert.equal(reads.length,3);
 api.invalidateBoardCache(null,{reason:'workspace-transition'});reads[2].resolve(ctx());
 const result=await outcome;assert.equal(result.error?.code,'SIGNED_CONTEXT_INVALIDATED');
 assert.equal(reads.filter(call=>call.name==='wm_auth_access_context').length,2);
});

test('explicit same-scope reset permits exactly one fresh signed-context read',async()=>{
 const {api,reads}=fixture();
 const pending=api.context({expectedWorkspaceId:workspace});
 const outcome=pending.then(value=>({value}),error=>({error}));
 api.invalidateBoardCache(null,{reason:'explicit-reset'});
 reads[0].resolve(ctx(workspace,'before-reset'));await tick();
 assert.equal(reads.length,2);
 assert.equal(reads[1].name,'wm_auth_access_context');
 reads[1].resolve(ctx(workspace,'after-reset'));
 const result=await outcome;
 assert.deepEqual(result.value,ctx(workspace,'after-reset'));
 assert.equal(reads.filter(call=>call.name==='wm_auth_access_context').length,2);
});

test('explicit reset cannot recover into a different authoritative workspace',async()=>{
 const {api,reads}=fixture();
 const pending=api.context({expectedWorkspaceId:workspace});
 const outcome=pending.then(value=>({value}),error=>({error}));
 api.invalidateBoardCache(null,{reason:'explicit-reset'});
 reads[0].resolve(ctx(workspace,'before-reset'));await tick();
 assert.equal(reads.length,2);
 reads[1].resolve(ctx(foreign,'after-reset'));
 const result=await outcome;
 assert.equal(result.error?.code,'WORKSPACE_CONTEXT_CHANGED');
 assert.equal(reads.filter(call=>call.name==='wm_auth_access_context').length,2);
});

test('an actual workspace transition is terminal and never retries into the new workspace',async()=>{
 const {api,reads}=fixture();
 const pending=api.context({expectedWorkspaceId:workspace});
 const outcome=pending.then(value=>({value}),error=>({error}));
 api.invalidateBoardCache(null,{reason:'workspace-transition'});
 reads[0].resolve(ctx(foreign,'new-workspace'));
 const result=await outcome;
 assert.equal(result.error?.code,'WORKSPACE_CONTEXT_CHANGED');
 assert.equal(reads.filter(call=>call.name==='wm_auth_access_context').length,1);
});

test('an actor change during a session reset is terminal and never performs a fresh read',async()=>{
 const {api,reads,auth}=fixture();
 const pending=api.context({expectedWorkspaceId:workspace});
 const outcome=pending.then(value=>({value}),error=>({error}));
 api.invalidateBoardCache(null,{reason:'session-reset'});
 auth.userId=foreign;
 reads[0].resolve(ctx(workspace,'old-actor'));
 const result=await outcome;
 assert.equal(result.error?.code,'SIGNED_CONTEXT_IDENTITY_CHANGED');
 assert.equal(reads.filter(call=>call.name==='wm_auth_access_context').length,1);
});

test('sign-out during a session reset is terminal and never performs a fresh read',async()=>{
 const {api,reads,auth}=fixture();
 const pending=api.context({expectedWorkspaceId:workspace});
 const outcome=pending.then(value=>({value}),error=>({error}));
 api.invalidateBoardCache(null,{reason:'session-reset'});
 auth.isSignedIn=false;
 reads[0].resolve(ctx(workspace,'signed-out'));
 const result=await outcome;
 assert.equal(result.error?.code,'SIGNED_CONTEXT_IDENTITY_CHANGED');
 assert.equal(reads.filter(call=>call.name==='wm_auth_access_context').length,1);
});

test('explicit session and workspace transitions never recover an invalidated expected-scope read',async()=>{
 for(const reason of ['session-reset','workspace-transition']){
  const {api,reads}=fixture();
  const pending=api.context({expectedWorkspaceId:workspace});
  const outcome=pending.then(value=>({value}),error=>({error}));
  api.invalidateBoardCache(null,{reason});
  reads[0].resolve(ctx(workspace,reason));
  const result=await outcome;
  assert.equal(result.error?.code,'SIGNED_CONTEXT_INVALIDATED',reason);
  assert.equal(reads.filter(call=>call.name==='wm_auth_access_context').length,1,reason);
 }
});

test('platform refresh and stale-view teardown are context-neutral; confirmed session and workspace transitions invalidate context',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 const syncStart=app.indexOf('const platformSync=new PlatformSync({');
 const syncEnd=app.indexOf('const boardStructureClient=',syncStart);
 const sync=app.slice(syncStart,syncEnd);assert.match(sync,/invalidateContext:false/);
 const viewStart=app.indexOf('function invalidateSignedSyncView(');
 const viewEnd=app.indexOf('async function reconcilePlatformSync(',viewStart);
 assert.ok(viewStart>=0&&viewEnd>viewStart);
 const teardown=app.slice(viewStart,viewEnd);
 assert.match(teardown,/invalidateContext:contextReason!==null/);
 assert.match(teardown,/contextReason\|\|'stale-view-teardown'/);
 const reconcileStart=viewEnd;
 const reconcileEnd=app.indexOf('async function loadUserRoleManagement()',reconcileStart);
 const reconcile=app.slice(reconcileStart,reconcileEnd);
 assert.match(reconcile,/invalidateSignedSyncView\(\{contextReason:'session-reset'\}\)/);
 assert.match(reconcile,/contextReason:scopeChanged\?'workspace-transition'/);
 assert.match(reconcile,/current\.user_id!==userId\?'session-reset':'workspace-transition'/);
 const refreshStart=app.indexOf('async function refreshVerifiedWorkspace(request){');
 const refreshEnd=app.indexOf('async function loadUserRoleManagement()',refreshStart);
 const refresh=app.slice(refreshStart,refreshEnd);assert.match(refresh,/invalidateContext:incomingScopeChanged/);
});

test('context recovery waits for an unknown operation to settle before issuing the fresh read',async()=>{
 const {api,reads}=fixture();const pending=api.context({expectedWorkspaceId:workspace});
 const outcome=pending.then(value=>({value}),error=>({error}));
 const unknown=api.rpc('future_unreviewed_domain_rpc',{});
 reads[0].resolve(ctx(workspace,'before-commit'));await tick();
 assert.equal(reads.filter(call=>call.name==='wm_auth_access_context').length,1);
 reads[1].resolve({ok:true});await unknown;await tick();
 assert.equal(reads.filter(call=>call.name==='wm_auth_access_context').length,2);
 reads[2].resolve(ctx(workspace,'after-commit'));
 const result=await outcome;assert.deepEqual(result.value,ctx(workspace,'after-commit'));
});

test('Order Intake non-board RPCs remain context-neutral and non-retryable',async()=>{
 const {api,reads}=fixture();const context=api.context({expectedWorkspaceId:workspace});
 const generation=api.contextReadGeneration;
 const names=['order_intake_legacy_change','order_intake_legacy_update_details','order_intake_recipient_options',
  'order_intake_bind_recipient','order_intake_notification_read','order_intake_record_confirmation'];
 for(const name of names){
  const pending=api.rpc(name,{}),call=reads.at(-1);
  assert.equal(call.name,name);assert.equal(call.options.requestKind,'unknown',name);
  assert.equal(call.options.retryableRead,false,name);assert.equal(api.contextReadGeneration,generation,name);
  call.resolve({ok:true});await pending;
 }
 reads[0].resolve(ctx());assert.deepEqual(await context,ctx());
});

test('committed workspace join reconfirms an invalidated same-target read once; real conflicts remain denied',async()=>{
 for(const scenario of ['same-target','newer-foreign','first-foreign','revoked','second-invalidation','session-changed']){
  const {auth,api,reads}=fixture(),client=new WorkspaceLifecycleClient({auth,api});
  const pending=client.enter(foreign,workspace).then(value=>({value}),error=>({error}));
  await tick();assert.equal(reads[0].name,'wm_auth_access_context');reads[0].resolve(ctx(workspace));await tick();
  assert.equal(reads[1].name,'wm_ws_mgmt_enter');assert.equal(reads[1].options.requestKind,'mutation');
  reads[1].resolve({schemaVersion:1,workspaceId:foreign,previousWorkspaceId:workspace,switched:true,joined:true});await tick();
  assert.equal(reads[2].name,'wm_auth_access_context');
  // Reproduce a signed target read whose local generation changes while
  // the verified response is in flight, without a second selection write.
  api.invalidateBoardCache(null,{reason:'workspace-transition'});
  if(scenario==='session-changed')auth.accessToken='replaced-fixture-token';
  reads[2].resolve(ctx(scenario==='first-foreign'?workspace:foreign,'invalidated'));await tick();
  if(['first-foreign','session-changed'].includes(scenario)){
   const result=await pending;assert.ok(result.error,scenario);
   assert.equal(reads.length,3,scenario);continue;
  }
  assert.equal(reads[3].name,'wm_auth_access_context',scenario);
  if(scenario==='second-invalidation')api.invalidateBoardCache(null,{reason:'workspace-transition'});
  reads[3].resolve(scenario==='revoked'?{...ctx(foreign),profile:{status:'inactive'}}:ctx(scenario==='newer-foreign'?workspace:foreign,'fresh'));
  const outcome=await pending;
  if(scenario==='same-target')assert.equal(outcome.value?.joined,true);
  else assert.ok(outcome.error,scenario);
  assert.equal(reads.filter(x=>x.name==='wm_ws_mgmt_enter').length,1);
  assert.equal(reads.filter(x=>x.name==='wm_auth_access_context').length,3);
  assert.equal(reads.length,4);
 }
});

test('already-selected shell accepts only the original same-session receipt and fresh exact target',async()=>{
 for(const scenario of ['same-target','empty-shell','empty-fresh-foreign','empty-fresh-revoked','empty-token-swap','foreign-context','revoked-context','forged-receipt','session-swap','fresh-foreign','fresh-revoked','invalid-context']){
  const {auth,api,reads}=fixture(),client=new WorkspaceLifecycleClient({auth,api});
  const selecting=client.enter(foreign,workspace);
  await tick();reads[0].resolve(ctx(workspace));await tick();
  reads[1].resolve({schemaVersion:1,workspaceId:foreign,previousWorkspaceId:workspace,switched:true,joined:true});await tick();
  reads[2].resolve(ctx(foreign));const receipt=await selecting;
  if(scenario==='session-swap'||scenario==='empty-token-swap')auth.accessToken='changed';
  const localContext=scenario.startsWith('empty-')?null:scenario==='invalid-context'?{}:scenario==='foreign-context'?ctx(workspace):scenario==='revoked-context'?{...ctx(foreign),profile:{status:'inactive'}}:ctx(foreign);
  const attempt=client.reconfirmAlreadySelected(scenario==='forged-receipt'?{...receipt}:receipt,localContext).then(value=>({value}),error=>({error}));
  await tick();
  if(['foreign-context','revoked-context','forged-receipt','session-swap','empty-token-swap','invalid-context'].includes(scenario)){
   assert.ok((await attempt).error,scenario);assert.equal(reads.length,3);continue;
  }
  assert.equal(reads[3].name,'wm_auth_access_context');
  reads[3].resolve(['fresh-foreign','empty-fresh-foreign'].includes(scenario)?ctx(workspace):['fresh-revoked','empty-fresh-revoked'].includes(scenario)?{...ctx(foreign),profile:{status:'inactive'}}:ctx(foreign));
  const result=await attempt;
  if(['same-target','empty-shell'].includes(scenario)){
   assert.equal(result.value?.workspaceId,foreign);
   await assert.rejects(client.reconfirmAlreadySelected(receipt,localContext),/receipt is invalid/);
  }else assert.ok(result.error,scenario);
  assert.equal(reads.length,4);
  assert.equal(reads.filter(x=>x.name==='wm_ws_mgmt_enter').length,1);
 }
});
