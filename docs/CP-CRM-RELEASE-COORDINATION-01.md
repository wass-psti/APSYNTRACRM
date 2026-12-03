# CP-CRM-RELEASE-COORDINATION-01 — Integration coordinator foundation

## Inventory (2026-12-03)

Baseline: `1a2124fad05d9f361dd957476607dbadff3a5832`. Git tree contains 158 workflow YAML files; inventory count does not imply every historical workflow is active.

- `.github/workflows/apsyntra-frontend.yml`: path-filtered push and manual triggers; frontend depends on seven disposable PostgreSQL jobs. Main-only production dry run, credential check, rollback preflight, deployment, hosted comparison and automatic rollback run within the frontend job. The workflow-level concurrency group includes a unique suffix for manual runs; manual main runs can overlap automatic main runs.
- `.github/workflows/cp-crm-cf-01.yml`: read-only hosted comparison using an exact main-history revision.
- `.github/workflows/cp-crm-cf-origin.yml`: edge origin candidate tests, not a Worker release entrypoint.
- `.github/workflows/cp-ic-crm-03a-persistence.yml`: disposable INTRACOM PostgreSQL contracts.
- `docs/CP-CRM-MANUAL-WRANGLER-DEPLOYMENT.md`: normal release uses the frontend workflow; manual dashboard incident recovery remains possible.
- Existing release scripts: `npm run deploy:cloudflare:production`, `npm run verify:cloudflare:production`, `scripts/cp-crm-cf-04h-rollback-failure-simulation.mjs`.

PR #1069 remained open at `77b1f137a415babb170db51f7489846ff6e8688e`. Comparison against inspected main found main 28 commits ahead of the candidate and candidate 41 commits ahead of main (diverged). Run 47023365269 job 143970267601 failed Prettier on `scripts/time-tracker-browser-acceptance.mjs`. Main frontend run 47026549007 reported success. Neither implies a fresh integrated INTRACOM candidate.

## Candidate convention

Use a named candidate branch for each workstream; preserve existing branches. Record PR, full candidate SHA, observed main SHA, comparison and relevant check/run URLs. Candidate checks may run independently. When main advances, reconcile on the candidate or a separate integration branch without force-pushing existing work. Validate the exact integrated revision, not merely a previously successful candidate SHA. Keep existing review/check expectations; no repository permission or application role changes.

Run the read-only evidence reader from a repository checkout or by retrieving the script from the exact commit:

```sh
node scripts/cp-crm-release-coordinator.mjs wass-psti/APSYNTRACRM 1069
node --test frontend/tests/cp-crm-release-coordinator.test.mjs
```

The reader uses existing authenticated GitHub CLI access, does not require installation of additional packages, and makes no GitHub writes. It re-reads PR and main after collecting exact-head check runs, reports divergence, stale snapshots and failed/pending/unknown observations. A successful observation is **not** merge authorization, a required-check certificate, or production acceptance. GitHub reviews, classic commit statuses, relevant workflow/job selection and actual integrated SHA must be evaluated separately. No autonomous merge or release is performed.

## Release coordination follow-up

Separate validation evidence from deployment evidence while preserving the existing full regression suite and current runner budget. Adopt one stable production concurrency group covering preflight, deployment, hosted acceptance and rollback, not merely the deploy command; avoid canceling in-progress releases. A unique manual run group must not bypass this lane. GitHub concurrency may replace pending runs and is not a strict FIFO queue. Avoid older runs overwriting a newer release; use exact revision and current release intent checks after acquiring the lane. Normal manual releases should use the coordinated path; dashboard incident recovery is an explicitly recorded exception, not an independently guaranteed mutex.

Before changing the production workflow, test its execution/rollback behavior in isolation and review all direct deployment entrypoints. No new production deployment, database migration, credentials, permissions, role restrictions or training processes are introduced by this foundation.

## Candidate workflow coordination changes

The candidate retains the existing frontend job, seven PostgreSQL dependencies and production scripts. Main push and manual runs share a single stable workflow-level production concurrency group, so preflight, upload, hosted verification and rollback remain in the same lane. Candidate branches keep independent groups. Candidate dry-run and mocked rollback checks do not contact production. An exact-revision validation summary is recorded before live release activity; main records deployment/hosted/rollback outcomes separately.

The main release intent is re-read after validation and before credential/preflight steps. Superseded revisions do not deploy; if a newer main commit did not trigger validation because of path filters, dispatch the existing workflow on current main. A failed revision check cannot authorize deployment. This is operational revision coordination, not a new application or repository authorization policy.

Before merging this workflow change, drain any older production runs using the previous concurrency group and confirm the existing INTRACOM release checkpoint is resolved. GitHub concurrency is not FIFO, cannot serialize external dashboard recovery, and can replace pending runs. Existing manual incident recovery must not overlap an active workflow release; record its outcome. These are remaining operational acceptance items, not certified production behavior.

## Dependency-aware candidate selection (01B)

The exact-SHA coordinator reports a supplemental regression plan from the same pinned GitHub comparison. Full frontend and seven PostgreSQL dependencies remain unchanged. Isolated INTRACOM, TimeTracker, Material Sourcing, Tool Traceability, TalkBox, DDA, Employee Evaluation and M45 replay changes select mapped supplemental workflows. Renames consider old and new paths. Unknown paths, shared runtime, production SQL, unreconciled bases and comparisons at GitHub's 300-file cap require broad review. The mapping is not a substitute for GitHub path triggers, all required checks or application-specific review. Candidate validation is also wired to the named 01B branch in the existing frontend and INTRACOM push workflows; these are validation-only branch runs, while production deployment remains main-only. No automatic dispatch, new runner job or permissions are introduced. Reuse existing exact-revision runs; dispatch missing relevant manual workflows through their current supported entrypoints. A PR-triggered check must retain its existing event and be inspected for actual checkout revision/tree.

INTRACOM's existing push workflow now includes the native adapter, route, app unit tests and source modules; the selector also recommends the existing manual persistence workflow for candidate branches outside its current push branch list. Do not treat a missing or skipped targeted workflow as acceptance.
