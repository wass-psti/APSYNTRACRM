import test from 'node:test';
import assert from 'node:assert/strict';
import {describeStoredEvaluation,historicalAverage} from '../apps/EmployeeEvaluation/domain/historical-scoring.js';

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
