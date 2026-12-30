import test from 'node:test';
import assert from 'node:assert/strict';
import {renderGroupMenu} from '../board/presentation/group-menu.js';
import {calculateGroupMenuPlacement} from '../foreground-overlay.js';
import {teamBoardRowDetailIcon,teamBoardToolbarLabel} from '../board/presentation/team-board-controls.js';
test('local group menu and icons retain actions and signed capability boundaries',()=>{
 const html=renderGroupMenu({id:'g',title:'A&B',editable:true,canDelete:true,canArchive:true,groupOperations:true});
 for(const label of ['Collapse this group','Duplicate this group','Move group','Rename group','Delete group','Archive group'])assert.ok(html.includes(label));
 assert.match(html,/A&amp;B/);
 assert.doesNotMatch(renderGroupMenu({id:'g'}),/data-action="group-duplicate"/);
 assert.match(teamBoardRowDetailIcon(),/bu-row-empty.*bu-row-filled/);
 assert.match(teamBoardToolbarLabel('person'),/circle/);
});
test('group menu opens beside its trigger and fits a short viewport',()=>{
 const anchor={left:292,right:316,top:210,bottom:234};
 const menu={width:264,height:561};
 const normal=calculateGroupMenuPlacement(anchor,menu,{width:1920,height:898});
 assert.equal(normal.left,316);assert.equal(normal.top,210);assert.ok(normal.maxHeight>=561);
 const short=calculateGroupMenuPlacement(anchor,menu,{width:390,height:440});
 assert.ok(short.left+264<=380&&short.top+short.maxHeight<=430);
});
