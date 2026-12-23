# CP-INV-CRM-07A — WASS/PSTI Inventory QA data removal

## Objective

Remove the verified QA-only production dataset from the native WASS/PSTI Inventory application. This is a data-only cleanup. It does not alter the Inventory schema, RPC contracts, authentication, authorization, roles, company registration, workspace ownership, frontend behavior, or deployment architecture.

## Certified production baseline

- Repository: wass-psti/APSYNTRACRM — PUBLIC
- Baseline main commit: e5cfc5d007cd1a5bb4154ea2574252155810829d
- Supabase project: jtlusodorfnyzgyuewkz
- Workspace: 00000000-0000-4000-8000-000000000001
- Company registry: WASS and PSTI, both retained
- Inventory schema: 20 tables, 163 rows
- No non-QA operational inventory records were found in the 20-table scan.

## Recovery snapshot

A complete data-only snapshot of all 20 Inventory tables was created on the authorized MacBook before cleanup:

- Path: ~/Documents/WASS-PSTI-Inventory-QA-Cleanup/inventory-qa-snapshot-20261207.json.gz
- Rows: 163
- Tables: 20
- SHA-256: 85556aa2bd7b93660f74e184ebba43e333ef0d8bb7f7f732653e99d0a5021258
- Compression integrity: verified with gzip -t
- File mode: 0600; containing directory mode: 0700

The snapshot contains data only, not DDL or credentials. It is a recovery artifact; automated restore has not been tested. Keep it until post-cleanup acceptance is complete.

## Identified QA dataset

| Record | Count |
|---|---:|
| Archived QA items | 8 |
| Zero stock balances | 8 |
| Historical stock movements | 33 |
| Transfers | 4 |
| Requisitions | 2 |
| Document batches | 3 |
| Document batch lines | 6 |
| Purchase orders | 3 |
| Purchase lines | 5 |
| Purchase receipts | 3 |
| Purchase receipt lines | 5 |
| Transaction commands | 78 |
| QA category | 1 |
| QA unit | 1 |
| QA supplier | 1 |
| QA warehouse locations | 2 |
| Total rows | 163 |

The 78 transaction commands are all linked to the QA item/document set, even when their payloads do not contain a literal QA label. Their operation breakdown is 12 movement, 22 transfer, 10 requisition, 12 purchase and 22 batch commands.

The exact eight SKUs are QA-03A-PSTI-01, QA-03A-PSTI-02, QA-03A-WASS-01, QA-03A-WASS-02, QA-04A-PSTI-01, QA-04A-PSTI-02, QA-04A-WASS-01 and QA-04A-WASS-02.

The three purchase orders are QA-04A-PO-001, QA-04A-PO-002 and QA-04A-PO-003. All associated receipts and lines are part of the QA dataset.

The full Inventory scan found no additional persisted QA/test/demo rows outside this dataset. The remaining tables are empty: item identifiers, receipt cost snapshots, replenishment policies and stocktakes.

## Deletion strategy

The operation is implemented in supabase/operations/cp-inv-crm-07a-remove-production-qa.sql.

1. Acquire transaction-scoped SHARE ROW EXCLUSIVE locks with NOWAIT on the 20 Inventory tables. Reads remain available. If an Inventory writer is already active, the cleanup fails immediately and can be retried; after locks are acquired, new writes wait only for the short cleanup transaction.
2. Assert the exact baseline row count of every Inventory table, exact eight-item SKU set, archive state, zero balances, QA reference identities, completed transfer/requisition state, purchase/receipt relationships, and all 78 command mappings.
3. Assert the shared workspace and WASS/PSTI company registry exist unchanged.
4. Delete leaf records before parent records, checking every deleted row count.
5. Assert all 20 Inventory tables are empty before the transaction can commit.
6. Run supabase/operations/cp-inv-crm-07a-verify-cleanup.sql after commit to independently verify the empty Inventory schema and preserved company/workspace records.

Any unexpected row, reference, relationship, or count raises an exception and aborts the transaction. The script does not use TRUNCATE, DROP, schema DDL, permission changes, or broad cross-schema deletion.

