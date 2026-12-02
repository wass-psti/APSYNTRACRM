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


## CP-TT-CRM-02A.2 — recovery execution record (2026-12-01)

### Latest GitHub Actions execution

- Rechecked the current `main` revision: `2db0375e56f6960646e8f1ea08a42f51fefb94cc`.
- Dispatched workflow run `46621886365` against that exact revision.
- GitHub returned six prerequisite PostgreSQL jobs as failed and the frontend job as skipped. The failed jobs have no execution steps.
- The disposable PostgreSQL check-run annotation was independently read and repeats the explicit account-level message: `The job was not started because recent account payments have failed or your spending limit needs to be increased.`
- Therefore, no PostgreSQL acceptance SQL or frontend role regression tests executed. This is a runner eligibility block, not an assertion failure.
- GitHub Support ticket `#5083672` remains the known escalation. No matching response was present in the connected Gmail search. No subscription, payment method, spending limit or Actions budget was changed.

### Worker-scoped credential preparation

- Opened the existing `apsyntracrm` Worker Settings page and verified Cloudflare's dedicated **API token for external CI/CD** control.
- The Worker-specific creation form displayed scope `apsyntracrm` and permission `Individual Workers Editor`. This is the documented least-privilege deployment credential; no global API key, Account Admin, Workers Admin, DNS, Pages or unrelated permissions were selected.
- Cloudflare displayed a successful creation confirmation for a token named `CI/CD token for apsyntracrm`. The token was not successfully transferred into the GitHub repository secret store. The current GitHub repository secrets still list only `CF_WATCHDOG_PREVIEW_API_TOKEN`; `CLOUDFLARE_API_TOKEN` is absent.
- Cloudflare Account API Tokens lists the newly created token, with Individual Workers Editor permission and no use recorded. Treat it as an unused credential. Before deployment, either securely copy this one-time token into GitHub Actions secret `CLOUDFLARE_API_TOKEN` or revoke it and create a replacement through the same Worker-specific control. Never place the token in source, logs, chat or application runtime.
- No production deployment was attempted with an unavailable secret.

### Isolated persistence environment

- Rechecked Supabase development branches. The existing `apsyntra-invites-staging` branch remains unsuitable for role persistence acceptance; it has only the minimal invite-related schema. The `ojt-migration-test` branch remains `MIGRATIONS_FAILED`.
- The suitable option remains a fresh isolated branch from the production schema without production data. The previously quoted compute cost is $0.01344/hour. The branch has not been created because the explicit cost approval was not present in this request.
- No production data, role assignments, schema, migrations or authorization policies were modified.

### Acceptance status

| Gate | Result |
| --- | --- |
| Current main revision independently checked | Verified |
| GitHub Support response / runner restoration | Pending; latest run still blocked |
| Worker-scoped token creation | Created; not yet stored in GitHub |
| GitHub Actions deployment secret | Missing |
| Twelve-mapping regression execution | Blocked before runner assignment |
| PostgreSQL acceptance execution | Blocked before runner assignment |
| Isolated role edit/save/refresh persistence | Pending isolated branch |
| Exact main revision deployment | Not attempted; preconditions unavailable |
| Hosted duplicate removal | Not accepted; no new Worker deployment |
| Authentication and session continuity | Previous signed-in refresh observation retained; post-deployment acceptance pending |
| Inference-only/no-training constraint | No training code or training-related workflow introduced |

The direct Cloudflare deployment architecture remains unchanged. No second deployment system, self-hosted runner, local clone/setup, production migration, or additional role/authorization restrictions were introduced.


## CP-TT-CRM-02A.3 — runner, credential and hosted evidence (2026-12-01)

### Main revision and GitHub Actions rerun

