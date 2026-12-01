/** Native LRM first vertical slice. All mutations go through signed RPCs.
 * No attendance mutation, board storage, or localStorage persistence. */
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STATUSES=['Pending','Approved','Approved Without Pay','Rejected','Cancelled'];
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
const option=(value,label)=>'<option value="'+esc(value)+'">'+esc(label)+'</option>';
const btn=(action,label,extra='')=>'<button type="button" class="secondary" data-lrm-action="'+action+'" '+extra+'>'+esc(label)+'</button>';
const panel=(title,body)=>'<section class="tt-lrm-panel"><h3>'+esc(title)+'</h3>'+body+'</section>';
const table=(headers,rows)=>'<div class="tt-lrm-table"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
const row=values=>'<tr>'+values.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>';
const ref=id=>'LRM-'+String(id||'');
const dateTime=value=>value?new Date(value).toLocaleString('en-PH',{timeZone:'Asia/Manila'}):'—';
export function renderLeaveManager(data,{filter='',status='',page=0,tab='dashboard'}={}){
 const requests=data.requests||[],types=data.types||[],balances=data.balances||[];
 const typeName=id=>types.find(t=>t.id===id)?.name||id;
 const employeeName=id=>data.employees?.find(e=>e.id===id)?.name||(id===data.actor_id?data.profile?.name:id);
 const mine=requests.filter(r=>r.employee_id===data.actor_id);
 const counts=STATUSES.map(s=>[s,requests.filter(r=>r.status===s).length]);
 const approved=requests.filter(r=>['Approved','Approved Without Pay'].includes(r.status));
 const current=approved.filter(r=>r.start_date<=data.today&&r.end_date>=data.today);
 const upcoming=approved.filter(r=>r.start_date>data.today).sort((a,b)=>a.start_date.localeCompare(b.start_date));
 const filtered=requests.filter(r=>(!status||r.status===status||(status==='current'&&current.includes(r))||(status==='upcoming'&&upcoming.includes(r)))&&(!filter||
 [r.employee_name,r.department,r.id,typeName(r.type_id)].join(' ').toLowerCase().includes(filter.toLowerCase())));
 const visible=filtered.slice(page*25,page*25+25);
 const eligible=data.can_review===true;
 const requestRows=visible.map(r=>{
  const own=r.employee_id===data.actor_id;
  const actions=r.status==='Pending'?(own?btn('decide','Cancel','data-id="'+esc(r.id)+'" data-status="Cancelled"'):
   eligible?btn('decide','Approve with Pay','data-id="'+esc(r.id)+'" data-status="Approved"')+
   btn('decide','Approve without Pay','data-id="'+esc(r.id)+'" data-status="Approved Without Pay"')+
   btn('decide','Reject','data-id="'+esc(r.id)+'" data-status="Rejected"'):''):'';
  return '<tr><td><details><summary>'+esc(ref(r.id))+'</summary><p>'+esc(r.reason)+'</p><p>Submitted: '+esc(dateTime(r.submitted_at))+'</p><p>Review feedback: '+esc(r.review_comment||'—')+'</p></details></td>'+
   [r.employee_name,r.department,typeName(r.type_id),r.start_date+' – '+r.end_date,r.working_days+' work / '+r.calendar_days+' calendar',r.status].map(v=>'<td>'+esc(v)+'</td>').join('')+'<td class="tt-lrm-actions">'+actions+'</td></tr>';
 });
 const ownBalances=types.map(t=>{
  const b=balances.find(x=>x.employee_id===data.actor_id&&x.type_id===t.id);
  const pending=mine.filter(r=>r.type_id===t.id&&r.status==='Pending').reduce((a,r)=>a+r.working_days,0);
  return row([t.name,t.deduction==='working_days'?(b?.allocated??'0'):'—',
   t.deduction==='working_days'?(b?.used??'0'):'—',t.deduction==='working_days'?(b?.remaining??'0'):'—',pending]);
 });
 let body='';
 if(tab==='dashboard')body=panel('Leave activity','<div class="tt-lrm-metrics">'+
  [['Total requests',requests.length],...counts,['Currently on leave',current.length],['Upcoming leave',upcoming.length]].map(([label,n])=>
   '<button type="button" class="tt-lrm-metric" data-lrm-action="metric" data-status="'+esc(STATUSES.includes(label)?label:label==='Currently on leave'?'current':label==='Upcoming leave'?'upcoming':'')+'"><strong>'+n+'</strong><span>'+esc(label)+'</span></button>').join('')+'</div>')+
  panel('Recent submissions',requests.length?table(['Employee','Type','Dates','Status'],requests.slice(0,10).map(r=>row([r.employee_name,typeName(r.type_id),r.start_date+' – '+r.end_date,r.status]))):'<p>No leave requests yet.</p>')+
  panel('Upcoming approved leave',upcoming.length?table(['Employee','Department','Type','Dates'],upcoming.slice(0,25).map(r=>row([r.employee_name,r.department,typeName(r.type_id),r.start_date+' – '+r.end_date]))):'<p>No upcoming approved leave.</p>');
 if(tab==='profile')body=panel('My profile','<p><strong>'+esc(data.profile?.name)+'</strong> · '+esc(data.profile?.department||'Department not assigned')+'</p><p>Employee ID: '+esc(data.actor_id)+'</p>'+
  table(['Leave type','Allocated','Used','Remaining','Pending working days'],ownBalances)+
  '<p>Pending requests do not deduct used credits. Holiday exclusions and reservations are not configured.</p>')+
  panel('Apply for leave','<form data-lrm-form="submit"><fieldset><label>Leave type<select name="type" required><option value="">Select leave type</option>'+types.map(t=>option(t.id,t.name)).join('')+'</select></label>'+
   '<label>Start date<input type="date" name="start" required></label><label>End date<input type="date" name="end" required></label>'+
   '<p data-lrm-duration aria-live="polite">Select dates to calculate duration.</p><label>Reason<textarea name="reason" maxlength="2000" required></textarea></label>'+
   '<button type="submit" class="primary">Submit request</button></fieldset></form>');
 if(tab==='requests')body=panel(eligible?'Leave requests':'My leave requests',
  '<div class="tt-lrm-actions"><label>Search<input type="search" data-lrm-search value="'+esc(filter)+'" placeholder="Employee, reference, department"></label><label>Status<select data-lrm-status>'+option('','All statuses')+STATUSES.map(s=>option(s,s)).join('')+option('current','Currently on leave')+option('upcoming','Upcoming leave')+'</select></label></div>'+
  (visible.length?table(['Reference / details','Employee','Department','Leave type','Dates','Duration','Status','Actions'],requestRows):'<p>No matching requests.</p>')+
  '<div class="tt-lrm-actions">'+btn('prev','Previous',page===0?'disabled':'')+'<span>Page '+(page+1)+' of '+Math.max(1,Math.ceil(filtered.length/25))+'</span>'+btn('next','Next',(page+1)*25>=filtered.length?'disabled':'')+'</div>');
 if(tab==='balances'&&eligible)body=panel('Manage leave credits',
  '<form data-lrm-form="adjust"><fieldset><label>Employee<select name="employee" required><option value="">Select employee</option>'+data.employees.map(e=>option(e.id,e.name+' · '+(e.department||'Unassigned'))).join('')+'</select></label>'+
  '<label>Leave type<select name="type" required><option value="">Select type</option>'+types.filter(t=>t.deduction==='working_days').map(t=>option(t.id,t.name)).join('')+'</select></label>'+
  '<label>Credit change (+ allocation / − correction)<input type="number" name="delta" step="0.01" required></label><label>Adjustment reason<textarea name="note" required maxlength="2000"></textarea></label><button type="submit" class="primary">Save credit change</button></fieldset></form>'+
  table(['Employee','Leave type','Allocated','Used','Remaining'],balances.map(b=>row([employeeName(b.employee_id),typeName(b.type_id),b.allocated,b.used,b.remaining]))))+
  panel('Balance transactions',table(['Employee','Type','Transaction','Allocated change','Used change','Date','Note'],data.ledger.map(l=>row([employeeName(l.employee_id),typeName(l.type_id),l.kind,l.allocated_delta,l.used_delta,dateTime(l.created_at),l.note]))));
 if(tab==='history')body=panel('Approval history',data.history.length?table(['Reference','Previous status','New status','Reviewer','Date','Comment','Used-credit change'],data.history.map(h=>row([ref(h.request_id),h.previous_status||'—',h.new_status,h.actor_name,dateTime(h.created_at),h.comment||'—',h.used_delta]))):'<p>No decision history yet.</p>');
 if(tab==='notifications')body=panel('Notifications',data.notifications.length?'<ul class="tt-lrm-notifications">'+data.notifications.map(n=>'<li><p>'+esc(n.message)+' · '+esc(dateTime(n.created_at))+'</p>'+(n.read_at?'Read':btn('read','Mark as read','data-id="'+esc(n.id)+'"'))+'</li>').join('')+'</ul>':'<p>No notifications yet.</p>');
 if(tab==='guide')body=panel('How to use Leave Request Manager','<p>Open My profile to check credits and submit a request. Select the type and inclusive leave dates; Saturdays and Sundays are excluded from working days. Pending requests do not deduct credits.</p><p>Use Requests to inspect a submission and cancel your own pending request. HR and System Admin can review another employee’s pending request, approve with or without pay, or reject with mandatory feedback. Paid deductible leave consumes working-day credits; official business and unpaid leave do not.</p><p>Reviewers can allocate or correct credits in Balances. Transactions and decisions remain in History. Approved cancellations and unconfirmed special policies are not enabled in this release.</p>');
 const tabs=[['dashboard','Dashboard'],['profile','My Profile'],['requests','Requests'],...(eligible?[['balances','Balances']]:[]),['history','History'],['notifications','Notifications'],['guide','User Guide']];
 return '<div class="tt-lrm"><header class="tt-lrm-header"><div><h2>Leave Request Manager</h2><p>APSGroup of Companies · Philippine working dates</p></div>'+btn('refresh','Refresh')+'</header>'+
  '<nav class="tt-lrm-tabs" aria-label="Leave manager sections">'+tabs.map(([id,label])=>btn('tab',label,'data-tab="'+id+'" aria-pressed="'+(tab===id)+'"')).join('')+'</nav>'+
  '<p data-lrm-feedback role="status" aria-live="polite"></p>'+body+'</div>';
}
const mounts=new WeakSet();
export async function mountLeaveManager(host,{api,scope,isCurrent}){
 if(!host||mounts.has(host))return;
 mounts.add(host);
 const valid=()=>host.isConnected&&isCurrent();
 let data,tab='dashboard',filter='',status='',page=0,busy=false;
 const current=()=>valid()&&data?.actor_id===scope.userId&&data?.workspace_id===scope.workspaceId;
 const feedback=(msg)=>{if(valid()){const f=host.querySelector('[data-lrm-feedback]');if(f)f.textContent=msg;}};
 const draw=()=>{if(!current())return;host.innerHTML=renderLeaveManager(data,{tab,filter,status,page});
  const select=host.querySelector('[data-lrm-status]');if(select)select.value=status;};
 const rpc=(name,args={})=>{if(!valid())throw new Error('Signed leave context changed.');return api.rpc('timetracker_lrm_'+name,{p_workspace:scope.workspaceId,...args});};
 async function refresh(){
  const next=await rpc('snapshot');
  if(!valid())return;
  if(next?.contract!=='tt-lrm-1'||next.actor_id!==scope.userId||next.workspace_id!==scope.workspaceId)throw new Error('Leave scope verification failed.');
  data=next;draw();
 }
 const errorMessage=e=>e?.message||'Request failed. Refresh to verify the server state.';
 const run=async(fn,success,onVerified)=>{
  if(busy||!current())return;busy=true;
  const controls=[...host.querySelectorAll('button,fieldset')].filter(x=>!x.disabled);
  controls.forEach(x=>{x.disabled=true;});
  try{await fn();if(valid()){await refresh();onVerified?.();feedback(success);}}
  catch(e){feedback(errorMessage(e));}
  finally{busy=false;if(valid())controls.forEach(x=>{if(x.isConnected)x.disabled=false;});}
 };
 host.addEventListener('click',event=>{
  const b=event.target.closest?.('[data-lrm-action]');if(!b||!host.contains(b)||busy||!current())return;
  const action=b.dataset.lrmAction;
  if(action==='tab'){tab=b.dataset.tab;page=0;draw();return;}
  if(action==='metric'){tab='requests';status=b.dataset.status;page=0;draw();return;}
  if(action==='prev'||action==='next'){page=Math.max(0,page+(action==='next'?1:-1));draw();return;}
  if(action==='refresh'){void run(async()=>{},'Leave records refreshed.');return;}
  if(action==='read'){void run(()=>rpc('mark_read',{p_id:b.dataset.id}),'Notification marked as read.');return;}
  if(action==='decide'){
   const decision=b.dataset.status;
   const comment=decision==='Rejected'?window.prompt('Required rejection feedback:'):null;
   if(decision==='Rejected'&&!comment?.trim())return;
   if(!window.confirm('Confirm '+decision+' for this request?'))return;
   void run(()=>rpc('decide',{p_id:b.dataset.id,p_status:decision,p_comment:comment}),'Decision saved.');
  }
 });
 host.addEventListener('change',event=>{
  if(!current()||busy)return;
  if(event.target.matches('[data-lrm-status]')){status=event.target.value;page=0;draw();}
  if(event.target.matches('[data-lrm-search]')){filter=event.target.value;page=0;draw();}
 });
 host.addEventListener('input',event=>{
  const f=event.target.closest?.('[data-lrm-form="submit"]');if(!f)return;
  const d=leaveDuration(f.elements.start.value,f.elements.end.value);
  f.querySelector('[data-lrm-duration]').textContent=d?d.workingDays+' working day(s) · '+d.calendarDays+' calendar day(s)':'Select a valid date range.';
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
   if(!duration?.workingDays||!values.reason.trim()){feedback('Valid working dates and a reason are required.');return;}
   void run(()=>rpc('submit',{p_id:id,p_type:values.type,p_start:values.start,p_end:values.end,p_reason:values.reason}),'Leave request submitted.',()=>keys.delete(payload));
  }else if(kind==='adjust'&&data.can_review){
   if(!Number(values.delta)||!values.note.trim()||!window.confirm('Confirm this leave credit adjustment?'))return;
   void run(()=>rpc('adjust',{p_operation:id,p_employee:values.employee,p_type:values.type,p_delta:Number(values.delta),p_note:values.note}),'Credit adjustment saved.',()=>keys.delete(payload));
  }
 });
 host.textContent='Loading leave records…';
 try{await refresh();}catch(e){
  if(valid()){
   host.textContent=errorMessage(e);
   const retry=document.createElement('button');retry.type='button';retry.textContent='Retry';
   retry.addEventListener('click',async()=>{retry.disabled=true;try{await refresh();}catch(err){if(valid()){host.firstChild.textContent=errorMessage(err);retry.disabled=false;}}});
   host.append(retry);
  }
 }
}
