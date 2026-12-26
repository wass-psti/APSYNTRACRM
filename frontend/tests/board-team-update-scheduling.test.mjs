import test from 'node:test';
import assert from 'node:assert/strict';
import {manilaScheduleInput,parseManilaSchedule,changeBoardSchedule,publishBoardSchedule,loadBoardSchedules,loadBoardUpdateFeed,markBoardFeedRead} from '../board/collaboration/board-update-scheduling.js';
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
  assert.equal(name,'wm_board_update_schedule_list_v2');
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


test('scheduled reply requires exact parent, team selection and receipt, and retains legacy schedule fallback',async()=>{
 const team='77777777-7777-4777-8777-777777777777',reply='88888888-8888-4888-8888-888888888888';
 const row={...entry,kind:'reply',targetUpdateId:'19',teamIds:[team],postedReplyId:null,attachments:[]};
 let calls=0;
 const api={rpc:async(name,args,opts)=>{calls++;assert.equal(name,'wm_board_update_reply_schedule_v1');assert.equal(args.p_update_id,'19');assert.deepEqual(args.p_teams,[team]);assert.deepEqual(args.p_files,[]);assert.equal(opts.retryUnauthorized,false);return row;}};
 assert.deepEqual((await changeBoardSchedule(api,ws,actor,'create',row)).teamIds,[team]);
 await changeBoardSchedule(api,ws,actor,'create',row);assert.equal(calls,2);
 await assert.rejects(changeBoardSchedule(api,ws,actor,'create',{...row,targetUpdateId:null}));
 await assert.rejects(changeBoardSchedule(api,ws,actor,'create',{...row,teamIds:[team,team]}));
 await assert.rejects(changeBoardSchedule({rpc:async()=>({...row,targetUpdateId:'20'})},ws,actor,'create',row));
 await assert.rejects(changeBoardSchedule({rpc:async()=>({...row,teamIds:[]})},ws,actor,'create',row));
 const result=await loadBoardSchedules({rpc:async(name)=>{assert.equal(name,'wm_board_update_schedule_list_v2');return {workspaceId:ws,userId:actor,items:[{...row,status:'delivered',postedUpdateId:'19',postedReplyId:reply,deliveredAt:due}],hasMore:false};}},ws,actor);
 assert.equal(result.items[0].postedReplyId,reply);
 await assert.rejects(loadBoardSchedules({rpc:async()=>({workspaceId:ws,userId:actor,items:[{...row,status:'delivered',postedUpdateId:'19'}],hasMore:false})},ws,actor));
 const names=[];assert.equal((await loadBoardSchedules({rpc:async(name)=>{names.push(name);if(name.endsWith('_v2'))throw Object.assign(Error('rolling deploy'),{code:'PGRST202'});return {workspaceId:ws,userId:actor,items:[entry],hasMore:false};}},ws,actor)).items[0].kind,'post');
 assert.deepEqual(names,['wm_board_update_schedule_list_v2','wm_board_update_schedule_list_v1']);
});

test('Post update uses only one scoped signed command with expected revision and validates exact delivery',async()=>{
 const created={...entry,status:'pending',revision:'7'};
 const posted={...created,status:'delivered',revision:'8',postedUpdateId:'19',deliveredAt:due};
 let calls=0;
 const api={rpc:async(name,args,options)=>{calls++;assert.equal(name,'wm_board_update_schedule_publish_v1');assert.equal(args.p_id,created.id);assert.equal(args.p_expected_revision,'7');assert.equal(options.retryUnauthorized,false);return posted;}};
 assert.equal((await publishBoardSchedule(api,ws,actor,created)).postedUpdateId,'19');assert.equal(calls,1);
 await assert.rejects(publishBoardSchedule({rpc:async()=>({...posted,boardId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'})},ws,actor,created));
 await assert.rejects(publishBoardSchedule({rpc:async()=>({...posted,body:'different'})},ws,actor,created));
 await assert.rejects(publishBoardSchedule({rpc:async()=>assert.fail('reminder issued a write')},ws,actor,{...created,kind:'reminder'}));
});
