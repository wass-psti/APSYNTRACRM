import test from 'node:test';
import assert from 'node:assert/strict';
import {postRichReply,loadRichReplyThread,findReplyMentionChoices} from '../board/collaboration/board-update-replies.js';
const boardId='11111111-1111-4111-8111-111111111111',itemId='22222222-2222-4222-8222-222222222222',actor='33333333-3333-4333-8333-333333333333',person='44444444-4444-4444-8444-444444444444',team='55555555-5555-4555-8555-555555555555',request='66666666-6666-4666-8666-666666666666',replyId='77777777-7777-4777-8777-777777777777',fileId='88888888-8888-4888-8888-888888888888';
const draft={version:1,plainText:'Bold reply',document:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Bold reply',marks:[{type:'bold'}]}]}]}};
const file={storagePath:boardId+'/'+itemId+'/update-'+request+'-'+fileId,fileName:'proof.png',mimeType:'image/png',sizeBytes:12,sha256:'a'.repeat(64)};
const reply={id:replyId,authorId:actor,body:draft.plainText,createdAt:'2026-12-24T00:00:00Z',richContent:{version:1,document:draft.document},attachments:[{...file,id:fileId}],mentions:[{id:person,label:'Board member'}],teams:[{id:team,label:'Operations'}]};
const social={replyCount:1,reactions:{},myReaction:null,seenCount:0,seenByMe:false};
const receipt={boardId,itemId,updateId:'1',reply,social};
test('rich reply is a single signed write with exact file, formatting and team identity',async()=>{
 let writes=0;
 const api={rpc:async(name,args,opts)=>{writes++;assert.equal(name,'wm_board_update_reply_rich_v1');assert.equal(args.p_request_id,request);assert.deepEqual(args.p_teams,[team]);assert.deepEqual(args.p_files,[file]);assert.equal(opts.retryUnauthorized,false);return receipt;}};
 assert.deepEqual((await postRichReply(api,boardId,itemId,'1',request,'',draft,[file],[person],[team],actor)).reply,reply);assert.equal(writes,1);
});
test('mismatched rich, attachment, team or author receipt is rejected',async()=>{
 for(const changed of [{richContent:null},{attachments:[]},{teams:[]},{authorId:person}])
  await assert.rejects(postRichReply({rpc:async()=>({...receipt,reply:{...reply,...changed}})},boardId,itemId,'1',request,'',draft,[file],[person],[team],actor));
});
test('thread page is one scoped read and preserves the rich reply',async()=>{
 const result=await loadRichReplyThread({rpc:async(name)=>{assert.equal(name,'wm_board_update_thread_page_v3');return {...receipt,replies:[reply],richRepliesEnabled:true,hasMore:false};}},boardId,itemId,'1');
 assert.equal(result.richRepliesEnabled,true);assert.deepEqual(result.replies,[reply]);
});
test('team choices are explicit signed identity selections',async()=>{
 const result=await findReplyMentionChoices({rpc:async()=>({boardId,itemId,people:[{id:person,label:'Member'}],teams:[{id:team,label:'Operations'}]})},boardId,itemId,'');
 assert.deepEqual(result.map(x=>x.kind),['person','team']);
});
