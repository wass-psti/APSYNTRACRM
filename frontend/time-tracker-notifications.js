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
 const validCount=value=>Number.isSafeInteger(value)&&value>=0;
 if(!response||typeof response!=='object'||response.contract!=='tt-notifications-1'||
    response.actorId!==userId||response.workspaceId!==workspaceId||response.boardId!==boardId||
    !Array.isArray(response.items)||!validCount(response.otPending)||
    !validCount(response.leavePending)||typeof response.otEnabled!=='boolean'||
    typeof response.leaveEnabled!=='boolean')
  throw new Error('TimeTracker notification projection is invalid');
 const total=response.otPending+response.leavePending;
 if(!Number.isSafeInteger(total))
  throw new Error('TimeTracker notification count exceeds the supported range');
 if(response.items.length>total)
  throw new Error('TimeTracker notification count does not cover its returned items');
 const items=response.items.map(item=>{
  if(!item||typeof item!=='object'||!['ot','leave'].includes(item.kind)||
     typeof item.id!=='string'||!item.id||typeof item.name!=='string'||!item.name.trim()||
     !day.test(item.date||'')||!Number.isFinite(Date.parse(item.at))||
     (item.endDate!=null&&!day.test(item.endDate))||
     (item.minutes!=null&&(!Number.isSafeInteger(item.minutes)||item.minutes<0))||
     (item.days!=null&&(!Number.isSafeInteger(item.days)||item.days<0)))
   throw new Error('TimeTracker notification item is invalid');
  return Object.freeze({kind:item.kind,view:item.kind==='leave'?'leave':'ot',id:item.id.slice(0,160),
   name:item.name.slice(0,120),date:item.date,endDate:day.test(item.endDate||'')?item.endDate:'',
   minutes:Number.isInteger(item.minutes)?item.minutes:null,
   days:Number.isInteger(item.days)?item.days:null,at:item.at});
 }).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
 return Object.freeze({items:Object.freeze(items),otPending:response.otPending,leavePending:response.leavePending,total,
  otEnabled:response.otEnabled,leaveEnabled:response.leaveEnabled});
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
 // CP-SHELL-05: grouped like an inbox (Today / Last 7 days / Earlier) with an initials
 // avatar, a colour per request type and a "Needs review" marker. Every item is a
 // pending approval, so the marker is real state, not a simulated unread flag.
 const groups=[['today','Today'],['week','Last 7 days'],['earlier','Earlier']];
 const bucket=item=>{
  const ms=now.getTime()-Date.parse(item.at);
  const startOfToday=new Date(now);startOfToday.setHours(0,0,0,0);
  return Date.parse(item.at)>=startOfToday.getTime()?'today':ms<7*86400000?'week':'earlier';
 };
 const initials=name=>String(name).replace(/\(.*?\)/g,'').trim().split(/\s+/).filter(Boolean)
  .slice(0,2).map(part=>part[0]).join('').toUpperCase()||'?';
 const row=item=>{
   const title=item.kind==='ot'?
    'Overtime request · '+(minutesLabel(item.minutes)||'—'):
    'Leave request'+(item.days?' · '+item.days+' day'+(item.days===1?'':'s'):'');
   const when=item.kind==='leave'&&item.endDate&&item.endDate!==item.date?
    fmtDay(item.date)+' – '+fmtDay(item.endDate):fmtDay(item.date);
   const text=(item.name+' '+title+' '+when).toLowerCase();
   return '<li data-notify-text="'+esc(text)+'"><button type="button" class="tt-notify-item tt-notify-'+item.kind+'" data-tt-notification-view="'+item.view+'" data-tt-notification-id="'+esc(item.id)+'">'+
    '<span class="tt-notify-avatar" aria-hidden="true">'+esc(initials(item.name))+'<span class="tt-notify-icon">'+(item.kind==='ot'?'◷':'✈')+'</span></span>'+
    '<span class="tt-notify-text"><strong>'+esc(item.name)+'</strong><span>'+esc(title)+(when?' · '+esc(when):'')+'</span>'+
    '<span class="tt-notify-source">TimeTracker · '+(item.kind==='ot'?'Overtime':'Leave Manager')+'</span></span>'+
    '<span class="tt-notify-meta"><time datetime="'+esc(item.at)+'">'+esc(ago(item.at,now))+'</time>'+
    '<span class="tt-notify-pending"><span class="sr-only">Needs review</span></span></span></button></li>';
 };
 return '<div class="tt-notify-summary">'+summary+'</div>'+groups.map(([key,label])=>{
  const items=model.items.filter(item=>bucket(item)===key);
  return items.length?'<section class="tt-notify-group" aria-label="'+label+'"><h3 class="tt-notify-group-title">'+label+'</h3>'+
   '<ul class="tt-notify-list" role="list">'+items.map(row).join('')+'</ul></section>':'';
 }).join('');
}
