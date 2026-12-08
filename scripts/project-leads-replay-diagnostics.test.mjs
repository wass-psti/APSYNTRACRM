import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeDumpDifference } from './project-leads-replay-diagnostics.mjs';

const block = (name, body) => '-- Name: ' + name + '; Type: TABLE DATA; Schema: public; Owner: postgres\n' + body + '\n';

test('equal dumps retain strict equality', () => {
  const dump = block('items', 'fixture');
  const result = describeDumpDifference(dump, dump);
  assert.equal(result.equal, true);
  assert.equal(result.changedCount, 0);
  assert.equal(result.firstOrderDifference, null);
});
test('changed records are identified without emitting record contents', () => {
  const result = describeDumpDifference(block('items', 'private-before'), block('items', 'private-after'));
  assert.equal(result.equal, false);
  assert.equal(result.changedCount, 1);
  assert.match(result.changed[0].name, /items/);
  assert.doesNotMatch(JSON.stringify(result), /private-before|private-after/);
});
test('order-only changes remain failures and have explicit evidence', () => {
  const a = block('a', '1');
  const b = block('b', '2');
  const result = describeDumpDifference(a + b, b + a);
  assert.equal(result.equal, false);
  assert.equal(result.changedCount, 0);
  assert.equal(result.firstOrderDifference.index, 1);
});
test('detail is bounded and duplicate identities are retained', () => {
  const a = Array.from({ length: 40 }, (_, i) => block('item' + i, 'a')).join('');
  const b = Array.from({ length: 40 }, (_, i) => block('item' + i, 'b')).join('');
  const result = describeDumpDifference(a, b);
  assert.equal(result.changedCount, 40);
  assert.equal(result.changed.length, 25);
  assert.equal(describeDumpDifference(block('x', '1') + block('x', '2'), block('x', '1')).changedCount, 1);
});
test('trailing newline and preamble changes are never ignored', () => {
  const a = block('a', '1');
  assert.equal(describeDumpDifference(a, a.trimEnd()).equal, false);
  assert.equal(describeDumpDifference('start\n'+a, 'other\n'+a).changed[0].name, '<preamble>');
});
