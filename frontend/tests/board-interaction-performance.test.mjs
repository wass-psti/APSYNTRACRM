import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createBoardCellValueIndex,expectedCellValue} from '../board/inline/inline-items.js';

test('render projection agrees with ordinary cell reads, including false, zero, empty, null and duplicate first receipt',()=>{
 const item={id:'row-a',title:'A',status:'todo',assignee_id:'owner',due_date:'2026-12-26'};
 const samples=[false,0,'',null,{start:'2026-12-01',end:'2026-12-02'},['a','b']];
 const detail={values:samples.map((value,i)=>({item_id:item.id,column_id:'c'+i,value}))};
 detail.values.push({item_id:item.id,column_id:'c0',value:true});
 const index=createBoardCellValueIndex(detail);
 for(const key of ['record','status','owner','due','missing',...samples.map((_,i)=>'col:c'+i),'col:absent'])
  assert.deepEqual(expectedCellValue(detail,item,key,index),expectedCellValue(detail,item,key));
 assert.equal(expectedCellValue(detail,item,'col:c0',index),false);
 // CAS reads stay authoritative and do not use the render-local index.
 detail.values[0]={...detail.values[0],value:true};
 assert.equal(expectedCellValue(detail,item,'col:c0'),true);
 assert.equal(expectedCellValue(detail,item,'col:c0',createBoardCellValueIndex(detail)),true);
});

test('5,000-row projection scans source values once rather than once per cell',()=>{
 let inspections=0;
 const values=Array.from({length:5000},(_,i)=>Array.from({length:12},(_,j)=>({
  item_id:'item-'+i,column_id:'col-'+j,value:i*12+j
 }))).flat();
 const guarded={*[Symbol.iterator](){for(const value of values){inspections++;yield value;}}};
 const index=createBoardCellValueIndex({values:guarded});
 let sum=0;
 for(let i=0;i<5000;i++)for(let j=0;j<12;j++)
  sum+=expectedCellValue({values:guarded},{id:'item-'+i},'col:col-'+j,index);
 assert.equal(inspections,60000);
 assert.equal(sum,59999*60000/2);
});

test('one mounted badge scan per signed batch and no additional request path',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const block=app.slice(app.indexOf('function mountBoardUpdateCounts()'),app.indexOf('function groupRows('));
 assert.equal((block.match(/loadBoardUpdateCountSnapshot\(/g)||[]).length,1);
 assert.match(block,/root\.querySelectorAll\('\[data-board-update-count\]'\)/);
 assert.match(block,/rememberBoardUpdateCount\(detail,id,counts\.get\(id\),latestCreatedAt\.get\(id\),visibleBadges\)/);
 assert.ok(app.includes("const renderValues=!moduleKey&&state.tab==='items'?createBoardCellValueIndex(state.board):null;"));
});

test('board search projects only the latest input and preserves editor/route scope',()=>{
 const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const block=source.slice(source.indexOf('let boardSearchProjectionTimer=null;'),source.indexOf("root.addEventListener('compositionend'"));
 let jobs=new Map(),timer=0,renders=0,restored=[],deferred=0;
 const state={boardId:'board',context:{workspace_id:'workspace',user_id:'user'},view:'board',tab:'items',workspaceTransitionPending:false},
 auth={userId:'user',isSignedIn:true},document={activeElement:null},input={isConnected:true,selectionStart:2};
 const schedule=new Function('state','auth','document','routeSerial','setTimeout','clearTimeout','enhancedBoardSearch','render','restoreBoardSearch','deferVisibleBoardContent','modal',block+'\nreturn scheduleBoardSearchProjection;')(
  state,auth,document,1,fn=>{jobs.set(++timer,fn);return timer;},id=>jobs.delete(id),()=>true,()=>renders++,value=>restored.push(value),()=>deferred++,null);
 const flush=()=>{for(const fn of jobs.values())fn();jobs.clear();};
 document.activeElement=input;
 schedule(input);input.selectionStart=3;schedule(input);input.selectionStart=4;schedule(input);
 assert.equal(jobs.size,1);assert.equal(renders,0);
 flush();assert.equal(renders,1);assert.deepEqual(restored,[{caret:4}]);
 schedule(input,{composing:true});assert.equal(jobs.size,0);
 schedule(input);state.boardId='another';flush();assert.equal(renders,1);
 state.boardId='board';schedule(input);document.activeElement={};flush();
 assert.equal(deferred,1);assert.equal(renders,1);
 schedule(input);input.isConnected=false;flush();assert.equal(deferred,1);
});
