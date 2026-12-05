import test from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG_VERSION,getStaffCriteria} from '../apps/EmployeeEvaluation/domain/criteria.js';
import {NEXT_CATALOG_VERSION,GENERAL_ADMINISTRATION_DEPARTMENT_ID,isStaffEvaluationExcluded,activeCatalogVersion,getVersionedCriteria} from '../apps/EmployeeEvaluation/domain/versioned-criteria-candidate.js';
import {evaluationPeriodActions} from '../apps/EmployeeEvaluation/domain/reference-views.js';
import {buildEvaluationV3Input} from '../apps/EmployeeEvaluation/domain/evaluation-write.js';
import {staffCatalogStatus} from '../apps/EmployeeEvaluation/domain/readiness.js';
const actor={id:'a',role:'admin',active:true},employee={id:'e',active:true,dda_department_id:'IT'};
const settings={active_period:'2026',evaluation_window:'Open',assessment_catalog_version:NEXT_CATALOG_VERSION};
const oldDraft={id:'staff',employee_id:'e',evaluator_id:'a',period:'2026',status:'Draft',revision:1,framework_key:'staff-v3',criteria_version:CATALOG_VERSION,scoring_model:'unweighted-v3',criteria_snapshot:getStaffCriteria('ENG')};
const snapshot={scope:'management',actor,settings,evaluations:[oldDraft]};
test('signed catalog version controls independent creation without rewriting older drafts',()=>{
 assert.equal(activeCatalogVersion({}),CATALOG_VERSION);
 assert.deepEqual(evaluationPeriodActions(snapshot,employee).creatableFrameworks,['quick-v3','leadership-v3']);
 assert.deepEqual(evaluationPeriodActions(snapshot,employee).resumable.map(row=>row.id),['staff']);
 assert.equal(evaluationPeriodActions(snapshot,employee,'staff-v3').canCreate,false);
 assert.deepEqual(evaluationPeriodActions({...snapshot,evaluations:[{...oldDraft,framework_key:null}]},employee).creatableFrameworks,['staff-v3','quick-v3','leadership-v3']);
 assert.equal(evaluationPeriodActions({...snapshot,settings:{...settings,assessment_catalog_version:'future'}},employee).canCreate,false);
 assert.equal(evaluationPeriodActions({...snapshot,settings:{...settings,evaluation_window:'Closed'}},employee).resumable.length,0);
 assert.equal(evaluationPeriodActions({...snapshot,scope:'personal'},employee).canCreate,false);
 assert.equal(staffCatalogStatus(employee,settings).key,'ready');
 assert.equal(staffCatalogStatus(employee,{}).key,'unsupported');
});
test('General Administration is explicitly excluded from Staff while Quick and Leadership remain available',()=>{
 const ga={id:'ga',active:true,role:'employee',department:'General Administration',dda_department_id:GENERAL_ADMINISTRATION_DEPARTMENT_ID};
 const gaSnapshot={...snapshot,evaluations:[]};
 assert.equal(isStaffEvaluationExcluded(ga),true);
 assert.equal(staffCatalogStatus(ga,settings).key,'excluded');
 assert.deepEqual(evaluationPeriodActions(gaSnapshot,ga).creatableFrameworks,['quick-v3','leadership-v3']);
 const legacySnapshot={...gaSnapshot,settings:{...settings,assessment_catalog_version:CATALOG_VERSION}};
 assert.deepEqual(evaluationPeriodActions(legacySnapshot,ga).creatableFrameworks,['leadership-v3']);
 const historicalStaff={...oldDraft,employee_id:ga.id,criteria_version:NEXT_CATALOG_VERSION,
  criteria_snapshot:getVersionedCriteria(NEXT_CATALOG_VERSION,'staff-v3','ENG')};
 const preservedSnapshot={...gaSnapshot,evaluations:[historicalStaff]};
 const actions=evaluationPeriodActions(preservedSnapshot,ga);
 assert.deepEqual(actions.resumable,[]);
 assert.deepEqual(actions.creatableFrameworks,['quick-v3','leadership-v3']);
 assert.equal(preservedSnapshot.evaluations[0],historicalStaff);
});
test('new and old requests carry the correct catalog version; Quick cannot be sent to the old server',()=>{
 const fields={frameworkKey:'quick-v3',status:'Submitted',ratings:Object.fromEntries(getVersionedCriteria(NEXT_CATALOG_VERSION,'quick-v3',null).map(row=>[row.id,4]))};
 assert.equal(buildEvaluationV3Input({actor,employee,settings,fields}).criteriaVersion,NEXT_CATALOG_VERSION);
 assert.throws(()=>buildEvaluationV3Input({actor,employee,settings:{active_period:'2026',evaluation_window:'Open'},fields}),/not yet available/);
 const input=buildEvaluationV3Input({actor,employee,settings,existing:oldDraft,fields:{frameworkKey:'staff-v3',status:'Draft',ratings:{attendance:4}}});
 assert.equal(input.criteriaVersion,CATALOG_VERSION);
 assert.equal(input.id,oldDraft.id);
});
