import {createNativeSearchAdapter,createSnapshotReader} from './global-search-adapters.js';

const UUID_PATTERN=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IMAGE_TYPES=new Set(['image/jpeg','image/png','image/webp','image/gif','image/avif']);
const VOICE_TYPES=new Set(['audio/webm','audio/mp4','audio/ogg','audio/mpeg','audio/wav','audio/aac']);
const CHATROOM_MEDIA_MAX_BYTES=20*1024*1024;

function record(value){
 if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Invalid Chatroom response.');
 return value;
}
function items(value){
 if(!Array.isArray(value))throw new Error('Invalid Chatroom list.');
 return value;
}
function text(value){
 if(typeof value!=='string'||!value.trim())throw new Error('Invalid Chatroom text.');
 return value;
}
function uuid(value){
 const id=text(value);
 if(!UUID_PATTERN.test(id))throw new Error('Invalid Chatroom identity.');
 return id;
}
function count(value){
 if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0)
  throw new Error('Invalid Chatroom sequence or count.');
 return value;
}
function flag(value){
 if(typeof value!=='boolean')throw new Error('Invalid Chatroom flag.');
 return value;
}
function timestamp(value){
 const date=text(value);
 if(!Number.isFinite(Date.parse(date)))throw new Error('Invalid Chatroom date.');
 return date;
}
function unique(rows){
 if(new Set(rows.map(row=>row.id)).size!==rows.length)throw new Error('Duplicate Chatroom identity.');
 return rows;
}
function scope(response,workspaceId){
 const value=record(response);
 if(value.workspaceId!==workspaceId)throw new Error('Chatroom response belongs to a different workspace.');
 return value;
}
function parseMedia(value){
 if(value==null)return null;
 const row=record(value),kind=row.kind;
 if(!['file','image','voice'].includes(kind))throw new Error('Invalid Chatroom media kind.');
 const name=text(row.name);
 if(name.length>250||name==='.'||name==='..'||/[\\/\x00-\x1f\x7f]/.test(name))
  throw new Error('Invalid attachment filename.');
 const mime=text(row.contentType).split(';')[0].trim().toLowerCase();
 if(mime.length>200||!/^[a-z0-9.+_-]+\/[a-z0-9.+_-]+$/.test(mime))
  throw new Error('Invalid attachment type.');
 if(kind==='image'&&!IMAGE_TYPES.has(mime))throw new Error('Unsupported Chatroom image format.');
 if(kind==='voice'&&!VOICE_TYPES.has(mime))throw new Error('Unsupported Chatroom voice format.');
 const sizeBytes=count(row.sizeBytes);
 if(sizeBytes<1||sizeBytes>CHATROOM_MEDIA_MAX_BYTES)throw new Error('Invalid Chatroom media size.');
 const objectPath=text(row.objectPath),parts=objectPath.split('/');
 if(parts.length!==4||parts.map(part=>uuid(part).toLowerCase()).join('/')!==objectPath)
  throw new Error('Invalid Chatroom media path.');
 return {kind,name,contentType:mime,sizeBytes,objectPath};
}
function assertMediaScope(media,workspaceId,conversationId,senderId){
 const expected=[workspaceId,conversationId,senderId].map(id=>uuid(id).toLowerCase()).join('/');
 if(media.objectPath.split('/').slice(0,3).join('/')!==expected)
  throw new Error('Chatroom media belongs to another message scope.');
}
function participant(value){
 const row=record(value),lastDeliveredSequence=count(row.lastDeliveredSequence);
 const lastReadSequence=count(row.lastReadSequence);
 if(lastReadSequence>lastDeliveredSequence)throw new Error('Inconsistent Chatroom receipt.');
 return {id:uuid(row.id),name:text(row.name),lastReadSequence,lastDeliveredSequence};
}
function message(value){
 const row=record(value),recipientCount=count(row.recipientCount);
 const deliveredCount=count(row.deliveredCount),readCount=count(row.readCount);
 const sequence=count(row.sequence),revision=row.revision==null?null:count(row.revision);
 const editedAt=row.editedAt==null?null:timestamp(row.editedAt);
 const deletedAt=row.deletedAt==null?null:timestamp(row.deletedAt);
 if((editedAt||deletedAt)&&(revision==null||revision===0))
  throw new Error('Invalid Chatroom message revision.');
 if(!sequence||readCount>deliveredCount||deliveredCount>recipientCount)
  throw new Error('Inconsistent Chatroom message receipt or sequence.');
 return {
  id:uuid(row.id),sequence,senderId:uuid(row.senderId),senderName:text(row.senderName),
  body:deletedAt?'Message deleted':text(row.body),media:deletedAt?null:parseMedia(row.media),
  createdAt:timestamp(row.createdAt),editedAt,deletedAt,revision,
  recipientCount,deliveredCount,readCount
 };
}
function conversation(value){
 const row=record(value);
 if(row.kind!=='direct'&&row.kind!=='group')throw new Error('Invalid Chatroom conversation kind.');
 const participants=unique(items(row.participants).map(participant));
 const managementVersion=row.managementVersion===1?1:0;
 const lastMessage=row.lastMessage==null?null:message(row.lastMessage);
 if((row.kind==='direct'&&participants.length!==2)||
    (row.kind==='group'&&participants.length<(managementVersion?2:3)))
  throw new Error('Invalid Chatroom participants.');
 return {
  id:uuid(row.id),kind:row.kind,title:row.title==null||row.title===''?null:text(row.title),
  displayName:text(row.displayName),participants,lastMessage,managementVersion,
  canManageMembers:managementVersion===1&&row.kind==='group'&&row.canManageMembers===true,
  mediaSupported:row.mediaSupported===true,
  batchAddSupported:managementVersion===1&&row.kind==='group'&&row.batchAddSupported===true,
  lastSequence:managementVersion?count(row.lastSequence):(lastMessage?.sequence??0),
  lastMessageAt:row.lastMessageAt==null?null:timestamp(row.lastMessageAt),
  unreadCount:count(row.unreadCount),createdAt:timestamp(row.createdAt)
 };
}
async function loadChatroomConversations(api,workspaceId){
 const result=scope(await api.rpc('chatroom_list_conversations_v1',{p_workspace_id:uuid(workspaceId)}),workspaceId);
 const conversations=unique(items(result.conversations).map(conversation));
 for(const row of conversations)if(row.lastMessage?.media)
  assertMediaScope(row.lastMessage.media,workspaceId,row.id,row.lastMessage.senderId);
 return conversations;
}
async function loadChatroomMessages(api,workspaceId,conversationId,beforeSequence=null,limit=50){
 const result=scope(await api.rpc('chatroom_list_messages_v1',{
  p_workspace_id:uuid(workspaceId),p_conversation_id:uuid(conversationId),
  p_before_sequence:beforeSequence,p_limit:limit
 }),workspaceId);
 if(result.conversationId!==conversationId)throw new Error('Chatroom thread mismatch.');
 const messages=unique(items(result.messages).map(message));
 for(const row of messages)if(row.media)assertMediaScope(row.media,workspaceId,conversationId,row.senderId);
 for(let index=1;index<messages.length;index++)
  if(messages[index].sequence!==messages[index-1].sequence+1)
   throw new Error('Invalid Chatroom message ordering.');
 return {messages,hasMore:flag(result.hasMore)};
}
const clean=value=>String(value??'').replace(/\s+/g,' ').trim().slice(0,240);
const terms=query=>clean(query).toLocaleLowerCase().split(/\s+/).filter(Boolean);
const matches=(query,fields)=>{
 const words=terms(query),values=fields.map(value=>String(value??'').toLocaleLowerCase());
 return words.length>0&&words.every(word=>values.some(value=>value.includes(word)));
};
async function signedScope(auth,api,userId,workspaceId){
 const [user,context]=await Promise.all([auth.getVerifiedUser(),api.context()]);
 if(!auth.isSignedIn||auth.userId!==userId||user?.id!==userId||
    context?.user_id!==userId||context?.workspace_id!==workspaceId)
  throw new Error('Signed Chatroom workspace context changed.');
 return {userId,workspaceId};
}

