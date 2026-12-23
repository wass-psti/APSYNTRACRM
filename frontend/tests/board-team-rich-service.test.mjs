import test from 'node:test';
import assert from 'node:assert/strict';
import {loadBoardUpdateRichHistory,postBoardUpdateRich,toggleBoardUpdateChecklist} from '../board/collaboration/board-updates-rich.js';
const boardId='11111111-1111-4111-8111-111111111111',itemId='22222222-2222-4222-8222-222222222222',authorId='33333333-3333-4333-8333-333333333333';
const body='Review',id='9007199254740993',createdAt='2026-12-01T00:00:00.000001Z';
const richContent={version:1,document:{type:'doc',content:[{type:'taskList',content:[{type:'taskItem',attrs:{checked:false},content:[{type:'paragraph',content:[{type:'text',text:body}]}]}]}]}};
const row={boardId,itemId,id,body,authorId,createdAt,updatedAt:createdAt,richContent};
const payload={boardId,itemId,richEnabled:true,canPost:true,hasMore:false,totalCount:'1',updates:[row]};
test('signed rich history preserves bigint and cursor, one request',async()=>{
 let calls=0;
 const result=await loadBoardUpdateRichHistory({rpc:async(name,args)=>{calls++;assert.equal(name,'wm_board_item_updates_page_v2');assert.equal(args.p_before_id,id);assert.equal(args.p_before_at,createdAt);return payload;}},boardId,itemId,row);
 assert.equal(calls,1);assert.deepEqual(result.updates[0].richContent,richContent);
});
test('rolling first-page fallback does not swallow access denial',async()=>{
 let calls=0;
 const result=await loadBoardUpdateRichHistory({rpc:async(name)=>{calls++;if(name==='wm_board_item_updates_page_v2')throw Object.assign(Error('missing'),{code:'PGRST202'});return {...payload,updates:[{...row,richContent:undefined}]};}},boardId,itemId);
 assert.equal(calls,2);assert.equal(result.richEnabled,false);
 await assert.rejects(loadBoardUpdateRichHistory({rpc:async()=>{throw Object.assign(Error('denied'),{status:403});}},boardId,itemId),/denied/);
});
test('formatted post uses one signed write and requires equivalent receipt',async()=>{
 let writes=0;
 const draft={...richContent,plainText:body};
 const result=await postBoardUpdateRich({rpc:async(name,args,options)=>{writes++;assert.equal(name,'wm_board_item_rich_update_post_v1');assert.equal(options.retryUnauthorized,false);assert.equal(args.p_body,body);return {...row,richContent:{document:richContent.document,version:1}};}},boardId,itemId,draft);
 assert.equal(writes,1);assert.equal(result.id,id);
 await assert.rejects(postBoardUpdateRich({rpc:async()=>({...row,body:'other'})},boardId,itemId,draft));
});
test('checklist CAS writes only one matching checked value, never trusts changed text or author',async()=>{
 const changed=structuredClone(richContent);changed.document.content[0].content[0].attrs.checked=true;
 const persisted=await toggleBoardUpdateChecklist({rpc:async(name,args,options)=>{
  assert.equal(name,'wm_board_item_update_checklist_v1');assert.equal(args.p_expected_updated_at,createdAt);assert.deepEqual(args.p_path,[0,0]);
  assert.equal(options.retryUnauthorized,false);return {...row,richContent:changed,updatedAt:'2026-12-01T01:00:00Z'};
 }},boardId,itemId,row,[0,0],true);
 assert.deepEqual(persisted.richContent,changed);
 assert.equal(richContent.document.content[0].content[0].attrs.checked,false);
 await assert.rejects(toggleBoardUpdateChecklist({rpc:async()=>({...row,body:'forged',richContent:changed})},boardId,itemId,row,[0,0],true));
 await assert.rejects(toggleBoardUpdateChecklist({rpc:async()=>assert.fail('invalid path issued a write')},boardId,itemId,row,[0,8],true));
});
