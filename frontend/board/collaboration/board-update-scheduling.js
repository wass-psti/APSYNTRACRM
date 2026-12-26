import {BOARD_UPDATE_TEXT_LIMIT} from "./board-update-limits.js";
/** Signed schedules and workspace feed. Manila wall-clock time is explicit;
 * the database stores timestamptz and owns all delivery. No browser timer. */
import {validUuid} from '../../data.js';
import {ApiError} from '../../session.js';
import {equalJson} from './board-updates-rich.js';
import {normalizeBoardUpdateAttachment,validBoardUpdateAttachmentPath,BOARD_UPDATE_FILE_COUNT,BoardUpdateAttachmentStorage,selectBoardUpdateFiles} from './board-update-attachments.js';
const validId=x=>typeof x==='string'&&/^[1-9][0-9]{0,18}$/.test(x);
const date=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const invalid=()=>new ApiError('Invalid signed Board schedule or feed receipt.',409);
const scope=(workspaceId,userId)=>{if(!validUuid(workspaceId)||!validUuid(userId))throw invalid();return {workspaceId,userId};};
export const scheduleUnavailable=error=>error?.code==='PGRST202'||error?.status===404;
export function manilaScheduleInput(instant){
 const ms=typeof instant==='number'?instant:Date.parse(instant);
 if(!Number.isFinite(ms))throw Error('Invalid schedule time.');
 // Manila UTC+08:00, no daylight-saving transitions.
 return new Date(ms+8*60*60*1000).toISOString().slice(0,16);
}
export function parseManilaSchedule(value,now=Date.now()){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))throw Error('Choose a Manila date and time.');
 const ms=Date.parse(value+':00+08:00');
 if(!Number.isFinite(ms)||manilaScheduleInput(ms)!==value||ms<=now)throw Error('Choose a valid future Manila time.');
 return new Date(ms).toISOString();
}
function scheduleRow(x,workspaceId,userId){
 if(x?.workspaceId!==workspaceId||x.actorId!==userId||!validUuid(x.id)||!validUuid(x.boardId)||!validUuid(x.itemId)
  ||!['post','reminder','reply'].includes(x.kind)||!['pending','delivered','cancelled','failed'].includes(x.status)||!validId(x.revision)
  ||!date(x.dueAt)||!(x.deliveredAt===null||date(x.deliveredAt))||!(x.readAt===null||date(x.readAt))
  ||!(x.postedUpdateId===null||validId(x.postedUpdateId))||!(x.failure===null||typeof x.failure==='string')
  ||typeof x.boardName!=='string'||typeof x.itemTitle!=='string'||!Array.isArray(x.recipients)||x.recipients.length>50||!x.recipients.every(validUuid)||new Set(x.recipients).size!==x.recipients.length
  ||((x.kind==='post'||x.kind==='reply')&&((x.kind==='post'?x.targetUpdateId!==null:!validId(x.targetUpdateId))||typeof x.body!=='string'||!x.body.trim()||Array.from(x.body).length>BOARD_UPDATE_TEXT_LIMIT))
  ||(x.kind==='reply'&&(!Array.isArray(x.teamIds)||x.teamIds.length>50||!x.teamIds.every(validUuid)||new Set(x.teamIds).size!==x.teamIds.length||!(x.postedReplyId===null||validUuid(x.postedReplyId))||((x.status==='delivered')!==!!x.postedReplyId)||x.status==='delivered'&&x.postedUpdateId!==x.targetUpdateId))
  ||(x.kind==='reminder'&&(!validId(x.targetUpdateId)||x.body!==null||x.richContent!==null||x.recipients.length))
  ||!(x.richContent===null||x.richContent?.version===1&&x.richContent?.document?.type==='doc'))throw invalid();
 const attachments=x.attachments===undefined?undefined:x.attachments;
 if(attachments!==undefined&&(!Array.isArray(attachments)||attachments.length>BOARD_UPDATE_FILE_COUNT||x.kind==='reminder'&&attachments.length))throw invalid();
 const files=attachments?.map(f=>normalizeBoardUpdateAttachment(f,x.boardId,x.itemId));
 if(files&&(new Set(files.map(f=>f.storagePath)).size!==files.length||files.some(f=>!f.storagePath.split('/')[2].startsWith('schedule-'+x.id+'-'))))throw invalid();
 return {id:x.id,workspaceId,userId,boardId:x.boardId,itemId:x.itemId,actorId:x.actorId,kind:x.kind,targetUpdateId:x.targetUpdateId,
  body:x.body,richContent:x.richContent,recipients:x.recipients,dueAt:x.dueAt,status:x.status,revision:x.revision,deliveredAt:x.deliveredAt,
  postedUpdateId:x.postedUpdateId,readAt:x.readAt,failure:x.failure,boardName:x.boardName,itemTitle:x.itemTitle,...(files!==undefined?{attachments:files}:{}),...(x.cleanupWarning===true?{cleanupWarning:true}:{}),...(x.kind==='reply'?{teamIds:x.teamIds,postedReplyId:x.postedReplyId}:{})};
}
export async function loadBoardSchedules(api,workspaceId,userId,boardId=null,itemId=null,before=null){
 scope(workspaceId,userId);
 if((boardId===null)!==(itemId===null)||boardId!==null&&(!validUuid(boardId)||!validUuid(itemId))||before&&(!validUuid(before.id)||!date(before.dueAt)))throw invalid();
 const args={p_workspace_id:workspaceId,p_board_id:boardId,p_item_id:itemId,p_before_at:before?.dueAt??null,p_before_id:before?.id??null};
 let raw;
 try{raw=await api.rpc('wm_board_update_schedule_list_v2',args);}
 catch(e){if(!scheduleUnavailable(e))throw e;raw=await api.rpc('wm_board_update_schedule_list_v1',args);}
 if(raw?.workspaceId!==workspaceId||raw.userId!==userId||!Array.isArray(raw.items)||raw.items.length>50||typeof raw.hasMore!=='boolean'||raw.hasMore&&raw.items.length!==50)throw invalid();
 const items=raw.items.map(x=>scheduleRow(x,workspaceId,userId));
 if(new Set(items.map(x=>x.id)).size!==items.length||boardId&&items.some(x=>x.boardId!==boardId||x.itemId!==itemId))throw invalid();
 return {items,hasMore:raw.hasMore};
}
export async function changeBoardSchedule(api,workspaceId,userId,action,request){
 scope(workspaceId,userId);
 if(!['create','edit','cancel'].includes(action)||!validUuid(request.id)||!validUuid(request.boardId)||!validUuid(request.itemId)||!['post','reminder','reply'].includes(request.kind)
 ||(action!=='create'&&!validId(request.revision)))throw invalid();
 if(action!=='cancel'&&request.kind!=='reminder'&&typeof request.body==='string'&&Array.from(request.body.trim()).length>BOARD_UPDATE_TEXT_LIMIT)throw invalid();
 const reply=request.kind==='reply',teamIds=reply?request.teamIds??[]:[];
 if(reply&&(!validId(request.targetUpdateId)||!Array.isArray(teamIds)||teamIds.length>50||!teamIds.every(validUuid)||new Set(teamIds).size!==teamIds.length))throw invalid();
 const media=reply?request.attachments??[]:request.attachments;
 if(media!==undefined&&!Array.isArray(media))throw invalid();
 const ordered=media?.map(({id,...file})=>file).sort((a,b)=>a.storagePath.localeCompare(b.storagePath));
 if(ordered&&(!Array.isArray(media)||ordered.length>BOARD_UPDATE_FILE_COUNT||new Set(ordered.map(f=>f.storagePath)).size!==ordered.length
  ||ordered.some(f=>!validBoardUpdateAttachmentPath(f.storagePath,request.boardId,request.itemId)||!f.storagePath.split('/')[2].startsWith('schedule-'+request.id+'-'))))throw invalid();
 const raw=await api.rpc(reply?'wm_board_update_reply_schedule_v1':media!==undefined?'wm_board_update_schedule_media_v1':'wm_board_update_schedule_v1',{p_workspace_id:workspaceId,p_action:action,p_id:request.id,
  p_board_id:request.boardId,p_item_id:request.itemId,p_kind:request.kind,p_due_at:request.dueAt??null,p_body:request.body??null,
  p_rich_content:request.richContent??null,p_recipients:request.recipients??[],p_update_id:request.targetUpdateId??null,
  p_expected_revision:action==='create'?null:request.revision,...(ordered!==undefined?{p_files:ordered}:{}),...(reply?{p_teams:teamIds}:{})},{retryUnauthorized:false});
 let result;try{result=scheduleRow(raw,workspaceId,userId);}catch{throw Error('Schedule receipt could not be confirmed.');}
 if(result.id!==request.id||result.boardId!==request.boardId||result.itemId!==request.itemId||result.kind!==request.kind||result.targetUpdateId!==(request.targetUpdateId??null)
  ||action==='cancel'&&result.status!=='cancelled'||action==='edit'&&result.status!=='pending'
  ||action!=='cancel'&&reply&&!equalJson([...result.teamIds].sort(),[...teamIds].sort())
  ||action!=='cancel'&&ordered!==undefined&&!equalJson(result.attachments?.map(({id,...file})=>file).sort((a,b)=>a.storagePath.localeCompare(b.storagePath)),ordered)
  ||action!=='cancel'&&(Date.parse(result.dueAt)!==Date.parse(request.dueAt)||result.body!==(request.body??null)||!equalJson(result.richContent,request.richContent??null)||!equalJson([...result.recipients].sort(),[...(request.recipients??[])].sort())))throw Error('Schedule receipt could not be confirmed.');
 return result;
}
/** Immediate delivery uses the same locked dispatcher as cron, one signed command. */
export async function publishBoardSchedule(api,workspaceId,userId,request){
 scope(workspaceId,userId);
 if(!validUuid(request.id)||!validUuid(request.boardId)||!validUuid(request.itemId)||request.kind!=='post'||!validId(request.revision))throw invalid();
 const raw=await api.rpc('wm_board_update_schedule_publish_v1',{p_workspace_id:workspaceId,p_board_id:request.boardId,p_item_id:request.itemId,p_id:request.id,p_expected_revision:request.revision},{retryUnauthorized:false});
 const result=scheduleRow(raw,workspaceId,userId);
 const ordered=files=>(files??[]).map(({id,...file})=>file).sort((a,b)=>a.storagePath.localeCompare(b.storagePath));
 if(result.id!==request.id||result.boardId!==request.boardId||result.itemId!==request.itemId||result.kind!=='post'||BigInt(result.revision)!==BigInt(request.revision)+1n
  ||result.body!==request.body||!equalJson(result.richContent,request.richContent)||!equalJson([...result.recipients].sort(),[...request.recipients].sort())
  ||Date.parse(result.dueAt)!==Date.parse(request.dueAt)||!equalJson(ordered(result.attachments),ordered(request.attachments))
  ||!['pending','failed','delivered'].includes(result.status)||((result.status==='delivered')!==!!result.postedUpdateId)||((result.status==='delivered')!==!!result.deliveredAt))throw invalid();
 return result;
}
export async function pendingBoardScheduleFiles(api,boardId,itemId,id){
 if(![boardId,itemId,id].every(validUuid))throw invalid();
 const paths=await api.rpc('wm_board_schedule_pending_files_v1',{p_board_id:boardId,p_item_id:itemId,p_request_id:id},{retryUnauthorized:false});
 if(!Array.isArray(paths)||paths.length>BOARD_UPDATE_FILE_COUNT||new Set(paths).size!==paths.length||
  paths.some(path=>!validBoardUpdateAttachmentPath(path,boardId,itemId)||!path.split('/')[2].startsWith('schedule-'+id+'-')))throw invalid();
 return paths;
}
export async function loadBoardUpdateFeed(api,workspaceId,userId,filter='all',before=null){
 scope(workspaceId,userId);
 if(!['all','unread','mentioned','bookmarked'].includes(filter)||before&&(!validId(before.id)||!date(before.createdAt)))throw invalid();
 const raw=await api.rpc('wm_board_update_feed_v1',{p_workspace_id:workspaceId,p_filter:filter,p_before_at:before?.createdAt??null,p_before_id:before?.id??null});
 if(raw?.workspaceId!==workspaceId||raw.userId!==userId||raw.filter!==filter||typeof raw.hasMore!=='boolean'||!Array.isArray(raw.items)||raw.items.length>50||raw.hasMore&&raw.items.length!==50)throw invalid();
 const items=raw.items.map(x=>{
  if(!validId(x?.id)||!validUuid(x.boardId)||!validUuid(x.itemId)||!validUuid(x.authorId)||!date(x.createdAt)||
   !['body','authorName','boardName','itemTitle'].every(k=>typeof x[k]==='string')||!['read','mentioned','bookmarked'].every(k=>typeof x[k]==='boolean'))throw invalid();
  return x;
 });
 if(new Set(items.map(x=>x.id)).size!==items.length)throw invalid();
 return {items,hasMore:raw.hasMore};
}
export async function markBoardFeedRead(api,workspaceId,userId,item,read){
 scope(workspaceId,userId);
 if(!validId(item?.id)||!validUuid(item.boardId)||!validUuid(item.itemId)||typeof read!=='boolean')throw invalid();
 const raw=await api.rpc('wm_board_update_feed_mark_v1',{p_workspace_id:workspaceId,p_board_id:item.boardId,p_item_id:item.itemId,p_update_id:item.id,p_read:read},{retryUnauthorized:false});
 if(raw?.workspaceId!==workspaceId||raw.userId!==userId||raw.id!==item.id||raw.read!==read)throw invalid();
 return raw.read;
}

