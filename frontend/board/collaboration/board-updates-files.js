import {BOARD_UPDATE_TEXT_LIMIT} from "./board-update-limits.js";
/** Atomic, idempotent update-with-files receipt and one signed paginated read. */
import {ApiError} from '../../session.js';
import {validUuid} from '../../data.js';
import {loadBoardUpdateRichHistory,normalizeRichUpdateRow,equalJson} from './board-updates-rich.js';
import {normalizeBoardUpdateAttachment,validBoardUpdateAttachmentPath,BOARD_UPDATE_FILE_COUNT} from './board-update-attachments.js';
const invalid=()=>new ApiError('Invalid signed update attachment receipt.',409);
const validId=value=>typeof value==='string'&&/^[1-9][0-9]{0,18}$/.test(value);
const validTime=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
function scope(boardId,itemId){if(!validUuid(boardId)||!validUuid(itemId))throw new ApiError('Invalid update scope.',400);}
export function normalizeFileUpdateRow(raw,boardId,itemId){
 const entry=normalizeRichUpdateRow(raw,boardId,itemId);
 if(!Array.isArray(raw.attachments)||raw.attachments.length>BOARD_UPDATE_FILE_COUNT)throw invalid();
 const attachments=raw.attachments.map(file=>normalizeBoardUpdateAttachment(file,boardId,itemId));
 if(new Set(attachments.map(file=>file.id)).size!==attachments.length||new Set(attachments.map(file=>file.storagePath)).size!==attachments.length)throw invalid();
 const target=raw.fileAnnotation;
 if(target!=null&&(!validUuid(target.fileId)||!validUuid(target.commentId)||typeof target.fileName!=='string'||!target.fileName.trim()||target.fileName.length>240))throw invalid();
 return {...entry,attachments,...(target?{fileAnnotation:{fileId:target.fileId,commentId:target.commentId,fileName:target.fileName}}:{})};
}
export async function loadBoardUpdateFilesHistory(api,boardId,itemId,before=null){
 scope(boardId,itemId);
 if(before&&(!validId(before.id)||!validTime(before.createdAt)))throw new ApiError('Invalid history cursor.',400);
 let raw;
 try{raw=await api.rpc('wm_board_item_updates_page_v3',{p_board_id:boardId,p_item_id:itemId,p_before_at:before?.createdAt??null,p_before_id:before?.id??null});}
 catch(error){
  if(error?.code!=='PGRST202'&&error?.status!==404)throw error;
  return {...await loadBoardUpdateRichHistory(api,boardId,itemId,before),attachmentsEnabled:false};
 }
 if(raw?.boardId!==boardId||raw?.itemId!==itemId||raw.richEnabled!==true||raw.attachmentsEnabled!==true
  ||typeof raw.canPost!=='boolean'||typeof raw.hasMore!=='boolean'||!Array.isArray(raw.updates)||raw.updates.length>50
  ||(raw.hasMore&&raw.updates.length!==50)||typeof raw.totalCount!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(raw.totalCount)
  ||BigInt(raw.totalCount)<BigInt(raw.updates.length))throw invalid();
 const updates=raw.updates.map(value=>normalizeFileUpdateRow(value,boardId,itemId));
 if(new Set(updates.map(value=>value.id)).size!==updates.length)throw invalid();
 return {status:'VERIFIED_READ',updates,canPost:raw.canPost,hasMore:raw.hasMore,totalCount:raw.totalCount,paged:true,richEnabled:true,attachmentsEnabled:true};
}
export async function postBoardUpdateFiles(api,boardId,itemId,body,draft,requestId,files){
 scope(boardId,itemId);
 if(!validUuid(requestId)||typeof body!=='string'||!Array.isArray(files)||!files.length||files.length>BOARD_UPDATE_FILE_COUNT
  ||files.some(file=>!validBoardUpdateAttachmentPath(file.storagePath,boardId,itemId)||!file.storagePath.split('/')[2].startsWith('update-'+requestId+'-')))throw new ApiError('Invalid attachment post.',400);
 const richContent=draft?{version:1,document:draft.document}:null;
 const plain=draft?draft.plainText:body.trim();
 if(typeof plain!=='string'||Array.from(plain).length>BOARD_UPDATE_TEXT_LIMIT)throw new ApiError('Update must contain at most 46000 characters.',400);
 const raw=await api.rpc('wm_board_item_update_post_files_v1',{p_board_id:boardId,p_item_id:itemId,p_body:plain,
  p_rich_content:richContent,p_request_id:requestId,p_files:files},{retryUnauthorized:false});
 const receipt=normalizeFileUpdateRow(raw,boardId,itemId);
 const stripId=({id,...file})=>file;
 const order=values=>[...values].sort((a,b)=>a.storagePath.localeCompare(b.storagePath));
 if(receipt.body!==(plain||'Attached files ('+files.length+')')||!equalJson(receipt.richContent,richContent)
  ||!equalJson(order(receipt.attachments.map(stripId)),order(files)))throw invalid();
 return receipt;
}
/** Only validate the server's list; actual removal uses the ordinary private
 * Storage API. Server serializes with posting and returns no paths for a committed request. */
export async function pendingBoardUpdateFiles(api,boardId,itemId,requestId){
 scope(boardId,itemId);if(!validUuid(requestId))throw new ApiError('Invalid pending attachment request.',400);
 const paths=await api.rpc('wm_board_update_pending_files_v1',{p_board_id:boardId,p_item_id:itemId,p_request_id:requestId},{freshRead:true});
 if(!Array.isArray(paths)||paths.length>BOARD_UPDATE_FILE_COUNT||new Set(paths).size!==paths.length||
  paths.some(path=>!validBoardUpdateAttachmentPath(path,boardId,itemId)||!path.split('/')[2].startsWith('update-'+requestId+'-')))throw invalid();
 return paths;
}
