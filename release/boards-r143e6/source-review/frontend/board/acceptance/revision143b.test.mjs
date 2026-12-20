import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readEmptyGroupHistory,mutateEmptyGroup,recoveryMonthBounds} from '../services/recovery-history.js';
import {renderGroupMenu} from '../presentation/group-menu.js';
import {filterHistoryRecords} from '../presentation/board-archive-history.js';
const [workspaceId,boardId,groupId,other]=[1,2,3,4].map(i=>'c2a7b6aa-1331-4000-8000-00000000000'+i);
const revision='2026-12-15T12:00:00.123456Z';
const record={id:groupId,board_id:boardId,workspace_id:workspaceId,type:'Groups',tab:'archive',title:'Empty <b>group</b>',board_name:'Board',occurred_at:revision,updated_at:revision,can_restore:true,can_delete:false};
const filter={tab:'archive',year:2026,month:12};
test('group archive history uses real scoped RPC and month bounds',async()=>{
 const result=await readEmptyGroupHistory({rpc:async(name,args)=>{assert.equal(name,'wm_r143_group_history_v2');assert.deepEqual(args,{p_workspace_id:workspaceId,p_tab:'archive',...recoveryMonthBounds(2026,12)});return [record];}},filter,workspaceId,'Workspace');
 assert.equal(result[0].updated_at,revision);assert.equal(result[0].workspace_name,'Workspace');assert.deepEqual(filterHistoryRecords(result,{types:new Set(['Groups']),boards:new Set([boardId])}),result);
});
test('trash is not month-scoped and viewer cannot restore',async()=>{
 const result=await readEmptyGroupHistory({rpc:async(name,args)=>{assert.deepEqual(args,{p_workspace_id:workspaceId,p_tab:'trash',p_from:null,p_to:null});return [{...record,tab:'trash',can_restore:false}];}},{tab:'trash'},workspaceId);
 assert.equal(result[0].can_restore,false);assert.equal(result[0].can_delete,false);
});
test('rejects scope mismatch, wrong tab, malformed revision, duplicate, permanent delete flag',async()=>{
 for(const rows of [[{...record,workspace_id:other}],[{...record,tab:'trash'}],[{...record,updated_at:'invalid'}],[record,record],[{...record,can_delete:true}],null,[{...record,occurred_at:'2025-12-15T12:00:00Z',updated_at:'2025-12-15T12:00:00Z'}]])await assert.rejects(readEmptyGroupHistory({rpc:async()=>rows},filter,workspaceId));
});
test('RPC errors propagate; empty result is accepted only when server returns empty array',async()=>{
 await assert.rejects(readEmptyGroupHistory({rpc:async()=>{throw Error('RPC missing');}},filter,workspaceId),/RPC missing/);
 assert.deepEqual(await readEmptyGroupHistory({rpc:async()=>[]},filter,workspaceId),[]);
});
test('lifecycle requests preserve exact CAS timestamp and verify receipt',async()=>{
 for(const action of ['archive','trash','restore']){
  let calls=0;const result=await mutateEmptyGroup({rpc:async(name,args)=>{calls++;assert.equal(name,'wm_r143_group_lifecycle_v2');assert.deepEqual(args,{p_workspace_id:workspaceId,p_board_id:boardId,p_group_id:groupId,p_expected_updated_at:revision,p_action:action,p_expected_item_count:action==='restore'?null:2});return {boardId,groupId,action,updatedAt:revision,itemCount:2};}},{workspaceId,boardId,groupId,revision,action,expectedItemCount:action==='restore'?null:2});assert.equal(result.groupId,groupId);assert.equal(calls,1);
 }
});
test('uncertain and invalid mutation results fail closed with no automatic retry',async()=>{
 let calls=0;const api={rpc:async()=>{calls++;return {boardId,groupId:other,action:'trash',updatedAt:revision,itemCount:2};}};
 await assert.rejects(mutateEmptyGroup(api,{workspaceId,boardId,groupId,revision,action:'trash',expectedItemCount:2}),/uncertain/);assert.equal(calls,1);
 await assert.rejects(mutateEmptyGroup(api,{workspaceId,boardId,groupId,revision,action:'purge'}));assert.equal(calls,1);
});
test('group lifecycle menu remains disabled by default, each action requires its capability',()=>{
 const base={id:groupId,title:'Empty group',editable:true};const off=renderGroupMenu(base);assert.doesNotMatch(off,/data-action="group-(?:archive|delete)-empty"/);
 const on=renderGroupMenu({...base,canDelete:true,canArchive:true});assert.match(on,/data-action="group-delete-empty"/);assert.match(on,/data-action="group-archive-empty"/);
 const one=renderGroupMenu({...base,canArchive:true});assert.doesNotMatch(one,/data-action="group-delete-empty"/);
});
test('app retains signed scope, persisted total count, CAS and explicit recovery confirmation',()=>{
 const s=readFileSync(new URL('../../app.js',import.meta.url),'utf8');assert.match(s,/canDelete:ordinaryDelete&&persistedCount!==null,canArchive:ordinaryDelete&&persistedCount!==null/);assert.match(s,/db.context\(\{expectedWorkspaceId:origin.workspaceId\}\)/);assert.match(s,/candidate.total_item_count<0/);assert.match(s,/await mutateEmptyGroup\(db,/);assert.match(s,/await readEmptyGroupHistory\(db,filter,origin.workspaceId/);
});

test('populated mutation rejects unknown item count and preserves exact count',async()=>{let calls=0;const api={rpc:async()=>{calls++;return {boardId,groupId,action:'archive',updatedAt:revision,itemCount:4};}};for(const count of [undefined,null,-1,1.5,NaN])await assert.rejects(mutateEmptyGroup(api,{workspaceId,boardId,groupId,revision,action:'archive',expectedItemCount:count}));assert.equal(calls,0);await mutateEmptyGroup(api,{workspaceId,boardId,groupId,revision,action:'archive',expectedItemCount:4});assert.equal(calls,1);});

test('server receipt with a different preserved item count is rejected',async()=>{await assert.rejects(mutateEmptyGroup({rpc:async()=>({boardId,groupId,action:'archive',updatedAt:revision,itemCount:3})},{workspaceId,boardId,groupId,revision,action:'archive',expectedItemCount:2}),/uncertain/);});
