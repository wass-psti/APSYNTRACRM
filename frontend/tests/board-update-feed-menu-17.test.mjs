/** CP-BOARD-UPDATE-FEED-MENU-17: edit, bookmark and delete from the Update feed. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {manageBoardUpdate} from '../board/collaboration/board-update-management.js';
const read=path=>readFileSync(new URL('../../'+path,import.meta.url),'utf8'),id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const feed=read('frontend/board/collaboration/ui/BoardUpdateFeed.tsx'),menu=read('frontend/board/collaboration/ui/BoardUpdateManagement.tsx'),app=read('frontend/app.js');

test('only the writer with edit access can edit or delete from the feed',()=>{
 assert.match(feed,/own=!!props\.actorId&&row\.authorId===props\.actorId&&!!row\.updatedAt/);assert.match(feed,/canEdit:own,canDelete:own,canPin:false/);assert.match(feed,/canEdit=\{canPost\}/);
 assert.match(menu,/mayDelete=state\.canDelete&&canEdit/);assert.match(menu,/disabled=\{!mayDelete\}/);assert.match(menu,/title="Delete this update\?" role="alertdialog"/);
});
test('the feed uses the signed call, with the version the person saw',async()=>{
 assert.match(app,/management\.manageBoardUpdate\(db,row\.boardId,row\.itemId,row,action,options\)/);
 const calls=[],row={id:'89',boardId:id(1),itemId:id(2),updatedAt:'2027-01-01T01:02:03.123456+00:00'},api=answer=>({rpc:async(...x)=>{calls.push(x);return answer;}});
 assert.deepEqual(await manageBoardUpdate(api({boardId:id(1),itemId:id(2),id:'89',deleted:true}),id(1),id(2),row,'delete'),{id:'89',deleted:true});
 assert.equal(calls[0][0],'wm_board_update_manage_v1');assert.equal(calls[0][1].p_expected_updated_at,row.updatedAt);assert.equal(calls[0][1].p_action,'delete');
 await assert.rejects(manageBoardUpdate(api({boardId:id(1),itemId:id(2),id:'90',deleted:true}),id(1),id(2),row,'delete'));
});
test('a deleted update leaves the list, its undo and the counts',()=>{
 assert.match(feed,/previous\?\.undo\?\.id===row\.id\?null:previous/);assert.match(feed,/if\(gone\)void refreshCounts/);assert.match(app,/requested\.delete\(row\.itemId\);mountBoardUpdateCounts\(\);/);
});
