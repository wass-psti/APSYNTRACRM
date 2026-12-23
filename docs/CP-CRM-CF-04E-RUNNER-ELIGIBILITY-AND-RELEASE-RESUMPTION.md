# CP-CRM-CF-04E — Runner Eligibility and Automated Release Resumption

**Status:** BLOCKED — GitHub account/budget runner eligibility; no production release attempted  
**Repository:** `wass-psti/APSYNTRACRM`  
**Branch:** `main`  
**Current main SHA at inspection:** `b3892604a5f856fdbb9dd87cccae4cebfd08f3d7`  
**Latest automatic run:** [46630310668](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46630310668)  
**Additional manual dispatch:** [46630618220](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46630618220)  
**Support case:** [#5083672](https://help.github.com/ticket/personal/0/5083672)

## 1. Objective and recommended resolution

Restore GitHub-hosted runner allocation for the existing private repository without increasing the GitHub Actions budget above $0.00 and without enabling paid overage. Keep the existing GitHub Actions workflow as the validation and production-release gate. Do not move to a paid plan, increase the spending limit, disable the budget's usage-stop behavior, change payment methods, make the repository public, add a self-hosted runner, use a local build, or replace the deployment architecture.

The evidence now shows an account-level Actions budget explicitly set to $0.00 with status "Usage blocked". GitHub Support must determine whether that budget state alone prevents jobs from using remaining included compute, whether included compute has been exhausted, or whether a separate account/payment eligibility hold exists. The UI and public documentation do not expose enough account-specific state to decide that safely.

## 2. Current main and workflow results

The current main branch at the time of the tests is:

`b3892604a5f856fdbb9dd87cccae4cebfd08f3d7`

This revision includes the merge of PR #1037. Two workflows were observed against that exact revision:

### Automatic main push

- Run: [46630310668](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46630310668)
- Event: `push`
- Branch: `main`
- Head SHA: `b3892604a5f856fdbb9dd87cccae4cebfd08f3d7`
- Conclusion: `failure`
- Duration: approximately 3 seconds.

### Manual workflow dispatch

- Run: [46630618220](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46630618220)
- Event: `workflow_dispatch`
- Branch: `main`
- Head SHA: `b3892604a5f856fdbb9dd87cccae4cebfd08f3d7`
- Conclusion: `failure`
- Duration: approximately 5 seconds.

### Actual runner allocation

Both runs show the same result. All six PostgreSQL prerequisite jobs failed before any step was executed:

| Job | Runner ID | Runner name | Steps |
|---|---:|---|---:|
| disposable-ot-postgres | 0 | Empty | 0 |
| Global search RPC acceptance (PostgreSQL 17) | 0 | Empty | 0 |
| disposable-toolbox-postgres | 0 | Empty | 0 |
| disposable-postgres | 0 | Empty | 0 |
| Authoritative board counts and scoped pagination (PostgreSQL 17) | 0 | Empty | 0 |
| disposable-collaboration-postgres | 0 | Empty | 0 |

The frontend job was skipped and had no runner. GitHub's check annotation states:

> The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings

No PostgreSQL tests, frontend tests, build, Cloudflare credential validation, deployment, hosted verification, or rollback ran.

## 3. Direct billing-dashboard evidence

The authenticated personal-account billing pages were inspected without changing any billing settings.

### Billing overview and Actions metered usage

- Subscription displayed: GitHub Pro, $4.00/month.
- Actions metered usage for December 1–31, 2026: $18.51 gross.
- Actions billed amount: $0.00.
- Billing overview included-usage discounts: $18.51.
- Next payment due: displayed as "-".

The expanded `product:actions` usage breakdown shows:

| SKU | Units | Price/unit | Gross | Billed |
|---|---:|---:|---:|---:|
| Actions Linux | 3,001.33 min | $0.006 | $18.01 | $0 |
| Actions macOS 3-core | 8 min | $0.062 | $0.50 | $0 |
| Actions storage | 10.64 GB-hr | $0.000336 | Less than $0.01 | $0 |
| **Total** | | | **$18.51** | **$0** |

The dashboard's zero billed amount is not sufficient to prove whether any included compute remains or whether the runner scheduler considers the account eligible. See the explicit budget state below.

### Budgets and alerts

The account-level Actions budget row shows:

- Budget: $0.00.
- Spent: $0.00.
- Status: 100% — Usage blocked.

Other product budgets are also set to $0.00 and display Usage blocked. No budget, stop-usage setting, subscription, payment method, or spending limit was changed.

### Official billing semantics and assessment

GitHub's current documentation explains that private-repository standard GitHub-hosted runner compute draws from the plan's included compute allowance, and that the GitHub Pro allowance is $18 USD per month. It also states that usage is blocked after included compute is consumed when no valid payment method is available, and that configured budgets can limit spending when a payment method exists.

Reference: https://docs.github.com/en/billing/concepts/product-billing/github-actions

The observed Actions usage is $18.51 gross, including 3,001.33 Linux minutes and 8 macOS minutes. This is consistent with the included compute allowance having been consumed and the $0.00 budget preventing additional metered usage. The exact account-level remaining included-compute balance and next reset timestamp are not displayed in the inspected pages, so Support must confirm those values and whether any separate payment/eligibility hold exists. Do not assume a hidden balance or disable usage-stop to test.

## 4. GitHub Support escalation

The existing case #5083672 remains **Open**. It currently contains five customer comments, including two new evidence updates in this checkpoint sequence. No substantive GitHub Support agent response or account-level determination is visible.

The latest follow-up asks Support to answer:
1. Whether the $0.00 Actions budget itself blocks all runner allocation, even when dashboard usage is fully offset and billed amount is $0.
2. Whether a separate payment/eligibility hold exists.
3. Whether any included Pro compute remains and, if not, the exact balance and reset date.
4. What supported method permits included compute use while retaining a $0.00 overage budget.

The request explicitly disallows a plan upgrade, a positive Actions budget, paid overage, disabling stop-usage behavior, and payment-method changes. Support is asked to escalate to the billing/Actions team with access to account-level runner eligibility.

**Result:** Customer follow-ups were successfully posted and verified in the existing ticket. This is not a GitHub Support determination.

## 5. Production credential and asset state

GitHub repository Actions secret metadata confirms `CLOUDFLARE_API_TOKEN` exists. Its value is not exposed by GitHub's API and has not been authenticated against Cloudflare by a workflow because no runner has been assigned. The Worker-specific token was created in Cloudflare previously, but this does not prove that the GitHub-stored secret contains the valid value.

Current-main source and production asset were compared against the exact current main SHA:

| Asset | Main SHA-256 | Hosted SHA-256 | Result |
|---|---|---|---|
| `frontend/app.js` | `d938b2f80803950d193050c4445c2e894bbf96faedb56c7b1ad0787cd041d74d` | `c7f9bb967b8a7fb98072fd3a2fd9dc31a640dddf6017051ab155fe22aefdf66f` | Mismatch |

Origin checks:
- Cloudflare canonical application root: HTTP 200.
- Former GitHub Pages URL: HTTP 404 with "Site not found".

The production bundle mismatch remains unresolved. No production deployment was attempted.

## 6. Existing workflow architecture review

The existing `.github/workflows/apsyntra-frontend.yml` remains the single release pipeline. It:
- Uses GitHub-hosted `ubuntu-latest` runners.
- Requires six PostgreSQL prerequisite jobs before the frontend job.
- Runs locked dependency installation, source-boundary checks, Auth vendor rebuild, Cloudflare package build, local Worker preview verification, JavaScript syntax checks, and frontend regression tests.
- Runs Chromium navigation and auth-recovery checks.
- Runs role-configuration and Tool Traceability regressions.
- Performs Cloudflare production dry-run, checks `CLOUDFLARE_API_TOKEN`, deploys the accepted package, and verifies hosted assets against the exact main commit.
- Includes automatic Worker rollback if post-deployment verification fails and checks production availability after rollback.

The workflow's deployment/rollback sequence cannot execute until GitHub assigns a runner to the prerequisite jobs. No workflow edits are justified to work around an account billing/eligibility block.

## 7. Acceptance status

| Acceptance criterion | Status |
|---|---|
| Obtain actual GitHub Support determination | Pending — ticket open; no agent determination |
| Restore included runner eligibility at $0 budget | Blocked — no restoration confirmed |
| Nonzero runner IDs and executed steps | Failed — all six IDs are 0; zero steps |
| Pass all six PostgreSQL prerequisites | Not executed |
| Pass frontend regression tests | Skipped |
| Validate production Cloudflare credential | Pending workflow execution |
| Deploy exact accepted main revision | Not executed |
| Resolve production `frontend/app.js` mismatch | Pending deployment |
| Twelve-application acceptance including FuelTrans | Not executed |
| Authentication and session restoration | Not re-exercised in this checkpoint |
| Automatic deployment | Trigger confirmed; execution blocked before runner |
| Controlled rollback | Not executed |

## 8. Change and safety record

- No source/runtime code changed.
- No database migration was applied.
- No GitHub Actions budget or stop-usage setting was modified.
- No subscription, payment method, plan, or spending limit was changed.
- No Cloudflare Worker configuration was changed.
- No production deployment or rollback was attempted.
- No local repository clone or local build was used.
- No authorization restrictions were added.
- No gradient descent, backpropagation, training, retraining, fine-tuning, iterative weight updates, or model-parameter optimization was introduced or executed.

## 9. Next logically necessary implementation

**CP-CRM-CF-04F — Support-Directed Included Compute Eligibility Restoration and Release Pipeline Resumption**

Proceed when GitHub provides a substantive determination or changes the account's eligibility. Preserve the $0.00 Actions budget and usage-stop behavior. Confirm a nonzero runner ID and real step execution before running the six PostgreSQL prerequisites, frontend tests, credential validation, exact-main build, Cloudflare deployment, byte-for-byte asset verification, twelve-application/FuelTrans checks, authentication/session restoration, automatic deployment acceptance, and controlled rollback acceptance.

If Support confirms that the $0.00 budget necessarily blocks all private-repository Actions after included compute is consumed, stop and report that policy boundary rather than changing the budget or enabling paid usage without explicit authorization.
