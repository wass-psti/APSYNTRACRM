import {lucideMarkup} from '../lucide-icons.js';
import {liveTickets, analyticsMetrics, responseMetrics} from './analytics-audit01.js';
import {projectActivity} from './activity-audit30.js';

const groups = {
 Core: [
  ['Overview','layout-dashboard','overview'], ['Ticket Database','clipboard-list','tickets'],
  ['User Management','users','users'], ['Personnel Directory','user','memberships'],
  ['Client Management','building-2','memberships']
 ],
 Security: [
  ['Roles & Permissions','shield-check','users'], ['Activity Logs','activity','audit'],
  ['Audit Trail','clipboard-check','audit'], ['Compliance Center','square-check','compliance']
 ],
 Operations: [
  ['Performance Metrics','chart-no-axes-column','reports'], ['Automation & Workflows','zap','workflow'],
  ['Notification Rules','bell','rules'], ['Analytics & Reporting','chart-no-axes-column','reports'],
  ['Report Templates','file-text','templates'], ['Communication','message-square','communication']
 ],
 System: [
  ['Integrations','link','integrations'], ['System Configuration','settings','configuration'],
  ['Data Management','archive','recovery'], ['System Health','activity','health'], ['Logo Files','paperclip','logo-files']
 ]
};
const panels = {
 compliance:['Review the audit trail, active sessions and access assignments.', 'Activity Logs','Sessions','Roles & Permissions'],
 workflow:['Review the ticket queue and shift handovers. Ticket assignment and escalation controls are available on eligible tickets.', 'Ticket Database',['Shift Handover','handover']],
 rules:['New tickets alert active L1, L2, System Admin and Call Center Specialist accounts through the CRM bell. Each recipient has a separate read receipt. Delivery rules are managed in the database.', 'Roles & Permissions'],
 templates:['Open Analytics & Audit for available reports and exports. Custom templates are unavailable.', 'Analytics & Reporting'],
 communication:['Coordinate the next support shift through the handover roster.', ['Shift Handover','handover']],
 integrations:['FuelTrans uses the signed CRM session and Supabase. Check the latest connection result in System Health.', 'System Health'],
 configuration:['Manage user access and client memberships here. The toolbar controls automatic refresh.', 'Roles & Permissions','Client Management']
};
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round">${lucideMarkup(name)}</svg>`;
const day = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila'});
function age(at,now) {
 const minutes=Math.floor((now-Date.parse(at))/60000);
 return !Number.isFinite(minutes)?'':minutes<1?'just now':minutes<60?minutes+'m ago':minutes<1440?Math.floor(minutes/60)+'h ago':Math.floor(minutes/1440)+'d ago';
}

