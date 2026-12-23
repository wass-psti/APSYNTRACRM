# CP-CRM-TEAMS-03A.1 — Scoped production certification
Date: 2026-12-04 (PHT)
Status: organizational Teams activated and accepted; principal release passed. This is not a blanket certification of unrelated migration replay or FuelTrans performance.

## M1–M2: database contract and rollback
Commit ef8422c9b9b4c39b77e9cd1a0fceec2edd8bcc78. Focused workflow [47320466223](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47320466223) passed both jobs. Seven exact production function bodies for signed identity, JWT/session validity, selected workspace and effective CRM administrator role were executed against synthetic PostgreSQL 17 Auth/workspace/role tables. Valid administrative mutations and readback passed; ordinary, expired, mismatched, missing, malformed, revoked and wrong-workspace session cases were denied. The fixture uses simulated gateway claims, not a live GoTrue login. The earlier disposable persistence/concurrency tests and responsive frontend fixtures remained green. Disposable rollback rehearsal suspended and restored only the two new RPC execution grants and preserved organizational records and audit. No destructive production rollback or separate backup-restore rehearsal was performed.

## M3–M5: release and activation
- Lucide test correction: 29751d874cfa5fe3960052569ac2becb7aae7302. Shared clear-icon geometry is asserted without requiring its obsolete inline location; runtime icon code unchanged.
- Principal release [47319971234](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47319971234): 8/8 jobs passed, 4565 frontend tests passed, 0 failed, 2 skipped; automatic Cloudflare version d01d4019-b8d4-4fb0-80ab-9998e01bffe7.
- Explicitly approved production migration 20261204105716_cp_crm_teams_03a1_organizational_persistence applied successfully. The ledger SQL is byte-identical to the 10130-byte candidate, SHA-256 c5e04721d5464a5af7a6945643b2babed07405a091f32af452772749bcf41d56. Four private tables have RLS enabled and no direct authenticated/anon CRUD. The two public RPCs are authenticated-executable, anon-denied, and reuse the existing signed administrator predicate; private actor helper is not directly executable by either role. No existing role assignments, authorization policies, employee or department records were changed by activation.
- Applied migration source and manifest: b575580c6d23ca32daf1e2bf35564d3fd1444223. Principal workflow [47320868768](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47320868768) passed all eight jobs, including manifest validation (222 baseline and 177 forward migration sources), 4565 frontend tests passed, zero failed, two skipped. Automatic Worker version 10998fd8-2083-4ed8-9388-3840f7d6c8a1 deployed; post-deployment verification passed.
- Independently fetched cache-bypassed production assets and compared SHA-256 against b575580c6d23ca32daf1e2bf35564d3fd1444223:

| Asset | Matching SHA-256 |
|---|---|
| frontend/app.js | cd5a254830d059b969662c9b9cfb515c484ad572124ec4d6aaade162a5982f4b |
| frontend/teams/teams-client.js | a8996b486e0d393b52bbe3f8914f1fee6976f4997876f7734f23d2f9a2ceef42 |
| frontend/teams/teams-controller.js | 2f231a043f014f0ea286904c1f0c608a156ad60d76d2db58cc6c43823555c9fa |
| frontend/teams/teams-ui.js | c01e9a227df1f80a035f002729725bcd89af0a94c48bd617bce07a73c5979dbc |
| frontend/teams/teams.css | 1f3a238099c383fae19c05f817703ff26ee0f2268dc3295481ca6d633c4a0407 |

## M6: actual-account production functionality
Existing authenticated Chromium session on the deployed Worker. New team enabled and service unavailable state absent. Created two uniquely named temporary acceptance teams using visible UI controls; renamed one; added a canonical workspace employee; compared that employee's department field to the actual authorized TimeTracker Employees panel (42 rows) and obtained an exact normalized match. Added the same person to a second team; reloaded and confirmed both team identities and memberships persisted. Removed the second membership and moved the original membership to the other team, confirming source count 0 and destination count 1. Both temporary teams were deleted through the UI. Final independent live database aggregate: 0 remaining acceptance teams, 0 total teams, 0 memberships, 9 retained mutation audit records. No real team or department/role assignments were altered. No personal identities or roster data are included here.

## M7: actual-account responsive acceptance
Actual Chromium CSS viewports, not a physical touchscreen-device test. The initial browser harness experienced a resize remount and a subsequent retry used an invalid unquoted UUID selector. These were corrected in the acceptance harness; the final run waited for signed team navigation and stabilized selected membership before measuring. No application CSS injection or runtime workaround was used.

| Viewport | Light | Dark |
|---|---|---|
| Desktop 1440 x 900 | PASS | PASS |
| Tablet portrait 834 x 1114 | PASS | PASS |
| Tablet landscape 1024 x 768 | PASS | PASS |
| Mobile 390 x 844 | PASS | PASS |

All eight final configurations retained the single live temporary member, fitted the dialog and close control, had no document/sidebar/detail horizontal overflow, one linked Teams stylesheet, and zero temporary Teams style elements. Original window bounds, theme and active tab restored. Final cleanup verified by live database count.

## Residual broader validation
Two separate workflows triggered by the applied migration/source commit did not pass:
- [47320868877](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47320868877): historical M45 replay stopped on production ledger mismatch for the earlier TimeTracker migration 20261203130000_cp_tt_ot_no_cutoff_attendance_sync.sql, not the new Teams migration. Global replay parity is not certified.
- [47320868822](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47320868822): FuelTrans disposable performance browser timed out waiting for #host .ft-queue-panel; other jobs passed. FuelTrans benchmark acceptance is not certified.

These are separate from the successful principal production release and measured Teams acceptance; no unrelated migration, performance, policy or application changes were made to conceal them. M1–M8 satisfied for the scoped Teams checkpoint once this record is committed directly to public main. No training, model weight updates, new package dependencies, local repository setup or repository visibility changes.
