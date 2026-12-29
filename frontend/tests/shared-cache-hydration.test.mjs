import test from 'node:test';
import assert from 'node:assert/strict';
import {DomainApi,BOARD_ITEM_PAGE_SIZE} from '../data.js';

const id=(n,prefix='10000000')=>prefix+'-0000-4000-8000-'+String(n).padStart(12,'0');
const user=id(1),workspace=id(2),board=id(3),group=id(4),column=id(5);
const scope={userId:user,workspaceId:workspace,maxAgeMs:60000};
const reads=[
 'timetracker_auto_clockout_snapshot',
 'timetracker_employee_department_for_clock',
 'timetracker_late_policy_snapshot',
];
function boardFixture({waitFirst,waitSecond}={}){
 const calls=[];
 const items=Array.from({length:441},(_,i)=>({
  id:id(i+1,'20000000'),board_id:board,group_id:group,position:i,
  title:'Row '+i,archived_at:i===0?'2026-01-01T00:00:00Z':null,
 }));
 const values=items.map(row=>({item_id:row.id,column_id:column,value:{text:row.title}}));
 const counts={total_count:441,active_count:440,archived_count:1,groups:[
  {group_id:group,total_count:441,active_count:440,archived_count:1}
 ]};
 const shell={board:{id:board,workspace_id:workspace},groups:[{id:group}],
  members:[{user_id:user}],columns:[{id:column,name:'Name'}]};
 const auth={userId:user,accessToken:'session-a',isSignedIn:true,
  authorized:async(path,options)=>{
   const name=path.split('/').at(-1);
   calls.push({name,options});
   if(name==='wm_get_board_shell'){
    await waitFirst?.();
    return structuredClone(shell);
   }
   if(name==='wm_get_board_items_page'){
    const start=(options.body.p_after_position??-1)+1;
    if(start===200)await waitSecond?.();
    const rows=items.slice(start,start+BOARD_ITEM_PAGE_SIZE);
    const hasMore=start+rows.length<items.length;
    return structuredClone({items:rows,values:values.slice(start,start+rows.length),
     has_more:hasMore,next_cursor:hasMore?{position:rows.at(-1).position,id:rows.at(-1).id}:null,
     ...(start===0?{counts}:{})});
   }
   return {ok:true};
  }};
 return {api:new DomainApi(auth),auth,calls,items,values};
}

test('three verified clock reads keep unrelated Boards warm, coalesce only overlap, and still honor fresh reads',async()=>{
 const {api,calls}=boardFixture();
 await api.boardCached(board,scope);
 for(let i=0;i<20;i++){
  for(const name of reads)await api.rpc(name,{p_board_id:board});
  await api.boardCached(board,scope);
 }
 assert.equal(calls.filter(call=>reads.includes(call.name)).length,60);
 assert.equal(calls.filter(call=>call.name==='wm_get_board_shell').length,1);
 assert.equal(api.contextReadGeneration,0);
 assert.equal(api.boardReadGeneration,0);
 for(const name of reads){
  let before=calls.length;
  await Promise.all(Array.from({length:10},()=>api.rpc(name,{p_board_id:board})));
  assert.equal(calls.length-before,1);
  before=calls.length;
  await Promise.all(Array.from({length:3},()=>api.rpc(name,{p_board_id:board},{freshRead:true})));
  assert.equal(calls.length-before,3);
 }
 assert.ok(calls.filter(call=>reads.includes(call.name)).every(call=>
  call.options.requestKind==='read'&&call.options.preflightCacheEligible&&call.options.retryableRead));
});

test('native shell projection omits cached rows, preserves counts, and leaves the full cache detached',async()=>{
 const {api,calls}=boardFixture();
 const hydrated=await api.boardCachedThrough(board,scope,{itemCount:Infinity});
 const shell=await api.boardCached(board,{...scope,includeItems:false});
 assert.deepEqual(shell.items,[]);
 assert.deepEqual(shell.values,[]);
 assert.deepEqual(shell.pagination,{
  page_size:200,has_more:false,next_cursor:null,loaded_count:0,loaded:false,
  total_count:441,active_count:440,archived_count:1,
  group_counts:[{group_id:group,total_count:441,active_count:440,archived_count:1}],
  loaded_active_count:0,loaded_archived_count:0,remaining_count:441
 });
 assert.deepEqual(shell.board,hydrated.board);
 assert.deepEqual(shell.groups,hydrated.groups);
 assert.deepEqual(shell.columns,hydrated.columns);
 assert.deepEqual(shell.members,hydrated.members);
 shell.groups[0].item_count=111;
 shell.columns[0].name='Edited';
 shell.pagination.group_counts[0].total_count=0;
 hydrated.items[0].title='Edited';
 hydrated.values[0].value.text='Edited';
 const again=await api.boardCached(board,scope);
 assert.equal(again.groups[0].item_count,440);
 assert.equal(again.columns[0].name,'Name');
 assert.equal(again.pagination.group_counts[0].total_count,441);
 assert.equal(again.items[0].title,'Row 0');
 assert.equal(again.values[0].value.text,'Row 0');
 assert.equal(calls.length,4,'one shell and three pages only');
});

