/** CP-WS-APP-ROLES-05: app roles for every app, set in Manage workspace -> Teams.
 *
 * Pure helpers only. The signed snapshot (apsyntra_role_user_management_snapshot
 * and its companions), the per-application planners and the verified writers
 * stay authoritative; this module lists the applications and draws the
 * read-only "who has what" overview from that snapshot.
 */
import {MODULE_ROLE_OPTIONS,moduleRoleDisplayLabel} from './user-role-management.js?v=cp-native-access-split-02d-cp-frt-role-01a1-local-config-01';
import {hasSeparatedNativeAccess,nativeRoleModuleForApplication} from './native-access-policy.js?v=cp-native-access-split-02d';
import {applicationsForWorkspace,isAuxiliaryAccessApplication} from './workspace-application-ownership.js?v=cp-chatroom-01a-20261207';
import {registeredRoleName} from './registered-role-name.js';
import {lucideMarkup} from './lucide-icons.js?v=cp-crm-icon-01d-20261204';
import {roleLabel01} from './fueltrans/roles01.js?v=cp-ft-ui-28-20261225';

const icon=(name,size=18)=>'<svg class="aps-ws-icon" viewBox="0 0 24 24" width="'+size+'" height="'+size+
 '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+lucideMarkup(name)+'</svg>';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/** The TimeTracker role is the person's App role badge across the workspace. */
export const APP_ROLE_BADGES=Object.freeze(['System Admin','HR','Supervisor','Employee']);
const BADGE_MODULE='time-tracker';

/** Applications in this workspace whose roles or access Teams can set. */
export function teamsAppRoleModules(workspaceId){
 const seen=new Set(),modules=[];
 for(const app of applicationsForWorkspace(workspaceId)){
  const auxiliary=isAuxiliaryAccessApplication(app.id);
  const id=auxiliary||app.id==='project-leads'?app.id:nativeRoleModuleForApplication(app);
  if(!id||seen.has(id))continue;
  // Project Leads project roles and access-only apps have no CRM app role.
  const roles=!auxiliary&&id!=='project-leads'&&(id==='fueltrans'||Object.hasOwn(MODULE_ROLE_OPTIONS,id));
  const access=hasSeparatedNativeAccess(id)&&id!=='toolbox-issues';
  if(!roles&&!access)continue;
  seen.add(id);
  // The sidebar name, so people find the app they know.
  modules.push({id,label:app.label,roles,access});
 }
 return modules;
}

function assignmentIndex(snapshot){
 const index=new Map();
 for(const row of snapshot?.moduleAssignments||[])index.set(row.userId+'\u0000'+row.moduleId,row);
 return index;
}

/** App role badge: the person's active TimeTracker role, when it is one of the four. */
export function teamsAppRoleBadge(snapshot,userId,index=assignmentIndex(snapshot)){
 const row=index.get(userId+'\u0000'+BADGE_MODULE);
 return row?.enabled===true&&APP_ROLE_BADGES.includes(row.role)?row.role:'';
}

function cell(moduleId,row){
 if(!row)return {text:'—',state:'none',label:'No access'};
 const text=row.accessOnly===true||row.role==='access-only'?'Access':moduleId==='fueltrans'?roleLabel01(row.role):moduleRoleDisplayLabel(moduleId,row.role);
 return row.enabled===true?{text,state:'granted',label:text}:{text,state:'revoked',label:text+' (access revoked)'};
}

/** Read-only overview: one row per person, one column per application. */
export function renderTeamsAppRolesOverview(snapshot,modules,{selected='',query=''}={}){
 if(!snapshot)return '<p class="aps-ws-empty" role="status">Loading app roles…</p>';
 const index=assignmentIndex(snapshot);
 const words=String(query||'').trim().toLowerCase();
 const users=(snapshot.users||[]).filter(user=>!words||String(user.name||'').toLowerCase().includes(words)||String(user.email||'').toLowerCase().includes(words))
  .sort((a,b)=>registeredRoleName(a.name).localeCompare(registeredRoleName(b.name)));
 const head='<tr><th scope="col" class="aps-ws-approles-person">Person</th>'+modules.map(m=>
  '<th scope="col"'+(m.id===selected?' class="is-selected" aria-current="true"':'')+'>'+esc(m.label)+'</th>').join('')+'</tr>';
 const body=users.map(user=>{
  const badge=teamsAppRoleBadge(snapshot,user.id,index);
  return '<tr><th scope="row" class="aps-ws-approles-person"><span class="aps-ws-approles-name">'+esc(registeredRoleName(user.name))+'</span>'+
   (badge?'<span class="aps-ws-approles-badge" data-badge="'+esc(badge.toLowerCase().replace(/\s+/g,'-'))+'">'+esc(badge)+'</span>':'')+
   '<span class="aps-ws-approles-email">'+esc(user.email||'')+'</span></th>'+
   modules.map(m=>{
    const c=cell(m.id,index.get(user.id+'\u0000'+m.id));
    return '<td'+(m.id===selected?' class="is-selected"':'')+'><button type="button" class="aps-ws-approles-cell" data-state="'+c.state+'"'+
     ' data-aps-ws-app-role-cell data-module-id="'+esc(m.id)+'" data-user-id="'+esc(user.id)+'"'+
     ' aria-label="'+esc(registeredRoleName(user.name)+', '+m.label+': '+c.label+'. Edit')+'">'+esc(c.text)+'</button></td>';
   }).join('')+'</tr>';
 }).join('');
 return '<div class="aps-ws-table-wrap aps-ws-approles-wrap" tabindex="0" role="region" aria-label="App roles by person">'+
  '<table class="aps-ws-table aps-ws-approles-table"><thead>'+head+'</thead><tbody>'+
  (body||'<tr><td colspan="'+(modules.length+1)+'" class="aps-ws-empty">No one matches.</td></tr>')+'</tbody></table></div>';
}

/** Application dropdown: one app is edited at a time. */
export function renderTeamsAppRolePicker(modules,selected){
 return '<label for="aps-ws-app-role-module">App</label><select id="aps-ws-app-role-module" data-aps-ws-app-role-module>'+modules.map(m=>
  '<option value="'+esc(m.id)+'"'+(m.id===selected?' selected':'')+'>'+esc(m.label)+'</option>').join('')+'</select>';
}

/** Static frame of the App Role Configuration page; the parts inside are painted live. */
export function renderTeamsAppRolesShell(){
 return '<header class="aps-ws-page-head"><div><h2 id="aps-ws-app-roles-title">App Role Configuration</h2>'+
  '<p>Choose an app, then set each person\u2019s role and access in it. The server checks and saves each change.</p></div></header>'+
  '<div class="aps-ws-app-roles-picker" data-aps-ws-app-roles-picker></div>'+
  '<div class="application-role-settings-grid aps-ws-app-roles-editor"></div>'+
  '<details class="aps-ws-app-roles-compare"><summary>'+icon('chevron-right')+'<span>Compare roles across all apps</span></summary>'+
  '<p class="aps-ws-panel-note">Select a role to edit that person in that app.</p>'+
  '<label class="aps-ws-search is-open aps-ws-app-roles-search">'+icon('search')+
  '<input id="aps-ws-app-roles-search" type="text" inputmode="search" role="searchbox" data-aps-ws-app-roles-search placeholder="Find a person" aria-label="Find a person in app roles"></label>'+
  '<div data-aps-ws-app-roles-overview></div></details>';
}
