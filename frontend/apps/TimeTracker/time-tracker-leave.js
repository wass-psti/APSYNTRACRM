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
const day=value=>value?new Date(value+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):'—';
const span=r=>day(r.start_date)+(r.start_date===r.end_date?'':' – '+day(r.end_date));
const approved=r=>['Approved','Approved Without Pay'].includes(r.status);
const num=v=>Number(v)||0;
const days=n=>n+' '+(n===1?'day':'days');
const sum=(items,fn)=>items.reduce((n,r)=>n+num(fn(r)),0);
const color=id=>({vacation:'#5036c9',sick:'#3688d8',emergency:'#e4755e',birthday:'#a36ac4',bereavement:'#64748b',official:'#16856c',paternity_maternity:'#d89b31',vl_eo_002_sec24:'#8494bb'}[id]||'#64748b');
const avatar=name=>'<span class="tt-lrm-person"><span class="tt-lrm-avatar">'+esc(String(name||'?').trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase())+'</span><strong>'+esc(name||'—')+'</strong></span>';
const badge=status=>'<span class="tt-lrm-status tt-lrm-'+esc(status.toLowerCase().replaceAll(' ','-'))+'">'+esc(status)+'</span>';
const dateAt=(d,offset=0)=>{const x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+offset);return x.toISOString().slice(0,10);};
const monthRange=(today,offset)=>{const d=new Date(today+'T00:00:00Z');const a=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+offset,1));const b=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+offset+1,0));return {start:a.toISOString().slice(0,10),end:b.toISOString().slice(0,10),label:a.toLocaleDateString('en-US',{month:'short',timeZone:'UTC'})};};
const overlapDays=(r,start,end)=>leaveDuration(r.start_date>start?r.start_date:start,r.end_date<end?r.end_date:end)?.workingDays||0;
const metric=(label,value,note,warning=false)=>'<div class="tt-lrm-metric'+(warning?' tt-lrm-warning':'')+'"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(note)+'</small></div>';
const dialog=(title,description,body)=>'<dialog class="tt-lrm-dialog" aria-labelledby="tt-lrm-dialog-title"><header><div><h3 id="tt-lrm-dialog-title">'+esc(title)+'</h3><p>'+esc(description)+'</p></div>'+btn('close','×','aria-label="Close"')+'</header><p data-lrm-feedback role="status" aria-live="polite"></p>'+body+'</dialog>';
const footer=label=>'<footer>'+btn('close','Cancel')+'<button type="submit" class="tt-lrm-button tt-lrm-primary">'+esc(label)+'</button></footer>';
export function renderLeaveManager(data,{filter='',status='',page=0,tab='dashboard',modal=null,from='',to='',typeFilter='',sortDesc=true}={}){
 const requests=data.requests||[],types=data.types||[],balances=data.balances||[],history=data.history||[],employees=data.employees||[],ledger=data.ledger||[];
 const eligible=data.can_review===true;
 const typeName=id=>types.find(t=>t.id===id)?.name||id;
 const employeeName=id=>employees.find(e=>e.id===id)?.name||(id===data.actor_id?data.profile?.name:requests.find(r=>r.employee_id===id)?.employee_name)||'—';
 const typeMark=id=>'<span class="tt-lrm-type"><span class="tt-lrm-dot tt-lrm-type-'+esc(id)+'"></span>'+esc(typeName(id))+'</span>';
 const pending=requests.filter(r=>r.status==='Pending'),accepted=requests.filter(approved);
 const reviewable=pending.filter(r=>eligible&&r.employee_id!==data.actor_id);
 const current=accepted.filter(r=>overlapDays(r,data.today,data.today)>0);
 const awayIds=new Set(current.map(r=>r.employee_id));
 const weekStart=dateAt(data.today,-new Date(data.today+'T00:00:00Z').getUTCDay()),weekEnd=dateAt(weekStart,6);
 const away=requests.filter(r=>(approved(r)||r.status==='Pending')&&overlapDays(r,weekStart,weekEnd)>0).sort((a,b)=>a.start_date.localeCompare(b.start_date));
 const thisMonth=monthRange(data.today,0),lastMonth=monthRange(data.today,-1);
 const monthly=m=>sum(accepted,r=>overlapDays(r,m.start,m.end));
 const monthDays=monthly(thisMonth),delta=monthDays-monthly(lastMonth);
 const matchStatus=r=>!status||(status==='Approved'?approved(r):r.status===status);
 const search=r=>!filter||[r.employee_name,r.reason,typeName(r.type_id)].join(' ').toLowerCase().includes(filter.toLowerCase());
 const sorted=items=>items.slice().sort((a,b)=>(sortDesc?-1:1)*String(a.start_date).localeCompare(String(b.start_date)));
 const requestActions=r=>{
  const id='data-id="'+esc(r.id)+'"';
  return r.status==='Pending'?(r.employee_id===data.actor_id?iconBtn('view','View',id)+iconBtn('decide','Cancel',id+' data-status="Cancelled"','reject'):eligible?iconBtn('approve','Approve',id,'approve')+iconBtn('decide','Reject',id+' data-status="Rejected"','reject')+iconBtn('view','View',id):'')+ (r.employee_id!==data.actor_id&&!eligible?iconBtn('view','View',id):''):iconBtn('view','View',id);
 };
 const requestRow=(r,compact=false)=>row([avatar(r.employee_name),typeMark(r.type_id),esc(span(r)),'<strong>'+esc(days(r.working_days))+'</strong>',...(compact?[]:[esc(r.reason),badge(r.status)]),'<div class="tt-lrm-actions">'+requestActions(r)+'</div>']);
 const searchBox=placeholder=>'<input type="search" data-lrm-search aria-label="'+esc(placeholder)+'" placeholder="'+esc(placeholder)+'" value="'+esc(filter)+'">';
 const pagination=(total,shown)=>'<div class="tt-lrm-table-footer">'+(total>25?btn('prev','Previous',page===0?'disabled':'')+btn('next','Next',(page+1)*25>=total?'disabled':''):'')+'<span>'+shown+' of '+total+' records</span></div>';
 const bar=(n,max,id)=>'<progress class="tt-lrm-progress tt-lrm-type-'+esc(id)+'" value="'+Math.max(0,num(n))+'" max="'+Math.max(1,num(max))+'"></progress>';
 const balanceTypes=types.filter(t=>t.deduction==='working_days');
 const balanceCell=(id,t)=>{const b=balances.find(x=>x.employee_id===id&&x.type_id===t.id);return b?'<span><strong>'+esc(b.remaining)+'</strong> / '+esc(b.allocated)+' left</span>'+bar(b.remaining,b.allocated,num(b.remaining)<=2?'low':t.id):'<span>0 / 0 left</span>'+bar(0,1,t.id);};
 let body='';
 if(tab==='dashboard'){
  const roster=eligible?employees.length:0;
  const availability=roster?Math.round(100*(roster-employees.filter(e=>awayIds.has(e.id)).length)/roster)+'%':'—';
  const months=Array.from({length:6},(_,i)=>monthRange(data.today,i-5)).map(m=>({...m,value:monthly(m)}));
  const max=Math.max(1,...months.map(m=>m.value));
  const chart='<div class="tt-lrm-bars" aria-label="Approved working days over six months">'+months.map((m,i)=>'<div class="tt-lrm-bar"><span>'+m.value+'d</span><svg viewBox="0 0 60 130" role="img" aria-label="'+esc(m.label+' '+days(m.value))+'"><rect x="5" y="'+(130-120*m.value/max)+'" width="50" height="'+(120*m.value/max)+'" rx="5" fill="'+(i===5?'#5036c9':'#b6a5ec')+'"/></svg><strong>'+esc(m.label)+'</strong></div>').join('')+'</div>';
  let offset=0;
  const breakdown=types.map(t=>({id:t.id,name:t.name,n:sum(accepted.filter(r=>r.type_id===t.id),r=>overlapDays(r,thisMonth.start,thisMonth.end))})).filter(t=>t.n>0);
  const donut='<div class="tt-lrm-donut"><svg viewBox="0 0 120 120" role="img" aria-label="'+esc(days(monthDays))+'"><circle cx="60" cy="60" r="45" fill="none" stroke="#e5e7ef" stroke-width="15"/>'+breakdown.map(t=>{const length=monthDays?100*t.n/monthDays:0;const s='<circle cx="60" cy="60" r="45" fill="none" stroke="'+color(t.id)+'" stroke-width="15" pathLength="100" stroke-dasharray="'+length+' '+(100-length)+'" stroke-dashoffset="'+(-offset)+'" transform="rotate(-90 60 60)"/>';offset+=length;return s;}).join('')+'<text x="60" y="59" text-anchor="middle" class="tt-lrm-donut-number">'+monthDays+'</text><text x="60" y="73" text-anchor="middle" class="tt-lrm-donut-caption">days</text></svg><div>'+ (breakdown.map(t=>'<div class="tt-lrm-legend">'+typeMark(t.id)+'<strong>'+t.n+'</strong></div>').join('')||'<p>No approved leave this month.</p>')+'</div></div>';
  body='<div class="tt-lrm-metrics">'+metric('On leave today',awayIds.size,[...new Set(current.map(r=>r.employee_name))].join(', ')||'No approved leave today')+metric('Awaiting approval',pending.length,days(sum(pending,r=>r.working_days))+' requested',pending.length>0)+metric('Approved this month',days(monthDays),(delta>0?'+':'')+delta+' days vs '+lastMonth.label)+metric('Team availability',availability,roster?(roster-employees.filter(e=>awayIds.has(e.id)).length)+' of '+roster+' available today':'Team roster unavailable')+'</div>'+
   '<div class="tt-lrm-grid">'+panel('Leave days per month · Last 6 months',chart)+panel('Leave by type · '+thisMonth.label+' '+data.today.slice(0,4),donut)+'</div><div class="tt-lrm-grid">'+panel(eligible?'Needs your approval':'Your pending requests',btn('all','View all requests →')+table(['Employee','Type','Dates','Duration','Actions'],(eligible?reviewable:pending).slice(0,5).map(r=>requestRow(r,true))))+panel('Away this week · '+day(weekStart)+' – '+day(weekEnd),away.length?'<div class="tt-lrm-away">'+away.map(r=>'<div>'+avatar(r.employee_name)+'<span>'+esc(span(r))+'<br>'+esc(typeName(r.type_id))+(r.status==='Pending'?' · pending':'')+'</span></div>').join('')+'</div>':'<p>No leave scheduled this week.</p>')+'</div>';
 }
 if(tab==='requests'){
  const filtered=sorted(requests.filter(r=>matchStatus(r)&&search(r))),visible=filtered.slice(page*25,page*25+25);
  const chips=[['','All'],['Pending','Pending'],['Approved','Approved'],['Rejected','Rejected'],['Cancelled','Cancelled']];
  body='<section class="tt-lrm-panel tt-lrm-list"><div class="tt-lrm-toolbar"><div class="tt-lrm-chips">'+chips.map(([id,label])=>btn('status',label+' '+requests.filter(r=>!id||(id==='Approved'?approved(r):r.status===id)).length,'data-status="'+id+'" aria-pressed="'+(status===id)+'"')).join('')+'</div>'+searchBox('Search employee or reason')+'</div>'+table(['Employee','Type','Dates '+(sortDesc?'↓':'↑'),'Duration','Reason','Status','Actions'],visible.map(r=>requestRow(r)))+btn('sort','Sort dates '+(sortDesc?'oldest first':'newest first'))+pagination(filtered.length,visible.length)+'</section>';
 }
 if(tab==='balances'){
  const people=eligible?employees:[{id:data.actor_id,name:data.profile?.name}];
  const total=id=>sum(balances.filter(b=>b.employee_id===id),b=>b.remaining);
  const visible=people.filter(e=>!filter||String(e.name).toLowerCase().includes(filter.toLowerCase()));
  const yearStart=data.today.slice(0,4)+'-01-01',yearEnd=data.today.slice(0,4)+'-12-31';
  const low=people.filter(e=>balances.some(b=>b.employee_id===e.id&&num(b.remaining)<=2)).length;
  body='<div class="tt-lrm-metrics">'+metric('Employees',people.length,eligible?'Active employees':'Your account')+metric('Days used this year',sum(ledger.filter(l=>l.kind==='deduction'&&l.created_at&&l.created_at.slice(0,10)>=yearStart&&l.created_at.slice(0,10)<=yearEnd),l=>l.used_delta),'Paid credit deductions')+metric('Average days left',people.length?Math.round(sum(people,e=>total(e.id))/people.length):0,'Per employee · current credits')+metric('Low balance',low,'2 days or fewer left',low>0)+'</div><section class="tt-lrm-panel tt-lrm-list"><div class="tt-lrm-toolbar">'+searchBox('Search employee')+'<span>Current balances</span></div>'+table(['Employee',...balanceTypes.map(t=>t.name),'Total left',...(eligible?['Actions']:[])],visible.slice(page*25,page*25+25).map(e=>row([avatar(e.name),...balanceTypes.map(t=>balanceCell(e.id,t)),'<strong>'+esc(days(total(e.id)))+'</strong>',...(eligible?[btn('adjust','Adjust','data-id="'+esc(e.id)+'"')]:[])])))+pagination(visible.length,visible.slice(page*25,page*25+25).length)+'</section>';
 }
 if(tab==='history'){
  const decided=requests.filter(r=>r.status!=='Pending');
  const dateOf=r=>history.find(h=>h.request_id===r.id&&h.new_status===r.status)?.created_at||r.reviewed_at||'';
  const filtered=decided.filter(r=>matchStatus(r)&&search(r)&&(!typeFilter||r.type_id===typeFilter)&&(!from||dateOf(r).slice(0,10)>=from)&&(!to||dateOf(r).slice(0,10)<=to)).sort((a,b)=>dateOf(b).localeCompare(dateOf(a)));
  const visible=filtered.slice(page*25,page*25+25);
  const count=s=>decided.filter(s==='Approved'?approved:r=>r.status===s).length;
  const percent=n=>decided.length?Math.round(n*100/decided.length)+'% of decided requests':'0%';
  body='<div class="tt-lrm-metrics">'+metric('Total requests',decided.length,'Decided requests')+['Approved','Rejected','Cancelled'].map(s=>metric(s,count(s),percent(count(s)))).join('')+'</div><section class="tt-lrm-panel tt-lrm-list"><div class="tt-lrm-toolbar">'+searchBox('Search employee')+'<label>From <input type="date" data-lrm-from value="'+esc(from)+'"></label><label>To <input type="date" data-lrm-to value="'+esc(to)+'"></label><select aria-label="Leave type" data-lrm-type>'+option('','Type: All',!typeFilter)+types.map(t=>option(t.id,t.name,typeFilter===t.id)).join('')+'</select><select aria-label="Status" data-lrm-status>'+option('','Status: All',!status)+['Approved','Rejected','Cancelled'].map(s=>option(s,s,status===s)).join('')+'</select>'+btn('reset','Reset filters')+'</div>'+table(['Employee','Type','Dates','Duration','Status','Decided by','Decided on'],visible.map(r=>{const h=history.find(h=>h.request_id===r.id&&h.new_status===r.status);return row([avatar(r.employee_name),typeMark(r.type_id),esc(span(r)),esc(days(r.working_days)),badge(r.status),esc(h?.actor_name||employeeName(r.reviewed_by)),esc(dateTime(dateOf(r)))+btn('view','View','data-id="'+esc(r.id)+'"')]);}))+pagination(filtered.length,visible.length)+'</section>';
 }
 let popup='';
 if(modal?.kind==='file')popup=dialog('File Leave','Request time off for approval.','<form data-lrm-form="submit"><div class="tt-lrm-fields"><label>Employee'+(canFileForOthers(data)?'<select name="employee" required>'+option(data.actor_id,'Myself',true)+employees.filter(e=>e.id!==data.actor_id).map(e=>option(e.id,e.name)).join('')+'</select>':'<input value="Myself" readonly>')+'</label><label>Leave type<select name="type" required><option value="">Select leave type</option>'+types.map(t=>option(t.id,t.name)).join('')+'</select></label><div class="tt-lrm-date-pair"><label>From<input type="date" name="start" required></label><label>To<input type="date" name="end" required></label></div><div class="tt-lrm-duration"><strong>Duration</strong><span data-lrm-duration aria-live="polite">Select dates</span></div><label>Reason<textarea name="reason" maxlength="2000" required></textarea></label><p data-lrm-projection>Pending requests do not deduct credits.</p></div>'+footer('File Leave')+'</form>');
 const selected=requests.find(r=>r.id===modal?.id);
 if(modal?.kind==='view'&&selected)popup=dialog('Leave request',selected.employee_name,'<div class="tt-lrm-fields"><p>'+typeMark(selected.type_id)+' · '+esc(span(selected))+' · '+esc(days(selected.working_days))+'</p><p>'+badge(selected.status)+'</p><p><strong>Reason</strong><br>'+esc(selected.reason)+'</p><p>Submitted: '+esc(dateTime(selected.submitted_at))+'</p><p>Filed by: '+esc(history.find(h=>h.request_id===selected.id&&h.new_status==='Pending'&&!h.previous_status)?.actor_name||selected.employee_name)+'</p><p>Review feedback: '+esc(selected.review_comment||'—')+'</p>'+table(['Decision','Reviewer','Date','Comment','Credit change'],history.filter(h=>h.request_id===selected.id).map(h=>row([h.new_status,h.actor_name,dateTime(h.created_at),h.comment||'—',h.used_delta].map(esc))))+'</div>');
 if(modal?.kind==='approve'&&selected&&eligible&&selected.status==='Pending'&&selected.employee_id!==data.actor_id)popup=dialog('Approve leave',selected.employee_name,'<div class="tt-lrm-fields"><p>'+esc(typeName(selected.type_id))+' · '+esc(days(selected.working_days))+'</p><div class="tt-lrm-actions">'+btn('decide','Approve with Pay','data-id="'+esc(selected.id)+'" data-status="Approved"',true)+btn('decide','Approve without Pay','data-id="'+esc(selected.id)+'" data-status="Approved Without Pay"')+'</div></div>');
 if(modal?.kind==='adjust'&&eligible&&employees.some(e=>e.id===modal.id))popup=dialog('Adjust leave balance',employeeName(modal.id),'<form data-lrm-form="adjust"><div class="tt-lrm-fields"><input type="hidden" name="employee" value="'+esc(modal.id)+'"><label>Leave type<select name="type" required>'+balanceTypes.map(t=>option(t.id,t.name)).join('')+'</select></label><label>Credit change (+ allocation / − correction)<input type="number" name="delta" step="0.01" required></label><label>Adjustment reason<textarea name="note" maxlength="2000" required></textarea></label>'+table(['Type','Transaction','Allocated change','Used change','Date','Note'],ledger.filter(l=>l.employee_id===modal.id).map(l=>row([typeName(l.type_id),l.kind,l.allocated_delta,l.used_delta,dateTime(l.created_at),l.note].map(esc))))+'</div>'+footer('Save credit change')+'</form>');
 if(modal?.kind==='notifications')popup=dialog('Notifications','Leave updates','<div class="tt-lrm-fields">'+((data.notifications||[]).map(n=>'<p>'+esc(n.message)+' · '+esc(dateTime(n.created_at))+' '+(n.read_at?'Read':btn('read','Mark as read','data-id="'+esc(n.id)+'"'))+'</p>').join('')||'<p>No notifications.</p>')+'</div>');
 const descriptions={dashboard:eligible?'Team leave at a glance.':'Your leave at a glance.',requests:'Review and track leave requests.',balances:eligible?'See how many leave days each employee has left.':'See your remaining leave days.',history:'Past leave requests and decisions.'};
 return '<div class="tt-lrm"><header class="tt-lrm-header"><div><h2>Leave Manager</h2><p>'+esc(descriptions[tab]||descriptions.dashboard)+'</p></div><div class="tt-lrm-actions">'+(tab==='history'?btn('export','↓ Export'):'')+((data.notifications||[]).some(n=>!n.read_at)?btn('notifications','Notifications'):'')+btn('file','+ File Leave','',true)+'</div></header><nav class="tt-lrm-tabs" aria-label="Leave Manager sections">'+[['dashboard','Dashboard'],['requests','Requests'+(pending.length?' '+pending.length:'')],['balances','Balances'],['history','History']].map(([id,label])=>btn('tab',label,'data-tab="'+id+'" aria-pressed="'+(tab===id)+'"')).join('')+'</nav><p data-lrm-feedback role="status" aria-live="polite"></p>'+body+popup+'</div>';
}
export const canFileForOthers=data=>data?.role==='System Admin'&&data?.can_review===true;
const mounts=new WeakMap();
export async function mountLeaveManager(host,{api,scope,isCurrent}){
 if(!host)return;
 const previous=mounts.get(host);
 if(previous)return previous();
 const valid=()=>host.isConnected&&isCurrent();
 let data,inFlight=null,lastRead=0,dirty=false,tab='dashboard',filter='',status='',page=0,busy=false,modal=null,from='',to='',typeFilter='',sortDesc=true;
 const current=()=>valid()&&data?.actor_id===scope.userId&&data?.workspace_id===scope.workspaceId;
 const feedback=(msg)=>{if(valid()){const f=host.querySelector('dialog [data-lrm-feedback]')||host.querySelector('[data-lrm-feedback]');if(f)f.textContent=msg;}};
 const draw=()=>{if(!current())return;dirty=false;const active=host.ownerDocument.activeElement;const hadSearch=active?.matches?.('[data-lrm-search]')&&host.contains(active);const tableScroll=[...host.querySelectorAll('.tt-lrm-table')].map(e=>e.scrollLeft);host.innerHTML=renderLeaveManager(data,{tab,filter,status,page,modal,from,to,typeFilter,sortDesc});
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
  if(action==='tab'||action==='all'){tab=action==='all'?'requests':b.dataset.tab;filter='';status='';from='';to='';typeFilter='';page=0;modal=null;draw();return;}
  if(['file','view','approve','adjust','notifications'].includes(action)){modal={kind:action,id:b.dataset.id};draw();return;}
  if(action==='close'){modal=null;draw();return;}
  if(action==='status'){status=b.dataset.status;page=0;draw();return;}
  if(action==='sort'){sortDesc=!sortDesc;page=0;draw();return;}
  if(action==='reset'){filter='';status='';from='';to='';typeFilter='';page=0;draw();return;}
  if(action==='export'){
   const rows=data.requests.filter(r=>r.status!=='Pending'&&(!status||(status==='Approved'?approved(r):r.status===status))&&(!typeFilter||r.type_id===typeFilter)&&(!filter||[r.employee_name,r.reason,data.types.find(t=>t.id===r.type_id)?.name].join(' ').toLowerCase().includes(filter.toLowerCase()))).map(r=>({r,h:data.history.find(h=>h.request_id===r.id&&h.new_status===r.status)})).filter(({r,h})=>{const d=(h?.created_at||r.reviewed_at||'').slice(0,10);return (!from||d>=from)&&(!to||d<=to);});
   const cell=v=>'"'+String(v??'').replace(/^[=+@\-\t\r\n]/,m=>"'"+m).replaceAll('"','""')+'"';
   const csv=[['Employee','Type','From','To','Working days','Status','Decided by','Decided on'],...rows.map(({r,h})=>[r.employee_name,data.types.find(t=>t.id===r.type_id)?.name,r.start_date,r.end_date,r.working_days,r.status,h?.actor_name,h?.created_at||r.reviewed_at])].map(r=>r.map(cell).join(',')).join('\r\n');
   const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download='leave-history.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return;
  }
  if(action==='metric'){tab='requests';status=b.dataset.status;page=0;draw();return;}
  if(action==='prev'||action==='next'){page=Math.max(0,page+(action==='next'?1:-1));draw();return;}
  if(action==='refresh'){void run(async()=>{},'Leave records refreshed.');return;}
  if(action==='read'){void run(()=>rpc('mark_read',{p_id:b.dataset.id}),'Notification marked as read.');return;}
  if(action==='decide'){
   const decision=b.dataset.status;
   const request=data.requests.find(r=>r.id===b.dataset.id);
   if(!request||request.status!=='Pending'||(decision==='Cancelled'?request.employee_id!==data.actor_id:!data.can_review||request.employee_id===data.actor_id))return;
   const comment=decision==='Rejected'?window.prompt('Required rejection feedback:'):null;
   if(decision==='Rejected'&&!comment?.trim())return;
   if(!window.confirm('Confirm '+decision+' for this request?'))return;
   void run(()=>rpc('decide',{p_id:b.dataset.id,p_status:decision,p_comment:comment}),'Decision saved.');
  }
 });
 host.addEventListener('change',event=>{
  if(!current()||busy)return;
  if(event.target.matches('[data-lrm-status]')){status=event.target.value;page=0;draw();}
  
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
   if(target!==data.actor_id&&(!canFileForOthers(data)||!data.employees.some(e=>e.id===target))){feedback('Only System Admin may file for an eligible employee.');return;}
   const args={p_id:id,p_type:values.type,p_start:values.start,p_end:values.end,p_reason:values.reason};
   void run(()=>target===data.actor_id?rpc('submit',args):rpc('submit_for',{...args,p_employee:target}),'Leave request submitted.',()=>keys.delete(payload));
  }else if(kind==='adjust'&&data.can_review){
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
