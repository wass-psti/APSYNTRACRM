import test from 'node:test';
import assert from 'node:assert/strict';
import {searchColumns,createSearchIndex,matchesBoardColumns,sortBoardRows,renderColumnSearch,renderSortPanel,renderSearchEmpty} from '../presentation/toolbar-search-sort.js';
import {boardExportRows} from '../presentation/board-excel.js';
const bid='a1a1a1a1-1111-4111-8111-111111111111',cid='b1b1b1b1-1111-4111-8111-111111111111';
const detail={board:{id:bid},columns:[{id:cid,name:'Hours',data_type:'number',visible:true,position:1}],members:[{user_id:'p',display_name:'Alex'}],items:[{id:'a',board_id:bid,title:'Review',status:'done',assignee_id:'p'},{id:'b',board_id:bid,title:'Meeting',status:'blocked'},{id:'c',board_id:bid,title:'Other'}],values:[{item_id:'a',column_id:cid,value:12},{item_id:'b',column_id:cid,value:2}]};
const cols=searchColumns(detail,[{key:'record',title:'Name'},{key:'owner',title:'Owner'},{key:'status',title:'Status'},{key:'col:'+cid,title:'Hours'},{key:'actions',title:'Actions'},{key:'col:unknown',title:'Restricted'}]);
const index=createSearchIndex(detail,cols);
test('only real authorized item columns are offered',()=>assert.deepEqual(cols.map(c=>c.key),['record','owner','status','col:'+cid]));
test('case-insensitive column search and no cross-column false match',()=>{assert(matchesBoardColumns(index,'a',['record'],'REVIEW'));assert(!matchesBoardColumns(index,'a',['record'],'Alex'));assert(matchesBoardColumns(index,'a',['owner'],'Alex'));assert(matchesBoardColumns(index,'a',['col:'+cid],'12'));assert(!matchesBoardColumns(index,'a',[],'Review'));assert(matchesBoardColumns(index,'a',[],''));});
test('numeric sorting is stable, missing values remain last in both directions',()=>{assert.deepEqual(sortBoardRows(detail.items,index,'col:'+cid,'asc').map(i=>i.id),['b','a','c']);assert.deepEqual(sortBoardRows(detail.items,index,'col:'+cid,'desc').map(i=>i.id),['a','b','c']);assert.deepEqual(detail.items.map(i=>i.id),['a','b','c']);});
test('search control contains actual checkboxes and no fabricated subitems',()=>{const html=renderColumnSearch(cols,['record'],'<test>');assert.match(html,/1 selected/);assert.match(html,/&lt;test&gt;/);assert.equal((html.match(/data-mb71-key=/g)||[]).length,4);assert.match(html,/Subitem columns <small>Not available/);assert.match(renderColumnSearch(cols,[],' '),/0 selected/);});
test('sort selectors reflect current values and expose save plus new-sort affordances once a column is chosen',()=>{const html=renderSortPanel(cols,'record','desc');assert.match(html,/value=\"record\" selected/);assert.match(html,/value=\"desc\" selected/);assert.match(html,/>Save to this view</);assert.match(html,/>\+ New sort</);assert.match(html,/data-mb74-remove-sort/);assert.match(html,/data-mb74-clear-column/);assert.doesNotMatch(renderSortPanel(cols,'','asc'),/Save to this view/);assert.match(renderSortPanel(cols,'','asc'),/class="mb71-new-sort mb86-new-sort" disabled>\+ New sort/);});
test('empty state distinguishes complete and partial retrieval',()=>{assert.match(renderSearchEmpty(1,4,false),/No results found/);assert.match(renderSearchEmpty(1,4,true),/No results in loaded items/);assert.match(renderSearchEmpty(1,4,true),/Searching 1 of 4 columns/);});
test('Excel honors selected columns instead of reverting to title-only search',()=>{assert.equal(boardExportRows(detail,{query:'12',searchKeys:['col:'+cid]}).length,2);assert.equal(boardExportRows(detail,{query:'12',searchKeys:['record']}).length,1);assert.equal(boardExportRows(detail,{query:'12',searchKeys:[]}).length,1);});

import {isStandardSelect} from "../../select-experience.js";
test("sort selectors opt out of the global combobox enhancer",()=>{const html=renderSortPanel(cols,"","asc");for(const id of ["mb71-sort-column","mb71-sort-direction"]){assert.match(html,new RegExp(`id="${id}" data-aps-select-native`));}assert.equal(isStandardSelect({tagName:"SELECT",options:[{}],hasAttribute:k=>k==="data-aps-select-native"}),false);assert.match(html,/>Choose column<\/option>/);assert.match(html,/>Ascending<\/option>/);});
test('custom sort listboxes use real column names, grouped availability and selected direction',()=>{
 const html=renderSortPanel(cols,'record','desc');
 assert.match(html,/aria-controls="mb71-sort-column-list"/);
 assert.match(html,/role="group" aria-label="Item columns"/);
 assert.match(html,/role="group" aria-label="Subitem columns"/);
 assert.match(html,/mb73-unavailable">Not available/);
 assert.match(html,/aria-selected="true" data-mb73-value="desc"/);
 assert.match(html,/aria-selected="true" data-mb73-value="record"/);
 assert.equal((html.match(/data-mb73-value=/g)||[]).length,cols.length+3);
 assert.doesNotMatch(html,/data-mb73-value="subitems"/);
});
test('sort choices escape board-controlled column titles',()=>{
 const html=renderSortPanel([{key:'col:a',title:'<img onerror="x">',type:'text'}],'col:a','asc');
 assert.doesNotMatch(html,/<img/);assert.match(html,/&lt;img onerror=&quot;x&quot;&gt;/);
});

test("selected column retains an explicit way to clear sorting",()=>{assert.match(renderSortPanel(cols,"record","asc"),/data-mb73-value=""><span>Clear sort/);assert.doesNotMatch(renderSortPanel(cols,"","asc"),/Clear sort/);});

test('selected clear is a sibling of the dropdown trigger, never nested in a button',()=>{const html=renderSortPanel(cols,'record','asc');assert.match(html, /class="mb73-chevron"[^]*?<\/span><\/button><button type="button" class="mb74-clear-inline"/);assert.match(html,/aria-label="Clear selected sort column"/);assert.doesNotMatch(renderSortPanel(cols,'','asc'),/data-mb74-clear-column|data-mb74-remove-sort/);});

test('sort drag grip is disabled for a single rule, including a selected column',()=>{
 for(const key of ['','record']){
  const html=renderSortPanel(cols,[{id:'a',key,direction:'asc'}]);
  assert.match(html,/data-mb76-drag-handle disabled>/);
  assert.doesNotMatch(html,/draggable="true"/);
 }
});
test('multiple sort rules render independent enabled grips without native draggable rows',()=>{
 const html=renderSortPanel(cols,[{id:'a',key:'record',direction:'asc'},{id:'b',key:'',direction:'asc'}]);
 assert.equal((html.match(/data-mb76-drag-handle>/g)||[]).length,2);
 assert.doesNotMatch(html,/data-mb76-drag-handle disabled|draggable="true"/);
});

 test('empty sort shows disabled save with keyboard-focusable tooltip and disabled new sort',()=>{
 for(const input of ['', [{id:'draft',key:'',direction:'asc'}], [{id:'a',key:'',direction:'desc'},{id:'b',key:'',direction:'asc'}]]){
  const html=renderSortPanel(cols,input,'asc');
  assert.match(html,/class="mb86-save-disabled" tabindex="0"[^>]*data-aps-board-tip="No changes were made"><button type="button" class="mb86-save-new" disabled>Save as new view<\/button>/);
  assert.match(html,/class="mb71-new-sort mb86-new-sort" disabled>\+ New sort/);
 }
 const selected=renderSortPanel(cols,'record','asc');
 assert.doesNotMatch(selected,/mb86-save-disabled|No changes were made|mb86-new-sort/);
 assert.match(selected,/>Save to this view</);
 });

import {positionToolbarPanel} from '../presentation/toolbar-search-sort.js';
test('wide conditional coloring remains centered on repeated overflow positioning passes',()=>{
 let offset;const panel={classList:{contains:k=>k==='mb82-wide'},getBoundingClientRect:()=>({width:828}),style:{setProperty:(key,v)=>{assert.equal(key,'--mb71-pop-left');offset=v;}}};
 const anchor={matches:k=>k==='.mb81-overflow',getBoundingClientRect:()=>({left:650,width:32}),querySelector:k=>{assert.equal(k,'summary');return {getBoundingClientRect:()=>({left:650,width:32})}},ownerDocument:{defaultView:{innerWidth:1600}}};
 positionToolbarPanel(panel,anchor);assert.equal(offset,'-398px');
 positionToolbarPanel(panel,anchor);assert.equal(offset,'-398px');
 anchor.ownerDocument.defaultView.innerWidth=1000;positionToolbarPanel(panel,anchor);assert.equal(offset,'-486px');
 anchor.getBoundingClientRect=()=>({left:100,width:32});anchor.querySelector=()=>({getBoundingClientRect:()=>({left:100,width:32})});positionToolbarPanel(panel,anchor);assert.equal(offset,'-92px');
});
test('ordinary toolbar panels retain their original offset and viewport clamping',()=>{
 let offset;const panel={classList:{contains:()=>false},getBoundingClientRect:()=>({width:266}),style:{setProperty:(k,v)=>offset=v}};
 const anchor={getBoundingClientRect:()=>({left:650,width:32}),ownerDocument:{defaultView:{innerWidth:1600}}};
 positionToolbarPanel(panel,anchor);assert.equal(offset,'0px');positionToolbarPanel(panel,anchor,-240);assert.equal(offset,'-240px');
 anchor.ownerDocument.defaultView.innerWidth=800;positionToolbarPanel(panel,anchor);assert.equal(offset,'-124px');
});
