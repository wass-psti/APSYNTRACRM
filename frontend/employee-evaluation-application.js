import {createEmployeeEvaluationRepository} from './apps/EmployeeEvaluation/services/repository.js';
import {mountEmployeeEvaluation} from './apps/EmployeeEvaluation/pages/dashboard.js';
export function mountEmployeeEvaluationApplication(container,context){
  const doc=container.ownerDocument;
  const href=new URL('./apps/EmployeeEvaluation/styles/dashboard.css?v=cp-shell-05-20261205-ee-reference-nav-01',import.meta.url).href;
  if(!Array.from(doc.querySelectorAll('link[rel="stylesheet"]')).some(link=>link.href===href)){
    const link=doc.createElement('link');link.rel='stylesheet';link.href=href;doc.head.append(link);
  }
  return mountEmployeeEvaluation(container,createEmployeeEvaluationRepository(context));
}
