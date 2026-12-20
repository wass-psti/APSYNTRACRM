import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DomainApi} from '../../data.js';
import {createGroupRestoreReconciler,isRestoredGroupSnapshot,readEmptyGroupHistory} from '../services/recovery-history.js';
const [userId,workspaceId,boardId,groupId,other]=[1,2,3,4,5].map(i=>'c2a7b6aa-1331-4000-8000-00000000000'+i);
const archivedAt='2026-12-17T03:24:10.810589+00:00';
const updatedAt='2026-12-17T03:41:09.85554+00:00';
const row={id:groupId,board_id:boardId,workspace_id:workspaceId,type:'Groups',tab:'archive',title:'Test',board_name:'Board',updated_at:archivedAt,occurred_at:archivedAt,can_restore:true,can_delete:false,item_count:1};
const filter={tab:'archive',year:2026,month:12};
const receipt={action:'restore',boardId,groupId,itemCount:1,updatedAt};
const count={group_id:groupId,total_count:1,active_count:1,archived_count:0};
const detail={board:{id:boardId,workspace_id:workspaceId,status:'active'},groups:[{id:groupId,board_id:boardId,updated_at:updatedAt,total_item_count:1}],pagination:{loaded:true,total_count:1,group_counts:[count]}};
function fixture({history=async()=>[],board=async()=>detail,verify=async()=>{},mutate=async()=>receipt,afterCommit=async()=>{},isPublished=()=>true,delays=[0,0,0]}={}){
 const calls={writes:0,history:0,board:0,verify:0};
 const reconciler=createGroupRestoreReconciler({delays,wait:async()=>{}});
 const args={api:{rpc:async(name,payload)=>{calls.writes++;assert.equal(name,'wm_r143_group_lifecycle_v2');assert.equal(payload.p_action,'restore');assert.equal(payload.p_expected_updated_at,archivedAt);assert.equal(payload.p_expected_item_count,null);return mutate();}},userId,workspaceId,row,filter,
  verify:async()=>{calls.verify++;await verify();},afterCommit,readBoard:async()=>{calls.board++;return board(calls.board);},loadHistory:async f=>{calls.history++;assert.deepEqual(f,filter);return history(calls.history);},isPublished};
 return {calls,reconciler,args};
}
test('production fault reproduction: stale archive after valid receipt requires fresh second board proof',async()=>{
 const otherRow={type:'Groups',id:other};const {calls,reconciler,args}=fixture({history:async i=>i===1?[row,otherRow]:[otherRow]});
 const result=await reconciler.restore(args);
 assert.deepEqual(result.verifiedHistory,[otherRow]);assert.equal(result.receipt.updatedAt,updatedAt);
 assert.equal(calls.writes,1);assert.equal(calls.history,1);assert.equal(calls.board,2);assert.equal(result.supersededCount,1);
});
test('post-restore old board snapshot never qualifies success',async()=>{
 const stale={...detail,groups:[]};
 const {calls,reconciler,args}=fixture({board:async i=>i===1?stale:detail});
 await reconciler.restore(args);assert.equal(calls.writes,1);assert.equal(calls.board,2);
});
test('contradictory history without active board proof reaches bounded hold; recheck is read-only',async()=>{
 let stale=true;const {calls,reconciler,args}=fixture({history:async()=>stale?[row]:[],board:async()=>stale?null:detail});
 await assert.rejects(reconciler.restore(args),{code:'GROUP_RESTORE_SYNC_PENDING'});
 assert.equal(calls.writes,1);assert.equal(calls.history,3);
 assert.equal(reconciler.status({userId,workspaceId,row}),'receipt');
 stale=false;const result=await reconciler.restore(args);
 assert.deepEqual(result.verifiedHistory,[]);assert.equal(calls.writes,1);
});
test('published board mismatch cannot report success even if board/history reads agree',async()=>{
 const {calls,reconciler,args}=fixture({isPublished:()=>false});
 await assert.rejects(reconciler.restore(args),{code:'GROUP_RESTORE_SYNC_PENDING'});
 assert.equal(calls.writes,1);
});
test('scope changes before mutation fail closed',async()=>{
 const {calls,reconciler,args}=fixture({verify:async()=>{throw Object.assign(Error('changed'),{status:403});}});
 await assert.rejects(reconciler.restore(args),/changed/);assert.equal(calls.writes,0);
});
test('scope changes after receipt do not repeat mutation',async()=>{
 let checks=0;const {calls,reconciler,args}=fixture({verify:async()=>{if(++checks>=2)throw Error('route changed');}});
 await assert.rejects(reconciler.restore(args),{code:'GROUP_RESTORE_SYNC_PENDING'});
 assert.equal(calls.writes,1);assert.equal(calls.board,0);
});
test('viewer, wrong period, invalid count and foreign workspace rejected before mutation',async()=>{
 for(const patch of [{can_restore:false},{item_count:-1},{workspace_id:other},{occurred_at:'2025-01-01T00:00:00Z'}]){
  const {calls,reconciler,args}=fixture();await assert.rejects(reconciler.restore({...args,row:{...row,...patch}}));assert.equal(calls.writes,0);
 }
});
test('a valid receipt with mismatched preserved count is not reported as success',async()=>{
 const {calls,reconciler,args}=fixture({mutate:async()=>({...receipt,itemCount:2})});
 await assert.rejects(reconciler.restore(args),{code:'GROUP_RESTORE_SYNC_PENDING'});assert.equal(calls.writes,1);assert.equal(calls.board,0);
});
test('ambiguous mutation outcome cannot resend the same archived revision',async()=>{
 const {calls,reconciler,args}=fixture({mutate:async()=>{throw Error('unknown');}});
 await assert.rejects(reconciler.restore(args),/unknown/);await assert.rejects(reconciler.restore(args),{code:'GROUP_RESTORE_OUTCOME_UNCERTAIN'});
 assert.equal(calls.writes,1);
});
test('overlapping Restore callbacks cannot issue duplicate mutations',async()=>{
 let unlock,started;const pending=new Promise(r=>unlock=r),began=new Promise(r=>started=r);
 const {calls,reconciler,args}=fixture({mutate:async()=>{started();await pending;return receipt;}});
 const first=reconciler.restore(args);await began;
 await assert.rejects(reconciler.restore(args),{code:'GROUP_RESTORE_IN_PROGRESS'});
 unlock();await first;assert.equal(calls.writes,1);
});
test('fresh history row with another ID is preserved; a genuinely new revision can restore',async()=>{
 const rec=createGroupRestoreReconciler({delays:[0]});let writes=0;
 const base={userId,workspaceId,filter,verify:async()=>{},loadHistory:async()=>[{type:'Groups',id:other}]};
 for(const stamp of [archivedAt,'2026-12-18T03:24:10.810589+00:00']){
  const next={...row,updated_at:stamp,occurred_at:stamp};
  const nextReceipt={...receipt,updatedAt:stamp.replace('03:24','04:24')};
  await rec.restore({...base,row:next,api:{rpc:async()=>{writes++;return nextReceipt;}},readBoard:async()=>({...detail,groups:[{...detail.groups[0],updated_at:nextReceipt.updatedAt}]})});
 }
 assert.equal(writes,2);
});
test('snapshot verification rejects foreign identity, stale revision and incomplete or inconsistent counts',()=>{
 assert.equal(isRestoredGroupSnapshot(detail,row,receipt,workspaceId),true);
 for(const candidate of [{...detail,board:{...detail.board,workspace_id:other}},{...detail,groups:[{...detail.groups[0],updated_at:archivedAt}]},{...detail,pagination:{loaded:true,total_count:1,group_counts:[]}}, {...detail,groups:[{...detail.groups[0],total_item_count:2}]},{...detail,pagination:{...detail.pagination,loaded:false}}])
  assert.equal(isRestoredGroupSnapshot(candidate,row,receipt,workspaceId),false);
 const empty={...detail,groups:[{...detail.groups[0],total_item_count:0}],pagination:{loaded:true,total_count:0,group_counts:[]}};
 assert.equal(isRestoredGroupSnapshot(empty,row,{...receipt,itemCount:0},workspaceId),true);
});
test('group history verification does not join previous read and disables transport caching',async()=>{
 let unblock;const gate=new Promise(r=>unblock=r),calls=[];
 const api=new DomainApi({userId,accessToken:'mock',authorized:async(path,options)=>{calls.push(options);if(calls.length===1){await gate;return [row];}return [];}});
 const args={p_workspace_id:workspaceId,p_tab:'archive',p_from:new Date(2026,11,1).toISOString(),p_to:new Date(2027,0,1).toISOString()};
 const earlier=api.rpc('wm_r143_group_history_v2',args);
 const fresh=await readEmptyGroupHistory(api,filter,workspaceId);
 assert.deepEqual(fresh,[]);assert.equal(calls.length,2);
 assert.equal(calls[0].preflightCacheEligible,true);assert.equal(calls[1].preflightCacheEligible,false);
 unblock();assert.deepEqual(await earlier,[row]);
});
test('fresh board cache read replaces earlier cached snapshot and uses no-store transport option',async()=>{
 let fresh=false;const calls=[];
 const api=new DomainApi({userId,accessToken:'mock',authorized:async(path,o)=>{
  calls.push({path,o});
  if(path.endsWith('/wm_get_board_shell'))return {board:detail.board,groups:fresh?[{...detail.groups[0]}]:[],members:[],columns:[]};
  if(path.endsWith('/wm_get_board_items_page'))return {items:[],values:[],has_more:false,next_cursor:null,counts:{groups:[],total_count:0,active_count:0,archived_count:0}};
  throw Error(path);
 }});
 const scope={userId,workspaceId};
 assert.equal((await api.boardCached(boardId,scope)).groups.length,0);fresh=true;
 const result=await api.boardCachedThrough(boardId,{...scope,freshRead:true});
 assert.equal(result.groups.length,1);assert.equal(calls.length,4);
 assert.equal(calls.slice(2).every(c=>c.o.preflightCacheEligible===false),true);
 assert.equal((await api.boardCached(boardId,scope)).groups.length,1);assert.equal(calls.length,4);
});
test('app binds refreshed verified group state and dialog uses verified history without independent refresh',()=>{
 const source=rel=>readFileSync(new URL(rel,import.meta.url),'utf8');
 const app=source('../../app.js'),ui=source('../presentation/board-archive-history.js');
 assert.match(app,/groupRestoreReconciler\.restore\(/);assert.match(app,/freshRead:true,acceptDetail:expected/);
 assert.match(app,/if\(acceptDetail&&!acceptDetail\(detail\)\)return false/);
 assert.match(app,/onClose:\(\)=>\{if\(current\(\)\)flushVisibleBoardContent/);
 assert.match(ui,/request\+\+;const message/);assert.match(ui,/rows=result\.verifiedHistory/);assert.match(ui,/if\(!verified\)await refresh\(\)/);
 assert.match(ui,/Recheck restore/);
});
