// Operational rendering for the same native route and visual system.
import {createIntracomRepository} from './native-repository.js';
import {escape as esc,formattedText} from './presentation.js';
import {TYPES,PRIORITIES,STATUSES,OUTCOMES,dateInManila} from './domain.js';

const button=(label,action,value='')=>'<button type="button" data-native-action="'+esc(action)+'" data-value="'+esc(value)+'">'+esc(label)+'</button>';
const input=(label,key,value='',type='text',required=false)=>'<label>'+esc(label)+'<input name="'+esc(key)+'" type="'+type+'" value="'+esc(value)+'"'+(required?' required':'')+'></label>';
const select=(label,key,items,value='',empty='')=>'<label>'+esc(label)+'<select name="'+esc(key)+'">'+(empty?'<option value="">'+esc(empty)+'</option>':'')+items.map(item=>{const x=typeof item==='string'?{id:item,name:item}:item;return '<option value="'+esc(x.id)+'"'+(value===x.id?' selected':'')+'>'+esc(x.name)+'</option>';}).join('')+'</select></label>';
const area=(label,key,value='')=>'<label>'+esc(label)+'<textarea name="'+esc(key)+'" required rows="3">'+esc(value)+'</textarea></label>';
const form=(kind,body,label)=>'<form data-native-form="'+esc(kind)+'">'+body+'<button class="ic-primary" type="submit">'+esc(label)+'</button><p role="alert"></p></form>';
const date=value=>value?dateInManila(value):'—';
const fields=body=>'<div class="ic-fields">'+body+'</div>';
const range=()=>{const end=dateInManila(),start=new Date(end+'T00:00:00Z');start.setUTCDate(start.getUTCDate()-29);return {start:start.toISOString().slice(0,10),end};};

