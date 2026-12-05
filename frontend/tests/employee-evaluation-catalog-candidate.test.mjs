import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CATALOG_VERSION,getStaffCriteria,getLeadershipCriteria} from '../apps/EmployeeEvaluation/domain/criteria.js';
import {NEXT_CATALOG_VERSION,GENERAL_ADMINISTRATION_DEPARTMENT_ID,isStaffEvaluationExcluded,getVersionedCriteria} from '../apps/EmployeeEvaluation/domain/versioned-criteria-candidate.js';
import {calculateScore} from '../apps/EmployeeEvaluation/domain/scoring.js';
const next=NEXT_CATALOG_VERSION;
const get=(framework,department)=>getVersionedCriteria(next,framework,department);
test('approved catalog preserves original versions, excludes OJT and covers all three frameworks',()=>{
 for(const dept of ['ENG','FIN','HR','ML','SALES']) {
  assert.deepEqual(get('staff-v3',dept),getStaffCriteria(dept));
  assert.deepEqual(getVersionedCriteria(CATALOG_VERSION,'staff-v3',dept),getStaffCriteria(dept));
 }
 assert.equal(getVersionedCriteria(CATALOG_VERSION,'staff-v3','IT'),null);
 assert.equal(getVersionedCriteria(CATALOG_VERSION,'quick-v3',null),null);
 assert.deepEqual(getVersionedCriteria(CATALOG_VERSION,'leadership-v3',null),getLeadershipCriteria());
 assert.equal(get('staff-v3','OJT'),null);
 assert.equal(get('staff-v3',GENERAL_ADMINISTRATION_DEPARTMENT_ID),null);
 assert.equal(isStaffEvaluationExcluded(GENERAL_ADMINISTRATION_DEPARTMENT_ID),true);
 assert.equal(isStaffEvaluationExcluded({department:'General Administration'}),true);
 assert.equal(get('quick-v3',null).length,7);
 assert.equal(get('leadership-v3',null).length,15);
 assert.equal(get('staff-v3','OJT_PENDING'),null);
 assert.equal(get('ojt-v3','IT'),null);
 assert.equal(getVersionedCriteria('unknown','staff-v3','ENG'),null);
 for(const [framework,dept,count] of [['staff-v3','IT',10],['quick-v3',null,7],['leadership-v3',null,15]]) {
  const catalog=get(framework,dept);
  assert.equal(catalog.length,count);
  assert.equal(new Set(catalog.map(row=>row.id)).size,count);
  assert.ok(catalog.every(row=>row.description));
  assert.equal(calculateScore(framework,catalog.map(()=>4)),4);
 }
 assert.deepEqual(get('leadership-v3',null).map(row=>row.id),getLeadershipCriteria().map(row=>row.id));
 assert.equal(get('quick-v3',null).filter(row=>row.scope==='technical').length,3);
 assert.equal(get('quick-v3',null).filter(row=>row.scope==='professional').length,4);
});
test('candidate SQL catalog matches the frontend catalog exactly',()=>{
 const sql=readFileSync(new URL('../../sql/cp-ee-crm-04b-framework-catalog-CANDIDATE-NOT-APPLIED.sql',import.meta.url),'utf8');
 for(const [framework,dept] of [['staff-v3','IT'],['quick-v3',null],['leadership-v3',null]]) {
  const line=sql.split('\n').find(row=>row.includes("p_framework='"+framework+"'")&&row.includes("::jsonb"));
  assert.ok(line);
  assert.deepEqual(JSON.parse(line.match(/THEN '(.+)'::jsonb/)[1].replaceAll("''","'")),get(framework,dept));
 }
 assert.match(sql,/v_current\.criteria_version IS DISTINCT FROM v_version/);
 assert.match(sql,/v_current\.criteria_snapshot IS DISTINCT FROM v_catalog/);
});
