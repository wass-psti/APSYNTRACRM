import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const cleanupSql = readFileSync(
  new URL('../supabase/operations/cp-inv-crm-07a-remove-production-qa.sql', import.meta.url),
  'utf8',
);
const verifySql = readFileSync(
  new URL('../supabase/operations/cp-inv-crm-07a-verify-cleanup.sql', import.meta.url),
  'utf8',
);
const documentation = readFileSync(
  new URL('../docs/CP-INV-CRM-07A.md', import.meta.url),
  'utf8',
);

const inventoryTables = [
  'categories',
  'document_batch_lines',
  'document_batches',
  'item_identifiers',
  'items',
  'locations',
  'purchase_lines',
  'purchase_orders',
  'purchase_receipt_cost_snapshots',
  'purchase_receipt_lines',
  'purchase_receipts',
  'replenishment_policies',
  'requisitions',
  'stock_balances',
  'stock_movements',
  'stocktakes',
  'suppliers',
  'transaction_commands',
  'transfers',
  'units',
];

test('cleanup is limited to the verified Inventory data schema', () => {
  assert.match(cleanupSql, /LOCK TABLE[\s\S]+IN SHARE ROW EXCLUSIVE MODE NOWAIT;/);
  assert.doesNotMatch(cleanupSql, /\b(?:DROP|TRUNCATE|ALTER|GRANT|REVOKE)\b/i);
  assert.doesNotMatch(cleanupSql, /\bDELETE\s+FROM\s+(?:public|auth|storage)\./i);
  assert.doesNotMatch(cleanupSql, /\bCREATE\s+(?:TABLE|FUNCTION|ROLE)\b/i);

  const lockTargets = [...cleanupSql.matchAll(/^\s*inventory\.([a-z_]+),?$/gim)]
    .map((match) => match[1]);
  assert.deepEqual([...lockTargets].sort(), [...inventoryTables].sort());

  const deleteTargets = [...cleanupSql.matchAll(/DELETE\s+FROM\s+inventory\.([a-z_]+)/gi)]
    .map((match) => match[1]);
  assert.deepEqual(deleteTargets, [
    'stocktakes',
    'item_identifiers',
    'replenishment_policies',
    'purchase_receipt_cost_snapshots',
    'purchase_receipt_lines',
    'purchase_receipts',
    'purchase_lines',
    'purchase_orders',
    'document_batch_lines',
    'document_batches',
    'transfers',
    'requisitions',
    'stock_movements',
    'stock_balances',
    'transaction_commands',
    'items',
    'locations',
    'suppliers',
    'categories',
    'units',
  ]);
});

test('cleanup requires the exact archived QA fixture set and certified table counts', () => {
  for (const sku of [
    'QA-03A-PSTI-01',
    'QA-03A-PSTI-02',
    'QA-03A-WASS-01',
    'QA-03A-WASS-02',
    'QA-04A-PSTI-01',
    'QA-04A-PSTI-02',
    'QA-04A-WASS-01',
    'QA-04A-WASS-02',
  ]) {
    assert.ok(cleanupSql.includes(sku), 'Missing exact QA SKU guard: ' + sku);
  }

  for (const expected of [
    "('categories', 1::bigint)",
    "('document_batch_lines', 6::bigint)",
    "('document_batches', 3::bigint)",
    "('items', 8::bigint)",
    "('locations', 2::bigint)",
    "('purchase_lines', 5::bigint)",
    "('purchase_orders', 3::bigint)",
    "('purchase_receipt_lines', 5::bigint)",
    "('purchase_receipts', 3::bigint)",
    "('requisitions', 2::bigint)",
    "('stock_balances', 8::bigint)",
    "('stock_movements', 33::bigint)",
    "('transaction_commands', 78::bigint)",
    "('transfers', 4::bigint)",
    "('units', 1::bigint)",
  ]) {
    assert.ok(cleanupSql.includes(expected), 'Missing certified row-count guard: ' + expected);
  }

  assert.match(cleanupSql, /v_qa_commands <> 78/);
  assert.match(cleanupSql, /v_movement_commands <> 12/);
  assert.match(cleanupSql, /v_transfer_commands <> 22/);
  assert.match(cleanupSql, /v_requisition_commands <> 10/);
  assert.match(cleanupSql, /v_purchase_commands <> 12/);
  assert.match(cleanupSql, /v_batch_commands <> 22/);
});

test('cleanup verifies empty Inventory tables and preserves workspace/company records', () => {
  for (const table of inventoryTables) {
    assert.ok(verifySql.includes("('" + table + "')"), 'Postcondition missing for ' + table);
  }
  assert.match(cleanupSql, /CP_INV_CRM_07A_CLEANUP_PASS/);
  assert.match(verifySql, /CP_INV_CRM_07A_POSTCONDITIONS_PASS/);
  assert.match(cleanupSql, /public\.workspaces/);
  assert.match(cleanupSql, /public\.frt_companies/);
  assert.match(verifySql, /public\.workspaces/);
  assert.match(verifySql, /public\.frt_companies/);
});

test('operator documentation records the recovery snapshot and production boundary', () => {
  assert.match(documentation, /85556aa2bd7b93660f74e184ebba43e333ef0d8bb7f7f732653e99d0a5021258/);
  assert.match(documentation, /163/);
  assert.match(documentation, /20 tables/);
  assert.match(documentation, /does not remove automated tests/i);
  assert.match(documentation, /does not modify.*schema|no schema changes/i);
});
