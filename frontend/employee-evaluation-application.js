import {createEmployeeEvaluationRepository} from './apps/EmployeeEvaluation/services/repository.js';
import {mountEmployeeEvaluation} from './apps/EmployeeEvaluation/pages/dashboard.js?v=directory-footer-01-cp-ws-dir-07';
import {ProfileAvatarClient} from './profile-avatar-client.js';
import {mountAvatarImages} from './profile-avatar.js';
import {parseMemberAvatars,memberAvatarUserId} from './member-avatars.js';
export function evaluationAvatarReferences(source,model,directory,actorUserId){
  const references=new Map();
  if(!model)return references;
  const visible=new Set(source.employees.map(row=>row.id));
  const bind=(employeeId,accountId)=>{
    const id=memberAvatarUserId(accountId),path=id&&model.paths.get(id);
    if(path&&visible.has(employeeId))references.set(employeeId,{path,userId:id});
  };
  bind(source.actor.id,actorUserId);
  if(source.scope==='management')for(const row of directory?.personnel||[])if(row.linkedEmployeeId&&row.linkedEmployeeId!==source.actor.id)bind(row.linkedEmployeeId,row.personId);
  return references;
}
export function mountEmployeeEvaluationApplication(container,context){
  const doc=container.ownerDocument;
  const href=new URL('./apps/EmployeeEvaluation/styles/dashboard.css?v=cp-shell-05-20261205-ee-reference-layout-01a1-directory-footer-01-perf-01',import.meta.url).href;
  if(!Array.from(doc.querySelectorAll('link[rel="stylesheet"]')).some(link=>link.href===href)){
    const link=doc.createElement('link');link.rel='stylesheet';link.href=href;doc.head.append(link);
  }
  const client=typeof context.auth?.token==='function'&&typeof context.auth?.refresh==='function'&&typeof context.auth?.authorized==='function'?new ProfileAvatarClient({auth:context.auth}):null;
  const repository=createEmployeeEvaluationRepository(context);
  async function loadAvatarReferences(source){
    if(!client||!repository.isSnapshotCurrent(source))return new Map();
    // Existing signed workspace photo projection; never infer identities from employee codes or names.
    const paths=await context.api.rpc('apsyntra_workspace_member_avatars',{p_workspace_id:context.workspaceId});
    if(!repository.isSnapshotCurrent(source))return new Map();
    const model=parseMemberAvatars(paths,context.workspaceId);
    let directory=null;
    if(model&&source.scope==='management'){
      try{directory=await repository.loadPersonnel();}catch{/* Optional photo mapping: initials remain. */}
    }
    if(!repository.isSnapshotCurrent(source))return new Map();
    return evaluationAvatarReferences(source,model,directory,context.userId??context.auth.userId);
  }
  return mountEmployeeEvaluation(container,repository,{loadAvatarReferences,readView:context.readView,onNavigation:context.onNavigation,hydrateAvatars:root=>client?mountAvatarImages(root,client,null,null):undefined});
}
