import test from 'node:test';
import assert from 'node:assert/strict';
import {loadManagedUpdateHistory,loadManagedUpdateTarget,manageBoardUpdate,boardUpdateLinkHash} from '../board/collaboration/board-update-management.js';
import {parseBoardUpdateLink} from '../board/collaboration/board-update-link.js';
const boardId='11111111-1111-4111-8111-111111111111',itemId='22222222-2222-4222-8222-222222222222',actor='33333333-3333-4333-8333-333333333333';
const createdAt='2026-12-23T00:00:00.123456Z';
const management={pinned:false,bookmarked:false,canEdit:true,canDelete:true,canPin:true};
const social={replyCount:0,reactions:{},myReaction:null,seenCount:0,seenByMe:false};
const row={boardId,itemId,id:'9007199254740993',authorId:actor,createdAt,updatedAt:createdAt,body:'Original',richContent:null,attachments:[],mentions:[],social,management};
const page={boardId,itemId,richEnabled:true,attachmentsEnabled:true,socialEnabled:true,mentionsEnabled:true,managementEnabled:true,canPost:true,hasMore:false,totalCount:'2',savedOnly:false,updates:[row],pinnedUpdate:null};
test('history and older pin in one signed response, no pagination cursor mutation',async()=>{
 let n=0;const old={...row,id:'1',management:{...management,pinned:true}};
 const result=await loadManagedUpdateHistory({rpc:async(name,args)=>{n++;assert.equal(name,'wm_board_item_updates_page_v6');assert.equal(args.p_saved_only,false);return {...page,pinnedUpdate:old};}},boardId,itemId);
 assert.equal(n,1);assert.equal(result.pinnedUpdate.id,'1');assert.equal(result.updates[0].id,row.id);assert.equal(result.totalCount,'2');
 await assert.rejects(loadManagedUpdateHistory({rpc:async()=>({...page,pinnedUpdate:row})},boardId,itemId));
});
test('bookmarks are explicitly requested and validated; no fallback on denial',async()=>{
 const saved={...row,management:{...management,bookmarked:true}};
 assert.equal((await loadManagedUpdateHistory({rpc:async(name,args)=>{assert.equal(args.p_saved_only,true);return {...page,savedOnly:true,updates:[saved]};}},boardId,itemId,null,true)).updates[0].management.bookmarked,true);
 await assert.rejects(loadManagedUpdateHistory({rpc:async()=>({...page,savedOnly:true})},boardId,itemId,null,true));
 let n=0;await assert.rejects(loadManagedUpdateHistory({rpc:async()=>{n++;throw Object.assign(Error('Denied'),{status:403});}},boardId,itemId));assert.equal(n,1);
});
test('rolling M4 fallback preserves signed M3 history',async()=>{
 let n=0;const result=await loadManagedUpdateHistory({rpc:async name=>{n++;if(name==='wm_board_item_updates_page_v6')throw Object.assign(Error('missing'),{code:'PGRST202'});assert.equal(name,'wm_board_item_updates_page_v5');return page;}},boardId,itemId);
 assert.equal(n,2);assert.equal(result.managementEnabled,false);assert.equal(result.updates[0].id,row.id);
});
test('edit sends exact version and validates receipt without transport retry',async()=>{
 let n=0;const edited=await manageBoardUpdate({rpc:async(name,args,opts)=>{n++;assert.equal(name,'wm_board_update_manage_v1');assert.equal(args.p_expected_updated_at,createdAt);assert.equal(args.p_action,'edit');assert.equal(opts.retryUnauthorized,false);return {...row,body:args.p_body};}},boardId,itemId,row,'edit',{body:' Revised '});
 assert.equal(n,1);assert.equal(edited.body,'Revised');
 await assert.rejects(manageBoardUpdate({rpc:async()=>row},boardId,itemId,row,'edit',{body:'Revised'}));
});
test('desired pin and bookmark states and scoped delete receipt',async()=>{
 for(const action of ['pin','bookmark']){
  const key=action==='pin'?'pinned':'bookmarked';
  const result=await manageBoardUpdate({rpc:async(name,args)=>{assert.equal(args.p_desired,true);return {...row,management:{...management,[key]:true}};}},boardId,itemId,row,action,{desired:true});
  assert.equal(result.management[key],true);
  await assert.rejects(manageBoardUpdate({rpc:async()=>row},boardId,itemId,row,action,{desired:true}));
 }
 assert.deepEqual(await manageBoardUpdate({rpc:async()=>({boardId,itemId,id:row.id,deleted:true})},boardId,itemId,row,'delete'),{id:row.id,deleted:true});
 await assert.rejects(manageBoardUpdate({rpc:async()=>({boardId,itemId:actor,id:row.id,deleted:true})},boardId,itemId,row,'delete'));
});
test('share link encodes exact bigint identity and never grants access',async()=>{
 const hash=boardUpdateLinkHash(boardId,itemId,row.id);
 assert.deepEqual(parseBoardUpdateLink(hash),{boardId,itemId,updateId:row.id});
 for(const malformed of [hash+'&update=1',hash.replace('items?','native?'),hash.replace(row.id,'-1'),hash.replace(itemId,'not-a-uuid')])assert.equal(parseBoardUpdateLink(malformed),null);
 assert.equal((await loadManagedUpdateTarget({rpc:async(name,args)=>{assert.equal(name,'wm_board_update_target_v1');assert.equal(args.p_update_id,row.id);return row;}},boardId,itemId,row.id)).id,row.id);
 await assert.rejects(loadManagedUpdateTarget({rpc:async()=>({...row,id:'1'})},boardId,itemId,row.id));
});
