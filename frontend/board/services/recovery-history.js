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
 const rows=await api.rpc('wm_board_recovery_history',{p_tab:tab,...bounds},{freshRead:true});
 const seen=new Set();
 if(!Array.isArray(rows))throw new ApiError('Invalid recovery history response.');
 return rows.map(r=>{
  const time=Date.parse(r?.occurred_at),rev=Date.parse(r?.updated_at);
  const key=r?.type+':'+r?.id;
  if(!validUuid(r?.id)||!validUuid(r?.board_id)||!['Boards','Items'].includes(r?.type)||
     (tab==='trash'&&!['Boards','Items'].includes(r.type))||(r.type==='Boards'&&r.id!==r.board_id)||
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
 const rows=await api.rpc('wm_r143_group_history_v2',{p_workspace_id:workspaceId,p_tab:tab,...bounds},{freshRead:true});
 if(!Array.isArray(rows))throw new ApiError('Invalid group history response.',409);
 const seen=new Set();return rows.map(r=>{
  const time=Date.parse(r?.occurred_at);
  if(!validUuid(r?.id)||!validUuid(r?.board_id)||r.type!=='Groups'||r.workspace_id!==workspaceId||r.tab!==tab||
     typeof r.title!=='string'||typeof r.board_name!=='string'||typeof r.can_restore!=='boolean'||r.can_delete!==false||
     !Number.isFinite(time)||compareRecoveryRevisions(r.updated_at,r.occurred_at)!==0||seen.has(r.id)||
     (tab==='archive'&&(time<Date.parse(bounds.p_from)||time>=Date.parse(bounds.p_to))))throw new ApiError('Invalid group history record.',409);
  seen.add(r.id);return {...r,workspace_name:workspaceName,date:new Date(time).toLocaleString()};
 });
}
/** Revision 143 deleted-column trash. Shares the group-history contract so the
 * Trash window can merge columns, boards and groups into one list. Every field
 * is re-checked here; the server response is data, not trusted shape. */
export async function readTrashColumnHistory(api,{workspaceId,workspaceName='',tab='trash'}={}){
 if(!validUuid(workspaceId)||!['archive','trash'].includes(tab))
  throw new ApiError('Invalid column history scope.',403);
 if(tab!=='trash')return [];
 const rows=await api.rpc('wm_r143_column_history_v1',
  {p_workspace_id:workspaceId,p_tab:tab},{freshRead:true});
 if(!Array.isArray(rows))throw new ApiError('Invalid column history response.',409);
 const seen=new Set();
 return rows.map(r=>{
  const time=Date.parse(r?.occurred_at);
  if(!validUuid(r?.id)||!validUuid(r?.board_id)||r.type!=='Columns'||
     r.workspace_id!==workspaceId||r.tab!=='trash'||
     typeof r.title!=='string'||typeof r.board_name!=='string'||
     typeof r.can_restore!=='boolean'||typeof r.can_delete!=='boolean'||
     !Number.isSafeInteger(r.value_count)||r.value_count<0||
     !Number.isFinite(time)||compareRecoveryRevisions(r.updated_at,r.occurred_at)!==0||
     seen.has(r.id))
   throw new ApiError('Invalid column history record.',409);
  seen.add(r.id);
  return {...r,workspace_name:workspaceName,date:new Date(time).toLocaleString(),
   actor_name:typeof r.actor_name==='string'?r.actor_name:''};
 });
}
/** Permanent deletion of one trashed column snapshot. */
export async function purgeTrashColumn(api,{workspaceId,deletionId}={}){
 if(!validUuid(workspaceId)||!validUuid(deletionId))
  throw new ApiError('Invalid column purge scope.',400);
 const receipt=await api.rpc('wm_r143_column_purge_v1',
  {p_workspace_id:workspaceId,p_deletion_id:deletionId});
 if(receipt?.action!=='purge'||receipt?.deletion_id!==deletionId)
  throw new ApiError('Permanent deletion could not be verified.',409);
 return receipt;
}
export async function mutateEmptyGroup(api,{workspaceId,boardId,groupId,revision,action,expectedItemCount=null}){
 if(![workspaceId,boardId,groupId].every(validUuid)||typeof revision!=='string'||!Number.isFinite(Date.parse(revision))||!['archive','trash','restore'].includes(action))throw new ApiError('Invalid group recovery request.',400);
 if(action!=='restore'&&(!Number.isSafeInteger(expectedItemCount)||expectedItemCount<0)||action==='restore'&&expectedItemCount!==null)throw new ApiError('Invalid recovery item count.',400);
 const result=await api.rpc('wm_r143_group_lifecycle_v2',{p_workspace_id:workspaceId,p_board_id:boardId,p_group_id:groupId,p_expected_updated_at:revision,p_action:action,p_expected_item_count:expectedItemCount});
 if(result?.boardId!==boardId||result?.groupId!==groupId||result?.action!==action||typeof result.updatedAt!=='string'||!Number.isFinite(Date.parse(result.updatedAt))||!Number.isSafeInteger(result.itemCount)||result.itemCount<0||(action!=='restore'&&result.itemCount!==expectedItemCount))throw new ApiError('Group recovery receipt uncertain; refresh before retrying.',409);
 return result;
}

/** R143E4C: PostgreSQL revisions retain microseconds. Date.parse alone
 * collapses distinct revisions within the same millisecond. Preserve raw CAS
 * strings on writes, compare normalized instants only for reconciliation. */
function recoveryRevisionMicros(value){
 if(typeof value!=='string')return null;
 const match=/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2})$/.exec(value);
 if(!match)return null;
 const whole=Date.parse(match[1]+match[3]);
 if(!Number.isFinite(whole))return null;
 return BigInt(whole)*1000n+BigInt((match[2]||'').padEnd(6,'0'));
}
export function compareRecoveryRevisions(left,right){
 const a=recoveryRevisionMicros(left),b=recoveryRevisionMicros(right);
 if(a===null||b===null)return null;
 return a<b?-1:a>b?1:0;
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
 return group?.board_id===row.board_id&&receipt?.action==='restore'&&receipt.boardId===row.board_id&&receipt.groupId===row.id&&
  compareRecoveryRevisions(group.updated_at,receipt.updatedAt)===0&&
  Number.isSafeInteger(group.total_item_count)&&group.total_item_count===receipt.itemCount&&
  (receipt.itemCount===0?(!count||count.total_count===0):count?.total_count===receipt.itemCount);
}
// Only rows from the same signed group identity and at or before the archive
// CAS used by a confirmed restoration may be treated as superseded. Equal or
// newer restore revisions, malformed records and foreign rows remain visible.
function sameRecoveryIdentity(candidate,row,workspaceId){
 return row?.workspace_id===workspaceId&&candidate?.type==='Groups'&&candidate.id===row.id&&candidate.board_id===row.board_id&&
  candidate.workspace_id===workspaceId&&['archive','trash'].includes(candidate.tab)&&
  compareRecoveryRevisions(candidate.updated_at,candidate.occurred_at)===0&&
  Number.isSafeInteger(candidate.item_count)&&candidate.item_count>=0;
}
export function isSupersededRecoveryRow(candidate,row,receipt,workspaceId){
 if(!sameRecoveryIdentity(candidate,row,workspaceId)||receipt?.action!=='restore'||receipt.groupId!==row.id||receipt.boardId!==row.board_id||
    compareRecoveryRevisions(receipt.updatedAt,row.updated_at)!==1||receipt.itemCount!==row.item_count)return false;
 const toArchive=compareRecoveryRevisions(candidate.updated_at,row.updated_at);
 return (toArchive===-1||toArchive===0&&candidate.item_count===row.item_count&&candidate.tab===row.tab)&&
    compareRecoveryRevisions(candidate.updated_at,receipt.updatedAt)===-1;
}
const recoverySyncError=({historySnapshot=null,reason='verification-pending',reads=0}={})=>{
 const error=new ApiError('Restore accepted; board and recovery history have not reconciled. Recheck without restoring again.',409,'GROUP_RESTORE_SYNC_PENDING');
 // Only a fully authorized history read can be published; null means no such read.
 error.historySnapshot=historySnapshot;error.recoveryDiagnostic={reason,reads};
 return error;
};
/** R143E4C: retain per-scope restore receipts and a monotonic lifecycle
 * boundary. Do not retry writes or suppress a row based on a receipt alone.
 * Only a fresh active board at the exact restore revision/count can reconcile
 * a superseded recovery history row. A newer archive/trash always wins. */
