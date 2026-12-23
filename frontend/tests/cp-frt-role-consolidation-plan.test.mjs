import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TARGET_ROLE_LABELS, proposedFundTrackerRole, summarizeFundTrackerRoleInventory
} from '../../scripts/frt-role-consolidation-plan.mjs';

test('approved role vocabulary contains exactly three labels and maps all four legacy codes', () => {
  assert.deepEqual(Object.values(TARGET_ROLE_LABELS), [
    'System Admin', 'Finance / Executive', 'Employee / Requestor'
  ]);
  assert.equal(proposedFundTrackerRole('GENERAL_MANAGER'), 'SYSTEM_ADMIN');
  assert.equal(proposedFundTrackerRole('FINANCE_MANAGER'), 'FINANCE_EXECUTIVE');
  assert.equal(proposedFundTrackerRole('FINANCE_APPROVER'), 'FINANCE_EXECUTIVE');
  assert.equal(proposedFundTrackerRole('REQUESTOR'), 'EMPLOYEE_REQUESTOR');
});

test('unknown and workflow-perspective labels never become assignable roles', () => {
  for (const role of ['Finance / Approver / GM', 'admin', 'constructor', '', null]) {
    assert.equal(proposedFundTrackerRole(role), null);
  }
});

test('inventory preserves enabled/disabled totals and separate legacy finance counts', () => {
  const rows = [
    {role:'GENERAL_MANAGER', enabled:true, count:2},
    {role:'FINANCE_MANAGER', enabled:true, count:3},
    {role:'FINANCE_APPROVER', enabled:false, count:4},
    {role:'REQUESTOR', enabled:true, count:5},
    {role:'REQUESTOR', enabled:false, count:6},
    {role:'UNKNOWN', enabled:true, count:1}
  ];
  const result = summarizeFundTrackerRoleInventory(rows);
  assert.equal(result.total, 21);
  assert.equal(result.unknown, 1);
  assert.deepEqual(result.proposed, {
    SYSTEM_ADMIN:{enabled:2,disabled:0},
    FINANCE_EXECUTIVE:{enabled:3,disabled:4},
    EMPLOYEE_REQUESTOR:{enabled:5,disabled:6}
  });
  assert.deepEqual(result.legacy.FINANCE_MANAGER, {enabled:3,disabled:0});
  assert.deepEqual(result.legacy.FINANCE_APPROVER, {enabled:0,disabled:4});
  assert.equal(result.financeCapabilityReviewRequired, true);
  assert.equal(result.activationApproved, false);
});

test('empty or disabled-only finance inventories never approve activation', () => {
  for (const rows of [[], [{role:'FINANCE_MANAGER',enabled:false,count:2}]]) {
    const result = summarizeFundTrackerRoleInventory(rows);
    assert.equal(result.financeCapabilityReviewRequired, false);
    assert.equal(result.activationApproved, false);
  }
});

test('invalid aggregate rows are rejected rather than silently dropped', () => {
  for (const rows of [null, [null], [{role:'REQUESTOR',enabled:'true',count:1}],
    [{role:'REQUESTOR',enabled:true,count:-1}],
    [{role:'REQUESTOR',enabled:true,count:1.5}],
    [{role:'REQUESTOR',enabled:true,count:Number.MAX_SAFE_INTEGER},
      {role:'REQUESTOR',enabled:true,count:1}]]) {
    assert.throws(() => summarizeFundTrackerRoleInventory(rows), TypeError);
  }
});