export function administration({h,base,logo,members,records,events,elapsed,now=Date.now(),allowRoute}) {
 const tickets=liveTickets(records,now), metrics=analyticsMetrics(tickets);
 const response=responseMetrics(tickets).avgResponse, resolution=metrics.avgResolution;
 const closed=tickets.filter(t=>t.closed!==null&&day.format(t.closed)===day.format(now)).length;
 const active=members.filter(m=>m.enabled&&m.status==='active').length;
 const byId=new Map(tickets.map(t=>[t.id,t]));
 const names=new Map(members.map(m=>[m.user_id.toLowerCase(),m.display_name]));
 const actions=projectActivity(events,{names}).slice(0,10);
 const available=records!==null, healthy=available&&events!==null;
 const all=[...Object.values(groups).flat(),['Sessions','clock','sessions']];
 function control(entry){
  const [label,symbol,key]=typeof entry==='string'?all.find(([name])=>name===entry):
    entry.length===2?[entry[0],'arrow-right',entry[1]]:entry;
  const body=icon(symbol)+label;
  if(panels[key]||['overview','health','recovery'].includes(key))
   return `<button type="button" class="secondary" data-admin-section="${key}" aria-pressed="${key==='overview'}">${body}</button>`;
  return allowRoute(key)?`<a href="${base}/${key}">${body}</a>`:'';
 }
 const heading=(name,symbol)=>`<h2>${icon(symbol)}${name}</h2>`;
 const cards=[
  ['Total Tickets',metrics.total,closed+' closed today','file-text'],
  ['Open Tickets',metrics.open,'Requires attention','clock'],
  ['MTTR',resolution===null?'—':+(resolution/3600000).toFixed(2)+'h',resolution===null?'No measured resolutions':Math.round(resolution/60000)+' min avg resolution','activity'],
  ['Avg 1st Response',response===null?'—':Math.round(response/60000)+'m','L1 review duration','zap']
 ];
 const activity=actions.map(a=>{
  const t=byId.get(a.ticketId), title=a.eventType==='ticket.created'?'Ticket Opened':a.event;
  const badge=a.ticketId?`<a href="${base}/ticket/${encodeURIComponent(a.ticketId)}">${h(t?.number||a.ticketId)}</a>`:'';
  const detail=t?`${h(t.client)} · ${h(t.systemType)} · <b data-priority="${h(t.priority)}">${h(t.priority)}</b>` : h(a.subject||a.action);
  return `<li>${icon(a.eventType==='ticket.created'?'file-text':'circle-check')}<div>${h(title)} ${badge}<small>${detail} · ${h(a.actor)}</small></div><time title="${h(a.occurredAt)}">${age(a.occurredAt,now)}</time></li>`;
 }).join('');
 return `<div class="ft-admin39">
  <header><img src="${h(logo)}" width="36" height="36" alt=""><div><h1>Administration</h1><small>System management and configuration for Fueltrans Support Operations</small></div></header>
  <nav aria-label="Administration">${Object.entries(groups).map(([title,entries])=>`<div><strong>${title}</strong>${entries.map(control).join('')}</div>`).join('')}</nav>
  ${Object.entries(panels).map(([key,[description,...links]])=>`<section hidden data-admin-panel="${key}"><h2>${all.find(a=>a[2]===key)[0]}</h2><p>${description}</p>${links.map(control).join('')}</section>`).join('')}
  <section class="status" data-admin-health data-ok="${healthy}">${icon(healthy?'circle-check':'triangle-alert')}<div>System Status: <strong>${healthy?'Connected':'Performance Degraded'}</strong><small>API Response Time: ${elapsed}ms · Uptime: unavailable</small></div><button class="secondary" type="button" data-admin-refresh>${icon('refresh-cw')}Refresh</button></section>
  <div class="metrics">${cards.map(([label,value,note,symbol])=>`<section><div><small>${label}</small><strong>${available?value:'—'}</strong><small>${available?note:'Ticket metrics unavailable'}</small></div>${icon(symbol)}</section>`).join('')}</div>
  <div class="facts"><section>${heading('User Statistics','users')}<div>Total Users<strong>${members.length}</strong></div><div>Active Users<strong>${active}</strong></div></section>
  <section>${heading('System Information','clipboard-list')}<div>API Status<span>${healthy?'Connected':'Partial'}</span></div><div>Last Sync<span>${h(new Date(now).toLocaleTimeString())}</span></div></section></div>
  <section class="recent"><div><a href="${base}/audit">View All ${icon('arrow-right')}</a>${heading('Recent Activity','activity')}<small>Last 10 administrative actions across the system</small></div>
  <ol>${activity||`<li>${events===null?'Activity unavailable':'No recent activity'}</li>`}</ol></section>
  <section>${heading('Quick Actions','zap')}${['Ticket Database','User Management','Sessions','Audit Trail','Data Management'].map(control).join('')}</section>
 </div>`;
}

export function bindAdministration(root, refresh) {
 const admin=root.querySelector('.ft-admin39');
 admin.querySelector('[data-admin-refresh]').onclick=refresh;
 admin.onclick=event=>{
  const button=event.target.closest('[data-admin-section]');
  if(!button)return;
  const key=button.dataset.adminSection;
  for(const tab of admin.querySelectorAll('nav button'))tab.setAttribute('aria-pressed',String(tab.dataset.adminSection===key));
  for(const panel of admin.querySelectorAll('[data-admin-panel]'))panel.hidden=panel.dataset.adminPanel!==key;
  const target=key==='recovery'?root.querySelector('#restore-ticket23'):key==='health'?admin.querySelector('[data-admin-health]'):key==='overview'?admin:admin.querySelector('[data-admin-panel="'+key+'"]');
  target.tabIndex=-1;
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'nearest'});
 };
}
