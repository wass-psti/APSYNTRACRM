import {readEvaluationActivity} from '../domain/notices.js';
import {parseEvaluationOrganization,organizationalFields} from '../domain/organization.js';
import {decorateOrganizationalPeople,decorateOrganizationalTeams} from '../../../organization/department-directory.js';
import {WORK_MANAGEMENT_WORKSPACE_ID} from '../../../workspace-identity.js';
import {createActivityRepository} from '../../DailyDepartmentActivity/activity-repository.js';
import {saveDepartment as buildDepartment} from '../../DailyDepartmentActivity/activity-model.js';
import {employeeProfileInput,employeeProfilePatch} from '../domain/employee-profile.js';
import {buildPeriodPatch,readPeriodSettings} from '../domain/period-settings.js';
import {buildEvaluationV3Input} from '../domain/evaluation-write.js';
import {FRAMEWORKS} from '../domain/scoring.js';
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
export function createEmployeeEvaluationRepository({auth,api,workspaceId,userId=auth?.userId,storage,loadOrganization}) {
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
  let latest=null,writing=false,loadSerial=0;
  function isSnapshotCurrent(source){
    return Boolean(source&&latest===source&&!writing&&auth.isSignedIn&&auth.userId===userId);
  }
  function invalidateSnapshot(source){
    if(latest===source){latest=null;loadSerial++;}
  }
  async function readSnapshot(probeSource=null){
      const probe=probeSource!==null;
      if(probe&&!isSnapshotCurrent(probeSource))throw Error('Directory changed; refresh.');
      const request=++loadSerial;
      if(!probe)latest=null;
      const current=()=>{checkSession();if(request!==loadSerial||writing||(probe&&latest!==probeSource))throw Error('Directory changed; refresh.');};
      const finish=candidate=>{
        current();
        if(!probe){latest=candidate;return candidate;}
        return {snapshot:candidate,adopt(){current();latest=candidate;return candidate;}};
      };
      const personal=await call('employee_evaluation_my_snapshot');
      const employee=requireEmployee(personal.employee,workspaceId);
      if(!employee.active)throw Error('Employee directory mapping is inactive.');
      const own=requireRows(personal.evaluations,workspaceId,new Set([employee.id]),employee.id);
      if(employee.role==='employee'){
        current();
        const meta=parseEvaluationOrganization(personal.organization,{workspaceId,actorId:userId,employees:[employee]});
        const row={...employee,...meta?.get(employee.id)};
        return finish({scope:'personal',actor:row,employees:[row],evaluations:own,settings:null});
      }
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
      current();
      const meta=parseEvaluationOrganization(management.organization,{workspaceId,actorId:userId,employees});
      const base={scope:actor.role==='admin'?'management':'team',actor,employees,
        evaluations:[...all.values()],settings:Object.keys(settings).length?settings:null,
        activity:actor.role==='admin'?readEvaluationActivity(management.activity,workspaceId):[]};
      // The optional, scoped server metadata is preferred. Until that contract
      // is activated, use the existing admin-only Teams + personnel reads.
      if(meta){
        base.employees=employees.map(row=>({...row,...meta.get(row.id)}));
      }else if(!Object.hasOwn(management,'organization')&&actor.role==='admin'&&loadOrganization){
        try{
          const directory=await loadPersonnelFor(base,current);
          const byEmployee=new Map(directory.employees.map(row=>[row.id,row]));
          base.employees=employees.map(row=>({...row,...organizationalFields(byEmployee.get(row.id))}));
        }catch{/* optional reference cannot disable evaluations */}
      }
      base.actor=base.employees.find(row=>row.id===actor.id);
      return finish(base);
    }
  function load(){return readSnapshot();}
  async function probeSnapshot(source){if(!isSnapshotCurrent(source))throw Error('Directory changed; refresh.');return readSnapshot(source);}
  async function savePeriodSettings(fields) {
    checkSession();
    if (writing || latest?.scope !== 'management' || !latest.settings) {
      throw Error('Evaluation period is not initialized. Refresh before editing.');
    }
    const previous = latest.settings;
    const patch = buildPeriodPatch(previous, fields);
    // A no-op still requires server reconciliation before the UI can claim success.
    if (!patch) {
      const current = await call('employee_evaluation_management_snapshot');
      if (current.actor?.id !== latest.actor.id || current.actor.role !== 'admin') {
        throw Error('Evaluation management scope changed. Refresh.');
      }
      const authoritative = readPeriodSettings(current.settings);
      const expected = readPeriodSettings(previous);
      if (Object.keys(expected).some(key=>authoritative[key]!==expected[key])) {
        throw Error('EMPLOYEE_EVAL_REVISION_CONFLICT');
      }
      return current.settings;
    }
    writing = true;
    latest = null;
    try {
      const result = await api.rpc('employee_evaluation_update_settings', {p_patch: patch},
        {requestKind:'mutation',retryUnauthorized:false});
      checkSession();
      const confirmed = readPeriodSettings(result);
      if (result.workspace_id !== workspaceId || confirmed.revision !== patch.revision + 1 ||
          Object.keys(patch).some(key => key !== 'revision' && confirmed[key] !== patch[key])) {
        throw Error('Unconfirmed evaluation period update. Refresh to reconcile.');
      }
      return result;
    } finally {writing = false;}
  }
  async function saveEvaluationV3(employeeId,fields,existingId=null) {
    checkSession();
    if(writing || !latest || !['management','team'].includes(latest.scope) || !latest.settings)
      throw Error('Refresh the evaluation directory before saving.');
    const source=latest;
    const employee=source.employees.find(row=>row.id===employeeId);
    const existing=existingId ? source.evaluations.find(row=>row.id===existingId) : null;
    if(!employee || (existingId && !existing))throw Error('Select a verified evaluation record.');
    const input=buildEvaluationV3Input({actor:source.actor,employee,
      settings:source.settings,existing,fields});
    writing=true;latest=null;
    try {
      const result=await api.rpc('employee_evaluation_save_v3',{p_input:input},
        {requestKind:'mutation',retryUnauthorized:false});
      checkSession();
      if(!result || result.workspace_id!==workspaceId ||
        result.employee_id!==employee.id || result.evaluator_id!==source.actor.id ||
        result.period!==input.period || result.framework_key!==input.frameworkKey ||
        result.criteria_version!==input.criteriaVersion || result.scoring_model!=='unweighted-v3' ||
        result.status!==input.status || typeof result.id!=='string' ||
        (existing ? result.id!==existing.id || result.revision!==existing.revision+1 :
          result.revision!==1 || source.evaluations.some(row=>row.id===result.id)) ||
        !Array.isArray(result.criteria_snapshot) ||
        result.criteria_snapshot.length!==FRAMEWORKS[input.frameworkKey] ||
        result.employee_snapshot?.id!==employee.id ||
        result.evaluator_snapshot?.id!==source.actor.id ||
        !Number.isFinite(Number(result.overall_score)) ||
        Number(result.overall_score)<0 || Number(result.overall_score)>5) {
        throw Error('Unconfirmed versioned evaluation write. Refresh to reconcile.');
      }
      return result;
    } finally {writing=false;}
  }

  async function reviewEvaluation(id,status,comment,revision){
    checkSession();
    const row=latest?.evaluations.find(item=>item.id===id);
    const allowed=row?.status==='Submitted'?['Reviewed','Returned']:row?.status==='Reviewed'?['Finalized','Returned']:[];
    if(writing||latest?.scope!=='management'||!row||row.revision!==revision||!allowed.includes(status))
      throw Error('Refresh the evaluation before reviewing.');
    if(typeof comment!=='string'||comment.length>10000||(status==='Returned'&&comment.trim().length<5))
      throw Error('Provide a valid review comment.');
    writing=true;latest=null;
    try{
      const saved=await api.rpc('employee_evaluation_review_transition',{p_evaluation_id:id,p_target_status:status,p_review_comment:comment,p_expected_revision:revision},{requestKind:'mutation',retryUnauthorized:false});
      checkSession();
      if(saved?.id!==id||saved.workspace_id!==workspaceId||saved.revision!==revision+1||saved.status!==status||Number(saved.overall_score)!==Number(row.overall_score))
        throw Error('Review not confirmed. Refresh before retrying.');
      return saved;
    }finally{writing=false;}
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
  async function loadPersonnel(){
    checkSession();
    if(writing||latest?.scope!=='management')throw Error('Refresh the management directory first.');
    const base=latest;
    return loadPersonnelFor(base,()=>{checkSession();if(latest!==base||writing)throw Error('Directory changed; refresh.');});
  }
  async function loadPersonnelFor(base,current){
    current();
    const result=await api.rpc('employee_evaluation_personnel_snapshot_v1',{p_workspace_id:workspaceId},{requestKind:'read'});
    current();
    if(result?.contract!=='cp-ee-personnel-v1'||result.workspaceId!==workspaceId||
       !Array.isArray(result.employees)||!Array.isArray(result.personnel)||!Array.isArray(result.departments))
      throw Error('Invalid personnel snapshot.');
    const unique=(rows,key)=>rows.every(row=>row&&typeof row[key]==='string'&&row[key])&&new Set(rows.map(row=>row[key])).size===rows.length;
    const ids=new Set(base.employees.map(row=>row.id));
    const departments=new Set(result.departments.map(row=>row?.id));
    if(!unique(result.employees,'id')||!unique(result.personnel,'personId')||!unique(result.departments,'id')||
       result.employees.length!==ids.size||result.employees.some(row=>!ids.has(row.id)||typeof row.linked!=='boolean'||
         row.revision!==base.employees.find(e=>e.id===row.id)?.revision||(row.departmentId!=null&&!departments.has(row.departmentId)))||
       result.departments.some(row=>typeof row.name!=='string'||!row.name.trim())||
       result.personnel.some(row=>typeof row.name!=='string'||typeof row.email!=='string'||!departments.has(row.departmentId)||
         [row.linkedEmployeeId,row.matchingUnlinkedEmployeeId,row.conflictingEmployeeId,row.conflictingEmailEmployeeId].some(id=>id!=null&&!ids.has(id))))
      throw Error('Personnel and employee records changed; refresh.');
    // Keep evaluation and DDA department values intact. Recognize the current
    // Teams department only for already-returned canonical registered IDs.
    let reference=null;
    if(loadOrganization){try{reference=await loadOrganization();}catch{/* optional signed reference */}}
    current();
    const scope={actorId:userId,workspaceId,idKey:'personId'};
    const personnel=decorateOrganizationalTeams(decorateOrganizationalPeople(result.personnel,reference,scope),reference,scope);
    const peopleByEmployee=new Map();
    for(const row of personnel){
      if(!row.linkedEmployeeId)continue;
      if(peopleByEmployee.has(row.linkedEmployeeId))throw Error('Conflicting registered personnel links; refresh.');
      peopleByEmployee.set(row.linkedEmployeeId,row);
    }
    const employees=result.employees.map(row=>({...row,...organizationalFields(peopleByEmployee.get(row.id))}));
    base.personnelDirectory={...result,personnel,employees,
      organizationalReferenceReady:personnel.some(row=>Object.hasOwn(row,'organizationalDepartment')),
      teamReferenceReady:personnel.some(row=>Array.isArray(row.organizationalTeams))};
    return base.personnelDirectory;
  }
  async function personnelWrite(operation,args,verify){
    checkSession();
    if(writing||latest?.scope!=='management'||!latest.personnelDirectory)throw Error('Refresh the personnel directory before saving.');
    writing=true;latest=null;
    try{
      const result=await api.rpc(operation,{p_workspace_id:workspaceId,...args},{requestKind:'mutation',retryUnauthorized:false});
      checkSession();
      const row=requireEmployee(result,workspaceId);
      if(!verify(row))throw Error('Unconfirmed personnel change.');
      return row;
    }finally{writing=false;}
  }
  function linkPersonnel(personId){
    const directory=latest?.personnelDirectory;
    const person=directory?.personnel.find(row=>row.personId===personId);
    if(!person||person.linkedEmployeeId||person.conflictingEmailEmployeeId||
       (person.conflictingEmployeeId&&person.conflictingEmployeeId!==person.matchingUnlinkedEmployeeId))
      throw Error('Select an available verified person.');
    const employee=latest.employees.find(row=>row.id===person.matchingUnlinkedEmployeeId);
    if(employee&&!employee.active)throw Error('Reactivate the existing employee before linking.');
    const ids=new Set(latest.employees.map(row=>row.id));
    return personnelWrite('employee_evaluation_link_personnel_v1',
      {p_person_id:personId,p_employee_id:employee?.id??null,p_expected_revision:employee?.revision??null},
      row=>row.linked===true&&row.revision===(employee?employee.revision+1:2)&&
      (employee?row.id===employee.id:!ids.has(row.id)));
  }
  function assignDepartment(employeeId,departmentId){
    const employee=latest?.employees.find(row=>row.id===employeeId);
    const department=latest?.personnelDirectory?.departments.find(row=>row.id===departmentId);
    if(!employee||!department)throw Error('Select an employee and canonical department.');
    return personnelWrite('employee_evaluation_assign_department_v1',
      {p_employee_id:employeeId,p_expected_revision:employee.revision,p_department_id:departmentId},
      row=>row.id===employeeId&&row.dda_department_id===departmentId&&row.department===department.name&&
      [employee.revision,employee.revision+1].includes(row.revision));
  }
  function changeLinkedLifecycle(employeeId,active){
    const employee=latest?.employees.find(row=>row.id===employeeId);
    const link=latest?.personnelDirectory?.employees.find(row=>row.id===employeeId);
    if(!employee||!link?.linked||typeof active!=='boolean')throw Error('Select a linked employee.');
    return personnelWrite('employee_evaluation_linked_lifecycle_v1',
      {p_employee_id:employeeId,p_expected_revision:employee.revision,p_active:active},
      row=>row.id===employeeId&&row.active===active&&row.revision===employee.revision+Number(employee.active!==active));
  }
  let ddaRepository=null,ddaLatest=null;
  function dda(){
    if(!ddaRepository)ddaRepository=createActivityRepository({auth,api,workspaceId,storage:storage??globalThis.localStorage});
    return ddaRepository;
  }
  async function loadSharedDepartments(){
    checkSession();ddaLatest=null;
    if(writing||latest?.scope!=='management'||!latest.personnelDirectory)throw Error('Refresh the personnel directory first.');
    const base=latest;
    const snapshot=await dda().load(workspaceId);
    checkSession();
    if(latest!==base||writing)throw Error('Directory changed; refresh.');
    ddaLatest=snapshot;
    return {departments:snapshot.directory.departments,recoveries:snapshot.recoveries??[]};
  }
  async function saveSharedDepartment(input,id=''){
    checkSession();
    if(writing||latest?.scope!=='management'||!latest.personnelDirectory||!ddaLatest)
      throw Error('Load the shared department catalog first.');
    const prior=ddaLatest;
    const record=buildDepartment(prior.directory,input,id);
    const requestId=crypto.randomUUID();
    writing=true;latest=null;ddaLatest=null;
    try{
      const result=await dda().mutate({workspaceId,requestId,expectedRevision:prior.revision,action:'save-department',record});
      checkSession();
      if(!result.directory.departments.some(row=>row.id===record.id&&row.name===record.name&&
        (row.parentId??null)===record.parentId&&(row.short??'')===record.short))
        throw Error('Shared department change was not confirmed.');
      return record;
    }finally{writing=false;}
  }
  return {isSnapshotCurrent,invalidateSnapshot,probeSnapshot,load,save,saveEvaluationV3,reviewEvaluation,savePeriodSettings,loadPersonnel,linkPersonnel,assignDepartment,changeLinkedLifecycle,loadSharedDepartments,saveSharedDepartment};
}
