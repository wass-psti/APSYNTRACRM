/** Read-only projection of existing signed Work Management events. */
import {boardActivityXlsx} from './activity-export.js';
import {validUuid} from '../../data.js';
import {verifiedBoardAvatarPath} from '../collaboration/people.js';
import {avatarImageMarkup} from '../../profile-avatar.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const MAX_EVENTS=200;
const activityText=v=>typeof v==='string'?v.slice(0,200):'';
export const BOARD_ACTIVITY_PAGE_SIZE=25;
export function normalizeBoardActivity(events){
 if(!Array.isArray(events))return [];
 const seen=new Set();
 return events.slice(0,MAX_EVENTS).filter(row=>{
  if(!row||typeof row!=='object'||!Number.isSafeInteger(Number(row.id)))return false;
  const key=String(row.id);
  if(seen.has(key))return false;
  seen.add(key);return true;
 }).map(row=>({
  id:Number(row.id),
  eventType:String(row.event_type||'Board activity').slice(0,120),
  message:String(row.message||'').slice(0,2000),
  actorName:String(row.actor_name||row.actor_email||'Recorded user').slice(0,160),
  actorId:String(row.actor_id||'').slice(0,64),
  entityType:String(row.entity_type||'').slice(0,120),
  entityId:String(row.entity_id||'').slice(0,120),
  subject:activityText(row.payload?.title|| (row.entity_type==='column'?row.payload?.name:'')),
  group:activityText(row.payload?.group_id||(row.entity_type==='group'?row.entity_id:'')),
  groupName:activityText(row.payload?.group_name||(row.entity_type==='group'?row.payload?.title:'')),
  column:activityText(row.payload?.column_name||(row.entity_type==='column'?row.payload?.name:'')),
  createdAt:typeof row.created_at==='string'&&Number.isFinite(Date.parse(row.created_at))?
    row.created_at:'',
 })).sort((a,b)=>b.id-a.id);
}
export function activityTimeMatches(row,range,now=new Date()){
 if(!range||range==='all')return true;
 const d=new Date(row.createdAt);if(!Number.isFinite(d.getTime()))return false;
 const day=new Date(now.getFullYear(),now.getMonth(),now.getDate());
 const week=new Date(day);week.setDate(day.getDate()-((day.getDay()+6)%7));
 const month=new Date(now.getFullYear(),now.getMonth(),1),year=new Date(now.getFullYear(),0,1);
 const start={today:day,week,month,year}[range];
 return range==='earlier'?d<year:!!start&&d>=start&&d<=now;
}
const updateEvent=row=>/^item\.update_(added|deleted)$/.test(row.eventType);
export function filterBoardActivity(events,{search='',type='all',actor='all',time='all',group='all',column='all',tab='activity',now=new Date()}={}){
 const query=String(search).trim().toLocaleLowerCase().slice(0,160);
 return events.filter(row=>{
  if(type!=='all'&&row.eventType!==type)return false;
  if(actor!=='all'&&row.actorId!==actor)return false;
  if(!activityTimeMatches(row,time,now)||(group!=='all'&&row.group!==group)||(column!=='all'&&row.column!==column)||(tab==='updates'&&!updateEvent(row)))return false;
  return !query||[row.eventType,row.message,row.actorName,row.entityId,row.subject,row.groupName,row.column].some(
   x=>String(x||'').toLocaleLowerCase().includes(query));
 });
}
export function pageBoardActivity(rows,page=0,pageSize=BOARD_ACTIVITY_PAGE_SIZE){
 const size=Math.min(50,Math.max(1,Math.floor(pageSize)||BOARD_ACTIVITY_PAGE_SIZE));
 const pages=Math.max(1,Math.ceil(rows.length/size));
 const current=Math.min(pages-1,Math.max(0,Math.floor(page)||0));
 return {rows:rows.slice(current*size,(current+1)*size),page:current,pages,total:rows.length};
}
/** No broad profile directory reads. Reuse exact-user avatar paths already
 * available from the signed board or the authenticated user's own profile.
 */
export function renderBoardActivityActorAvatar(actorId,actorName,avatarPaths=null){
 const id=typeof actorId==='string'&&validUuid(actorId)?actorId:null;
 const source=id&&avatarPaths instanceof Map?avatarPaths.get(id):null;
 const path=id?verifiedBoardAvatarPath(source,id):null;
 const name=String(actorName||'Recorded user').trim();
 const letters=name.split(/\s+/).filter(Boolean).slice(0,2).map(part=>part[0]).join('').toLocaleUpperCase().slice(0,4)||'?';
 return '<span class="board-activity-actor-avatar" aria-hidden="true">'+
  avatarImageMarkup(letters,{path,userId:path?id:null})+'</span>';
}

