import {WORK_MANAGEMENT_WORKSPACE_ID} from '../../../workspace-identity.js';
const ROLES=['admin','supervisor','employee'];
function requireEmployee(row, workspaceId) {
  if(!row||typeof row.id!=='string'||!row.id||row.workspace_id!==workspaceId||
     typeof row.name!=='string'||!row.name.trim()||typeof row.active!=='boolean'||!ROLES.includes(row.role))
    throw Error('Invalid employee directory response.');
  return row;
}
function requireRows(rows, workspaceId, employeeIds, ownId=null) {
  if(!Array.isArray(rows))throw Error('Invalid evaluation history response.');
  const ids=new Set();
  for(const row of rows){
    if(!row||typeof row.id!=='string'||!row.id||ids.has(row.id)||row.workspace_id!==workspaceId||
       !employeeIds.has(row.employee_id)||(ownId&&row.employee_id!==ownId)||
       !Number.isFinite(Date.parse(row.created_at))||
       !['Draft','Submitted','Reviewed','Finalized','Returned'].includes(row.status))
      throw Error('Invalid evaluation history response.');
    ids.add(row.id);
  }
  return rows;
}
// Both deployed snapshot endpoints take zero arguments. Never call a write RPC.
export function createEmployeeEvaluationRepository({auth,api,workspaceId,userId=auth?.userId}) {
  if(workspaceId!==WORK_MANAGEMENT_WORKSPACE_ID||!userId||!auth?.isSignedIn||
     auth.userId!==userId||typeof api?.rpc!=='function')
    throw Error('An active Work Management session is required.');
  function checkSession(){
    if(!auth.isSignedIn||auth.userId!==userId)throw Error('Session changed. Reopen Employee Evaluation.');
  }
  async function call(name){
    checkSession();
    const result=await api.rpc(name,{});
    checkSession();
    if(result?.schemaVersion!==2)throw Error('Unsupported evaluation snapshot.');
    return result;
  }
  return {
    async load(){
      const personal=await call('employee_evaluation_my_snapshot');
      const employee=requireEmployee(personal.employee,workspaceId);
      if(!employee.active)throw Error('Employee directory mapping is inactive.');
      const own=requireRows(personal.evaluations,workspaceId,new Set([employee.id]),employee.id);
      if(employee.role==='employee')
        return {scope:'personal',actor:employee,employees:[employee],evaluations:own,settings:null};
      const management=await call('employee_evaluation_management_snapshot');
      const actor=requireEmployee(management.actor,workspaceId);
      if(actor.id!==employee.id||actor.role!==employee.role||!actor.active||
         !Array.isArray(management.employees))throw Error('Employee Evaluation scope changed. Refresh and retry.');
      const employees=management.employees.map(row=>requireEmployee(row,workspaceId));
      const ids=new Set(employees.map(row=>row.id));
      if(ids.size!==employees.length||!ids.has(actor.id))throw Error('Invalid employee directory response.');
      if(actor.role==='supervisor'&&employees.some(row=>row.id!==actor.id&&(row.supervisor_id!==actor.id||!row.active)))
        throw Error('Unexpected supervisor directory response.');
      const settings=management.settings;
      if(!settings||typeof settings!=='object'||Array.isArray(settings)||
         (Object.keys(settings).length&&settings.workspace_id!==workspaceId))
        throw Error('Invalid evaluation settings response.');
      const evaluations=requireRows(management.evaluations,workspaceId,ids);
      // Supervisor management snapshot excludes their own evaluations.
      const all=new Map(own.map(row=>[row.id,row]));
      for(const row of evaluations)all.set(row.id,row);
      return {scope:actor.role==='admin'?'management':'team',actor,employees,
        evaluations:[...all.values()],settings:Object.keys(settings).length?settings:null};
    }
  };
}
