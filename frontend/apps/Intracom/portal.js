import {DEPARTMENTS,HR,TYPES,PRIORITIES,STATUSES,OUTCOMES,PEOPLE,makeThread,addReply,changeThread,findThreads,captureToolbox,toolboxQueues,participation,recognition,dateInManila} from './domain.js';
import {createFixtures,DEMO_ACTOR} from './fixtures.js';
import {eventRecipients} from './notifications.js';
import {createDemoStorage} from './storage.js?v=cp-intracom-ui-02a-20261203';

import {escape,formattedText,searchMatches,daysWaiting,dueLabel,weeklyActivity,departmentGroups} from './presentation.js';
const name=id=>PEOPLE.find(p=>p.id===id)?.name || 'Unassigned';
const date=value=>value?dateInManila(value):'—';
const options=(values,selected='',empty='')=>(empty?'<option value="">'+escape(empty)+'</option>':'')+
  values.map(item=>{const value=typeof item==='string'?item:item.id,label=typeof item==='string'?item:item.name;
    return '<option value="'+escape(value)+'"'+(selected===value?' selected':'')+'>'+escape(label)+'</option>';
  }).join('');
const select=(label,key,values,selected='',empty='')=>'<label>'+escape(label)+'<select name="'+key+'" aria-label="'+escape(label)+'">'+options(values,selected,empty)+'</select></label>';
const input=(label,key,value='',type='text',required=false)=>'<label>'+escape(label)+'<input type="'+type+'" name="'+key+'" value="'+escape(value)+'"'+(required?' required':'')+'></label>';
const textarea=(label,key,value='',required=false)=>'<label>'+escape(label)+'<textarea name="'+key+'" rows="3"'+(required?' required':'')+'>'+escape(value)+'</textarea></label>';
const button=(label,action,value='',active=false)=>'<button type="button" data-ic-action="'+action+'" data-ic-value="'+escape(value)+'"'+(active?' aria-current="page"':'')+'>'+escape(label)+'</button>';
const form=(kind,body,submit)=>'<form data-ic-form="'+kind+'">'+body+'<button type="submit" class="ic-primary">'+escape(submit)+'</button><p data-ic-error role="alert"></p></form>';
const tags=t=>t.tags.map(tag=>'<span class="ic-tag">'+escape(tag)+'</span>').join('');
const reportRange=days=>{const end=dateInManila(),start=new Date(end+'T00:00:00Z');start.setUTCDate(start.getUTCDate()-days+1);return {start:start.toISOString().slice(0,10),end};};
export function mountIntracom(container,{accountId=''}={}) {
  const doc=container.ownerDocument;
  const style=doc.createElement('link');style.rel='stylesheet';style.href=new URL('./styles.css',import.meta.url).href;
  const root=doc.createElement('section');root.className='intracom';root.setAttribute('aria-label','INTRACOM Portal');
  container.replaceChildren(style,root);
  let browserStorage;try{browserStorage=doc.defaultView?.localStorage;}catch{}
  const storage=createDemoStorage(browserStorage,accountId), saved=storage.load();
  let threads=saved?.threads||createFixtures(), snapshot=captureToolbox(threads), notifications=saved?.notifications||[], actor=DEMO_ACTOR, page='feed', feed='All Departments', selected='', nextId=saved?.nextId||7;
  let targetFocus='', filters={}, draft={...saved?.drafts?.[DEMO_ACTOR]}, drafts=saved?.drafts||{}, draftNote='',departmentSelection='',toolboxFilter={}, queue='Open',live=false, meeting=false, reportFilters=reportRange(30), reportTab='Participation', month=dateInManila().slice(0,7),preferences=saved?.preferences||{},showAllReports=false;
  function persist(){return storage.save({threads,notifications,nextId,drafts,preferences});}
  const pages=['feed','toolbox','departments','new','notifications','reports','admin'];
  const labels=['Discussion Feed','Daily Toolbox','Department Workspaces','New Thread','Notifications','Management Reports','Administration'];
  const current=()=>threads.find(t=>t.id===selected);
  const inbox=()=>notifications.filter(n=>n.recipient===actor);
  function notify(thread,event,previous=null){
    const kind=thread.history.at(-1)?.kind||event;
    for(const recipient of eventRecipients(thread,kind,actor,{previous,preferences}))notifications.unshift({id:notifications.length+1,recipient,thread:thread.id,target:kind==='Reply'?thread.replies.at(-1)?.id:thread.history.at(-1)?.id,text:kind+' · '+thread.title,read:false});
  }
  function replace(thread,event){const previous=threads.find(t=>t.id===thread.id);threads=threads.map(t=>t.id===thread.id?thread:t);notify(thread,event,previous);}
  function rows(items,{query='',asOf=new Date()}={}){
    const matches=t=>searchMatches(t,query).map(m=>'<p class="ic-excerpt">'+escape(m.label)+': '+escape(m.excerpt)+(m.target?' '+button('Open matching '+m.label.toLowerCase(),'target',JSON.stringify([t.id,m.target])):'')+'</p>').join('');
    if(!items.length)return '<p class="ic-empty">No matching threads.</p>';
    return '<div class="ic-threads">'+items.map(t=>'<article class="ic-thread"><div>'+button(t.reference+' · '+t.title,'thread',t.id)+'<p>'+escape(t.department)+' · '+escape(t.type)+' · '+escape(t.priority)+'</p>'+tags(t)+(t.pinned?'<span class="ic-tag">Pinned</span>':'')+matches(t)+'</div><div><span class="ic-tag">'+escape(t.status)+'</span><p>'+escape(name(t.owner))+' · '+escape(date(t.lastActivity))+'</p><p>Due: '+escape(t.targetDate||'—')+(dueLabel(t,asOf)?' · '+dueLabel(t,asOf):'')+'</p><p>Next action: '+escape(t.nextAction||'—')+'</p>'+(t.status==='Waiting for Input'?'<p>Waiting on '+escape(t.waitingOn)+' · '+escape(t.waitingFor)+' · '+escape(date(t.waitingSince))+' · '+daysWaiting(t,asOf)+' day(s) waiting</p>':'')+(t.status==='Closed'?'<p>'+escape(t.resolutions.at(-1)?.outcome)+' · '+escape(t.resolutions.at(-1)?.summary)+'</p>':'')+(!t.readBy.includes(actor)?'<span class="ic-unread">Unread</span>':'')+'</div></article>').join('')+'</div>';
  }
  function feedView(){
    let list=threads.filter(t=>feed==='My Department'?t.department===PEOPLE.find(p=>p.id===actor).department:feed==='Assigned to Me'?t.owner===actor:feed==='Following'?t.followers.includes(actor):feed==='Closed'?t.status==='Closed':t.department!==HR);
    return '<h2>Discussion Feed</h2><div class="ic-tabs">'+['All Departments','My Department','Assigned to Me','Following','Closed'].map(x=>button(x,'feed',x,feed===x)).join('')+'</div>'+
      form('filter','<div class="ic-fields">'+input('Search','query',filters.query)+select('Department','department',DEPARTMENTS,filters.department,'All departments')+select('Type','type',TYPES,filters.type,'All types')+select('Priority','priority',PRIORITIES,filters.priority,'All priorities')+select('Status','status',STATUSES,filters.status,'All statuses')+select('Owner','owner',PEOPLE,filters.owner,'All owners')+input('From','start',filters.start,'date')+input('To','end',filters.end,'date')+select('Sort','sort',[{id:'latest',name:'Latest activity'},{id:'relevance',name:'Relevance'}],filters.sort||'latest')+'</div>','Apply filters')+rows(findThreads(list,filters),{query:filters.query});
  }
  function createView(){
    return '<h2>New Thread</h2><p>Synthetic drafts are stored in this browser when available, not saved to CRM. Do not enter real company information.</p><p role="status">'+escape(draftNote)+'</p><p>Formatting: **bold**, *italic*, [label](https://example.com).</p>'+
      form('create','<div class="ic-fields">'+select('Type','type',TYPES,draft.type||'Topic')+select('Owning workspace','department',DEPARTMENTS,draft.department||PEOPLE.find(p=>p.id===actor).department)+select('Priority','priority',PRIORITIES,draft.priority||'Normal')+select('Owner (optional)','owner',PEOPLE,draft.owner,'Unassigned')+input('Target date','targetDate',draft.targetDate,'date')+'</div>'+input('Title','title',draft.title,'text',true)+textarea('Description (for issues: what happened, affected site/team, impact and requested action)','body',draft.body,true)+input('Tags (comma separated)','tags',draft.tags)+input('Next action','nextAction',draft.nextAction)+select('Mention demo participant','mentions',PEOPLE,draft.mentions,'No mention')+select('Related demo thread','related',threads.map(t=>({id:t.id,name:t.reference+' '+t.title})),draft.related,'No related thread')+input('Mock attachment name (no upload)','attachment',draft.attachment)+'<p data-ic-audience></p>'+button('Save draft','draft'),'Publish thread');
  }
  function detailView(){
    const t=current();if(!t)return '<p>Thread unavailable.</p>';
    const closed=t.status==='Closed',resolution=t.resolutions.at(-1);
    const duplicateOptions=threads.filter(x=>x.id!==t.id&&(x.department===HR)===(t.department===HR)).map(x=>({id:x.id,name:x.reference+' '+x.title}));
    return button('Back to discussion feed','page','feed')+'<h2>'+escape(t.title)+'</h2><p>'+escape(t.reference)+' · '+escape(t.department)+' · '+escape(t.type)+' · '+escape(t.priority)+' · '+escape(t.status)+'</p><p>Author: '+escape(name(t.author))+' · Owner: '+escape(name(t.owner))+' · Due: '+escape(t.targetDate||'—')+'</p>'+
      '<p class="ic-formatted">'+formattedText(t.body)+'</p>'+(t.revisions.length?'<p>Edited · '+t.revisions.length+' prior revision(s)</p>':'')+(t.attachment?'<p>Mock attachment: '+escape(t.attachment)+'</p>':'')+(t.related?button('Related thread: '+(threads.find(x=>x.id===t.related)?.reference||t.related),'thread',t.related):'')+(t.mentions.length?'<p>Mentions: '+escape(t.mentions.map(name).join(', '))+'</p>':'')+tags(t)+'<p>Next action: '+escape(t.nextAction||'—')+'</p>'+
      (t.status==='Waiting for Input'?'<p>Waiting on '+escape(t.waitingOn)+' for '+escape(t.waitingFor)+' since '+escape(date(t.waitingSince))+'</p>':'')+
      (closed&&resolution?'<section class="ic-panel"><h3>Resolution · '+escape(resolution.outcome)+'</h3><p>'+formattedText(resolution.summary)+'</p>'+(resolution.duplicate?button('Open canonical thread','thread',resolution.duplicate):'')+'<p>Closed by '+escape(name(resolution.closer))+' · '+escape(date(resolution.at))+' · Credited: '+escape(name(resolution.credited))+'</p></section>':'')+
      '<div class="ic-tabs">'+button(t.followers.includes(actor)?'Unfollow':'Follow','follow')+button(t.muted.includes(actor)?'Unmute':'Mute','mute')+button(t.pinned?'Unpin thread':'Pin thread','pin')+'</div>'+
      '<h3>Discussion</h3>'+t.replies.map(r=>'<article class="ic-panel" tabindex="-1" data-ic-target="'+escape(r.id)+'"><strong>'+escape(name(r.author))+'</strong> · '+escape(date(r.at))+(r.hidden?'<p>Reply hidden by demo moderator.</p>':(r.quote?'<blockquote>'+escape(t.replies.find(x=>x.id===r.quote&&!x.hidden)?.body||'Reply unavailable')+'</blockquote>':'')+'<p class="ic-formatted">'+formattedText(r.body)+'</p>'+(r.attachment?'<p>Mock attachment: '+escape(r.attachment)+'</p>':'')+(r.mentions.length?'<p>Mentions: '+escape(r.mentions.map(name).join(', '))+'</p>':''))+'</article>').join('')+
      (closed?'<p>This thread is closed and read-only.</p>'+form('request-reopen',textarea('Reason for requesting reopening','reason','',true),'Request reopening')+form('reopen',textarea('Reopening reason','reason','',true)+select('Owner','owner',PEOPLE,t.owner,'Unassigned')+input('Target date','targetDate',t.targetDate,'date'),'Reopen thread'):
      form('reply','<p>Formatting: **bold**, *italic*, [label](https://example.com).</p>'+textarea('Reply','body','',true)+select('Quote reply','quote',t.replies.filter(r=>!r.hidden).map(r=>({id:r.id,name:r.body.slice(0,80)})),'','No quote')+select('Mention demo participant','mentions',PEOPLE,'','No mention')+input('Mock attachment name (no upload)','attachment'),'Post reply')+
      form('edit',textarea('Edit description','body',t.body,true),'Save revision')+(t.replies.some(r=>!r.hidden)?form('hide-reply',select('Reply to moderate','reply',t.replies.filter(r=>!r.hidden).map(r=>({id:r.id,name:r.body.slice(0,80)})),'','Choose reply')+textarea('Moderation reason','reason','',true),'Hide reply'):'')+
      '<h3>Workflow</h3>'+form('update','<div class="ic-fields">'+select('Status','status',STATUSES.slice(0,3),t.status)+select('Priority','priority',PRIORITIES,t.priority)+select('Owner','owner',PEOPLE,t.owner,'Unassigned')+input('Target date','targetDate',t.targetDate,'date')+input('Next action','nextAction',t.nextAction)+input('Waiting on','waitingOn',t.waitingOn)+input('Input needed','waitingFor',t.waitingFor)+'</div>','Save progress')+
      form('transfer','<div class="ic-fields">'+select('Destination workspace','department',DEPARTMENTS.filter(d=>(d===HR)===(t.department===HR)),t.department)+select('Destination owner','owner',PEOPLE.filter(p=>p.department===t.department),'','Destination triage queue')+'</div>','Transfer thread')+
      form('request-close',select('Proposed outcome','outcome',OUTCOMES,'','Choose outcome')+textarea('Proposed resolution','summary','',true),'Request closure')+
      form('close',select('Closing outcome','outcome',OUTCOMES,'','Choose outcome')+textarea('Resolution summary','summary','',true)+select('Canonical duplicate','duplicate',duplicateOptions,'','Not applicable')+select('Credited employee','credited',PEOPLE,t.owner,'Choose employee')+input('Attribution override reason','overrideReason'),'Close thread'))+
      '<h3>Description revisions</h3>'+t.revisions.map(r=>'<p>'+escape(date(r.at))+' · '+escape(r.body)+'</p>').join('')+'<h3>Activity history</h3><ol>'+t.history.map(e=>'<li tabindex="-1" data-ic-target="'+escape(e.id)+'">'+escape(e.kind)+' · '+escape(name(e.actor))+' · '+escape(date(e.at))+' · '+escape(e.detail)+'</li>').join('')+'</ol><h3>Resolution history</h3>'+t.resolutions.map(r=>'<p tabindex="-1" data-ic-target="'+escape(r.id)+'">'+escape(r.outcome)+' · '+escape(r.summary)+'</p>').join('');
  }
  function toolboxView(){
    const model=live?captureToolbox(threads):snapshot, queues=toolboxQueues(model,toolboxFilter);
    return '<div class="'+(meeting?'ic-meeting':'')+'"><h2>Daily Toolbox</h2><p>'+escape(live?'Live view':'Demo snapshot captured at entry')+' · '+escape(date(model.asOf))+' · '+escape(new Date(model.asOf).toLocaleTimeString('en-PH',{timeZone:'Asia/Manila'}))+' PHT · '+escape(toolboxFilter.department||'All Group Workspaces')+(toolboxFilter.owner?' · '+escape(name(toolboxFilter.owner)):'')+'</p><div class="ic-tabs">'+button(live?'Show snapshot':'Show live','live')+button(meeting?'Exit meeting view':'Meeting view','meeting')+'</div>'+
      form('toolbox','<div class="ic-fields">'+select('Workspace','department',DEPARTMENTS.filter(d=>d!==HR),toolboxFilter.department,'All Group Workspaces')+select('Owner','owner',PEOPLE,toolboxFilter.owner,'All owners')+'</div>','Apply scope')+
      '<div class="ic-cards">'+STATUSES.map(status=>button(status+' · '+queues[status].length,'queue',status,queue===status)).join('')+'</div><p>High priority: '+Object.values(queues).flat().filter(t=>t.status!=='Closed'&&t.priority==='High').length+' · Due/overdue: '+Object.values(queues).flat().filter(t=>t.status!=='Closed'&&t.targetDate&&t.targetDate<=date(model.asOf)).length+' · Unassigned: '+Object.values(queues).flat().filter(t=>t.status!=='Closed'&&!t.owner).length+' · Waiting: '+queues['Waiting for Input'].length+'</p><h3>'+escape(queue)+'</h3><p>'+escape({'Open':'High priority, unassigned, then newest','In Progress':'Overdue and due today first','Waiting for Input':'Longest waiting first','Closed':'Most recent closure first'}[queue])+'</p>'+rows(queues[queue],{asOf:model.asOf})+'</div>';
  }
  function departmentsView(){
    const groups=departmentGroups(findThreads(threads,{department:departmentSelection}));
    const sections=[['Pinned threads',groups.pinned],['Active threads',groups.active],['Closed threads',groups.closed]];
    return '<h2>Department Workspaces</h2><div class="ic-cards">'+DEPARTMENTS.map(d=>button(d+' · '+threads.filter(t=>t.department===d).length,'department',d)).join('')+'</div>'+
      (departmentSelection?'<h3>'+escape(departmentSelection)+'</h3>'+button('New thread in this department','department-new',departmentSelection)+sections.map(([label,items])=>'<h3>'+label+' · '+items.length+'</h3>'+rows(items)).join(''):'<p>Select a synthetic workspace.</p>');
  }
  function reportView(){
    const rows=participation(threads,reportFilters),ranked=recognition(threads,month);const cutoff=ranked[2];const shortlisted=ranked.filter((r,i)=>i<3||cutoff&&r.points===cutoff.points&&r.closures===cutoff.closures&&r.total===cutoff.total);const limit=showAllReports?rows.length:10;
    const table=(list,metric)=>'<div class="ic-table-wrap"><table><thead><tr><th>Employee</th><th>Threads</th><th>Replies</th><th>'+escape(metric)+'</th></tr></thead><tbody>'+list.map(r=>'<tr><td>'+escape(r.name)+'</td><td>'+r.threads+'</td><td>'+r.replies+'</td><td>'+r[metric]+'</td></tr>').join('')+'</tbody></table></div>';
    return '<h2>Management Reports</h2><p>Participation volume · synthetic group-visible activity only. HR excluded.</p><div class="ic-tabs">'+['Participation','Monthly Top 3'].map(x=>button(x,'report-tab',x,reportTab===x)).join('')+'</div>'+
      (reportTab==='Monthly Top 3'?form('month',input('Month','month',month,'month',true),'Apply')+'<h3>'+escape(month)+(month===dateInManila().slice(0,7)?' · Preliminary':' · Demo historical result')+'</h3>'+
      (ranked.length?shortlisted.map(r=>'<article class="ic-panel"><h3>'+escape(r.name)+' · '+r.points+' points'+(r.tied?' · Tie':'')+'</h3><p>'+escape(r.department)+'</p><p>'+r.threads+' threads · '+r.replies+' replies · '+r.closures+' qualifying closures</p>'+r.evidence.map(id=>button(threads.find(t=>t.id===id)?.reference||id,'thread',id)).join('')+'</article>').join(''):'<p>No qualifying contributors.</p>'):
      '<div class="ic-tabs">'+[7,30,90].map(n=>button(n+' days','range',n)).join('')+'</div>'+form('report','<div class="ic-fields">'+input('Start','start',reportFilters.start,'date')+input('End','end',reportFilters.end,'date')+select('Workspace','department',DEPARTMENTS.filter(d=>d!==HR),reportFilters.department,'All Group Workspaces')+select('Company','company',[...new Set(PEOPLE.map(p=>p.company))],reportFilters.company,'All companies')+select('Office','office',[...new Set(PEOPLE.map(p=>p.office))],reportFilters.office,'All offices')+'</div>','Apply filters')+
      '<p>'+rows.length+' distinct contributors · '+escape(reportFilters.start)+' to '+escape(reportFilters.end)+'</p><p>Refreshed: '+escape(new Date().toLocaleString('en-PH',{timeZone:'Asia/Manila'}))+' PHT</p><h3>Weekly activity</h3><div class="ic-table-wrap"><table><thead><tr><th>Week starting</th><th>Threads</th><th>Replies</th><th>Total</th></tr></thead><tbody>'+weeklyActivity(threads,reportFilters).map(w=>'<tr><td>'+escape(w.week)+'</td><td>'+w.threads+'</td><td>'+w.replies+'</td><td>'+(w.threads+w.replies)+'</td></tr>').join('')+'</tbody></table></div>'+button(showAllReports?'Show top 10':'View all','report-all')+'<h3>Most Active Users</h3>'+table(rows.slice(0,limit),'total')+'<h3>Most Thread Creators</h3>'+table([...rows].sort((a,b)=>b.threads-a.threads||a.name.localeCompare(b.name)||a.id.localeCompare(b.id)).slice(0,limit),'threads')+'<h3>Most Replies</h3>'+table([...rows].sort((a,b)=>b.replies-a.replies||a.name.localeCompare(b.name)||a.id.localeCompare(b.id)).slice(0,limit),'replies')+'<h3>Participation by Department</h3>'+DEPARTMENTS.filter(d=>d!==HR&&(!reportFilters.department||d===reportFilters.department)).map(d=>{const data=participation(threads,{...reportFilters,department:d});return '<p>'+escape(d)+' · '+data.reduce((sum,r)=>sum+r.total,0)+' contributions · '+data.length+' contributors</p>';}).join(''));
  }
  function notificationView(){
    return '<h2>Notifications</h2><p>In-app demo events only; no email or real recipients.</p>'+button('Mark all read','read-all')+
      (inbox().length?inbox().map(n=>'<article class="ic-panel">'+button(n.text,'notice',n.id)+(n.read?'':' · Unread')+'</article>').join(''):'<p>No demo notifications.</p>')+
      form('preferences','<label><input type="checkbox" name="mute"'+(preferences[actor]?.mute?' checked':'')+'> Mute routine updates</label><label><input type="checkbox" name="digest"'+(preferences[actor]?.digest?' checked':'')+'> Daily digest preference (demo only)</label>','Save preferences');
  }
  function adminView(){
    return '<h2>Administration</h2><p>Read-only synthetic directory and workspace preview. No CRM role or membership changes.</p>'+
      PEOPLE.map(p=>'<article class="ic-panel"><strong>'+escape(p.name)+'</strong><p>'+escape(p.department)+' · '+escape(p.company)+' · '+escape(p.office)+'</p></article>').join('')+
      '<h3>Workspace audiences</h3>'+DEPARTMENTS.map(d=>'<p>'+escape(d)+' · '+(d===HR?'Restricted HR (prototype only)':'Group')+'</p>').join('');
  }
  function render(){
    const views={feed:feedView,toolbox:toolboxView,departments:departmentsView,new:createView,detail:detailView,notifications:notificationView,reports:reportView,admin:adminView};
    root.innerHTML='<header class="ic-header"><div><h1>INTRACOM Portal</h1><p>Discuss issues. Assign actions. Track resolutions.</p></div><span class="ic-tag">Frontend prototype · synthetic data only</span></header><p class="ic-demo">No real employee data or backend changes. Demo workflow actions do not confer CRM permissions. Changes reset on leaving the module.</p><label>Demo participant<select data-ic-person aria-label="Demo participant">'+options(PEOPLE,actor)+'</select></label><nav class="ic-tabs" aria-label="INTRACOM sections">'+pages.map((p,i)=>button(labels[i]+(p==='notifications'?' ('+inbox().filter(n=>!n.read).length+')':''),'page',p,page===p)).join('')+'</nav><div class="ic-content">'+views[page]()+'</div>';
    updateAudience();
  }
  function updateAudience(){const field=root.querySelector('[data-ic-form="create"] select[name="department"]'),label=root.querySelector('[data-ic-audience]');if(field&&label)label.textContent=field.value===HR?'Restricted to authorized HR and IT staff (simulated audience only)':'Visible to all APSGroup users (simulated audience only)';}
  function openThread(id,target=''){selected=id;const t=current();if(!t)return;t.readBy=[...new Set([...t.readBy,actor])];page='detail';targetFocus=target;meeting=false;}
  function focusContent(){
    const target=[...root.querySelectorAll('[data-ic-target]')].find(el=>el.dataset.icTarget===targetFocus);
    const heading=root.querySelector('.ic-content h2');
    targetFocus='';
    if(target){target.focus();target.scrollIntoView({block:'nearest'});}
    else if(heading){heading.setAttribute('tabindex','-1');heading.focus();}
  }
  function saveDraft(){const f=root.querySelector('[data-ic-form="create"]');if(f){draft=Object.fromEntries(new FormData(f));drafts[actor]={...draft};}}
  function click(event){
    const control=event.target.closest('[data-ic-action]');if(!control||!root.contains(control))return;
    const action=control.dataset.icAction,value=control.dataset.icValue;event.preventDefault();event.stopPropagation();
    if(page==='new')saveDraft();
    if(action==='page'&&pages.includes(value))page=value;
    else if(action==='feed'){feed=value;filters={};page='feed';}
    else if(action==='thread')openThread(value);
    else if(action==='target'){const [id,target]=JSON.parse(value);openThread(id,target);}
    else if(action==='pin'){const t=current();if(t)replace(changeThread(t,{action:'pin'},{actor,threads}),'pin');}
    else if(action==='department'){departmentSelection=value;page='departments';}
    else if(action==='department-new'){draft={...draft,department:value};page='new';}
    else if(action==='queue')queue=value;
    else if(action==='live')live=!live;
    else if(action==='meeting')meeting=!meeting;
    else if(action==='report-tab')reportTab=value;
    else if(action==='report-all')showAllReports=!showAllReports;
    else if(action==='draft')draftNote=persist()?'Draft saved in this browser.':'Draft saved in this demo session.';
    else if(action==='range')reportFilters={...reportFilters,...reportRange(Number(value))};
    else if(action==='notice'){const n=inbox().find(x=>String(x.id)===value);if(n){n.read=true;openThread(n.thread,n.target);}}
    else if(action==='read-all')inbox().forEach(n=>n.read=true);
    else if(action==='follow'||action==='mute'){
      const t=current();if(t){const key=action==='follow'?'followers':'muted';t[key]=t[key].includes(actor)?t[key].filter(id=>id!==actor):[...t[key],actor];}
    }
    persist();render();
    focusContent();
  }
  function submit(event){
    const f=event.target.closest('[data-ic-form]');if(!f)return;event.preventDefault();event.stopPropagation();
    const input=Object.fromEntries(new FormData(f)),kind=f.dataset.icForm;
    try{
      if(kind==='filter')filters=input;
      else if(kind==='toolbox')toolboxFilter=input;
      else if(kind==='report'){if(input.start&&input.end&&input.start>input.end)throw new Error('Start must be on or before end.');reportFilters=input;}
      else if(kind==='month'){if(!/^\d{4}-\d{2}$/.test(input.month))throw new Error('Choose a month.');month=input.month;}
      else if(kind==='preferences')preferences[actor]={mute:!!input.mute,digest:!!input.digest};
      else if(kind==='create'){draft=input;drafts[actor]={...draft};if(input.related&&!threads.some(t=>t.id===input.related&&(t.department===HR)===(input.department===HR)))throw new Error('Choose a related thread in the same demo audience.');const t=makeThread(input,{id:String(nextId).padStart(4,'0'),actor});nextId++;threads.push(t);notify(t,'Published');draft={};delete drafts[actor];draftNote='';openThread(t.id);}
      else if(kind==='reply')replace(addReply(current(),input,actor),'Reply');
      else replace(changeThread(current(),{...input,action:kind},{actor,threads}),kind);
      persist();render();focusContent();
    }catch(error){f.querySelector('[data-ic-error]').textContent=error.message;}
  }
  function change(event){if(event.target.matches('[data-ic-form="transfer"] select[name="department"]')){const owner=event.target.form.elements.owner;owner.innerHTML=options(PEOPLE.filter(p=>p.department===event.target.value),'','Destination triage queue');return;}if(event.target.matches('[data-ic-person]')){if(page==='new')saveDraft();actor=event.target.value;draft={...drafts[actor]};draftNote='';page='feed';filters={};persist();render();}else updateAudience();}
  root.addEventListener('click',click);root.addEventListener('submit',submit);root.addEventListener('change',change);render();
  return {dispose(){root.removeEventListener('click',click);root.removeEventListener('submit',submit);root.removeEventListener('change',change);container.replaceChildren();}};
}
