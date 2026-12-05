import test from 'node:test';
import assert from 'node:assert/strict';
import {GENERAL_ADMINISTRATION_DEPARTMENT_ID} from '../apps/EmployeeEvaluation/domain/versioned-criteria-candidate.js';
import {staffCatalogStatus,evaluationReadiness} from '../apps/EmployeeEvaluation/domain/readiness.js';
test('readiness distinguishes missing, unsupported and policy-excluded departments without substituting current Teams data',()=>{
 const employees=[{id:'a',active:true,role:'admin',name:'Admin',department:'Engineering',organizationalDepartment:'Engineering'},
 {id:'s',active:true,role:'supervisor',name:'Supervisor',dda_department_id:'FIN'},
 {id:'b',active:true,role:'employee',name:'Staff',dda_department_id:'IT',supervisor_id:'s'},
 {id:'ga',active:true,role:'employee',name:'General Administration',department:'General Administration',dda_department_id:GENERAL_ADMINISTRATION_DEPARTMENT_ID},
 {id:'c',active:false,role:'employee',name:'Inactive',dda_department_id:'ENG'}];
 const result=evaluationReadiness({employees,settings:{active_period:'Not configured',evaluation_window:'Closed'}});
 assert.equal(result.active,4);assert.equal(result.ready,1);assert.equal(result.excluded,1);
 assert.equal(result.missing,1);assert.equal(result.unsupported,1);
 assert.equal(result.supervisors,1);assert.equal(result.assigned,1);assert.equal(result.assignedToSupervisor,1);
 assert.equal(result.window,'Closed');assert.equal(staffCatalogStatus(employees[0]).key,'missing');
 assert.equal(staffCatalogStatus(employees[3],{}).key,'excluded');
 assert.equal(employees[0].dda_department_id,undefined);
});
