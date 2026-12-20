/** Ordinary-board operations: compare-and-swap, exact signed receipts, no mutation retry. */
import {validUuid} from '../../data.js';
import {ApiError} from '../../session.js';
import {normalizeGroupAccent} from '../presentation/group-color.js';
const conflict=()=>new ApiError('The operation could not be verified. Refresh and inspect the board before trying again.',409);
function identity(boardId,group){
 if(!validUuid(boardId)||!validUuid(group?.id)||!Number.isFinite(Date.parse(group.updated_at)))throw conflict();
}
export async function signedGroupDestinations(api,boardId,group){
 identity(boardId,group);
 const result=await api.rpc('wm_group_destinations_v1',{p_board_id:boardId,p_group_id:group.id},{freshRead:true});
 if(result?.boardId!==boardId||result?.groupId!==group.id||!Array.isArray(result.destinations)||
    result.destinations.some(id=>!validUuid(id)||id===boardId)||new Set(result.destinations).size!==result.destinations.length)throw conflict();
 return {ids:result.destinations,reason:typeof result.reason==='string'?result.reason:null};
}
export async function signedGroupOperation(api,boardId,group,action,destination=null){
 identity(boardId,group);
 if(!['move','items','updates'].includes(action)||(action==='move'?(!validUuid(destination)||destination===boardId):destination!==null))throw conflict();
 const receipt=await api.rpc('wm_group_operation_v1',{p_board_id:boardId,p_group_id:group.id,
  p_expected_updated_at:group.updated_at,p_action:action,p_destination_id:destination},{retryUnauthorized:false});
 if(receipt?.boardId!==boardId||receipt.sourceGroupId!==group.id||receipt.action!==action||
    receipt.destinationId!==(destination||boardId)||!validUuid(receipt.groupId)||
    (action==='move'?receipt.groupId!==group.id:receipt.groupId===group.id))throw conflict();
 return receipt;
}
export async function signedGroupAppearance(api,boardId,group,{title,accent}){
 identity(boardId,group);
 const color=normalizeGroupAccent(accent),name=String(title??'').trim();
 if(!color||!name||Array.from(name).length>120)throw conflict();
 const receipt=await api.rpc('wm_r142_group_appearance_v1',{p_board_id:boardId,p_group_id:group.id,
  p_expected_updated_at:group.updated_at,p_title:name,p_accent_color:color},{retryUnauthorized:false});
 if(receipt?.boardId!==boardId||receipt.groupId!==group.id||receipt.title!==name||
    normalizeGroupAccent(receipt.accentColor)!==color||!Number.isFinite(Date.parse(receipt.updatedAt)))throw conflict();
 return receipt;
}
/** Require source and destination fresh snapshots, not merely a mutation receipt. */
export function assertGroupOperationReadback({source,destination,workspaceId,boardId,group,receipt,action,target}){
 const matches=(snapshot,id)=>snapshot?.board?.id===id&&snapshot.board.workspace_id===workspaceId&&snapshot.board.status==='active'&&Array.isArray(snapshot.groups);
 if(!matches(source,boardId)||!matches(destination,target||boardId))throw conflict();
 const original=source.groups.find(row=>row.id===group.id);
 const saved=destination.groups.find(row=>row.id===receipt.groupId);
 if(!saved||(action==='move'?original:!original)||!Number.isSafeInteger(group.total_item_count)||group.total_item_count<0||
    saved.total_item_count!==group.total_item_count)throw conflict();
 return saved;
}
