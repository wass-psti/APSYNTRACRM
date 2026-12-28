import {planNativeApplicationBatch} from './user-role-batch.js';
import {hasSeparatedNativeAccess} from './native-access-policy.js';
import {registeredRoleName} from './registered-role-name.js';
import {roleConfigurationIcon} from './role-configuration-visuals.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

/** Reuse the central access planner, restricted to one application and one member. */
export function planLocalApplicationAccess(snapshot,{moduleId,actorUserId,userId,enabled}){
 if(!hasSeparatedNativeAccess(moduleId)||typeof enabled!=='boolean')
  throw Error('Unsupported application access change.');
 const result=planNativeApplicationBatch(snapshot,{
  userIds:[userId],actorUserId,applications:[{moduleId,role:null}],enabled
 });
 if(result.skipped.length)throw Error(result.skipped[0].reason);
 return result.operations[0]??null;
}

function accessStatus(snapshot,moduleId,actorUserId,userId){
 const plan=enabled=>planLocalApplicationAccess(snapshot,{moduleId,actorUserId,userId,enabled});
 let grant,revoke;
 try{grant={operation:plan(true)};}catch(error){grant={error:error.message};}
 try{revoke={operation:plan(false)};}catch(error){revoke={error:error.message};}
 if(grant.error&&revoke.error)return {label:'Unavailable: '+grant.error,disabled:true};
 if(!grant.error&&!grant.operation)return {label:'Granted',disabled:false};
 if(!revoke.error&&!revoke.operation)return {label:'Not granted',disabled:false};
 return {label:'Review assignment',disabled:false};
}

export function renderLocalApplicationAccess(snapshot,moduleId,actorUserId){
 const users=snapshot.users.filter(user=>!user.protected&&user.id!==actorUserId)
  .map(user=>({user,...accessStatus(snapshot,moduleId,actorUserId,user.id)}))
  .sort((a,b)=>registeredRoleName(a.user.name).localeCompare(registeredRoleName(b.user.name)));
 const states=[
  {key:'granted',label:'Granted',matches:entry=>entry.label==='Granted'},
  {key:'not-granted',label:'Not granted',matches:entry=>entry.label==='Not granted'},
  {key:'review',label:'Review assignment',matches:entry=>entry.label==='Review assignment'},
  {key:'unavailable',label:'Unavailable',matches:entry=>entry.disabled}
 ];
 const rows=users.map(entry=>{
  const status=states.find(state=>state.matches(entry));
  return '<tr><td><div class="rc-command-person"><strong>'+esc(registeredRoleName(entry.user.name))+'</strong>'+
   (entry.user.email?'<span>'+esc(entry.user.email)+'</span>':'')+'</div></td>'+
   '<td><span class="rc-command-status" data-status="'+status.key+'">'+status.label+'</span>'+
   (entry.disabled?'<small class="rc-command-status-detail">'+esc(entry.label)+'</small>':'')+'</td></tr>';
 }).join('');
 const metrics=states.map(status=>'<div class="rc-command-metric"><dt>'+status.label+'</dt><dd>'+
  users.filter(status.matches).length+'</dd></div>').join('');
 return '<section aria-label="Access Configuration" class="aps-native-local-access-editor aps-app-management-center">'+
  '<header class="rc-access-heading rc-command-header"><span class="rc-access-heading__icon rc-command-icon" aria-hidden="true">'+roleConfigurationIcon('apps')+'</span>'+
  '<div><span class="rc-eyebrow">APPLICATION ENTRY</span><h3>Manage application access</h3><p>Manage entry to this application only. Existing operational roles are retained.</p></div></header>'+
  '<dl class="rc-command-metrics" aria-label="Application access summary">'+metrics+'</dl>'+
  '<div class="rc-command-layout"><section class="rc-command-actions" aria-label="Grant or revoke access"><div class="rc-command-action-heading"><span class="rc-eyebrow">ACCESS CHANGE</span><h3>Manage entry</h3><p>Choose a workspace member and access change.</p></div>'+
  '<div class="rc-access-fields"><label><span>Workspace member</span><select name="member" required aria-label="Workspace member"><option value="">Choose a member</option>'+
  users.map(({user,label,disabled})=>'<option value="'+esc(user.id)+'"'+(disabled?' disabled':'')+'>'+esc(registeredRoleName(user.name))+' ('+esc(user.email||'')+') — '+esc(label)+'</option>').join('')+
  '</select></label><label><span>Access change</span><select name="access" required aria-label="Access change"><option value="">Choose an action</option><option value="grant">Grant access</option><option value="revoke">Revoke access</option></select></label></div>'+
  '<p class="rc-editor-footnote">'+users.filter(user=>!user.disabled).length+' eligible workspace member(s). Protected or unavailable assignments are not modified.</p></section>'+
  '<section class="rc-command-roster" aria-label="Workspace member access"><header class="rc-roster-heading"><div><span class="rc-eyebrow">CURRENT CONFIGURATION</span><h3>Workspace member access</h3><p>Application entry status for this workspace.</p></div><span class="rc-roster-count">'+users.length+' members</span></header>'+
  '<div class="rc-command-table-wrap" tabindex="0" role="region" aria-label="Workspace member access roster"><table class="rc-command-table" aria-label="Application member access"><thead><tr><th scope="col">Workspace member</th><th scope="col">Application access</th></tr></thead>'+
  '<tbody>'+(rows||'<tr><td colspan="2" class="rc-command-empty">No workspace members available for access configuration.</td></tr>')+'</tbody></table></div></section></div></section>';
}
