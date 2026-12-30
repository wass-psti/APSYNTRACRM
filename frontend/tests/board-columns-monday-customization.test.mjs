import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DomainApi} from '../data.js';
import {renderColumnMenu} from '../board/presentation/column-menu-monday.js';

const board='7d1e2f30-4a5b-4c6d-8e9f-0a1b2c3d4e5f';
const ada='a1a1a1a1-0000-4000-8000-000000000001';
const ben='b2b2b2b2-0000-4000-8000-000000000002';

function api(result){
 const calls=[];
 const domain=new DomainApi({});
 domain.rpc=async(name,args)=>{calls.push({name,args});if(result instanceof Error)throw result;return structuredClone(result);};
 return {domain,calls};
}

test('People lists every active employee through the signed roster read',async()=>{
 const {domain,calls}=api({contract:'apsyntra-board-people-v1',boardId:board,people:[
  {user_id:ada,display_name:'Ada Reyes',email:'ada@example.invalid',role:'owner',avatar_path:'a/ada.png'},
  {user_id:ben,display_name:'Ben Cruz',email:'ben@example.invalid',role:null,avatar_path:null},
  {user_id:'not-a-uuid',display_name:'Bad row'}]});
 const people=await domain.boardAssignablePeople(board);
 assert.deepEqual(calls,[{name:'wm_board_assignable_people',args:{p_board_id:board}}]);
 assert.deepEqual(people.map(p=>[p.display_name,p.role]),[['Ada Reyes','owner'],['Ben Cruz',null]]);
});

test('People falls back to invited members until the roster migration is applied',async()=>{
 const missing=Object.assign(new Error('Could not find the function public.wm_board_assignable_people'),{status:404});
 assert.equal(await api(missing).domain.boardAssignablePeople(board),null);
 await assert.rejects(api({contract:'other',boardId:board,people:[]}).domain.boardAssignablePeople(board),/could not be verified/);
});

test('the roster migration admits workspace employees and keeps viewing access required',()=>{
 const sql=readFileSync('supabase/migrations/20261224150000_board_people_all_employees.sql','utf8');
 assert.match(sql,/create or replace function public\.wm_board_assignable_people\(p_board_id uuid\)/);
 assert.match(sql,/work_board_access\(p_board_id, 'view'\)/);
 assert.match(sql,/revoke all on function public\.wm_board_assignable_people\(uuid\) from anon/i);
 assert.match(sql,/Assignee must be an active employee of this workspace/);
 const manifest=JSON.parse(readFileSync('supabase/migration-source-manifest.json','utf8'));
 assert.ok(JSON.stringify(manifest).includes('20261224150000'));
});

test('the column menu follows monday.com: grouped flyouts, then Rename, Hide and Delete',()=>{
 const can={duplicate:true,addRight:true,changeType:true,rename:true,hide:true,sort:true,delete:true};
 const html=renderColumnMenu({key:'col:n',name:'Numbers',type:'number',types:[{type:'status',label:'Status'},{type:'dropdown',label:'Dropdown'},{type:'text',label:'Text'}],can,
  settings:[['board-column-manage','Column settings','settings']],storedValues:0});
 const order=['data-mb145-sub="settings"','data-mb145-sub="sort"','data-mb145-sub="duplicate"','data-mb145-sub="add-right"',
  'data-mb145-sub="change-type"','board-column-rename','board-column-hide','board-column-delete-custom'];
 const at=order.map(mark=>html.indexOf(mark));
 assert.ok(at.every(i=>i>=0),'every menu entry is rendered');
 assert.deepEqual([...at].sort((a,b)=>a-b),at,'entries keep monday.com order');
 assert.match(html,/data-action="board-column-add-right-type"[^>]*data-type="status"/);
 assert.match(html,/data-action="board-column-sort"[^>]*data-direction="desc"/);
});

test('the column menu has the reference sections, Column extensions included',()=>{
 const can={filter:true,sort:true,collapse:true,groupBy:true,duplicate:true,addRight:true,changeType:true,changeTypeReady:false,rename:true,hide:true,delete:true};
 const html=renderColumnMenu({key:'col:s',name:'Status',type:'status',types:[{type:'text',label:'Text'}],can,
  settings:[['column-status-configure','Customize Status column']],extensions:[['board-column-set-width','Set width']]});
 const main=html.slice(0,html.indexOf('<section'));
 assert.equal(main.split('<hr>').length,5,'five sections');
 assert.match(main,/data-mb145-sub="extensions"[\s\S]*Column extensions[\s\S]*mb145-badge">New</);
 assert.match(main,/data-mb145-sub="change-type" disabled/);
 assert.doesNotMatch(html,/data-mb145-panel="change-type"/);
 assert.match(html,/data-mb145-panel="extensions"[\s\S]*board-column-set-width/);
});

test('a populated column cannot change type, and a read-only viewer gets no edit entries',()=>{
 const html=renderColumnMenu({key:'col:n',name:'Numbers',type:'number',types:[{type:'status',label:'Status'},{type:'text',label:'Text'}],
  can:{duplicate:true,addRight:true,changeType:true,rename:true,hide:true,sort:true,delete:true},settings:[],storedValues:3});
 const panel=html.slice(html.indexOf('data-mb145-panel="change-type"'));
 assert.match(panel,/<button[^>]*data-action="board-column-change-type"[^>]*disabled/);
 const viewer=renderColumnMenu({key:'col:n',name:'Numbers',type:'number',types:[{type:'text',label:'Text'}],can:{hide:true},settings:[],storedValues:0});
 for(const action of ['board-column-rename','board-column-delete-custom','board-column-duplicate','board-column-change-type'])
  assert.ok(!viewer.includes(action),action+' is hidden from viewers');
});

test('Status and Dropdown labels reorder by drag or keyboard, and picks save without blocking the popover',()=>{
 const popup=readFileSync('frontend/board/presentation/essential-popup.js','utf8');
 assert.match(popup,/export function attachRowReorder\(container, \{onReorder\}\)/);
 assert.match(popup,/ArrowUp/);
 assert.match(readFileSync('frontend/board/presentation/status-picker.js','utf8'),/attachRowReorder\(/);
 assert.match(readFileSync('frontend/board/presentation/essential-pickers.js','utf8'),/attachRowReorder\(/);
 const app=readFileSync('frontend/app.js','utf8');
 assert.match(app,/function queueEssentialCell\(/);
 assert.match(app,/reanchorOpenPicker\(/);
 assert.ok(!app.includes('function saveEssentialCell('),'the blocking per-pick save path is gone');
});
