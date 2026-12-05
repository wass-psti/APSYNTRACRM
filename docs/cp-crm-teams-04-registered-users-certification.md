# CP-CRM-TEAMS-04 — Registered Users Directory and Organizational Assignment

Date: 2026-12-04 PHT
Status: scoped production directory and team assignment acceptance passed; department editor integration and selector verified, actual employee department mutation intentionally not executed.

## Implementation
Commit 028656d21f115b5b1f089157afc0c8abaaf201eb. All users is the default organizational view, independent of team membership. All teams remains membership-only. Search includes names, emails, department references and team names. Directory users can be added to existing teams; the department editor reuses the existing authorized TimeTracker native client, canonical employee/department reference and assignment contract. No migration, new RPC, role grant, policy change, employee duplication, or automatic department-to-team mapping. Users outside the existing department eligibility contract remain visible for team assignment.

Changed runtime: frontend/app.js, frontend/teams/teams-client.js, frontend/teams/teams-controller.js, frontend/teams/teams-ui.js. Changed tests: frontend/tests/teams-console.test.mjs and scripts/teams-browser-acceptance.mjs.

## Automated and hosted verification
- Focused workflow [47323603954](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47323603954): 2/2 jobs, 19/19 frontend tests, existing disposable PostgreSQL persistence, concurrency, signed contract and rollback markers passed. Responsive fixtures passed at nine viewport widths in both themes, including empty and populated organizational Teams.
- Principal workflow [47323603940](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47323603940): 8/8 jobs passed; 4570 frontend tests passed, zero failed, two skipped. Automatic Cloudflare release and exact-commit hosted verification passed. Worker version a2ce2491-1eeb-4284-aa7d-84e0ccac7fbc.
- Independently fetched production assets matched revision 028656d21f115b5b1f089157afc0c8abaaf201eb:

| Asset | SHA-256 |
|---|---|
| frontend/app.js | 03eaeee5dfee7749dd762347f49e5b4d137cedcc4e7f4c80645fd6d88ecda0d8 |
| frontend/teams/teams-client.js | 65a1b639f3d29ba565bab5dc60e5771c985925a6d88f54bea379f542b888e31c |
| frontend/teams/teams-controller.js | aa0551340b9055fd7befe905e1fa92caed60729a93776d25ee23be06fe9cf98e |
| frontend/teams/teams-ui.js | 0d881486becddaf6f510e4be386d639f025f661b27b40fc89bfefc91d5dc8f8f |
| frontend/teams/teams.css (unchanged) | 1f3a238099c383fae19c05f817703ff26ee0f2268dc3295481ca6d633c4a0407 |

## Actual-account acceptance
- Existing authenticated Chromium session displayed 43 distinct registered workspace users with zero organizational teams; 42 users eligible for existing department editor. All 43 labeled Not in a team. Zero unavailable department reference labels.
- Compared 42 matching canonical TimeTracker Employees IDs against Teams: 40 exact department text matches and two equivalent empty labels (Teams Unassigned, TimeTracker Not assigned). Initial strict text comparison stopped before any write; normalized comparison passed 42/42. No personnel identity or roster data included in this record.
- Search and clear, independent All users and All teams navigation passed. Existing department dialog displayed eight canonical department choices and correctly preselected the assigned department. Canceled without changing personnel data. Focused tests cover department mutation adapter and verified readback; no live employee department save was executed because no specific personnel reassignment was authorized.
- Created one uniquely named temporary team, directly assigned one existing user from All users, verified membership count and unchanged department, reloaded and confirmed persistence, then deleted only the temporary team. Independent production aggregate confirmed zero teams, zero memberships, zero residual QA teams, 12 retained audit records. Original organizational records unchanged.

## Responsive acceptance
Authenticated Chromium at 1440x900, 834x1114, 1024x768, 390x844 in light/dark: 8/8 passed. Each retained 43 registered rows and 42 department actions; dialog and close control fit, no outer document/sidebar/detail horizontal overflow, one linked Teams stylesheet and zero temporary Teams CSS elements. Original window bounds, active tab and theme restored. Not a physical touchscreen-device test.

## Scope and limitations
No local repository setup, no additional dependencies, no database schema/policy/role changes, no training or weight-update code. Public main preserved. The earlier unrelated migration replay and FuelTrans performance findings were not addressed by this increment; this is scoped Teams certification, not a blanket all-workflow certification. Existing department eligibility is unchanged (42 of 43); broadening it would require separate authorization review. No intentional production department change was made.