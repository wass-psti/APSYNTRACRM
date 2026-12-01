# CP-TT-CRM-02A — CI Recovery, Hosted UI Regression and Production Acceptance

**Status:** Implemented source coverage; CI execution and production acceptance blocked  
**Repository:** `wass-psti/APSYNTRACRM`  
**Branch:** `main`  
**Production origin:** `https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/`

## Scope

Recover the repository validation path, verify all twelve application-role mappings and the retained Role Configuration entry points, and confirm the duplicate section is absent from the hosted Worker. No role vocabulary, grants, revocations, database state, authorization policy, deployment identity or production data was changed.

## Implemented

- The redundant application-level `data-local-role-section` generator was removed from `frontend/app.js`.
- Shell reconciliation now removes a previously mounted legacy duplicate section.
- The existing topbar launcher, sidebar `#/role-configuration` route, native role editor, Tool Traceability's existing domain editor, and assignment/persistence services remain in source.
- `frontend/tests/application-role-configuration.test.mjs` now asserts all twelve application IDs resolve to their expected module IDs and that every configured default role is supported by that module's role options.
- Existing editor regression assertions continue to check the shared application editors and Tool Traceability's domain role save path.

## GitHub Actions diagnosis

Evidence from the main-branch workflow:

- Run `46610603131` failed across seven jobs, including `frontend` and the disposable PostgreSQL jobs.
- Each failed job started and completed within approximately two to three seconds.
- GitHub's job records contain no execution steps and no assigned `runner_name`.
- The GitHub CLI's `gh run view --log-failed` returned `log not found` for the failed job.
- Rerunning failed jobs (attempt 2) reproduced the same no-runner/no-steps failure pattern.
- Repository Actions permissions report `enabled: true` and `allowed_actions: all`.

This is a runner/job initialization failure, not evidence of a failing application assertion. The repository's existing CP-CRM-CF-04 record documents an unresolved GitHub Actions account-level billing restriction. Direct user billing details could not be read because the available GitHub CLI credential lacks the `user` OAuth scope; no additional OAuth scope was requested. The account-level restriction is therefore the leading documented explanation, but the private billing state itself remains unverified.

## Cloudflare production finding

The existing CP-CRM-CF-04 record states that the Cloudflare Workers Builds GitHub connection has not yet been saved and that the first Workers Build is pending after the repository-branches API returned HTTP 401 / error `8000011`.

A read-only request to the live Worker JavaScript, with a cache-busting query, still returned the legacy duplicate-section generator and the `Manage application roles` label. The deployed Worker therefore does not yet contain the current `main` cleanup. The signed-in browser tab also still rendered the duplicate section.

The manual Wrangler release path is marked superseded by CP-CRM-CF-04. No manual production deployment was attempted and no alternative production origin was introduced.

## Acceptance matrix

| Acceptance item | Result |
| --- | --- |
| All twelve role-module mappings represented in regression test | Implemented; test execution pending |
| Header Role Configuration launcher retained | Verified in current `main` source |
| Sidebar Role Configuration route retained | Verified in current `main` source and signed-in browser |
| Shared role editor and existing assignment writer retained | Verified in current `main` source |
| Tool Traceability native editor and role-save path retained | Verified in current `main` source |
| Role edit/save/refresh persistence | Pending runtime test; no production role data was mutated |
| Duplicate absent from hosted Worker | Failed; live Worker still serves pre-cleanup JavaScript |
| Cloudflare deployment from current `main` | Blocked; Workers Builds GitHub connection/first build remains pending |
| GitHub frontend and database CI | Blocked before runner assignment; no job logs or steps |
| Training/inference constraints | No training, gradient-descent, backpropagation or model-parameter update code introduced |

## Required continuation

1. Restore GitHub Actions runner availability at the account level, then rerun the existing frontend and disposable database jobs without changing their test scope.
2. Complete the already-defined Cloudflare GitHub App connection recovery for the existing `apsyntracrm` Worker and `main` branch. Confirm the first Workers Build runs the committed build/test commands before deployment.
3. Once the Worker deploys the current `main` revision, run byte-for-byte hosted asset verification and signed-in browser checks.
4. Exercise role editing and persistence using a designated nonproduction test identity/fixture, then verify readback after refresh. Do not mutate a real production user's role as a test.

## Explicit boundaries

No database migration, production role mutation, new grant/revocation, RLS change, authorization expansion, dependency addition, new Worker, manual Wrangler production deployment, GitHub billing change, OAuth scope expansion, or model training was performed.


## CP-TT-CRM-02A.1 — external recovery and runtime evidence (2026-12-01)

### GitHub Actions billing block

- Dispatched the existing `apsyntra-frontend.yml` workflow on `main`: run `46616883380`, commit `9dc8d08b05abd36f295a4de128ebd3ae4743feb3`.
- The `frontend` job failed before runner assignment in two seconds. GitHub API reports `runner_id: 0`, empty `runner_name`, and no steps.
- Check-run annotation explicitly reports: `The job was not started because recent account payments have failed or your spending limit needs to be increased.`
- Read-only billing review: GitHub Pro is active; the latest visible payment-history entry (2026-11-30) succeeded; Actions usage shows gross $18.51, included-usage discount $18.51, and $0 billed; Budgets and Alerts shows no configured budgets.
- No subscription, payment method, spending limit, or budget was changed.
- GitHub Support ticket **#5083672** was successfully submitted under Actions billing and payments, requesting investigation of a stale billing authorization or other account-level runner restriction without an unapproved spending change.

### Cloudflare GitHub App recovery

