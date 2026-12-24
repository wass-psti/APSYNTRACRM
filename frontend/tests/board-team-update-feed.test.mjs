import test from 'node:test';
import assert from 'node:assert/strict';
import {loadInteractiveFeed,setFeedSubscription,markFeedAllRead,feedRowActions,setItemFeedSubscription} from '../board/collaboration/board-update-feed.js';
const ws='11111111-1111-4111-8111-111111111111',actor='22222222-2222-4222-8222-222222222222',board='33333333-3333-4333-8333-333333333333',item='44444444-4444-4444-8444-444444444444';
const instant='2026-12-24T08:00:00Z',social={replyCount:0,reactions:{},myReaction:null,seenCount:0,seenByMe:false};
const row={id:'9007199254740993',boardId:board,itemId:item,boardName:'Board',itemTitle:'Item',authorId:actor,authorName:'Actor',body:'Update',createdAt:instant,updatedAt:instant,richContent:null,attachments:[],mentions:[],social,read:false,mentioned:false,bookmarked:false,canPost:true};
const raw={workspaceId:ws,userId:actor,filter:'all',boardId:null,items:[row],hasMore:false,unreadCount:'52',filterUnreadCount:'52',cutoffAt:instant,cutoffId:row.id,boardAuthors:{[board]:{[actor]:'Actor'}},boards:[{id:board,name:'Board',subscribed:true,unreadCount:'52'}]};
test('one signed page includes exact counts, scoped social state, rich content and metadata',async()=>{
 let calls=0;const page=await loadInteractiveFeed({rpc:async(name,args)=>{calls++;assert.equal(name,'wm_board_update_feed_v2');assert.equal(args.p_before_id,row.id);return raw;}},ws,actor,'all',row);
 assert.equal(calls,1);assert.equal(page.unreadCount,'52');assert.equal(page.items[0].id,row.id);assert.deepEqual(page.items[0].social,social);
 for(const altered of [{...raw,userId:board},{...raw,items:[row,row]},{...raw,unreadCount:'51'},{...raw,items:[{...row,boardId:actor}]}])await assert.rejects(loadInteractiveFeed({rpc:async()=>altered},ws,actor));
});
test('read/write receipts preserve scope and explicit desired state',async()=>{
 assert.equal(await setFeedSubscription({rpc:async(name,args,options)=>{assert.equal(name,'wm_board_feed_subscription_v1');assert.equal(options.retryUnauthorized,false);return {workspaceId:ws,userId:actor,boardId:board,subscribed:args.p_subscribed};}},ws,actor,board,false),false);
 assert.equal(await markFeedAllRead({rpc:async(name,args,options)=>{assert.equal(name,'wm_board_feed_mark_all_v1');assert.equal(args.p_cutoff_id,row.id);assert.equal(args.p_cutoff_at,instant);assert.equal(options.retryUnauthorized,false);return {workspaceId:ws,userId:actor,filter:'all',boardId:board,markedCount:'52'};}},ws,actor,'all',board,raw),'52');
 await assert.rejects(markFeedAllRead({rpc:async()=>({workspaceId:ws,userId:board,filter:'all',boardId:board,markedCount:'52'})},ws,actor,'all',board,raw));
});
test('constructing card actions makes zero network requests; scoped viewer cannot write',async()=>{
 let calls=0;const api={rpc:async()=>{calls++;throw Error('Unexpected RPC');}};const actions=feedRowActions(api,{userId:actor}, {...row,canPost:false},()=>true,()=>true);
 assert.equal(calls,0);assert.throws(()=>actions.social.react(row.id,'like'),/edit access/);assert.throws(()=>actions.social.loadThread('1'),/Invalid signed/);assert.equal(calls,0);
});
test('rolling fallback is only for missing v2, not an access denial',async()=>{
 let calls=0;const api={rpc:async()=>{calls++;if(calls===1)throw Object.assign(Error('missing'),{code:'PGRST202'});return {workspaceId:ws,userId:actor,filter:'all',items:[row],hasMore:false};}};
 assert.equal((await loadInteractiveFeed(api,ws,actor)).interactive,false);assert.equal(calls,2);
 await assert.rejects(loadInteractiveFeed({rpc:async()=>{throw Object.assign(Error('denied'),{status:403});}},ws,actor));
});

test('personal item following overrides a Board preference with one signed receipt',async()=>{
 const badge={workspaceId:ws,userId:actor,unreadCount:'1',asOf:instant};
 const following={...row,itemSubscription:true};
 const page=await loadInteractiveFeed({rpc:async()=>({...raw,filter:'subscribed',feedBadge:badge,items:[following],boards:[{id:board,name:'Board',subscribed:false,unreadCount:'52'}]})},ws,actor,'subscribed');
 assert.equal(page.items[0].itemSubscription,true);assert.deepEqual(page.feedBadge,badge);
 let calls=0;const result=await setItemFeedSubscription({rpc:async(name,args,opts)=>{calls++;assert.equal(name,'wm_board_item_feed_subscription_v1');assert.equal(args.p_item_id,item);assert.equal(opts.retryUnauthorized,false);return {workspaceId:ws,userId:actor,boardId:board,itemId:item,subscribed:false,feedBadge:badge};}},ws,actor,board,item,false);
 assert.equal(calls,1);assert.equal(result.subscribed,false);
 await assert.rejects(setItemFeedSubscription({rpc:async()=>({workspaceId:ws,userId:actor,boardId:board,itemId:ws,subscribed:false,feedBadge:badge})},ws,actor,board,item,false));
});
