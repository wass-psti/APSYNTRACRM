import {activeCatalogVersion,getVersionedCriteria} from './versioned-criteria-candidate.js';
export function staffCatalogStatus(employee,settings){
 if(!employee.dda_department_id)return {key:'missing',label:'Recorded DDA department not assigned'};
 if(!getVersionedCriteria(activeCatalogVersion(settings),'staff-v3',employee.dda_department_id))return {key:'unsupported',label:'No source-verified staff catalog for '+employee.dda_department_id};
 return {key:'ready',label:'Source-verified staff catalog available'};
}
// Diagnostic only: the existing server remains the evaluation authority.
export function evaluationReadiness(snapshot){
 const active=snapshot.employees.filter(row=>row.active);
 const people=active.map(row=>({id:row.id,name:row.name,department:row.department,
  organizationalDepartment:row.organizationalDepartment,supervisorId:row.supervisor_id||null,...staffCatalogStatus(row,snapshot.settings)}));
 const supervisors=active.filter(row=>row.role==='supervisor');
 const ids=new Set(supervisors.map(row=>row.id));
 return {active:active.length,ready:people.filter(row=>row.key==='ready').length,
  missing:people.filter(row=>row.key==='missing').length,unsupported:people.filter(row=>row.key==='unsupported').length,
  supervisors:supervisors.length,assigned:people.filter(row=>row.supervisorId).length,
  assignedToSupervisor:people.filter(row=>ids.has(row.supervisorId)&&row.id!==row.supervisorId).length,
  period:snapshot.settings?.active_period||'Not configured',window:snapshot.settings?.evaluation_window||'Unavailable',
  people};
}