const paths={clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',person:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="9" r="3"/><path d="M6 19a6 6 0 0 1 12 0"/>',refresh:'<path fill="currentColor" stroke="none" d="M19 3v3a9 9 0 0 0-15 6h3a6 6 0 0 1 10-4l-3 3h8V3zm-14 18v-3a9 9 0 0 0 15-6h-3a6 6 0 0 1-10 4l3-3H2v8z"/>',excel:'<g stroke-width="1.25"><path d="M3 5 12 3v18l-9-2zM12 5h9v14h-9M15 8h3m-3 4h3m-3 4h3M5.5 9l4 6m0-6-4 6"/></g>',help:'<circle cx="12" cy="12" r="9"/><path d="M9.4 9a2.7 2.7 0 1 1 4.3 2.2c-1.2.9-1.7 1.3-1.7 2.8"/><circle cx="12" cy="17.2" r=".8" fill="currentColor" stroke="none"/>',chevron:'<path d="m6 9 6 6 6-6"/>',plus:'<circle cx="12" cy="12" r="9"/><path d="M8 12h8m-4-4v8"/>',trash:'<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',edit:'<path d="m15 4 5 5M4 16 16 4a3 3 0 0 1 4 4L8 20l-5 1z"/>',activity:'<path d="m3 17 6-7 4 4 7-9"/>'};
const icon=(name,size=16)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
const actionIcon=t=>/deleted|removed/.test(t)?'trash':/created|added/.test(t)?'plus':/updated|renamed/.test(t)?'edit':'activity';
export function activityRelativeTime(value,now=Date.now()){
 const stamp=Date.parse(value);if(!Number.isFinite(stamp))return '—';
 const mins=Math.max(0,Math.floor((now-stamp)/60000));
 if(mins<1)return 'Now';if(mins<60)return mins+'m';if(mins<1440)return Math.floor(mins/60)+'h';if(mins<43200)return Math.floor(mins/1440)+'d';if(mins<525600)return Math.floor(mins/43200)+'mo';return Math.floor(mins/525600)+'y';
}
const fullTime=v=>v?new Date(v).toLocaleString('en-PH',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}):'Time unavailable';
const actionLabel=t=>t.replace(/[._]/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const tip=(text,cls='')=>`<span class="mb-activity-truncate ${cls}" data-mb-activity-tip="${esc(text)}" data-tip-clipped tabindex="0">${esc(text)}</span>`;
const filterButton=(kind,value,label,count,selected)=>`<button type="button" data-mb-activity-filter="${kind}" data-value="${esc(value)}" aria-pressed="${selected===value}" data-mb-activity-tip="${esc(label)}"><span>${esc(label)}</span>${count==null?'':`<small>${count}</small>`}</button>`;
const counts=(rows,key,label)=>[...rows.reduce((m,r)=>{const v=r[key];if(v){const old=m.get(v);m.set(v,{value:v,label:label(r),count:(old?.count||0)+1});}return m;},new Map()).values()].sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label));
export function renderBoardActivityResults(events,{search='',type='all',actor='all',time='all',group='all',column='all',tab='activity',page=0,limit=100,busy=false,error='',avatarPaths=null,openMenu='',searchOpen=false,groupNames=null}={}){
 const rows=filterBoardActivity(events,{search,type,actor,time,group,column,tab});
 const pageInfo=pageBoardActivity(rows,page);
 // The signed board snapshot defines the current group list, including empty
 // groups. Audit events only supply counts; historical titles cannot replace
 // current board titles. Never infer an event's group from its message.
 const groupCounts=new Map(counts(events,'group',r=>r.groupName||r.group).map(x=>[x.value,x.count]));
 const groupOptions=groupNames instanceof Map
  ? [...groupNames].filter(([id])=>typeof id==='string'&&id&&id!=='all').map(([id,name])=>({value:id,label:String(name||id),count:groupCounts.get(id)||0}))
  : counts(events,'group',r=>r.groupName||r.group);
 const columnOptions=counts(events,'column',r=>r.column);
 const actors=[...new Map(events.filter(x=>x.actorId).map(x=>[x.actorId,x])).values()].sort((a,b)=>a.actorName.localeCompare(b.actorName));
 const facet=(name,label,options,selected)=>`<div class="mb-activity-facet"><h4>${label}</h4>${options.map(x=>filterButton(name,x.value,x.label,x.count,selected)).join('')}${options.length?'':'<small>No recorded values</small>'}</div>`;
 const active=time!=='all'||group!=='all'||column!=='all'||type!=='all';
 const tabs=`<div class="mb-activity-tabs" role="group" aria-label="Log views"><button type="button" data-mb-activity-tab="activity" aria-pressed="${tab==='activity'}">Activity</button><button type="button" data-mb-activity-tab="last-viewed" aria-pressed="${tab==='last-viewed'}">Last viewed</button><button type="button" data-mb-activity-tab="updates" aria-pressed="${tab==='updates'}">Updates</button></div>`;
 if(tab==='last-viewed')return {html:tabs+`<section class="mb-activity-viewed" aria-label="Last viewed"><div class="mb-viewed-columns"><span>Name</span><span>Last viewed</span></div><p class="mb-viewed-unavailable" role="status">Viewing history is not available yet. APSYNTRA does not currently provide board-view timestamps through this activity API.</p></section>`,page:0,total:0,pages:1};
 if(tab==='updates'){
  // The signed board audit feed contains update actions, not update bodies.
  // Activity-tab filters must not suppress the independent Updates view.
  const updates=events.filter(updateEvent);
  const notice=error?`<p class="board-activity-error" role="alert">${esc(error)}</p>`:'';
  const content=updates.length?`<section class="mb-activity-updates" aria-label="Recorded update activity"><p class="mb-updates-note">Recorded update activity · message bodies and attachments are not available through this feed.</p>${updates.map(row=>`<article class="mb-update-entry"><div class="mb-update-avatar" data-mb-activity-tip="${esc(row.actorName)}" tabindex="0">${renderBoardActivityActorAvatar(row.actorId,row.actorName,avatarPaths)}</div><div><div class="mb-update-head"><strong>${esc(row.actorName)}</strong><time datetime="${esc(row.createdAt)}" data-mb-activity-tip="${esc(fullTime(row.createdAt))}" tabindex="0">${esc(activityRelativeTime(row.createdAt))}</time></div><p>${esc(row.eventType==='item.update_deleted'?'Update deleted':'Update posted')}${row.subject?' · '+esc(row.subject):''}</p></div></article>`).join('')}</section>`:`<section class="mb-updates-empty" role="status"><svg width="116" height="116" viewBox="0 0 116 116" fill="none" aria-hidden="true"><rect x="18" y="4" width="94" height="46" rx="6" fill="#cbdcfc"/><path d="M93 47h11v14z" fill="#cbdcfc"/><path d="M28 23h24m-24 9h30" stroke="#425477" stroke-width="2" stroke-linecap="round"/><rect x="70" y="12" width="34" height="30" rx="3" fill="white"/><path d="m74 37 9-12 6 7 5-4 7 9z" fill="#bacdf5"/><circle cx="96" cy="19" r="3" fill="#bacdf5"/><rect x="1" y="60" width="67" height="56" rx="6" fill="#6761f5"/><path d="M12 76h40m-40 8h29m-29 8h18" stroke="#c8c6ff" stroke-width="1.5" stroke-linecap="round"/><circle cx="51" cy="100" r="9" fill="#ffcc26"/><path d="M47 100q4 5 8 0" stroke="#5e4914" stroke-linecap="round"/></svg><h3>No updates found</h3><p>Share progress, mention a teammate,<br>or upload a file to get things moving</p><small>No update events in the retrieved activity records.</small></section>`;
  return {html:tabs+notice+content,page:0,total:updates.length,pages:1};
 }
 const html=tabs+`
 <div class="board-activity-controls mb-activity-toolbar">
 <details class="mb-activity-menu" id="board-activity-type" data-mb-activity-menu="filter" ${openMenu==='filter'?'open':''}><summary class="mb-activity-filter-trigger" aria-label="Filter log">Filter log${active?' •':''}${icon('chevron',14)}</summary><div class="mb-activity-pop mb-activity-filters"><header>Filter log <small>Showing ${rows.length} activities</small></header><div class="mb-activity-facets">${facet('time','Time',[['today','Today'],['week','This Week'],['month','This Month'],['year','This Year'],['earlier','Earlier']].map(([value,label])=>({value,label,count:events.filter(r=>activityTimeMatches(r,value)).length})),time)}${facet('group','Group',groupOptions,group)}${facet('column','Column',columnOptions,column)}</div></div></details>
 <label data-aps-search-native class="mb-activity-search ${searchOpen||search?'is-expanded':''}">${icon('search')}<input type="search" id="board-activity-search" placeholder="${searchOpen||search?'Search this board':'Search'}" maxlength="160" value="${esc(search)}" aria-label="Search activity"></label>
 <details class="mb-activity-menu" id="board-activity-actor" data-mb-activity-menu="person" ${openMenu==='person'?'open':''}><summary data-mb-activity-tip="Filter board by person" ${actor!=='all'?'class="is-active"':''}>${icon('person')}Person</summary><div class="mb-activity-pop mb-activity-people"><header>Filter this board by person <button type="button" class="mb-activity-person-help" data-mb-activity-tip="See activities recorded by a specific person on this board" aria-label="About filtering by person">${icon('help',14)}</button></header><div class="mb-activity-person-list" aria-label="Select a person; select again to clear">${actors.map(r=>`<button type="button" data-mb-activity-filter="actor" data-value="${esc(r.actorId)}" aria-pressed="${actor===r.actorId}" aria-label="${esc(r.actorName)}" data-mb-activity-tip="${esc(r.actorName)}">${renderBoardActivityActorAvatar(r.actorId,r.actorName,avatarPaths)}</button>`).join('')||'<span class="mb-activity-no-people">No recorded people</span>'}</div></div></details>
 <span class="mb-activity-spacer"></span><button type="button" data-board-history-action="refresh" data-mb-activity-tip="Refresh" aria-label="Refresh" ${busy?'disabled':''}>${icon('refresh')}</button><button type="button" data-mb-activity-export data-mb-activity-tip="Export to Excel" aria-label="Export to Excel" ${busy||!rows.length?'disabled':''}>${icon('excel')}</button></div>
 ${error?`<p class="board-activity-error" role="alert">${esc(error)}</p>`:''}<p class="board-activity-count" role="status">${pageInfo.total} matching events from the latest ${events.length} authorized records</p>
 <div class="board-history-list mb-activity-list">${pageInfo.rows.map(row=>`<article class="board-history-entry board-activity-event mb-activity-row"><time datetime="${esc(row.createdAt)}" data-mb-activity-tip="${esc(fullTime(row.createdAt))}" tabindex="0">${icon('clock',14)}${activityRelativeTime(row.createdAt)}</time><div class="mb-activity-subject"><span class="mb-activity-avatar-tip" data-mb-activity-tip="${esc(row.actorName)}" tabindex="0" aria-label="${esc(row.actorName)}">${renderBoardActivityActorAvatar(row.actorId,row.actorName,avatarPaths)}</span>${tip(row.subject||row.actorName)}</div><div class="mb-activity-action">${icon(actionIcon(row.eventType),15)}${tip(actionLabel(row.eventType))}</div><div class="mb-activity-details">${tip(row.message||row.column||row.entityType||'—')}</div></article>`).join('')||'<p class="board-activity-empty">No events match these filters.</p>'}</div>
 <nav class="board-activity-pagination" aria-label="Board activity pages"><button type="button" data-board-history-action="previous" ${pageInfo.page===0?'disabled':''}>Previous</button><span>Page ${pageInfo.page+1} of ${pageInfo.pages}</span><button type="button" data-board-history-action="next" ${pageInfo.page>=pageInfo.pages-1?'disabled':''}>Next</button></nav>
 ${limit<MAX_EVENTS&&events.length>=limit?`<button type="button" class="secondary mb-activity-more" data-board-history-action="more" ${busy?'disabled':''}>Retrieve up to ${MAX_EVENTS} recent events</button>`:events.length>=MAX_EVENTS?'<p class="muted mb-activity-more">Only the latest 200 events are available through the existing server API.</p>':''}`;
 return {html,page:pageInfo.page,total:pageInfo.total,pages:pageInfo.pages};
}
export function installBoardActivityInteractions(modal,{getState,authorized,redraw}){
 const doc=modal.ownerDocument,win=doc.defaultView;
 const tooltip=doc.createElement('div');tooltip.className='mb-activity-tooltip';tooltip.setAttribute('role','tooltip');tooltip.hidden=true;modal.append(tooltip);
 let target=null;
 const hide=()=>{tooltip.hidden=true;target=null;};
 const show=el=>{if(!el||!modal.contains(el)||!authorized(getState()))return;if(el.hasAttribute('data-tip-clipped')&&el.scrollWidth<=el.clientWidth+1)return;target=el;tooltip.textContent=el.dataset.mbActivityTip;tooltip.classList.toggle('is-person-help',el.classList.contains('mb-activity-person-help'));tooltip.hidden=false;tooltip.classList.remove('is-above','is-below');const r=el.getBoundingClientRect(),w=tooltip.offsetWidth,h=tooltip.offsetHeight;const center=r.left+r.width/2;const left=Math.max(8,Math.min(center-w/2,win.innerWidth-w-8));tooltip.style.left=left+'px';tooltip.style.setProperty('--mb-tooltip-arrow-x',Math.max(8,Math.min(w-8,center-left))+'px');const placeAbove=r.top>=h+14;tooltip.classList.add(placeAbove?'is-above':'is-below');tooltip.style.top=(placeAbove?r.top-h-8:Math.min(r.bottom+8,win.innerHeight-h-8))+'px';};
 modal.addEventListener('pointerover',e=>{const el=e.target.closest?.('[data-mb-activity-tip]');if(el!==target){hide();show(el);}});
 modal.addEventListener('pointerout',e=>{if(target&&!(e.relatedTarget instanceof win.Node&&target.contains(e.relatedTarget)))hide();});
 modal.addEventListener('focusin',e=>{const el=e.target.closest?.('[data-mb-activity-tip]');if(el)show(el);if(e.target.id==='board-activity-search'){const s=getState();if(s)s.searchOpen=true;e.target.placeholder='Search this board';e.target.parentElement.classList.add('is-expanded');}});
 modal.addEventListener('focusout',e=>{hide();if(e.target.id==='board-activity-search'&&!e.target.value){const s=getState();if(s)s.searchOpen=false;e.target.placeholder='Search';e.target.parentElement.classList.remove('is-expanded');}});
 modal.addEventListener('scroll',hide,true);
 modal.addEventListener('toggle',e=>{const menu=e.target;if(!menu.matches?.('[data-mb-activity-menu]')||!menu.open||!modal.contains(menu))return;for(const other of modal.querySelectorAll('[data-mb-activity-menu]'))if(other!==menu)other.open=false;const pop=menu.querySelector('.mb-activity-pop');if(pop){pop.style.left='0';pop.style.right='auto';const r=pop.getBoundingClientRect();const shift=Math.max(8-r.left,Math.min(0,win.innerWidth-8-r.right));pop.style.left=shift+'px';}},true);
 modal.addEventListener('click',e=>{hide();const s=getState();if(!authorized(s)||s.busy)return;const filter=e.target.closest?.('[data-mb-activity-filter]'),tab=e.target.closest?.('[data-mb-activity-tab]');if(filter){const kind=filter.dataset.mbActivityFilter;if(!['time','group','column','type','actor'].includes(kind))return;const next=filter.dataset.value;s[kind]=s[kind]===next?'all':next;s.page=0;redraw();return;}if(tab){const next=tab.dataset.mbActivityTab;if(!['activity','last-viewed','updates'].includes(next))return;s.tab=next;s.page=0;const suffix=modal.querySelector('.modal-head h2 > span');if(suffix)suffix.textContent=next==='activity'?'Log':next==='updates'?'Updates':'';redraw();return;}if(e.target.closest?.('[data-mb-activity-export]')){const blob=new Blob([boardActivityXlsx(filterBoardActivity(s.rows||[],s))],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});const url=win.URL.createObjectURL(blob);const a=doc.createElement('a');a.href=url;a.download='board-activity.xlsx';a.click();win.setTimeout(()=>win.URL.revokeObjectURL(url),1000);return;}if(!e.target.closest?.('[data-mb-activity-menu]'))for(const menu of modal.querySelectorAll('[data-mb-activity-menu]'))menu.open=false;});
 modal.addEventListener('keydown',e=>{if(e.key==='Escape'){const open=modal.querySelector('[data-mb-activity-menu][open]');if(open){open.open=false;open.querySelector('summary')?.focus();e.stopPropagation();}hide();}},true);
}
export function boardItemSummary(item,{groupTitle='Ungrouped',restricted=false}={}){
 if(!item||typeof item!=='object')return '';
 const cells=[
  ['Status',item.status||'Not set'],
  ['Group',groupTitle],
  ...(restricted?[]:[['Assigned user',item.assignee_id||'Unassigned'],
   ['Due date',item.due_date||'Not set']])
 ];
 return '<dl class="board-item-summary">'+cells.map(([label,value])=>
  '<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl>'+
  (!restricted&&item.notes?'<section class="board-item-notes"><h3>Notes</h3><p>'+esc(item.notes)+'</p></section>':'');
}