- Current `main` at the start of this checkpoint was `9e7932e3565a08d53ff1e682fca236bb3cd9e7df` (CP-CRM-CF-04B first-release blocker reconciliation).
- Re-dispatched the existing `apsyntra-frontend.yml` workflow after adding the production deployment secret: run `46625321170`, head `9e7932e3565a08d53ff1e682fca236bb3cd9e7df`.
- The six prerequisite PostgreSQL jobs failed in approximately two seconds with empty step lists; the frontend job was skipped. The disposable PostgreSQL check-run annotation again stated that the job was not started because recent account payments had failed or the spending limit needed to be increased.
- The authenticated GitHub **Budgets and alerts** page shows the account's Actions budget at `$0.00 / $0.00` and status `Usage blocked`. The current-month usage page shows gross usage `$18.51` and billed usage `$0`. No budget, spending limit, payment method, subscription or plan was changed.
- The GitHub Support portal did not expose ticket `#5083672` at the attempted request/ticket URLs, and the connected Gmail search returned no matching response. The ticket's current support-agent status could not be independently verified. No duplicate support ticket was submitted.
- Root cause remains external to the repository workflow: GitHub is refusing hosted runner startup before any job steps. Removing the zero-dollar Actions budget or increasing it would change the spending guardrail and was not done.

### Worker-scoped Cloudflare deployment credential

- The previously created but unstored Worker token was deleted from Cloudflare's Account API Tokens list because its one-time value had not been securely stored.
- Recreated a replacement through the existing `apsyntracrm` Worker's **API token for external CI/CD** control. Cloudflare's creation flow identified the scope as the single `apsyntracrm` Worker and the permission as **Individual Workers Editor**.
- Copied the new one-time token directly from the Cloudflare UI into the GitHub repository secret form. The secret value was not printed, placed in source, or added to any runtime variable.
- GitHub confirmed **Repository secret added**. A subsequent `gh secret list` read confirmed `CLOUDFLARE_API_TOKEN` exists, timestamp `2026-12-01T10:18:25Z`, alongside the unchanged preview secret `CF_WATCHDOG_PREVIEW_API_TOKEN`.
- The subsequent workflow run `46625321170` still failed before runner assignment. Therefore the new secret is configured, but it has not yet been consumed by Wrangler and successful token-authenticated deployment is not yet proven.

### Main source versus hosted Worker

- Current `main` `frontend/app.js` blob: `cb80fa5dcf33836c7362b84be9811c0f4a05b8e8`. The source no longer contains the `Manage application roles` label or the legacy `section.dataset.localRoleSection=roleModule` generator; it retains the shell cleanup for a previously mounted duplicate.
- Fetched the actual public Worker entry point and its referenced `frontend/app.js` asset. SHA-256 of the current `main` file: `d938b2f80803950d193050c4445c2e894bbf96faedb56c7b1ad0787cd041d74d`. SHA-256 of the hosted asset: `c7f9bb967b8a7fb98072fd3a2fd9dc31a640dddf6017051ab155fe22aefdf66f`. They are not identical.
- The hosted JavaScript still contains `Manage application roles`. The authenticated in-app browser also renders that duplicate on TimeTracker.
- The header `Role Configuration` launcher and sidebar `Role Configuration` navigation entry are both present in the authenticated browser. The same page reports `Secure session`, `Live synced`, and an authorized Realtime connection at the time of inspection.
- This is direct proof that the production Worker is still serving an older app asset. No production deployment was attempted because the mandatory PostgreSQL and frontend validation gates did not run.

### Role persistence and test environment

- Read-only inspection of the production database's PostgreSQL catalog confirmed the existing native role snapshot/write RPC families, including the scoped-six, FuelTrans, Fund Tracker, Charter Navigator, Tool Traceability and shared user-management contracts. No production rows or definitions were changed.
- The current `application-role-configuration.test.mjs` covers all twelve application mappings, supported defaults, the shared role editors, the retained Tool Traceability save path and the duplicate-section cleanup.
- The existing workflow's PostgreSQL jobs run against disposable PostgreSQL 17 services, but none started in run `46625321170`; no SQL acceptance is claimed.
- The existing invite staging branch is not a ready role-persistence environment, and the other existing test branch is still migration-failed. A new production-schema-derived Supabase branch remains the appropriate isolated runtime environment. Its previously quoted nonzero hourly cost has not been explicitly approved, so no new branch was created.
- No real production user's role was changed, and no production role assignment was used as a test fixture.

### Updated acceptance matrix

