# CP-CRM-CF-04F — Support-Directed Included Compute Recovery and Release Resumption

**Checkpoint status:** BLOCKED — current included compute has been consumed and GitHub Support has not provided an account-specific determination.  
**Repository:** `wass-psti/APSYNTRACRM`  
**Current main at inspection:** `ed42dc2910f440009e4967b28c73b488aa5ddc8c`  
**Latest accepted application-source revision identified:** `b3892604a5f856fdbb9dd87cccae4cebfd08f3d7`  
**Support case:** [#5083672](https://help.github.com/ticket/personal/0/5083672)

## 1. Recommended recovery

Preserve the GitHub Pro plan, private repository, $0.00 Actions budget, and usage-stop behavior. Do not enable paid overage, raise the budget, change the payment method, upgrade the plan, publish the repository, add a self-hosted runner, or introduce a local deployment path.

The latest direct Billing Overview inspection establishes that the GitHub Pro included compute allowance for the current monthly cycle has been consumed. The next included-compute reset is expected at the beginning of the next billing cycle. The existing Support case remains necessary to confirm whether any additional account-level payment or eligibility hold exists and whether runner allocation will resume automatically at reset.

## 2. Account-level included compute evidence

Authenticated GitHub Billing Overview and its expanded **Included usage and credits** dialog were inspected on December 1, 2026.

Observed values:

- Subscription: GitHub Pro, $4.00/month.
- Current metered period: December 1–31, 2026.
- Gross metered usage: $18.51.
- Included usage discounts: $18.51.
- Actions usage breakdown:
  - Linux: 3,001.33 minutes, gross $18.01.
  - macOS 3-core: 8 minutes, gross $0.50.
  - Actions storage: 10.64 GB-hours, gross less than $0.01.
  - Total: $18.51 gross, $0 billed.
- Included usage dialog:
  - Included compute usage: $18.00 off per month; $18.00 shown.
  - Separate free-usage discount: $0.50.
  - Monthly quota resets in 31 days.
- Actions account-level budget: $0.00 budget, $0.00 spent, status "100% — Usage blocked".
- Included usage alerts: On.

This evidence is consistent with the $18.00 monthly included compute allowance being exhausted. The separate $0.50 free-usage discount explains why total applied discounts can display $18.51 while the included compute allowance itself is $18.00. The dialog does not expose a numeric remaining-compute balance; Support should confirm that balance and whether any separate account hold exists.

### Expected reset

GitHub's billing-cycle documentation states that metered billing periods start at 00:00:00 UTC on the first day of each month and included compute resets to the full amount at the start of each billing cycle. The account dashboard currently shows December 1–31, 2026 and "Monthly quota resets in 31 days."

Therefore the expected next included-compute reset is **January 1, 2027 at 00:00 UTC**. This is derived from the visible account period and published billing-cycle rule; GitHub Support should confirm the exact account-specific timestamp.

Official references:
- https://docs.github.com/en/billing/reference/product-usage-included
- https://docs.github.com/en/billing/concepts/billing-cycles
- https://docs.github.com/en/billing/how-tos/set-up-budgets
- https://docs.github.com/en/billing/concepts/budgets-and-alerts

GitHub's budget documentation explains that a hard Actions budget blocks further GitHub-hosted runner usage after included compute is consumed and the applicable budget is reached. The $0.00 account Actions budget remains unchanged. No billing control was modified.

## 3. Support determination

Support case #5083672 is still **Open**. The authenticated ticket was refreshed after the prior customer follow-ups. The latest displayed thread contains customer comments only; no substantive GitHub Support agent determination is visible.

The latest customer evidence asks Support to confirm:
1. Whether the $18.00 included compute has been fully consumed for this cycle and whether the $0.00 Actions hard budget is now blocking additional usage as designed.
2. Whether a separate payment-verification or account-level runner eligibility hold exists.
3. Whether runner allocation will resume automatically at the January 1, 2027 included-compute reset while leaving the $0.00 budget and stop-usage behavior unchanged.

No support response is represented as obtained. The ticket must be monitored for an actual Support determination. No further duplicate follow-up is necessary unless new account evidence appears.

## 4. Runner execution evidence

The latest fully inspected manual workflow dispatch is:

- Run: [46631876826](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46631876826)
- Event: `workflow_dispatch`
- Head SHA: `ea8eea1baac399cdf583a9a1514ecc2b15db5a46`
- Conclusion: failure.
- All six PostgreSQL prerequisite jobs had `runner_id: 0`, empty `runner_name`, and zero steps.
- Frontend job was skipped with zero steps.
- Check annotation: "The job was not started because recent account payments have failed or your spending limit needs to be increased."

The current main branch subsequently advanced to `ed42dc2910f440009e4967b28c73b488aa5ddc8c` through a documentation-only CP-TT-CRM-02A.5 commit. No workflow run is associated with this documentation-only current HEAD. The latest application-source revision identified remains `b3892604a5f856fdbb9dd87cccae4cebfd08f3d7`.

No PostgreSQL suite, frontend regression, browser test, build, deployment, or rollback was executed by the failed runner attempt.

## 5. Current-main source and production asset comparison

The current main `frontend/app.js` was retrieved by exact commit reference and compared with the hosted Worker asset.

| Asset | SHA-256 | Result |
|---|---|---|
| Current main `frontend/app.js` | `d938b2f80803950d193050c4445c2e894bbf96faedb56c7b1ad0787cd041d74d` | Source |
| Hosted Worker `frontend/app.js` | `c7f9bb967b8a7fb98072fd3a2fd9dc31a640dddf6017051ab155fe22aefdf66f` | Mismatch |

The production bundle mismatch is confirmed and remains unresolved. Do not deploy a package assembled outside the accepted GitHub workflow. The exact GitHub Actions secret metadata confirms `CLOUDFLARE_API_TOKEN` exists and was created/updated on December 1, 2026. The secret value is not readable through GitHub's API. Its validity as the exact stored value has not been verified by a successful workflow step.

## 6. Acceptance matrix

| Requirement | Status | Evidence / blocker |
|---|---|---|
| Actual GitHub Support determination | Pending | Case open; no agent response |
| Confirm included-compute balance | Partially verified | $18.00 monthly allowance shown; exact remaining value not separately displayed |
| Confirm exact reset date | Derived / pending Support confirmation | Expected Jan 1, 2027 00:00 UTC from visible Dec 1–31 cycle and published rules |
| Preserve $0 budget and usage-stop | Verified | No billing settings changed |
| Restore runner eligibility | Blocked | Included compute exhausted; no separate hold determination |
| Nonzero runner IDs and executed steps | Failed | Six IDs are 0; zero steps |
| Six PostgreSQL prerequisite suites | Not executed | No runner allocation |
| Frontend regression tests | Not executed | Frontend job skipped |
| Browser regression tests | Not executed | Frontend job skipped |
| Validate Cloudflare production credential | Pending | Secret exists; exact stored value not validated |
| Deploy exact accepted main revision | Not executed | No runner; no deployment |
| Resolve production bundle mismatch | Pending | Source/hosted SHA-256 differ |
| Twelve applications and FuelTrans acceptance | Not executed | No post-deployment acceptance |
| Authentication/session restoration | Not executed in this checkpoint | Requires hosted acceptance |
| Automatic deployment | Trigger mechanism retained; execution blocked | Main push workflow cannot obtain a runner |
| Controlled rollback | Not executed | Deployment and post-deploy verification never ran |

## 7. Change and safety record

- No application source code changed.
- No database migration applied.
- No Actions budget, stop-usage setting, payment method, subscription, or plan changed.
- No Cloudflare Worker deployment or configuration change.
- No production rollback attempted.
- No local repository clone or local build used.
- No additional authorization restrictions introduced.
- No gradient descent, backpropagation, training, retraining, fine-tuning, iterative weight updates, or model-parameter optimization introduced or executed.

## 8. Next execution sequence

**Resume after the January 1, 2027 00:00 UTC reset, or earlier only if GitHub Support confirms a no-cost account-side correction.**

1. Refresh the Billing Overview and confirm the included compute allowance reset.
2. Confirm the Actions budget remains $0.00 and stop-usage remains enabled.
3. Obtain a nonzero runner ID and at least one real executed step from a minimal existing-workflow dispatch.
4. Run all six PostgreSQL prerequisite suites.
5. Run frontend regression and browser checks.
6. Validate the exact GitHub-stored Cloudflare token through the workflow without exposing its value.
7. Build and deploy the exact accepted current-main revision through the existing workflow.
8. Verify Worker assets byte-for-byte and resolve the app.js mismatch.
9. Complete twelve-application, FuelTrans, authentication, and session-restoration acceptance.
10. Exercise automatic deployment on a subsequent main update and controlled rollback using the workflow's existing rollback mechanism, then verify production recovery.

If GitHub confirms an additional hold or runner allocation still fails after reset, stop at the runner gate and use the Support-directed no-cost resolution. Do not alter the $0.00 budget or enable paid compute to force progress.
