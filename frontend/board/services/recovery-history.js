/** Read-only adapter: actual lifecycle timestamps, local calendar boundaries. */
import {validUuid} from '../../data.js';
import {ApiError} from '../../session.js';
export function recoveryMonthBounds(year,month){
 if(!Number.isInteger(year)||year<1900||year>9999||!Number.isInteger(month)||month<1||month>12)throw new ApiError('Invalid history month.',400);
 return {p_from:new Date(year,month-1,1).toISOString(),p_to:new Date(year,month,1).toISOString()};
}
export async function readRecoveryHistory(api,{tab,year,month}){
 if(!['archive','trash'].includes(tab))throw new ApiError('Invalid history tab.',400);
 const bounds=recoveryMonthBounds(year,month);
 const rows=await api.rpc('wm_board_recovery_history',{p_tab:tab,...bounds});
 const seen=new Set();
 if(!Array.isArray(rows))throw new ApiError('Invalid recovery history response.');
 return rows.map(r=>{
  const time=Date.parse(r?.occurred_at),rev=Date.parse(r?.updated_at);
  const key=r?.type+':'+r?.id;
  if(!validUuid(r?.id)||!validUuid(r?.board_id)||!['Boards','Items'].includes(r?.type)||
     (tab==='trash'&&r.type!=='Boards')||(r.type==='Boards'&&r.id!==r.board_id)||
     typeof r.title!=='string'||typeof r.board_name!=='string'||typeof r.can_restore!=='boolean'||
     !Number.isFinite(time)||!Number.isFinite(rev)||time<Date.parse(bounds.p_from)||time>=Date.parse(bounds.p_to)||seen.has(key))
   throw new ApiError('Unexpected recovery history record.');
  seen.add(key);
  return {...r,tab,date:new Date(time).toLocaleString()};
 });
}

/** Trash is not month-scoped. Reuse signed list and shell reads, without guessing
 * lifecycle dates or expanding access. Audit actor is optional, never inferred from updated_by. */
export async function readTrashHistory(api,{workspaceId,workspaceName='',canMutate=false,protectedBoard=()=>true,verify=async()=>{}}={}){
 await verify();
 const list=await api.boards('trashed');
 if(!Array.isArray(list)||!validUuid(workspaceId))throw new ApiError('Invalid trash scope.',403);
 const seen=new Set(),records=[];
 for(let start=0;start<list.length;start+=4){
  await verify();
  const batch=await Promise.all(list.slice(start,start+4).map(async entry=>{
   if(!validUuid(entry?.id)||seen.has(entry.id)||entry.status!=='trashed')throw new ApiError('Unexpected trash list record.',409);
   seen.add(entry.id);
   const board=(await api.board(entry.id,{complete:false,includeItems:false}))?.board;
   if(board?.id!==entry.id||board.workspace_id!==workspaceId||board.status!=='trashed'||board.updated_at!==entry.updated_at||typeof board.name!=='string')throw new ApiError('Trash record changed. Retry.',409);
   const time=Date.parse(board.trashed_at);
   if(!Number.isFinite(time)||!Number.isFinite(Date.parse(board.updated_at)))throw new ApiError('Trash lifecycle timestamp unavailable.',409);
   const allowed=canMutate&&!protectedBoard(board)&&await api.allowed(board.id,'manage')===true;
   let actor='';
   try{const events=await api.boardEvents(board.id,200);const event=events.filter(e=>e.event_type==='board.trashed'&&e.entity_type==='board'&&e.entity_id===board.id&&Date.parse(e.created_at)>=time&&Date.parse(e.created_at)-time<=60000).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))[0];if(typeof event?.actor_name==='string')actor=event.actor_name;}catch{/* optional audit metadata */}
   return {id:board.id,board_id:board.id,title:board.name,board_name:board.name,type:'Boards',tab:'trash',occurred_at:board.trashed_at,updated_at:board.updated_at,date:new Date(time).toLocaleString(),workspace_name:workspaceName,actor_name:actor,can_restore:allowed,can_delete:allowed};
  }));records.push(...batch);
 }
 await verify();return records.sort((a,b)=>Date.parse(b.occurred_at)-Date.parse(a.occurred_at));
}

/** R143C recoverable group history: no synthetic rows or client-side authorization. */
export async function readEmptyGroupHistory(api,{tab,year,month},workspaceId,workspaceName=''){
 if(!validUuid(workspaceId)||!['archive','trash'].includes(tab))throw new ApiError('Invalid group history scope.',403);
 const bounds=tab==='archive'?recoveryMonthBounds(year,month):{p_from:null,p_to:null};
 const rows=await api.rpc('wm_r143_group_history_v2',{p_workspace_id:workspaceId,p_tab:tab,...bounds});
 if(!Array.isArray(rows))throw new ApiError('Invalid group history response.',409);
 const seen=new Set();return rows.map(r=>{
  const time=Date.parse(r?.occurred_at);
  if(!validUuid(r?.id)||!validUuid(r?.board_id)||r.type!=='Groups'||r.workspace_id!==workspaceId||r.tab!==tab||
     typeof r.title!=='string'||typeof r.board_name!=='string'||typeof r.can_restore!=='boolean'||r.can_delete!==false||
     !Number.isFinite(time)||r.updated_at!==r.occurred_at||seen.has(r.id)||
     (tab==='archive'&&(time<Date.parse(bounds.p_from)||time>=Date.parse(bounds.p_to))))throw new ApiError('Invalid group history record.',409);
  seen.add(r.id);return {...r,workspace_name:workspaceName,date:new Date(time).toLocaleString()};
 });
}
export async function mutateEmptyGroup(api,{workspaceId,boardId,groupId,revision,action,expectedItemCount=null}){
 if(![workspaceId,boardId,groupId].every(validUuid)||typeof revision!=='string'||!Number.isFinite(Date.parse(revision))||!['archive','trash','restore'].includes(action))throw new ApiError('Invalid group recovery request.',400);
 if(action!=='restore'&&(!Number.isSafeInteger(expectedItemCount)||expectedItemCount<0)||action==='restore'&&expectedItemCount!==null)throw new ApiError('Invalid recovery item count.',400);
 const result=await api.rpc('wm_r143_group_lifecycle_v2',{p_workspace_id:workspaceId,p_board_id:boardId,p_group_id:groupId,p_expected_updated_at:revision,p_action:action,p_expected_item_count:expectedItemCount});
 if(result?.boardId!==boardId||result?.groupId!==groupId||result?.action!==action||typeof result.updatedAt!=='string'||!Number.isFinite(Date.parse(result.updatedAt))||!Number.isSafeInteger(result.itemCount)||result.itemCount<0||(action!=='restore'&&result.itemCount!==expectedItemCount))throw new ApiError('Group recovery receipt uncertain; refresh before retrying.',409);
 return result;
}
