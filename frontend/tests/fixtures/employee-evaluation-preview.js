import {mountEmployeeEvaluationApplication} from '../../employee-evaluation-application.js';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspace_id} from '../../workspace-identity.js';
const actor={id:'a',name:'Fixture Admin',workspace_id,role:'admin',active:true,department:'engineering',employee_code:'SYN-001'};
const staff={id:'b',name:'Fixture Finance',workspace_id,role:'employee',active:true,department:'finance',employee_code:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'};
const auth={isSignedIn:true,userId:'fixture-auth'};
const api={async rpc(name){
 if(window.fixtureFailure)throw Error('Fixture failure');
 const current=window.fixtureSupervisor?{...actor,role:'supervisor'}:actor;
 const report=window.fixtureNonstandard?{...staff,department:'QA ONLY'}:staff;
 if(name==='employee_evaluation_my_snapshot')return {schemaVersion:2,employee:current,evaluations:[]};
 if(name==='employee_evaluation_management_snapshot')return {schemaVersion:2,actor:current,employees:[current,{...report,supervisor_id:actor.id}],evaluations:[],settings:{}};
 throw Error('Unexpected RPC');
}};
mountEmployeeEvaluationApplication(document.querySelector('#app'),{auth,api,workspaceId:workspace_id});
