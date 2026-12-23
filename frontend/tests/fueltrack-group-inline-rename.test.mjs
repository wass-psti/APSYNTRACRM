import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const fuelTrackApplicationSource=readFileSync(new URL('../fueltrack-v3-application.js',import.meta.url),'utf8');
const begin=source.indexOf('function groupHeading(group,count){');
const end=source.indexOf('\nfunction row01AcceptancePanel(',begin);
const heading=source.slice(begin,end);

test('FuelTrack displayed heading and inline edit use the same persisted group title',()=>{
 assert.ok(begin>=0&&end>begin,'groupHeading source must exist');
 assert.match(heading,/const title=e\(group\.title\|\|'Group'\)/);
 assert.match(heading,/const displayTitle=title;/);
 assert.match(heading,/if\(editing\)return[\s\S]*?value="'\+title\+'/);
 assert.match(heading,/return '<div class="group-heading'[\s\S]*?<h3>'\+displayTitle\+'/);
 assert.match(source,/groupHeading\(g,groupedItems\.get\(g\.id\)\?\.length\|\|0,\{columns,layout,items:/);
 assert.doesNotMatch(source,/groupHeading\(fuelTrackGroupDisplay\(b,g\)/);
});

test('FuelTrack Main group remains displayable and is not rewritten by client aliases',()=>{
 const board={id:'7af78b3f-67bf-4600-9aa1-9006d19d486e',name:'FuelTrack+ v3',
  description:'[APSYNTRA:MODULE:fueltrack:v1] Fuel operations and reconciliation records.'};
 const group={id:'180e7ed3-08e8-451a-bc46-fd5b9e54e366',title:'Main group'};
 assert.equal(board.name,'FuelTrack+ v3');
 assert.equal(group.title,'Main group');
 assert.match(heading,/const displayTitle=title;/);
 assert.doesNotMatch(source,/fuelTrackGroupDisplay/);
});

test('inline rename retains signed editing checks and authoritative server update',()=>{
 const start=source.indexOf("case 'group-inline-edit':{");
 const end=source.indexOf("case 'group-inline-cancel':",start);
 const openHandler=source.slice(start,end);
 assert.match(openHandler,/state\.edit/);
 assert.match(openHandler,/state\.groupEditId=groupId/);
 assert.match(openHandler,/render\(\)/);
 assert.doesNotMatch(openHandler,/await\s+db\.allowed/,
  'opening the editor must not await a second authorization RPC after menu dismissal');
 assert.match(source,/async function saveGroupInline\(form\)[\s\S]*?db\.allowed\(boardId,'edit'\)/);
 assert.match(source,/async function saveGroupInline\(form\)[\s\S]*?auth\.getVerifiedUser\(\),fresh=await db\.board\(boardId,\{freshRead:true\}\)/);
 assert.match(source,/async function saveGroupInline\(form\)[\s\S]*?original\.updated_at!==group\.updated_at/);
 assert.match(source,/async function saveGroupInline\(form\)[\s\S]*?db\.updateGroupCas\(boardId,original,title\)/);
});

test('group action opens an inline editor on the same user gesture',async()=>{
 const begin=source.indexOf("case 'group-inline-edit':{");
 const end=source.indexOf("case 'group-inline-cancel':",begin);
 assert.ok(begin>=0&&end>begin);
 const caseSource=source.slice(begin,end);
 const actionBody=caseSource.slice(caseSource.indexOf('{')+1,caseSource.lastIndexOf('}')).replace(/break;\s*$/,'');
 const open=new Function('state','button','activeBoardLayout','render','root',
  'return (async()=>{'+actionBody+'})()');
 const groupId='180e7ed3-08e8-451a-bc46-fd5b9e54e366';
 const editor={focused:false,selected:false,focus(){this.focused=true;},
  select(){this.selected=true;}};
 const renderEvents=[];
 const root={querySelector:selector=>{
  assert.equal(selector,'[data-group-inline-form="'+groupId+'"] input');
  return editor;
 }};
 const state={edit:true,groupEditBusy:false,groupEditId:null,
  board:{groups:[{id:groupId,title:'Main group'}]}};
 const promise=open(state,{dataset:{id:groupId}},()=>true,
  ()=>renderEvents.push(state.groupEditId),root);
 assert.equal(state.groupEditId,groupId,'editor opens synchronously, without waiting for I/O');
 assert.deepEqual(renderEvents,[groupId]);
 assert.equal(editor.focused,true);
 assert.equal(editor.selected,true);
 await promise;
});

test('viewer and invalid group cannot enter the inline editor',async()=>{
 const begin=source.indexOf("case 'group-inline-edit':{");
 const end=source.indexOf("case 'group-inline-cancel':",begin);
 const caseSource=source.slice(begin,end);
 const actionBody=caseSource.slice(caseSource.indexOf('{')+1,caseSource.lastIndexOf('}')).replace(/break;\s*$/,'');
 const open=new Function('state','button','activeBoardLayout','render','root',
  'return (async()=>{'+actionBody+'})()');
 const groupId='180e7ed3-08e8-451a-bc46-fd5b9e54e366';
 const root={querySelector(){throw Error('Editor must not be mounted');}};
 for(const state of [
  {edit:false,groupEditBusy:false,board:{groups:[{id:groupId}]}},
  {edit:true,groupEditBusy:false,board:{groups:[]}},
  {edit:true,groupEditBusy:true,board:{groups:[{id:groupId}]}}
 ]){
  await open(state,{dataset:{id:groupId}},()=>true,()=>{throw Error('Must not render');},root);
  assert.equal(state.groupEditId,undefined);
 }
});

test('FuelTrack heading provides a direct inline edit button outside the floating menu',()=>{
 assert.match(heading,/fuelTrackEditable\?'<button type="button" class="board-group-rename-trigger"/);
 assert.match(heading,/data-action="group-inline-edit"/);
 assert.match(heading,/aria-label="Edit name inline for /);
 assert.match(heading,/state\.edit&&state\.board\?\.board\?\.id===FUELTRACK_V3_ID/);
 assert.match(source,/FUELTRACK_V3_ID/);
 assert.match(fuelTrackApplicationSource,/FUELTRACK_V3_ID=WORK_MANAGEMENT_BOARD_IDS\.fueltrack/);
 assert.match(heading,/const displayTitle=title;/);
});