| Gate | Result |
| --- | --- |
| Worker-scoped credential recreated | Verified |
| `CLOUDFLARE_API_TOKEN` stored as GitHub repository secret | Verified |
| GitHub hosted runner restoration | Blocked by Actions budget/account restriction |
| GitHub Support ticket `#5083672` resolution | Pending; current ticket status inaccessible |
| PostgreSQL 17 disposable acceptance | Not executed; jobs never started |
| Twelve-mapping / role-editor regression execution | Not executed; frontend job skipped |
| Isolated role edit/save/refresh persistence | Pending isolated branch |
| Main source duplicate cleanup | Verified |
| Hosted duplicate absent | Failed; hosted asset still contains duplicate |
| Header and sidebar Role Configuration entry points | Verified in current authenticated browser |
| Current authenticated session / Realtime | Verified at inspection; fresh refresh persistence not retested |
| Exact main revision deployment | Not attempted; validation gates did not pass |
| Temporary Supabase resources | None created; nothing to clean up |
| Inference-only/no-training constraint | Preserved; no training or model-parameter optimization code/process/dependency introduced |

The active architecture remains GitHub Actions building and validating `main`, followed by direct Cloudflare API deployment to the existing Worker. No Cloudflare GitHub App deployment path, second Worker, local repository clone, self-hosted runner, production migration, permission expansion or additional spend was introduced.


### Latest-main confirmation after credential activation

- GitHub Actions was dispatched again against the actual current main revision `8e3131b20de592f3c5fc3b12247a36ced62ac73b`: run `46626669355`.
- All six prerequisite PostgreSQL jobs again failed before steps were assigned; the frontend job was skipped. The check-run annotation repeated the account payment/spending-limit restriction.
- This confirms the missing deployment secret is no longer the current blocker. Runner eligibility remains the blocking dependency.
- The Supabase branch cost was re-quoted through the connected organization: `$0.01344/hour`. No explicit cost approval has been given; no branch was created.


## CP-TT-CRM-02A.4 — recovery execution and branch provisioning diagnosis (2026-12-01)

### GitHub Support escalation

- Recovered the correct authenticated ticket route: `https://help.github.com/ticket/personal/0/5083672`.
- Confirmed ticket `#5083672` remains **Open**, with the original report and one follow-up comment visible (2 comments total).
- Submitted a follow-up containing workflow runs `46626669355` and `46625321170`, the six pre-runner job failures, the zero-dollar Actions budget / Usage blocked evidence, current-month gross usage `$18.51` and billed usage `$0`, and the request to restore included runner eligibility without a subscription upgrade or increased spending limit.
- No Support response or resolution is present yet. No duplicate ticket was created.

### Current main and latest runner evidence

- At inspection, latest `main` was `9b9a3c89974d8c4842572153e949cc35dde5e95d` (CP-CRM-CF-04C checkpoint).
- Automatic run `46628252722` against that revision failed. All six prerequisite PostgreSQL jobs have empty step lists; frontend was skipped. The exact GitHub check annotation again states that the job was not started because recent account payments have failed or the spending limit needs to be increased.
- `CLOUDFLARE_API_TOKEN` remains present in repository secrets (created `2026-12-01T10:18:25Z`). Its value is not retrievable from GitHub and was never exposed. The secret is configured, but no workflow runner has consumed it.

### Isolated branch provisioning diagnosis and cleanup

- The user authorized the temporary isolated branch at the previously quoted `$0.01344/hour`. Branch `cp-tt-crm-02a4-role-acceptance` was created as no-production-data (`with_data=false`), ID `7ce4bc8b-22f5-46e1-9844-a62866803acf`, project ref `dzqkiuiobzjnhpnqqtnf`.
- Supabase marked it `MIGRATIONS_FAILED`. PostgreSQL 17.12 was reachable, but the project schema was empty: no public tables and no rows in `supabase_migrations.schema_migrations`.
- Queried the branch's actual PostgreSQL logs for the provisioning window. The first project migration attempted `DROP TRIGGER IF EXISTS work_boards_realtime_change ON public.work_boards` and failed with SQLSTATE `42P01`, `relation "public.work_boards" does not exist`. The branch migration stream therefore assumes an existing Stage G M45 baseline that is not present in the repository's tracked migration history.
- This is a migration-baseline reconstruction gap, not a PostgreSQL connectivity failure. Blindly resetting or replaying the branch would repeat the same first-migration failure. The branch cannot certify real application role persistence in this state.
- Deleted the unusable branch immediately to stop hourly charges. A subsequent branch listing confirms it is absent. No test data was inserted, no production data was copied, and no production schema or role assignment was changed.
- A replacement branch must be created only after an independently verified schema-only baseline is available; do not use `with_data=true` as a shortcut because that would copy production data.

