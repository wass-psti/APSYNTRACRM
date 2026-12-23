# CP-NATIVE-ACCESS-SPLIT-02C — Signed runtime acceptance (OPEN)

Date: 2026-11-30

## Accepted release

- Application/runtime baseline: `61fbdd17c7057a11899dbe9702accef3a1255ef1` (main before this evidence record).
- Runtime entry/cache version: `cp-native-access-split-02a`.
- Cloudflare production release: `c144bb49-9f1a-4edc-9a6a-626b3a14cbf8`.
- [Full frontend validation](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46373150195): 4,212 passed, 0 failed, 1 skipped.
- [Production delivery and hosted byte comparisons](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46373334643/job/141695189186): 17/17 passed, including all seven added role-management assets.
- [Disposable Toolbox PostgreSQL acceptance](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46373150195/job/141694432212): source assignment, modify, revoke, re-enable, CAS, scoped snapshot, audit and denials passed.

No runtime or migration source was changed in 02C.

## Signed production browser evidence

Existing authorized Chromium automation on the user's connected device reached an already signed CRM administrator session. No sign-in, credential extraction, browser installation or local checkout was performed.

The initial tab retained the previous application entry revision, displaying 12 central batch role selectors. A normal reload loaded the CP-02A application entry and versioned policy/role imports. After refresh:

- Individual Native Application Access: 12 registered application rows, 0 application-role selectors.
- Batch Native Application Access: 12 registered application rows, 40 eligible workspace member choices, 0 application-role selectors.
- Individual grant preview (Employee Evaluation): Grant access confirmation, 0 role selectors, canceled.
- Individual revoke preview (FuelTrans): Confirm revoke access, 0 role selectors, canceled.
- Batch one-pair revocation preview (TimeTracker): confirmation displayed, 0 role selectors, canceled.
- No confirmation was submitted and no membership writes were performed.

All twelve designated application-local role editors were opened in the same signed session. Each presented a populated role selector and save control without an access-enable/status control.

| Module | Route | Entries displayed | UI result |
| --- | --- | ---: | --- |
| time-tracker | #/time-tracker | 39 | PASS |
| fueltrack-plus | #/fueltrack | 39 | PASS |
| tradelink | #/tradelink/documents | 39 | PASS |
| toolbox-issues | #/talkbox | 37 | PASS |
| fund-released-tracker | #/fund-tracker | 38 | PASS |
| fueltrans | #/fueltrans | 38 | PASS |
| order-intake | #/order-intake | 37 | PASS |
| tool-traceability | #/tool-traceability | 20 | PASS |
| material-request-hub | #/material-sourcing | 38 | PASS |
| aps-aims | registered APS AIMS board | 1 | PASS |
| employee-eval | registered Employee Evaluation board | 2 | PASS |
| charter-navigator | registered Charter Navigator board | 2 | PASS |

Counts are eligible displayed options (Tool Traceability is paginated), not application population counts. The first TradeLink probe encountered its nested route redirect; a direct All Documents retest opened the correct populated role editor. The verification checks interface availability and role/access control separation, not a completed role-save mutation or end-user entitlement.

## Remaining exceptions and blockers

1. **Controlled mutation acceptance:** a read-only production inventory using QA/test/fixture naming markers found zero active matching memberships. It found one disabled matching account with two inactive workspace memberships. No existing active identity has been established as an approved test fixture. Do not use an ordinary employee for permission changes, or reactivate a disabled account without explicit approval. With an approved active fixture, baseline each membership and role, test individual/bulk grant/revoke/restore and signed entry/readback, and restore original state. If a fixture is initially unassigned, retain exact baseline cleanup semantics rather than assuming a disabled row equals no row.
2. **Toolbox Issues:** the deployed source membership writer retains role on revoke and the disposable lifecycle test passed. The existing writer rejects role changes to an already-disabled membership. A live controlled disabled-role test remains outstanding. If disabled-role editing is required for parity, implement a role-only operation using the same authority and optimistic version contract, with no access change; production activation requires explicit migration approval.
3. **FuelTrans:** the designated shared role-only editor passed. Separately, the actual signed User Directory at `#/fueltrans/users` (open shadow DOM) rendered 25 editable forms with Role, Client, Status and Enabled controls, including the four client-role options. No client-managed memberships appeared on that page; prior production read-only aggregate also found none. This is an outstanding central-only access-separation exception, not a new regression caused by 02C. The existing domain writer is distinct from the central ordinary-membership writer, which rejects client-managed targets. Do not remove existing domain access controls or broaden central authority before reconciling these contracts. Exercise ordinary and client-managed lifecycle on approved isolated fixtures; preserve client codes, existing actor authority, statuses and role retention.

The existing browser tab was restored to Native Application Access / batch, grant mode, zero selected members, zero selected apps, no open modal. No test fixture was created or mutated; no production account or application data needs cleanup from this checkpoint.

## Acceptance disposition

- Operational signed browser connection: VERIFIED.
- Zero central application-role selectors (individual, batch and sampled review dialogs): VERIFIED.
- Twelve designated application-local editors: VERIFIED_UI (not mutation certification).
- Controlled grant/revoke/restore and role retention: BLOCKED on approved active fixture.
- Toolbox disabled-role editing: PARTIAL; deployed limitation verified, controlled runtime/conditional correction outstanding.
- FuelTrans ordinary and client-managed acceptance: PARTIAL; domain editor inspection verified, controlled lifecycle and access-only contract reconciliation outstanding.
- Final closeout: PENDING.

**Do not close CP-NATIVE-ACCESS-SPLIT-01/02/02A/02B/02C until the outstanding controlled lifecycle and contract exceptions are resolved or explicitly accepted as exceptions.** No new restrictions, authorization changes, dependencies, production migrations, inference changes or training procedures were introduced.
