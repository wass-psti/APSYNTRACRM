/** Native LRM first vertical slice. All mutations go through signed RPCs.
 * No attendance mutation, board storage, or localStorage persistence. */
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function leaveDuration(start,end){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(start||'')||!/^\d{4}-\d{2}-\d{2}$/.test(end||''))return null;
 const a=new Date(start+'T00:00:00Z'),b=new Date(end+'T00:00:00Z');
 if(!Number.isFinite(+a)||!Number.isFinite(+b)||b<a||a.toISOString().slice(0,10)!==start||b.toISOString().slice(0,10)!==end)return null;
 const calendarDays=(b-a)/86400000+1;
 if(calendarDays>3661)return null;
 let workingDays=0;
 for(let d=new Date(a);d<=b;d.setUTCDate(d.getUTCDate()+1))if(d.getUTCDay()!==0&&d.getUTCDay()!==6)workingDays++;
 return {calendarDays,workingDays};
}
const option=(value,label,selected=false)=>'<option value="'+esc(value)+'"'+(selected?' selected':'')+'>'+esc(label)+'</option>';
const lrmIcon=path=>'<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+path+'</svg>';
const LRM_ICONS=Object.freeze({
 Approve:lrmIcon('<path d="M20 6 9 17l-5-5"/>'),
 Reject:lrmIcon('<path d="M18 6 6 18M6 6l12 12"/>'),
 Cancel:lrmIcon('<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>'),
 View:lrmIcon('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>')
});
/** Compact icon action for request rows; the label stays for tooltips and assistive tech. */
const iconBtn=(action,label,extra='',tone='')=>'<button type="button" class="tt-lrm-button tt-lrm-icon-button'+(tone?' tt-lrm-icon-'+tone:'')+'" data-lrm-action="'+action+'" title="'+esc(label)+'" aria-label="'+esc(label)+'" '+extra+'>'+(LRM_ICONS[label]||'')+'<span class="tt-lrm-icon-label">'+esc(label)+'</span></button>';
const btn=(action,label,extra='',primary=false)=>'<button type="button" class="tt-lrm-button'+(primary?' tt-lrm-primary':'')+'" data-lrm-action="'+action+'" '+extra+'>'+esc(label)+'</button>';
const panel=(title,body)=>'<section class="tt-lrm-panel"><h3>'+esc(title)+'</h3>'+body+'</section>';
const table=(headers,rows)=>'<div class="tt-lrm-table"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+(rows.join('')||'<tr><td colspan="'+headers.length+'">No matching records.</td></tr>')+'</tbody></table></div>';
const row=values=>'<tr>'+values.map(v=>'<td>'+v+'</td>').join('')+'</tr>';
const dateTime=value=>value?new Date(value).toLocaleString('en-PH',{timeZone:'Asia/Manila'}):'—';
/** Readable Philippine time, e.g. "Dec 3, 2026, 11:02 AM". */
export const leaveWhen=value=>{const t=value?new Date(value):null;return t&&Number.isFinite(+t)?t.toLocaleString('en-US',{timeZone:'Asia/Manila',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}):'—';};
const day=value=>value?new Date(value+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):'—';
const span=r=>day(r.start_date)+(r.start_date===r.end_date?'':' – '+day(r.end_date));
const approved=r=>['Approved','Approved Without Pay'].includes(r.status);
const num=v=>Number(v)||0;
const fmtNum=v=>{const n=num(v);return Number.isInteger(n)?String(n):String(Math.round(n*100)/100);};
const days=n=>n+' '+(n===1?'day':'days');
const sum=(items,fn)=>items.reduce((n,r)=>n+num(fn(r)),0);
const color=id=>({vacation:'#5036c9',sick:'#3688d8',emergency:'#e4755e',birthday:'#a36ac4',bereavement:'#64748b',official:'#16856c',paternity_maternity:'#d89b31',vl_eo_002_sec24:'#8494bb'}[id]||'#64748b');
const initials=name=>esc(String(name||'?').trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase());
const avatar=(name,sub='')=>'<span class="tt-lrm-person"><span class="tt-lrm-avatar">'+initials(name)+'</span>'+(sub?'<span class="tt-lrm-person-text"><strong>'+esc(name||'—')+'</strong>'+sub+'</span>':'<strong>'+esc(name||'—')+'</strong>')+'</span>';
/** Filing time under the employee's name: HR decides in filing order per protocol. */
const filedLine=r=>r?.submitted_at?'<small class="tt-lrm-filed">Filed <time datetime="'+esc(r.submitted_at)+'">'+esc(leaveWhen(r.submitted_at))+'</time></small>':'';
/** Display label; the stored status values are unchanged. */
export const leaveStatusLabel=status=>status==='Approved'?'Approved with Pay':status==='Approved Without Pay'?'Approved without Pay':String(status||'');
const badge=status=>'<span class="tt-lrm-status tt-lrm-'+esc(String(status).toLowerCase().replaceAll(' ','-'))+'">'+esc(leaveStatusLabel(status))+'</span>';
/** Requests status filters. "Approved with Pay" and "Approved without Pay" are distinct. */
export const LEAVE_STATUS_FILTERS=Object.freeze([['','All'],['Pending','Pending'],['Approved','Approved with Pay'],['Approved Without Pay','Approved without Pay'],['Rejected','Rejected'],['Cancelled','Cancelled']]);
/** Simple leave-date presets; "custom" reveals From / To inputs. */
export const LEAVE_DATE_RANGES=Object.freeze([['','Any dates'],['upcoming','Upcoming'],['this_month','This month'],['last_month','Last month'],['last_3_months','Last 3 months'],['this_year','This year'],['custom','Custom range…']]);
/** Inclusive [start,end] leave-date window for a preset; open ends are ''. */
export function leaveDateWindow(range,today,from='',to=''){
 if(!range||!/^\d{4}-\d{2}-\d{2}$/.test(today||''))return ['',''];
 const d=new Date(today+'T00:00:00Z'),y=d.getUTCFullYear(),m=d.getUTCMonth();
 const iso=(yy,mm,dd)=>new Date(Date.UTC(yy,mm,dd)).toISOString().slice(0,10);
 if(range==='upcoming')return [today,''];
 if(range==='this_month')return [iso(y,m,1),iso(y,m+1,0)];
 if(range==='last_month')return [iso(y,m-1,1),iso(y,m,0)];
 if(range==='last_3_months')return [iso(y,m-2,1),iso(y,m+1,0)];
 if(range==='this_year')return [y+'-01-01',y+'-12-31'];
 if(range==='custom')return [from||'',to||''];
 return ['',''];
}
/** One filter for the Requests table and its CSV export. A request matches a
 * date window when any of its leave days fall inside it. */
