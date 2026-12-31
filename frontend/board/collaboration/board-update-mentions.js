import {BOARD_UPDATE_TEXT_LIMIT} from "./board-update-limits.js";
/** Explicit signed recipient identities; no parsing or sending raw @names. */
import {ApiError} from '../../session.js';
import {validUuid} from '../../data.js';
import {loadBoardUpdateSocialHistory,loadBoardUpdateThread,normalizeSocialHistoryWindow,normalizeThreadWindow,normalizeUpdateReply,normalizeSocial} from './board-updates-social.js';
import {normalizeFileUpdateRow} from './board-updates-files.js';
import {equalJson} from './board-updates-rich.js';
/** "Everyone on this board" names each person with access, so receipts can be long. */
export const MENTION_LIMIT=500;
const invalid=()=>new ApiError('Invalid signed Board mention receipt.',409);
const missing=e=>e?.code==='PGRST202'||e?.status===404;
const updateId=value=>typeof value==='string'&&/^[1-9][0-9]{0,18}$/.test(value);
const scope=(boardId,itemId)=>{if(!validUuid(boardId)||!validUuid(itemId))throw invalid();return {p_board_id:boardId,p_item_id:itemId};};
function people(value){
 if(!Array.isArray(value)||value.length>MENTION_LIMIT||value.some(x=>!validUuid(x?.id)||typeof x.label!=='string'||!x.label.trim()||x.label.length>500)||new Set(value.map(x=>x.id)).size!==value.length)throw invalid();
 return value.map(({id,label})=>({id,label}));
}
function recipients(ids){if(!Array.isArray(ids)||!ids.length||ids.length>MENTION_LIMIT||ids.some(id=>!validUuid(id))||new Set(ids).size!==ids.length)throw invalid();return ids;}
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

export function normalizeMentionPeople(value){
 people(value);
 return value.map(row=>({
  id:row.id,label:row.label.trim(),title:typeof row.title==='string'?row.title.trim().slice(0,160):'',self:row.self===true,
  avatarPath:typeof row.avatarPath==='string'&&row.avatarPath.startsWith(row.id+'/')?row.avatarPath:null}));
}
/** Everyone with access to the board: name, job title and picture path, plus who
 * follows this item. Returns null while the server does not offer it yet. */
export async function loadBoardMentionDirectory(api,boardId,itemId){
 let raw;try{raw=await api.rpc('wm_board_mention_directory_v2',scope(boardId,itemId));}
 catch(e){if(!missing(e))throw e;return null;}
 if(raw?.boardId!==boardId||raw?.itemId!==itemId||typeof raw.canEdit!=='boolean')throw invalid();
 const ids=new Set(people(raw.people).map(x=>x.id));
 if(!Array.isArray(raw.itemMembers)||raw.itemMembers.some(id=>!validUuid(id)))throw invalid();
 // Teams with someone on this board; missing until the server offers them.
 const teams=raw.teams===undefined?[]:people(raw.teams).map((team,index)=>{
  const members=raw.teams[index].members;
  if(!Array.isArray(members)||members.some(id=>!validUuid(id)))throw invalid();
  return {...team,label:team.label.trim(),members:members.filter(id=>ids.has(id))};
 }).filter(team=>team.members.length);
 return {canEdit:raw.canEdit,itemMembers:raw.itemMembers.filter(id=>ids.has(id)),people:normalizeMentionPeople(raw.people),teams};
}
export async function setBoardItemMember(api,boardId,itemId,userId,member){
 if(!validUuid(userId)||typeof member!=='boolean')throw invalid();
 const raw=await api.rpc('wm_board_item_member_set_v1',{...scope(boardId,itemId),p_user_id:userId,p_member:member},{retryUnauthorized:false});
 if(raw?.boardId!==boardId||raw?.itemId!==itemId||raw?.userId!==userId||raw?.member!==member||!Array.isArray(raw.itemMembers)||raw.itemMembers.some(id=>!validUuid(id)))throw invalid();
 return raw.itemMembers;
}
/** Turns inline mentions into the people to notify, each once, never yourself. */
export function mentionRecipients(targets,directory){
 const others=directory.people.filter(person=>!person.self).map(person=>person.id),allowed=new Set(others),result=new Set();
 for(const {id} of targets){
  if(id==='board')others.forEach(x=>result.add(x));
  else if(id==='item')directory.itemMembers.forEach(x=>{if(allowed.has(x))result.add(x);});
  else if(allowed.has(id))result.add(id);
  else directory.teams?.find(team=>team.id===id)?.members.forEach(x=>{if(allowed.has(x))result.add(x);});
 }
 return [...result];
}