### Read-only production contract inspection

- Queried the production PostgreSQL catalog without modifying rows or definitions. All ten required role snapshot/write signatures were present: scoped-six, FuelTrans, Tool Traceability, Fund Tracker, Charter, shared role management, user-management snapshot, Tool Traceability page/update and central role configuration snapshot.
- Existing frontend source tests enumerate 13 registered application IDs mapping to 12 unique role modules (Toolbox and TalkBox share the Toolbox Issues module), check all twelve defaults against supported role options, cover the shared role editors, and verify the duplicate-section cleanup.
- These are source and production-catalog observations only. They are not a substitute for executing the committed Node tests or the role write/readback contract against an isolated database.

### Updated CP-TT-CRM-02A.4 acceptance

| Gate | Result |
| --- | --- |
| GitHub Support ticket located and follow-up posted | Verified; still open, no support response |
| Zero-dollar Actions budget preserved | Verified; unchanged |
| Hosted runner eligibility restored | Blocked by GitHub account billing/runner restriction |
| Latest-main PostgreSQL runner execution | Not started by GitHub |
| Latest-main frontend regression execution | Skipped by GitHub |
| Temporary isolated branch provisioned | Created, then failed due missing tracked baseline |
| Branch failure root cause | Verified from PostgreSQL logs: missing `public.work_boards` relation in first tracked migration |
| Failed branch deleted to stop hourly charges | Verified |
| Twelve mapping and editor tests | Source inspected; execution pending |
| Production role RPC contracts | Read-only catalog presence verified |
| Isolated role edit/save/fresh-session readback | Pending; no valid isolated schema available |
| Cloudflare deployment secret | Verified present |
| Exact latest-main production deployment | Pending; no CI runner / no successful validation |
| Hosted duplicate removed | Not achieved; prior live asset mismatch remains unresolved |
| Authentication and session continuity | Existing browser session observed active; post-release continuity not certified |
| Temporary test resources | Failed branch removed; no remaining branch created by this checkpoint |
| Inference-only / no-training requirement | Preserved; no training loops, parameter updates, or training dependencies introduced |

### Required next technical dependency

Build and validate a complete schema-only baseline that can initialize a no-production-data Supabase branch before replaying the tracked migration stream. The baseline must include the existing Stage G M45 core objects required by the first tracked migration, and then replay all migrations in order with PostgreSQL 17. Only after that branch reaches a healthy migration state can role editor writes, authoritative snapshots, revision checks and fresh-session persistence be tested. Keep GitHub Actions billing restrictions unchanged while Support investigates; do not bypass runner assignment or deploy an unvalidated asset.


## CP-TT-CRM-02A.5 — baseline reconstruction and runner recovery checkpoint (2026-12-01)

### Authoritative production inventory

- Supabase project `jtlusodorfnyzgyuewkz` is `ACTIVE_HEALTHY`, PostgreSQL `17.6.1.165` (engine 17), region `ap-southeast-2`.
- Production migration ledger contains 377 versions. The current `main` tree contains 377 SQL migration files. An exact set comparison found no duplicate repository versions, no repository-only versions and no database-only versions.
- The first tracked migration remains `20260917142647_stage_g_m46_boards_backend_data_contract_recovery.sql`; its header explicitly states it is a forward-only recovery for the certified M45 production schema and its SQL references pre-existing `public.work_board_items`, `public.work_board_item_updates`, `public.work_board_item_files`, `public.work_board_events`, `public.profiles` and `public.work_board_access`.
- Read-only catalog inventory for application schemas: `public` 126 tables / 5 views / 17 sequences; `private` 73 tables / 8 sequences; `agt` 38 tables / 4 views / 8 sequences; `dda` 7 tables. These counts exclude platform-managed schemas and are not a complete schema dump.
- The repository has no root `supabase/config.toml`; there is no tracked M45 bootstrap SQL file. Prior `CP-CRM-PERF-01B` documentation independently recorded this same M45 baseline gap and required a protected schema-only bootstrap.

### Schema-only export attempt

