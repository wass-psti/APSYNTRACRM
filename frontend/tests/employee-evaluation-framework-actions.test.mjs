import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluationPeriodActions} from '../apps/EmployeeEvaluation/domain/reference-views.js';
import {CATALOG_VERSION,getStaffCriteria,getLeadershipCriteria} from '../apps/EmployeeEvaluation/domain/criteria.js';
const actor={id:'a',role:'admin',active:true},employee={id:'e',active:true};
const draft={id:'staff',employee_id:'e',evaluator_id:'a',period:'2026',status:'Draft',framework_key:'staff-v3',criteria_version:CATALOG_VERSION,scoring_model:'unweighted-v3',criteria_snapshot:getStaffCriteria('ENG')};
const leadership={...draft,id:'leadership',framework_key:'leadership-v3',criteria_snapshot:getLeadershipCriteria()};
const snapshot={scope:'management',actor,settings:{active_period:'2026',evaluation_window:'Open'},evaluations:[leadership,draft]};
test('resume selects the requested framework and never silently opens a different draft',()=>{
 assert.deepEqual(evaluationPeriodActions(snapshot,employee,'staff-v3').resumable.map(row=>row.id),['staff']);
 assert.deepEqual(evaluationPeriodActions(snapshot,employee,'leadership-v3').resumable.map(row=>row.id),['leadership']);
 assert.equal(evaluationPeriodActions(snapshot,employee).resumable.length,2);
 assert.equal(evaluationPeriodActions(snapshot,employee,'quick-v3').resumable.length,0);
 assert.equal(evaluationPeriodActions({...snapshot,evaluations:[leadership]},employee,'staff-v3').canCreate,false);
 assert.equal(evaluationPeriodActions({...snapshot,evaluations:[]},employee,'staff-v3').canCreate,true);
 assert.equal(evaluationPeriodActions({...snapshot,scope:'personal'},employee).resumable.length,0);
 assert.equal(evaluationPeriodActions({...snapshot,settings:{...snapshot.settings,evaluation_window:'Closed'}},employee).resumable.length,0);
});
