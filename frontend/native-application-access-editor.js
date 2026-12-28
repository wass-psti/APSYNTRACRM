import {planNativeApplicationBatch} from './user-role-batch.js';
import {hasSeparatedNativeAccess} from './native-access-policy.js';
import {registeredRoleName} from './registered-role-name.js';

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
 return '<section aria-label="Access Configuration" class="aps-native-local-access-editor"><header class="rc-access-heading"><span class="rc-access-heading__icon" aria-hidden="true">↗</span><div><span class="rc-eyebrow">APPLICATION ENTRY</span><h3>Manage application access</h3><p>Manage entry to this application only. Grant or revoke access without changing the member’s existing operational role. Existing operational roles are retained.</p></div></header>'+
  '<div class="rc-access-fields"><label><span>Workspace member</span><select name="member" required aria-label="Workspace member"><option value="">Choose a member</option>'+
  users.map(({user,label,disabled})=>'<option value="'+esc(user.id)+'"'+(disabled?' disabled':'')+'>'+esc(registeredRoleName(user.name))+' ('+esc(user.email||'')+') — '+esc(label)+'</option>').join('')+
  '</select></label><label><span>Access change</span><select name="access" required aria-label="Access change"><option value="">Choose an action</option><option value="grant">Grant access</option><option value="revoke">Revoke access</option></select></label></div>'+
  '<p class="rc-editor-footnote">'+users.filter(user=>!user.disabled).length+' eligible workspace member(s). Protected or unavailable assignments are not modified.</p></section>';
}
