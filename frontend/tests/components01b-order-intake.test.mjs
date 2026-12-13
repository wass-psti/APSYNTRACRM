import test from 'node:test';
import assert from 'node:assert/strict';
import { filterOrderIntakeRows } from '../order-intake-read-state.js';
import { orderTablePage, sortOrderRows } from '../order-intake-search.js';

test('empty text and rejected structured filters skip search normalization', () => {
  let reads = 0;
  const row = {status: 'Closed', get notes() { reads++; return 'Client note'; }};
  const rows = [row];
  assert.equal(filterOrderIntakeRows(rows, {q: '  '})[0], row);
  assert.deepEqual(filterOrderIntakeRows(rows, {status: 'Processed,Delivered', q: 'note'}), []);
  assert.equal(reads, 0);
  assert.equal(filterOrderIntakeRows(rows, {status: 'Processed,Closed', q: 'NOTE'})[0], row);
  assert.equal(reads, 1);
});

test('numeric PO sorting preserves ties, page boundaries and the original array', () => {
  const rows = Object.freeze([
    {id:'c',po_number:'PO-10'}, {id:'b',po_number:'PO-2'},
    {id:'a',po_number:'PO-02'}, {id:'d',po_number:'PO-101'}
  ]);
  const sorted = sortOrderRows(rows, 'po-asc');
  assert.deepEqual(orderTablePage(sorted, 0, 2).rows, [rows[2], rows[1]]);
  assert.deepEqual(orderTablePage(sorted, 99, 2).rows, [rows[0], rows[3]]);
  assert.equal(rows[0].id, 'c');
});

test('amount sort parses once per row and preserves currency, precision, ties and missing values', () => {
  let reads = 0;
  const rows = ['-2', '0.11', '0.110', null, 'bad', '9007199254740993.001',
    '9007199254740993.002', '100'].map((value, i) => ({
    id: String(i), currency: i === 7 ? 'USD' : 'PHP', get po_amount() { reads++; return value; }
  }));
  const sorted = sortOrderRows(rows, 'amount-desc');
  assert.deepEqual(sorted.map(r => r.id), ['6','5','1','2','0','3','4','7']);
  assert.equal(reads, rows.length);
  const filtered = filterOrderIntakeRows(rows, {
    minAmount:'0.11', maxAmount:'9007199254740993.001', currency:'PHP', sort:'amount-desc'
  });
  assert.deepEqual(filtered.map(r => r.id), ['5','1','2']);
});