- GitHub installation `186832167` for Cloudflare Workers and Pages is installed, not suspended, and currently grants access to all repositories owned by `wass-psti`.
- Re-saved the installation with its final access scope unchanged at **All repositories**. No repository scope was narrowed.
- Started a new Cloudflare GitHub connection as `wass-psti`; the flow returned to the existing installation settings but did not repair the Cloudflare-side link.
- Rechecked the Cloudflare branch endpoint for `wass-psti/APSYNTRACRM`. It still returns HTTP 401, Cloudflare error `8000011`, indicating an internal Git installation issue.
- Cloudflare's current Git integration troubleshooting guidance says error `8000011` can mean the Cloudflare account has no link to the repository owner's GitHub App installation or that GitHub no longer recognizes the link. It also warns that seeing the repository in the picker does not prove the Cloudflare-side link exists. Reinstallation and support are the documented escalation path.
- The Cloudflare Free support portal does not offer a case category for this Git integration issue; its `Other` category is unavailable for case submission on the Free plan. No inaccurate API-token or billing case was submitted.
- Uninstalling the GitHub App was not attempted. The installation is scoped to all repositories, so uninstalling it could temporarily interrupt Git-backed builds for other projects using the same installation. This account-wide operational impact requires explicit approval before proceeding.

### Main-branch delivery architecture observation

- A separate commit already present on `main`, `9dc8d08b05abd36f295a4de128ebd3ae4743feb3`, adds `.github/workflows/cp-crm-cf-04a-deploy.yml`, a direct GitHub Actions-to-Cloudflare deployment workflow.
- The workflow requires repository secret `CLOUDFLARE_API_TOKEN`. Read-only `gh secret list` showed only `CF_WATCHDOG_PREVIEW_API_TOKEN`; the required deployment secret is not present.
- This direct-deployment workflow is therefore not activated and cannot deploy. It is a second, unapproved delivery path alongside the previously documented Cloudflare Workers Builds approach. No token was created and no secret was added. Do not activate both delivery paths concurrently without reconciling the architecture.

### Hosted production acceptance

- The existing signed-in Chromium session remained authenticated after a hard refresh on `#/time-tracker`.
- The hosted TimeTracker screen still displays both the application-local `Manage application roles` launcher and the designated `Role Configuration` entry. The live `frontend/app.js` still contains the old duplicate-section generator.
- The current `main` source removes that generator and retains the designated Role Configuration navigation and editor. The hosted Worker is still serving the pre-cleanup revision; the cleanup has not been deployed.
- Role editing, save, and refresh persistence were not tested against production records.

### Nonproduction persistence-test prerequisite

- The existing Supabase project `jtlusodorfnyzgyuewkz` is healthy.
- Its existing `apsyntra-invites-staging` branch has no production data and currently contains only `profiles`, `workspaces`, and `workspace_members`; it has no recorded migrations and is not a suitable Role Configuration test environment.
- The other existing `ojt-migration-test` branch reports `MIGRATIONS_FAILED` and is not suitable.
- A new isolated Supabase branch can be created from the production schema without copying production data. The quoted cost is **$0.01344 per hour**. No branch was created because the nonzero recurring cost requires explicit user approval.

### Current acceptance

| Gate | Result |
| --- | --- |
| GitHub Actions runner recovery | Blocked; GitHub Support ticket #5083672 open |
| Cloudflare GitHub App link | Blocked; HTTP 401 / 8000011 persists |
| First successful Workers Build | Pending |
| Twelve-mapping and role-editor tests | Source coverage committed; CI execution pending |
| Exact main revision deployed | Not deployed |
| Hosted duplicate absent | Failed; duplicate remains on hosted TimeTracker |
| Signed-in session after refresh | Verified |
| Role edit/save/readback using nonproduction data | Pending isolated test branch and test fixture |

No production role assignments, database migrations, application authorization rules, Cloudflare production deployments, API tokens, or GitHub secrets were changed during this recovery attempt. No model training or training-related execution path was introduced.


## Architecture reconciliation against the latest main revision

The subsequent CP-CRM-CF-04A work on `main` has now integrated direct Cloudflare API deployment into the existing `apsyntra-frontend.yml` validation job. Its runbook explicitly states that Cloudflare Workers Builds and the Cloudflare GitHub App repository connection are no longer required for production releases.

Therefore, the earlier CP-TT-CRM-02A.1 sub-objectives to repair the Workers Builds GitHub App connection and establish a Workers Build are superseded by the current main-branch delivery architecture. Do not uninstall or reinstall the Cloudflare GitHub App as part of this initiative; doing so would add risk without helping the active pipeline.

The active main-branch release sequence is now:

1. Existing disposable PostgreSQL acceptance jobs.
2. Frontend, role-management, Tool Traceability and browser regression checks.
3. Exact Worker deployment dry run.
4. Presence check for repository secret `CLOUDFLARE_API_TOKEN`.
5. Direct deployment of the validated package to the existing `apsyntracrm` Worker.
6. Hosted byte-for-byte verification and rollback on post-deployment failure.

Latest main-branch run `46618582540` again failed before runner allocation. The six prerequisite jobs were marked failed with no steps; the frontend job was skipped because its prerequisites failed. Its check-run annotation repeats the account billing/spending-limit restriction.

Read-only `gh secret list` currently shows `CF_WATCHDOG_PREVIEW_API_TOKEN` only. The production secret `CLOUDFLARE_API_TOKEN` is absent. The existing preview token is not a substitute for the production Worker credential.

The production deployment credential must be a new Cloudflare token limited to the existing Worker `apsyntracrm`, stored as the GitHub Actions repository secret `CLOUDFLARE_API_TOKEN`. Creating and storing that credential is a security-sensitive change and has not been performed pending explicit approval.

The current delivery architecture therefore has two independent activation prerequisites: GitHub Actions runner eligibility (GitHub Support ticket #5083672) and explicit authorization to create/store the Worker-scoped production token. No Workers Builds connection is required.
