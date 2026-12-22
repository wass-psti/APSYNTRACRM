/** CRM Admin role configuration. Proposal tabs stay staged; Native Application Access
 * renders the existing workspace-scoped application assignment workflow.
 */
import {BOARD_MODULES} from './board/services/manifest.js';
import {roleConfigurationIcon} from './role-configuration-visuals.js';
const actions=['view','create','edit','delete','approve','export','administer'];
const x=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const PERMISSION_ACTIONS=Object.freeze(actions);
const summaryCards=(d)=>{
 const roles=d.roles||[],users=d.users||[],proposals=d.proposals||[],boards=d.boards||[];
 return '<section class="stat-grid role-stat-grid role-entrance" aria-label="Role configuration statistics">'+[
  ['Reference / draft roles',roles.length,'roles'],
  ['Workspace users',users.length,'users'],
  ['Accessible boards',boards.length,'boards'],
  ['Pending proposals',proposals.length,'proposals']
 ].map(([label,value,icon])=>'<div class="stat-card role-stat-card role-stat-'+icon+'"><span class="role-stat-icon" aria-hidden="true">'+roleConfigurationIcon(icon)+'</span><div class="stat-label">'+x(label)+'</div><div class="stat-value">'+value+'</div></div>').join('')+'</section>';
};
const tabs=[
 ['roles','Role catalog'],['users','Assignments'],
 ['matrix','Permission matrix'],['application-access','Native Application Access'],
 ['workspace','Workspace access'],['audit','Change history']
];
function sectionTable(headers,body,label='Role configuration records'){
 return '<div class="panel role-table-panel"><div class="table-scroll role-table-scroll" tabindex="0" role="region" aria-label="'+x(label)+', scroll horizontally for more columns"><table class="board-table role-data-table" aria-label="'+x(label)+'"><thead><tr>'+
 headers.map(h=>'<th scope="col">'+x(h)+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div></div>';
}
// Scope search to the table beside it. The shell search also covers other
// panels and would otherwise hide unrelated records in the audit history.
function filters(input, choices, category, count){
 return '<div class="rc-controls">'+
  '<div class="rc-query">'+input+'</div>'+
  '<select id="rc-category" data-aps-select-native aria-label="'+category+'">'+
  choices.map(([value,name])=>'<option value="'+x(value)+'">'+x(name)+'</option>').join('')+'</select>'+
  '<button type="button" class="rc-reset" disabled>Reset</button>'+
  '<output aria-live="polite">'+count+' shown</output></div>';
}
function roles(d){
 const records=d.roles||[];
 let rows=records.map(r=>'<tr data-searchable="'+x((r.roleKey+' '+r.displayName+' '+r.kind+' '+r.state).toLowerCase())+'" data-group="'+(r.kind==='system_reference'?'reference':'custom')+'">'+
 '<td><strong>'+x(r.displayName)+'</strong><div class="muted csp-u020" >'+x(r.roleKey)+'</div></td>'+
 '<td>'+x(String(r.kind||'').replaceAll('_',' '))+'</td><td><span class="status '+(r.state==='reference'?'done':'todo')+'">'+x(r.state)+'</span></td>'+
 '<td>v'+Number(r.revision||1)+'</td><td>'+
 (r.kind==='system_reference'?'Protected default role':
 '<button class="secondary" data-action="role-propose-edit" data-role-key="'+x(r.roleKey)+'">Propose edit</button>')+
 '</td></tr>').join('');
 const crmCatalog='<div class="section-header role-section-header role-entrance"><strong>APSYNTRA CRM platform authorization</strong></div>'+
 '<div class="note role-info-note">The CRM role tier is separate from WatchdogWorkspace identity and from the twelve application and board assignments. An explicitly assigned CRM tier sets the maximum effective permission level, but never grants an application membership, board ownership or unrelated application access.</div>'+
 sectionTable(['CRM role','Ceiling','Central administration'],[
 ['Admin','Maximum CRM operational tier; existing module and board grants remain required','CRM Administrator role management'],
 ['Supervisor','Supervisory/module scope; no board manage through a CRM override','Not delegated by default'],
 ['Employee','Normal operational/module scope; no board manage through a CRM override','Not delegated'],
 ['Viewer','View-only where the domain defines a read role; blocks edit/manage','Not delegated']
 ].map(([role,ceiling,admin])=>'<tr><td><strong>'+x(role)+'</strong></td><td>'+
 x(ceiling)+'</td><td>'+x(admin)+'</td></tr>').join(''),'CRM platform role reference');
 return '<div class="section-header role-section-header role-catalog-heading"><strong>Central role catalog</strong><button class="primary role-proposal-button" data-action="role-propose-create">'+roleConfigurationIcon('plus')+'New role proposal</button></div>'+
 filters('<input type="search" id="search-system-roles" placeholder="Search roles" aria-label="Search roles" autocomplete="off">',[['','All roles'],['reference','Protected defaults'],['custom','Custom roles']],'Filter role type',records.length)+
 sectionTable(['Role','Kind','State','Revision','Actions'],rows||'<tr><td colspan="5">No role definitions</td></tr>','Central role catalog')+
 '<div class="csp-u046 role-catalog-actions" ><button class="secondary role-activation-button" data-action="role-propose-activation">Propose activation / deactivation</button></div>'+
 '<details class="rc-reference"><summary>Compare the four CRM permission tiers</summary>'+
 '<div class="note role-info-note role-hierarchy-note">Default role hierarchy: <strong>Admin → Supervisor → Employee → Viewer</strong>. These are immutable reference definitions. New roles and revisions are staged only; live backend permissions are unchanged.</div>'+
 crmCatalog+'</details>';
}
function assignments(d){
 const users=d.users||[],assignments=d.assignments||[];
 const byUser=new Map();
 for(const a of assignments){const arr=byUser.get(a.userId)||[];arr.push(a);byUser.set(a.userId,arr);}
 const rows=users.map(u=>{
  const roles=byUser.get(u.id)||[];
  const protectedAccount=!!u.bootstrapProtected;
  return '<tr data-searchable="'+x((u.displayName+' '+u.email+' '+u.platformRole+' '+roles.map(r=>r.moduleId+' '+r.role).join(' ')).toLowerCase())+'" data-group="'+(roles.some(r=>r.enabled)?'active':'other')+'"><td><strong>'+
   x(u.displayName||'User')+'</strong><div class="muted csp-u020" >'+x(u.email)+'</div></td>'+
   '<td>'+x(u.platformRole)+'</td><td>'+
   (roles.map(r=>'<span class="status '+(r.enabled?'done':'todo')+'">'+x(r.moduleId)+': '+x(r.role)+'</span>').join(' ')||
    '<span class="muted">No existing module assignment</span>')+
   '</td><td>'+(protectedAccount?'<span class="status done">Protected bootstrap identity</span>':
     '<button class="secondary" data-action="role-propose-assign" data-user-id="'+x(u.id)+'">Stage assignment</button>')+
   '</td></tr>';
 }).join('');
 return '<div class="section-header"><strong>Existing platform and module assignments</strong><span class="muted">Server-sourced, read-only</span></div>'+
 filters('<input type="search" id="search-workspace-members" placeholder="Search members, roles or apps" aria-label="Search members, roles or apps" autocomplete="off">',[['','All members'],['active','With enabled assignments'],['other','No enabled assignments']],'Filter assignments',users.length)+
 sectionTable(['Account','Platform role','Actual module assignments','Proposal'],rows||'<tr><td colspan="4">No members</td></tr>','Workspace member role assignments')+
 '<div class="note">Effective access is still decided by the existing central backend, active workspace and module-specific guards. These records show authoritative stored assignments; pending proposals do not grant access.</div>';
}
const ACTIVE_ROLE_MODULES=BOARD_MODULES.filter(module=>module.key!=='toolbox');
function matrix(d){
 const roleNames=(d.roles||[]).map(r=>r.roleKey).filter(Boolean);
 let rows='';
 for(const module of ACTIVE_ROLE_MODULES){
  const displayName=module.key==='fueltrans'?'FuelTrans Support Portal':module.name;
  rows+='<tr data-searchable="'+x(displayName.toLowerCase())+'"><td><strong>'+x(displayName)+'</strong></td>'+
  actions.map(action=>'<td><button class="secondary" data-action="role-propose-permission" data-module-id="'+x(ROLE_MODULE_OPTIONS.find(m=>m[1]===displayName)?.[0]||module.key)+'" data-capability="'+action+'" aria-label="Stage '+x(action)+' proposal for '+x(displayName)+'; no live permission change" title="Stage a proposal; no live change"><span class="rc-stage">Stage</span><span class="rc-action">'+x(action)+'</span></button></td>').join('')+'</tr>';
 }
 return '<div class="section-header"><strong>Module permission matrix</strong><span class="muted">'+ACTIVE_ROLE_MODULES.length+' modules × 7 capabilities</span></div>'+
 '<div class="note">All matrix entries are proposal controls, <strong>not effective grants</strong>. Module-specific roles remain mapped to the existing authorization system. Approval and activation are disabled until separately authorized.</div>'+
 filters('<input type="search" id="filter-role-permission-modules" placeholder="Filter application modules" aria-label="Filter application modules" autocomplete="off">',[['','All capabilities'],...actions.map(key=>[key,key[0].toUpperCase()+key.slice(1)])],'Focus on a capability',ACTIVE_ROLE_MODULES.length)+
 sectionTable(['Module',...actions],rows,'Module permission proposal matrix')+
 '<p class="muted csp-u027" >Available role keys: '+x(roleNames.join(', '))+'</p>';
}
function workspaces(d){
 const boardCount=(d.boards||[]).length;
 return '<div class="panel"><div class="panel-header"><h3>Workspace policy configuration</h3></div><div class="panel-body">'+
 '<div class="settings-detail"><label>Current verified workspace</label><strong>'+x(d.workspaceId)+'</strong></div>'+
 '<div class="settings-detail"><label>Active boards</label><strong>'+boardCount+'</strong></div>'+
 '<div class="settings-detail"><label>Enforcement</label><strong>Existing Supabase workspace membership and board access</strong></div>'+
 '<div class="note">Workspace restrictions must be checked by the server. Draft restrictions cannot broaden an account’s existing permissions.</div>'+
 '<button class="secondary" data-action="role-propose-workspace">Stage workspace restriction</button>'+
 '</div></div>';
}
function audit(d){
 const changes=d.proposals||[],events=d.audit||[];
 const requests=changes.map(p=>'<tr data-searchable="'+x((p.operation+' '+p.status+' '+p.id+' '+p.createdAt).toLowerCase())+'" data-group="'+x(p.status)+'">'+
 '<td>'+x(p.operation)+'</td><td>'+x(p.status)+'</td><td>'+x(p.createdAt)+'</td>'+
 '<td><code>'+x(String(p.id).slice(0,8))+'</code></td></tr>').join('');
 const history=events.map(a=>'<tr><td>'+x(a.event)+'</td><td>'+x(a.detail?.operation)+'</td><td>'+x(a.recordedAt)+'</td></tr>').join('');
 return '<div class="section-header"><strong>Immutable change history</strong><span class="muted">Last 150 entries</span></div>'+
 '<div class="note">Every staged proposal produces a server-side append-only event. Updates and deletes to audit rows are blocked; audit records are not proof of approval or effective enforcement.</div>'+
 filters('<input type="search" id="search-role-proposals" placeholder="Search proposals or request ID" aria-label="Search proposals or request ID" autocomplete="off">',[['','All statuses'],...Array.from(new Set(changes.map(p=>p.status).filter(Boolean)),value=>[value,value])],'Filter proposal status',changes.length)+
 sectionTable(['Requested operation','Status','Created','Request ID'],requests||'<tr><td colspan="4">No changes requested</td></tr>','Staged role change proposals')+
 '<div class="section-header csp-u050" ><strong>Audit events</strong></div>'+
 sectionTable(['Event','Operation','Recorded'],history||'<tr><td colspan="3">No events recorded</td></tr>','Append-only role audit history');
}
export function renderRoleConfiguration({verified=false,loading=false,data=null,tab='roles',error='',nativeApplicationAccess=''}={}){
 if(!verified)return '<div class="access-denied"><div class="denied-panel"><h1>Access unavailable</h1><p>This module requires verified CRM Administrator authority in the active workspace.</p></div></div>';
 let html='<div class="aps-role-configuration"><section class="page-head role-config-hero role-entrance" aria-labelledby="role-config-title"><div class="role-hero-copy"><span class="rc-emblem">'+roleConfigurationIcon('shield')+'</span><div>'+
 '<h1 id="role-config-title">Role Configuration</h1><p>Review workspace roles and manage application assignments.</p></div></div>'+
 '<button class="secondary role-refresh-button" data-action="role-refresh"'+(loading?' disabled':'')+'>'+roleConfigurationIcon('refresh')+'<span>'+(loading?'Refreshing…':'Refresh verified data')+'</span></button></section>'+
 '<div class="note security-note role-staged-note role-entrance"><details><summary><strong>Role proposals: STAGED ONLY</strong> · How access works</summary><p>Role catalog, permission matrix and workspace policy proposals do not change live access. Native Application Access uses the existing application assignment services, individual and bulk configuration, and persisted assignment readback. Board Access remains in its existing Teams module.</p></details></div>';
 if(error)html+='<div class="error-banner" role="alert">'+x(error)+'</div>';
 if(loading)html+='<p class="muted role-loading-state" role="status" aria-live="polite">Loading verified workspace configuration…</p>';
 if(!data)return html+'</div>';
 html+=summaryCards(data);
 const tabIcons={roles:'shield',users:'users',matrix:'matrix','application-access':'apps',workspace:'workspace',audit:'history'};
 html+='<div class="role-config-layout"><nav class="role-config-tabs role-entrance" aria-label="Role configuration sections">'+
  tabs.map(([key,label])=>'<button type="button" class="'+(tab===key?'primary':'secondary')+' role-tab-button" data-action="role-tab" data-tab="'+key+'" aria-pressed="'+(tab===key?'true':'false')+'"'+(tab===key?' aria-current="page"':'')+'>'+
   '<span class="role-tab-icon" aria-hidden="true">'+roleConfigurationIcon(tabIcons[key])+'</span><span class="role-tab-label">'+x(label)+'</span>'+
   '</button>').join('')+'</nav>';
 const sections={
  roles:['Role catalog','Review central reference roles and prepare controlled proposals.'],
  users:['Assignments','Inspect existing workspace memberships and stage proposed assignments.'],
  matrix:['Permission matrix','Review module capabilities without changing effective grants.'],
  'application-access':['Native Application Access','Configure individual and bulk application assignments for workspace members.'],
  workspace:['Workspace access','Inspect signed workspace policy and stage proposed restrictions.'],
  audit:['Change history','Review staged proposals and append-only audit events.']
 };
 const [heading,description]=sections[tab]||sections.roles;
 html+='<section class="role-content-workspace" aria-labelledby="role-content-heading">'+
  '<header class="role-content-heading"><div>'+
  '<h2 id="role-content-heading">'+x(heading)+'</h2>'+
  '<p>'+x(description)+'</p></div>'+
  '<span class="role-content-mode" aria-label="'+(tab==='application-access'?'Live application access mode':'Proposal-only mode')+'">'+(tab==='application-access'?'Live assignments':'Proposal-only')+'</span></header>'+
  '<div class="role-content-body">';
 html+=tab==='roles'?roles(data):tab==='users'?assignments(data):
 tab==='matrix'?matrix(data):tab==='application-access'?nativeApplicationAccess:
 tab==='workspace'?workspaces(data):audit(data);
 return html+'</div></section></div></div>';
}
export const ROLE_MODULE_OPTIONS=ACTIVE_ROLE_MODULES.map(m=>[{
 fueltrans:'fueltrans',tools:'tool-traceability',toolbox:'toolbox-issues',frt:'fund-released-tracker',
 fueltrack:'fueltrack-plus',tradelink:'tradelink',timetracker:'time-tracker',orders:'order-intake',
 evaluation:'employee-eval',charter:'charter-navigator',aims:'aps-aims',materials:'material-request-hub'
}[m.key],m.key==='fueltrans'?'FuelTrans Support Portal':m.name]);
