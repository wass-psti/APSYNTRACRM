import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateScore, classifyScore, FRAMEWORKS} from '../apps/EmployeeEvaluation/domain/scoring.js';

for (const [framework, count] of Object.entries(FRAMEWORKS)) {
  test(framework + ' validates complete integer ratings', () => {
    assert.equal(calculateScore(framework, Array(count).fill(1)), 1);
    assert.equal(calculateScore(framework, Array(count).fill(5)), 5);
    assert.throws(() => calculateScore(framework, Array(count - 1).fill(3)));
    for (const invalid of [0, 6, 2.5, '3', null, NaN, undefined]) {
      assert.throws(() => calculateScore(framework, [invalid, ...Array(count - 1).fill(3)]));
    }
    assert.throws(() => calculateScore(framework, Array(count)));
  });
}
test('unweighted arithmetic and rounding', () => {
  assert.equal(calculateScore('staff-v3', [...Array(5).fill(4), ...Array(5).fill(5)]), 4.5);
  assert.equal(calculateScore('leadership-v3', [...Array(7).fill(4), ...Array(8).fill(3)]), 3.47);
  assert.equal(calculateScore('quick-v3', [...Array(4).fill(4), ...Array(3).fill(3)]), 3.57);
  assert.throws(() => calculateScore('legacy-weighted', Array(15).fill(5)));
});
test('classification boundaries', () => {
  for (const [score, label] of [[0,'Not Evaluated'],[1,'Needs Improvement'],[2.49,'Needs Improvement'],[2.5,'Fair'],[3.49,'Fair'],[3.5,'Good'],[4.49,'Good'],[4.5,'Excellent'],[5,'Excellent']]) {
    assert.equal(classifyScore(score), label);
  }
  for (const invalid of [-1, 6, NaN, Infinity, '4']) assert.throws(() => classifyScore(invalid));
});
