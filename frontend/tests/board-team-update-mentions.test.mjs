import test from 'node:test';import assert from 'node:assert/strict';
import {findBoardMentionPeople,postBoardMentionUpdate,postBoardMentionReply,loadBoardMentionTarget,loadBoardMentionHistory} from '../board/collaboration/board-update-mentions.js';
const boardId='11111111-1111-4111-8111-111111111111',itemId='22222222-2222-4222-8222-222222222222',actor='33333333-3333-4333-8333-333333333333',recipient='44444444-4444-4444-8444-444444444444',request='55555555-5555-4555-8555-555555555555',replyId='66666666-6666-4666-8666-666666666666',createdAt='2026-12-23T00:00:00Z';
const mentions=[{id:recipient,label:'Recipient'}],social={replyCount:1,reactions:{},myReaction:null,seenCount:0,seenByMe:false};
const row={boardId,itemId,id:'1',authorId:actor,createdAt,updatedAt:createdAt,body:'Explicit mention',richContent:null,attachments:[],mentions,social};
test('mentions pick only signed identities and no duplicate selection',async()=>{
 assert.deepEqual(await findBoardMentionPeople({rpc:async(name,args)=>{assert.equal(name,'wm_board_update_mention_directory_v1');assert.equal(args.p_query,'Rec');return {boardId,itemId,people:mentions};}},boardId,itemId,'Rec'),mentions);
 await assert.rejects(findBoardMentionPeople({rpc:async()=>({boardId,itemId,people:[...mentions,...mentions]})},boardId,itemId,''));
});
test('one stable signed root mention and exact recipient receipt',async()=>{
 let writes=0;
 const result=await postBoardMentionUpdate({rpc:async(name,args,opts)=>{writes++;assert.equal(name,'wm_board_update_post_mentions_v1');assert.equal(args.p_request_id,request);assert.deepEqual(args.p_recipients,[recipient]);assert.equal(opts.retryUnauthorized,false);return row;}},boardId,itemId,request,'Explicit mention',null,[],[recipient],actor);
 assert.equal(writes,1);assert.deepEqual(result.mentions,mentions);
 await assert.rejects(postBoardMentionUpdate({rpc:async()=>({...row,mentions:[]})},boardId,itemId,request,'Explicit mention',null,[],[recipient],actor));
});
test('reply mention belongs to exact parent and same actor, and target can resolve older history',async()=>{
 const reply={id:replyId,authorId:actor,body:'Reply',createdAt,mentions};
 const r=await postBoardMentionReply({rpc:async(name,args)=>{assert.equal(name,'wm_board_update_reply_mentions_v1');assert.equal(args.p_update_id,'1');return {boardId,itemId,updateId:'1',reply,social};}},boardId,itemId,'1',request,'Reply',[recipient],actor);
 assert.deepEqual(r.reply.mentions,mentions);
 const target=await loadBoardMentionTarget({rpc:async(name,args)=>{if(name==='wm_board_update_mention_target_v2')throw Object.assign(Error('rolling rich replies'),{code:'PGRST202'});assert.equal(name,'wm_board_update_mention_target_v1');assert.equal(args.p_notification_id,request);return {...row,focusReply:reply};}},boardId,itemId,'1',request);
 assert.equal(target.focusReply.id,replyId);
});
test('mentions integrated into one signed paginated history read',async()=>{
 const r=await loadBoardMentionHistory({rpc:async(name)=>{assert.equal(name,'wm_board_item_updates_page_v5');return {boardId,itemId,richEnabled:true,attachmentsEnabled:true,socialEnabled:true,mentionsEnabled:true,canPost:true,hasMore:false,totalCount:'1',updates:[row]};}},boardId,itemId);
 assert.equal(r.mentionsEnabled,true);assert.deepEqual(r.updates[0].mentions,mentions);
});
