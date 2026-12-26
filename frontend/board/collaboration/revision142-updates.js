import {BOARD_UPDATE_TEXT_LIMIT} from "./board-update-limits.js";
/** Signed, scoped text updates. Never use the legacy write RPC as a fallback. */
import {ApiError} from '../../session.js';
import {validUuid} from '../../data.js';
const MAX=50;
function scope(boardId,itemId){if(!validUuid(boardId)||!validUuid(itemId))throw new ApiError('Invalid item update scope.',400);}
function normalizeRow(row,boardId,itemId){
 if(row?.boardId!==boardId||row?.itemId!==itemId||typeof row.id!=='string'||!/^[1-9][0-9]{0,18}$/.test(row.id)||!validUuid(row.authorId)||typeof row.body!=='string'||!row.body.trim()||Array.from(row.body).length>BOARD_UPDATE_TEXT_LIMIT||typeof row.createdAt!=='string'||!Number.isFinite(Date.parse(row.createdAt)))throw new ApiError('Invalid signed update receipt.',409);
 return {id:row.id,body:row.body,createdAt:row.createdAt,authorId:row.authorId};
}
export async function loadRevision142Updates(api,boardId,itemId){
 scope(boardId,itemId);
 let raw;
 try{raw=await api.rpc('wm_r142_item_updates_read_v1',{p_board_id:boardId,p_item_id:itemId});}
 catch(err){if(err?.code==='PGRST202'||err?.status===404)return {status:'LOCKED',updates:[],files:[],canPost:false,filesAvailable:false};throw err;}
 if(raw?.boardId!==boardId||raw?.itemId!==itemId||typeof raw.canPost!=='boolean'||typeof raw.hasMore!=='boolean'||!Array.isArray(raw.updates)||raw.updates.length>MAX)throw new ApiError('Invalid signed update window.',409);
 const updates=raw.updates.map(row=>normalizeRow(row,boardId,itemId));
 if(new Set(updates.map(u=>u.id)).size!==updates.length)throw new ApiError('Duplicate update receipt.',409);
 return {status:'VERIFIED_READ',updates,canPost:raw.canPost,hasMore:raw.hasMore,files:[],filesAvailable:false};
}
export async function postRevision142Update(api,boardId,itemId,body){
 scope(boardId,itemId);if(typeof body!=='string'||!body.trim()||Array.from(body.trim()).length>BOARD_UPDATE_TEXT_LIMIT)throw new ApiError('Update must contain 1–46000 characters.',400);
 const raw=await api.rpc('wm_r142_item_update_post_v1',{p_board_id:boardId,p_item_id:itemId,p_body:body.trim()},{retryUnauthorized:false});
 const receipt=normalizeRow(raw,boardId,itemId);
 if(receipt.body!==body.trim())throw new ApiError('Update body receipt mismatch.',409);
 return receipt;
}
