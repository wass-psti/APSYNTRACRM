import {BOARD_UPDATE_TEXT_LIMIT,BOARD_UPDATE_RICH_BYTES} from "./board-update-limits.js";
/** Signed M2 update projection. Previous text-only RPC remains the rolling fallback. */
import {loadBoardUpdateHistory} from './board-updates-history.js';
import {ApiError} from '../../session.js';
import {validUuid} from '../../data.js';
const validId=value=>typeof value==='string'&&/^[1-9][0-9]{0,18}$/.test(value);
const validTime=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
const invalid=()=>new ApiError('Invalid signed formatted update receipt.',409);
function scope(boardId,itemId){if(!validUuid(boardId)||!validUuid(itemId))throw new ApiError('Invalid update scope.',400);}
export function normalizeRichUpdateRow(raw,boardId,itemId){
 if(raw?.boardId!==boardId||raw?.itemId!==itemId||!validId(raw.id)||!validUuid(raw.authorId)
  ||typeof raw.body!=='string'||!raw.body.trim()||Array.from(raw.body).length>BOARD_UPDATE_TEXT_LIMIT||!validTime(raw.createdAt)||!validTime(raw.updatedAt))throw invalid();
 if(raw.richContent!==null&&(raw.richContent?.version!==1||raw.richContent?.document?.type!=='doc'
   ||new TextEncoder().encode(JSON.stringify(raw.richContent)).length>BOARD_UPDATE_RICH_BYTES))throw invalid();
 return {id:raw.id,body:raw.body,createdAt:raw.createdAt,updatedAt:raw.updatedAt,authorId:raw.authorId,richContent:raw.richContent};
}
export async function loadBoardUpdateRichHistory(api,boardId,itemId,before=null){
 scope(boardId,itemId);
 if(before&&(!validId(before.id)||!validTime(before.createdAt)))throw new ApiError('Invalid history cursor.',400);
 let raw;
 try{raw=await api.rpc('wm_board_item_updates_page_v2',{p_board_id:boardId,p_item_id:itemId,
  p_before_at:before?.createdAt??null,p_before_id:before?.id??null});}
 catch(error){
  if(error?.code!=='PGRST202'&&error?.status!==404)throw error;
  return {...await loadBoardUpdateHistory(api,boardId,itemId,before),richEnabled:false};
 }
 if(raw?.boardId!==boardId||raw?.itemId!==itemId||raw.richEnabled!==true||typeof raw.canPost!=='boolean'||typeof raw.hasMore!=='boolean'
  ||!Array.isArray(raw.updates)||raw.updates.length>50||(raw.hasMore&&raw.updates.length!==50)
  ||typeof raw.totalCount!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(raw.totalCount)
  ||BigInt(raw.totalCount)<BigInt(raw.updates.length))throw invalid();
 const updates=raw.updates.map(value=>normalizeRichUpdateRow(value,boardId,itemId));
 if(new Set(updates.map(value=>value.id)).size!==updates.length)throw invalid();
 return {status:'VERIFIED_READ',updates,canPost:raw.canPost,hasMore:raw.hasMore,totalCount:raw.totalCount,paged:true,richEnabled:true};
}
export async function postBoardUpdateRich(api,boardId,itemId,draft){
 scope(boardId,itemId);
 if(draft?.version!==1||draft.document?.type!=='doc'||typeof draft.plainText!=='string'||!draft.plainText
  ||Array.from(draft.plainText).length>BOARD_UPDATE_TEXT_LIMIT)throw new ApiError('Invalid formatted update.',400);
 const content={version:1,document:draft.document};
 const receipt=normalizeRichUpdateRow(await api.rpc('wm_board_item_rich_update_post_v1',{p_board_id:boardId,p_item_id:itemId,
  p_body:draft.plainText,p_rich_content:content},{retryUnauthorized:false}),boardId,itemId);
 if(receipt.body!==draft.plainText||!equalJson(receipt.richContent,content))throw invalid();
 return receipt;
}
// JSONB may reorder property keys. Compare canonical structures without string-order dependence.
export function equalJson(left,right){
 if(left===right)return true;
 if(!left||!right||typeof left!=='object'||typeof right!=='object'||Array.isArray(left)!==Array.isArray(right))return false;
 const keys=Object.keys(left);
 return keys.length===Object.keys(right).length&&keys.every(key=>Object.hasOwn(right,key)&&equalJson(left[key],right[key]));
}
export async function toggleBoardUpdateChecklist(api,boardId,itemId,entry,path,checked){
 scope(boardId,itemId);
 if(!validId(entry?.id)||!validTime(entry.updatedAt)||!Array.isArray(path)||!path.length||path.length>12
  ||path.some(index=>!Number.isInteger(index)||index<0||index>1500)||typeof checked!=='boolean')throw new ApiError('Invalid checklist target.',400);
 const expected=structuredClone(entry.richContent);
 let node=expected?.document;
 for(const index of path)node=node?.content?.[index];
 if(node?.type!=='taskItem'||typeof node.attrs?.checked!=='boolean')throw new ApiError('Invalid checklist target.',400);
 node.attrs.checked=checked;
 const receipt=normalizeRichUpdateRow(await api.rpc('wm_board_item_update_checklist_v1',{p_board_id:boardId,p_item_id:itemId,p_update_id:entry.id,
  p_expected_updated_at:entry.updatedAt,p_path:path,p_checked:checked},{retryUnauthorized:false}),boardId,itemId);
 if(receipt.id!==entry.id||receipt.body!==entry.body||receipt.authorId!==entry.authorId||receipt.createdAt!==entry.createdAt||!equalJson(receipt.richContent,expected))throw invalid();
 return receipt;
}
