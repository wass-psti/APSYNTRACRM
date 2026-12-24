import test from 'node:test';
import assert from 'node:assert/strict';
import {manilaScheduleInput,parseManilaSchedule,changeBoardSchedule,loadBoardSchedules,loadBoardUpdateFeed,markBoardFeedRead} from '../board/collaboration/board-update-scheduling.js';
const ws='11111111-1111-4111-8111-111111111111',actor='22222222-2222-4222-8222-222222222222',board='33333333-3333-4333-8333-333333333333',item='44444444-4444-4444-8444-444444444444',id='55555555-5555-4555-8555-555555555555';
const due='2026-12-25T01:30:00.000Z';
const entry={id,workspaceId:ws,actorId:actor,boardId:board,itemId:item,kind:'post',targetUpdateId:null,body:'Text',richContent:null,recipients:[],dueAt:due,status:'pending',revision:'1',deliveredAt:null,postedUpdateId:null,readAt:null,failure:null,boardName:'Board',itemTitle:'Item'};
test('Manila local time maps deterministically to UTC across midnight and rejects invalid/past dates',()=>{
 assert.equal(parseManilaSchedule('2026-12-25T09:30',0),due);
 assert.equal(manilaScheduleInput('2026-12-24T16:15:00Z'),'2026-12-25T00:15');
 assert.equal(parseManilaSchedule('2026-12-25T00:15',0),'2026-12-24T16:15:00.000Z');
 assert.throws(()=>parseManilaSchedule('2026-02-30T09:30',0));
 assert.throws(()=>parseManilaSchedule('2026-12-25T09:30',Date.parse(due)));
});
test('Schedule retries preserve request identity and receipt scope',async()=>{
 let seen;const api={rpc:async(name,args,opts)=>{assert.equal(name,'wm_board_update_schedule_v1');assert.equal(opts.retryUnauthorized,false);if(seen)assert.deepEqual(args,seen);seen=args;return entry;}};
 const one=await changeBoardSchedule(api,ws,actor,'create',entry);
 const two=await changeBoardSchedule(api,ws,actor,'create',entry);assert.equal(one.id,two.id);assert.equal(seen.p_id,id);
 await assert.rejects(changeBoardSchedule({rpc:async()=>({...entry,actorId:board})},ws,actor,'create',entry));
});
test('Signed schedules and feed are bounded and reject cross-workspace data',async()=>{
 const api={rpc:async(name,args)=>{
  assert.equal(name,'wm_board_update_schedule_list_v1');
  assert.equal(args.p_workspace_id,ws);assert.equal(args.p_before_id,id);
  return {workspaceId:ws,userId:actor,items:[entry],hasMore:false};
 }};
 assert.equal((await loadBoardSchedules(api,ws,actor,board,item,entry)).items[0].id,id);
 await assert.rejects(loadBoardSchedules({rpc:async()=>({workspaceId:ws,userId:actor,items:[{...entry,boardId:actor}],hasMore:false})},ws,actor,board,item));
 const row={id:'9007199254740993',boardId:board,itemId:item,authorId:actor,boardName:'Board',itemTitle:'Item',body:'Text',authorName:'Actor',createdAt:due,read:false,mentioned:false,bookmarked:false};
 const page=await loadBoardUpdateFeed({rpc:async(name,args)=>{assert.equal(name,'wm_board_update_feed_v1');assert.equal(args.p_before_id,row.id);return {workspaceId:ws,userId:actor,filter:'all',items:[row],hasMore:false};}},ws,actor,'all',row);
 assert.equal(page.items[0].id,row.id);
 await assert.rejects(loadBoardUpdateFeed({rpc:async()=>({workspaceId:ws,userId:actor,filter:'all',items:[row,row],hasMore:false})},ws,actor));
 assert.equal(await markBoardFeedRead({rpc:async(name,args)=>{assert.equal(name,'wm_board_update_feed_mark_v1');assert.equal(args.p_read,true);return {workspaceId:ws,userId:actor,id:row.id,read:true};}},ws,actor,row,true),true);
});

test('Scheduled media uses exact private schedule identities and receipt bytes',async()=>{
 const fileId='66666666-6666-4666-8666-666666666666';
 const file={id:fileId,storagePath:board+'/'+item+'/schedule-'+id+'-'+fileId,fileName:'proof.png',mimeType:'image/png',sizeBytes:68,sha256:'a'.repeat(64)};
 const raw={...entry,attachments:[file]};
 let args;const api={rpc:async(name,input,options)=>{assert.equal(name,'wm_board_update_schedule_media_v1');assert.equal(options.retryUnauthorized,false);args=input;return raw;}};
 const result=await changeBoardSchedule(api,ws,actor,'create',raw);
 assert.deepEqual(result.attachments,[file]);assert.equal(args.p_files[0].id,undefined);assert.equal(args.p_files[0].storagePath,file.storagePath);
 await assert.rejects(changeBoardSchedule(api,ws,actor,'create',{...raw,attachments:[{...file,storagePath:file.storagePath.replace('schedule-','update-')}]}));
 await assert.rejects(changeBoardSchedule({rpc:async()=>({...raw,attachments:[]})},ws,actor,'create',raw));
 await assert.rejects(changeBoardSchedule({rpc:async()=>({...raw,attachments:[{...file,sha256:'b'.repeat(64)}]})},ws,actor,'create',raw));
});
