import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderGroupMenu} from '../presentation/group-menu.js';
import {renderBoardCollapsedRollup,boardGroupRollupCells} from '../presentation/group-rollups.js';
const app=readFileSync(new URL('../../app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../presentation/monday-board.css',import.meta.url),'utf8');
const args={id:'abc',title:'Mondays',label:'Activities',editable:true,canDelete:true,canSelect:true,allSelectable:true,canExport:true};
test('group menu has the specified order, terminology and accessible horizontal ellipsis',()=>{
 const html=renderGroupMenu(args);
 let last=-1;for(const name of ['Collapse this group','Collapse all groups','Select all Activities in group','Expand all subitems','Collapse all subitems','Always show item count','Add group','Duplicate this group','Move group','Rename group','Change group color','Export to Excel','Apps','Delete group','Archive group']){const at=html.indexOf('>'+name+'<');assert.ok(at>last,name);last=at;}
 assert.match(html,/aps-ellipsis-icon/);assert.match(html,/Actions for Mondays/);
});
test('count and collapse labels switch without modifying shared data',()=>{
 const html=renderGroupMenu({...args,hoverOnly:false,collapsed:true,allCollapsed:true});
 assert.match(html,/Expand this group/);assert.match(html,/Expand all groups/);assert.match(html,/Show item count only on hover/);
 const action=app.slice(app.indexOf("case 'group-count-visibility':"),app.indexOf("case 'group-inline-cancel':"));assert.match(action,/boardGroupCountAlwaysByScope/);assert.doesNotMatch(action,/await|db\./);
});
test('unsupported operations and unavailable writes cannot dispatch mutations',()=>{
 const html=renderGroupMenu({id:'<id>',title:'<img>',label:'Task'});assert.doesNotMatch(html,/<img>/);
 for(const name of ['Add group','Duplicate this group','Move group','Rename group','Change group color','Export to Excel','Apps','Delete group','Archive group','Expand all subitems','Collapse all subitems']){
  const row=html.split('</button>').find(s=>s.includes('>'+name+'<'));assert.match(row,/data-action="group-unavailable"/);assert.match(row,/ disabled aria-disabled="true"/);
 }
});
test('partial selection says visible, not all; menu starts before chevron, count area stays reserved',()=>{
 assert.match(renderGroupMenu({...args,allSelectable:false}),/Select visible Activities in group/);
 assert.match(app,/mb123-count-hover[\s\S]*?groupMenu\+\s*\n\s*'<button type="button" class="board-group-toggle"/);
 assert.match(css,/mb123-group-heading:not\(\.board-group-editing\).*width:max-content/);
 assert.match(css,/mb123-count-hover:not\(:hover\):not\(:focus-within\).*opacity:0!important/);
});
test('group export uses the same signed complete read but limits records to the target group',()=>{
 const block=app.slice(app.indexOf("case 'group-export-excel':"),app.indexOf("case 'board-import':"));
 assert.match(block,/await db.allowed\(scope.boardId,'view'\)/);assert.match(block,/fresh.pagination\?\.has_more!==false/);assert.match(block,/fresh.items.filter\(i=>i.group_id===groupId\)/);assert.match(block,/boardExcelXlsx\(exportDetail,filters\)/);
});
test('collapsed group uses real terminology, summary labels and never sums generated IDs',()=>{
 const detail={columns:[{id:'rate',data_type:'number'},{id:'id',data_type:'number',config:{item_id_v1:true}}],values:[{item_id:'i',column_id:'rate',value:5},{item_id:'i',column_id:'id',value:99}]};
 const columns=[{key:'record',title:'Activity'},{key:'col:rate',title:'Rate'},{key:'col:id',title:'Item ID'}];
 const items=[{id:'i'}];const roll=boardGroupRollupCells({detail,columns,items,complete:true});assert.equal(roll.summary['col:id'],'');assert.match(roll.summary['col:rate'],/>5</);
 const html=renderBoardCollapsedRollup({detail,columns,items,complete:true,groupId:'g',groupTitle:'Monday',countLabel:'1 Activity',ordinary:true});assert.match(html,/1 Activity/);assert.match(html,/mb123-rollup-label">Rate/);assert.doesNotMatch(html,/>99</);
});