## Transaction rehearsal and production execution

Run the exact cleanup SQL inside one explicit transaction on the certified production project:

- Dry run: BEGIN; + contents of the cleanup SQL + SELECT 'CP_INV_CRM_07A_DRY_RUN_PASS' AS marker; + ROLLBACK;
- Verify all 163 rows still exist after rollback.
- Production execution: BEGIN; + the same cleanup SQL + SELECT 'CP_INV_CRM_07A_COMMIT_READY' AS marker; + COMMIT;
- Run the read-only postcondition SQL and capture the result.

Do not split the cleanup SQL across separate database calls. If any precondition fails, stop; do not broaden the predicate or bypass the guard.

## Explicit preservation boundary

Preserve:
- WASS/PSTI company registrations and the shared workspace.
- All non-Inventory schemas and records.
- Inventory schema objects, indexes, triggers, functions, RPCs and grants.
- Application authentication, authorization and roles.
- Automated unit, integration, browser and regression test fixtures.
- GitHub Actions and deployment workflows.
- Synthetic fixtures used only by the non-production static preview.
- QA boards and records in other APSYNTRA CRM applications.

This cleanup does not remove automated tests, CI test fixtures, or static-preview fixtures. No schema changes, role changes, permission changes, new restrictions, dependencies, training processes or model-optimization paths are introduced.

## Acceptance criteria

| Milestone | Measurable acceptance |
|---|---|
| M1 — Baseline and recovery | 20 tables / 163 rows exported; snapshot SHA and gzip integrity verified |
| M2 — Guarded cleanup | Exact baseline and relationship assertions pass; unexpected records abort |
| M3 — Transaction rehearsal | Same cleanup SQL executes successfully and rolls back; all 163 rows remain |
| M4 — Production removal | 163 QA rows deleted in one committed transaction; all 20 Inventory tables contain zero rows |
| M5 — Preservation | Shared workspace and both company registrations remain; schema/catalog identities unchanged |
| M6 — Application acceptance | Native Inventory opens; all nine views render without QA records; normal empty states and navigation work |
| M7 — Release evidence | CI cleanup guard tests pass; public main contains the cleanup operation and evidence |

## Production execution and hosted acceptance — 2026-12-07

- Production cleanup was executed from the merged main revision in one PostgreSQL transaction.
- The guarded script returned the commit-ready marker and committed successfully.
- Independent read-only verification returned CP_INV_CRM_07A_POSTCONDITIONS_PASS.
- All 20 Inventory tables contain zero rows after cleanup (163 rows removed).
- The shared workspace remains present (1); WASS and PSTI company registrations remain present (2).
- The production application was refreshed at the Cloudflare Worker origin. All nine Inventory views were navigated and inspected: Dashboard, Inventory, Locations, Reference directories, Stock Movements, Transfers, Requisitions, Purchasing and Reports. Each returned zero visible QA/acceptance-only text matches.
- Dashboard KPIs, stock movements, active categories, purchase orders, locations and reference directories show their normal empty states.
- No frontend source change or Cloudflare redeployment was required; this was a data-only operation.
- The cleanup CI workflow passed at run 47810452023 for tested commit 4d44ed0fc0de57a6826579ff9f2ac61518d9769d.
- The cleanup implementation was merged into public main as cb024d14b12cf97d265550c0c1319a57422a6ca9.
- The pre-cleanup snapshot remains on the authorized MacBook. Automated restore has not been tested; retain the snapshot until the business owner accepts the clean baseline.

## Final delivery state

M1–M7 are VERIFIED. The QA-only production dataset is removed, all 20 Inventory tables are empty, the shared workspace and both company registrations are preserved, and all nine hosted Inventory views load without QA records. No further QA data cleanup is required for this baseline.

The Inventory application is intentionally empty until genuine business master data and stock records are entered through its existing workflows. Automated tests, CI fixtures, static-preview fixtures and QA records in other APSYNTRA CRM applications remain preserved.
