import assert from 'node:assert/strict';
import test from 'node:test';
import { isCatalogFixtureOrderValid } from './m45-replay-catalog-order.mjs';

const anchor = '20261203100000';
const membership = '20261203100001';
const routine = '20261203100002';
const valid = versions => isCatalogFixtureOrderValid(versions, membership, routine);

test('certified production anchor remains valid', () => assert.equal(valid(['20261203091000', anchor]), true));
test('later TimeTracker and INTRACOM versions remain ordered', () => {
  assert.equal(valid([anchor, '20261203120000', '20261203120001', '20261203120002', '20261203120003']), true);
});
test('missing historical anchor fails', () => assert.equal(valid(['20261203120000']), false));
test('registered version colliding with either fixture fails', () => {
  assert.equal(valid([anchor, membership]), false);
  assert.equal(valid([anchor, routine]), false);
});
test('misordered fixture versions fail', () => {
  assert.equal(isCatalogFixtureOrderValid([anchor], anchor, routine), false);
  assert.equal(isCatalogFixtureOrderValid([anchor], routine, membership), false);
});
