/** Signed Feed count, kept separate from bell notifications. No network or timers. */
import {isWorkspaceId} from './workspace-identity.js';
export function normalizeFeedBadge(raw,workspaceId,userId){
 if(!raw||!isWorkspaceId(workspaceId)||!isWorkspaceId(userId)||raw.workspaceId!==workspaceId||raw.userId!==userId||
 typeof raw.unreadCount!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(raw.unreadCount)||
 typeof raw.asOf!=='string'||!Number.isFinite(Date.parse(raw.asOf)))return null;
 return {workspaceId,userId,unreadCount:raw.unreadCount,asOf:raw.asOf};
}
export function newerFeedBadge(previous,next){
 if(!next)return previous;
 if(!previous||previous.workspaceId!==next.workspaceId||previous.userId!==next.userId)return next;
 const delta=Date.parse(next.asOf)-Date.parse(previous.asOf);
 // The server emits UTC timestamps. Preserve fractional ordering on equal ms.
 return delta>0||delta===0&&next.asOf>=previous.asOf?next:previous;
}
export function renderFeedBadge(root,badge){
 const count=badge?.unreadCount??'0',label='Update Feed'+(count!=='0'?', '+count+' unread updates':'');
 for(const button of root.querySelectorAll('[data-aps-board-update-feed]')){
  let element=button.querySelector('.aps-feed-unread-badge');
  if(count==='0')element?.remove();
  else{
   if(!element){element=root.createElement('span');element.className='aps-feed-unread-badge';element.setAttribute('aria-hidden','true');button.append(element);}
   element.textContent=BigInt(count)>99n?'99+':count;
  }
  button.setAttribute('aria-label',label);button.title=label;
 }
}