export function filterLeaveRequests(data,{filter='',status='',typeFilter='',range='',from='',to=''}={}){
 const types=data?.types||[];
 const typeName=id=>types.find(t=>t.id===id)?.name||id;
 const [start,end]=leaveDateWindow(range,data?.today,from,to);
 const q=String(filter||'').toLowerCase();
 return (data?.requests||[]).filter(r=>(!status||r.status===status)&&
  (!typeFilter||r.type_id===typeFilter)&&
  (!start||String(r.end_date)>=start)&&(!end||String(r.start_date)<=end)&&
  (!q||[r.employee_name,r.reason,typeName(r.type_id)].join(' ').toLowerCase().includes(q)));
}
/** Latest decision record (approval, rejection or cancellation) for a request. */
export function leaveDecision(data,r){
 if(!r||r.status==='Pending')return null;
 const h=(data?.history||[]).find(h=>h.request_id===r.id&&h.new_status===r.status);
 const name=h?.actor_name||(data?.employees||[]).find(e=>e.id===r.reviewed_by)?.name||(r.reviewed_by&&r.reviewed_by===r.employee_id?r.employee_name:'')||'—';
 return {name,at:h?.created_at||r.reviewed_at||'',comment:h?.comment??r.review_comment??''};
}
const dateAt=(d,offset=0)=>{const x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+offset);return x.toISOString().slice(0,10);};
const monthRange=(today,offset)=>{const d=new Date(today+'T00:00:00Z');const a=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+offset,1));const b=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+offset+1,0));return {start:a.toISOString().slice(0,10),end:b.toISOString().slice(0,10),label:a.toLocaleDateString('en-US',{month:'short',timeZone:'UTC'})};};
const overlapDays=(r,start,end)=>leaveDuration(r.start_date>start?r.start_date:start,r.end_date<end?r.end_date:end)?.workingDays||0;
const metric=(label,value,note,warning=false)=>'<div class="tt-lrm-metric'+(warning?' tt-lrm-warning':'')+'"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></div>';
const dialog=(title,description,body)=>'<dialog class="tt-lrm-dialog" aria-labelledby="tt-lrm-dialog-title"><header><div><h3 id="tt-lrm-dialog-title">'+esc(title)+'</h3><p>'+esc(description)+'</p></div>'+btn('close','×','aria-label="Close"')+'</header><p data-lrm-feedback role="status" aria-live="polite"></p>'+body+'</dialog>';
const footer=label=>'<footer>'+btn('close','Cancel')+'<button type="submit" class="tt-lrm-button tt-lrm-primary">'+esc(label)+'</button></footer>';
export function renderLeaveManager(data,{filter='',status='',page=0,tab='dashboard',modal=null,from='',to='',typeFilter='',range='',sortDesc=true}={}){
 const requests=data.requests||[],types=data.types||[],balances=data.balances||[],history=data.history||[],employees=data.employees||[],ledger=data.ledger||[];
 const eligible=data.role==='HR'&&data.can_review===true;
 const canViewAllBalances=data.can_view_all_balances===true;
 const typeName=id=>types.find(t=>t.id===id)?.name||id;
 const employeeName=id=>employees.find(e=>e.id===id)?.name||(id===data.actor_id?data.profile?.name:requests.find(r=>r.employee_id===id)?.employee_name)||'—';
 const typeMark=id=>'<span class="tt-lrm-type"><span class="tt-lrm-dot tt-lrm-type-'+esc(id)+'"></span>'+esc(typeName(id))+'</span>';
 const pending=requests.filter(r=>r.status==='Pending'),accepted=requests.filter(approved);
 const reviewable=pending.filter(r=>eligible&&r.employee_id!==data.actor_id);
 const current=accepted.filter(r=>overlapDays(r,data.today,data.today)>0);
 const awayIds=new Set(current.map(r=>r.employee_id));
 const weekStart=dateAt(data.today,-new Date(data.today+'T00:00:00Z').getUTCDay()),weekEnd=dateAt(weekStart,6);
 const away=requests.filter(r=>(approved(r)||r.status==='Pending')&&overlapDays(r,weekStart,weekEnd)>0).sort((a,b)=>a.start_date.localeCompare(b.start_date));
 // CP-TT-LRM-PROFILE-45: the dashboard lists who is away today (approved leave only).
 const awayToday=current.slice().sort((a,b)=>String(a.employee_name).localeCompare(String(b.employee_name)));
 const thisMonth=monthRange(data.today,0),lastMonth=monthRange(data.today,-1);
 const monthly=m=>sum(accepted,r=>overlapDays(r,m.start,m.end));
 const monthDays=monthly(thisMonth),delta=monthDays-monthly(lastMonth);
 const sorted=items=>items.slice().sort((a,b)=>(sortDesc?-1:1)*String(a.start_date).localeCompare(String(b.start_date)));
 const requestActions=r=>{
  const id='data-id="'+esc(r.id)+'"';
  return r.status==='Pending'?(r.employee_id===data.actor_id?iconBtn('view','View',id)+iconBtn('decide','Cancel',id+' data-status="Cancelled"','reject'):eligible?iconBtn('approve','Approve',id,'approve')+iconBtn('reject','Reject',id,'reject')+iconBtn('view','View',id):'')+ (r.employee_id!==data.actor_id&&!eligible?iconBtn('view','View',id):''):iconBtn('view','View',id);
 };
 const decidedBy=r=>{const d=leaveDecision(data,r);return d?'<span class="tt-lrm-decided"><strong>'+esc(d.name)+'</strong><small>'+esc(leaveWhen(d.at))+'</small></span>':'<span class="tt-lrm-muted">Awaiting review</span>';};
 const reasonCell=r=>'<span class="tt-lrm-reason" title="'+esc(r.reason)+'">'+esc(r.reason)+'</span>';
 const requestRow=(r,compact=false)=>row(compact?
  [avatar(r.employee_name,filedLine(r)),typeMark(r.type_id),esc(span(r)),'<strong>'+esc(days(r.working_days))+'</strong>','<div class="tt-lrm-actions">'+requestActions(r)+'</div>']:
  [avatar(r.employee_name,filedLine(r)),typeMark(r.type_id),reasonCell(r),'<span class="tt-lrm-nowrap">'+esc(span(r))+'</span>','<strong>'+esc(days(r.working_days))+'</strong>',badge(r.status),decidedBy(r),'<div class="tt-lrm-actions">'+requestActions(r)+'</div>']);
 const searchBox=placeholder=>'<input type="search" data-lrm-search aria-label="'+esc(placeholder)+'" placeholder="'+esc(placeholder)+'" value="'+esc(filter)+'">';
 const pagination=(total,shown)=>'<div class="tt-lrm-table-footer">'+(total>25?btn('prev','Previous',page===0?'disabled':'')+btn('next','Next',(page+1)*25>=total?'disabled':''):'')+'<span>'+shown+' of '+total+' records</span></div>';
 const bar=(n,max,id)=>'<progress class="tt-lrm-progress tt-lrm-type-'+esc(id)+'" value="'+Math.max(0,num(n))+'" max="'+Math.max(1,num(max))+'"></progress>';
 const balanceTypes=types.filter(t=>t.deduction==='working_days');
 const balanceCell=(id,t)=>{const b=balances.find(x=>x.employee_id===id&&x.type_id===t.id);return b?'<span><strong>'+esc(b.remaining)+'</strong> / '+esc(b.allocated)+' left</span>'+bar(b.remaining,b.allocated,num(b.remaining)<=2?'low':t.id):'<span>0 / 0 left</span>'+bar(0,1,t.id);};
 const approvalRules='<details class="tt-lrm-rules"><summary>How leave approval works</summary><ul>'+
  '<li><strong>Who decides:</strong> HR. Nobody can decide their own request. Every employee can view all leave requests; only HR can approve, reject or adjust credits.</li>'+
  '<li><strong>Approve with Pay:</strong> paid leave. The working days are deducted from the employee\'s credits for that leave type, so enough credits are required. Not available for leave types whose paid policy is not configured.</li>'+
  '<li><strong>Approve without Pay:</strong> unpaid leave. No credits are deducted.</li>'+
  '<li><strong>Reject:</strong> final. Feedback is required, no credits are deducted, and the request cannot be reopened or approved later. The employee files a new request if needed.</li>'+
  '<li><strong>Cancel:</strong> the employee may cancel their own request while it is pending. Only pending requests can be decided.</li>'+
  '</ul></details>';
 let body='';
 if(tab==='dashboard'){
  // CP-TT-VISIBILITY-01: every employee sees the workspace roster and all leave requests.
  const roster=employees.length;
  const availability=roster?Math.round(100*(roster-employees.filter(e=>awayIds.has(e.id)).length)/roster)+'%':'—';
  const months=Array.from({length:6},(_,i)=>monthRange(data.today,i-5)).map(m=>({...m,value:monthly(m)}));
  const max=Math.max(1,...months.map(m=>m.value));
  const chart='<div class="tt-lrm-bars" aria-label="Approved working days over six months">'+months.map((m,i)=>'<div class="tt-lrm-bar"><span>'+m.value+'d</span><svg viewBox="0 0 60 130" role="img" aria-label="'+esc(m.label+' '+days(m.value))+'"><rect x="5" y="'+(130-120*m.value/max)+'" width="50" height="'+(120*m.value/max)+'" rx="5" fill="'+(i===5?'#5036c9':'#b6a5ec')+'"/></svg><strong>'+esc(m.label)+'</strong></div>').join('')+'</div>';
  let offset=0;
  const breakdown=types.map(t=>({id:t.id,name:t.name,n:sum(accepted.filter(r=>r.type_id===t.id),r=>overlapDays(r,thisMonth.start,thisMonth.end))})).filter(t=>t.n>0);
  const donut='<div class="tt-lrm-donut"><svg viewBox="0 0 120 120" role="img" aria-label="'+esc(days(monthDays))+'"><circle cx="60" cy="60" r="45" fill="none" stroke="#e5e7ef" stroke-width="15"/>'+breakdown.map(t=>{const length=monthDays?100*t.n/monthDays:0;const s='<circle cx="60" cy="60" r="45" fill="none" stroke="'+color(t.id)+'" stroke-width="15" pathLength="100" stroke-dasharray="'+length+' '+(100-length)+'" stroke-dashoffset="'+(-offset)+'" transform="rotate(-90 60 60)"/>';offset+=length;return s;}).join('')+'<text x="60" y="59" text-anchor="middle" class="tt-lrm-donut-number">'+monthDays+'</text><text x="60" y="73" text-anchor="middle" class="tt-lrm-donut-caption">days</text></svg><div>'+ (breakdown.map(t=>'<div class="tt-lrm-legend">'+typeMark(t.id)+'<strong>'+t.n+'</strong></div>').join('')||'<p>No approved leave this month.</p>')+'</div></div>';
  body='<div class="tt-lrm-metrics">'+metric('On leave today',awayIds.size,[...new Set(current.map(r=>r.employee_name))].join(', ')||'No approved leave today')+metric('Awaiting approval',pending.length,days(sum(pending,r=>r.working_days))+' requested',pending.length>0)+metric('Approved this month',days(monthDays),(delta>0?'+':'')+delta+' days vs '+lastMonth.label)+metric('Team availability',availability,roster?(roster-employees.filter(e=>awayIds.has(e.id)).length)+' of '+roster+' available today':'Team roster unavailable')+'</div>'+
   '<div class="tt-lrm-grid">'+panel('Leave days per month · Last 6 months',chart)+panel('Leave by type · '+thisMonth.label+' '+data.today.slice(0,4),donut)+'</div><div class="tt-lrm-grid">'+panel(eligible?'Needs your approval':'Pending requests',btn('all','View all requests →')+table(['Employee','Type','Dates','Duration','Actions'],(eligible?reviewable:pending).slice(0,5).map(r=>requestRow(r,true))))+panel('Away today · '+day(data.today),awayToday.length?'<div class="tt-lrm-away">'+awayToday.map(r=>'<div>'+avatar(r.employee_name,'<small>'+esc(typeName(r.type_id)+(r.status==='Approved Without Pay'?' · without pay':''))+'</small>')+'<span>'+esc(span(r))+'<br>'+esc(r.end_date>data.today?'Back after '+day(r.end_date):'Back tomorrow')+'</span></div>').join('')+'</div>':'<p>Everyone is in today.</p>')+'</div>';
 }
 if(tab==='requests'){
  const filtered=sorted(filterLeaveRequests(data,{filter,status,typeFilter,range,from,to})),visible=filtered.slice(page*25,page*25+25);
  const count=id=>requests.filter(r=>!id||r.status===id).length;
  const custom=range==='custom'?'<label>From <input type="date" data-lrm-from value="'+esc(from)+'"></label><label>To <input type="date" data-lrm-to value="'+esc(to)+'"></label>':'';
  const filtersActive=!!(filter||status||typeFilter||range);
  body='<section class="tt-lrm-panel tt-lrm-list"><div class="tt-lrm-toolbar"><div class="tt-lrm-chips">'+LEAVE_STATUS_FILTERS.map(([id,label])=>btn('status',label+' '+count(id),'data-status="'+esc(id)+'" aria-pressed="'+(status===id)+'"')).join('')+'</div></div>'+
   '<div class="tt-lrm-toolbar tt-lrm-filters">'+searchBox('Search employee, reason or type')+
   '<select aria-label="Leave dates" data-lrm-range>'+LEAVE_DATE_RANGES.map(([id,label])=>option(id,label,range===id)).join('')+'</select>'+custom+
   '<select aria-label="Leave type" data-lrm-type>'+option('','Type: All',!typeFilter)+types.map(t=>option(t.id,t.name,typeFilter===t.id)).join('')+'</select>'+
   (filtersActive?btn('reset','Reset filters'):'')+'</div>'+
   table(['Employee','Type','Reason','Dates '+(sortDesc?'↓':'↑'),'Duration','Status','Decided by','Actions'],visible.map(r=>requestRow(r)))+
   pagination(filtered.length,visible.length).replace('<div class="tt-lrm-table-footer">','<div class="tt-lrm-table-footer">'+btn('sort','Sort dates '+(sortDesc?'oldest first':'newest first')))+approvalRules+'</section>';
 }
 if(tab==='balances'&&!canViewAllBalances)tab='profile';
 if(tab==='profile'){
  // Own requests and own balances only; the server sends other employees' balances only to HR and System Admin.
  const mine=sorted(requests.filter(r=>r.employee_id===data.actor_id));
  const myPending=mine.filter(r=>r.status==='Pending'),myApproved=mine.filter(approved);
  const used=sum(myApproved,r=>r.working_days);
  const cards=balanceTypes.map(t=>{const b=balances.find(x=>x.employee_id===data.actor_id&&x.type_id===t.id);const left=b?num(b.remaining):0,total=b?num(b.allocated):0;
   return '<div class="tt-lrm-balance-card"><div><strong>'+esc(t.name)+'</strong><small>'+esc(fmtNum(total-left))+' used / '+esc(fmtNum(total))+' total</small></div><b class="'+(left<=0?'is-empty':left<=2?'is-low':'')+'">'+esc(fmtNum(left))+'</b>'+bar(left,total,left<=2?'low':t.id)+'</div>';}).join('');
  body='<section class="tt-lrm-profile"><div class="tt-lrm-profile-card">'+avatar(data.profile?.name||'You','<small>'+esc(data.profile?.email||data.profile?.department||'Your account')+'</small>')+
    '<dl><div><dt>Pending</dt><dd>'+myPending.length+'</dd></div><div><dt>Approved</dt><dd>'+myApproved.length+'</dd></div><div><dt>Days used</dt><dd>'+esc(fmtNum(used))+'</dd></div></dl></div>'+
   '<h3>Leave balances</h3>'+(cards?'<div class="tt-lrm-balance-grid">'+cards+'</div>':'<p class="tt-lrm-muted">No leave credits have been set up for you yet. HR adds them.</p>')+
   '<h3>My leave requests <small>'+mine.length+'</small></h3>'+table(['Type','Reason','Dates','Duration','Status','Decided by','Actions'],mine.map(r=>row([typeMark(r.type_id),reasonCell(r),'<span class="tt-lrm-nowrap">'+esc(span(r))+'</span>','<strong>'+esc(days(r.working_days))+'</strong>',badge(r.status),decidedBy(r),'<div class="tt-lrm-actions">'+requestActions(r)+'</div>'])))+
  '</section>';
 }
 if(tab==='balances'){
  const people=canViewAllBalances?employees:[{id:data.actor_id,name:data.profile?.name}];
  const total=id=>sum(balances.filter(b=>b.employee_id===id),b=>b.remaining);
  const visible=people.filter(e=>!filter||String(e.name).toLowerCase().includes(filter.toLowerCase()));
  const yearStart=data.today.slice(0,4)+'-01-01',yearEnd=data.today.slice(0,4)+'-12-31';
  const low=people.filter(e=>balances.some(b=>b.employee_id===e.id&&num(b.remaining)<=2)).length;
  body='<div class="tt-lrm-metrics">'+metric('Employees',people.length,canViewAllBalances?'Active employees':'Your account')+metric('Days used this year',sum(ledger.filter(l=>l.kind==='deduction'&&l.created_at&&l.created_at.slice(0,10)>=yearStart&&l.created_at.slice(0,10)<=yearEnd),l=>l.used_delta),'Paid credit deductions')+metric('Average days left',people.length?Math.round(sum(people,e=>total(e.id))/people.length):0,'Per employee · current credits')+metric('Low balance',low,'2 days or fewer left',low>0)+'</div><section class="tt-lrm-panel tt-lrm-list"><div class="tt-lrm-toolbar">'+searchBox('Search employee')+'<span>Current balances</span></div>'+table(['Employee',...balanceTypes.map(t=>t.name),'Total left',...(eligible?['Actions']:[])],visible.slice(page*25,page*25+25).map(e=>row([avatar(e.name),...balanceTypes.map(t=>balanceCell(e.id,t)),'<strong>'+esc(days(total(e.id)))+'</strong>',...(eligible?[btn('adjust','Adjust','data-id="'+esc(e.id)+'"')]:[])])))+pagination(visible.length,visible.slice(page*25,page*25+25).length)+'</section>';
 }
 let popup='';
 if(modal?.kind==='file')popup=dialog('File Leave','Request time off for approval.','<form data-lrm-form="submit"><div class="tt-lrm-fields"><label>Employee'+(canFileForOthers(data)?'<select name="employee" required>'+option(data.actor_id,'Myself',true)+employees.filter(e=>e.id!==data.actor_id).map(e=>option(e.id,e.name)).join('')+'</select>':'<input value="Myself" readonly>')+'</label><label>Leave type<select name="type" required><option value="">Select leave type</option>'+types.map(t=>option(t.id,t.name)).join('')+'</select></label><div class="tt-lrm-date-pair"><label>From<input type="date" name="start" required></label><label>To<input type="date" name="end" required></label></div><div class="tt-lrm-duration"><strong>Duration</strong><span data-lrm-duration aria-live="polite">Select dates</span></div><label>Reason<textarea name="reason" maxlength="2000" required></textarea></label><p data-lrm-projection>Pending requests do not deduct credits.</p></div>'+footer('File Leave')+'</form>');
 const selected=requests.find(r=>r.id===modal?.id);
 if(modal?.kind==='view'&&selected){
  const decision=leaveDecision(data,selected);
  const filer=history.find(h=>h.request_id===selected.id&&h.new_status==='Pending'&&!h.previous_status)?.actor_name;
  const type=types.find(t=>t.id===selected.type_id);
  const pay=selected.status==='Approved'?(type?.deduction==='working_days'?days(num(selected.working_days))+' deducted from '+typeName(selected.type_id)+' credits':'Paid · no leave credits used'):
   selected.status==='Approved Without Pay'?'Unpaid · no leave credits deducted':'';
  const fact=(label,value)=>'<div><dt>'+esc(label)+'</dt><dd>'+value+'</dd></div>';
  const events=history.filter(h=>h.request_id===selected.id).slice().sort((x,y)=>String(x.created_at).localeCompare(String(y.created_at)));
  const mine=selected.employee_id===data.actor_id,open=selected.status==='Pending';
  const actions=open?(mine?btn('decide','Cancel request','data-id="'+esc(selected.id)+'" data-status="Cancelled"'):eligible?btn('reject','Reject','data-id="'+esc(selected.id)+'"')+btn('approve','Approve…','data-id="'+esc(selected.id)+'"',true):''):'';
  popup=dialog('Leave request',selected.employee_name,'<div class="tt-lrm-fields tt-lrm-detail">'+
   '<div class="tt-lrm-detail-head">'+typeMark(selected.type_id)+badge(selected.status)+'</div>'+
   '<dl class="tt-lrm-detail-grid">'+
    fact('Leave dates',esc(span(selected)))+
    fact('Duration',esc(days(num(selected.working_days)))+' <small>working</small>')+
    fact('Filed',esc(leaveWhen(selected.submitted_at))+(filer&&filer!==selected.employee_name?'<br><small>by '+esc(filer)+'</small>':''))+
    fact(selected.status==='Cancelled'?'Cancelled':'Decision',decision?esc(decision.name)+'<br><small>'+esc(leaveWhen(decision.at))+'</small>':'<span class="tt-lrm-muted">Awaiting review</span>')+
   '</dl>'+
   (pay?'<p class="tt-lrm-detail-pay">'+esc(pay)+'</p>':'')+
   '<section class="tt-lrm-detail-block"><h4>Reason</h4><p>'+esc(selected.reason)+'</p></section>'+
   (decision?.comment?'<section class="tt-lrm-detail-block"><h4>'+(selected.status==='Rejected'?'Rejection feedback':'Reviewer note')+'</h4><p>'+esc(decision.comment)+'</p></section>':'')+
   (events.length?'<details class="tt-lrm-detail-activity"><summary>Activity ('+events.length+')</summary><ol>'+events.map(h=>'<li><strong>'+esc(leaveStatusLabel(h.new_status)==='Pending'?'Filed':leaveStatusLabel(h.new_status))+'</strong> by '+esc(h.actor_name||'—')+' · '+esc(leaveWhen(h.created_at))+(num(h.used_delta)?' · '+esc((num(h.used_delta)>0?'−':'+')+Math.abs(num(h.used_delta)))+' credits':'')+'</li>').join('')+'</ol></details>':'')+
   '</div><footer>'+btn('close','Close')+(actions?'<span class="tt-lrm-actions">'+actions+'</span>':'')+'</footer>');
 }
 const reviewable1=selected&&eligible&&selected.status==='Pending'&&selected.employee_id!==data.actor_id;
 const summary=r=>'<div class="tt-lrm-decision-summary"><p>'+typeMark(r.type_id)+' · '+esc(span(r))+' · <strong>'+esc(days(r.working_days))+'</strong></p><p><strong>Reason</strong><br>'+esc(r.reason)+'</p></div>';
 if(modal?.kind==='approve'&&reviewable1){
  const type=types.find(t=>t.id===selected.type_id);
  const bal=balances.find(b=>b.employee_id===selected.employee_id&&b.type_id===selected.type_id);
  const left=num(bal?.remaining);
  const paid=type?.deduction==='unconfigured'?{ok:false,text:'Not available: the paid policy for '+typeName(selected.type_id)+' is not configured. Approve without pay or contact a System Admin.'}:
   type?.deduction==='working_days'?(left>=num(selected.working_days)?{ok:true,text:'Paid leave. Deducts '+days(num(selected.working_days))+' from '+typeName(selected.type_id)+' credits ('+left+' left → '+(left-num(selected.working_days))+' left).'}:
    {ok:false,text:'Not available: only '+days(left)+' of '+typeName(selected.type_id)+' credits left for '+days(num(selected.working_days))+' requested. Approve without pay or adjust the balance first.'}):
   {ok:true,text:'Paid leave. This leave type does not use leave credits.'};
  popup=dialog('Approve leave',selected.employee_name,'<div class="tt-lrm-fields">'+summary(selected)+
   '<div class="tt-lrm-spec"><div class="tt-lrm-spec-option'+(paid.ok?'':' is-unavailable')+'"><strong>Approve with Pay</strong><span>'+esc(paid.text)+'</span></div>'+
   '<div class="tt-lrm-spec-option"><strong>Approve without Pay</strong><span>Unpaid leave. No leave credits are deducted.</span></div></div>'+
   '<label>Approval note (optional)<textarea data-lrm-note maxlength="2000" placeholder="Visible to the employee"></textarea></label></div>'+
   '<footer>'+btn('close','Cancel')+'<span class="tt-lrm-actions">'+btn('decide','Approve without Pay','data-id="'+esc(selected.id)+'" data-status="Approved Without Pay"')+btn('decide','Approve with Pay','data-id="'+esc(selected.id)+'" data-status="Approved"'+(paid.ok?'':' disabled aria-disabled="true"'),true)+'</span></footer>');
 }
 if(modal?.kind==='reject'&&reviewable1)popup=dialog('Reject leave',selected.employee_name,'<div class="tt-lrm-fields">'+summary(selected)+
  '<p class="tt-lrm-final">Rejection is final. The request is closed, no credits are deducted, and it cannot be reopened or approved later. The employee must file a new request if needed.</p>'+
  '<label>Rejection feedback (required)<textarea data-lrm-note maxlength="2000" required placeholder="Tell the employee why"></textarea></label></div>'+
  '<footer>'+btn('close','Cancel')+btn('decide','Reject request','data-id="'+esc(selected.id)+'" data-status="Rejected"',true)+'</footer>');
 if(modal?.kind==='adjust'&&eligible&&employees.some(e=>e.id===modal.id))popup=dialog('Adjust leave balance',employeeName(modal.id),'<form data-lrm-form="adjust"><div class="tt-lrm-fields"><input type="hidden" name="employee" value="'+esc(modal.id)+'"><label>Leave type<select name="type" required>'+balanceTypes.map(t=>option(t.id,t.name)).join('')+'</select></label><label>Credit change (+ allocation / − correction)<input type="number" name="delta" step="0.01" required></label><label>Adjustment reason<textarea name="note" maxlength="2000" required></textarea></label>'+table(['Type','Transaction','Allocated change','Used change','Date','Note'],ledger.filter(l=>l.employee_id===modal.id).map(l=>row([typeName(l.type_id),l.kind,l.allocated_delta,l.used_delta,dateTime(l.created_at),l.note].map(esc))))+'</div>'+footer('Save credit change')+'</form>');
 if(modal?.kind==='notifications')popup=dialog('Notifications','Leave updates','<div class="tt-lrm-fields">'+((data.notifications||[]).map(n=>'<p>'+esc(n.message)+' · '+esc(dateTime(n.created_at))+' '+(n.read_at?'Read':btn('read','Mark as read','data-id="'+esc(n.id)+'"'))+'</p>').join('')||'<p>No notifications.</p>')+'</div>');
 const descriptions={dashboard:eligible?'Team leave at a glance.':'Your leave at a glance.',profile:'Your leave requests and remaining balances.',requests:'Every leave request in the workspace.',balances:canViewAllBalances?'See how many leave days each employee has left.':'See your remaining leave days.'};
 return '<div class="tt-lrm"><header class="tt-lrm-header"><div><h2>Leave Manager</h2><p>'+esc(descriptions[tab]||descriptions.dashboard)+'</p></div><div class="tt-lrm-actions">'+(tab==='requests'?btn('export','↓ Export'):'')+((data.notifications||[]).some(n=>!n.read_at)?btn('notifications','Notifications'):'')+btn('file','+ File Leave','',true)+'</div></header><nav class="tt-lrm-tabs" aria-label="Leave Manager sections">'+[['dashboard','Dashboard'],['profile','My Profile'],['requests','All Requests'+(pending.length?' '+pending.length:'')],...(canViewAllBalances?[['balances','Balances']]:[])].map(([id,label])=>btn('tab',label,'data-tab="'+id+'" aria-pressed="'+(tab===id)+'"')).join('')+'</nav><p data-lrm-feedback role="status" aria-live="polite"></p>'+body+popup+'</div>';
}
export const canFileForOthers=data=>data?.role==='HR'&&data?.can_review===true;
const mounts=new WeakMap();
export async function mountLeaveManager(host,{api,scope,isCurrent}){
 if(!host)return;
 const previous=mounts.get(host);
 if(previous)return previous();
 const valid=()=>host.isConnected&&isCurrent();
 let data,inFlight=null,lastRead=0,dirty=false,tab='dashboard',filter='',status='',page=0,busy=false,modal=null,from='',to='',typeFilter='',range='',sortDesc=true;
 const current=()=>valid()&&data?.actor_id===scope.userId&&data?.workspace_id===scope.workspaceId;
 const feedback=(msg)=>{if(valid()){const f=host.querySelector('dialog [data-lrm-feedback]')||host.querySelector('[data-lrm-feedback]');if(f)f.textContent=msg;}};
 const draw=()=>{if(!current())return;dirty=false;const active=host.ownerDocument.activeElement;const hadSearch=active?.matches?.('[data-lrm-search]')&&host.contains(active);const tableScroll=[...host.querySelectorAll('.tt-lrm-table')].map(e=>e.scrollLeft);host.innerHTML=renderLeaveManager(data,{tab,filter,status,page,modal,from,to,typeFilter,range,sortDesc});
  host.querySelectorAll('.tt-lrm-table').forEach((e,i)=>{e.scrollLeft=tableScroll[i]||0;});
  if(hadSearch&&!modal){const input=host.querySelector('[data-lrm-search]');input?.focus({preventScroll:true});}
  const dialog=host.querySelector('dialog');if(dialog){dialog.showModal();dialog.addEventListener('cancel',e=>{e.preventDefault();if(!busy){modal=null;draw();}});}};
 const rpc=(name,args={})=>{if(!valid())throw new Error('Signed leave context changed.');return api.rpc('timetracker_lrm_'+name,{p_workspace:scope.workspaceId,...args});};
 async function refresh({force=false,quiet=false}={}){
  if(!valid()||(!force&&busy))return;
  if(inFlight){if(!force)return inFlight;await inFlight.catch(()=>{});if(!valid())return;}
  if(!force&&Date.now()-lastRead<15000)return;
  lastRead=Date.now();
  const task=(async()=>{
   const next=await rpc('snapshot');
   if(!valid())return;
   if(next?.contract!=='tt-lrm-1'||next.actor_id!==scope.userId||next.workspace_id!==scope.workspaceId){
    data=null;modal=null;host.textContent='Leave scope verification failed. Reopen Leave Manager to retry.';throw new Error('Leave scope verification failed.');
   }
   const accessChanged=!!data&&(data.role!==next.role||data.can_review!==next.can_review);
   const changed=JSON.stringify(data)!==JSON.stringify(next);
   data=next;
   if(accessChanged){modal=null;dirty=false;draw();return;}
   if(changed)dirty=true;
   const active=host.ownerDocument.activeElement;
   const editing=host.contains(active)&&active?.matches?.('input, select, textarea');
   if(!quiet||(!modal&&!editing&&dirty))draw();
  })();
  inFlight=task;
  try{await task;}finally{if(inFlight===task)inFlight=null;}
 }
 const background=async()=>{
  if(!valid()||busy||host.ownerDocument.hidden)return;
  try{await refresh({quiet:true});}
  catch(e){
   if(!valid())return;
   if(['42501','PGRST301','PGRST302'].includes(String(e?.code))||[401,403].includes(e?.status)){
    data=null;modal=null;host.textContent='Leave access could not be verified. Reopen Leave Manager to retry.';
   }else if(data)feedback('Could not refresh leave records. Last verified data is shown.');
  }
 };
 mounts.set(host,background);
 const poll=setInterval(()=>{if(!valid()){clearInterval(poll);return;}void background();},30000);
 poll.unref?.();
 host.addEventListener('focusout',()=>{queueMicrotask(()=>{if(current()&&!busy&&!modal&&dirty&&!host.contains(host.ownerDocument.activeElement))draw();});});
 const errorMessage=e=>e?.message||'Request failed. Refresh to verify the server state.';
 const run=async(fn,success,onVerified)=>{
  if(busy||!current())return;busy=true;
  const controls=[...host.querySelectorAll('button,fieldset')].filter(x=>!x.disabled);
  controls.forEach(x=>{x.disabled=true;});
  try{if(inFlight)await inFlight;if(!current())return;await fn();if(valid()){modal=null;await refresh({force:true});onVerified?.();feedback(success);}}
  catch(e){feedback(errorMessage(e));}
  finally{busy=false;if(valid())controls.forEach(x=>{if(x.isConnected)x.disabled=false;});}
 };
 host.addEventListener('click',event=>{
  const b=event.target.closest?.('[data-lrm-action]');if(!b||!host.contains(b)||busy||!current())return;
  const action=b.dataset.lrmAction;
  if(action==='tab'||action==='all'){tab=action==='all'?'requests':b.dataset.tab;filter='';status='';from='';to='';typeFilter='';range='';page=0;modal=null;draw();return;}
  if(['file','view','approve','reject','adjust','notifications'].includes(action)){modal={kind:action,id:b.dataset.id};draw();return;}
  if(action==='close'){modal=null;draw();return;}
  if(action==='status'){status=b.dataset.status;page=0;draw();return;}
  if(action==='sort'){sortDesc=!sortDesc;page=0;draw();return;}
  if(action==='reset'){filter='';status='';from='';to='';typeFilter='';range='';page=0;draw();return;}
  if(action==='export'){
   const typeLabel=id=>data.types.find(t=>t.id===id)?.name||id;
   const rows=filterLeaveRequests(data,{filter,status,typeFilter,range,from,to});
   const cell=v=>'"'+String(v??'').replace(/^[=+@\-\t\r\n]/,m=>"'"+m).replaceAll('"','""')+'"';
   const csv=[['Employee','Filed on','Type','Reason','From','To','Working days','Status','Decided by','Decided on'],...rows.map(r=>{const d=leaveDecision(data,r);return [r.employee_name,r.submitted_at,typeLabel(r.type_id),r.reason,r.start_date,r.end_date,r.working_days,leaveStatusLabel(r.status),d?.name,d?.at];})].map(r=>r.map(cell).join(',')).join('\r\n');
   const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download='leave-requests.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return;
  }
  if(action==='metric'){tab='requests';status=b.dataset.status;page=0;draw();return;}
  if(action==='prev'||action==='next'){page=Math.max(0,page+(action==='next'?1:-1));draw();return;}
  if(action==='refresh'){void run(async()=>{},'Leave records refreshed.');return;}
  if(action==='read'){void run(()=>rpc('mark_read',{p_id:b.dataset.id}),'Notification marked as read.');return;}
  if(action==='decide'){
   const decision=b.dataset.status;
   const request=data.requests.find(r=>r.id===b.dataset.id);
   if(!request||request.status!=='Pending'||(decision==='Cancelled'?request.employee_id!==data.actor_id:!(data.role==='HR'&&data.can_review===true)||request.employee_id===data.actor_id))return;
   const note=host.querySelector('dialog [data-lrm-note]')?.value?.trim()||'';
   if(decision==='Rejected'&&!note){feedback('Rejection feedback is required.');host.querySelector('dialog [data-lrm-note]')?.focus?.();return;}
   if(decision==='Cancelled'&&!window.confirm('Cancel this pending leave request?'))return;
   void run(()=>rpc('decide',{p_id:b.dataset.id,p_status:decision,p_comment:note||null}),'Leave request: '+leaveStatusLabel(decision)+'.');
  }
 });
 host.addEventListener('change',event=>{
  if(!current()||busy)return;
  if(event.target.matches('[data-lrm-range]')){range=event.target.value;if(range!=='custom'){from='';to='';}page=0;draw();}
  if(event.target.matches('[data-lrm-from]')){from=event.target.value;page=0;draw();}
  if(event.target.matches('[data-lrm-to]')){to=event.target.value;page=0;draw();}
  if(event.target.matches('[data-lrm-type]')){typeFilter=event.target.value;page=0;draw();}
 });
 host.addEventListener('input',event=>{
  if(!current()||busy)return;
  if(event.target.matches('[data-lrm-search]')){filter=event.target.value;page=0;draw();const input=host.querySelector('[data-lrm-search]');input?.focus();try{input?.setSelectionRange(filter.length,filter.length);}catch{}return;}
  const f=event.target.closest?.('[data-lrm-form="submit"]');if(!f)return;
  const d=leaveDuration(f.elements.start.value,f.elements.end.value);
  f.querySelector('[data-lrm-duration]').textContent=d?days(d.workingDays):'Select valid dates';
  const t=data.types.find(t=>t.id===f.elements.type.value),b=data.balances.find(b=>b.employee_id===(canFileForOthers(data)?f.elements.employee?.value||data.actor_id:data.actor_id)&&b.type_id===t?.id);
  f.querySelector('[data-lrm-projection]').textContent=d&&t?.deduction==='working_days'?'If approved with pay: '+days(num(b?.remaining)-d.workingDays)+' remaining. Pending requests do not deduct credits.':'Pending requests do not deduct credits.';
 });
 const keys=new Map();
 host.addEventListener('submit',event=>{
  const form=event.target.closest?.('[data-lrm-form]');if(!form)return;
  event.preventDefault();event.stopPropagation();if(busy||!current())return;
  const values=Object.fromEntries(new FormData(form));
  const kind=form.dataset.lrmForm;
  // Keep an operation key for the identical payload, including a retry after a network error.
  const payload=JSON.stringify([kind,values]);
  if(!keys.has(payload))keys.set(payload,crypto.randomUUID());
  const id=keys.get(payload);
  if(kind==='submit'){
   const duration=leaveDuration(values.start,values.end);
   if(!duration?.workingDays||!values.reason.trim()||(data.types.find(t=>t.id===values.type)?.single_day&&values.start!==values.end)){feedback('Valid working dates and a reason are required.');return;}
   const target=values.employee||data.actor_id;
   if(target!==data.actor_id&&(!canFileForOthers(data)||!data.employees.some(e=>e.id===target))){feedback('Only HR may file for an eligible employee.');return;}
   const args={p_id:id,p_type:values.type,p_start:values.start,p_end:values.end,p_reason:values.reason};
   void run(()=>target===data.actor_id?rpc('submit',args):rpc('submit_for',{...args,p_employee:target}),'Leave request submitted.',()=>keys.delete(payload));
  }else if(kind==='adjust'&&data.role==='HR'&&data.can_review===true){
   if(!Number(values.delta)||!values.note.trim()||!window.confirm('Confirm this leave credit adjustment?'))return;
   void run(()=>rpc('adjust',{p_operation:id,p_employee:values.employee,p_type:values.type,p_delta:Number(values.delta),p_note:values.note}),'Credit adjustment saved.',()=>keys.delete(payload));
  }
 });
 host.textContent='Loading leave records…';
 try{await refresh({force:true});}catch(e){
  if(valid()){
   host.textContent=errorMessage(e);
   const retry=document.createElement('button');retry.type='button';retry.textContent='Retry';
   retry.addEventListener('click',async()=>{retry.disabled=true;try{await refresh({force:true});}catch(err){if(valid()){host.firstChild.textContent=errorMessage(err);retry.disabled=false;}}});
   host.append(retry);
  }
 }
}