- The user has now explicitly authorized reconstructing a schema-only baseline from production, excluding all production rows and credentials.
- Existing authorized Mac toolchain has Supabase CLI `2.121.0` and local `pg_dump 18.6`. Supabase CLI authentication is valid for the correct project.
- Executed `supabase db dump --project-ref jtlusodorfnyzgyuewkz --schema public,private,agt,dda --file /tmp/apsyntracrm-schema-only.sql`. CLI successfully initialized its temporary login role and reached the remote dump stage, but failed before producing the file because Docker Desktop's daemon is not running / unavailable at `unix:///Users/informationtechnology/.docker/run/docker.sock`.
- CLI dry-run confirms it wraps `pg_dump --schema-only` in its pinned Docker image. The host has `pg_dump 18.6`, but the CLI did not expose the temporary login-role connection credentials for a direct host invocation.
- No Docker daemon was started, no new local repository was cloned, no database password was reset or exposed, and no production database object was modified.
- A valid full M45 baseline has therefore **not** been generated. Do not substitute a partial catalog-derived script or an incomplete public-only schema for the full baseline.

### Role mapping and regression source inspection

- Read `frontend/tests/application-role-configuration.test.mjs`. It defines 13 application IDs mapping to 12 unique role modules (Toolbox and TalkBox share the Toolbox Issues module), checks all defaults against supported role options, checks all eleven shared editors for registered-name presentation and retained internal IDs, and checks existing domain editor write paths and duplicate-section cleanup.
- Read `frontend/tests/role-configuration-client.test.mjs`. It checks bootstrap verification, workspace-scoped snapshots, staged proposal-only writes, exact persisted proposal readback and UI success messaging only after authoritative readback.
- These files were inspected from GitHub but were not executed. No role write was issued against production.

### GitHub runner revalidation

- Manually dispatched `.github/workflows/apsyntra-frontend.yml` against `main`: run `46630618220`, head `b3892604a5f856fdbb9dd87cccae4cebfd08f3d7`.
- All six PostgreSQL prerequisite jobs failed before runner assignment; all had empty step lists. The frontend job was skipped. Check annotation again states: `The job was not started because recent account payments have failed or your spending limit needs to be increased.`
- This is a current-main, manual-dispatch reproduction. No hosted runner was assigned and no application build or PostgreSQL test step ran.
- GitHub Support ticket `#5083672` remains open. Authenticated ticket view shows four comments, including prior follow-ups; no Support response or account-level determination is present. The Actions spending restriction has not been relaxed.

### Branch cost and environment gating

- Current Supabase organization branch cost quote: `$0.01344/hour`.
- No new branch was created. The previous failed `cp-tt-crm-02a4-role-acceptance` branch has already been deleted and is absent from the current branch list.
- The user has approved an isolated no-production-data branch in principle, but the current quoted hourly amount has not been explicitly confirmed for this new provisioning attempt. Obtain confirmation of `$0.01344/hour` before creating the next branch. Do not create a branch while the baseline is still unavailable.

### Out-of-scope advisor observation

- Supabase's read-only advisor output surfaced an existing RLS-disabled advisory covering 65 tables across several schemas. This CP does not authorize an RLS or authorization redesign; no remediation SQL was run and no policy/permission state was changed. Keep this observation separate from the functional role persistence work.

### Updated acceptance matrix

| Gate | Result |
| --- | --- |
| Production Supabase health and PostgreSQL 17 | Verified |
| Repository migration file count vs production ledger | Verified exact 377/377 version-set parity |
| M45 baseline provenance / tracked source | Failed: no baseline artifact in repository |
| Production schema-only export | Blocked: Supabase CLI requires unavailable Docker daemon for its pg_dump container |
| Production schema/row separation | No data exported; no production writes |
| Fresh no-production-data branch | Pending baseline and explicit hourly-cost confirmation |
| GitHub Support ticket #5083672 | Open, four comments, no Support response |
| Current-main hosted runner assignment | Failed: run 46630618220, runner jobs never started |
| Twelve application role mapping source checks | Inspected; not executed |
| Role editor and role client regressions | Inspected; not executed |
| Production role RPC catalog | Previously verified 10/10 signatures present; read-only |
| Isolated role edit/save/fresh-session readback | Pending |
| Latest-main Cloudflare release and asset parity | Pending; validation pipeline did not run |
| Inference-only / no-training requirement | Preserved; no training-related code or execution path introduced |

