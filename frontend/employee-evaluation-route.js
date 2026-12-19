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

export function employeeEvaluationRecordHref(recordId){
  if(typeof recordId!=='string'||!recordId.trim()||recordId.length>180)return null;
  return EMPLOYEE_EVALUATION_ROUTE+'/record/'+encodeURIComponent(recordId);
}

export function parseEmployeeEvaluationRecordHash(hash,legacyBoardId){
  const parts=String(hash||'').split('?')[0].split('/');
  const native=parts.length===4&&parts[0]==='#'&&parts[1]===EMPLOYEE_EVALUATION_SECTION&&parts[2]==='record';
  const legacy=parts.length===6&&parts[0]==='#'&&parts[1]==='boards'&&!!legacyBoardId&&
    parts[2]===legacyBoardId&&parts[3]==='native'&&parts[4]==='evaluation';
  if(!native&&!legacy)return null;
  try{
    const recordId=decodeURIComponent(parts[native?3:5]);
    const href=employeeEvaluationRecordHref(recordId);
    return href?{recordId,href}:null;
  }catch{return null;}
}