export function createChatroomSearchAdapters({auth,api}={}){
 if(!auth||!api||typeof api.rpc!=='function')throw new TypeError('Signed Chatroom client is required.');
 const conversationSnapshot=createSnapshotReader(async({workspaceId})=>
  loadChatroomConversations(api,workspaceId),{ttlMs:8000,maxEntries:4});
 const adapter=createNativeSearchAdapter({
  id:'chatroom-conversations',applicationId:'chatroom',name:'Chatroom',recordType:'Conversation',
  read:async(query,context={})=>{
   const scope=await signedScope(auth,api,context.userId,context.workspaceId);
   const conversations=await conversationSnapshot(scope);
   return conversations.filter(row=>matches(query,[
    row.displayName,row.title,row.kind,row.lastMessage?.body,row.lastMessage?.senderName,
    row.lastMessageAt,row.unreadCount,...row.participants.map(person=>person.name)
   ])).slice(0,Math.min(20,context.limit||20));
  },
  getId:row=>row.id,
  getTitle:row=>row.displayName||row.title||'Conversation',
  getSubtitle:row=>[row.kind==='group'?'Group conversation':'Direct conversation',
   row.unreadCount?row.unreadCount+' unread':''].filter(Boolean).join(' · '),
  getExcerpt:row=>row.lastMessage?.body||'No messages yet',
  getSearchFields:row=>[row.displayName,row.title,row.kind,row.lastMessage?.body,
   row.lastMessage?.senderName,row.lastMessageAt,...row.participants.map(person=>person.name)],
  getHref:()=> '#/chatroom'
 });
 return Object.freeze([adapter]);
}

export async function readChatroomSearchRecordDetail({applicationId,recordId,auth,api,workspaceId}={}){
 if(applicationId!=='chatroom'||!auth||!api||typeof recordId!=='string'||!recordId||recordId.length>180)
  throw new TypeError('Invalid Chatroom detail request.');
 await signedScope(auth,api,auth.userId,workspaceId);
 const conversations=await loadChatroomConversations(api,workspaceId);
 const row=conversations.find(item=>item.id===recordId);
 if(!row)throw new Error('The Chatroom conversation is no longer available.');
 const page=await loadChatroomMessages(api,workspaceId,recordId,null,50);
 return {...row,messages:page.messages,hasMore:page.hasMore};
}
