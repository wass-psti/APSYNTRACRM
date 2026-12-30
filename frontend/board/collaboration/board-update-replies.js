import {BOARD_UPDATE_TEXT_LIMIT,BOARD_UPDATE_RICH_BYTES} from "./board-update-limits.js";
/** Rich reply receipts use the existing signed thread and private file scope. */
import {ApiError} from '../../session.js';
import {validUuid} from '../../data.js';
import {loadBoardMentionThread} from './board-update-mentions.js';
import {normalizeThreadWindow,normalizeUpdateReply,normalizeSocial} from './board-updates-social.js';
import {normalizeBoardUpdateAttachment,validBoardUpdateAttachmentPath} from './board-update-attachments.js';
import {equalJson} from './board-updates-rich.js';
const invalid=()=>new ApiError('Invalid signed rich reply receipt.',409);
const id=x=>typeof x==='string'&&/^[1-9][0-9]{0,18}$/.test(x);
export function normalizeRichReply(raw,boardId,itemId){
 const row=normalizeUpdateReply(raw);
 if(raw.richContent!==null&&(raw.richContent?.version!==1||raw.richContent?.document?.type!=='doc'||new TextEncoder().encode(JSON.stringify(raw.richContent)).length>BOARD_UPDATE_RICH_BYTES))throw invalid();
 if(!Array.isArray(raw.attachments)||raw.attachments.length>20||!Array.isArray(raw.mentions)||raw.mentions.length>500
 ||raw.mentions.some(x=>!validUuid(x?.id)||typeof x.label!=='string'||!x.label.trim()||x.label.length>500)||new Set(raw.mentions.map(x=>x.id)).size!==raw.mentions.length)throw invalid();
 const attachments=raw.attachments.map(x=>normalizeBoardUpdateAttachment(x,boardId,itemId));
 if(new Set(attachments.map(x=>x.id)).size!==attachments.length||new Set(attachments.map(x=>x.storagePath)).size!==attachments.length)throw invalid();
 if(!Array.isArray(raw.teams)||raw.teams.length>50||raw.teams.some(x=>!validUuid(x?.id)||typeof x.label!=='string'||!x.label.trim()||x.label.length>500)||new Set(raw.teams.map(x=>x.id)).size!==raw.teams.length)throw invalid();
 return {...row,richContent:raw.richContent,attachments,mentions:raw.mentions,teams:raw.teams};
}
function scope(boardId,itemId,updateId){
 if(!validUuid(boardId)||!validUuid(itemId)||!id(updateId))throw invalid();
 return {p_board_id:boardId,p_item_id:itemId,p_update_id:updateId};
}
export async function loadRichReplyThread(api,boardId,itemId,updateId,after){
 const args=scope(boardId,itemId,updateId);
 if(after&&(!validUuid(after.id)||!Number.isFinite(Date.parse(after.createdAt))))throw invalid();
 let raw;
 try{raw=await api.rpc('wm_board_update_thread_page_v3',{...args,p_after_at:after?.createdAt??null,p_after_id:after?.id??null});}
 catch(e){if(e?.code!=='PGRST202'&&e?.status!==404)throw e;return {...await loadBoardMentionThread(api,boardId,itemId,updateId,after),richRepliesEnabled:false};}
 if(raw?.richRepliesEnabled!==true)throw invalid();
 return {...normalizeThreadWindow(raw,boardId,itemId,updateId),richRepliesEnabled:true,...(raw.scheduledRepliesEnabled===true?{scheduledRepliesEnabled:true}:{}),replies:raw.replies.map(row=>normalizeRichReply(row,boardId,itemId))};
}
export async function postRichReply(api,boardId,itemId,updateId,requestId,body,draft,files,recipients,teams,actorId){
 const args=scope(boardId,itemId,updateId);
 const plain=draft?draft.plainText:String(body??'').trim(),richContent=draft?{version:1,document:draft.document}:null;
 if(!validUuid(requestId)||!validUuid(actorId)||!Array.isArray(files)||files.length>20||(!plain&&!files.length)||Array.from(plain).length>BOARD_UPDATE_TEXT_LIMIT
 ||files.some(x=>!validBoardUpdateAttachmentPath(x.storagePath,boardId,itemId)||!x.storagePath.split('/')[2].startsWith('update-'+requestId+'-'))
 ||!Array.isArray(recipients)||recipients.length>500||recipients.some(x=>!validUuid(x))||new Set(recipients).size!==recipients.length||!Array.isArray(teams)||teams.length>50||teams.some(x=>!validUuid(x))||new Set(teams).size!==teams.length)throw invalid();
 const raw=await api.rpc('wm_board_update_reply_rich_v1',{...args,p_request_id:requestId,p_body:plain,p_rich_content:richContent,p_files:files,p_recipients:recipients,p_teams:teams},{retryUnauthorized:false});
 if(raw?.boardId!==boardId||raw?.itemId!==itemId||raw?.updateId!==updateId)throw invalid();
 const reply=normalizeRichReply(raw.reply,boardId,itemId);
 const ordered=list=>[...list].sort((a,b)=>a.storagePath.localeCompare(b.storagePath));
 if(reply.authorId!==actorId||reply.body!==(plain||'Attached files ('+files.length+')')||!equalJson(reply.richContent,richContent)
 ||!equalJson(ordered(reply.attachments.map(({id,...file})=>file)),ordered(files))||!equalJson(reply.teams.map(x=>x.id).sort(),[...teams].sort())||!recipients.every(x=>reply.mentions.some(m=>m.id===x))||(!teams.length&&reply.mentions.length!==recipients.length))throw invalid();
 return {reply,social:normalizeSocial(raw.social)};
}

export async function findReplyMentionChoices(api,boardId,itemId,query){
 if(!validUuid(boardId)||!validUuid(itemId)||typeof query!=='string'||query.length>100)throw invalid();
 const raw=await api.rpc('wm_board_reply_mention_directory_v1',{p_board_id:boardId,p_item_id:itemId,p_query:query});
 if(raw?.boardId!==boardId||raw?.itemId!==itemId)throw invalid();
 const normalize=(rows,kind)=>{if(!Array.isArray(rows)||rows.length>50||rows.some(x=>!validUuid(x?.id)||typeof x.label!=='string'||!x.label.trim()||x.label.length>500)||new Set(rows.map(x=>x.id)).size!==rows.length)throw invalid();return rows.map(({id,label})=>({id,label,kind}));};
 return [...normalize(raw.people,'person'),...normalize(raw.teams,'team')];
}
