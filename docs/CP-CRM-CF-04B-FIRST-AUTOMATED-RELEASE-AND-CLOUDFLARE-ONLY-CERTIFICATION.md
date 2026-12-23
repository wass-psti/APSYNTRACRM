# CP-CRM-CF-04B — First Automated Production Release and Cloudflare-Only Certification

**Status:** Implemented prerequisites inspected; automated production release blocked before runner allocation  
**Repository:** `wass-psti/APSYNTRACRM` (private)  
**Main revision inspected:** `12bb615dabcc9281f3a26a01e7bea207b6b78b88`  
**Production Worker:** `apsyntracrm`  
**Production URL:** https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/  
**GitHub Support case:** `#5083672`

## Executive result

The existing GitHub-native build and direct Cloudflare API deployment workflow remains in `.github/workflows/apsyntra-frontend.yml`. CP-CRM-CF-04B independently dispatched it against the latest main revision inspected at the time. GitHub rejected the six prerequisite PostgreSQL jobs before runner allocation, so the frontend build, regression suite, dry-run, deployment, hosted asset verification and rollback steps did not execute.

The production Worker remains available. The old GitHub Pages URL is retired and returns HTTP 404. The current hosted application is not byte-identical to the latest main revision: `frontend/app.js` differs. No production deployment was attempted.

## 1. GitHub Actions runner and billing verification

Manual dispatch:

- Workflow run: [46621886365](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46621886365)
- Event: `workflow_dispatch`
- Tested revision: `2db0375e56f6960646e8f1ea08a42f51fefb94cc`
- Result: failed before runner allocation.
- Six PostgreSQL prerequisite jobs: `runner_id=0`, no runner name, no steps.
- Frontend job: skipped because prerequisites did not start.

The check-run annotation stated:

> The job was not started because recent account payments have failed or your spending limit needs to be increased.

Read-only GitHub Billing Overview and Budgets checks:

| Item | Observed value |
| --- | ---: |
| GitHub Pro subscription | $4.00/month |
| Current gross metered usage | $18.51 |
| Included usage discount | $18.51 |
| Number of account budgets | 5 |
| Actions budget | $0.00 / $0.00 |
| Actions budget status | 100% — Usage blocked |

The included-usage discount offsets the displayed gross metered usage. The Actions budget itself is explicitly zero and blocked. No budget, payment method, subscription or spending limit was changed. GitHub Support case `#5083672` remains the escalation; no matching response was found in the connected Gmail search.

## 2. Cloudflare credential verification

The existing Worker's Settings page exposes the dedicated **API token for external CI/CD** card. Its creation form specifies:

- Worker scope: `apsyntracrm`
- Permission: `Individual Workers Editor`

The account API token list shows:

- Name: `CI/CD token for apsyntracrm`
- Masked suffix: `cfat...f48d`
- Permission: `Individual Workers Editor`
- Last used: `—` (no use recorded)
- Created: 2026-12-01 10:02:20 UTC

This confirms the Worker-scoped credential metadata. It does not expose the one-time token value. The repository's read-only Actions secret inventory still contains only `CF_WATCHDOG_PREVIEW_API_TOKEN`; production secret `CLOUDFLARE_API_TOKEN` is absent.

The preview token is not a substitute. The masked suffix is not a usable credential. No token value was copied into chat, repository files or logs. A replacement token and GitHub secret write are credential changes and remain pending explicit authorization. No production deploy was attempted.

## 3. Current production origin and Pages retirement

| Endpoint | Result |
| --- | ---: |
| `https://wass-psti.github.io/APSYNTRACRM/` | HTTP 404 |
| Cloudflare CRM application | HTTP 200 |
| Cloudflare `frontend/app.js` | HTTP 200 |

The GitHub Pages configuration API returns 404. The public Pages endpoint now returns GitHub Pages' `Site not found` response with a cache miss. Cloudflare remains the only working production origin.

## 4. Hosted asset reconciliation

Read-only SHA-256 comparisons used the current `main` source bytes and cache-busted production requests.

| Asset | Result |
| --- | --- |
| `index.html` | Match |
| `frontend/app.js` | **Mismatch** |
| `paseo/index.html` | Match |
| `frontend/vendor/supabase-auth.js` | Match |

For `frontend/app.js`:

