import {mountEmployeeEvaluationApplication} from '../../employee-evaluation-application.js';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspace_id} from '../../workspace-identity.js';
const actor={id:'a',name:'Fixture Admin',workspace_id,role:'admin',active:true,department:'engineering',employee_code:'SYN-001',email:'admin@example.invalid',revision:1};
const staff={id:'b',name:'Fixture Finance',workspace_id,role:'employee',active:true,department:'finance',employee_code:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',email:'staff@example.invalid',revision:1,supervisor_id:actor.id};
const rows=[actor,staff];let next=0;
const auth={isSignedIn:true,userId:'fixture-auth'};
const api={async rpc(name,args){
 if(window.fixtureFailure)throw Error('Fixture failure');
 const current=window.fixtureSupervisor?{...actor,role:'supervisor'}:actor;
 const report=window.fixtureNonstandard?{...staff,department:'QA ONLY'}:staff;
 if(name==='employee_evaluation_my_snapshot')return structuredClone({schemaVersion:2,employee:current,evaluations:[]});
 if(name==='employee_evaluation_management_snapshot')return structuredClone({schemaVersion:2,actor:current,employees:window.fixtureSupervisor?[current,report]:rows,evaluations:[],settings:{}});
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