### Next execution dependency

Obtain a supported schema-only export path without changing production credentials or starting an unapproved local stack. The current CLI route is blocked solely by the absent Docker daemon on the authorized workstation; the GitHub hosted route remains blocked by account-level runner eligibility. Once a provenance-verified M45 schema-only baseline exists, commit it as the earliest migration, validate the baseline and all 377 existing migrations in PostgreSQL 17, then provision the isolated branch (after cost confirmation) and execute role persistence acceptance. Keep the zero-dollar Actions spending restriction unchanged.


### Latest-main runner and hosted-asset verification addendum

- After the prior checkpoint, `main` advanced to `999626a592e7bf0057754a11dc3224d1c2fd1d0e` (CP-CRM-CF-04E runner-allocation evidence).
- Manual dispatch run `46630618220` was against `b3892604a5f856fdbb9dd87cccae4cebfd08f3d7`; all six prerequisite jobs again had zero steps and failed before runner assignment, while frontend was skipped. Check annotation retained the payment/spending-limit restriction.
- Independently fetched the current `main` `frontend/app.js` through authenticated GitHub API and the deployed Worker asset through the production origin. SHA-256:
  - Current `main`: `d938b2f80803950d193050c4445c2e894bbf96faedb56c7b1ad0787cd041d74d` (944,422 bytes).
  - Hosted Worker asset: `c7f9bb967b8a7fb98072fd3a2fd9dc31a640dddf6017051ab155fe22aefdf66f` (945,207 bytes).
- The current `main` asset does not contain the legacy `section.dataset.localRoleSection=roleModule` generator or the duplicate `Manage application roles` heading. The hosted asset contains both. Byte-for-byte parity therefore **fails**, and the live Worker is serving a stale frontend asset relative to current `main`.
- No deployment was attempted: the current-main validation workflow cannot obtain hosted runners, so its frontend and PostgreSQL gates have not passed. Do not bypass those gates by directly deploying the unvalidated asset.



### Final CP-TT-CRM-02A.5 execution evidence

- Dispatched the full frontend validation workflow against the then-current main revision `ea8eea1baac399cdf583a9a1514ecc2b15db5a46`: run `46631876826`.
- All six PostgreSQL prerequisite jobs again failed before runner assignment with empty step lists; frontend was skipped. The check annotation again cites recent account payments / spending limit.
- Added this latest run and its exact result to GitHub Support ticket `#5083672`. The authenticated ticket now shows **Open / 6 comments**; no GitHub Support response is visible.
- A separate exploratory read-only catalog aggregation query failed with SQLSTATE `53100` (temporary-file space exhaustion) because its catalog joins multiplied rows. No DDL or DML was issued. A subsequent Supabase project check still reported `ACTIVE_HEALTHY` on PostgreSQL 17.6.1.165. No further broad catalog aggregation was attempted.


## CP-TT-CRM-02A.6 — M1 production schema inventory checkpoint (2026-12-01)

### Execution scope

- Used the existing APSYNTRACRM production project `jtlusodorfnyzgyuewkz` as the schema authority.
- All database inspection was read-only. No production rows, DDL, role assignments, credentials or secrets were modified or exported.
- No Supabase branch/project was created and no additional infrastructure charge was incurred.
- All work was committed directly to repository `main`; no local repository clone or setup was performed.

### Verified production catalog inventory

Read-only PostgreSQL catalog queries returned the following objects in the four application schemas:

| Schema | Tables | Views | Sequences | Indexes | Routines |
| --- | ---: | ---: | ---: | ---: | ---: |
| public | 126 | 5 | 17 | 308 | 553 |
| private | 73 | 0 | 8 | 139 | 255 |
| agt | 38 | 4 | 8 | 79 | 59 |
| dda | 7 | 0 | 0 | 12 | 9 |
| **Total** | **244** | **9** | **33** | **538** | **876** |

- The public schema currently has 108 row-level-security policies. These were inventoried only; no policy changes were made.
- Production remains `ACTIVE_HEALTHY` on PostgreSQL 17.6.1.165.
- Production migration ledger and repository migration file inventory both contain 377 versions, with exact version-set parity (previously verified).
- The tracked history still begins with M46 and lacks the Stage G M45 bootstrap artifact.

