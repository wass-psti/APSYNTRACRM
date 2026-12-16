import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {renderGroupMenu} from '../presentation/group-menu.js';
const app=readFileSync(new URL('../../app.js',import.meta.url),'utf8');
const data=readFileSync(new URL('../../data.js',import.meta.url),'utf8');
const args={id:'g',title:'New Group 1',editable:true,canReorder:true,canCollapseSubitems:true,boards:[{name:'Order Intake',board_type:'private'},{name:'APS Weekly Program of Activities'},{name:'<img src=x>'}]};
test('picker uses catalog icons, known private-board metadata and safe full-title tooltips; transfer stays unavailable',()=>{
 const html=renderGroupMenu(args);
 assert.match(html,/data-mb126-board-name="Order Intake" aria-disabled="true"/);
 assert.match(html,/r140-board-icon.*board-lucide-icon/);
 assert.equal((html.match(/class="r140-board-lock"/g)||[]).length,1);
 assert.match(html,/data-aps-board-tip="APS Weekly Program of Activities"/);
 assert.match(html,/r140-picker-status" role="status" hidden/);
 assert.doesNotMatch(html,/<img src=x>|data-action="group-move-board"|mb126-picker-note/);
});
test('group commands respect edit and position gates; unsupported duplicates stay disabled',()=>{
 assert.match(renderGroupMenu(args),/data-action="group-move-top" data-id="g">Move to top/);
 assert.match(renderGroupMenu(args),/data-action="group-add-below"/);
 assert.match(renderGroupMenu(args),/data-action="group-collapse-subitems"/);
 const top=renderGroupMenu({...args,isTop:true});
 assert.doesNotMatch(top,/data-action="group-move-top"/);
 assert.match(top,/This group is already on top of the board/);
 assert.doesNotMatch(renderGroupMenu({...args,editable:false,canReorder:false}),/data-action="group-(move-top|add-below)"/);
 assert.match(top,/aria-disabled="true"[^>]*>Duplicate items &amp; updates/);
});
function harness({deny=false,changeAnchor=false,failMove=false,switchAfterCreate=false}={}){
 const ids=['a','b','c'];let rows=ids.map((id,position)=>({id,position,updated_at:'v1'}));
 const board={id:'board',workspace_id:'ws'};
 const state={boardId:board.id,board:{board,groups:structuredClone(rows)},context:{workspace_id:'ws',user_id:'actor'},edit:true,tab:'items'};
 const calls=[],toasts=[];const auth={userId:'actor',getVerifiedUser:async()=>({id:'actor'})};
 const db={context:async()=>({user_id:'actor',workspace_id:'ws'}),allowed:async()=>!deny,
 rpc:async(name)=>{assert.equal(name,'wm_get_board_shell');return {board,groups:structuredClone(rows)};},
 addGroup:async(b,title)=>{calls.push(['add',b,title]);rows.push({id:'new',position:rows.length,updated_at:'v1'});if(changeAnchor)rows[0].updated_at='v2';if(switchAfterCreate)state.boardId='elsewhere';return 'new';},
 moveGroup:async(id,target)=>{calls.push(['move',id,target]);if(failMove)throw Error('move rejected');const at=rows.findIndex(g=>g.id===id);rows.splice(target,0,...rows.splice(at,1));rows.forEach((g,position)=>g.position=position);}};
 const source=app.slice(app.indexOf('let r140GroupBusy=false;'),app.indexOf('// Revision 141 — signed, atomic group commands.'));
 const context={state,auth,db,activeBoardLayout:()=>true,enhancedBoardSearch:()=>true,canManuallyEditBoard:()=>true,isStandaloneApplicationBoard:()=>false,validUuid:id=>typeof id==='string',boardHistoryAuthorized:s=>s.boardId===state.boardId,ApiError:Error,loadBoard:async()=>{},toast:t=>toasts.push(t)};
 const run=runInNewContext(source+'\nr140GroupCommand',context);
 return {run,calls,toasts,rows,state};
}
test('move-to-top uses the existing signed mutation and confirms its position',async()=>{
 const h=harness();await h.run('b','top');assert.deepEqual(h.calls,[['move','b',0]]);assert.deepEqual(h.rows.map(x=>x.id),['b','a','c']);assert.equal(h.toasts[0],'Group moved to top.');
});
test('add-below creates once and positions immediately after the source; last group needs no move',async()=>{
 const h=harness();await h.run('a','below');assert.deepEqual(h.calls,[['add','board','New Group'],['move','new',1]]);assert.deepEqual(h.rows.map(x=>x.id),['a','new','b','c']);
 const end=harness();await end.run('c','below');assert.deepEqual(end.calls,[['add','board','New Group']]);
});
test('denied access, changed anchor, failed placement and navigation never blindly repeat creation',async()=>{
 const deny=harness({deny:true});await assert.rejects(deny.run('a','below'));assert.equal(deny.calls.length,0);
 const stale=harness({changeAnchor:true});await assert.rejects(stale.run('a','below'),/may already exist/);assert.equal(stale.calls.length,1);
 const fail=harness({failMove:true});await assert.rejects(fail.run('a','below'),/may already exist/);assert.deepEqual(fail.calls,[['add','board','New Group'],['move','new',1]]);
 const nav=harness({switchAfterCreate:true});await assert.rejects(nav.run('a','below'));assert.equal(nav.calls.length,1);
 assert.match(data,/'wm_add_board_group','wm_move_board_group'/);
});
