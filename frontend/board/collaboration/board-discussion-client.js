/** Board Discussion: posts on a whole board. The server returns the same row
 * shapes as item updates, with the board id in place of the item id, so the
 * updates panel and its checks are shared. */
import {BOARD_UPDATE_TEXT_LIMIT} from './board-update-limits.js';
import {ApiError} from '../../session.js';
import {validUuid} from '../../data.js';
import {managed} from './board-update-management.js';
import {normalizeSocial,normalizeSocialHistoryWindow,normalizeThreadWindow,seenDevice,loadBoardUpdateSeenBy,BOARD_UPDATE_REACTIONS} from './board-updates-social.js';
import {normalizeRichReply} from './board-update-replies.js';
import {normalizeMentionPeople} from './board-update-mentions.js';
import {equalJson} from './board-updates-rich.js';
const invalid=()=>new ApiError('Invalid Board Discussion receipt.',409);
const postId=value=>typeof value==='string'&&/^[1-9][0-9]{0,18}$/.test(value);
const time=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
const once={retryUnauthorized:false};
function board(boardId){if(!validUuid(boardId))throw invalid();return {p_board_id:boardId};}
function target(boardId,id){if(!postId(id))throw invalid();return {...board(boardId),p_post_id:id};}
function content(body,draft){
 const plain=draft?draft.plainText:String(body??'').trim();
 if(!plain||Array.from(plain).length>BOARD_UPDATE_TEXT_LIMIT)throw invalid();
 return {plain,rich:draft?{version:1,document:draft.document}:null};
}
export async function loadBoardDiscussion(api,boardId,before=null){
 if(before&&(!postId(before.id)||!time(before.createdAt)))throw invalid();
 const raw=await api.rpc('wm_board_discussion_read_v1',{...board(boardId),p_before_at:before?.createdAt??null,p_before_id:before?.id??null});
 const page=normalizeSocialHistoryWindow(raw,boardId,boardId),people=normalizeMentionPeople(raw.directory?.people);
 const pinnedUpdate=raw.pinnedUpdate===null?null:managed(raw.pinnedUpdate,boardId,boardId);
 if(pinnedUpdate&&(before||!pinnedUpdate.management.pinned))throw invalid();
 return {...page,attachmentsEnabled:false,mentionsEnabled:true,managementEnabled:true,pinnedUpdate,
  updates:raw.updates.map(row=>managed(row,boardId,boardId)),directory:{people,itemMembers:[],canEdit:raw.canPost}};
}
export async function loadBoardDiscussionPost(api,boardId,id){
 const row=managed(await api.rpc('wm_board_discussion_read_v1',target(boardId,id)),boardId,boardId);
 if(row.id!==id)throw invalid();return row;
}
export async function loadBoardDiscussionThread(api,boardId,id,after=null){
 if(after&&(!validUuid(after.id)||!time(after.createdAt)))throw invalid();
 const raw=await api.rpc('wm_board_discussion_thread_v1',{...target(boardId,id),p_after_at:after?.createdAt??null,p_after_id:after?.id??null});
 return {...normalizeThreadWindow(raw,boardId,boardId,id),replies:raw.replies.map(row=>normalizeRichReply(row,boardId,boardId)),richRepliesEnabled:true};
}
async function write(api,boardId,id,requestId,body,draft,actorId){
 if(!validUuid(requestId)||!validUuid(actorId))throw invalid();
 const {plain,rich}=content(body,draft);
 const raw=await api.rpc('wm_board_discussion_post_v1',{...board(boardId),p_post_id:id,p_request_id:requestId,p_body:plain,p_rich_content:rich},once);
 const check=row=>{if(row.authorId!==actorId||row.body!==plain||!equalJson(row.richContent,rich))throw invalid();return row;};
 return {raw,check};
}
/** The same request id can be retried: the server stores one post for it. */
export async function postBoardDiscussion(api,boardId,requestId,body,draft,actorId){
 const {raw,check}=await write(api,boardId,null,requestId,body,draft,actorId);
 return check(managed(raw,boardId,boardId));
}
export async function replyBoardDiscussion(api,boardId,id,requestId,body,draft,actorId){
 if(!postId(id))throw invalid();
 const {raw,check}=await write(api,boardId,id,requestId,body,draft,actorId);
 if(raw?.boardId!==boardId||raw.updateId!==id)throw invalid();
 return {reply:check(normalizeRichReply(raw.reply,boardId,boardId)),social:normalizeSocial(raw.social)};
}
export async function manageBoardDiscussion(api,boardId,entry,action,{body=null,draft=null,desired=null}={}){
 if(!['edit','delete','pin'].includes(action)||(action==='pin'?typeof desired!=='boolean':!time(entry?.updatedAt)))throw invalid();
 const edit=action==='edit'?content(body,draft):{plain:null,rich:null};
 const raw=await api.rpc('wm_board_discussion_manage_v1',{...target(boardId,entry.id),p_action:action,p_expected_updated_at:entry.updatedAt??null,
  p_body:edit.plain,p_rich_content:edit.rich,p_desired:desired},once);
 if(action==='delete'){
  if(raw?.boardId!==boardId||raw.id!==entry.id||raw.deleted!==true)throw invalid();
  return {id:entry.id,deleted:true};
 }
 const row=managed(raw,boardId,boardId);
 if(row.id!==entry.id||row.authorId!==entry.authorId||action==='edit'&&(row.body!==edit.plain||!equalJson(row.richContent,edit.rich))||
  action==='pin'&&row.management.pinned!==desired)throw invalid();
 return row;
}
export async function checkBoardDiscussion(api,boardId,entry,path,checked){
 if(!time(entry?.updatedAt)||!Array.isArray(path)||!path.length||path.length>12||path.some(n=>!Number.isInteger(n)||n<0||n>1500)||typeof checked!=='boolean')throw invalid();
 const expected=structuredClone(entry.richContent);let node=expected?.document;
 for(const index of path)node=node?.content?.[index];
 if(node?.type!=='taskItem')throw invalid();
 node.attrs.checked=checked;
 const row=managed(await api.rpc('wm_board_discussion_manage_v1',{...target(boardId,entry.id),p_action:'check',p_expected_updated_at:entry.updatedAt,
  p_desired:checked,p_path:path},once),boardId,boardId);
 if(row.id!==entry.id||!equalJson(row.richContent,expected))throw invalid();
 return row;
}
async function mark(api,boardId,ids,action,reaction=null){
 if(!Array.isArray(ids)||!ids.length||ids.length>50||ids.some(id=>!postId(id))||new Set(ids).size!==ids.length)throw invalid();
 return marks(await api.rpc('wm_board_discussion_mark_v1',{...board(boardId),p_post_ids:ids,p_action:action,p_reaction:reaction},once),boardId,ids);
}
function marks(raw,boardId,ids){
 const left=new Set(ids);
 if(raw?.boardId!==boardId||!Array.isArray(raw.updates)||raw.updates.length!==ids.length||raw.updates.some(row=>!left.delete(row?.id)))throw invalid();
 return raw.updates.map(row=>({id:row.id,social:normalizeSocial(row.social)}));
}
export async function markBoardDiscussionSeen(api,boardId,ids){
 if(!Array.isArray(ids)||!ids.length||ids.length>50||ids.some(id=>!postId(id))||new Set(ids).size!==ids.length)throw invalid();
 try{return marks(await api.rpc('wm_board_discussion_seen_v2',{...board(boardId),p_post_ids:ids,p_device:seenDevice()},once),boardId,ids);}
 catch(error){if(error?.code!=='PGRST202'&&error?.status!==404)throw error;return mark(api,boardId,ids,'seen');}
}
export const loadBoardDiscussionSeenBy=(api,boardId,id)=>loadBoardUpdateSeenBy(api,boardId,boardId,id);
export async function reactBoardDiscussion(api,boardId,id,reaction){
 if(reaction!==null&&!BOARD_UPDATE_REACTIONS.includes(reaction))throw invalid();
 const [row]=await mark(api,boardId,[id],'react',reaction);
 if(row.social.myReaction!==reaction)throw invalid();return row.social;
}
