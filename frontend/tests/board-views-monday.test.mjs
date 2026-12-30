import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MAIN_VIEW,readViews,viewTabs,moveViewTab,renderViewTabs,normalizeViewState,sameViewState,viewPatch} from '../board/presentation/board-views.js';
import {pastedValue,clipboardTable} from '../board/presentation/grid-keys.js';
import {validateSubitems,readSubitemColumns,subitemValue,subitemPatch,subitemPanelMarkup,subitemMenuMarkup} from '../board/presentation/subitems.js';
import {defaultFilters} from '../board/presentation/toolbar-filter.js';
import {defaultDisplay} from '../board/presentation/toolbar-display-options.js';
import {newOrdinaryTabs} from '../board/foundation/minimal-default.js';
import {applyBoardViewSettings} from '../board/crud/structure-admin.js';
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8'),data=readFileSync(new URL('../data.js',import.meta.url),'utf8');
const id=n=>'12345678-0000-4000-8000-'+String(n).padStart(12,'0'),at='2026-12-31T01:00:00Z';
const row=(n,name,extra={})=>({id:id(n),name,is_main:false,filters:{},sort:[],config:{},position:n,created_by:id(1),creator_name:'Ann',creator_avatar:null,created_at:at,updated_at:at,...extra});
const model=(views,extra={})=>readViews({board_id:id(9),editable:true,views,order:[],hidden:[],...extra},id(9));

