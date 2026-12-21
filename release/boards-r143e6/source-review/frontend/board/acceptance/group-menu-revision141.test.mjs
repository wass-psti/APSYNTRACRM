import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {renderGroupMenu} from '../presentation/group-menu.js';
const app=readFileSync(new URL('../../app.js',import.meta.url),'utf8');
const sql=readFileSync(new URL('../../../supabase/migration-candidates/20261212190000_cp_board_group_operations_v1.sql',import.meta.url),'utf8');
const data=readFileSync(new URL('../../data.js',import.meta.url),'utf8');
const source=app.slice(app.indexOf('let r141GroupBusy=false;'),app.indexOf('async function saveGroupInline(form)'));
const ids={board:'11111111-1111-4111-8111-111111111111',group:'22222222-2222-4222-8222-222222222222',dest:'33333333-3333-4333-8333-333333333333',copy:'44444444-4444-4444-8444-444444444444'};
const revision='2026-12-12T10:00:00Z';
function harness({fail=null,manage=true,confirm=true,receipt=null}={}){
 const state={boardId:ids.board,board:{board:{id:ids.board},groups:[{id:ids.group,title:'Group',updated_at:revision}]},tab:'items',edit:true,boardManage:manage,context:{workspace_id:'ws'},boards:[{id:ids.dest,status:'active',member_role:'owner',name:'Destination'}]};
 const calls=[],loads=[],toasts=[],events={};
 const db={rpc:async(name,args)=>{calls.push({name,args});if(fail)throw fail;if(name==='wm_group_destinations_v1')return {boardId:ids.board,groupId:ids.group,destinations:[ids.dest]};return receipt??{boardId:ids.board,sourceGroupId:ids.group,action:args.p_action,groupId:args.p_action==='move'?ids.group:ids.copy,destinationId:args.p_destination_id??ids.board};}};
 const sandbox={state,db,root:{addEventListener:(name,fn)=>events[name]=fn},auth:{userId:'user'},activeBoardLayout:()=>true,enhancedBoardSearch:()=>true,canManuallyEditBoard:()=>true,isStandaloneApplicationBoard:()=>false,isProtectedBoard:()=>false,moduleByBoardName:()=>null,validUuid:id=>Object.values(ids).includes(id),boardHistoryAuthorized:s=>s.boardId===state.boardId,ApiError:class extends Error{constructor(m,status){super(m);this.status=status;}},loadBoard:async(...args)=>loads.push(args),toast:m=>toasts.push(m),window:{confirm:()=>confirm},r140GroupBusy:false};
 const run=runInNewContext(source+'\nr141GroupCommand',sandbox);
 return {run,state,calls,loads,toasts,events};
}
test('native search opt-out, active duplicate actions and signed picker candidate IDs',()=>{
 const html=renderGroupMenu({id:ids.group,editable:true,groupOperations:true,canTransfer:true,boards:[{id:ids.dest,name:'<Board>'}]});
 assert.match(html,/mb126-board-search" data-aps-input-native data-aps-search-native/);
 assert.match(html,/data-action="group-duplicate"[^>]*data-mode="items"/);
 assert.match(html,/data-action="group-duplicate"[^>]*data-mode="updates"/);
 assert.match(html,/data-r141-candidate="33333333-3333-4333-8333-333333333333"/);
 assert.doesNotMatch(html,/<Board>/);
 assert.doesNotMatch(renderGroupMenu({editable:false,groupOperations:true}),/data-action="group-duplicate"/);
});
test('both duplicate modes call one atomic RPC, with expected revision and receipt verification',async()=>{
 for(const mode of ['items','updates']){const h=harness();await h.run(ids.group,mode);assert.equal(h.calls.length,1);assert.equal(h.calls[0].name,'wm_group_operation_v1');assert.equal(h.calls[0].args.p_action,mode);assert.equal(h.calls[0].args.p_expected_updated_at,revision);assert.equal(h.calls[0].args.p_destination_id,null);assert.equal(h.loads.length,1);assert.equal(h.toasts[0],'Group duplicated.');}
});
test('cross-board move requires manager permission, known destination and confirmation',async()=>{
 const h=harness();await h.run(ids.group,'move',ids.dest);assert.equal(h.calls.length,1);assert.equal(h.calls[0].args.p_destination_id,ids.dest);
 const denied=harness({manage:false});await assert.rejects(denied.run(ids.group,'move',ids.dest),/Authorized destination/);assert.equal(denied.calls.length,0);
 const cancelled=harness({confirm:false});await cancelled.run(ids.group,'move',ids.dest);assert.equal(cancelled.calls.length,0);
 const unknown=harness();await assert.rejects(unknown.run(ids.group,'move',ids.copy));assert.equal(unknown.calls.length,0);
});
test('uninstalled backend and uncertain receipts do not trigger success or retry',async()=>{
 const h=harness({fail:Object.assign(Error('missing'),{status:404})});await assert.rejects(h.run(ids.group,'items'),/not activated/);assert.equal(h.calls.length,1);assert.equal(h.toasts.length,0);
 const malformed=harness({receipt:{groupId:ids.group}});await assert.rejects(malformed.run(ids.group,'items'),/uncertain/);assert.equal(malformed.loads.length,0);assert.equal(malformed.calls.length,1);
});
test('destination discovery is on demand and only verified IDs reach picker',async()=>{
 const h=harness();assert.equal(h.calls.length,0);let result;await h.events['aps-group-destinations']({preventDefault(){},detail:{groupId:ids.group,finish:x=>{result=x;}}});assert.equal(h.calls[0].name,'wm_group_destinations_v1');assert.equal(result.ids[0],ids.dest);
});
test('candidate explicitly guards signed scopes, revision, dependencies and audit; cache invalidates both boards',()=>{
 assert.match(sql,/wm_board_config_session_active\(\) IS TRUE/);assert.match(sql,/p_expected_updated_at/);assert.match(sql,/pg_advisory_xact_lock/);assert.match(sql,/wm_group_ops_dependencies_v1\(g.id,v_move\)/);assert.match(sql,/g\.accent_color/);assert.match(sql,/IF p_action='updates'/);assert.match(sql,/group\.transferred_out/);assert.match(sql,/group\.transferred_in/);assert.match(sql,/TO authenticated/);assert.match(data,/this\.invalidateBoardCache\(args\.p_destination_id\)/);
});
