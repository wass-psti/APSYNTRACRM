# CP-CRM-CF-04G — Production Acceptance and Deployment Reliability Record

**Recorded:** 2026-12-01  
**Repository:** `wass-psti/APSYNTRACRM`  
**Production origin:** `https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/`  
**Status:** **PARTIALLY ACCEPTED — initiative remains open**

## Release evidence

- Repository visibility: Public.
- Default branch: `main`.
- Last application/CI code revision accepted by production workflow: `2fd4f578eb7f684666783a821c1add199bd2b2e7`.
- Automatic push workflow: [Run #46646478038](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46646478038).
- Trigger: `push` to `main` (not `workflow_dispatch`).
- Workflow result: **success**; all six PostgreSQL jobs and the frontend job passed.
- Cloudflare Worker version: `b9b42af8-61f4-4153-8d61-88a4a86b2ecd`.
- Hosted production assets matched the checked-out application revision byte-for-byte.

The acceptance record itself is documentation-only and is not included in the Cloudflare asset package.

## M1 — GitHub billing and Support determination

- Actions budget observed: **$0.00**.
- Actions usage observed: **$0.00 spent; Usage blocked**.
- Included usage alerts: On.
- No budget increase, paid overage, payment-method change, or billing-setting change was made.
- GitHub's automated Support guidance stated that standard GitHub-hosted runners are free for public repositories. This is general guidance, not an account-specific determination.
- New Support case: [#5084168](https://help.github.com/ticket/personal/0/5084168), open and awaiting Support.
- Earlier case: #5083672, also observed open. Its visible discussion did not contain a human Support determination.

**Acceptance remains pending:** GitHub must confirm in writing whether any account-level billing/payment hold or Actions restriction remains and whether private-repository eligibility was the cause of the earlier runner failures.

## M2 — Authenticated application navigation

The existing signed-in production browser session was observed in Work Management with Admin application context and Realtime connected.

- The live navigation sweep visited the twelve core application routes, plus Paseo, board shortcuts, and administration routes.
- The Chromium navigation contract was expanded to **13 route cases**, covering all twelve core applications plus Paseo.
- The 13-case test passed. It verifies active navigation, breadcrumbs, in-place routing, browser history, shell preservation, sidebar scroll, draft preservation, and stale-read handling.
- The initial live sweep showed ten core application screens with immediate readable content.
- FuelTrans uses a shadow-root application mount, so the initial outer-document text probe did not inspect its internal content.
- Order Intake was still showing its loading state at the initial 2.2-second observation. Its complete-view loader reads paginated legacy data; the production database contains 909 legacy order rows. This was not classified as an application failure, but a longer live load observation remains outstanding.

**Acceptance remains partial:** route contracts are verified, but the extended live content-load observation for Order Intake and direct inspection of the FuelTrans production shadow root remain outstanding.

## M3 — FuelTrans workflow and session continuity

The CI workflow now runs the existing FuelTrans integration scripts against disposable PostgreSQL, GoTrue, and PostgREST services, with a real Chromium browser using the runner's installed Chrome executable.

Verified in disposable services:

- Nine independent identities authenticated.
- Nine refresh-token rotations preserved the original user identity.
- Two separate authenticated REST sessions exercised the FuelTrans workflow.
- Ticket numbering and legacy preservation passed.
- Claim, escalation, resolution, persistence, compare-and-set, and revocation checks passed.
- Reporter browser ticket creation and rendering passed.
- **84 HTTP checks passed.**

Production database inspection was read-only:

- FuelTrans tickets: 1 total, 0 active, 1 soft-deleted.
- No production ticket was created or modified during this initiative.

**Acceptance remains partial:** the nonproduction workflow and real GoTrue refresh behavior passed. A genuine production create/claim/escalate/resolve and production-session refresh test has not been performed because there is no active production ticket fixture and production data writes require explicit approval.

## M4 — Automatic main deployment

**VERIFIED.** Run #46646478038 was triggered by an actual push to `main`. It completed the validation pipeline, deployed to the existing `apsyntracrm` Worker, and verified the hosted assets against the accepted application revision.

## M5 — Controlled rollback readiness

**PREFLIGHT VERIFIED.**

Before production deployment, the workflow:

1. Retrieved the current Worker version list.
2. Captured the current version as the explicit rollback target.
3. Validated that target using `wrangler versions deploy --dry-run`.
4. Captured pre-deployment SHA-256 fingerprints for the application root and `frontend/app.js`.

If post-deployment acceptance fails after a successful deployment, the workflow now rolls back to the captured version and checks both assets against their pre-deployment fingerprints.

The live rollback branch was **not executed**, because deployment and hosted verification succeeded. No unnecessary production rollback was performed.

## Test results

| Test group | Passed | Failed | Other |
|---|---:|---:|---:|
| Main authentication/backend contracts | 4,287 | 0 | 1 skipped |
| TradeLink frontend regression | 57 | 0 | — |
| Role Configuration and Tool Traceability regression | 48 | 0 | — |
| Chromium navigation route contract | 13 | 0 | — |
| FuelTrans GoTrue refresh/session and REST acceptance | 84 HTTP checks | 0 | 9 refresh identities |
| PostgreSQL integration suites | 6 of 6 jobs | 0 | — |

## Scope preservation

- No production database writes or migrations.
- No role, permission, RLS, or authorization-policy changes.
- No new application dependencies.
- No change to the inference-only execution architecture.
- No gradient descent, backpropagation, model training, retraining, fine-tuning, or parameter-update loops introduced or executed.
- All implementation commits were made directly to `main`; no local repository setup or pull request was used.

## Remaining acceptance items

1. Obtain GitHub's human, account-specific written determination for Support case #5084168.
2. Complete extended live Order Intake loading observation and direct FuelTrans production shadow-root inspection.
3. Complete production FuelTrans lifecycle and production session-refresh acceptance after explicit approval for a temporary production QA record.
4. Exercise the rollback failure branch in an isolated/nonproduction deployment environment; the production rollback target dry-run is already verified.

**Disposition:** CP-CRM-CF-04G is not closed. The public repository, automatic main deployment, disposable FuelTrans workflow, twelve-application route contract, production asset reconciliation, and rollback preflight are verified. The remaining items above are the next bounded acceptance scope.