### M45 dependency objects captured

A targeted read-only extraction captured column metadata, defaults, identity attributes, RLS flags, constraints, indexes and non-internal triggers for the existing core dependency tables:

- `public.profiles`
- `public.workspaces`
- `public.work_boards`
- `public.work_board_groups`
- `public.work_board_items`
- `public.work_board_item_updates`
- `public.work_board_item_files`
- `public.work_board_events`

Function definitions were captured for:

- `public.ensure_default_workspace_membership()`
- `public.is_platform_admin(uuid)`
- `public.work_board_realtime_broadcast_change()`

The existing `public.profiles_self_or_admin_select` policy expression was also captured for reference. These are source-schema definitions, not exported records.

### M45 dependency discrepancy — resolved

The earlier inventory note incorrectly described `public.work_board_access` as a relation. A direct production catalog lookup established that it is an existing **function**, not a table or view:

- Signature: `public.work_board_access(uuid, text)`
- Return type: `boolean`
- Language: PL/pgSQL
- Volatility: STABLE
- Security mode: SECURITY DEFINER
- Search path: `public`
- Its complete live definition is recorded in the updated inventory JSON.

The M46 migration calls this function in its board item workspace and realtime topic contracts. The function is present in production; there is no missing-relation issue to resolve. The M45 baseline must preserve it and its dependencies, including `current_workspace_id`, `apsyntra_crm_explicit_role`, `is_platform_admin`, `profiles`, `work_boards`, and `work_board_members`.

### Expanded read-only catalog findings

Additional production catalog queries verified:

- 1,317 table constraints (public 688, private 412, agt 183, dda 34).
- 112 non-internal triggers (public 64, private 37, agt 11, dda 0).
- 876 functions; no stored procedures in the four application schemas.
- 10 installed extensions, including `http`, `pg_cron`, `pg_trgm`, `pgcrypto`, `uuid-ossp`, and `supabase_vault`.
- Function security modes: 638 SECURITY DEFINER and 238 invoker functions.

These counts are live catalog inventory, not proof that full object definitions have been exported.

### Committed inventory artifact

- Added `supabase/baselines/production-schema-inventory-20261201.json`.
- Commit: `6c814d200ea0348072a22bc08edc9ea81ce8f734`.
- The artifact contains the verified object counts, targeted M45 dependency definitions, and explicit completeness/blocker metadata.
- It contains no production records, credentials, API keys or secrets.

### M1 acceptance status

| Acceptance criterion | Result |
| --- | --- |
| Use existing APSYNTRACRM project only | Verified |
| Read-only production catalog extraction | Verified |
| No production records or credentials exported | Verified |
| Inventory of application schemas | Verified |
| Targeted M45 dependency object metadata | Verified |
| Commit schema inventory directly to main | Verified |
| Full schema-only DDL for all application objects | Pending |
| Full functions/triggers/policies/grants/types/extensions export | Pending |
| Executable M45 baseline | Not yet established |
| Baseline parity against production | Pending |

### Exact blocker and required continuation

The supported Supabase CLI `db dump --schema-only` command was attempted earlier against this project. It reached the remote dump stage but requires its pinned `pg_dump` Docker container; Docker Desktop's daemon is unavailable on the authorized workstation. The host's `pg_dump 18.6` does not have the temporary connection credentials created internally by the CLI. Do not enable a local Docker stack or reset production database credentials merely to work around this.

The committed JSON is explicitly a **partial catalog inventory**, not a restorable database baseline. M1 remains open until a supported remote schema-only export captures all required objects, dependencies, policies, grants and routine definitions, followed by deterministic comparison against production. Do not replay M46 or later migrations against the existing staging project until the baseline is complete.

### CP-TT-CRM-02A.6.1 — remote export attempt and exact remaining prerequisite

The official Supabase CLI reference confirms that `supabase db dump` runs `pg_dump` in a container. The authorized Mac has Supabase CLI 2.121.0 and native `pg_dump` 18.6, but its Docker daemon is unavailable. The current remote execution environment also has no configured Supabase/Postgres connection environment variables or `~/.pgpass`. The connected Supabase SQL tool provides read-only catalog/query access but does not provide a database connection URI or password for native `pg_dump`.

