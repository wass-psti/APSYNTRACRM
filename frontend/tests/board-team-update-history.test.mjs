import test from 'node:test';
import assert from 'node:assert/strict';
import {loadBoardUpdateHistory,loadBoardUpdateCounts} from '../board/collaboration/board-updates-history.js';
const board='11111111-1111-4111-8111-111111111111', item='22222222-2222-4222-8222-222222222222',author='33333333-3333-4333-8333-333333333333';
const row={boardId:board,itemId:item,id:'9007199254740993',body:'<script>test</script>',authorId:author,createdAt:'2026-12-12T00:00:00Z'};
const payload={boardId:board,itemId:item,canPost:true,hasMore:false,updates:[row]};
test('signed history passes full bigint and microsecond cursor without conversion',async()=>{
 const before={id:row.id,createdAt:'2026-12-12T00:00:00.123456+00:00'};
 const result=await loadBoardUpdateHistory({rpc:async(name,p)=>{
  assert.equal(name,'wm_board_item_updates_page_v1');
  assert.deepEqual(p,{p_board_id:board,p_item_id:item,p_before_at:before.createdAt,p_before_id:before.id});
  return {...payload,totalCount:'102'};
 }},board,item,before);
 assert.equal(result.totalCount,'102');assert.equal(result.paged,true);
});
test('batch returns exactly one authoritative string count for every requested item, including zero',async()=>{
 let calls=0;
 const result=await loadBoardUpdateCounts({rpc:async(name,args)=>{
  calls++;assert.equal(name,'wm_board_item_update_counts_v1');
  assert.deepEqual(args,{p_board_id:board,p_item_ids:[item,author]});
  return {boardId:board,counts:[{itemId:author,count:'0'},{itemId:item,count:'102'}]};
 }},board,[item,author]);
 assert.equal(calls,1);assert.equal(result.get(item),'102');assert.equal(result.get(author),'0');
});
test('batch rejects incomplete, foreign, duplicate, and malformed count receipts',async()=>{
 for(const counts of [[{itemId:item,count:'1'}],[{itemId:item,count:'1'},{itemId:item,count:'0'}],
  [{itemId:item,count:'1'},{itemId:author,count:0}],[{itemId:board,count:'1'},{itemId:author,count:'0'}]])
  await assert.rejects(loadBoardUpdateCounts({rpc:async()=>({boardId:board,counts})},board,[item,author]));
 await assert.rejects(loadBoardUpdateCounts({rpc:async()=>assert.fail('invalid batch called RPC')},board,[item,item]));
});
test('first page safely falls back to existing signed read while new RPC is absent, not historical pages',async()=>{
 let calls=0;
 const api={rpc:async(name)=>{calls++;if(name==='wm_board_item_updates_page_v1')throw Object.assign(Error('missing'),{code:'PGRST202'});return payload;}};
 const first=await loadBoardUpdateHistory(api,board,item);
 assert.equal(first.paged,false);assert.equal(calls,2);
 await assert.rejects(loadBoardUpdateHistory(api,board,item,row),/missing/);assert.equal(calls,3);
});
test('new history rejects cross-scope rows and invalid totals',async()=>{
 for(const raw of [{...payload,totalCount:'0'},{...payload,totalCount:'1',updates:[{...row,boardId:author}]},{...payload,totalCount:'2',updates:[row,row]},{...payload,totalCount:1}])
  await assert.rejects(loadBoardUpdateHistory({rpc:async()=>raw},board,item));
});

test('recency accompanies the same batch, rolling old response remains count-only',async()=>{
 const {loadBoardUpdateCountSnapshot}=await import('../board/collaboration/board-updates-history.js');
 let calls=0;
 const result=await loadBoardUpdateCountSnapshot({rpc:async()=>{calls++;return {boardId:board,counts:[{itemId:item,count:'2',latestCreatedAt:row.createdAt},{itemId:author,count:'0',latestCreatedAt:null}]};}},board,[item,author]);
 assert.equal(calls,1);assert.equal(result.counts.get(item),'2');assert.equal(result.latestCreatedAt.get(item),row.createdAt);assert.equal(result.latestCreatedAt.get(author),null);
 const old=await loadBoardUpdateCountSnapshot({rpc:async()=>({boardId:board,counts:[{itemId:item,count:'2'}]})},board,[item]);
 assert.equal(old.counts.get(item),'2');assert.equal(old.latestCreatedAt.size,0);
 for(const [count,latestCreatedAt] of [['0',row.createdAt],['2',null],['2','invalid'],['2',123]])
  await assert.rejects(loadBoardUpdateCountSnapshot({rpc:async()=>({boardId:board,counts:[{itemId:item,count,latestCreatedAt}]})},board,[item]));
});
test('recency uses elapsed UTC time, including the exact seven-day boundary',async()=>{
 const {readFile}=await import('node:fs/promises');
 const source=await readFile(new URL('../app.js',import.meta.url),'utf8');
 const start=source.indexOf('function boardUpdateIsRecent('),end=source.indexOf('function boardUpdateRecent(',start);
 const recent=Function(source.slice(start,end)+'return boardUpdateIsRecent;')();
 const now=Date.parse('2026-12-26T00:00:00Z');
 for(const timestamp of ['2026-12-19T00:00:00Z','2026-12-19T08:00:00+08:00','2026-12-25T23:59:59Z'])assert.equal(recent(timestamp,now),true);
 for(const timestamp of ['2026-12-18T23:59:59.999Z','2026-12-26T00:00:01Z',null,undefined,'invalid'])assert.equal(recent(timestamp,now),false);
});