- Current main SHA-256: `d938b2f80803950d193050c4445c2e894bbf96faedb56c7b1ad0787cd041d74d`
- Hosted SHA-256: `c7f9bb967b8a7fb98072fd3a2fd9dc31a640dddf6017051ab155fe22aefdf66f`

This mismatch is consistent with the absence of a deployment from the latest main revision. It must be resolved by the automated release and the existing byte-for-byte verifier, not by an unverified manual upload.

## 5. Authenticated browser and application navigation smoke

The existing signed-in Chromium session was exercised against the canonical Cloudflare origin. The session survived a hard page reload: the authenticated shell continued to display `Sign out`, `Secure session` and `Live synced`.

The twelve canonical board-application route entries were smoke-tested using the existing workspace ownership manifest:

| Canonical module | Observed route result |
| --- | --- |
| TimeTracker | Application loaded with active attendance data |
| Fund Tracker | Financial workspace loaded |
| FuelTrack+ | Application dashboard loaded |
| TradeLink | Application opened its quotation workspace |
| Tool Traceability | Native tool catalog loaded; 77 tools displayed |
| Toolbox Issues | Legacy board route canonicalized to TalkBox |
| FuelTrans | Route shell appeared, but native host remained empty; `fueltrans-native.js` was not requested. **Not certified** |
| Order Intake | Orders workspace and records loaded |
| Employee Evaluation | Directory loaded; five active employees displayed |
| Charter Navigator | Board workspace loaded |
| APS AIMS | Board workspace loaded |
| Material Sourcing | Sourcing workspace loaded; four items displayed |

The three auxiliary CRM sidebar routes were also opened: FM1 Ticketing, Paseo de Lomboy and TalkBox. Paseo loaded its booking administration surface and displayed three enabled courts. TalkBox loaded its issue workspace and existing issue.

These are navigation and landing-surface smoke checks, not a substitute for full transactional acceptance of each application's create/edit/approve/submit workflow. The FuelTrans native host finding must be rechecked after production asset reconciliation; no code change was made to that application in this checkpoint.

## 6. Workflow and repository corrections

This checkpoint makes only non-runtime operational corrections:

- Correct the deployment entrypoint comment to describe direct Cloudflare API delivery rather than Cloudflare Workers Builds.
- Correct the build-check script comment to describe GitHub-built Cloudflare API releases.
- Correct the workflow comment that incorrectly described production delivery as manual.
- Update the CP-CRM-CF-04A runbook with the current Pages, billing and credential evidence.

The existing production workflow logic, app behavior, Supabase state, Worker configuration and role/authorization behavior remain unchanged.

## 7. Acceptance matrix

| Acceptance gate | Result |
| --- | --- |
| Current main revision inspected | Verified |
| Existing validation workflow dispatched | Verified |
| GitHub runner allocation | Blocked before execution |
| Full PostgreSQL/frontend regression suite | Not executed |
| Cloudflare Worker-specific token metadata | Verified |
| Production Actions secret | Missing |
| Exact latest-main build | Blocked |
| Cloudflare API deployment | Not attempted |
| Hosted app.js byte parity | Mismatch |
| Authentication session after reload | Verified |
| Twelve application navigation smoke | 11 loaded/canonicalized; FuelTrans not certified |
| Pages retirement | Verified HTTP 404 |
| Rollback execution | Not exercised |
| Inference-only/no-training constraint | Preserved; no training-related code, process or dependency introduced |

## 8. Required continuation

1. Resolve GitHub Actions runner eligibility through Support case `#5083672` without changing the zero-dollar Actions budget or authorizing additional spend.
2. Obtain a usable Worker-scoped token value. The existing account token value is masked and cannot be recovered from the token list; creating a replacement and saving it directly as the repository Actions secret `CLOUDFLARE_API_TOKEN` requires explicit authorization.
3. Re-run the full existing workflow on the latest main revision.
4. Deploy only after all existing database, frontend, role, Tool Traceability and browser gates pass.
5. Require the hosted byte-for-byte verifier to pass. Re-test FuelTrans and all twelve canonical application routes after the updated bundle is live.
6. Exercise rollback using an isolated, non-production validation where possible; do not deliberately induce a production failure merely to test rollback.

No local clone/setup, self-hosted runner, new Worker, Cloudflare GitHub App integration, database migration, production role mutation, payment change, budget increase, or application authorization expansion was introduced.