export function createGroupRestoreReconciler({wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),delays=[0,250,750,1500,2500]}={}){
 const attempts=new Map(),latest=new Map();
 const scopeKey=({userId,workspaceId,row})=>JSON.stringify([userId,workspaceId,row.board_id,row.id]);
 const keyFor=scope=>JSON.stringify([scopeKey(scope),recoveryRevisionMicros(scope.row.updated_at)?.toString()??scope.row.updated_at]);
 const denied=error=>[401,403,404].includes(Number(error?.status))||error?.code==='42501';
 function remember(scope,receipt,original=null){
  const key=scopeKey(scope),prior=latest.get(key);
  if(recoveryRevisionMicros(receipt.updatedAt)===null)return;
  if(prior&&compareRecoveryRevisions(receipt.updatedAt,prior.receipt.updatedAt)!==1)return;
  if(!prior&&latest.size>=256)return; // bounded; CAS stays authoritative even if no boundary can be retained
  latest.set(key,{receipt,original});
 }
 function noteLifecycle({userId,workspaceId,receipt,previousRevision}){
  if(![userId,workspaceId,receipt?.boardId,receipt?.groupId].every(validUuid)||
     !['archive','trash'].includes(receipt?.action)||!Number.isSafeInteger(receipt?.itemCount)||receipt.itemCount<0||
     compareRecoveryRevisions(receipt.updatedAt,previousRevision)!==1)return false;
  const scope={userId,workspaceId,row:{board_id:receipt.boardId,id:receipt.groupId}};
  const prior=latest.get(scopeKey(scope));
  if(prior&&compareRecoveryRevisions(receipt.updatedAt,prior.receipt.updatedAt)===-1)return false;
  if(prior&&compareRecoveryRevisions(receipt.updatedAt,prior.receipt.updatedAt)===0&&receipt.action!==prior.receipt.action)return false;
  remember(scope,receipt);
  return true;
 }
 function observeNewer(scope,history){
  const prior=latest.get(scopeKey(scope));
  if(!prior||!sameRecoveryIdentity(history,scope.row,scope.workspaceId)||
     compareRecoveryRevisions(history.updated_at,prior.receipt.updatedAt)!==1)return false;
  remember(scope,{action:history.tab,boardId:history.board_id,groupId:history.id,updatedAt:history.updated_at,itemCount:history.item_count});
  return true;
 }
 function currentReceipt(scope,receipt){
  const prior=latest.get(scopeKey(scope));
  // No boundary retained after bounded capacity: use the exact attempt only.
  return !prior||(prior.receipt.action==='restore'&&compareRecoveryRevisions(prior.receipt.updatedAt,receipt.updatedAt)===0);
 }
 const status=scope=>{
  const attempt=attempts.get(keyFor(scope)),prior=latest.get(scopeKey(scope));
  if(attempt?.busy)return 'busy';
  if(prior){
   const order=compareRecoveryRevisions(scope.row.updated_at,prior.receipt.updatedAt);
   if(order===-1||order===0&&prior.receipt.action==='restore'){
    if(!attempt?.receipt||!currentReceipt(scope,attempt.receipt))return 'superseded';
   }
  }
  return attempt?.receipt?'receipt':attempt?'uncertain':null;
 };
 /** Reconcile a newly loaded dialog history, including reopening the dialog.
  * Each affected board is freshly read after the history response. Retain
  * uncertainty; never filter a new archive, foreign row or failed proof. */
 async function reconcileHistory({userId,workspaceId,history,verify,readBoard}){
  if(!validUuid(userId)||!validUuid(workspaceId)||!Array.isArray(history))throw new ApiError('Signed group recovery scope is invalid.',403);
  await verify();
  for(const row of history){
   if(row?.type==='Groups'&&row.workspace_id===workspaceId&&validUuid(row.id)&&validUuid(row.board_id))
    observeNewer({userId,workspaceId,row},row);
  }
  const candidates=[],boards=new Map();
  for(const row of history){
   if(row?.type!=='Groups'||row.workspace_id!==workspaceId||!validUuid(row.id)||!validUuid(row.board_id))continue;
   const scope={userId,workspaceId,row},entry=latest.get(scopeKey(scope));
   if(!entry?.original||!isSupersededRecoveryRow(row,entry.original,entry.receipt,workspaceId))continue;
   if(!boards.has(row.board_id)){
    await verify();
    let detail=null;try{detail=await readBoard(row.board_id);}catch(error){if(denied(error))throw error;}
    await verify();boards.set(row.board_id,detail);
   }
   if(isRestoredGroupSnapshot(boards.get(row.board_id),entry.original,entry.receipt,workspaceId))
    candidates.push({row,scope,entry});
  }
  await verify();
  const omit=new Set(candidates.filter(c=>latest.get(scopeKey(c.scope))===c.entry).map(c=>c.row));
  return {rows:history.filter(row=>!omit.has(row)),supersededCount:omit.size};
 }
 async function restore({api,userId,workspaceId,row,filter,verify,afterCommit=async()=>{},readBoard,loadHistory,isPublished=()=>true}){
  if(!validUuid(userId)||!validUuid(workspaceId)||!validUuid(row?.id)||!validUuid(row?.board_id)||row.workspace_id!==workspaceId||
     row.type!=='Groups'||row.can_restore!==true||!Number.isSafeInteger(row.item_count)||row.item_count<0||!['archive','trash'].includes(row.tab)||filter?.tab!==row.tab||
     recoveryRevisionMicros(row.updated_at)===null||compareRecoveryRevisions(row.updated_at,row.occurred_at)!==0)
   throw new ApiError('Signed group recovery scope is invalid.',403);
  if(row.tab==='archive'){
   const bounds=recoveryMonthBounds(filter.year,filter.month);
   if(Date.parse(row.updated_at)<Date.parse(bounds.p_from)||Date.parse(row.updated_at)>=Date.parse(bounds.p_to))
    throw new ApiError('Recovery period changed.',409);
  }
  await verify();
  const scope={userId,workspaceId,row},key=keyFor(scope);
  let entry=attempts.get(key);
  if(entry?.busy)throw new ApiError('Group recovery is already being verified.',409,'GROUP_RESTORE_IN_PROGRESS');
  if(status(scope)==='superseded')throw new ApiError('This recovery revision has been superseded. Reopen history to review the newest record.',409,'GROUP_RESTORE_SUPERSEDED');
  if(entry&&!entry.receipt)throw new ApiError('Previous restore outcome is uncertain. Refresh the board and review before retrying.',409,'GROUP_RESTORE_OUTCOME_UNCERTAIN');
  if(!entry){
   if(attempts.size>=256)throw new ApiError('Recovery verification limit reached. Refresh and review before retrying.',409);
   entry={busy:true,receipt:null};attempts.set(key,entry);
  }else entry.busy=true;
  try{
   if(!entry.receipt)entry.receipt=await mutateEmptyGroup(api,{workspaceId,boardId:row.board_id,groupId:row.id,revision:row.updated_at,action:'restore'});
   const receipt=entry.receipt;
   if(row.item_count!==receipt.itemCount||compareRecoveryRevisions(receipt.updatedAt,row.updated_at)!==1)throw recoverySyncError();
   remember(scope,receipt,{...row});
   await verify();await afterCommit();await verify();
   let historySnapshot=null,reason='verification-pending',reads=0;
   for(const delay of delays){
    if(delay)await wait(delay);
    await verify();reads++;
    let detail=null,history=null;
    try{detail=await readBoard(receipt);}catch(error){if(denied(error))throw error;}
    await verify();
    try{history=await loadHistory(filter);}catch(error){if(denied(error))throw error;}
    await verify();
    if(Array.isArray(history))historySnapshot=history;
    const matching=Array.isArray(history)?history.filter(r=>r.type==='Groups'&&r.id===row.id):[];
    const newer=matching.some(r=>observeNewer(scope,r));
    if(newer||!currentReceipt(scope,receipt)){reason='history-newer-revision';break;}
    const boardConfirmed=isRestoredGroupSnapshot(detail,row,receipt,workspaceId);
    let superseded=0,verifiedHistory=history;
    if(matching.length&&boardConfirmed&&matching.every(r=>isSupersededRecoveryRow(r,row,receipt,workspaceId))){
     // A second fresh board read, after the contradictory history response,
     // is required before excluding anything from the displayed history.
     try{detail=await readBoard(receipt);}catch(error){if(denied(error))throw error;detail=null;}
     await verify();
     if(isRestoredGroupSnapshot(detail,row,receipt,workspaceId)&&currentReceipt(scope,receipt)&&isPublished(receipt)){
      const set=new Set(matching);verifiedHistory=history.filter(r=>!set.has(r));superseded=matching.length;
     }
    }
    const historyClear=Array.isArray(verifiedHistory)&&!verifiedHistory.some(r=>r.type==='Groups'&&r.id===row.id);
    const finalBoard=isRestoredGroupSnapshot(detail,row,receipt,workspaceId);
    reason=!Array.isArray(history)?'history-read-unavailable':
      !finalBoard?'board-snapshot-unverified':!isPublished(receipt)?'board-publication-pending':
      !historyClear?'history-still-contains-group':'verified';
    if(reason==='verified'&&currentReceipt(scope,receipt))return {verifiedHistory,receipt,verifiedBoard:detail.board,supersededCount:superseded};
   }
   await verify();
   throw recoverySyncError({historySnapshot,reason,reads});
  }catch(error){
   if(entry.receipt&&error?.code!=='GROUP_RESTORE_SYNC_PENDING')throw recoverySyncError();
   throw error;
  }finally{entry.busy=false;}
 }
 return {restore,status,noteLifecycle,reconcileHistory};
}
