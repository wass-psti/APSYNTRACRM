# CP-INV-CRM-07A — Production cleanup acceptance evidence

**Execution date:** 2026-12-07  
**Repository:** wass-psti/APSYNTRACRM (PUBLIC)  
**Merged main revision:** cb024d14b12cf97d265550c0c1319a57422a6ca9  
**Pull request:** #1188  
**Supabase project:** jtlusodorfnyzgyuewkz  
**Workspace:** 00000000-0000-4000-8000-000000000001

## Production database result

The committed guarded SQL returned CP_INV_CRM_07A_COMMIT_READY. The independent read-only postcondition SQL returned CP_INV_CRM_07A_POSTCONDITIONS_PASS.

| Verification | Observed result |
|---|---:|
| Inventory tables checked | 20 |
| Inventory rows before cleanup | 163 |
| Inventory rows after cleanup | 0 |
| QA rows removed | 163 |
| Shared workspace remaining | 1 |
| WASS/PSTI company registrations remaining | 2 |
| Non-Inventory schemas modified | 0 |
| Schema / RPC / role / permission changes | 0 |

Every Inventory table was individually queried after commit and returned zero rows:
categories, document_batch_lines, document_batches, item_identifiers, items, locations, purchase_lines, purchase_orders, purchase_receipt_cost_snapshots, purchase_receipt_lines, purchase_receipts, replenishment_policies, requisitions, stock_balances, stock_movements, stocktakes, suppliers, transaction_commands, transfers and units.

## Hosted application acceptance

The production Worker origin was refreshed in Chromium after the database commit. The native Inventory shadow-root navigation was traversed and visible application content was inspected for each view.

| Inventory view | QA / acceptance-only text matches | Result |
|---|---:|---|
| Dashboard | 0 | PASS |
| Inventory | 0 | PASS |
| Locations | 0 | PASS |
| Reference directories | 0 | PASS |
| Stock Movements | 0 | PASS |
| Transfers | 0 | PASS |
| Requisitions | 0 | PASS |
| Purchasing | 0 | PASS |
| Reports | 0 | PASS |

Dashboard showed zero company SKUs, stock, open transfers and open purchase orders. Location and reference directories showed no records. Stock movement history showed no recorded movements. The application navigation and all nine views rendered.

This is a navigation and clean-state acceptance, not a test of new inventory transaction writes. No genuine operational master data existed before cleanup; the empty state is therefore expected. Actual categories, units, suppliers, locations and items must be registered before normal stock transactions can be entered.

## Recovery artifact

The complete pre-cleanup data snapshot remains at:

~/Documents/WASS-PSTI-Inventory-QA-Cleanup/inventory-qa-snapshot-20261207.json.gz

SHA-256: 85556aa2bd7b93660f74e184ebba43e333ef0d8bb7f7f732653e99d0a5021258

The gzip integrity check passed before deletion. Automated restore was not tested; retain the file until the clean baseline is accepted.

## CI evidence

- Workflow: CP-INV-CRM-07A Inventory QA cleanup guardrails
- Run: 47810452023
- Tested commit: 4d44ed0fc0de57a6826579ff9f2ac61518d9769d
- Conclusion: SUCCESS

## Preservation

The cleanup did not change schema definitions, indexes, triggers, functions, RPC contracts, authentication, authorization, roles, grants, workspace records, WASS/PSTI company registrations, other schemas, application source, automated tests, CI fixtures, static-preview fixtures or QA records belonging to other APSYNTRA CRM applications.

No Cloudflare redeployment was required because the implementation was data-only and the existing Worker immediately served the updated database state.
