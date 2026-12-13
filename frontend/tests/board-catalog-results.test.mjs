import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {boardCatalogResultLabel} from '../board/presentation/catalog-results.js';
test('board directory labels reflect status, query, plural and readable count',()=>{
 assert.equal(boardCatalogResultLabel(182),'182 active boards');
 assert.equal(boardCatalogResultLabel(1),'1 active board');
 assert.equal(boardCatalogResultLabel(1200,{status:'Archived'}),'1,200 archived boards');
 assert.equal(boardCatalogResultLabel(0,{query:'invoice',status:'Trash'}),'0 matching trash boards');
 assert.equal(boardCatalogResultLabel(2,{query:'  ',status:'Active'}),'2 active boards');
 assert.equal(boardCatalogResultLabel(1,{query:'supply',status:'Active'}),'1 matching active board');
});
test('catalog search remains local and actions retain signed checks',()=>{
 const source=readFileSync('frontend/app.js','utf8');
 const css=readFileSync('frontend/board-catalog-experience.css','utf8');
 assert.match(source,/boardCatalogResultLabel\(items\.length/);
 assert.match(source,/boardCatalogResultLabel\(matched/);
 assert.match(source,/aria-atomic="true"/);
 assert.match(source,/if\(hint\)hint\.hidden=!rows\.length\|\|matched!==0/);
 assert.match(source,/matchBoardSearch\(b,state\.boardSearch\)/);
 assert.match(source,/BOARD_CARD_LIFECYCLE_ENABLED/);
 assert.match(css,/boards-status-segments \.segment\{[\s\S]*?min-height:44px/);
 assert.match(css,/boards-catalog-grid \.board-card-actions>summary\{[\s\S]*?min-height:44px/);
});

test('a filtered catalog redraw keeps all authorized cards available to clear or broaden search',async()=>{
 const {matchBoardSearch}=await import('../board/selection.js');
 const source=readFileSync('frontend/app.js','utf8');
 const first=source.indexOf('function boardsPage(){');
 const last=source.indexOf('/** Presentation-only typed cells.',first);
 const render=new Function('state','cards','matchBoardSearch','overviewIcon','boardCard','empty','e',
  'BOARD_CARD_LIFECYCLE_ENABLED','boardCatalogResultLabel','trashBoardSelection',
  source.slice(first,last)+'\nreturn boardsPage();');
 const inputStart=source.indexOf(" if(event.target.id==='board-search'){\n  state.boardSearch=");
 assert.ok(inputStart>0);
 const inputEnd=source.indexOf(" if(!event.target.matches('.search-input'))",inputStart);
 const onInput=new Function('event','state','root','matchBoardSearch','boardCatalogResultLabel',
  source.slice(inputStart,inputEnd));
 const boards=[{id:'a',name:'Operations',description:'Service'},{id:'b',name:'Inventory',description:'Operations supplies'}];
 const state={boardSearch:'missing',showArchived:false,showTrash:false};
 const rows=[];
 const html=render(state,()=>boards,matchBoardSearch,()=>'',(board,index,{hidden})=>{
  rows.push({hidden,dataset:{boardSearchName:board.name,boardSearchDescription:board.description}});
  return '<article></article>';
 },()=>'',String,true,boardCatalogResultLabel,new Set());
 assert.equal(rows.length,2);
 assert.deepEqual(rows.map(row=>row.hidden),[true,true]);
 assert.match(html,/id="board-search-no-results" class="board-search-no-results">/);
 const result={},hint={};
 const root={
  querySelectorAll(selector){assert.equal(selector,'#boards-catalog-grid [data-board-search-name]');return rows;},
  querySelector(selector){return {'#board-search-result':result,'#board-search-no-results':hint}[selector];},
 };
 const enter=value=>onInput({target:{id:'board-search',value}},state,root,matchBoardSearch,boardCatalogResultLabel);
 enter('operations supplies');
 assert.deepEqual(rows.map(row=>row.hidden),[true,false]);
 assert.equal(result.textContent,'1 matching active board');
 enter('');
 assert.deepEqual(rows.map(row=>row.hidden),[false,false]);
 assert.equal(result.textContent,'2 active boards');
 assert.equal(hint.hidden,true);
});