export function mountNativeIntracom(container,{auth,api,workspaceId,repository=createIntracomRepository({auth,api,workspaceId}),newId=()=>globalThis.crypto.randomUUID()}={}){
 const signedUser=auth.userId;
 const doc=container.ownerDocument,root=doc.createElement('section'),style=doc.createElement('link');
 root.className='intracom';root.setAttribute('aria-label','INTRACOM Portal');style.rel='stylesheet';style.href=new URL('./styles.css',import.meta.url).href;container.replaceChildren(style,root);
 let disposed=false,busy=false,directory=null,page='feed',items=[],cursor=null,detail=null,toolbox=null,reports=null;
 let filter={groupOnly:true},reportFilter=range(),scope={},queue='Open',department='',feed='All Departments',pending=null,notice='';
 const actor=()=>directory?.actor;
 const departments=()=>directory?.departments||[];
 const people=()=>directory?.people||[];
 const departmentName=id=>departments().find(x=>x.id===id)?.name||id||'—';
 const personName=(id,snapshot)=>snapshot?.name||people().find(x=>x.id===id)?.name||(id?'Former participant':'Unassigned');
 const owners=d=>people().filter(p=>p.eligibleDepartments?.includes(d));
 const mentionPeople=d=>people().filter(p=>d!=='HR'||p.hrReadable);
 const posting=()=>departments().filter(d=>d.canPost);
 const active=()=>!disposed&&auth.isSignedIn&&auth.userId===signedUser;
 function rows(list){
   return list.length?'<div class="ic-threads">'+list.map(t=>'<article class="ic-thread"><div>'+button(t.reference+' · '+t.title,'thread',t.id)+'<p>'+esc(departmentName(t.departmentId))+' · '+esc(t.type)+' · '+esc(t.priority)+'</p>'+(t.pinned?'<span class="ic-tag">Pinned</span>':'')+(t.match?'<p class="ic-excerpt">'+esc(t.match.label)+': '+esc(t.match.excerpt)+(t.match.target?' '+button('Open matching '+t.match.label.toLowerCase(),'match',JSON.stringify([t.id,t.match.target])):'')+'</p>':'')+'</div><div><span class="ic-tag">'+esc(t.status)+'</span><p>'+esc(personName(t.ownerId))+' · '+esc(date(t.lastActivity))+'</p><p>Due: '+esc(t.targetDate||'—')+'</p><p>Next action: '+esc(t.nextAction||'—')+'</p>'+(t.waitingOn?'<p>Waiting on '+esc(t.waitingOn)+' · '+esc(t.waitingFor)+' · '+esc(date(t.waitingSince))+'</p>':'')+'</div></article>').join('')+'</div>':'<p class="ic-empty">No matching threads.</p>';
 }
 function listMore(){return cursor?button('Load more','more'):'';}
 function feedView(){
   return '<h2>Discussion Feed</h2><div class="ic-tabs">'+['All Departments','My Department','Assigned to Me','Closed'].map(x=>button(x,'feed',x)).join('')+'</div><p>'+esc(feed)+'</p>'+form('filter',fields(input('Search','query',filter.query)+select('Department','departmentId',departments(),filter.departmentId,'All departments')+select('Type','type',TYPES,filter.type,'All types')+select('Priority','priority',PRIORITIES,filter.priority,'All priorities')+select('Status','status',STATUSES,filter.status,'All statuses')+select('Owner','ownerId',people(),filter.ownerId,'All owners')+input('From','start',filter.start,'date')+input('To','end',filter.end,'date')+select('Sort','sort',[{id:'latest',name:'Latest activity'},{id:'relevance',name:'Relevance'}],filter.sort||'latest')),'Apply filters')+rows(items)+listMore();
 }
 function createView(){
   const available=posting(),d=available.find(x=>x.id===department)?.id||available.find(x=>x.id===actor()?.departmentId)?.id||available[0]?.id;
   if(!d)return '<h2>New Thread</h2><p>No approved posting workspace is assigned to this account.</p>';
   return '<h2>New Thread</h2><p>Published discussions are saved to CRM.</p>'+form('create',fields(select('Type','type',TYPES,'Topic')+select('Owning workspace','departmentId',available,d)+select('Priority','priority',PRIORITIES,'Normal')+select('Owner (optional)','ownerId',owners(d),'','Unassigned')+input('Target date','targetDate','','date'))+input('Title','title','','text',true)+area('Description','body')+input('Tags (comma separated)','tags')+input('Next action','nextAction')+select('Mention participant','mentions',mentionPeople(d),'','No mention')+input('Related thread ID (optional)','relatedThreadId')+'<p data-native-audience>'+esc(d==='HR'?'Restricted HR workspace':'Visible to APSGroup members')+'</p>','Publish thread');
 }
 function detailView(){
   if(!detail)return '<h2>Thread unavailable</h2>';
   const t=detail.thread,actions=new Set(detail.actions||[]),can=a=>actions.has(a),d=t.department_id,closed=t.status==='Closed';
   const replies=detail.replies, res=detail.resolutions;
   const ownerFields=()=>detail.canReassign?select('Owner','ownerId',owners(d),t.owner_id,'Unassigned'):'';
   return button('Back to discussion feed','page','feed')+'<h2>'+esc(t.title)+'</h2><p>'+esc(t.reference)+' · '+esc(departmentName(d))+' · '+esc(t.thread_type)+' · '+esc(t.priority)+' · '+esc(t.status)+'</p><p>Author: '+esc(personName(t.author_id,t.author_snapshot))+' · Owner: '+esc(personName(t.owner_id))+' · Due: '+esc(t.target_date||'—')+'</p><p class="ic-formatted">'+formattedText(t.body)+'</p>'+(detail.revisionCount?'<p>Edited · '+esc(detail.revisionCount)+' prior revision(s)</p>':'')+(t.related_thread_id?button('Related thread','thread',t.related_thread_id):'')+'<p>Next action: '+esc(t.next_action||'—')+'</p>'+(t.waiting_on?'<p>Waiting on '+esc(t.waiting_on)+' for '+esc(t.waiting_for)+' since '+esc(date(t.waiting_since))+'</p>':'')+
   (closed&&res.length?'<section class="ic-panel"><h3>Resolution · '+esc(res.at(-1).outcome)+'</h3><p>'+formattedText(res.at(-1).summary)+'</p></section>':'')+(can('pin')?button(t.pinned?'Unpin thread':'Pin thread','pin'):'')+
   '<h3>Discussion</h3>'+replies.map(r=>'<article class="ic-panel" tabindex="-1" data-native-target="'+esc(r.id)+'"><strong>'+esc(personName(r.authorId,r.author))+'</strong> · '+esc(date(r.createdAt))+(r.hidden?'<p>Reply hidden by moderator.</p>':(r.quotedReplyId?'<blockquote>'+esc(replies.find(x=>x.id===r.quotedReplyId&&!x.hidden)?.body||'Reply unavailable')+'</blockquote>':'')+'<p class="ic-formatted">'+formattedText(r.body)+'</p>')+'</article>').join('')+
   (closed?'<p>This thread is closed and read-only.</p>':'')+
   (can('reply')?form('reply',area('Reply','body')+select('Quote reply','quotedReplyId',replies.filter(r=>!r.hidden).map(r=>({id:r.id,name:r.body.slice(0,80)})),'','No quote')+select('Mention participant','mentions',mentionPeople(d),'','No mention'),'Post reply'):'')+
   (can('edit')?form('edit',area('Edit description','body',t.body),'Save revision'):'')+
   (can('hide-reply')&&replies.some(r=>!r.hidden)?form('hide-reply',select('Reply to moderate','replyId',replies.filter(r=>!r.hidden).map(r=>({id:r.id,name:r.body.slice(0,80)})),'','Choose reply')+area('Moderation reason','reason'),'Hide reply'):'')+
   (can('update')?form('update',fields(select('Status','status',STATUSES.slice(0,3),t.status)+select('Priority','priority',PRIORITIES,t.priority)+ownerFields()+input('Target date','targetDate',t.target_date,'date')+input('Next action','nextAction',t.next_action)+input('Waiting on','waitingOn',t.waiting_on)+input('Input needed','waitingFor',t.waiting_for)),'Save progress'):'')+
   (can('transfer')?form('transfer',fields(select('Destination workspace','departmentId',departments().filter(x=>x.id!==d&&(x.id==='HR')===(d==='HR')),'','Choose destination')+select('Destination owner','ownerId',[],'','Destination triage queue')),'Transfer thread'):'')+
   (can('request-close')?form('request-close',select('Proposed outcome','outcome',OUTCOMES,'','Choose outcome')+area('Proposed resolution','summary'),'Request closure'):'')+
   (can('close')?form('close',select('Closing outcome','outcome',OUTCOMES,'','Choose outcome')+area('Resolution summary','summary')+input('Canonical duplicate thread ID','duplicateThreadId')+select('Credited employee','creditedId',mentionPeople(d),t.owner_id,'Choose employee')+input('Attribution override reason','overrideReason'),'Close thread'):'')+
   (can('request-reopen')?form('request-reopen',area('Reason for requesting reopening','reason'),'Request reopening'):'')+
   (can('reopen')?form('reopen',area('Reopening reason','reason')+ownerFields()+input('Target date','targetDate',t.target_date,'date'),'Reopen thread'):'')+
   '<h3>Activity history</h3><ol>'+detail.events.map(e=>'<li>'+esc(e.kind)+' · '+esc(personName(e.actorId,e.actor))+' · '+esc(date(e.recordedAt))+'</li>').join('')+'</ol><h3>Resolution history</h3>'+res.map(r=>'<p tabindex="-1" data-native-target="'+esc(r.version)+'">'+esc(r.outcome)+' · '+esc(r.summary)+'</p>').join('');
 }
 function toolboxView(){
   return '<h2>Daily Toolbox</h2><p>Live view · '+esc(toolbox?.asOf||'')+' · scheduled snapshot not yet available.</p>'+form('toolbox',fields(select('Workspace','departmentId',departments().filter(x=>x.id!=='HR'),scope.departmentId,'All Group Workspaces')+select('Owner','ownerId',people(),scope.ownerId,'All owners')),'Apply scope')+'<div class="ic-cards">'+STATUSES.map(s=>button(s+' · '+(toolbox?.counts?.[s]??0),'queue',s)).join('')+'</div><p>High priority: '+(toolbox?.highPriority??0)+' · Due/overdue: '+(toolbox?.dueOrOverdue??0)+' · Unassigned: '+(toolbox?.unassigned??0)+'</p><h3>'+esc(queue)+'</h3>'+rows(items)+listMore();
 }
 function departmentsView(){
   return '<h2>Department Workspaces</h2><div class="ic-cards">'+departments().map(d=>button(d.name,'department',d.id)).join('')+'</div>'+(department?'<h3>'+esc(departmentName(department))+'</h3>'+(posting().some(d=>d.id===department)?button('New thread in this department','page','new'):'')+['Pinned threads','Active threads','Closed threads'].map((label,i)=>'<h3>'+label+'</h3>'+rows(items.filter(t=>i===0?t.pinned:i===1?!t.pinned&&t.status!=='Closed':!t.pinned&&t.status==='Closed'))).join('')+listMore():'<p>Select a workspace.</p>');
 }
 function reportView(){
   if(!directory.canReport)return '<h2>Management Reports</h2><p>Reporting permission required.</p>';
   const table=(head,data)=>'<div class="ic-table-wrap"><table><thead><tr>'+head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+data.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
   const p=reports?.people||[];
   return '<h2>Management Reports</h2><p>Published group activity · HR excluded. Office attribution and Monthly Top 3 finalization are not available.</p>'+form('report',fields(input('Start','start',reportFilter.start,'date',true)+input('End','end',reportFilter.end,'date',true)+select('Workspace','departmentId',departments().filter(d=>d.id!=='HR'),reportFilter.departmentId,'All Group Workspaces')+select('Company','company',[...new Set(people().map(p=>p.company).filter(Boolean))],reportFilter.company,'All companies')),'Apply filters')+'<p>'+esc(reports?.contributors??0)+' distinct contributors · '+esc(reports?.refreshedAt||'')+'</p><h3>Weekly activity</h3>'+table(['Week starting','Threads','Replies'],(reports?.weekly||[]).map(w=>[w.week,w.threads,w.replies]))+['total','threads','replies'].map((key,i)=>'<h3>'+['Most Active Users','Most Thread Creators','Most Replies'][i]+'</h3>'+table(['Employee','Threads','Replies','Total'],[...p].sort((a,b)=>b[key]-a[key]||a.name.localeCompare(b.name)||a.author_id.localeCompare(b.author_id)).map(x=>[x.name,x.threads,x.replies,x.total]))).join('')+'<h3>Participation by Department</h3>'+table(['Department','Threads','Replies','Contributors'],(reports?.departments||[]).map(x=>[departmentName(x.department_id),x.threads,x.replies,x.contributors]));
 }
 function render(){
   if(!active())return;
   const nav=[['feed','Discussion Feed'],['toolbox','Daily Toolbox'],['departments','Department Workspaces'],['new','New Thread'],['reports','Management Reports']];
   const views={feed:feedView,detail:detailView,toolbox:toolboxView,departments:departmentsView,new:createView,reports:reportView};
   root.innerHTML='<header class="ic-header"><div><h1>INTRACOM Portal</h1><p>Discuss issues. Assign actions. Track resolutions.</p></div><span class="ic-tag">Native CRM data</span></header>'+(directory?'<p>Signed in as '+esc(actor().name)+'</p><nav class="ic-tabs" aria-label="INTRACOM sections">'+nav.filter(([p])=>p!=='reports'||directory.canReport).map(([p,label])=>button(label,'page',p)).join('')+button('Refresh','refresh')+'</nav>':'')+'<p role="status">'+esc(notice)+'</p><div class="ic-content">'+(directory?views[page]():'<p>Loading native INTRACOM…</p>'+button('Retry','refresh'))+'</div>';
 }
 async function loadList(append=false){const value=await repository.listThreads(filter,{cursor:append?cursor:null});if(!active())return;items=append?[...items,...value.items.filter(t=>!items.some(x=>x.id===t.id))]:value.items;cursor=value.nextCursor;}
 async function openThread(id){const value=await repository.loadThread(id);if(!active())return;detail=value;page='detail';}
 async function loadPage(){
   if(!directory)directory=await repository.loadDirectory();
   if(!active())return;
   if(page==='detail'&&detail)await openThread(detail.thread.id);
   else if(page==='feed')await loadList();
   else if(page==='departments'&&department){filter={departmentId:department,groupOnly:false};await loadList();}
   else if(page==='toolbox'){toolbox=await repository.loadToolbox(scope);filter={...scope,status:queue,groupOnly:true};await loadList();}
   else if(page==='reports'&&directory.canReport)reports=await repository.loadParticipation(reportFilter);
 }
 function recordFrom(fields){const r={...fields};if('mentions'in r)r.mentions=r.mentions?[r.mentions]:[];if('tags'in r)r.tags=r.tags.split(',').map(x=>x.trim()).filter(Boolean);return r;}
 async function mutate(action,record){
   const t=action==='create'?null:detail?.thread;
   const key=JSON.stringify([action,t?.id??null,t?.version??null,record]);
   if(pending&&pending.key!==key)throw Error('A previous command has an uncertain outcome. Retry the same submission before making another change.');
   if(!pending)pending={key,command:{requestId:newId(),threadId:t?.id??null,expectedVersion:t?.version??null,action,record}};
   let result;
   try{result=await repository.submit(pending.command);}catch(e){
     // SQL/PostgREST errors are definitive; ambiguous transport errors retain the same request ID.
     if(/^(PT409|22[A-Z0-9]{3}|23[A-Z0-9]{3}|42501|P0002|28000)$/.test(String(e?.code||'')))pending=null;
     throw e;
   }
   pending=null;notice='Saved to CRM.';
   // A committed command must not be submitted twice merely because refresh fails.
   page='detail';detail=null;
   try{await openThread(result.threadId);}catch(e){page='feed';items=[];cursor=null;notice='Saved to CRM. Refresh to load the committed record.';}
 }
 async function perform(task,{formElement=null,target=''}={}){
   if(busy||!active())return;busy=true;
   const controls=[...root.querySelectorAll('button,input,select,textarea')];controls.forEach(x=>x.disabled=true);
   try{notice='';await task();if(active()){render();if(target)[...root.querySelectorAll('[data-native-target]')].find(x=>x.dataset.nativeTarget===target)?.focus();}}
   catch(e){if(active()){const message=e?.message||'INTRACOM request failed.';if(formElement?.isConnected&&!['42501','28000','P0002'].includes(String(e?.code||'')))formElement.querySelector('[role=alert]').textContent=message;else{if(['42501','28000','P0002'].includes(String(e?.code||''))){directory=null;detail=null;items=[];cursor=null;reports=null;toolbox=null;page='feed';filter={groupOnly:true};pending=null;}notice=message;render();}}}
   finally{busy=false;controls.forEach(x=>{if(x.isConnected)x.disabled=false;});}
 }
 function click(event){
   const b=event.target.closest('[data-native-action]');if(!b||!root.contains(b))return;
   event.preventDefault();const a=b.dataset.nativeAction,v=b.dataset.value;
   if(pending&&a!=='pin'){const status=root.querySelector('[role=status]');if(status)status.textContent='Retry the unchanged submission before navigating.';return;}
   let target='';if(a==='match')target=JSON.parse(v)[1];
   void perform(async()=>{
     if(a==='page'){page=v;if(v==='feed')filter={groupOnly:true};await loadPage();}
     else if(a==='feed'){feed=v;filter={groupOnly:v==='All Departments'};if(v==='My Department'){if(!actor()?.departmentId){items=[];cursor=null;return;}filter.departmentId=actor().departmentId;}if(v==='Assigned to Me')filter.ownerId=actor().id;if(v==='Closed')filter.status='Closed';await loadList();}
     else if(a==='thread')await openThread(v);
     else if(a==='match')await openThread(JSON.parse(v)[0]);
     else if(a==='more')await loadList(true);
     else if(a==='department'){department=v;page='departments';await loadPage();}
     else if(a==='queue'){queue=v;await loadPage();}
     else if(a==='pin')await mutate('pin',{});
     else if(a==='refresh'){directory=await repository.loadDirectory();await loadPage();}
   },{target});
 }
 function submit(event){
   const f=event.target.closest('[data-native-form]');if(!f)return;event.preventDefault();const kind=f.dataset.nativeForm,record=recordFrom(Object.fromEntries(new FormData(f)));
   void perform(async()=>{
     if(kind==='filter'){filter={...record,groupOnly:!record.departmentId&&feed==='All Departments'};if(feed==='My Department'){if(!actor()?.departmentId){items=[];cursor=null;return;}filter.departmentId=actor().departmentId;}if(feed==='Assigned to Me')filter.ownerId=actor().id;if(feed==='Closed')filter.status='Closed';await loadList();}
     else if(kind==='toolbox'){scope={departmentId:record.departmentId||null,ownerId:record.ownerId||null};await loadPage();}
     else if(kind==='report'){reportFilter={start:record.start,end:record.end,departmentId:record.departmentId||null,company:record.company||null};await loadPage();}
     else await mutate(kind,record);
   },{formElement:f});
 }
 function change(event){
   const f=event.target.form;if(!f||event.target.name!=='departmentId'||!['create','transfer'].includes(f.dataset.nativeForm))return;
   const d=event.target.value,owner=f.elements.ownerId;owner.innerHTML='<option value="">Unassigned</option>'+owners(d).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('');
   if(f.elements.mentions)f.elements.mentions.innerHTML='<option value="">No mention</option>'+mentionPeople(d).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('');
   const audience=f.querySelector('[data-native-audience]');if(audience)audience.textContent=d==='HR'?'Restricted HR workspace':'Visible to APSGroup members';
 }
 root.addEventListener('click',click);root.addEventListener('submit',submit);root.addEventListener('change',change);render();
 const ready=perform(loadPage);
 return {ready,dispose(){disposed=true;root.removeEventListener('click',click);root.removeEventListener('submit',submit);root.removeEventListener('change',change);if(root.parentNode===container)container.replaceChildren();}};
}
