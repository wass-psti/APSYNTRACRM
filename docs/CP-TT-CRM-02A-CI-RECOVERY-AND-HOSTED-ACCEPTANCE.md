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
