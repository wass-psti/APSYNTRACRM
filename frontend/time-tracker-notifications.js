import {lucideIconMarkup} from './lucide-icon-system.js?v=cp-crm-icon-01';
/** TimeTracker bell notifications (CP-TT-OT-INTERNS-NOTIFY-01).
 * Pending OT requests for HR / System Admin and pending leave requests for HR,
 * read from the signed timetracker_notifications RPC. Presentation only.
 */
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const day=/^\d{4}-\d{2}-\d{2}$/;
const fmtDay=value=>day.test(value||'')?new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric'})
 .format(new Date(value+'T00:00:00Z')):'';
const minutesLabel=m=>Number.isInteger(m)&&m>0?(Math.floor(m/60)?Math.floor(m/60)+'h':'')+(m%60?(m>=60?' ':'')+m%60+'m':''):'';
const ago=(at,now)=>{
 const ms=now.getTime()-Date.parse(at);
 if(!Number.isFinite(ms)||ms<60000)return 'just now';
 const min=Math.floor(ms/60000);
 if(min<60)return min+'m ago';
 const h=Math.floor(min/60);
 if(h<24)return h+'h ago';
 return Math.floor(h/24)+'d ago';
};

/** Validate the signed response for the current identity and board. */
export function projectTimeTrackerNotifications(response,{userId,workspaceId,boardId}={}){
 if(!response||typeof response!=='object'||response.contract!=='tt-notifications-1'||
    response.actorId!==userId||response.workspaceId!==workspaceId||response.boardId!==boardId||
    !Array.isArray(response.items))
  throw new Error('TimeTracker notifications are unverified');
 const items=response.items.filter(item=>item&&['ot','leave'].includes(item.kind)&&
  typeof item.id==='string'&&typeof item.name==='string'&&Number.isFinite(Date.parse(item.at)))
  .map(item=>Object.freeze({kind:item.kind,view:item.kind==='leave'?'leave':'ot',id:item.id.slice(0,160),
   name:item.name.slice(0,120),date:day.test(item.date||'')?item.date:'',
   endDate:day.test(item.endDate||'')?item.endDate:'',
   minutes:Number.isInteger(item.minutes)?item.minutes:null,
   days:Number.isInteger(item.days)?item.days:null,at:item.at}))
  .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
 const otPending=Number.isSafeInteger(response.otPending)&&response.otPending>=0?response.otPending:0;
 const leavePending=Number.isSafeInteger(response.leavePending)&&response.leavePending>=0?response.leavePending:0;
 return Object.freeze({items:Object.freeze(items),otPending,leavePending,total:otPending+leavePending,
  otEnabled:response.otEnabled===true,leaveEnabled:response.leaveEnabled===true});
}

export function timeTrackerNotificationBadge(model){
 const total=model?.total||0;
 return total>99?'99+':total>0?String(total):'';
}

/** Drawer body. Items are buttons that open the OT or Leave Manager page. */
export function renderTimeTrackerNotifications(model,now=new Date()){
 if(!model||(!model.otEnabled&&!model.leaveEnabled))
  return '<div class="aps-monday-notification-empty tt-notify-empty"><h3>No notifications</h3>'+
   '<p>Overtime and leave approvals appear here for HR and System Admin.</p></div>';
 const summary=[model.otEnabled?'<button type="button" class="tt-notify-chip" data-tt-notification-view="ot">'+
   '<strong>'+model.otPending+'</strong> pending OT</button>':'',
  model.leaveEnabled?'<button type="button" class="tt-notify-chip" data-tt-notification-view="leave">'+
   '<strong>'+model.leavePending+'</strong> pending leave</button>':''].join('');
 if(!model.items.length)
  return '<div class="tt-notify-summary">'+summary+'</div>'+
   '<div class="aps-monday-notification-empty tt-notify-empty"><h3>You’re all caught up</h3>'+
   '<p>No overtime'+(model.leaveEnabled?' or leave':'')+' requests are waiting for approval.</p></div>';
 return '<div class="tt-notify-summary">'+summary+'</div><ul class="tt-notify-list" role="list">'+
  model.items.map(item=>{
   const title=item.kind==='ot'?
    'Overtime request · '+(minutesLabel(item.minutes)||'—'):
    'Leave request'+(item.days?' · '+item.days+' day'+(item.days===1?'':'s'):'');
   const when=item.kind==='leave'&&item.endDate&&item.endDate!==item.date?
    fmtDay(item.date)+' – '+fmtDay(item.endDate):fmtDay(item.date);
   return '<li><button type="button" class="tt-notify-item tt-notify-'+item.kind+'" data-tt-notification-view="'+item.view+'" data-tt-notification-id="'+esc(item.id)+'">'+
    '<span class="tt-notify-icon" aria-hidden="true">'+lucideIconMarkup(item.kind==='ot'?'clock':'route',{size:16})+'</span>'+
    '<span class="tt-notify-text"><strong>'+esc(item.name)+'</strong><span>'+esc(title)+(when?' · '+esc(when):'')+'</span></span>'+
    '<time datetime="'+esc(item.at)+'">'+esc(ago(item.at,now))+'</time></button></li>';
  }).join('')+'</ul>';
}
