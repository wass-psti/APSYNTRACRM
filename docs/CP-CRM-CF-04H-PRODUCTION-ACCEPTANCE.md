# CP-CRM-CF-04H — Final Live Application Acceptance, FuelTrans Production Lifecycle, GitHub Support Determination, and Rollback Failure-Path Certification

**Recorded:** 2026-12-01  
**Repository:** `wass-psti/APSYNTRACRM`  
**Branch:** `main`  
**Production origin:** `https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/`  
**Disposition:** **PARTIALLY ACCEPTED — live-content, production FuelTrans, and GitHub human-support items remain open**

## Release and deployment evidence

- Latest application/CI revision deployed: `d65f58e0653a55537f24d7b9d7d8716ed9653c0d`.
- Handoff acceptance record commit: documentation-only `70d3b457357949bfa5ff1c8f32e55160db734be5`; it does not change the deployed application bundle.
- Workflow: [APSYNTRA CRM Frontend Validation — Run #46695903901](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46695903901).
- Trigger: direct push to `main`.
- Workflow result: **success**; all six PostgreSQL jobs and the frontend job passed.
- Cloudflare Worker version created by the successful deployment: `3993b843-1013-4ee7-8bb7-5372d441aac3`.
- The workflow deployed the checked-out `main` package to the existing `apsyntracrm` Worker.
- Hosted production returned HTTP 200 and byte-for-byte matches for the application root, `frontend/app.js`, FuelTrans runtime assets, core application modules, stylesheet/vendor assets, and Paseo assets.
- Hosted verification ended with: `Hosted production matches the checked-out main commit.`
- No Pages deployment, origin migration, or additional Worker was introduced.

## M1 — GitHub Support case #5084168

**PENDING — human determination not verified.**

- The preceding CP-CRM-CF-04G record states that case #5084168 was open and awaiting Support, and that case #5083672 was also open.
- A follow-up search of the connected Gmail account found no message containing case number `5084168` and no newer GitHub Support determination.
- The available GitHub repository integration does not expose the GitHub Support ticket portal.
- No human determination is claimed. The account-specific question remains: whether any account-level billing/payment hold or Actions restriction remains, and whether private-repository eligibility caused the earlier runner failures.
- The support case must be checked in the signed-in [GitHub Support portal](https://support.github.com/), under **My Tickets**. Record the latest human comment and timestamp when available.

## M2 — Twelve core applications and live content

**PARTIALLY VERIFIED — route contract passed; extended live content observation remains open.**

- The CI Chromium route contract passed all 13 cases: the twelve core application routes plus Paseo.
- Each route selected exactly one active navigation link.
- Browser history/back-forward acceptance passed.
- The current signed-in production browser tab showed the Work Management workspace shell and application navigation entries, including FM1 Ticketing, TimeTracker, Fund Tracker, FuelTrack+, TradeLink, Paseo, TalkBox, FuelTrans Support Portal, Tool Traceability, Order Intake, Employee Evaluation, Charter Navigator, APS AIMS, Material Sourcing, Daily Department Activity, and Role Configuration.
- This read-only browser observation does not prove that all twelve application screens completed their live data loads.
- The prior CP-CRM-CF-04G record identified two outstanding live-content observations: extended Order Intake load completion and direct inspection of the FuelTrans shadow-root mount.
- The Desktop Commander Mac device was offline during this implementation, so direct control of the signed-in browser for a complete live route/content sweep was unavailable.

## M3 — FuelTrans production authentication and lifecycle

**PARTIALLY VERIFIED — disposable acceptance passed; production lifecycle remains unperformed.**

### Disposable integration acceptance

- Real local GoTrue signups and login passed.
- Two separate authenticated REST sessions passed.
- FuelTrans workflow-domain writes, RLS behavior, persistence, compare-and-set, and revocation passed.
- The browser reporter/L1/L2 lifecycle checks passed.
- **84 HTTP checks passed.**
- The CRM host handshake was emulated in this disposable test and is not certified as a production host integration.
- The latest frontend workflow also passed the FuelTrans integration step.

### Production database observation (read-only)

- `fueltrans_sessions`: 0 rows.
- `fueltrans_tickets`: 1 row, 0 active, 1 soft-deleted.
- `fueltrans_ticket_events_v2`: 11 created, 11 updated, 11 soft-deleted, and 10 deleted event rows.
- No production record was created, changed, or deleted for this implementation.

A real production authentication refresh and create/claim/escalate/resolve lifecycle has not been performed. The current production dataset has no active FuelTrans ticket or FuelTrans session fixture to use for that acceptance. A temporary production QA ticket lifecycle should be performed only through the actual signed-in production application with its cleanup and audit evidence visible; no service-role or direct database write was used to fabricate the result.

## M4 — Isolated rollback failure-path exercise

**VERIFIED.**

- Added `scripts/cp-crm-cf-04h-rollback-failure-simulation.mjs`.
- Added the simulation to the existing frontend workflow before production deployment.
- Added the script to workflow path filters and JavaScript syntax checks.
- The test extracts the existing production rollback and post-rollback verification commands from the workflow.
- Mock Wrangler selected the captured previous Worker version.
- Mocked restoration reproduced both pre-deployment root and `frontend/app.js` SHA-256 fingerprints.
- A deliberately corrupted `app.js` response was rejected.
- The simulation explicitly did not contact the Cloudflare API, production Worker, production traffic, or production data.
- CI marker: `CP_CRM_CF_04H_ROLLBACK_FAILURE_SIMULATION_PASS`.

The actual production rollback was correctly not executed because deployment and hosted verification succeeded.

## M5 — Production availability and asset integrity

**VERIFIED for the latest `main` deployment.**

- Cloudflare deployment preflight passed.
- The previous Worker version was captured and its rollback target passed Wrangler dry-run validation.
- Deployment to the existing Worker succeeded.
- Hosted root and `frontend/app.js` returned HTTP 200 and matched the build byte-for-byte.
- The broader production asset reconciliation passed for core application, FuelTrans, vendor, CSS, and Paseo assets.
- No rollback was needed.

## Test summary

| Test group | Result |
|---|---:|
| PostgreSQL integration jobs | 6 of 6 successful |
| Main authentication/backend tests | 4,295 passed, 0 failed, 1 skipped |
| TradeLink frontend regression | 57 passed, 0 failed |
| Role Configuration and Tool Traceability regression | 48 passed, 0 failed |
| FuelTrans disposable integration | 84 HTTP checks passed |
| Chromium navigation | 13 route cases passed |
| Isolated rollback failure-path simulation | Passed |
| Production Worker deployment | Passed |
| Hosted production asset reconciliation | Passed |

## Scope preservation

- No production database writes or migrations.
- No role, permission, RLS, or authorization-policy changes.
- No new application dependency.
- No change to existing application behavior outside the CI rollback simulation and workflow integration.
- No local repository setup; all commits were made directly to `main`.
- No gradient descent, backpropagation, training, retraining, fine-tuning, parameter updates, or model-training dependencies introduced or executed.
- Existing inference-only execution architecture preserved.

## Remaining acceptance items

1. Obtain and record the human, account-specific GitHub Support determination for case #5084168.
2. Restore Desktop Commander Remote connectivity and complete the extended live content sweep for the twelve core applications, with special attention to Order Intake loading and FuelTrans shadow-root content.
3. Complete actual production FuelTrans session refresh and lifecycle acceptance through the signed-in production application, with a temporary QA record and verified cleanup/audit evidence.

**Disposition:** The latest `main` revision is successfully deployed to Cloudflare, hosted assets match byte-for-byte, all CI acceptance jobs pass, and the rollback failure path is verified in isolation. CP-CRM-CF-04H remains open only for the three live/external acceptance items above.
