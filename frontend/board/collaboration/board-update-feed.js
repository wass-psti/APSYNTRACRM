import {normalizeFeedBadge} from '../../board-feed-badge.js';
/** Signed interactive Feed. One bounded page projection; thread and media
 * requests occur only for an opened thread or visible/selected attachment. */
import {validUuid} from '../../data.js';
import {ApiError} from '../../session.js';
import {loadBoardUpdateFeed} from './board-update-scheduling.js';
import {normalizeFileUpdateRow,pendingBoardUpdateFiles} from './board-updates-files.js';
import {normalizeSocial,postBoardUpdateReply,setBoardUpdateReaction,markBoardUpdatesSeen,loadBoardUpdateSeenBy} from './board-updates-social.js';
import {postBoardMentionReply,findBoardMentionPeople} from './board-update-mentions.js';
import {loadRichReplyThread,postRichReply,findReplyMentionChoices} from './board-update-replies.js';
import {BoardUpdateAttachmentStorage,selectBoardUpdateFiles} from './board-update-attachments.js';
const invalid=()=>new ApiError('Invalid signed interactive Feed receipt.',409);
const id=x=>typeof x==='string'&&/^[1-9][0-9]{0,18}$/.test(x);
const count=x=>typeof x==='string'&&/^(0|[1-9][0-9]{0,18})$/.test(x);
const date=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const filters=['all','subscribed','unread','mentioned','bookmarked'];
function scope(workspaceId,userId){if(!validUuid(workspaceId)||!validUuid(userId))throw invalid();}
function checkFilter(filter,boardId){if(!filters.includes(filter)||boardId!==null&&!validUuid(boardId))throw invalid();}
export async function loadInteractiveFeed(api,workspaceId,userId,filter='all',before=null,boardId=null){
 scope(workspaceId,userId);checkFilter(filter,boardId);
 if(before&&(!id(before.id)||!date(before.createdAt)))throw invalid();
 let raw;
 try{raw=await api.rpc('wm_board_update_feed_v2',{p_workspace_id:workspaceId,p_filter:filter,p_board_id:boardId,p_before_at:before?.createdAt??null,p_before_id:before?.id??null},{freshRead:true});}
 catch(e){if((e?.code!=='PGRST202'&&e?.status!==404)||boardId||filter==='subscribed')throw e;return {...await loadBoardUpdateFeed(api,workspaceId,userId,filter,before),interactive:false};}
 if(raw?.workspaceId!==workspaceId||raw.userId!==userId||raw.filter!==filter||raw.boardId!==boardId||
 typeof raw.hasMore!=='boolean'||!Array.isArray(raw.items)||raw.items.length>50||raw.hasMore&&raw.items.length!==50||
 !count(raw.unreadCount)||!count(raw.filterUnreadCount)||BigInt(raw.filterUnreadCount)>BigInt(raw.unreadCount)||!count(raw.cutoffId)||!date(raw.cutoffAt)||!Array.isArray(raw.boards))throw invalid();
 const boards=raw.boards.map(x=>{
  if(!validUuid(x?.id)||typeof x.name!=='string'||typeof x.subscribed!=='boolean'||!count(x.unreadCount))throw invalid();
  return {id:x.id,name:x.name,subscribed:x.subscribed,unreadCount:x.unreadCount};
 });
 const byId=new Map(boards.map(x=>[x.id,x]));
 if(byId.size!==boards.length||boards.reduce((n,b)=>n+BigInt(b.unreadCount),0n)!==BigInt(raw.unreadCount)||boardId&&!byId.has(boardId))throw invalid();
 const authors=raw.boardAuthors;
 if(!authors||typeof authors!=='object'||Array.isArray(authors)||Object.entries(authors).some(([board,names])=>!byId.has(board)||!names||typeof names!=='object'||Array.isArray(names)||Object.entries(names).some(([person,name])=>!validUuid(person)||typeof name!=='string'||!name.trim()||name.length>500)))throw invalid();
 const items=raw.items.map(x=>{
  if(!validUuid(x?.boardId)||!validUuid(x.itemId)||!byId.has(x.boardId)||boardId&&x.boardId!==boardId||
   !['authorName','boardName','itemTitle'].every(k=>typeof x[k]==='string')||!['read','mentioned','bookmarked','canPost'].every(k=>typeof x[k]==='boolean')||(x.itemSubscription!==undefined&&typeof x.itemSubscription!=='boolean')||
   !Array.isArray(x.mentions)||x.mentions.length>500||x.mentions.some(p=>!validUuid(p?.id)||typeof p.label!=='string'||!p.label.trim()||p.label.length>500)||new Set(x.mentions.map(p=>p.id)).size!==x.mentions.length||
   filter==='subscribed'&&!(x.itemSubscription??byId.get(x.boardId).subscribed)||filter==='unread'&&x.read||filter==='mentioned'&&!x.mentioned||filter==='bookmarked'&&!x.bookmarked)throw invalid();
  return {...normalizeFileUpdateRow(x,x.boardId,x.itemId),boardId:x.boardId,itemId:x.itemId,authorName:x.authorName,authorNames:authors[x.boardId]??{},boardName:x.boardName,itemTitle:x.itemTitle,
   read:x.read,mentioned:x.mentioned,bookmarked:x.bookmarked,canPost:x.canPost,...(typeof x.itemSubscription==='boolean'?{itemSubscription:x.itemSubscription}:{}),social:normalizeSocial(x.social),mentions:x.mentions.map(({id,label})=>({id,label}))};
 });
 if(new Set(items.map(x=>x.id)).size!==items.length||BigInt(raw.filterUnreadCount)<BigInt(items.filter(x=>!x.read).length))throw invalid();
 const feedBadge=normalizeFeedBadge(raw.feedBadge,workspaceId,userId);
 if(raw.feedBadge!==undefined&&(!feedBadge||BigInt(feedBadge.unreadCount)>BigInt(raw.unreadCount)))throw invalid();
 return {items,hasMore:raw.hasMore,interactive:true,boards,...(feedBadge?{feedBadge}:{}),unreadCount:raw.unreadCount,filterUnreadCount:raw.filterUnreadCount,cutoffAt:raw.cutoffAt,cutoffId:raw.cutoffId};
}
export async function setFeedSubscription(api,workspaceId,userId,boardId,subscribed){
 scope(workspaceId,userId);if(!validUuid(boardId)||typeof subscribed!=='boolean')throw invalid();
 const raw=await api.rpc('wm_board_feed_subscription_v1',{p_workspace_id:workspaceId,p_board_id:boardId,p_subscribed:subscribed},{retryUnauthorized:false});
 if(raw?.workspaceId!==workspaceId||raw.userId!==userId||raw.boardId!==boardId||raw.subscribed!==subscribed)throw invalid();
 return raw.subscribed;
}
export async function markFeedAllRead(api,workspaceId,userId,filter,boardId,snapshot){
 scope(workspaceId,userId);checkFilter(filter,boardId);
 if(!date(snapshot?.cutoffAt)||!count(snapshot.cutoffId))throw invalid();
 const raw=await api.rpc('wm_board_feed_mark_all_v1',{p_workspace_id:workspaceId,p_filter:filter,p_board_id:boardId,p_cutoff_at:snapshot.cutoffAt,p_cutoff_id:snapshot.cutoffId},{retryUnauthorized:false});
 if(raw?.workspaceId!==workspaceId||raw.userId!==userId||raw.filter!==filter||raw.boardId!==boardId||!count(raw.markedCount))throw invalid();
 return raw.markedCount;
}
export async function setItemFeedSubscription(api,workspaceId,userId,boardId,itemId,subscribed){
 scope(workspaceId,userId);
 if(!validUuid(boardId)||!validUuid(itemId)||typeof subscribed!=='boolean')throw invalid();
 const raw=await api.rpc('wm_board_item_feed_subscription_v1',{p_workspace_id:workspaceId,p_board_id:boardId,p_item_id:itemId,p_subscribed:subscribed},{retryUnauthorized:false});
 const feedBadge=normalizeFeedBadge(raw?.feedBadge,workspaceId,userId);
 if(raw?.workspaceId!==workspaceId||raw.userId!==userId||raw.boardId!==boardId||raw.itemId!==itemId||raw.subscribed!==subscribed||!feedBadge)throw invalid();
 return {subscribed,feedBadge};
}
/** Same signed thread/reaction APIs as the item drawer, scoped to one row.
 * No network work is performed when constructing a card. */
