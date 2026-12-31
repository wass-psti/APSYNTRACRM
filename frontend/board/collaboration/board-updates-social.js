import {BOARD_UPDATE_TEXT_LIMIT} from "./board-update-limits.js";
/** Scoped thread, reaction and read-receipt contracts; v3 rolling fallback. */
import {ApiError} from '../../session.js';
import {validUuid} from '../../data.js';
import {loadBoardUpdateFilesHistory,normalizeFileUpdateRow} from './board-updates-files.js';
const invalid=()=>new ApiError('Invalid signed update collaboration receipt.',409);
const id=value=>typeof value==='string'&&/^[1-9][0-9]{0,18}$/.test(value);
const time=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
const count=value=>Number.isSafeInteger(value)&&value>=0;
export const BOARD_UPDATE_REACTIONS=Object.freeze(['like','love','celebrate','support','insightful','eyes']);
function scope(boardId,itemId,updateId=null){if(!validUuid(boardId)||!validUuid(itemId)||(updateId!==null&&!id(updateId)))throw new ApiError('Invalid update collaboration scope.',400);}
function args(boardId,itemId,updateId){scope(boardId,itemId,updateId);if(!id(updateId))throw invalid();return {p_board_id:boardId,p_item_id:itemId,p_update_id:updateId};}
function receipt(raw,boardId,itemId,updateId){if(raw?.boardId!==boardId||raw?.itemId!==itemId||raw?.updateId!==updateId)throw invalid();return normalizeSocial(raw.social);}
export function normalizeSocial(value){
 if(!value||!count(value.replyCount)||!count(value.seenCount)||typeof value.seenByMe!=='boolean'||!value.reactions||typeof value.reactions!=='object'||Array.isArray(value.reactions)||Object.entries(value.reactions).some(([key,n])=>!BOARD_UPDATE_REACTIONS.includes(key)||!count(n)||n===0)||(value.myReaction!==null&&(!BOARD_UPDATE_REACTIONS.includes(value.myReaction)||!value.reactions[value.myReaction]))||(value.seenByMe&&value.seenCount===0))throw invalid();
 return {replyCount:value.replyCount,reactions:{...value.reactions},myReaction:value.myReaction,seenCount:value.seenCount,seenByMe:value.seenByMe};
}
export function normalizeUpdateReply(value){
 if(!validUuid(value?.id)||!validUuid(value.authorId)||!time(value.createdAt)||typeof value.body!=='string'||!value.body.trim()||Array.from(value.body).length>BOARD_UPDATE_TEXT_LIMIT)throw invalid();
 return {id:value.id,authorId:value.authorId,body:value.body,createdAt:value.createdAt};
}
export async function loadBoardUpdateSocialHistory(api,boardId,itemId,before=null){
 scope(boardId,itemId);if(before&&(!id(before.id)||!time(before.createdAt)))throw invalid();
 let raw;
 try{raw=await api.rpc('wm_board_item_updates_page_v4',{p_board_id:boardId,p_item_id:itemId,p_before_at:before?.createdAt??null,p_before_id:before?.id??null});}
 catch(error){if(error?.code!=='PGRST202'&&error?.status!==404)throw error;return {...await loadBoardUpdateFilesHistory(api,boardId,itemId,before),socialEnabled:false};}
 return normalizeSocialHistoryWindow(raw,boardId,itemId);
}
export function normalizeSocialHistoryWindow(raw,boardId,itemId){
 if(raw?.boardId!==boardId||raw?.itemId!==itemId||raw.richEnabled!==true||raw.attachmentsEnabled!==true||raw.socialEnabled!==true||typeof raw.canPost!=='boolean'||typeof raw.hasMore!=='boolean'||!Array.isArray(raw.updates)||raw.updates.length>50||(raw.hasMore&&raw.updates.length!==50)||typeof raw.totalCount!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(raw.totalCount)||BigInt(raw.totalCount)<BigInt(raw.updates.length))throw invalid();
 const updates=raw.updates.map(value=>({...normalizeFileUpdateRow(value,boardId,itemId),social:normalizeSocial(value.social)}));
 if(new Set(updates.map(x=>x.id)).size!==updates.length)throw invalid();
 return {status:'VERIFIED_READ',updates,canPost:raw.canPost,hasMore:raw.hasMore,totalCount:raw.totalCount,paged:true,richEnabled:true,attachmentsEnabled:true,socialEnabled:true};
}
export async function loadBoardUpdateThread(api,boardId,itemId,updateId,after=null){
 if(after&&(!validUuid(after.id)||!time(after.createdAt)))throw invalid();
 const raw=await api.rpc('wm_board_update_thread_page_v1',{...args(boardId,itemId,updateId),p_after_at:after?.createdAt??null,p_after_id:after?.id??null});
 return normalizeThreadWindow(raw,boardId,itemId,updateId);
}
export function normalizeThreadWindow(raw,boardId,itemId,updateId){
 const social=receipt(raw,boardId,itemId,updateId);
 if(!Array.isArray(raw.replies)||raw.replies.length>50||typeof raw.hasMore!=='boolean'||(raw.hasMore&&raw.replies.length!==50))throw invalid();
 const replies=raw.replies.map(normalizeUpdateReply);
 if(new Set(replies.map(x=>x.id)).size!==replies.length||social.replyCount<replies.length)throw invalid();
 return {replies,hasMore:raw.hasMore,social};
}
export async function postBoardUpdateReply(api,boardId,itemId,updateId,requestId,body,actorId){
 const cleaned=typeof body==='string'?body.trim():'';
 if(!validUuid(requestId)||!validUuid(actorId)||!cleaned||Array.from(cleaned).length>BOARD_UPDATE_TEXT_LIMIT)throw invalid();
 const raw=await api.rpc('wm_board_update_reply_post_v1',{...args(boardId,itemId,updateId),p_request_id:requestId,p_body:cleaned},{retryUnauthorized:false});
 const social=receipt(raw,boardId,itemId,updateId),row=normalizeUpdateReply(raw.reply);
 if(row.authorId!==actorId||row.body!==cleaned)throw invalid();return {reply:row,social};
}
export async function setBoardUpdateReaction(api,boardId,itemId,updateId,reaction){
 if(reaction!==null&&!BOARD_UPDATE_REACTIONS.includes(reaction))throw invalid();
 const raw=await api.rpc('wm_board_update_reaction_set_v1',{...args(boardId,itemId,updateId),p_reaction:reaction},{retryUnauthorized:false});
 const social=receipt(raw,boardId,itemId,updateId);if(social.myReaction!==reaction)throw invalid();return social;
}
export const BOARD_SEEN_DEVICES=Object.freeze(['desktop','mobile','tablet']);
/** What the person is reading on. A touch-only screen is a phone or, from 600px on its short side, a tablet. */
export function seenDevice(view=globalThis){
 const touch=view.matchMedia?.('(pointer: coarse)').matches===true&&view.matchMedia?.('(any-pointer: fine)').matches!==true;
 if(!touch)return 'desktop';
 return Math.min(view.screen?.width||view.innerWidth||0,view.screen?.height||view.innerHeight||0)>=600?'tablet':'mobile';
}
/** Everyone who has seen one update; for a Board Discussion post the item is the board itself. */
export async function loadBoardUpdateSeenBy(api,boardId,itemId,updateId){
 const raw=await api.rpc('wm_board_update_seen_by_v1',args(boardId,itemId,updateId),{freshRead:true});
 if(raw?.boardId!==boardId||raw.itemId!==itemId||raw.updateId!==updateId||!count(raw.total)||!Array.isArray(raw.people)||raw.people.length>100||raw.people.length>raw.total)throw invalid();
 const people=raw.people.map(row=>{
  if(!validUuid(row?.id)||typeof row.name!=='string'||!row.name.trim()||!time(row.seenAt)||(row.device!==null&&!BOARD_SEEN_DEVICES.includes(row.device)))throw invalid();
  return {id:row.id,name:row.name,avatarPath:typeof row.avatarPath==='string'?row.avatarPath:null,device:row.device,seenAt:row.seenAt};
 });
 return {total:raw.total,people};
}
const unavailable=error=>error?.code==='PGRST202'||error?.status===404;
export async function markBoardUpdatesSeen(api,boardId,itemId,ids){
 scope(boardId,itemId);if(!Array.isArray(ids)||!ids.length||ids.length>50||ids.some(x=>!id(x))||new Set(ids).size!==ids.length)throw invalid();
 const batch={p_board_id:boardId,p_item_id:itemId,p_update_ids:ids};let raw;
 try{raw=await api.rpc('wm_board_update_seen_batch_v2',{...batch,p_device:seenDevice()},{retryUnauthorized:false});}
 catch(error){if(!unavailable(error))throw error;raw=await api.rpc('wm_board_update_seen_batch_v1',batch,{retryUnauthorized:false});}
 if(raw?.boardId!==boardId||raw?.itemId!==itemId||!Array.isArray(raw.updates)||raw.updates.length!==ids.length)throw invalid();
 const expected=new Set(ids);return raw.updates.map(row=>{if(!expected.delete(row.id))throw invalid();const social=normalizeSocial(row.social);if(!social.seenByMe)throw invalid();return {id:row.id,social};});
}
