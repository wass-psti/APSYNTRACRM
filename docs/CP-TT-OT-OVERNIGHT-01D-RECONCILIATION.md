# CP-TT-OT-OVERNIGHT-01D / 01D.1 — Duration and interval reconciliation

Status: staged implementation; do not release before exact-head disposable and production readiness gates pass.

## Functional contract
- Duration remains the primary input. Optional explicit start placement uses AM/PM and derives its end, including midnight rollover. Blank retains the ordinary duration RPC; explicit uses the existing signed interval RPC. OJT remains on its attendance-session contract.
- An ordinary duration anchors once at the canonical credited regular cutoff. Additional requests need explicit placement when their ordinary placement cannot be determined. Known active intervals use half-open timestamp overlap, including adjacent work dates. Unknown historical durations retain the same-date fallback.
- Multiple approved requests can share an exact attendance record. The work date remains the actual Philippine interval start date; an unambiguous next-day continuation may bind the preceding overnight shift.
- Only approved continuous credited coverage extends automatic attendance; a wholly unpaid lunch gap may be traversed, not an unapproved paid-time gap. The existing six credited hour automatic extension ceiling and approval-before-regular-cutoff policy remain unchanged. Separate valid periods are retained as independent approvals without extending across gaps.
- Per-request completed credit uses actual recorded attendance intersection and deterministic nonduplicated allocation. Existing single ordinary-duration history retains its credit semantics. Administrative entries never extend attendance. Historical completed attendance is not reopened.
- Existing employee transaction lock, authorization, role grants, audit and OJT remain unchanged.

## Staged SQL order
1. sql/cp-tt-ot-overnight-01d-staged-duration-reconciliation.sql
2. sql/cp-tt-ot-overnight-01d1-staged-cumulative-intervals.sql

Both are tested only in disposable PostgreSQL through the signed acceptance runner. The production migration ledger and production schema are unchanged. Before activation, verify the exact current production definitions and aggregate overlap preflight, preserve the scheduler control lock, apply the reviewed forward migration via the established release process, register exact migration bytes in the source manifest, validate replay and deploy matching frontend. Authenticated employee/admin production acceptance remains required.

## Evidence
- 5366ec8: 108 signed HTTP/SQL checks, incident regression, both migration orders and signed Chromium passed.
- c5252c5: 671 TimeTracker tests, AM/PM entry and native interval receipt validation, signed Chromium and application integration passed.
- 5d3f2fb: cumulative SQL installation, same-date multi-approval/credit and next-date binding passed; final browser approval timed out. The original browser duration fixture shared its work date with deliberately direct-inserted legacy test rows, which cannot prove non-overlap without attendance context. Isolate that fixture and surface real RPC error responses. Do not weaken the unified conflict guard.
- Additional tests cover exact real worker completion, disjoint gap, six-hour ceiling, mixed signed submission concurrency and overnight Log projection.
