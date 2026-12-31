/** CP-BOARD-VIEWS-13 — hidden views under "All", saved column order, and renaming a group in place. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readViews,viewTabs,renderViewTabs} from '../board/presentation/board-views.js';
import {reorderVisible} from '../board/presentation/presentation.js';
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const id=n=>'12345678-0000-4000-8000-'+String(n).padStart(12,'0'),at='2026-12-31T01:00:00Z';
const row=(n,name)=>({id:id(n),name,is_main:false,filters:{},sort:[],config:{},position:n,created_by:id(1),creator_name:'Ann',creator_avatar:null,created_at:at,updated_at:at});
const model=(views,extra={})=>readViews({board_id:id(9),editable:true,views,order:[],hidden:[],...extra},id(9));
const names=html=>[...html.matchAll(/role="tab"[^>]*>([^<]*)</g)].map(m=>m[1]);

test('the main table can be hidden; a hidden view shows as a last tab only while it is open',()=>{
 const m=model([row(2,'Table')],{hidden:['main']});
 assert.equal(viewTabs(m)[0].hidden,true);
 assert.deepEqual(names(renderViewTabs({model:m,active:id(2)})),['Table']);
 assert.deepEqual(names(renderViewTabs({model:m,active:'main'})),['Table','Main table']);
 assert.match(renderViewTabs({model:m,active:id(2)}),/data-action="board-view-all"/);
 assert.doesNotMatch(renderViewTabs({model:model([row(2,'Table')]),active:id(2)}),/board-view-all/);
 const viewer=renderViewTabs({model:model([row(2,'Table')],{hidden:['main'],editable:false}),active:id(2)});
 assert.match(viewer,/board-view-all/);assert.doesNotMatch(viewer,/board-view-add/);
});
test('a column can move to the right, including to the last place',()=>{
 assert.deepEqual(reorderVisible(['a','b','c'],'a','c',true),['b','c','a']);
 assert.deepEqual(reorderVisible(['a','b','c'],'c','a'),['c','a','b']);
});
test('group rename has no buttons or color question, saves with the revision, and goes back when refused',()=>{
 const start=app.indexOf('if(editing&&showOrdinaryCounts)return'),editor=app.slice(start,app.indexOf(' if(editing)return',start));
 assert.ok(start>0);assert.doesNotMatch(editor,/Save|Cancel|<select/);
 assert.doesNotMatch(app,/Keep current color/);
 const save=app.slice(app.indexOf('function queueTeamGroupSave('),app.indexOf('const teamGroupForm='));
 assert.match(save,/signedGroupAppearance\(db,boardId,now,/);assert.match(save,/db\.updateGroupCas\(boardId,now,title\)/);
 assert.match(save,/kept\.title=before\.title/);assert.match(save,/updated_at:receipt\.updatedAt/);
});
test('the main table keeps its owner-only column order; editors arrange other views',()=>{
 assert.match(app,/const canMoveBoardColumns=\(\)=>state\.boardManage===true\|\|boardViewKey!==MAIN_VIEW&&state\.edit===true/);
 assert.match(app,/boardViewKey===MAIN_VIEW\)\{\n   if\(!state\.boardManage\)return false;\n   return persistItemOnlyColumnOrder/);
});
