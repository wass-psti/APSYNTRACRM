/** R143C/E4A group recovery: scoped reads, validated receipts and no mutation retry. */
import {validUuid} from '../../data.js';
import {ApiError} from '../../session.js';
export function recoveryMonthBounds(year,month){
 if(!Number.isInteger(year)||year<1900||year>9999||!Number.isInteger(month)||month<1||month>12)throw new ApiError('Invalid history month.',400);
 return {p_from:new Date(year,month-1,1).toISOString(),p_to:new Date(year,month,1).toISOString()};
}
/** R143C recoverable group history: no synthetic rows or client-side authorization. */
export async function readBoardGroupRecovery(api,{tab,year,month},workspaceId,workspaceName=''){
 if(!validUuid(workspaceId)||!['archive','trash'].includes(tab))throw new ApiError('Invalid group history scope.',403);
 const bounds=tab==='archive'?recoveryMonthBounds(year,month):{p_from:null,p_to:null};
 const rows=await api.rpc('wm_r143_group_history_v2',{p_workspace_id:workspaceId,p_tab:tab,...bounds},{freshRead:true});
 if(!Array.isArray(rows))throw new ApiError('Invalid group history response.',409);
 const seen=new Set();return rows.map(r=>{
  const time=Date.parse(r?.occurred_at);
  if(!validUuid(r?.id)||!validUuid(r?.board_id)||r.type!=='Groups'||r.workspace_id!==workspaceId||r.tab!==tab||
     typeof r.title!=='string'||typeof r.board_name!=='string'||typeof r.can_restore!=='boolean'||r.can_delete!==false||
     !Number.isSafeInteger(r.item_count)||r.item_count<0||
     !Number.isFinite(time)||r.updated_at!==r.occurred_at||seen.has(r.id)||
     (tab==='archive'&&(time<Date.parse(bounds.p_from)||time>=Date.parse(bounds.p_to))))throw new ApiError('Invalid group history record.',409);
  seen.add(r.id);return {...r,workspace_name:workspaceName,date:new Date(time).toLocaleString()};
 });
}
export async function changeBoardGroupRecovery(api,{workspaceId,boardId,groupId,revision,action,expectedItemCount=null}){
 if(![workspaceId,boardId,groupId].every(validUuid)||typeof revision!=='string'||!Number.isFinite(Date.parse(revision))||!['archive','trash','restore'].includes(action))throw new ApiError('Invalid group recovery request.',400);
 if(action!=='restore'&&(!Number.isSafeInteger(expectedItemCount)||expectedItemCount<0)||action==='restore'&&expectedItemCount!==null)throw new ApiError('Invalid recovery item count.',400);
 const result=await api.rpc('wm_r143_group_lifecycle_v2',{p_workspace_id:workspaceId,p_board_id:boardId,p_group_id:groupId,p_expected_updated_at:revision,p_action:action,p_expected_item_count:expectedItemCount});
 if(result?.boardId!==boardId||result?.groupId!==groupId||result?.action!==action||typeof result.updatedAt!=='string'||!Number.isFinite(Date.parse(result.updatedAt))||!Number.isSafeInteger(result.itemCount)||result.itemCount<0||(action!=='restore'&&result.itemCount!==expectedItemCount))throw new ApiError('Group recovery receipt uncertain; refresh before retrying.',409);
 return result;
}

/** R143E4A: a receipt is necessary but not sufficient to show restoration success.
 * Compare the original group identity, revision and authoritative item count.
 * A later concurrent mutation is not silently treated as the same restoration. */
export function isRestoredGroupSnapshot(detail,row,receipt,workspaceId){
 if(detail?.board?.id!==row.board_id||detail.board.workspace_id!==workspaceId||detail.board.status!=='active'||
    detail.pagination?.loaded!==true||!Number.isSafeInteger(detail.pagination?.total_count)||!Array.isArray(detail.groups)||!Array.isArray(detail.pagination.group_counts))return false;
 const group=detail.groups.find(g=>g.id===row.id);
 const count=detail.pagination.group_counts.find(g=>g.group_id===row.id);
 // Count RPC omits empty groups; the board group adapter supplies verified zero.
 return group?.board_id===row.board_id&&group.updated_at===receipt.updatedAt&&
  Number.isSafeInteger(group.total_item_count)&&group.total_item_count===receipt.itemCount&&
  (receipt.itemCount===0?(!count||count.total_count===0):count?.total_count===receipt.itemCount);
}
const recoverySyncError=()=>new ApiError('Restore accepted; board and recovery history have not reconciled. Recheck without restoring again.',409,'GROUP_RESTORE_SYNC_PENDING');
/** Retain receipts in memory for the exact signed actor/workspace/group/revision.
 * A stale history row may be checked again, but never submitted twice.
 * No local history filtering, optimistic success, or write retry. */
