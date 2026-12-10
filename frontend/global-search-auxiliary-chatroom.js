import {createNativeSearchAdapter,createSnapshotReader} from './global-search-adapters.js';
import {loadChatroomConversations,loadChatroomMessages} from './apps/Chatroom/ui/messaging-service.ts';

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
  id:'chatroom-conversations',applicationId:'chatroom',name:'Chatroom',
  recordType:'Conversation',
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
 const conversation=conversations.find(row=>row.id===recordId);
 if(!conversation)throw new Error('The Chatroom conversation is no longer available.');
 const page=await loadChatroomMessages(api,workspaceId,recordId,null,50);
 return {...conversation,messages:page.messages,hasMore:page.hasMore};
}
