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
export function nativeRoleTargets(snapshot,moduleId,actorUserId){
 if(!optionsFor(moduleId).length||moduleId==='tool-traceability')return [];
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
export function planNativeLocalRoleChange(snapshot,{moduleId,userId,actorUserId,role}){
 const target=nativeRoleTargets(snapshot,moduleId,actorUserId).find(x=>x.user.id===userId);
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
export function renderNativeLocalRoleEditor(snapshot,moduleId,actorUserId){
 const targets=nativeRoleTargets(snapshot,moduleId,actorUserId);
 const available=targets.filter(x=>!x.reason);
 const assigned=targets.filter(x=>x.record);
 const sorted=[...assigned].sort((a,b)=>registeredRoleName(a.user.name).localeCompare(registeredRoleName(b.user.name)));
 const granted=assigned.filter(({record})=>record.enabled).length;
 const roster='<section aria-label="Application role assignments" class="aps-native-local-role-roster"><div class="rc-roster-heading"><div><span class="rc-eyebrow">CURRENT CONFIGURATION</span><h3>Current role assignments</h3><p>Stored roles and application entry status for this workspace.</p></div><span class="rc-roster-count">'+assigned.length+' members</span></div>'+
  '<div class="rc-access-summary"><span>'+granted+' with access</span><span>'+(assigned.length-granted)+' without access</span></div>'+
  '<div class="table-scroll" tabindex="0" role="region" aria-label="Current application role assignments, scroll horizontally for more columns"><table class="board-table" aria-label="Application members"><thead><tr><th scope="col">Registered name</th><th scope="col">Application role</th><th scope="col">Access</th></tr></thead><tbody>'+
  (sorted.map(({user,record,reason})=>'<tr><td><strong>'+esc(registeredRoleName(user.name))+'</strong><div class="muted">'+esc(user.email||'')+'</div></td><td>'+esc(moduleRoleDisplayLabel(moduleId,record.role))+'</td><td><span class="rc-grant" data-enabled="'+Boolean(record.enabled)+'">'+esc(record.enabled?'Granted':'Revoked')+'</span>'+(reason?'<div class="muted">'+esc(reason)+'</div>':'')+'</td></tr>').join('')||'<tr><td colspan="3">No existing editable-scope assignments.</td></tr>')+
  '</tbody></table></div></section>';
 return '<section aria-label="Role Configuration" class="aps-native-local-role-editor"><header class="rc-local-heading"><span class="rc-local-header">'+roleConfigurationIcon('shield')+'</span><div><span class="rc-eyebrow">APPLICATION ROLE MANAGEMENT</span><h3>Assign an operational role</h3><p>Change roles for this application only. Saving a role does not change entry access. Application entry access is managed separately.</p></div></header>'+
  '<div class="rc-local-access-link"><span>Need to add or remove someone from this application?</span><button class="secondary" type="button" data-action="native-local-access" data-module-id="'+esc(moduleId)+'" aria-haspopup="dialog">Open Access Configuration</button></div>'+
  '<div class="rc-local-fields"><label><span>Workspace member</span><select name="member" required aria-label="Workspace member"><option value="">Choose a member</option>'+
  available.map(({user,record})=>'<option value="'+esc(user.id)+'">'+esc(registeredRoleName(user.name))+' ('+esc(user.email||'')+') — '+esc(moduleRoleDisplayLabel(moduleId,record.role))+' ('+(record.enabled?'access granted':'access revoked')+')</option>').join('')+'</select></label>'+
  '<label><span>New application role</span><select name="role" required><option value="">Choose a role</option>'+
  optionsFor(moduleId).map(role=>'<option value="'+esc(role)+'">'+esc(moduleRoleDisplayLabel(moduleId,role))+'</option>').join('')+'</select></label>'+
  '</div><p class="rc-editor-footnote">'+available.length+' editable member(s) · '+(targets.length-available.length)+' require existing access or domain-specific management.</p></section>'+roster;
}
