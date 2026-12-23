import test from 'node:test';
import assert from 'node:assert/strict';
import {describeStoredEvaluation,historicalAverage,performanceGroups,periodCompletion,individualTrends} from '../apps/EmployeeEvaluation/domain/historical-scoring.js';

const legacy={status:'Finalized',overall_score:4.3,ratings:{c1:1}};
const staff={status:'Submitted',overall_score:3.47,framework_key:'staff-v3',
  criteria_version:'v3-source-catalog-2',scoring_model:'unweighted-v3'};
test('legacy scores retain stored values and never become V3 averages',()=>{
  const view=describeStoredEvaluation(legacy);
  assert.equal(view.label,'Legacy weighted');
  assert.equal(view.criteriaVersion,'legacy-v2');
  assert.equal(view.score,4.3);
  assert.equal(historicalAverage([legacy],'staff-v3','v3-source-catalog-2'),null);
});
test('historical averages include only completed records of the same scoring generation and criteria version',()=>{
  const rows=[legacy,staff,{...staff,overall_score:4.5},
    {...staff,criteria_version:'v3-source-catalog-1',overall_score:5},
    {...staff,framework_key:'leadership-v3',overall_score:1},
    {...staff,status:'Draft',overall_score:1},
    {...staff,status:'Returned',overall_score:1},
    {...staff,scoring_model:'weighted-v2',overall_score:1}];
  assert.equal(historicalAverage(rows,'staff-v3','v3-source-catalog-2'),3.99);
  assert.equal(historicalAverage(rows,'legacy-weighted-v2','legacy-v2'),4.3);
  assert.equal(historicalAverage([], 'staff-v3','v3-source-catalog-2'),null);
});
test('unknown or incompatible scoring models do not masquerade as V3 scores',()=>{
  for (const row of [
    {...staff,scoring_model:'weighted-v2'},
    {...staff,criteria_version:null},
    {...staff,framework_key:'unexpected-model'},
    {...staff,overall_score:7},
    {...staff,overall_score:'invalid'}
  ]) {
    assert.equal(describeStoredEvaluation(row).score,null);
  }
  assert.throws(()=>historicalAverage(null,'staff-v3','v3-source-catalog-2'));
});

test('department aggregates use stored context and separate versions',()=>{
 const rows=[{...staff,department_snapshot:{id:'ENG',name:'Engineering'}},{...staff,department_snapshot:{id:'ENG',name:'Engineering'},overall_score:4.53},{...staff,criteria_version:'v3-old',department_snapshot:{id:'ENG',name:'Engineering'}},legacy,{...staff,status:'Draft'}];
 const groups=performanceGroups(rows);
 assert.equal(groups.length,3);
 assert.equal(groups[0].average,4);
 assert.equal(groups[0].count,2);
 assert.equal(groups[2].department,'Historical department unavailable');
});
test('completion excludes self, inactive and out-of-team employees and deduplicates',()=>{
 const employees=[{id:'a',active:true},{id:'b',active:true,supervisor_id:'a'},{id:'c',active:true,supervisor_id:'x'},{id:'d',active:false,supervisor_id:'a'}];
 const snapshot={scope:'team',actor:employees[0],employees,settings:{active_period:'P'},evaluations:[{...staff,employee_id:'b',period:'P'},{...staff,employee_id:'b',period:'P'},{...staff,employee_id:'c',period:'P'}]};
 assert.deepEqual(periodCompletion(snapshot),{active:1,completed:1});
 assert.equal(periodCompletion({...snapshot,settings:null}),null);
});
test('individual trends are chronological and never combine scoring generations',()=>{
 const rows=[{...staff,period:'P2',created_at:'2026-02-01'},{...staff,period:'P1',created_at:'2026-01-01'},{...staff,status:'Returned'},{...legacy,period:'P0',created_at:'2025-01-01'}];
 const groups=individualTrends(rows);
 assert.equal(groups.length,2);
 assert.deepEqual(groups[0].points.map(p=>p.period),['P1','P2']);
});
