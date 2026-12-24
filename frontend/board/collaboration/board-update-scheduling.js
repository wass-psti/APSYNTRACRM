/** Signed schedules and workspace feed. Manila wall-clock time is explicit;
 * the database stores timestamptz and owns all delivery. No browser timer. */
import {validUuid} from '../../data.js';
import {ApiError} from '../../session.js';
import {equalJson} from './board-updates-rich.js';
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
  ||!['post','reminder'].includes(x.kind)||!['pending','delivered','cancelled','failed'].includes(x.status)||!validId(x.revision)
  ||!date(x.dueAt)||!(x.deliveredAt===null||date(x.deliveredAt))||!(x.readAt===null||date(x.readAt))
  ||!(x.postedUpdateId===null||validId(x.postedUpdateId))||!(x.failure===null||typeof x.failure==='string')
  ||typeof x.boardName!=='string'||typeof x.itemTitle!=='string'||!Array.isArray(x.recipients)||x.recipients.length>50||!x.recipients.every(validUuid)||new Set(x.recipients).size!==x.recipients.length
  ||(x.kind==='post'&&(x.targetUpdateId!==null||typeof x.body!=='string'||!x.body.trim()||Array.from(x.body).length>5000))
  ||(x.kind==='reminder'&&(!validId(x.targetUpdateId)||x.body!==null||x.richContent!==null||x.recipients.length))
  ||!(x.richContent===null||x.richContent?.version===1&&x.richContent?.document?.type==='doc'))throw invalid();
 return {id:x.id,workspaceId,userId,boardId:x.boardId,itemId:x.itemId,actorId:x.actorId,kind:x.kind,targetUpdateId:x.targetUpdateId,
  body:x.body,richContent:x.richContent,recipients:x.recipients,dueAt:x.dueAt,status:x.status,revision:x.revision,deliveredAt:x.deliveredAt,
  postedUpdateId:x.postedUpdateId,readAt:x.readAt,failure:x.failure,boardName:x.boardName,itemTitle:x.itemTitle};
}
export async function loadBoardSchedules(api,workspaceId,userId,boardId=null,itemId=null,before=null){
 scope(workspaceId,userId);
 if((boardId===null)!==(itemId===null)||boardId!==null&&(!validUuid(boardId)||!validUuid(itemId))||before&&(!validUuid(before.id)||!date(before.dueAt)))throw invalid();
 const raw=await api.rpc('wm_board_update_schedule_list_v1',{p_workspace_id:workspaceId,p_board_id:boardId,p_item_id:itemId,p_before_at:before?.dueAt??null,p_before_id:before?.id??null});
 if(raw?.workspaceId!==workspaceId||raw.userId!==userId||!Array.isArray(raw.items)||raw.items.length>50||typeof raw.hasMore!=='boolean'||raw.hasMore&&raw.items.length!==50)throw invalid();
 const items=raw.items.map(x=>scheduleRow(x,workspaceId,userId));
 if(new Set(items.map(x=>x.id)).size!==items.length||boardId&&items.some(x=>x.boardId!==boardId||x.itemId!==itemId))throw invalid();
 return {items,hasMore:raw.hasMore};
}
export async function changeBoardSchedule(api,workspaceId,userId,action,request){
 scope(workspaceId,userId);
 if(!['create','edit','cancel'].includes(action)||!validUuid(request.id)||!validUuid(request.boardId)||!validUuid(request.itemId)||!['post','reminder'].includes(request.kind)
 ||(action!=='create'&&!validId(request.revision)))throw invalid();
 const raw=await api.rpc('wm_board_update_schedule_v1',{p_workspace_id:workspaceId,p_action:action,p_id:request.id,
  p_board_id:request.boardId,p_item_id:request.itemId,p_kind:request.kind,p_due_at:request.dueAt??null,p_body:request.body??null,
  p_rich_content:request.richContent??null,p_recipients:request.recipients??[],p_update_id:request.targetUpdateId??null,
  p_expected_revision:action==='create'?null:request.revision},{retryUnauthorized:false});
 let result;try{result=scheduleRow(raw,workspaceId,userId);}catch{throw Error('Schedule receipt could not be confirmed.');}
 if(result.id!==request.id||result.boardId!==request.boardId||result.itemId!==request.itemId||result.kind!==request.kind||result.targetUpdateId!==(request.targetUpdateId??null)
  ||action==='cancel'&&result.status!=='cancelled'||action==='edit'&&result.status!=='pending'
  ||action!=='cancel'&&(Date.parse(result.dueAt)!==Date.parse(request.dueAt)||result.body!==(request.body??null)||!equalJson(result.richContent,request.richContent??null)||!equalJson([...result.recipients].sort(),[...(request.recipients??[])].sort())))throw Error('Schedule receipt could not be confirmed.');
 return result;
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
