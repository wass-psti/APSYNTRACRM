import assert from 'node:assert/strict';
import test from 'node:test';
import {DomainApi} from '../data.js';
import {
 readBoardGroupRecovery,changeBoardGroupRecovery,
 createGroupRestoreReconciler,isRestoredGroupSnapshot
} from '../board/services/team-group-recovery.js';

const workspaceId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const userId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const boardId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const groupId='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const revision='2026-12-16T06:00:00.000Z';
const filter={tab:'archive',year:2026,month:12};
const row={
 id:groupId, board_id:boardId, workspace_id:workspaceId, type:'Groups',
 occurred_at:revision, updated_at:revision, tab:'archive', title:'Fixture group',
 board_name:'Fixture board', can_restore:true, can_delete:false, item_count:2
};
const receipt={boardId,groupId,action:'restore',updatedAt:'2026-12-16T06:01:00.000Z',itemCount:2};
const restored={
 board:{id:boardId,workspace_id:workspaceId,status:'active'},
 groups:[{id:groupId,board_id:boardId,total_item_count:2,updated_at:receipt.updatedAt}],
 pagination:{loaded:true,total_count:2,group_counts:[{group_id:groupId,total_count:2}]}
};

test('group history reads bypass a pending snapshot and keep workspace scope',async()=>{
 const calls=[];
 let resolve;
 const auth={userId,accessToken:'fixture-signed',authorized:(path,options)=>{
  calls.push({path,options});
  return new Promise(done=>{resolve ||= []; resolve.push(done);});
 }};
 const db=new DomainApi(auth);
 const a=readBoardGroupRecovery(db,filter,workspaceId);
 const b=readBoardGroupRecovery(db,filter,workspaceId);
 assert.equal(calls.length,2);
 for(const call of calls){
  assert.match(call.path,/wm_r143_group_history_v2$/);
  assert.equal(call.options.body.p_workspace_id,workspaceId);
  assert.equal(call.options.requestKind,'read');
  assert.equal(call.options.freshRead,undefined);
 }
 resolve[0]([row]);
 resolve[1]([{...row,workspace_id:userId}]);
 assert.equal((await a)[0].id,groupId);
 await assert.rejects(b,/Invalid group history record/);
});

test('archive and trash send one revision-bound mutation with the authoritative item count',async()=>{
 for(const action of ['archive','trash']){
  const calls=[];
  const api={rpc:async(name,body)=>{calls.push({name,body});return {...receipt,action};}};
  const result=await changeBoardGroupRecovery(api,{workspaceId,boardId,groupId,revision,action,expectedItemCount:2});
  assert.equal(result.itemCount,2);
  assert.deepEqual(calls,[{name:'wm_r143_group_lifecycle_v2',body:{
   p_workspace_id:workspaceId,p_board_id:boardId,p_group_id:groupId,
   p_expected_updated_at:revision,p_action:action,p_expected_item_count:2
  }}]);
  await assert.rejects(changeBoardGroupRecovery(api,{workspaceId,boardId,groupId,revision,action,expectedItemCount:null}),/item count/);
  assert.equal(calls.length,1);
 }
});

test('restore recheck only reads; success needs the exact row and fresh history',async()=>{
 const reconciler=createGroupRestoreReconciler({delays:[0,0]});
 let writes=0, reads=0, history=[row];
 const scope={
  api:{rpc:async(name,body)=>{assert.match(name,/lifecycle/);assert.equal(body.p_action,'restore');writes++;return receipt;}},
  userId,workspaceId,row,filter,verify:async()=>{},
  readBoard:async()=>{reads++;return restored;},loadHistory:async()=>history
 };
 await assert.rejects(reconciler.restore(scope),e=>e.code==='GROUP_RESTORE_SYNC_PENDING');
 assert.equal(writes,1);
 assert.equal(reads,2);
 assert.equal(reconciler.status(scope),'receipt');
 history=[];
 const result=await reconciler.restore(scope);
 assert.deepEqual(result.verifiedHistory,[]);
 assert.equal(writes,1);
 assert.equal(reads,3);
});

test('stale, foreign and incorrect count snapshots cannot certify restoration',()=>{
 assert.equal(isRestoredGroupSnapshot(restored,row,receipt,workspaceId),true);
 assert.equal(isRestoredGroupSnapshot({...restored,board:{...restored.board,workspace_id:userId}},row,receipt,workspaceId),false);
 assert.equal(isRestoredGroupSnapshot({...restored,groups:[{...restored.groups[0],updated_at:revision}]},row,receipt,workspaceId),false);
 assert.equal(isRestoredGroupSnapshot({...restored,pagination:{...restored.pagination,group_counts:[]}},row,receipt,workspaceId),false);
});

test('a failed or ambiguous restore request is never submitted again',async()=>{
 const reconciler=createGroupRestoreReconciler({delays:[0]});let writes=0;
 const scope={api:{rpc:async()=>{writes++;throw Error('Transport ended without receipt');}},userId,
  workspaceId,row,filter,verify:async()=>{},readBoard:async()=>restored,loadHistory:async()=>[]};
 await assert.rejects(reconciler.restore(scope),/without receipt/);
 assert.equal(reconciler.status(scope),'uncertain');
 await assert.rejects(reconciler.restore(scope),e=>e.code==='GROUP_RESTORE_OUTCOME_UNCERTAIN');
 await assert.rejects(reconciler.restore({...scope,workspaceId:userId}),/scope is invalid/);
 assert.equal(writes,1);
});
