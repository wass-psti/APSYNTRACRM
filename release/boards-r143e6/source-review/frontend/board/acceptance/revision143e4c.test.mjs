import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compareRecoveryRevisions,isSupersededRecoveryRow,createGroupRestoreReconciler} from '../services/recovery-history.js';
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
test('signed app integration separates raw history, re-open reconciliation and real archive boundaries',()=>{
 const app=readFileSync(new URL('../../app.js',import.meta.url),'utf8');
 const ui=readFileSync(new URL('../presentation/board-archive-history.js',import.meta.url),'utf8');
 assert.match(app,/groupRestoreReconciler\.reconcileHistory\(/);
 assert.match(app,/loadHistory:loadRawHistory/);
 assert.match(app,/db\.allowed\(boardId,'view'\)/);
 assert.match(app,/groupRestoreReconciler\.noteLifecycle\(\{userId:snapshot.userId,workspaceId:snapshot.workspaceId,receipt,previousRevision:candidate.updated_at\}\)/);
 assert.match(ui,/Outdated history reconciled against the verified active board/);
 assert.match(ui,/\['busy','uncertain','superseded'\]/);
 assert.match(ui,/history-newer-revision/);
});
