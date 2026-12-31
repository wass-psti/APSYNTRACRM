import test from 'node:test';
import assert from 'node:assert/strict';
import {loadBoardUpdateSocialHistory,loadBoardUpdateThread,postBoardUpdateReply,setBoardUpdateReaction,markBoardUpdatesSeen} from '../board/collaboration/board-updates-social.js';
const boardId='11111111-1111-4111-8111-111111111111',itemId='22222222-2222-4222-8222-222222222222',authorId='33333333-3333-4333-8333-333333333333',request='44444444-4444-4444-8444-444444444444',replyId='55555555-5555-4555-8555-555555555555',updateId='9007199254740993',createdAt='2026-12-23T00:00:00Z';
const social={replyCount:1,reactions:{like:2},myReaction:'like',seenCount:2,seenByMe:true};
const row={boardId,itemId,id:updateId,authorId,body:'Proof',createdAt,updatedAt:createdAt,richContent:null,attachments:[],social};
const reply={id:replyId,authorId,body:'A reply',createdAt};
test('one scoped signed history page includes social counts without per-update reads',async()=>{
 let calls=0;
 const result=await loadBoardUpdateSocialHistory({rpc:async(name)=>{calls++;assert.equal(name,'wm_board_item_updates_page_v4');return {boardId,itemId,richEnabled:true,attachmentsEnabled:true,socialEnabled:true,canPost:true,hasMore:false,totalCount:'1',updates:[row]};}},boardId,itemId);
 assert.equal(calls,1);assert.deepEqual(result.updates[0].social,social);
});
test('fallback only when newer endpoint unavailable, not on access denial',async()=>{
 const names=[];
 const result=await loadBoardUpdateSocialHistory({rpc:async(name)=>{names.push(name);if(names.length===1)throw Object.assign(Error(),{code:'PGRST202'});return {boardId,itemId,richEnabled:true,attachmentsEnabled:true,canPost:false,hasMore:false,totalCount:'1',updates:[row]};}},boardId,itemId);
 assert.deepEqual(names,['wm_board_item_updates_page_v4','wm_board_item_updates_page_v3']);assert.equal(result.socialEnabled,false);
 await assert.rejects(loadBoardUpdateSocialHistory({rpc:async()=>{throw Object.assign(Error(),{status:403});}},boardId,itemId),e=>e.status===403);
});
test('thread page and stable reply request require exact actor, thread and body',async()=>{
 const page=await loadBoardUpdateThread({rpc:async(name,args)=>{assert.equal(name,'wm_board_update_thread_page_v1');assert.equal(args.p_update_id,updateId);return {boardId,itemId,updateId,replies:[reply],hasMore:false,social};}},boardId,itemId,updateId);
 assert.deepEqual(page.replies,[reply]);
 const api={rpc:async(name,args,options)=>{assert.equal(name,'wm_board_update_reply_post_v1');assert.equal(args.p_request_id,request);assert.equal(options.retryUnauthorized,false);return {boardId,itemId,updateId,reply,social};}};
 assert.deepEqual((await postBoardUpdateReply(api,boardId,itemId,updateId,request,'A reply',authorId)).reply,reply);
 await assert.rejects(postBoardUpdateReply(api,boardId,itemId,updateId,request,'Other',authorId));
});
test('reaction desired state and one seen batch are scoped, idempotent receipts',async()=>{
 let writes=0;
 const result=await setBoardUpdateReaction({rpc:async(name,args,opts)=>{writes++;assert.equal(name,'wm_board_update_reaction_set_v1');assert.equal(opts.retryUnauthorized,false);assert.equal(args.p_reaction,'like');return {boardId,itemId,updateId,social};}},boardId,itemId,updateId,'like');
 assert.equal(writes,1);assert.equal(result.myReaction,'like');
 const seen=await markBoardUpdatesSeen({rpc:async(name,args,opts)=>{assert.equal(name,'wm_board_update_seen_batch_v2');assert.ok(['desktop','mobile','tablet'].includes(args.p_device));assert.deepEqual(args.p_update_ids,[updateId,'2']);assert.equal(opts.retryUnauthorized,false);return {boardId,itemId,updates:[{id:'2',social},{id:updateId,social}]};}},boardId,itemId,[updateId,'2']);
 assert.equal(seen.length,2);
 await assert.rejects(markBoardUpdatesSeen({rpc:async()=>({boardId,itemId,updates:[{id:'99',social}]})},boardId,itemId,[updateId]));
});
