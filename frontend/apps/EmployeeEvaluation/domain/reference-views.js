import {describeStoredEvaluation,eligibleEvaluationTarget} from './historical-scoring.js';
import {activeCatalogVersion,NEXT_CATALOG_VERSION,frameworksForVersion,getVersionedCriteria,supportsCatalogVersion,isStaffEvaluationExcluded} from './versioned-criteria-candidate.js';

// Read-only projections of the existing authorized snapshot.
export function visibleSupervisors(snapshot) {
  if(snapshot.scope==='management') return snapshot.employees.filter(row=>row.active&&row.role==='supervisor');
  return snapshot.scope==='team'&&snapshot.actor?.active ? [snapshot.actor] : [];
}
export function visibleTeam(snapshot, supervisorId) {
  if(!visibleSupervisors(snapshot).some(row=>row.id===supervisorId)) return [];
  return snapshot.employees.filter(row=>row.active&&row.supervisor_id===supervisorId&&row.id!==supervisorId);
}
export function latestCompleted(rows, framework=null) {
  return rows.filter(row=>['Submitted','Reviewed','Finalized'].includes(row.status))
    .map(row=>({row,score:describeStoredEvaluation(row)}))
    .filter(({score})=>score.score!==null&&(!framework||score.framework===framework))
    .sort((a,b)=>Date.parse(b.row.created_at)-Date.parse(a.row.created_at)||String(a.row.id).localeCompare(String(b.row.id)))[0]??null;
}

// Completion is scoped to the configured period and assessment framework.
export function currentPeriodCompleted(snapshot,employeeId,framework) {
  const period=snapshot.settings?.active_period;
  if(!period)return null;
  return latestCompleted(snapshot.evaluations.filter(row=>row.employee_id===employeeId&&row.period===period),framework);
}
export function matchesEvaluationStatus(snapshot,employeeId,framework,status='all') {
  if(status==='all')return true;
  const completed=Boolean(currentPeriodCompleted(snapshot,employeeId,framework));
  return status==='evaluated'?completed:status==='pending'?!completed:false;
}

// Preserve the original creation contract until the signed server advertises the new version.
export function evaluationPeriodActions(snapshot,employee,framework=null){
 const rows=snapshot.evaluations.filter(row=>row.employee_id===employee.id&&row.period===snapshot.settings?.active_period);
 const window=snapshot.settings?.evaluation_window;
 const eligible=eligibleEvaluationTarget(snapshot,employee);
 const resumable=eligible&&['Open','Grace Period'].includes(window)?rows.filter(row=>{
  if(row.framework_key==='staff-v3'&&isStaffEvaluationExcluded(employee))return false;
  return (!framework||row.framework_key===framework)&&row.evaluator_id===snapshot.actor.id&&supportsCatalogVersion(snapshot.settings,row.criteria_version)&&
   frameworksForVersion(row.criteria_version).includes(row.framework_key)&&row.scoring_model==='unweighted-v3'&&Array.isArray(row.criteria_snapshot)&&
   ['Draft','Returned'].includes(row.status);
 }).sort((a,b)=>String(a.framework_key).localeCompare(String(b.framework_key))||a.id.localeCompare(b.id)):[];
 const version=activeCatalogVersion(snapshot.settings);
 const candidates=frameworksForVersion(version).filter(key=>!framework||key===framework);
 const creatableFrameworks=eligible&&window==='Open'?candidates.filter(key=>{
  if(key==='staff-v3'&&isStaffEvaluationExcluded(employee))return false;
  return version===NEXT_CATALOG_VERSION?
   !rows.some(row=>row.framework_key===key)&&Boolean(getVersionedCriteria(version,key,employee.dda_department_id)):!rows.length;
 }):[];
 return {canCreate:creatableFrameworks.length>0,resumable,creatableFrameworks};
}
