/** A role editor for one application only. No grant/revoke control.
 * The signed CRM administrator snapshot and existing writer retain their
 * original authority. Tool Traceability uses its established native editor.
 */
import {MODULE_ROLE_OPTIONS,FUELTRANS_WORKSPACE_ROLES,moduleRoleDisplayLabel,moduleRoleChoices,moduleRoleForSelection} from './user-role-management.js';
import {planUserRoleBatch} from './user-role-batch.js';
import {isIneffectiveCharterLegacy} from './native-access-policy.js';
import {roleConfigurationIcon} from './role-configuration-visuals.js';
import {registeredRoleName} from './registered-role-name.js';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function optionsFor(moduleId){return moduleId==='fueltrans'?FUELTRANS_WORKSPACE_ROLES:moduleRoleChoices(moduleId,MODULE_ROLE_OPTIONS[moduleId]||[]);}
// CP-WS-APP-ROLES-05: Manage workspace -> Teams is the one place app roles are
// set. There Tool Traceability assignments use the same signed central writer
// (apsyntra_role_tooltrace_workspace_set) as its domain editor; the in-app
// editor alone keeps excluding it.
export function nativeRoleTargets(snapshot,moduleId,actorUserId,{central=false}={}){
 if(!optionsFor(moduleId).length||(moduleId==='tool-traceability'&&!central))return [];
 if(moduleId==='tool-traceability'&&snapshot?.toolTraceabilityWorkspaceAvailable!==true)return [];
 return snapshot.users.filter(user=>!user.protected&&user.id!==actorUserId).map(user=>{
  const record=snapshot.moduleAssignments.find(r=>r.moduleId===moduleId&&r.userId===user.id);
  // Some setters require a previously granted membership. Do not manufacture
  // access as a side effect of role assignment or route around domain limits.
  const reason=!record?'Grant access in this application’s Access Configuration first.':
   record.clientManaged?'Client-managed membership uses its existing domain workflow.':
   isIneffectiveCharterLegacy(moduleId,record)?'Grant workspace access first; legacy role is not effective.':
   !record.enabled&&((moduleId==='toolbox-issues'&&snapshot.toolboxRoleOnlyAvailable!==true)||!record.scopedSource&&['charter-navigator','fund-released-tracker', 'time-tracker','fueltrack-plus','tradelink','order-intake','employee-eval','aps-aims'].includes(moduleId))?'This existing membership contract requires access before changing its role.':'';
  return {user,record,reason};
 });
}
export function planNativeLocalRoleChange(snapshot,{moduleId,userId,actorUserId,role,central=false}){
 const target=nativeRoleTargets(snapshot,moduleId,actorUserId,{central}).find(x=>x.user.id===userId);
 if(!target||target.reason)throw Error(target?.reason||'Application member unavailable.');
 const options=optionsFor(moduleId);
 if(!options.includes(role))throw Error('Select a supported application role.');
 // Run existing target and workspace checks even for an unchanged role.
 const record=target.record;
 const storedRole=moduleRoleForSelection(moduleId,role,record.role);
 planUserRoleBatch(snapshot,{userIds:[userId],actorUserId,scope:'module',resourceId:moduleId,role:storedRole,enabled:true});
 if(record.role===storedRole)return null;
 return {userId,resourceId:moduleId,role:storedRole,enabled:record.enabled,expectedUpdatedAt:record.updatedAt??null};
}
export function renderNativeLocalRoleEditor(snapshot,moduleId,actorUserId,{central=false}={}){
 const targets=nativeRoleTargets(snapshot,moduleId,actorUserId,{central});
 const available=targets.filter(x=>!x.reason);
 const assigned=targets.filter(x=>x.record);
 const sorted=[...targets].sort((a,b)=>registeredRoleName(a.user.name).localeCompare(registeredRoleName(b.user.name)));
 const granted=assigned.filter(({record})=>record.enabled).length;
 const metrics=[
  ['Assigned members',assigned.length],
  ['Access granted',granted],
  ['Access revoked',assigned.length-granted],
  ['Role editable',available.length]
 ];
 const roster='<section aria-label="Application role assignments" class="aps-native-local-role-roster rc-command-roster"><div class="rc-roster-heading"><div><span class="rc-eyebrow">CURRENT CONFIGURATION</span><h3>Current role assignments</h3><p>Workspace members, assigned roles and application entry status.</p></div><span class="rc-roster-count">'+targets.length+' members</span></div>'+
  '<div class="table-scroll rc-command-table-wrap" tabindex="0" role="region" aria-label="Current application role assignments"><table class="board-table rc-command-table" aria-label="Application members"><thead><tr><th scope="col">Registered name</th><th scope="col">Application role</th><th scope="col">Access</th></tr></thead><tbody>'+
  (sorted.map(({user,record,reason})=>'<tr><td><div class="rc-command-person"><strong>'+esc(registeredRoleName(user.name))+'</strong><span class="muted">'+esc(user.email||'')+'</span></div></td><td>'+esc(record?moduleRoleDisplayLabel(moduleId,record.role):'Unassigned')+'</td><td><span class="rc-grant rc-command-status" data-status="'+(record?.enabled?'granted':'not-granted')+'" data-enabled="'+Boolean(record?.enabled)+'">'+esc(record?.enabled?'Granted':record?'Revoked':'Not granted')+'</span>'+(reason?'<div class="muted rc-command-reason">'+esc(reason)+'</div>':'')+'</td></tr>').join('')||'<tr><td colspan="3">No available workspace members.</td></tr>')+
  '</tbody></table></div></section>';
 return '<section aria-label="Role Configuration" class="aps-native-local-role-editor aps-app-management-center">'+
  '<header class="rc-command-header rc-local-heading"><span class="rc-local-header">'+roleConfigurationIcon('shield')+'</span><div><span class="rc-eyebrow">APPLICATION ROLE MANAGEMENT</span><h3>Operational role management</h3><p>Manage operational roles and review application entry status in one place.</p></div></header>'+
  '<dl class="rc-command-metrics" aria-label="Role configuration summary">'+metrics.map(([label,value])=>'<div class="rc-command-metric"><dt>'+label+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>'+
  '<div class="rc-command-layout"><section class="rc-command-actions" aria-label="Assign an operational role"><div class="rc-command-action-heading"><span class="rc-eyebrow">ROLE ASSIGNMENT</span><h3>Assign an operational role</h3><p>Change roles for this application only. Saving a role does not change entry access. Application entry access is managed separately.</p></div>'+
  '<div class="rc-local-fields"><label><span>Workspace member</span><select name="member" required aria-label="Workspace member"><option value="">Choose a member</option>'+
  available.map(({user,record})=>'<option value="'+esc(user.id)+'">'+esc(registeredRoleName(user.name))+' ('+esc(user.email||'')+') — '+esc(moduleRoleDisplayLabel(moduleId,record.role))+' ('+(record.enabled?'access granted':'access revoked')+')</option>').join('')+'</select></label>'+
  '<label><span>New application role</span><select name="role" required><option value="">Choose a role</option>'+
  optionsFor(moduleId).map(role=>'<option value="'+esc(role)+'">'+esc(moduleRoleDisplayLabel(moduleId,role))+'</option>').join('')+'</select></label>'+
  '</div><p class="rc-editor-footnote">'+available.length+' editable member(s) · '+(targets.length-available.length)+' require existing access or domain-specific management.</p>'+
  '<div class="rc-local-access-link"><span>Need to add or remove someone from this application?</span><button class="secondary" type="button" data-action="native-local-access" data-module-id="'+esc(moduleId)+'" aria-haspopup="dialog">Open Access Configuration</button></div>'+
  '</section>'+roster+'</div></section>';
}
