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
 return '<section aria-label="Access Configuration"><p>Manage entry to this application only. Existing operational roles are retained. Where an existing membership service requires a role for a first grant, the existing ordinary non-administrative default is used.</p>'+
  '<label>Workspace member<select name="member" required><option value="">Choose member</option>'+
  users.map(({user,label,disabled})=>'<option value="'+esc(user.id)+'"'+(disabled?' disabled':'')+'>'+esc(registeredRoleName(user.name))+' ('+esc(user.email||'')+') — '+esc(label)+'</option>').join('')+
  '</select></label><label>Application access<select name="access" required><option value="">Choose access change</option><option value="grant">Grant access</option><option value="revoke">Revoke access</option></select></label>'+
  '<p class="muted">'+users.filter(user=>!user.disabled).length+' eligible workspace member(s). Protected or unavailable assignments are not modified.</p></section>';
}