test('a board opens on "Main table", including boards that saved the old name',()=>{
 assert.equal(newOrdinaryTabs()[0].label,'Main table');
 const tabs=label=>applyBoardViewSettings([{key:'items',label:'x'}],{status:'VERIFIED_READ',tabs:[{key:'items',label,visible:true}]})[0].label;
 assert.equal(tabs('Board items'),'Main table');
 assert.equal(tabs('Deliveries'),'Deliveries','a name someone chose is kept');
});
test('views are read strictly and shown in this person\'s order',()=>{
 const m=model([row(2,'Table'),row(3,'Second Table?'),row(4,'Main table',{is_main:true,sort:[{key:'record',direction:'desc'}]})],{order:[id(3),'main'],hidden:[id(2)]});
 assert.deepEqual(viewTabs(m).map(t=>[t.name,t.hidden]),[['Second Table?',false],['Main table',false],['Table',true]]);
 assert.deepEqual(m.main.state.sort,[{key:'record',direction:'desc'}]);
 assert.deepEqual(moveViewTab(m,MAIN_VIEW,'first'),['main',id(3),id(2)]);
 assert.equal(moveViewTab(m,MAIN_VIEW,'last'),null,'already last');
 assert.throws(()=>readViews({board_id:id(8),views:[]},id(9)));
 assert.throws(()=>model([{...row(2,'x'),id:'nope'}]));
});
test('tabs: one is open with its menu, names are escaped, and viewers get no plus',()=>{
 const html=renderViewTabs({model:model([row(2,'<b>Hi</b>')]),active:id(2),href:'#/boards/x'});
 assert.match(html,/data-board-view="main"[^>]*data-board-tab="items" aria-selected="false"/);
 assert.match(html,/&lt;b&gt;Hi/);assert.doesNotMatch(html,/<b>Hi/);
 assert.equal((html.match(/board-view-menu/g)||[]).length,1);assert.match(html,/data-action="board-view-add"/);
 assert.doesNotMatch(renderViewTabs({model:model([],{editable:false})}),/board-view-add/);
 const plain=renderViewTabs({model:null});assert.match(plain,/>Main table</);assert.doesNotMatch(plain,/board-view-(?:add|menu)/);
});
test('view settings drop defaults and unsafe values, so equal views compare equal',()=>{
 const blank=normalizeViewState();
 assert.ok(sameViewState(blank,{sort:[{key:''}],filters:defaultFilters(),display:defaultDisplay(),grouping:{key:''}}));
 const s=normalizeViewState({sort:[{key:'a',direction:'x'},{key:5}],filters:{quick:[{key:'status',value:'done'}],mode:'evil'},grouping:{key:'g',scope:'zzz'},hidden:['a','a',4],columns:'no',display:{header:9,item:2}});
 assert.deepEqual(s.sort,[{key:'a',direction:'asc'}]);assert.equal(s.filters.mode,'quick');assert.equal(s.grouping.scope,'board');
 assert.deepEqual(s.hidden,['a']);assert.deepEqual(s.columns,[]);assert.equal(s.display.header,1);assert.equal(s.display.item,2);
 assert.ok(sameViewState(s,normalizeViewState({...viewPatch(s),...viewPatch(s).config})),'stored parts read back the same');
 assert.equal('hidden' in viewPatch(s,{main:true}).config,false,'hidden columns of the main table stay personal');
});
test('pasted text becomes the right value for its column, or says why not',()=>{
 const today=new Date('2026-12-31T00:00:00Z');
 assert.deepEqual(pastedValue(' ₱1,250.50 ','number'),{value:1250.5});assert.ok(pastedValue('abc','number').error);
 for(const text of ['2027-01-31','1/31/2027','Jan 31, 2027'])assert.deepEqual(pastedValue(text,'date',{},today),{value:'2027-01-31'},text);
 assert.ok(pastedValue('2027-02-30','date').error);assert.deepEqual(pastedValue('','date'),{value:null});
 const labels=[{id:'done',name:'Done'},{id:'old',name:'Old',active:false},{id:'mb107_default',name:'Default Label'}];
 assert.deepEqual(pastedValue('done','status',{labels}),{value:'done'});assert.ok(pastedValue('Old','status',{labels}).error);assert.ok(pastedValue('Default Label','status',{labels}).error);
 assert.deepEqual(pastedValue('A, b','dropdown',{options:[{id:'1',label:'A'},{id:'2',label:'B'}]}),{value:['1','2']});
 assert.deepEqual(pastedValue('Yes','checkbox'),{value:true});assert.ok(pastedValue('x@','email').error);assert.ok(pastedValue('javascript:alert(1)','url').error);
 assert.ok(pastedValue('Ann','people').error,'people are never guessed from a name');
 assert.deepEqual(clipboardTable('a\tb\r\nc\td\r\n'),[['a','b'],['c','d']]);
});
test('subitems: columns, values and changes map to the stored fields',()=>{
 const sub={id:id(20),parent_id:id(5),title:'<i>Weee</i>',status:'none',owner_id:null,due_date:null,created_by:id(1),updated_at:at,cells:{q:5},update_count:2};
 const value={board_id:id(9),parent_id:id(5),editable:true,items:[sub],columns:[{key:'status',name:'Status',data_type:'status'},{key:'q',name:'Qty',data_type:'number'}]};
 const m=validateSubitems(value,id(9),id(5));
 assert.equal(subitemValue(m.items[0],m.columns[0]),null);assert.equal(subitemValue(m.items[0],m.columns[1]),5);
 assert.deepEqual(subitemPatch(m.columns[0],null),{status:'none'});assert.deepEqual(subitemPatch(m.columns[1],6),{cells:{q:6}});
 assert.throws(()=>readSubitemColumns([{key:'x',name:'X',data_type:'formula'}]));
 const html=subitemPanelMarkup(m.items,[],true,{columns:m.columns,manage:true});
 assert.doesNotMatch(html,/<i>Weee|\sstyle=/);assert.match(html,/placeholder="\+ Add subitem"/);assert.match(html,/data-r135-action="column-add"/);assert.match(html,/>2<\/span>/);
 const viewer=subitemPanelMarkup(m.items,[],false,{columns:m.columns});
 assert.doesNotMatch(viewer,/Add subitem|column-add/);assert.match(viewer,/data-r135-action="title"[^>]*disabled/);
 assert.match(subitemMenuMarkup({editable:true,remove:false,extended:true}),/aria-label="Delete" disabled/);
});
test('ordinary boards lose the Person filter and dead controls; typed rows are saved when the box is left',()=>{
 assert.doesNotMatch(app,/Filter board by person/);
 assert.doesNotMatch(app,/openBoardSavedViews|teamSubitemPanel\b|inlineAddBusy/);
 assert.match(app,/addEventListener\('focusout',event=>\{\n const input=event\.target;if\(!input\.matches\?\.\('\[data-inline-add-row\] input'\)\)return;/);
 assert.match(app,/case 'new-item':[\s\S]{0,1100}boardNewRows\.draft\(/);
 for(const file of ['toolbar-group-by','toolbar-search-sort','toolbar-filter','toolbar-display-options','presentation']){
  const source=readFileSync(new URL('../board/presentation/'+file+'.js',import.meta.url),'utf8');
  assert.match(source,/data-board-view-save="/,file);assert.doesNotMatch(source,/Save as new view|not supported yet/,file);
 }
});
test('new server calls are registered and the migration keeps existing data',()=>{
 const set=name=>data.slice(data.indexOf('const '+name),data.indexOf(']);',data.indexOf('const '+name)));
 for(const name of ['wm_board_views_read_v2','wm_board_subitems_read_v2','wm_board_subitem_counts_v1','wm_board_subitem_updates_read_v1'])assert.ok(set('BOARD_READ_RPC').includes("'"+name+"'"),name);
 for(const name of ['wm_board_subitems_mutate_v2','wm_move_board_item'])assert.ok(set('BOARD_MUTATION_RPC').includes("'"+name+"'"),name);
 for(const name of ['wm_board_view_mutate_v2','wm_board_view_prefs_set_v2','wm_board_subitem_columns_mutate_v1','wm_board_subitem_update_mutate_v1'])assert.ok(set('DOMAIN_MUTATION_RPC').includes("'"+name+"'"),name);
 const sql=readFileSync('supabase/migrations/20261231030000_cp_board_views_12_monday.sql','utf8');
 assert.doesNotMatch(sql,/DROP (?:TABLE|COLUMN|FUNCTION)|TRUNCATE|ALTER TABLE private\.wm_board_subitems_v1/i);
 assert.doesNotMatch(sql,/REFERENCES private\.wm_board_subitems_v1/,'group recovery refuses unknown links to subitems');
 const created=[...sql.matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)/g)].map(m=>m[1]);
 for(const name of created)assert.ok((sql.match(new RegExp('public\\.'+name+'\\(','g'))||[]).length>=3,name+' has its own grants');
});
