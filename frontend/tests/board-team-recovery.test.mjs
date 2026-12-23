import assert from 'node:assert/strict';
import test from 'node:test';
import {DomainApi} from '../data.js';
import {
 readBoardGroupRecovery,changeBoardGroupRecovery,
 createGroupRestoreReconciler,isRestoredGroupSnapshot,compareRecoveryRevisions,isSupersededRecoveryRow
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
 let writes=0, reads=0, history=[row], snapshot=null;
 const scope={
  api:{rpc:async(name,body)=>{assert.match(name,/lifecycle/);assert.equal(body.p_action,'restore');writes++;return receipt;}},
  userId,workspaceId,row,filter,verify:async()=>{},
  readBoard:async()=>{reads++;return snapshot;},loadHistory:async()=>history
 };
 await assert.rejects(reconciler.restore(scope),e=>e.code==='GROUP_RESTORE_SYNC_PENDING');
 assert.equal(writes,1);
 assert.equal(reads,2);
 assert.equal(reconciler.status(scope),'receipt');
 history=[];snapshot=restored;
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

// R143E4C fixtures ported from the supplied source archive.
{
const [userId,workspaceId,boardId,groupId,other]=[1,2,3,4,5].map(i=>'c2a7b6aa-1331-4000-8000-00000000000'+i);
// Exact timestamp shape from the reported persisted restore; synthetic identities.
const archivedAt='2026-12-17T09:45:51.418009+00:00',updatedAt='2026-12-17T09:46:24.042771+00:00';
const newerAt='2026-12-17T09:46:24.042772+00:00',nextAt='2026-12-17T09:46:30.100000+00:00';
const row={id:groupId,board_id:boardId,workspace_id:workspaceId,type:'Groups',tab:'archive',title:'Synthetic fixture',board_name:'Board',updated_at:archivedAt,occurred_at:archivedAt,can_restore:true,can_delete:false,item_count:1};
const receipt={action:'restore',boardId,groupId,itemCount:1,updatedAt};
const detail={board:{id:boardId,workspace_id:workspaceId,status:'active',item_count:1},groups:[{id:groupId,board_id:boardId,updated_at:updatedAt,total_item_count:1}],pagination:{loaded:true,total_count:1,group_counts:[{group_id:groupId,total_count:1,active_count:1,archived_count:0}]}};
const filter={tab:'archive',year:2026,month:12};
const newerRow={...row,updated_at:newerAt,occurred_at:newerAt};
const olderRow={...row,updated_at:'2026-12-17T09:45:51.418008+00:00',occurred_at:'2026-12-17T09:45:51.418008+00:00'};
function fixture({readBoard=async()=>detail,loadHistory=async()=>[row],verify=async()=>{},isPublished=()=>true}={}){
 const rec=createGroupRestoreReconciler({delays:[0,0],wait:async()=>{}});let writes=0,boards=0,histories=0;
 const args={userId,workspaceId,row,filter,verify,api:{rpc:async(name,p)=>{assert.equal(p.p_action,'restore');assert.equal(p.p_expected_updated_at,archivedAt);writes++;return receipt;}},
 readBoard:async()=>readBoard(++boards),loadHistory:async()=>loadHistory(++histories),isPublished};
 return {rec,args,counts:()=>({writes,boards,histories})};
}
test('PostgreSQL microseconds distinguish one microsecond after receipt, timezone-equivalent timestamps compare equal',()=>{
 assert.equal(compareRecoveryRevisions(newerAt,updatedAt),1);
 assert.equal(compareRecoveryRevisions('2026-12-17T17:46:24.042771+08:00',updatedAt),0);
 assert.equal(compareRecoveryRevisions('2026-12-17T09:46:24.042771Z',updatedAt),0);
 assert.equal(compareRecoveryRevisions(archivedAt,updatedAt),-1);
 assert.equal(compareRecoveryRevisions('bad',updatedAt),null);
});
test('persistent stale history for exact prior revision reconciles only after second fresh board proof; other rows preserved',async()=>{
 const another={...row,id:other},f=fixture({loadHistory:async()=>[row,another]});
 const result=await f.rec.restore(f.args);
 assert.deepEqual(result.verifiedHistory,[another]);assert.equal(result.supersededCount,1);
 assert.deepEqual(f.counts(),{writes:1,boards:2,histories:1});
});
test('an older archive record from previous cycle is superseded only with same group identity',async()=>{
 const f=fixture({loadHistory:async()=>[olderRow]});
 assert.equal((await f.rec.restore(f.args)).supersededCount,1);
 assert.equal(f.counts().writes,1);
});
test('second board read after stale history must still verify the exact restored revision',async()=>{
 const f=fixture({readBoard:async n=>n%2===1?detail:{...detail,groups:[]}});
 await assert.rejects(f.rec.restore(f.args),e=>e.code==='GROUP_RESTORE_SYNC_PENDING'&&e.historySnapshot[0]===row&&e.recoveryDiagnostic.reason==='board-snapshot-unverified');
 assert.equal(f.counts().writes,1);
});
test('later same-group archive one microsecond after receipt is never suppressed and old restore is not retried',async()=>{
 const f=fixture({loadHistory:async()=>[newerRow]});
 await assert.rejects(f.rec.restore(f.args),e=>e.code==='GROUP_RESTORE_SYNC_PENDING'&&e.historySnapshot[0]===newerRow&&e.recoveryDiagnostic.reason==='history-newer-revision');
 assert.equal(f.rec.status({userId,workspaceId,row}),'superseded');
 assert.equal(f.rec.status({userId,workspaceId,row:newerRow}),null);
 await assert.rejects(f.rec.restore(f.args),{code:'GROUP_RESTORE_SUPERSEDED'});
 assert.equal(f.counts().writes,1);
});
test('known archive boundary after a successful restore permits one new CAS restore, never the old one',async()=>{
 const f=fixture();assert.equal((await f.rec.restore(f.args)).supersededCount,1);
 const archiveReceipt={...receipt,action:'archive',updatedAt:newerAt};
 assert.equal(f.rec.noteLifecycle({userId,workspaceId,receipt:archiveReceipt,previousRevision:updatedAt}),true);
 assert.equal(f.rec.status({userId,workspaceId,row}),'superseded');
 await assert.rejects(f.rec.restore(f.args),{code:'GROUP_RESTORE_SUPERSEDED'});
 let nextWrites=0;
 const nextReceipt={...receipt,updatedAt:nextAt},nextDetail={...detail,groups:[{...detail.groups[0],updated_at:nextAt}]};
 const next=await f.rec.restore({...f.args,row:newerRow,api:{rpc:async(name,p)=>{nextWrites++;assert.equal(p.p_expected_updated_at,newerAt);return nextReceipt;}},readBoard:async()=>nextDetail,loadHistory:async()=>[newerRow]});
 assert.equal(next.supersededCount,1);assert.equal(nextWrites,1);assert.equal(f.counts().writes,1);
});
test('new trash revision after restore can independently recover through Trash',async()=>{
 const f=fixture();await f.rec.restore(f.args);
 const trash={...receipt,action:'trash',updatedAt:newerAt},trashRow={...newerRow,tab:'trash'};
 f.rec.noteLifecycle({userId,workspaceId,receipt:trash,previousRevision:updatedAt});
 let n=0;
 const nextReceipt={...receipt,updatedAt:nextAt},nextDetail={...detail,groups:[{...detail.groups[0],updated_at:nextAt}]};
 const result=await f.rec.restore({...f.args,row:trashRow,filter:{...filter,tab:'trash'},api:{rpc:async(name,p)=>{n++;assert.equal(p.p_expected_updated_at,newerAt);return nextReceipt;}},readBoard:async()=>nextDetail,loadHistory:async()=>[trashRow]});
 assert.equal(result.supersededCount,1);assert.equal(n,1);
});
test('reopened history with stale row uses fresh board proof and keeps unrelated records',async()=>{
 const f=fixture();await f.rec.restore(f.args);let reads=0;
 const otherRow={...row,id:other};
 const result=await f.rec.reconcileHistory({userId,workspaceId,history:[row,otherRow],verify:async()=>{},readBoard:async id=>{reads++;assert.equal(id,boardId);return detail;}});
 assert.deepEqual(result.rows,[otherRow]);assert.equal(result.supersededCount,1);assert.equal(reads,1);
});
test('reopened history with failed or different active board snapshot retains row, no write',async()=>{
 const f=fixture();await f.rec.restore(f.args);
 for(const readBoard of [async()=>null,async()=>{throw Error('network');},async()=>({...detail,groups:[{...detail.groups[0],updated_at:nextAt}]})]){
  const result=await f.rec.reconcileHistory({userId,workspaceId,history:[row],verify:async()=>{},readBoard});
  assert.deepEqual(result.rows,[row]);assert.equal(result.supersededCount,0);
 }
 assert.equal(f.counts().writes,1);
});
test('reopened history with newer archive never retrieves board to suppress that new revision',async()=>{
 const f=fixture();await f.rec.restore(f.args);
 const result=await f.rec.reconcileHistory({userId,workspaceId,history:[newerRow],verify:async()=>{},readBoard:async()=>{throw Error('unexpected read');}});
 assert.deepEqual(result.rows,[newerRow]);assert.equal(result.supersededCount,0);assert.equal(f.rec.status({userId,workspaceId,row}),'superseded');
});
test('archive boundary arriving during fresh re-open proof prevents stale suppression',async()=>{
 const f=fixture();await f.rec.restore(f.args);
 const result=await f.rec.reconcileHistory({userId,workspaceId,history:[row],verify:async()=>{},readBoard:async()=>{
  f.rec.noteLifecycle({userId,workspaceId,receipt:{...receipt,action:'archive',updatedAt:newerAt},previousRevision:updatedAt});return detail;}});
 assert.deepEqual(result.rows,[row]);assert.equal(result.supersededCount,0);
});
test('different signed actor cannot use another actor’s receipt to omit history',async()=>{
 const f=fixture();await f.rec.restore(f.args);
 const result=await f.rec.reconcileHistory({userId:other,workspaceId,history:[row],verify:async()=>{},readBoard:async()=>{throw Error('wrong actor');}});
 assert.deepEqual(result.rows,[row]);assert.equal(result.supersededCount,0);
 assert.equal(f.rec.status({userId:other,workspaceId,row}),null);
});
test('foreign/malformed, equal receipt, later or contradictory intermediate records are not suppressed',()=>{
 for(const candidate of [{...row,workspace_id:other},{...row,board_id:other},{...row,item_count:2},{...row,tab:'trash'},{...row,occurred_at:'invalid'},{...row,updated_at:updatedAt,occurred_at:updatedAt},newerRow,{...row,updated_at:'2026-12-17T09:46:00.000000+00:00',occurred_at:'2026-12-17T09:46:00.000000+00:00'}])
  assert.equal(isSupersededRecoveryRow(candidate,row,receipt,workspaceId),false);
});
test('scope revocation during re-open proof never publishes history',async()=>{
 const f=fixture();await f.rec.restore(f.args);let changed=false;
 await assert.rejects(f.rec.reconcileHistory({userId,workspaceId,history:[row],verify:async()=>{if(changed)throw Object.assign(Error('scope changed'),{status:403});},readBoard:async()=>{changed=true;return detail;}}),{status:403});
});
test('non-monotonic mutation receipt is never used to suppress history',async()=>{
 const f=fixture();
 await assert.rejects(f.rec.restore({...f.args,api:{rpc:async()=>({...receipt,updatedAt:archivedAt})}}),{code:'GROUP_RESTORE_SYNC_PENDING'});
 assert.equal(f.rec.status({userId,workspaceId,row}),'receipt');
});

test('cannot publish an unverified board or a later recovery revision',async()=>{
 let published=0;
 const f=fixture({readBoard:async()=>null,isPublished:()=>{published++;return true;}});
 await assert.rejects(f.rec.restore(f.args),{code:'GROUP_RESTORE_SYNC_PENDING'});
 assert.equal(published,0);
});
test('publication denial preserves the pending receipt and never repeats the write',async()=>{
 let published=0;
 const f=fixture({isPublished:()=>{published++;return false;}});
 await assert.rejects(f.rec.restore(f.args),{code:'GROUP_RESTORE_SYNC_PENDING'});
 assert.equal(published,2);assert.equal(f.counts().writes,1);
});

}
