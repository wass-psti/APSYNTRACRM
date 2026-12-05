# CP-EE-UI-COMPACT-01A.1 — Production acceptance

Status: VERIFIED / CLOSED — 2026-12-05 PHT. Scope: compact Employee Evaluation presentation and production acceptance; evaluation activation is separate.

## Release evidence

PR #1128 merged as 8ce0cf6eb8fa9e305700d8cafd3ed17e7dea8293. Original production workflow 47478103344 failed one existing shared-shell cache-version assertion before deployment. Corrective main commit 58c0462144bd04a16220d5d29fd3f94c170940f9 preserves the required cache-version prefix and adds a compact-interface suffix; the original regression test was not modified. Replacement Employee Evaluation workflow 47478445506 passed 7/7 jobs and 91/91 tests. Replacement production workflow 47478445544 passed 8/8 jobs, including 4651 passing broad frontend tests, zero failures and two skipped tests. Deployment and hosted verification succeeded; rollback was not needed.

Independent HTTP readback from the production Worker matched the following Git blob fingerprints (5/5):

| Runtime asset | Git blob fingerprint |
| --- | --- |
| dashboard.js | a4c2c277bdf39aaf1a36c91bc0ef0bfb41283f08 |
| configuration.js | 13296cac82b33880afb9ba7144d1624cf40ae427 |
| evaluation-editor.js | d0e8b3e7dfec264fb43545a24f454e41c96274d7 |
| dashboard.css | 027421dd60432014869a1a6891f715a528e6de53 |
| employee-evaluation-application.js | 70c1466c36652478d384579aacaee6378380d679 |

## Genuine hosted acceptance

Existing authenticated management and ordinary employee sessions passed compact card checks, metadata disclosure open/close, appropriate controls, application refresh and responsive layout. Management showed 35 matching records; the ordinary employee showed only their own card. Management desktop viewport 813 x 1114, ordinary employee desktop viewport 1710 x 895. Both mobile-width browser tests used 390 x 739, with no document/grid horizontal overflow. Management period configuration at mobile width also had no overflow and retained its save control. Period rules, readiness and criteria/scoring disclosures opened and collapsed; no form was submitted. Management supervisor overview showed seven supervisors and the exact two-person representative team.

Final genuine supervisor account authenticated normally on the connected MacBook Air. After reloading the earlier cached tab, the corrected stylesheet version was observed. Supervisor view showed the exact two approved direct reports and separate own history; all three cards were compact. Both report disclosures revealed correct supervisor labels and directory identifiers when expanded, then restored the original compact presentation. No management-only controls or evaluation creation/resume controls appeared while closed. Desktop 1710 x 895 and mobile-width 390 x 739 passed with no horizontal overflow; mobile grid width and scroll width both 366 px, one column, no card overflow. Original browser bounds restored. Application Refresh preserved identity, exact two-person roster, own history, compact cards and closed-period behavior. Prior failed authentication prerequisite was resolved through genuine login, not impersonation.

These are responsive browser-width checks, not physical phone acceptance. Open-window Staff, Quick and Leadership assessment lifecycle was validated in isolated CI fixtures; no live evaluation or period-setting save was attempted. No private personnel names, credentials or personal identifiers are recorded in this public evidence.

## Independent final database preservation

Read-only production SQL after final supervisor refresh: 35 active linked enrollments and 35 populated department mappings; 3 administrators, 7 supervisors, 25 ordinary employees; 24 exact approved reporting links and zero membership differences; 24 signed reporting audits; 7/7 supervisor role/entitlement matches, all 3 administrator entitlements retained, exactly one ordinary employee entitlement. Zero evaluation records. Settings Not configured / Closed, revision 1, null opening and closing dates, grace period 3 days. Seven previously established production function definition fingerprints remain identical. No production data, authority, credentials, schema, runtime source or dependencies were changed in this acceptance-only closeout.

## Disposition

M1 production workflow verified; M2 five hosted assets verified; M3 genuine management, supervisor and personal views verified; M4 responsive desktop and mobile-width browser presentation verified; M5 controls, disclosures and refresh verified without writes; M6 public main and production configuration reconciled. CP-EE-UI-COMPACT-01, 01A and 01A.1 compact UI delivery/acceptance closed. This documentation-only evidence commit does not require another runtime deployment.

Keep the evaluation window closed pending separate business decisions. The existing supervisor role does not confer period configuration authority; no authority expansion was approved in this checkpoint. General Administration Staff criteria, operational evaluation dates and separate historical migration-ledger/replay reconciliation remain outside this completed UI scope.
