import {frtActorLabel,frtEventLabel,frtAuditDetailEntries} from './frt-collaboration.js';
import {lucideMarkup} from './lucide-icons.js';
const e=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
export function canSubmitFRTComment(value,busy=false){
 if(busy||typeof value!=='string')return false;
 const body=value.trim();
 return body.length>0&&body.length<=4000;
}
const date=value=>{const parsed=Date.parse(value);return Number.isFinite(parsed)?new Date(parsed).toLocaleString('en-PH',{dateStyle:'medium',timeStyle:'short'}):'—';};
const icon=(name,className='')=>'<svg class="frt-collab-icon '+e(className)+'" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+lucideMarkup(name)+'</svg>';
const activityIcon=action=>({REQUEST_CREATED:'file-text',FINANCE_APPROVED:'circle-check',REQUEST_REJECTED:'x',GM_VERIFIED:'shield-check',BANK_EXECUTION_RECORDED:'wallet',LIQUIDATION_SUBMITTED:'file-text',LIQUIDATION_APPROVED:'circle-check',COMMENT_ADDED:'message-square',FINANCE_APPROVAL_REVOKED:'rotate-ccw',GM_VERIFICATION_REVOKED:'rotate-ccw',REQUEST_CLOSED:'archive',REQUEST_ARCHIVED:'archive',REQUEST_FILING_STATUS_CHANGED:'file-text',REQUEST_DATE_CORRECTED:'clock',LIQUIDATION_REMINDER_SENT:'bell',REQUEST_PERSON_ASSIGNED:'user'}[action]||'activity');
const safeCount=value=>Number.isSafeInteger(value)&&value>=0?value.toLocaleString('en-US'):'—';
export function renderFRTComments(comments,{currentUserId='',currentUserName=''}={}){
 if(!Array.isArray(comments)||!comments.length)return '<div class="frt-collab-empty">No comments yet. Start the discussion for this request.</div>';
 return '<ol class="frt-collab-thread">'+comments.map(comment=>'<li class="frt-collab-comment"><header><strong>'+e(frtActorLabel(comment.userId,{currentUserId,currentUserName},comment.userName))+'</strong><time datetime="'+e(comment.createdAt)+'">'+e(date(comment.createdAt))+'</time></header><p>'+e(comment.body)+'</p></li>').join('')+'</ol>';
}
export function renderFRTActivityEvents(events,requests,{currentUserId='',currentUserName=''}={}){
 if(!Array.isArray(events)||!events.length)return '<div class="frt-collab-empty">No persisted activity events match these filters.</div>';
 const requestMap=new Map((Array.isArray(requests)?requests:[]).map(request=>[request.requestId,request]));
 return '<ol class="frt-collab-events frt-collab-timeline">'+events.map(event=>{const request=requestMap.get(event.requestId),details=frtAuditDetailEntries(event.details);
  return '<li class="frt-collab-event" data-frt-activity-event><span class="frt-collab-event-icon">'+icon(activityIcon(event.action))+'</span><div class="frt-collab-event-body">'+
   '<div class="frt-collab-event-head"><div class="frt-collab-event-heading"><strong>'+e(frtEventLabel(event.action))+'</strong><span class="frt-collab-event-code">'+e(event.action)+'</span></div><time datetime="'+e(event.createdAt)+'">'+e(date(event.createdAt))+'</time></div>'+
   '<p class="frt-collab-event-reference">'+e(request?.voucher||'')+(request?' · ':'')+e(request?.title||event.requestId)+'</p>'+
   '<div class="frt-collab-event-actor">'+icon('user')+'<span>Actor: '+e(frtActorLabel(event.userId,{currentUserId,currentUserName},event.userName))+'</span></div>'+
   (details.length?'<dl>'+details.map(item=>'<div><dt>'+e(item.label)+'</dt><dd>'+e(item.value)+'</dd></div>').join('')+'</dl>':'')+'</div></li>';
 }).join('')+'</ol>';
}
const eventTone=action=>/REJECTED|REVOKED|DELETED|BLOCKED/.test(action)?'is-negative':/ARCHIVED|CORRECTED|CHANGED|ASSIGNED|UPDATED/.test(action)?'is-neutral':'is-positive';
/** Activity Log table; the request detail keeps its compact timeline. */
export function renderFRTActivityTable(events,requests,{currentUserId='',currentUserName=''}={}){
 if(!Array.isArray(events)||!events.length)return '<div class="frt-collab-empty">No activity matches these filters.</div>';
 const requestMap=new Map((Array.isArray(requests)?requests:[]).map(request=>[request.requestId,request]));
 const stamp=value=>{const parsed=Date.parse(value);return Number.isFinite(parsed)?new Date(parsed).toLocaleString('en-US'):'—';};
 return '<div class="frt-activity-scroll" role="region" tabindex="0" aria-label="Activity log entries"><table class="frt-activity-table"><thead><tr><th scope="col">Timestamp</th><th scope="col">User</th><th scope="col">Action</th><th scope="col">Details</th></tr></thead><tbody>'+
  events.map(event=>{const request=requestMap.get(event.requestId),details=frtAuditDetailEntries(event.details);
   return '<tr data-frt-activity-event><td><time datetime="'+e(event.createdAt)+'">'+e(stamp(event.createdAt))+'</time></td><td>'+e(frtActorLabel(event.userId,{currentUserId,currentUserName},event.userName))+'</td>'+
    '<td><span class="frt-activity-code '+eventTone(String(event.action||''))+'" title="'+e(event.action)+'">'+e(frtEventLabel(event.action))+'</span></td>'+
    '<td><strong>'+e(request?.title||event.requestId)+'</strong>'+(request?'<span>'+e(request.voucher)+'</span>':'')+details.map(item=>'<span>'+e(item.label)+': '+e(item.value)+'</span>').join('')+'</td></tr>';
  }).join('')+'</tbody></table></div>';
}
export function renderFRTActivityFilters({companies=[],requests=[],companyCode='',requestId='',action='',search='',canExport=false}={}){
 const actions=['REQUEST_CREATED','FINANCE_APPROVED','REQUEST_REJECTED','GM_VERIFIED','BANK_EXECUTION_RECORDED','LIQUIDATION_SUBMITTED','LIQUIDATION_APPROVED','COMMENT_ADDED','FINANCE_APPROVAL_REVOKED','GM_VERIFICATION_REVOKED','REQUEST_CLOSED','REQUEST_ARCHIVED','REQUEST_FILING_STATUS_CHANGED','REQUEST_DATE_CORRECTED','REQUEST_PERSON_ASSIGNED','LIQUIDATION_REMINDER_SENT'];
 return '<form class="frt-collab-filters" data-frt-activity-filters><label class="frt-collab-search"><span>Search</span>'+icon('search')+'<input name="search" type="search" maxlength="80" value="'+e(search)+'" placeholder="Search logs..."/></label>'+
  '<label><span>Action</span><select name="action"><option value="">All Actions</option>'+actions.map(value=>'<option value="'+value+'"'+(action===value?' selected':'')+'>'+e(frtEventLabel(value))+'</option>').join('')+'</select></label>'+
  '<label><span>Company</span><select name="companyCode">'+companies.map(company=>'<option value="'+e(company.code)+'"'+(company.code===companyCode?' selected':'')+'>'+e(company.name)+' ('+e(company.code)+')</option>').join('')+'</select></label>'+
  '<label><span>Request</span><select name="requestId"><option value="">All requests</option>'+requests.map(request=>'<option value="'+e(request.requestId)+'"'+(request.requestId===requestId?' selected':'')+'>'+e(request.voucher)+' · '+e(request.title)+'</option>').join('')+'</select></label>'+
  '<button type="submit">'+icon('filter')+'<span>Apply filters</span></button>'+
  '<button type="button" class="frt-collab-export" data-frt-activity-export'+(canExport?'':' disabled')+'>'+icon('download')+'<span>Export CSV</span></button></form>';
}
export function renderFRTNotificationSummary(aging){
 if(!aging)return '';
 const fields=[['Pending liquidation','pending_total','clipboard-list',''],['Awaiting bank execution','awaiting_bank_execution','wallet',''],['On track','on_track','circle-check',''],['Due within 24 hours','due_soon','clock','is-due-soon'],['Overdue','overdue','triangle-alert','is-overdue'],['Completed','completed','circle-check','']];
 return '<section class="frt-collab-summary-grid" aria-label="Liquidation aging summary">'+fields.map(([label,key,symbol,tone])=>{const count=safeCount(aging[key]);return '<article class="frt-collab-summary-card '+tone+'" aria-label="'+e(label+': '+count)+'"><span class="frt-collab-summary-icon">'+icon(symbol)+'</span><span class="frt-collab-summary-copy"><span>'+e(label)+'</span><strong>'+count+'</strong></span></article>';}).join('')+'</section>';
}
export function renderFRTNotifications(notifications,requests,{currentUserId='',currentUserName=''}={}){
 if(!Array.isArray(notifications)||!notifications.length)return '<div class="frt-collab-empty">No request notifications or upcoming liquidation deadlines for this company.</div>';
 const requestMap=new Map((Array.isArray(requests)?requests:[]).map(request=>[request.requestId,request]));
 return '<ol class="frt-collab-events frt-collab-notifications">'+notifications.map(item=>{const request=requestMap.get(item.requestId),overdue=item.type==='overdue',dueSoon=item.type==='due-soon';const tone=overdue?'is-overdue':dueSoon?'is-due-soon':'',label=overdue?'Overdue':dueSoon?'Due soon':'Request update',symbol=overdue?'triangle-alert':dueSoon?'clock':'bell';
  return '<li class="frt-collab-event frt-collab-notification '+tone+'"><span class="frt-collab-event-icon">'+icon(symbol)+'</span><div class="frt-collab-event-body frt-collab-notification-content">'+
   '<div class="frt-collab-event-head"><span class="frt-collab-notification-badge '+tone+'">'+icon(symbol)+e(label)+'</span><time datetime="'+e(item.createdAt)+'">'+e(date(item.createdAt))+'</time></div>'+
   '<h3 class="frt-collab-notification-title">'+e(item.title)+'</h3><p class="frt-collab-notification-message">'+e(item.message)+'</p>'+
   '<button type="button" class="frt-collab-notification-open" data-frt-notification-request="'+e(item.requestId)+'">'+icon('arrow-right')+'<span>Open '+e(request?.voucher||'request')+'</span></button></div></li>';
 }).join('')+'</ol>';
}
