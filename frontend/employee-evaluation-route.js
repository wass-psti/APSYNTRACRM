// Candidate route only. Existing board registration remains active until signed acceptance.
export const EMPLOYEE_EVALUATION_SECTION='employee-evaluation';
export const EMPLOYEE_EVALUATION_ROUTE='#/'+EMPLOYEE_EVALUATION_SECTION;
export const EMPLOYEE_EVALUATION_HOST_MARKUP='<div id="employee-evaluation-native-host"></div>';

export const EMPLOYEE_EVALUATION_NAV=Object.freeze([
  ['directory','Employee Directory','tab-directory'],
  ['configuration','Configuration','tab-configuration'],
  ['analytics','HR Analytics','analytics-tab'],
  ['gm','GM','gm'],
  ['supervisor','Supervisor','supervisor']
].map(Object.freeze));

export function isEmployeeEvaluationView(view){
  return EMPLOYEE_EVALUATION_NAV.some(([id])=>id===view);
}
export function employeeEvaluationHref(view){
  return isEmployeeEvaluationView(view)&&view!=='directory'?EMPLOYEE_EVALUATION_ROUTE+'/'+view:EMPLOYEE_EVALUATION_ROUTE;
}
export function parseEmployeeEvaluationView(hash){
  const [base,view,extra]=String(hash||'').split('?')[0].split('/').slice(1);
  if(!String(hash||'').startsWith('#/')||base!==EMPLOYEE_EVALUATION_SECTION||extra!==undefined)return null;
  return view===undefined?'directory':isEmployeeEvaluationView(view)?view:null;
}
