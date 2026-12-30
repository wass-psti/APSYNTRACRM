import {BOARD_UPDATE_TEXT_LIMIT} from "./board-update-limits.js";
/** Bounded, signed Board update counts and cursor history. */
import {loadRevision142Updates,postRevision142Update} from "./revision142-updates.js";
export {postRevision142Update};
import {ApiError} from '../../session.js';
import {validUuid} from '../../data.js';
const MAX=50;
function scope(boardId,itemId){if(!validUuid(boardId)||!validUuid(itemId))throw new ApiError('Invalid item update scope.',400);}
function normalizeRow(row,boardId,itemId){
 if(row?.boardId!==boardId||row?.itemId!==itemId||typeof row.id!=='string'||!/^[1-9][0-9]{0,18}$/.test(row.id)||!validUuid(row.authorId)||typeof row.body!=='string'||!row.body.trim()||Array.from(row.body).length>BOARD_UPDATE_TEXT_LIMIT||typeof row.createdAt!=='string'||!Number.isFinite(Date.parse(row.createdAt)))throw new ApiError('Invalid signed update receipt.',409);
 return {id:row.id,body:row.body,createdAt:row.createdAt,authorId:row.authorId};
}
const validCount=value=>typeof value==='string'&&/^(0|[1-9][0-9]{0,18})$/.test(value);
function normalizeWindow(raw,boardId,itemId,{paged=false}={}){
 if(raw?.boardId!==boardId||raw?.itemId!==itemId||typeof raw.canPost!=='boolean'||typeof raw.hasMore!=='boolean'||!Array.isArray(raw.updates)||raw.updates.length>MAX)throw new ApiError('Invalid signed update window.',409);
 const updates=raw.updates.map(row=>normalizeRow(row,boardId,itemId));
 if(new Set(updates.map(u=>u.id)).size!==updates.length||(raw.hasMore&&updates.length!==MAX))throw new ApiError('Invalid update page receipt.',409);
 if(paged&&(!validCount(raw.totalCount)||BigInt(raw.totalCount)<BigInt(updates.length)))throw new ApiError('Invalid signed update count.',409);
 return {status:'VERIFIED_READ',updates,canPost:raw.canPost,hasMore:raw.hasMore,
  totalCount:paged?raw.totalCount:undefined,paged,files:[],filesAvailable:false};
}
const unavailable=err=>err?.code==='PGRST202'||err?.status===404;
export async function loadBoardUpdateHistory(api,boardId,itemId,before=null){
 scope(boardId,itemId);
 if(before&&(typeof before.id!=='string'||!/^[1-9][0-9]{0,18}$/.test(before.id)||typeof before.createdAt!=='string'||!Number.isFinite(Date.parse(before.createdAt))))throw new ApiError('Invalid history cursor.',400);
 try{
  const raw=await api.rpc('wm_board_item_updates_page_v1',{p_board_id:boardId,p_item_id:itemId,
   p_before_at:before?.createdAt??null,p_before_id:before?.id??null});
  return normalizeWindow(raw,boardId,itemId,{paged:true});
 }catch(err){
  // During a rolling deployment, keep the original signed first page usable.
  // Never pretend the original 50-row window is a complete history.
  if(before||!unavailable(err))throw err;
 }
 return {...await loadRevision142Updates(api,boardId,itemId),paged:false};
}
export async function loadBoardUpdateCountSnapshot(api,boardId,itemIds){
 if(!validUuid(boardId)||!Array.isArray(itemIds)||!itemIds.length||itemIds.length>500||itemIds.some(id=>!validUuid(id))||new Set(itemIds).size!==itemIds.length)throw new ApiError('Invalid update count batch.',400);
 const raw=await api.rpc('wm_board_item_update_counts_v1',{p_board_id:boardId,p_item_ids:itemIds});
 if(raw?.boardId!==boardId||!Array.isArray(raw.counts)||raw.counts.length!==itemIds.length)throw new ApiError('Invalid signed count batch.',409);
 const expected=new Set(itemIds),counts=new Map(),latestCreatedAt=new Map(),checklists=new Map();
 for(const row of raw.counts){
  if(!expected.delete(row?.itemId)||!validCount(row.count))throw new ApiError('Invalid signed count receipt.',409);
  counts.set(row.itemId,row.count);
  if(row.checklist!==undefined){
   const {done,total}=row.checklist||{};
   if(!Number.isInteger(done)||!Number.isInteger(total)||done<0||done>total)throw new ApiError('Invalid signed checklist progress.',409);
   checklists.set(row.itemId,{done,total});
  }
  if(row.latestCreatedAt!==undefined){
   if(row.count==='0'?row.latestCreatedAt!==null:typeof row.latestCreatedAt!=='string'||!Number.isFinite(Date.parse(row.latestCreatedAt)))throw new ApiError('Invalid signed update recency.',409);
   latestCreatedAt.set(row.itemId,row.latestCreatedAt);
  }
 }
 return {counts,latestCreatedAt,checklists};
}
export async function loadBoardUpdateCounts(api,boardId,itemIds){
 return (await loadBoardUpdateCountSnapshot(api,boardId,itemIds)).counts;
}
