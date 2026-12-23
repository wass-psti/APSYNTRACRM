# CP-CRM-CF-04D — GitHub Runner Restoration and Production Release Checkpoint

**Status:** Blocked at GitHub-hosted runner eligibility; production release not attempted  
**Repository:** `wass-psti/APSYNTRACRM`  
**Branch:** `main`  
**Inspected main revision:** `9b9a3c89974d8c4842572153e949cc35dde5e95d`  
**Production Worker:** `apsyntracrm`  
**Canonical URL:** https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/  
**Support case:** [#5083672](https://help.github.com/ticket/personal/0/5083672)

## 1. Objective and engineering recommendation

Continue using the existing GitHub Actions validation workflow and direct Cloudflare API deployment path. Restore included GitHub-hosted runner eligibility through the existing Support case while preserving the $0.00 Actions spending budget. Do not introduce a self-hosted runner, paid plan, spending-limit increase, alternate build service, local repository clone, replacement deployment architecture, application rewrite, migration, or authorization changes.

The existing pipeline must remain the release gate: all six PostgreSQL prerequisites and frontend regression tests must pass before the Cloudflare production deployment can proceed. The hosted asset verifier and post-deployment checks must pass before release certification. A rollback test must be controlled and must not deliberately destabilize production merely to simulate failure.

## 2. GitHub Support case

The authenticated Support ticket page was recovered and inspected directly.

- Ticket #5083672 is still **Open**.
- Subject: “GitHub Actions runner billing block despite successful payment”.
- The ticket currently shows three comments.
- The visible comments contain the original report and reproduction evidence, including the new run 46628252722.
- No substantive GitHub Support agent response or runner-restoration confirmation is visible.
- The existing request explicitly asks GitHub to clear any stale payment/account runner hold or identify the exact no-cost action, while preserving the $0.00 spending budget.

The latest ticket evidence reports:
- Latest successful payment: November 30, 2026 (as previously documented in the case).
- Current-month gross Actions metered usage: $18.51.
- Included usage discount: $18.51.
- Billed Actions usage: $0.
- Actions budget: $0.00; usage remains blocked.
- No plan, payment method, budget or spending limit was changed.

**Result:** Support escalation remains pending. This implementation cannot independently clear an account-level GitHub billing/runner restriction.

## 3. Current-main workflow dispatch

Dispatched the existing `.github/workflows/apsyntra-frontend.yml` against the exact main HEAD:

- Run: [46628252722](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46628252722)
- Event: `workflow_dispatch`
- Branch: `main`
- Head SHA: `9b9a3c89974d8c4842572153e949cc35dde5e95d`
- Conclusion: `failure`

All six PostgreSQL prerequisite jobs failed before runner assignment:

| Job | Runner ID | Runner name | Executed steps |
|---|---:|---|---:|
| disposable-ot-postgres | 0 | Empty | 0 |
| Authoritative board counts and scoped pagination (PostgreSQL 17) | 0 | Empty | 0 |
| disposable-postgres | 0 | Empty | 0 |
| disposable-toolbox-postgres | 0 | Empty | 0 |
| Global search RPC acceptance (PostgreSQL 17) | 0 | Empty | 0 |
| disposable-collaboration-postgres | 0 | Empty | 0 |

The frontend job was skipped. Its runner was null and it executed zero steps.

GitHub's check annotation states: “The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings”.

**Interpretation:** This is an account-level runner eligibility/payment-hold failure. No PostgreSQL or frontend test command ran. The workflow did not reach build, Cloudflare credential validation, dry-run, deployment, hosted asset verification, or rollback.

## 4. Cloudflare credential state

GitHub repository Actions secrets currently lists both:
- `CLOUDFLARE_API_TOKEN`
- `CF_WATCHDOG_PREVIEW_API_TOKEN`

The production secret metadata shows it was created on 2026-12-01 at 10:18:25 UTC. The Cloudflare Worker settings page shows the external CI/CD token creation succeeded for the `apsyntracrm` Worker. The credential value is not included in this record.

**Important distinction:** Secret presence and token creation are verified. The exact value stored in GitHub has not been tested against Cloudflare by a workflow step because no runner has been allocated. Do not claim the production secret is API-validated until the existing pipeline runs its Cloudflare dry-run/deployment authentication step successfully.

No broader account token or unrelated permission change was introduced.

## 5. Production asset and origin checks

Rechecked the production bundle against source at the inspected main SHA `9b9a3c89974d8c4842572153e949cc35dde5e95d`.

| Asset | Main SHA-256 | Production SHA-256 | Result |
|---|---|---|---|
| `frontend/app.js` | `d938b2f80803950d193050c4445c2e894bbf96faedb56c7b1ad0787cd041d74d` | `c7f9bb967b8a7fb98072fd3a2fd9dc31a640dddf6017051ab155fe22aefdf66f` | **Mismatch** |

The bundle remains stale relative to main. Its mismatch has not been resolved because the validated production build/deployment is blocked.

Origin checks:
- Cloudflare application root: HTTP 200.
- Former GitHub Pages URL: HTTP 404 with “Site not found”.
- The canonical Cloudflare origin remains available.
- No production deployment was attempted.

Prior CP-CRM-CF-04C targeted comparisons for `index.html`, `paseo/index.html`, `frontend/vendor/supabase-auth.js`, and five FuelTrans assets remain recorded there. The full asset manifest verifier has not run.

## 6. Twelve-application, authentication and rollback acceptance

| Acceptance area | Status |
|---|---|
| All six PostgreSQL prerequisites | Blocked before runner assignment |
| Frontend regression suite | Skipped |
| Exact latest-main build | Not executed |
| Production credential API verification | Pending runner execution |
| Cloudflare dry-run and deployment | Not executed |
| Full byte-for-byte hosted asset verifier | Not executed |
| Twelve application browser acceptance | Pending |
| FuelTrans native authenticated mount | Asset parity previously verified; browser mount pending |
| Authentication and session restoration | Prior CP-CRM-CF-04B evidence only; not re-exercised |
| GitHub Pages retirement | Reverified HTTP 404 |
| Automatic main-branch deployment | Workflow configuration retained; successful delivery not demonstrated |
| Controlled rollback | Existing workflow logic retained; execution not demonstrated |

A failed runner-start attempt is not a failing application test. No test result should be inferred from a job that ran zero steps.

## 7. Change and safety record

This checkpoint introduces no application runtime changes, database migrations, role changes, authorization restrictions, Worker configuration changes, or dependency changes. It preserves the existing architecture and $0 spending requirement.

No GitHub billing or payment setting was modified. No self-hosted runner or alternate paid service was created. No production deployment was attempted. No rollback was triggered. No gradient descent, backpropagation, model training, retraining, fine-tuning, iterative weight updates, or model-parameter optimization was introduced or executed.

## 8. Required continuation

1. Obtain a substantive response on existing Support case #5083672 and have GitHub restore included runner eligibility while preserving the $0.00 Actions budget.
2. Confirm a new dispatch allocates real GitHub-hosted runners (nonzero runner IDs and executed steps).
3. Run and pass all six PostgreSQL prerequisite suites and frontend regression tests.
4. Validate the stored `CLOUDFLARE_API_TOKEN` through the existing workflow; do not expose or print its value.
5. Build the exact current `main` SHA and deploy through the existing Cloudflare API workflow.
6. Verify the complete hosted asset manifest, including that production `frontend/app.js` now matches the accepted build.
7. Complete authenticated navigation and core runtime checks for all twelve applications, FuelTrans included, and reverify session restoration.
8. Verify automatic main-branch deployment with a successful workflow run.
9. Validate rollback through a non-production or otherwise safely isolated mechanism; do not induce an avoidable production outage.
10. Record actual run IDs, deployed SHA, asset hashes, and runtime acceptance evidence before final certification.
