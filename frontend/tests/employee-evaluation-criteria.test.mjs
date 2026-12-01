import test from 'node:test';
import assert from 'node:assert/strict';
import {getStaffCriteria, getLeadershipCriteria, CATALOG_VERSION} from '../apps/EmployeeEvaluation/domain/criteria.js';

test('five staff frameworks have ten distinct criteria and shared universal factors', () => {
  const reference = getStaffCriteria('ENG').slice(5);
  for (const id of ['ENG','FIN','HR','ML','SALES']) {
    const criteria = getStaffCriteria(id);
    assert.equal(criteria.length, 10);
    assert.equal(new Set(criteria.map(c => c.id)).size, 10);
    assert.deepEqual(criteria.slice(5), reference);
  }
  assert.equal(getStaffCriteria('ENG')[0].id, 'tech_competence');
  assert.match(getStaffCriteria('ENG')[0].description,/PLC\/SCADA programming/);
  assert.match(getStaffCriteria('FIN')[0].description,/ledger entries/);
  assert.match(getStaffCriteria('HR')[0].description,/Philippine Labor Code/);
  assert.match(getStaffCriteria('ML')[0].description,/3-quotation rule/);
  assert.match(getStaffCriteria('SALES')[0].description,/sales quotas/);
  assert.equal(getStaffCriteria('FIN')[0].id, 'accuracy');
  assert.equal(getStaffCriteria('HR')[0].id, 'hr_compliance');
  assert.equal(getStaffCriteria('ML')[0].id, 'procurement');
  assert.equal(getStaffCriteria('SALES')[0].id, 'performance');
  assert.equal(getStaffCriteria('ENG')[5].id, 'attendance');
  assert.equal(getStaffCriteria('ENG')[9].id, 'problem_solving');
  for (const id of ['IT','OJT_PENDING','unknown','__proto__',null]) assert.equal(getStaffCriteria(id), null);
});
test('leadership has fifteen stable distinct criteria', () => {
  const criteria = getLeadershipCriteria();
  assert.equal(criteria.length, 15);
  assert.equal(new Set(criteria.map(c => c.id)).size, 15);
  assert.deepEqual(criteria, getLeadershipCriteria());
  assert.equal(criteria[0].id, 'leadership');
  assert.equal(criteria[1].id, 'delegation');
  assert.equal(criteria[14].id, 'initiative');
  assert.equal(CATALOG_VERSION, 'v3-source-catalog-2');
});