export function feedRowActions(api,auth,row,current,sessionCurrent){
 const {boardId,itemId,id,canPost}=row,actor=auth.userId;
 const requireCurrent=()=>{if(!current())throw new ApiError('Feed access changed.',403);};
 const requireEdit=()=>{requireCurrent();if(!canPost)throw new ApiError('Board edit access required.',403);};
 const storage=scope=>new BoardUpdateAttachmentStorage(auth,boardId,itemId,{current:scope});
 const cleanup=async(request)=>{
  if(!sessionCurrent())return;
  const pending=await pendingBoardUpdateFiles(api,boardId,itemId,request);
  await storage(sessionCurrent).removePending(pending,request);
  if(pending.length&&(await pendingBoardUpdateFiles(api,boardId,itemId,request)).some(path=>pending.includes(path)))throw Error('Pending reply cleanup could not be verified.');
 };
 const preview=async file=>{
  requireCurrent();if(await api.allowed(boardId,'view')!==true)throw new ApiError('Board view access changed.',403);
  requireCurrent();return (await storage(current).download(file)).blob;
 };
 const download=async file=>{
  const blob=await preview(file);requireCurrent();
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download=file.fileName;link.rel='noopener';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 const same=target=>{requireCurrent();if(target!==id)throw invalid();};
 const pdfAssetBase=new URL('../../apps/Chatroom/ui/generated/pdfjs/',import.meta.url).href;
 return {download,preview,pdfAssetBase,social:{
  pdfAssetBase,seenBy:target=>{same(target);return loadBoardUpdateSeenBy(api,boardId,itemId,id);},
  loadThread:(target,after)=>{same(target);return loadRichReplyThread(api,boardId,itemId,id,after);},
  reply:(target,request,body,ids)=>{same(target);requireEdit();return ids?.length?postBoardMentionReply(api,boardId,itemId,id,request,body,ids,actor):postBoardUpdateReply(api,boardId,itemId,id,request,body,actor);},
  react:(target,reaction)=>{same(target);requireEdit();return setBoardUpdateReaction(api,boardId,itemId,id,reaction);},
  markSeen:ids=>{requireCurrent();if(ids.some(target=>target!==id))throw invalid();return markBoardUpdatesSeen(api,boardId,itemId,ids);},
  mentionDirectory:query=>{requireEdit();return findBoardMentionPeople(api,boardId,itemId,query);},
  teamDirectory:query=>{requireEdit();return findReplyMentionChoices(api,boardId,itemId,query);},
  selectAttachments:selectBoardUpdateFiles,cleanupAttachments:cleanup,previewAttachment:preview,
  richReply:async(target,request,body,draft,selected,ids,teams,onProgress)=>{
   same(target);requireEdit();
   if(await api.allowed(boardId,'edit')!==true)throw new ApiError('Board edit access changed.',403);
   requireEdit();
   try{const staged=await storage(current).stage(request,selected,onProgress);requireEdit();
    return await postRichReply(api,boardId,itemId,id,request,body,draft,staged,ids,teams,actor);
   }catch(error){if(!current()&&sessionCurrent())try{await cleanup(request);}catch{}throw error;}
  }
 }};
}
