import {WORK_MANAGEMENT_WORKSPACE_ID} from '../../../workspace-identity.js';
import {employeeProfileInput,employeeProfilePatch} from '../domain/employee-profile.js';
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
// Snapshot reads and employee writes use the existing deployed RPCs.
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
  let latest=null,writing=false;
  async function load(){
      latest=null;
      const personal=await call('employee_evaluation_my_snapshot');
      const employee=requireEmployee(personal.employee,workspaceId);
      if(!employee.active)throw Error('Employee directory mapping is inactive.');
      const own=requireRows(personal.evaluations,workspaceId,new Set([employee.id]),employee.id);
      if(employee.role==='employee')
        return latest={scope:'personal',actor:employee,employees:[employee],evaluations:own,settings:null};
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
      return latest={scope:actor.role==='admin'?'management':'team',actor,employees,
        evaluations:[...all.values()],settings:Object.keys(settings).length?settings:null};
    }
  async function save(employee,values){
    checkSession();
    if(writing||latest?.scope!=='management')throw Error('Refresh the management directory before saving.');
    const existing=employee&&latest.employees.find(row=>row.id===employee.id);
    if(employee&&(!existing||existing.revision!==employee.revision))throw Error('EMPLOYEE_EVAL_REVISION_CONFLICT');
    const payload=employee?employeeProfilePatch(existing,values):employeeProfileInput(values,true);
    if(employee&&Object.keys(payload).length===1)return existing;
    const priorIds=new Set(latest.employees.map(row=>row.id));
    writing=true;latest=null;
    try{
      const result=await api.rpc(employee?'employee_evaluation_update_employee':'employee_evaluation_create_employee',
        employee?{p_id:existing.id,p_patch:payload}:{p_input:payload},{requestKind:'mutation',retryUnauthorized:false});
      checkSession();
      const saved=requireEmployee(result,workspaceId);
      if(!Number.isSafeInteger(saved.revision)||saved.revision<1||(employee&&(saved.id!==existing.id||saved.revision!==existing.revision+1))||(!employee&&(priorIds.has(saved.id)||saved.revision!==1||saved.role!=='employee')))throw Error('Unconfirmed employee write response.');
      return saved;
    }finally{writing=false;}
  }
  return {load,save};
}