test('shell opening during signed full-load overlap shares the pending fetch but receives no rows',async()=>{
 let open;const gate=new Promise(resolve=>{open=resolve;});
 const {api,calls}=boardFixture({waitFirst:()=>gate});
 const full=api.boardCached(board,scope);
 const shell=api.boardCached(board,{...scope,includeItems:false});
 open();
 const [fullResult,shellResult]=await Promise.all([full,shell]);
 assert.equal(fullResult.items.length,200);
 assert.equal(shellResult.items.length,0);
 assert.equal(shellResult.values.length,0);
 assert.equal(shellResult.pagination.loaded,false);
 assert.equal(shellResult.pagination.total_count,441);
 assert.equal(fullResult.pagination.has_more,true);
 assert.equal(calls.length,2);
});

test('private continuation hydration returns the exact data with one detached final clone',async()=>{
 const {api,calls,items,values}=boardFixture();
 const real=globalThis.structuredClone;
 let largeCopies=0;
 globalThis.structuredClone=value=>{
  if(value?.board?.id===board&&value.items?.length)largeCopies++;
  return real(value);
 };
 try{
  const result=await api.boardCachedThrough(board,scope,{itemCount:Infinity});
  assert.deepEqual(result.items,items);
  assert.deepEqual(result.values,values);
  assert.equal(largeCopies,1);
  assert.equal(calls.length,4);
 }finally{globalThis.structuredClone=real;}
});

test('concurrent hydration and page readers receive independent copies and share continuation reads',async()=>{
 let open;const gate=new Promise(resolve=>{open=resolve;});
 const {api,calls}=boardFixture({waitSecond:()=>gate});
 await api.boardCached(board,scope);
 const full=api.boardCachedThrough(board,scope,{itemCount:Infinity});
 const partial=api.boardNextPage(board,scope);
 await new Promise(resolve=>setImmediate(resolve));
 open();
 const [all,some]=await Promise.all([full,partial]);
 assert.equal(all.items.length,441);
 assert.equal(some.items.length,400);
 assert.equal(calls.length,4);
 some.values[0].value.text='Externally edited';
 assert.equal(all.values[0].value.text,'Row 0');
 assert.equal((await api.boardCached(board,scope)).values[0].value.text,'Row 0');
});

test('through hydration aborts when the original signed session changes during continuation',async()=>{
 let open;const gate=new Promise(resolve=>{open=resolve;});
 const {api,auth}=boardFixture({waitSecond:()=>gate});
 await api.boardCached(board,scope);
 const full=api.boardCachedThrough(board,scope,{itemCount:Infinity});
 await new Promise(resolve=>setImmediate(resolve));
 auth.accessToken='session-b';
 open();
 await assert.rejects(()=>full,error=>error.code==='BOARD_PAGE_INVALIDATED');
 const fresh=await api.boardCached(board,scope);
 assert.equal(fresh.items.length,200);
});

test('through hydration cannot commit after the old Board entry is invalidated and replaced',async()=>{
 let open;const gate=new Promise(resolve=>{open=resolve;});
 const {api}=boardFixture({waitSecond:()=>gate});
 await api.boardCached(board,scope);
 const full=api.boardCachedThrough(board,scope,{itemCount:Infinity});
 await new Promise(resolve=>setImmediate(resolve));
 api.invalidateBoardCache(board);
 const replacement=await api.boardCached(board,scope);
 open();
 await assert.rejects(()=>full,error=>error.code==='BOARD_PAGE_INVALIDATED');
 assert.equal(replacement.items.length,200);
 assert.equal((await api.boardCached(board,scope)).items.length,200);
});

test('verified native application reads preserve independent transport and unrelated signed caches',async()=>{
 const names=['tl03_quotation_configuration','project_leads_context_v1','project_leads_configuration_v1',
  'project_leads_registry_filtered_v1',
  'intracom_directory_v1','mrh_native_ordinary_page','chatroom_read_reactions_v1',
  'chatroom_read_polls_v1','chatroom_list_mentions_v1'];
 const {api,calls}=boardFixture();
 await api.boardCached(board,scope);
 for(const name of names){
  const before=calls.length;
  const args={p_workspace_id:workspace,p_board_id:board};
  // These are intentionally not moved into BOARD_READ_RPC: identical fresh
  // reads must remain independent, without a read retry or transport change.
  await Promise.all([api.rpc(name,args),api.rpc(name,args)]);
  assert.equal(calls.length-before,2);
  assert.ok(calls.slice(before).every(call=>call.name===name&&
   call.options.requestKind==='unknown'&&call.options.preflightCacheEligible===false&&
   call.options.retryableRead===false&&call.options.method==='POST'));
  assert.deepEqual(calls[before].options.body,args);
  await api.boardCached(board,scope);
 }
 assert.equal(calls.filter(call=>call.name==='wm_get_board_shell').length,1);
 assert.equal(api.contextReadGeneration,0);
 assert.equal(api.boardReadGeneration,0);
});
