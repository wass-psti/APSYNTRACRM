import {createEmployeeEvaluationRepository} from './apps/EmployeeEvaluation/services/repository.js';
import {mountEmployeeEvaluation} from './apps/EmployeeEvaluation/pages/dashboard.js';
import {ProfileAvatarClient} from './profile-avatar-client.js';
import {mountAvatarImages} from './profile-avatar.js';
export function mountEmployeeEvaluationApplication(container,context){
  const doc=container.ownerDocument;
  const href=new URL('./apps/EmployeeEvaluation/styles/dashboard.css?v=cp-shell-05-20261205-ee-reference-layout-01',import.meta.url).href;
  if(!Array.from(doc.querySelectorAll('link[rel="stylesheet"]')).some(link=>link.href===href)){
    const link=doc.createElement('link');link.rel='stylesheet';link.href=href;doc.head.append(link);
  }
  const client=typeof context.auth?.token==='function'&&typeof context.auth?.refresh==='function'&&typeof context.auth?.authorized==='function'?new ProfileAvatarClient({auth:context.auth}):null;
  return mountEmployeeEvaluation(container,createEmployeeEvaluationRepository(context),{hydrateAvatars:root=>client?mountAvatarImages(root,client,null,null):undefined});
}