/** Reuse the private attachment transport; a schedule gets its own immutable
 * object names and signed receipt. No browser timer or extra delivery process. */
export function boardScheduleMediaCallbacks(api,auth,workspaceId,userId,current,{boardId=null,itemId=null,loadRichEditor,prepareRichStyle}={}){
 const allowed=async(id,capability)=>{
  if(!current()||await api.allowed(id,capability)!==true||!current())throw new ApiError('Board access changed.',403);
 };
 const storage=(request)=>new BoardUpdateAttachmentStorage(auth,request.boardId,request.itemId,{current});
 async function cleanup(request){
  if(!current())return false;
  try{
   let paths=await pendingBoardScheduleFiles(api,request.boardId,request.itemId,request.id);
   for(let page=0;paths.length&&page<3;page++){
    await storage(request).removePending(paths,request.id,'schedule');
    const remaining=await pendingBoardScheduleFiles(api,request.boardId,request.itemId,request.id);
    if(paths.some(path=>remaining.includes(path)))return false;
    paths=remaining;
   }
   return paths.length===0;
  }catch{return false;}
 }
 async function preview(entry,file){
  await allowed(entry.boardId,'view');
  if(!entry.attachments?.some(x=>x.id===file.id&&x.storagePath===file.storagePath&&x.sha256===file.sha256))throw invalid();
  return (await storage(entry).download(file)).blob;
 }
 return {
  current,mediaEnabled:true,loadRichEditor,prepareRichStyle,selectAttachments:selectBoardUpdateFiles,preview,cleanup,
  list:(before)=>current()?loadBoardSchedules(api,workspaceId,userId,boardId,itemId,before):Promise.reject(new ApiError('Board access changed.',403)),
  publish:request=>current()?publishBoardSchedule(api,workspaceId,userId,request):Promise.reject(new ApiError('Board access changed.',403)),
  async change(action,request){
   await allowed(request.boardId,action==='cancel'||request.kind==='reminder'?'view':'edit');
   const newFiles=request.selectedFiles??[];
   const hasMedia=request.kind==='reply'||request.attachments!==undefined||newFiles.length>0;
   let receipt;
   try{
    const existing=request.attachments??[];
    if(existing.length+newFiles.length>BOARD_UPDATE_FILE_COUNT)throw Object.assign(Error('Choose up to 20 files.'),{status:400});
    const staged=newFiles.length?await storage(request).stage(request.id,newFiles,()=>{},'schedule'):[];
    if(!current())throw Error('Schedule request interrupted.');
    const attachments=hasMedia?[...existing,...staged.map(file=>({...file,id:file.storagePath.slice(-36)}))]:undefined;
    receipt=await changeBoardSchedule(api,workspaceId,userId,action,{...request,...(hasMedia?{attachments}:{})});
   }catch(error){
    if(newFiles.length&&error?.status>=400&&error.status<500&&error.status!==408)await cleanup(request);
    throw error;
   }
   // Never remove a retained or delivered asset. The server returns only
   // abandoned, actor-owned scheduled paths; retries use the same identity.
   if(hasMedia&&(action==='cancel'||action==='edit')){
    const cleaned=await cleanup(request);
    if(!cleaned)return {...receipt,cleanupWarning:true};
    return {...receipt,cleanupWarning:false};
   }
   return receipt;
  },
  async download(entry,file){
   const blob=await preview(entry,file);
   if(!current())return;
   const url=URL.createObjectURL(blob),link=document.createElement('a');
   link.href=url;link.download=file.fileName;link.rel='noopener';document.body.append(link);link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
 };
}
