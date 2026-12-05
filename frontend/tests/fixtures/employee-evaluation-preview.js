import {mountEmployeeEvaluationApplication} from '../../employee-evaluation-application.js';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspace_id} from '../../workspace-identity.js';
import {getVersionedCriteria,NEXT_CATALOG_VERSION} from '../../apps/EmployeeEvaluation/domain/versioned-criteria-candidate.js';
const evaluations=[];
// Read-only test observation; never used by the application.
window.fixtureEvaluationReadback=()=>structuredClone(evaluations);
const actor={id:'a',name:'Fixture Admin',workspace_id,role:'admin',active:true,department:'engineering',employee_code:'SYN-001',email:'admin@example.invalid',revision:1};
const staff={id:'b',name:'Fixture Finance',workspace_id,role:'employee',active:true,department:'finance',dda_department_id:'FIN',employee_code:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',email:'staff@example.invalid',revision:1,supervisor_id:actor.id};
const rows=[actor,staff];
const generalAdministration={id:'ga',name:'Fixture General Administration',workspace_id,role:'employee',active:true,
 department:'General Administration',dda_department_id:'22697eee-835e-47be-ab93-85fcec6f5609',employee_code:'SYN-GA',
 email:'ga@example.invalid',revision:1,supervisor_id:actor.id};
let next=0;
const periodSettings={workspace_id,active_period:'FY2026',evaluation_window:'Closed',window_open_date:null,window_close_date:null,grace_period_days:3,revision:1};
const linked=new Map([['p-admin','a'],['p-staff','b']]);
const departments=[{id:'ENG',name:'Engineering',parentId:null,short:'ENG'},{id:'FIN',name:'Finance',parentId:null,short:'FIN'}];
const people=[{personId:'p-admin',name:actor.name,email:actor.email,employeeCode:actor.employee_code,departmentId:'ENG',department:'Engineering'},
 {personId:'p-staff',name:staff.name,email:staff.email,employeeCode:staff.employee_code,departmentId:'FIN',department:'Finance'},
 {personId:'p-new',name:'Verified New Personnel',email:'verified@example.invalid',employeeCode:'VERIFIED-001',departmentId:'ENG',department:'Engineering'},
 {personId:'p-bulk',name:'Verified Bulk Personnel',email:'bulk@example.invalid',employeeCode:'VERIFIED-BULK',departmentId:'FIN',department:'Finance'}];
let ddaRevision=0;const receipts=new Map();
const ddaSnapshot=()=>({workspaceId:workspace_id,revision:ddaRevision,directory:{departments,people:[],unassigned:[]},categories:[],records:[]});
const auth={isSignedIn:true,userId:'fixture-auth'};
const teamA={id:'10000000-0000-4000-8000-000000000001',name:'Fixture Project A'};
const teamB={id:'10000000-0000-4000-8000-000000000002',name:'Fixture Project B'};
const organization=employees=>window.fixtureOrganization?{organization:{contract:'cp-ee-organization-v1',workspaceId:workspace_id,actorId:auth.userId,
 rows:employees.filter(row=>row.id==='a'||row.id==='b').map(row=>({employeeId:row.id,departmentName:row.id==='a'?'Engineering':'Finance and Accounting',teams:row.id==='a'?[teamA]:window.fixtureMoved?[teamB]:[teamA,teamB]}))}}:{};
window.fixtureSnapshotReads=0;
const api={async rpc(name,args){
 if(name==='employee_evaluation_my_snapshot'||name==='employee_evaluation_management_snapshot')window.fixtureSnapshotReads++;
 if(window.fixtureFailure)throw Error('Fixture failure');
 const current=window.fixtureSupervisor?{...actor,role:'supervisor'}:actor;
 const report=window.fixtureNonstandard?{...staff,department:'QA ONLY'}:staff;
 const selectionRows=window.fixtureReferenceRoster?[actor,{...staff,supervisor_id:'fixture-supervisor'},
 {id:'fixture-supervisor',name:'Fixture Supervisor',workspace_id,role:'supervisor',active:true,department:'finance',dda_department_id:'FIN',employee_code:'SYN-SUP',revision:1},
 {id:'fixture-empty',name:'Fixture Empty Supervisor',workspace_id,role:'supervisor',active:true,department:'engineering',dda_department_id:'ENG',employee_code:'SYN-EMPTY',revision:1}]:rows;
 const scopedRows=window.fixtureSupervisor?[current,report]:[...selectionRows,...(window.fixtureGeneralAdministration?[generalAdministration]:[])];
 if(name==='employee_evaluation_my_snapshot')return structuredClone({schemaVersion:2,employee:current,evaluations:[],...organization([current])});
 if(name==='employee_evaluation_management_snapshot')return structuredClone({schemaVersion:2,actor:current,employees:scopedRows,evaluations:window.fixtureSupervisor?evaluations.filter(row=>row.employee_id===report.id):evaluations,settings:window.fixtureSettingsEnabled?{...periodSettings,...(window.fixtureNewCatalog?{assessment_catalog_version:NEXT_CATALOG_VERSION}:{})}:{},...organization(scopedRows)});
 if(name==='employee_evaluation_save_v3'){
  const input=args.p_input,target=rows.find(row=>row.id===input.employeeId);
  let row=evaluations.find(row=>row.id===input.id);
  if(input.id&&(!row||row.revision!==input.revision))throw Error('EMPLOYEE_EVAL_REVISION_CONFLICT');
  if(!row){
   if(evaluations.some(row=>row.employee_id===target.id&&row.period===input.period&&(!window.fixtureNewCatalog||row.framework_key===input.frameworkKey)))throw Error('Duplicate evaluation');
   row={id:'evaluation-'+(++next),workspace_id,employee_id:target.id,evaluator_id:current.id,period:input.period,framework_key:input.frameworkKey,criteria_version:input.criteriaVersion,scoring_model:'unweighted-v3',revision:0,created_at:new Date().toISOString(),criteria_snapshot:getVersionedCriteria(input.criteriaVersion,input.frameworkKey,target.dda_department_id),employee_snapshot:{id:target.id,name:target.name,jobTitle:target.job_title},evaluator_snapshot:{id:current.id,name:current.name},department_snapshot:{id:target.dda_department_id,name:target.department}};
   evaluations.push(row);
  }
  const values=Object.values(input.ratings);
  Object.assign(row,{ratings:structuredClone(input.ratings),status:input.status,comments:input.comments,strengths:input.strengths,improvements:input.improvements,recommendation:input.recommendation,overall_score:values.length?Math.round(values.reduce((a,b)=>a+b,0)*100/values.length)/100:0,revision:row.revision+1});
  return structuredClone(row);
 }
 if(name==='employee_evaluation_review_transition'){
  const row=evaluations.find(row=>row.id===args.p_evaluation_id);
  if(!row||row.revision!==args.p_expected_revision)throw Error('EMPLOYEE_EVAL_REVISION_CONFLICT');
  const allowed=row.status==='Submitted'?['Reviewed','Returned']:row.status==='Reviewed'?['Finalized','Returned']:[];
  if(!allowed.includes(args.p_target_status))throw Error('Invalid transition');
  Object.assign(row,{status:args.p_target_status,review_comment:args.p_review_comment,revision:row.revision+1});
  return structuredClone(row);
 }
 if(name==='employee_evaluation_update_settings'){
  const patch=args.p_patch;
  if(patch.revision!==periodSettings.revision)throw Error('EMPLOYEE_EVAL_REVISION_CONFLICT');
  for(const [key,column] of Object.entries({
    activePeriod:'active_period',evaluationWindow:'evaluation_window',
    windowOpenDate:'window_open_date',windowCloseDate:'window_close_date',
    gracePeriodDays:'grace_period_days'
  })){
    if(Object.hasOwn(patch,key))periodSettings[column]=patch[key];
  }
  periodSettings.revision++;
  return structuredClone(periodSettings);
 }
 if(name==='employee_evaluation_personnel_snapshot_v1')return structuredClone({contract:'cp-ee-personnel-v1',workspaceId:workspace_id,
  employees:rows.map(row=>({id:row.id,linked:[...linked.values()].includes(row.id),revision:row.revision,departmentId:row.dda_department_id??null})),
  personnel:people.map(row=>({...row,linkedEmployeeId:linked.get(row.personId)??null,matchingUnlinkedEmployeeId:null})),departments});
 if(name==='employee_evaluation_link_personnel_v1'){
  const person=people.find(row=>row.personId===args.p_person_id);
  if(linked.has(person.personId))throw Error('Already linked');
  const row={id:'linked-'+(++next),workspace_id,revision:2,role:'employee',active:true,name:person.name,email:person.email,
   employee_code:person.employeeCode,department:person.department,dda_department_id:person.departmentId};
  rows.push(row);linked.set(person.personId,row.id);return {...row,linked:true};
 }
 if(name==='employee_evaluation_assign_department_v1'||name==='employee_evaluation_linked_lifecycle_v1'){
  const row=rows.find(row=>row.id===args.p_employee_id);
  if(row.revision!==args.p_expected_revision)throw Error('EMPLOYEE_EVAL_REVISION_CONFLICT');
  if(name.endsWith('assign_department_v1')){row.dda_department_id=args.p_department_id;row.department=departments.find(d=>d.id===args.p_department_id).name;}
  else row.active=args.p_active;
  row.revision++;return {...row};
 }
 if(name==='dda_snapshot_v1')return structuredClone(ddaSnapshot());
 if(name==='dda_submit_v1'){
  const prior=receipts.get(args.p_request_id);
  if(prior)return structuredClone({...ddaSnapshot(),...prior,replayed:true});
  if(args.p_expected_revision!==ddaRevision||args.p_action!=='save-department')throw Error('Unexpected DDA command');
  const record=args.p_record,index=departments.findIndex(row=>row.id===record.id);
  if(index<0)departments.push(record);else departments[index]=record;
  ddaRevision++;const receipt={acknowledgedRequestId:args.p_request_id,acknowledgedRevision:ddaRevision};receipts.set(args.p_request_id,receipt);
  return structuredClone({...ddaSnapshot(),...receipt});
 }
 if(name==='employee_evaluation_create_employee'||name==='employee_evaluation_update_employee'){
  if(window.fixtureWriteFailure)throw Error('EMPLOYEE_EVAL_REVISION_CONFLICT');
  const input=args.p_input??args.p_patch;
  const row=args.p_input?{id:'new-'+(++next),workspace_id,revision:0,role:'employee'}:rows.find(r=>r.id===args.p_id);
  for(const [key,column] of Object.entries({name:'name',employeeCode:'employee_code',email:'email',jobTitle:'job_title',department:'department',supervisorId:'supervisor_id',active:'active'}))if(Object.hasOwn(input,key))row[column]=input[key];
  row.revision++;if(args.p_input)rows.push(row);return {...row};
 }
 throw Error('Unexpected RPC');
}};
mountEmployeeEvaluationApplication(document.querySelector('#app'),{auth,api,workspaceId:workspace_id});