export function createGroupRestoreReconciler({wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),delays=[0,250,750]}={}){
 const attempts=new Map();
 const keyFor=({userId,workspaceId,row})=>JSON.stringify([userId,workspaceId,row.board_id,row.id,row.updated_at]);
 const status=scope=>{
  const attempt=scope?.row&&attempts.get(keyFor(scope));
  return attempt?.busy?'busy':attempt?.receipt?'receipt':attempt?'uncertain':null;
 };
 async function restore({api,userId,workspaceId,row,filter,verify,afterCommit=async()=>{},readBoard,loadHistory,isPublished=()=>true}){
  if(!validUuid(userId)||!validUuid(workspaceId)||!validUuid(row?.id)||!validUuid(row?.board_id)||row.workspace_id!==workspaceId||
     row.type!=='Groups'||row.can_restore!==true||!Number.isSafeInteger(row.item_count)||row.item_count<0||!['archive','trash'].includes(row.tab)||filter?.tab!==row.tab||
     !Number.isFinite(Date.parse(row.updated_at))||row.updated_at!==row.occurred_at)
   throw new ApiError('Signed group recovery scope is invalid.',403);
  if(row.tab==='archive'){
   const bounds=recoveryMonthBounds(filter.year,filter.month);
   if(Date.parse(row.updated_at)<Date.parse(bounds.p_from)||Date.parse(row.updated_at)>=Date.parse(bounds.p_to))
    throw new ApiError('Recovery period changed.',409);
  }
  await verify();
  const key=keyFor({userId,workspaceId,row});
  let entry=attempts.get(key);
  if(entry?.busy)throw new ApiError('Group recovery is already being verified.',409,'GROUP_RESTORE_IN_PROGRESS');
  if(entry&&!entry.receipt)throw new ApiError('Previous restore outcome is uncertain. Refresh the board and review before retrying.',409,'GROUP_RESTORE_OUTCOME_UNCERTAIN');
  if(!entry){
   // Fail closed rather than evict a receipt that may still be needed.
   if(attempts.size>=256)throw new ApiError('Recovery verification limit reached. Refresh and review before retrying.',409);
   entry={busy:true,receipt:null};attempts.set(key,entry);
  }else entry.busy=true;
  try{
   if(!entry.receipt)entry.receipt=await changeBoardGroupRecovery(api,{workspaceId,boardId:row.board_id,groupId:row.id,revision:row.updated_at,action:'restore'});
   const receipt=entry.receipt;
   if(!Number.isSafeInteger(row.item_count)||row.item_count!==receipt.itemCount)throw recoverySyncError();
   await verify();await afterCommit();await verify();
   for(const delay of delays){
    if(delay)await wait(delay);
    await verify();
    try{
     const detail=await readBoard(receipt);
     await verify();
     const history=await loadHistory(filter);
     await verify();
     if(isRestoredGroupSnapshot(detail,row,receipt,workspaceId)&&Array.isArray(history)&&
        !history.some(r=>r.type==='Groups'&&r.id===row.id)&&isPublished(receipt))
      return {verifiedHistory:history,receipt};
    }catch(error){
     if([401,403,404].includes(Number(error?.status))||error?.code==='42501')throw error;
     // Only read/verification retries; no mutation is retried in this loop.
    }
   }
   throw recoverySyncError();
  }catch(error){
   // Keep a validated receipt even if any read, render or scope verification fails.
   if(entry.receipt&&error?.code!=='GROUP_RESTORE_SYNC_PENDING')throw recoverySyncError();
   throw error;
  }finally{entry.busy=false;}
 }
 return {restore,status};
}