No production database password was reset, requested through an unsafe channel, or exposed. No local repository setup or Docker installation was performed. No new project/branch or paid runner was created.

A raw native `pg_dump` is technically available on the Mac, but it cannot authenticate without an approved database connection credential. The CLI's container-based filtering also must not be bypassed by dumping Supabase-managed schemas indiscriminately. A safe direct export can proceed once an approved secret-backed connection is made available, scoped to `public,private,agt,dda`, schema-only, with post-export validation for excluded managed-schema dependencies.

Current status remains **IMPLEMENTED-UNVERIFIED / BLOCKED for complete DDL export**. The catalog inventory and M45 function discrepancy correction are committed; the complete restorable baseline is not.


## CP-TT-CRM-02A.6.2 — Current production schema-only snapshot recovery (2026-12-02)

### Export provenance and integrity

- Retrieved a complete schema-only export from the existing APSYNTRACRM production project using Supabase CLI 2.121.0 and its authenticated remote pg_dump container. The Docker daemon on the workstation was not enabled or changed.
- Export scope was explicitly limited to `public`, `private`, `agt` and `dda`. No production table rows were exported. The SQL was scanned for top-level INSERT/COPY data statements and common credential/secret patterns; no matches were found.
- Immutable local evidence copy: `/tmp/cp-tt-02a62-locked-sHKPMU/production-schema-current.sql`, read-only and filesystem-locked after export.
- SHA-256: `918d07f90d83dcfbd557ae1979fd116f5812e7efd54a1a29808cf5d219ed61b8`; size: 2,728,872 bytes; 52,589 lines.
- The dump contains application-schema DDL, function definitions, views, sequences/identity definitions, triggers, policies, grants/revokes and default privileges. It does not include extension installation DDL or Supabase-managed schemas; the target Supabase platform must provide compatible dependencies.

### Live catalog reconciliation

| Schema | Tables | Views | Sequences | Indexes | Functions | Constraints | Triggers | Policies |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| public | 126 | 5 | 17 | 308 | 562 | 688 | 64 | 108 |
| private | 79 | 0 | 8 | 153 | 260 | 446 | 39 | 0 |
| agt | 38 | 4 | 8 | 79 | 59 | 183 | 11 | 0 |
| dda | 7 | 0 | 0 | 12 | 9 | 34 | 0 | 0 |
| **Total** | **250** | **9** | **33** | **552** | **890** | **1,351** | **114** | **108** |

The export's direct declarations and live catalog counts reconcile: 250 tables, 890 functions, 9 views, 114 triggers and 108 policies. Indexes are created both directly and through table/constraint definitions; the live catalog reports 552. Constraints are created both inline and as separate ALTER TABLE statements; the live catalog reports 1,351.

### Migration ledger reconciliation

- Recovered the three production-applied Employee Evaluation SQL sources whose versions were previously missing from `main`: `20261201174302`, `20261201174314`, and `20261201174323`. Each source was fetched from the repository's existing candidate file, compared byte-for-byte to the recorded production migration statement, and added to `supabase/migrations` with its checksum registered in `supabase/migration-source-manifest.json`.
- The repository and production ledger now have exact version-set parity: 383 unique SQL migration files and 383 unique production ledger versions, with zero repository-only versions, zero production-only versions and no duplicate repository versions. The latest recorded version is `20261202000000`.

### Important baseline classification — M45 remains open

This export is a **current production schema snapshot**, not a historical Stage G M45 bootstrap. It includes the cumulative schema state after the current migration stream. Applying this snapshot and then replaying M46 through current migrations would replay changes against an already-evolved schema and is not a valid blank-environment bootstrap strategy.

The snapshot is retained as a protected recovery/comparison artifact only. It must not be copied into `supabase/migrations`, applied to a blank branch as M45, or used to claim full migration replay. The required historical M45 baseline must still be reconstructed from authoritative pre-M46 source/provenance or another explicitly approved historical recovery source, then tested on PostgreSQL 17 before any disposable branch is provisioned.

### Production and scope safeguards

- Production access remained read-only. No DDL, DML, migration application, role/permission change, credential reset, or branch creation occurred.
- No Docker daemon was started; no paid Supabase branch/project was created.
- No role, RLS, session, authorization or application behavior was changed. No training or model-parameter optimization code was introduced.
