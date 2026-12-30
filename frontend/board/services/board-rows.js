/** CP-BOARD-ROWS-01: Monday-style board and row actions.
 * Thin, validated adapters over the signed SQL contracts in
 * 20261230160000_cp_board_rows_01_monday_actions.sql. The server is the
 * authority for access, Trash and column matching; the client only checks
 * shapes and refuses receipts that do not match the request.
 */
import {ApiError} from '../../session.js';
import {validUuid} from '../../data.js';

export const ROW_ACTIONS=Object.freeze(['duplicate','archive','unarchive','trash','restore','purge','move_group','move_board']);
export const ROW_LIMIT=100;
export const BOARD_LIFECYCLE_ACTIONS=Object.freeze(['archive','trash','restore']);

const uncertain=()=>new ApiError('The result could not be verified. Refresh the board before trying again.',409);

function selection(itemIds){
 if(!Array.isArray(itemIds)||itemIds.length<1||itemIds.length>ROW_LIMIT||
    new Set(itemIds).size!==itemIds.length||!itemIds.every(validUuid))
  throw new ApiError('Select between 1 and '+ROW_LIMIT+' items.',400);
 return [...itemIds];
}

/** Runs one row action on the selected items of an ordinary board. */
export async function boardRowsAction(api,boardId,action,itemIds,options={}){
 if(!validUuid(boardId)||!ROW_ACTIONS.includes(action))throw new ApiError('Unsupported row action.',400);
 const ids=selection(itemIds);
 const payload={};
 if(action==='move_group'){
  if(!validUuid(options.groupId))throw new ApiError('Choose a group.',400);
  payload.groupId=options.groupId;
 }
 if(action==='move_board'){
  if(!validUuid(options.destinationBoardId)||!validUuid(options.destinationGroupId)||
     options.destinationBoardId===boardId||!Number.isSafeInteger(options.expectedDroppedValues)||options.expectedDroppedValues<0)
   throw new ApiError('Choose another board and one of its groups.',400);
  Object.assign(payload,{destinationBoardId:options.destinationBoardId,destinationGroupId:options.destinationGroupId,
   expectedDroppedValues:options.expectedDroppedValues});
 }
 const receipt=await api.rpc('wm_board_rows_v1',{p_board_id:boardId,p_action:action,p_item_ids:ids,p_options:payload},{retryUnauthorized:false});
 if(receipt?.boardId!==boardId||receipt.action!==action||!Number.isSafeInteger(receipt.changed)||receipt.changed<0||
    !Array.isArray(receipt.createdIds)||!receipt.createdIds.every(validUuid)||
    (action==='duplicate'&&receipt.createdIds.length!==receipt.changed))throw uncertain();
 return receipt;
}

/** What a move to another board keeps and drops, before asking the person. */
export async function boardRowsMovePreview(api,boardId,itemIds,destinationBoardId){
 if(!validUuid(boardId)||!validUuid(destinationBoardId)||boardId===destinationBoardId)throw new ApiError('Choose another board.',400);
 const ids=selection(itemIds);
 const result=await api.rpc('wm_board_rows_move_preview_v1',{p_board_id:boardId,p_item_ids:ids,p_destination_board_id:destinationBoardId},{freshRead:true});
 const names=value=>Array.isArray(value)&&value.every(x=>typeof x==='string');
 if(result?.boardId!==boardId||result.destinationBoardId!==destinationBoardId||!Number.isSafeInteger(result.droppedValues)||
    result.droppedValues<0||!names(result.droppedColumns)||!names(result.matchedColumns)||
    !(result.blocked===null||typeof result.blocked==='string'))throw uncertain();
 return result;
}

/** Updates and subitems of the selected items, for Export to Excel. */
export async function boardRowsExportExtras(api,boardId,itemIds,{updates=false,subitems=false}={}){
 if(!validUuid(boardId)||!Array.isArray(itemIds)||itemIds.length<1||itemIds.length>2000||!itemIds.every(validUuid))
  throw new ApiError('Export between 1 and 2,000 items.',400);
 if(!updates&&!subitems)return {updates:[],subitems:[]};
 const result=await api.rpc('wm_board_rows_export_v1',{p_board_id:boardId,p_item_ids:itemIds,p_updates:!!updates,p_subitems:!!subitems},{freshRead:true});
 if(result?.boardId!==boardId||!Array.isArray(result.updates)||!Array.isArray(result.subitems))throw uncertain();
 return {updates:result.updates,subitems:result.subitems};
}

/** Archived (one month) or trashed (all) items of one board for the recovery dialog. */
export async function boardRowsHistory(api,{boardId,workspaceId,workspaceName='',tab,year,month}){
 if(!validUuid(boardId)||!validUuid(workspaceId)||!['archive','trash'].includes(tab))throw new ApiError('Invalid item history scope.',403);
 let from=null,to=null;
 if(tab==='archive'){
  if(!Number.isInteger(year)||!Number.isInteger(month)||month<1||month>12)throw new ApiError('Invalid history month.',400);
  from=new Date(year,month-1,1).toISOString();to=new Date(year,month,1).toISOString();
 }
 const rows=await api.rpc('wm_board_rows_history_v1',{p_board_id:boardId,p_tab:tab,p_from:from,p_to:to},{freshRead:true});
 if(!Array.isArray(rows))throw new ApiError('Invalid item history response.',409);
 const seen=new Set();
 return rows.map(r=>{
  const time=Date.parse(r?.occurred_at);
  if(!validUuid(r?.id)||r.board_id!==boardId||r.workspace_id!==workspaceId||r.type!=='Items'||r.tab!==tab||
     typeof r.title!=='string'||typeof r.board_name!=='string'||typeof r.can_restore!=='boolean'||
     typeof r.can_delete!=='boolean'||!Number.isFinite(time)||seen.has(r.id))
   throw new ApiError('Invalid item history record.',409);
  seen.add(r.id);
  return {...r,workspace_name:workspaceName,date:new Date(time).toLocaleString(),
   actor_name:typeof r.actor_name==='string'?r.actor_name:''};
 });
}

/** Read-only details of an archived or trashed item ("View" in Trash). */
export async function boardTrashItemView(api,itemId){
 if(!validUuid(itemId))throw new ApiError('Invalid item.',400);
 const result=await api.rpc('wm_board_trash_item_view_v1',{p_item_id:itemId},{freshRead:true});
 if(result?.id!==itemId||typeof result.title!=='string'||!Array.isArray(result.columns))throw uncertain();
 return result;
}

/** Archive, delete (to Trash) or restore a whole board. Board owners only. */
export async function boardLifecycle(api,board,action){
 if(!validUuid(board?.id)||!BOARD_LIFECYCLE_ACTIONS.includes(action)||!['active','archived','trashed'].includes(board?.status))
  throw new ApiError('This board action is not available.',400);
 const receipt=await api.rpc('wm_board_lifecycle_v2',{p_board_id:board.id,p_action:action,p_expected_status:board.status},{retryUnauthorized:false});
 const expected=action==='archive'?'archived':action==='trash'?'trashed':'active';
 if(receipt?.boardId!==board.id||receipt.action!==action||receipt.status!==expected||receipt.previousStatus!==board.status)throw uncertain();
 return receipt;
}

