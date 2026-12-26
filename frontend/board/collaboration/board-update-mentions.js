import {BOARD_UPDATE_TEXT_LIMIT} from "./board-update-limits.js";
/** Explicit signed recipient identities; no parsing or sending raw @names. */
import {ApiError} from '../../session.js';
import {validUuid} from '../../data.js';
import {loadBoardUpdateSocialHistory,loadBoardUpdateThread,normalizeSocialHistoryWindow,normalizeThreadWindow,normalizeUpdateReply,normalizeSocial} from './board-updates-social.js';
import {normalizeFileUpdateRow} from './board-updates-files.js';
import {equalJson} from './board-updates-rich.js';
const invalid=()=>new ApiError('Invalid signed Board mention receipt.',409);
const missing=e=>e?.code==='PGRST202'||e?.status===404;
const updateId=value=>typeof value==='string'&&/^[1-9][0-9]{0,18}$/.test(value);
const scope=(boardId,itemId)=>{if(!validUuid(boardId)||!validUuid(itemId))throw invalid();return {p_board_id:boardId,p_item_id:itemId};};
function people(value){
 if(!Array.isArray(value)||value.length>50||value.some(x=>!validUuid(x?.id)||typeof x.label!=='string'||!x.label.trim()||x.label.length>500)||new Set(value.map(x=>x.id)).size!==value.length)throw invalid();
 return value.map(({id,label})=>({id,label}));
}
function recipients(ids){if(!Array.isArray(ids)||!ids.length||ids.length>50||ids.some(id=>!validUuid(id))||new Set(ids).size!==ids.length)throw invalid();return ids;}
function verifyMentions(raw,ids){const result=people(raw);if(!equalJson(result.map(x=>x.id).sort(),[...ids].sort()))throw invalid();return result;}
export async function findBoardMentionPeople(api,boardId,itemId,query){
 if(typeof query!=='string'||query.length>100)throw invalid();
 const raw=await api.rpc('wm_board_update_mention_directory_v1',{...scope(boardId,itemId),p_query:query});
 if(raw?.boardId!==boardId||raw?.itemId!==itemId)throw invalid();return people(raw.people);
}
export async function loadBoardMentionHistory(api,boardId,itemId,before=null){
 if(before&&(!updateId(before.id)||!Number.isFinite(Date.parse(before.createdAt))))throw invalid();
 let raw;try{raw=await api.rpc('wm_board_item_updates_page_v5',{...scope(boardId,itemId),p_before_at:before?.createdAt??null,p_before_id:before?.id??null});}
 catch(e){if(!missing(e))throw e;return {...await loadBoardUpdateSocialHistory(api,boardId,itemId,before),mentionsEnabled:false};}
 if(raw?.mentionsEnabled!==true)throw invalid();const page=normalizeSocialHistoryWindow(raw,boardId,itemId);
 return {...page,mentionsEnabled:true,updates:page.updates.map((row,i)=>({...row,mentions:people(raw.updates[i].mentions)}))};
}
export async function loadBoardMentionThread(api,boardId,itemId,id,after=null){
 if(!updateId(id)||(after&&(!validUuid(after.id)||!Number.isFinite(Date.parse(after.createdAt)))))throw invalid();
 let raw;try{raw=await api.rpc('wm_board_update_thread_page_v2',{...scope(boardId,itemId),p_update_id:id,p_after_at:after?.createdAt??null,p_after_id:after?.id??null});}
 catch(e){if(!missing(e))throw e;return loadBoardUpdateThread(api,boardId,itemId,id,after);}
 const page=normalizeThreadWindow(raw,boardId,itemId,id);
 return {...page,replies:page.replies.map((row,i)=>({...row,mentions:people(raw.replies[i].mentions)}))};
}
export async function postBoardMentionUpdate(api,boardId,itemId,requestId,body,draft,files,ids,actorId){
 if(!validUuid(requestId)||!validUuid(actorId)||!Array.isArray(files)||files.length>20)throw invalid();
 const richContent=draft?{version:1,document:draft.document}:null,plain=draft?draft.plainText:String(body).trim();
 if((!plain&&!files.length)||Array.from(plain).length>BOARD_UPDATE_TEXT_LIMIT)throw invalid();
 const raw=await api.rpc('wm_board_update_post_mentions_v1',{...scope(boardId,itemId),p_request_id:requestId,p_body:plain,p_rich_content:richContent,p_files:files,p_recipients:recipients(ids)},{retryUnauthorized:false});
 const result=normalizeFileUpdateRow(raw,boardId,itemId),mentions=verifyMentions(raw.mentions,ids);
 const sorted=items=>[...items].sort((a,b)=>a.storagePath.localeCompare(b.storagePath));
 if(result.authorId!==actorId||result.body!==(plain||'Attached files ('+files.length+')')||!equalJson(result.richContent,richContent)||!equalJson(sorted(result.attachments.map(({id,...file})=>file)),sorted(files)))throw invalid();
 return {...result,mentions,social:normalizeSocial(raw.social)};
}
export async function postBoardMentionReply(api,boardId,itemId,id,requestId,body,ids,actorId){
 if(!updateId(id)||!validUuid(requestId)||!validUuid(actorId)||typeof body!=='string'||!body.trim()||Array.from(body.trim()).length>BOARD_UPDATE_TEXT_LIMIT)throw invalid();
 const raw=await api.rpc('wm_board_update_reply_mentions_v1',{...scope(boardId,itemId),p_update_id:id,p_request_id:requestId,p_body:body.trim(),p_recipients:recipients(ids)},{retryUnauthorized:false});
 if(raw?.boardId!==boardId||raw?.itemId!==itemId||raw?.updateId!==id)throw invalid();
 const reply=normalizeUpdateReply(raw.reply);if(reply.authorId!==actorId||reply.body!==body.trim())throw invalid();
 return {reply:{...reply,mentions:verifyMentions(raw.reply.mentions,ids)},social:normalizeSocial(raw.social)};
}
export async function loadBoardMentionTarget(api,boardId,itemId,id,notificationId){
 if(!updateId(id)||!validUuid(notificationId))throw invalid();
 let raw;const args={...scope(boardId,itemId),p_update_id:id,p_notification_id:notificationId};
 try{raw=await api.rpc('wm_board_update_mention_target_v2',args);}
 catch(e){if(!missing(e))throw e;raw=await api.rpc('wm_board_update_mention_target_v1',args);}
 const row=normalizeFileUpdateRow(raw,boardId,itemId);if(row.id!==id)throw invalid();
 return {...row,mentions:people(raw.mentions),social:normalizeSocial(raw.social),focusReply:raw.focusReply?('richContent' in raw.focusReply?(await import('./board-update-replies.js')).normalizeRichReply(raw.focusReply,boardId,itemId):{...normalizeUpdateReply(raw.focusReply),mentions:people(raw.focusReply.mentions)}):null};
}
