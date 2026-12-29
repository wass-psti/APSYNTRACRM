# CP-CRM-CI-OPTIMIZATION-01 — Intelligent CI workflow routing (phase 1)

## Scope and expected impact

The PR #1905 head originally triggered 64 workflows; the complete frontend suite alone produced the same failing sidebar assertion in numerous independent workflows. This change routes equivalent static contract coverage through the always-on **Shared Frontend Validation** workflow, while keeping specialized signed, browser, database, production-delivery, and cross-merge-order checks independent.

The six-file path set of #1905 is encoded in the routing regression test. Against the 64 observed workflows, 22 no longer match that shared-shell-only path set (42 remaining, a modeled 34.4% reduction). Sixteen workflow definitions now delegate their duplicate full frontend test execution on pull requests to the shared suite; these counts overlap. This is not a measured wall-clock or runner-minute saving. The ultimate 10–15 workflow target requires an additional dependency and signed-browser orchestration review.

## Core gate

Every PR, including SQL-only and CI-only changes, runs the shared syntax/stylesheet check, complete `npm test` (including pretest host builds), and production build. `Core CI merge gate` checks each result explicitly; failure, cancellation, or skipped core jobs cannot produce a green gate. Existing main-push triggers are preserved (the shared workflow additionally watches index.html and the routing test). A weekly Sunday 03:23 UTC shared rehearsal is added.

Deduplicated PR steps keep their unique checks, local host preparation where downstream browsers need it, and non-PR full-suite execution. In particular, the main/production delivery workflow, administrator capability parity, native application assignment acceptance, and the manual + OT workflow that creates additional merge-order trees retain independent full regressions. No integration result or success is synthesized.

## Routing

- Scope pure frontend contract and isolated SQL/PGlite workflows to their existing direct module, test, SQL, and script paths; newly identified direct dependencies are included.
- Preserve existing push filters; selected PR-only isolated SQL workflows retain manual dispatch and receive staggered Sunday replays (01:17–02:57 UTC).
- Preserve shared app-entry, signed authorization and session revocation, specialized live disposable backends, database migration ordering, and visual/browser coverage.
- Workflow edits themselves continue to trigger the affected workflows; the optimization PR therefore intentionally exercises the edited definitions.
- Existing production delivery and deployment jobs are not touched. No new secrets, privileges, schema migrations, or runtime application changes.

### Scoped workflow definitions (22)
- `cp-tb-independent-native-01.yml`
- `cp-tb-independent-native-02.yml`
- `cp-db-perf05-effective-access.yml`
- `time-tracker-clock.yml`
- `cp-crm-notifications-01a-ui.yml`
- `cp-crm-global-search-03a.yml`
- `apsyntra-tt-gps01.yml`
- `cp-tt-allowlisted-foreground-gps.yml`
- `cp-tt-log-location-01a.yml`
- `cp-urm-scoped02c-charter.yml`
- `cp-urm-scoped02-frt.yml`
- `cp-urm-scoped02b-six.yml`
- `cp-urm-effective01a-disposable.yml`
- `cp-ms-register-requestor-create.yml`
- `cp-tl-rh08-approved-supersession.yml`
- `cp-ms-crm-04a.yml`
- `cp-tb-independent-native-02b.yml`
- `cp-tb-independent-native-02c.yml`
- `cp-ms-crm-11a2.yml`
- `cp-ms-crm-11a3.yml`
- `cp-ms-crm-10b.yml`
- `cp-ms-crm-10c.yml`

### Delegated duplicate suite definitions (16)
- `cp-ms-crm-11a2.yml`
- `cp-ws02d-b3-negative-signed-acceptance.yml`
- `cp-ms-crm-03-native.yml`
- `cp-ws02d-b3-genuine-signed-https-ui.yml`
- `fueltrack-dashboard-ui.yml`
- `cp-frt-wf05a-archive.yml`
- `cp-frt-native-01.yml`
- `cp-tt-fm1-app-02.yml`
- `cp-ws01c-b3-controlled-create-ui.yml`
- `cp-tb-independent-native-01.yml`
- `cp-tb-independent-native-02.yml`
- `cp-tb-independent-native-02b.yml`
- `cp-tb-independent-native-02c.yml`
- `cp-ms-crm-11a3.yml`
- `pdl-aps-native-01.yml`
- `cp-tl03d-reference-ui.yml`

## Rollout / verification

1. Review this PR separately from application changes. Let the edited workflows complete and inspect any failures rather than skipping them.
2. Repository administrators should configure a branch ruleset or branch protection for `main` requiring the stable **Core CI merge gate** check (choose the exact GitHub-displayed check context after it first runs). The observed branch API reported no active branch protection and no repository rulesets; this PR intentionally does not change settings.
3. Continue reviewing any launched specialized checks before merging. The core gate only aggregates core jobs; it does not certify domain-specific acceptance. Do not mark entire path-filtered workflows as universally required unless they always report a status, because unmatched workflows can remain pending.
4. After merge, use a normal frontend-only PR to verify routing; compare queue depth, total runner minutes and elapsed time against #1905. Check a representative SQL PR and shared auth change to verify retained security tests.
5. Optional rollback: revert this PR as a single commit, then review the ruleset if administrators had made the new check required.

Tests: run `node --test scripts/tests/ci-optimization-01.test.mjs`. It verifies all scoped PR triggers, the shared gate, retained shared app/security workflows and conditional full-suite delegation. It is invoked by Shared Frontend Validation.
