# CP-INTRACOM-UI-05A — React-Native Repository Integration and Operational Workflow Parity

**Status:** M1–M11 verified; M12 release certification pending  
**Repository:** `wass-psti/APSYNTRACRM` (public)  
**Implementation baseline:** `10223cfecc3790b6ec1b66770f58718cea5cddce`  
**Production native activation:** Disabled — `INTRACOM_NATIVE_ENABLED=false`

## Objective

Unify the completed React portal and the existing native Supabase repository through one shared React application architecture. Preserve the existing repository adapter, six signed RPC contracts, ordered SQL candidates, authentication, CRM roles, grants and production database structure.

## Recommended technical approach

Use the shared React application host for both modes. Keep `DemoPortal` isolated as the existing synthetic demonstration mode and mount `NativePortal` only when the existing native-mode flag is explicitly enabled by its separate release gate. The native React component consumes `createIntracomRepository` and the existing CRM RPC client; it does not create a second data layer, persist native content in browser storage, or fall back to synthetic records.

React owns presentation and component lifecycle; the existing signed repository remains authoritative for data and mutations. Continue using the existing six RPC contracts and disposable GoTrue/PostgREST/Chromium harness. No new production data model or permission surface is required for M9–M10.

## Implementation scope and milestones

| Milestone | Deliverable                     | Status                          | Measurable acceptance                                                                                                                                                                                                                                                                                                              |
| --------- | ------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1        | Architecture reconciliation     | VERIFIED — PR #1192             | Shared host, repository adapter, six signed RPC contracts and ordered SQL candidates reconciled                                                                                                                                                                                                                                    |
| M2        | Shared React host               | VERIFIED — PR #1192             | Demo and native modes use one React mount lifecycle; no legacy imperative native renderer is mounted                                                                                                                                                                                                                               |
| M3        | Native directory integration    | VERIFIED — PR #1192             | TimeTracker-first UUID projection; 43 reconciled Work Management identities remain authoritative                                                                                                                                                                                                                                   |
| M4        | React Discussion Feed           | VERIFIED — PR #1192             | Native search, filters, status views, sorting and cursor pagination use the signed list contract                                                                                                                                                                                                                                   |
| M5        | React Thread Detail             | VERIFIED — PR #1192             | Original post, replies, activity timeline, resolution history and focus targets use the signed detail contract                                                                                                                                                                                                                     |
| M6        | Lifecycle integration           | VERIFIED — PR #1215             | All 11 lifecycle commands; revision history, receipt replay, moderation, stale-write rejection and two-session browser lifecycle                                                                                                                                                                                                   |
| M7        | Department Workspaces           | VERIFIED — PR #1219             | Seven live department projections, 43 unique disposable identities, department-filtered lists and browser acceptance                                                                                                                                                                                                               |
| M8        | Daily Toolbox and Reports       | VERIFIED — PR #1220             | Live status/owner counts, priority/due metrics, report filters, contributor rankings and publication-department attribution                                                                                                                                                                                                        |
| M9        | Persistence and synchronization | VERIFIED — workflow 47995000382 | Both authenticated users read the same final committed thread snapshot; both browser contexts reload and render the persisted description, replies, activity and resolution                                                                                                                                                        |
| M10       | Concurrency and recovery        | VERIFIED — workflow 47995000382 | Exact receipt replay creates one mutation; mismatched receipt payload and stale revisions return PT409; conflicting writes from two sessions produce one winner; ambiguous commit retries reuse the exact request envelope                                                                                                         |
| M11       | Responsive acceptance           | VERIFIED — workflow 48008290886 | Four viewports, six native portal surfaces and both themes; no document/body/portal horizontal overflow, no browser errors, and both disposable authenticated sessions remain on native data                                                                                                                                       |
| M12       | Release certification           | PENDING                         | Candidate full frontend regression and production build passed (workflow 48060406334 on revision `b82b6d433b81ea7f61f95093b6c95fead9c484e5`); latest-main revalidation and standard mainline Cloudflare Worker delivery/hosted asset verification remain pending; native activation and production database state remain unchanged |

## M9 — Persistence and synchronization acceptance

The candidate extends the existing authenticated browser lifecycle test after reopen:

- Reload the author and receiving-department browser contexts independently.
- Verify both signed repository sessions read identical thread, reply, event, resolution and revision snapshots.
- Verify the final status, department, owner, priority, pin state and edited description.
- Verify hidden replies remain hidden, visible replies remain visible, and closure/reopening events and resolution history survive reload.
- Verify the React interface renders the same committed state after each reload.
- Keep all test users and records disposable; no production discussion records are created.

## M10 — Concurrency and recovery acceptance

The candidate extends the existing GoTrue/PostgREST tests without changing the RPC contract:

- Replay an identical request envelope and verify the stored receipt returns the original result.
- Reuse the same request ID with a different payload and require `PT409`; verify no second thread is created.
- Submit a stale edit after a newer reply has advanced the thread version and require `PT409`; verify the newer description remains unchanged.
- Race an author edit and receiving-owner update from two distinct authenticated sessions using the same expected version. Exactly one operation may commit; the loser must receive `PT409`, and the winning version must have exactly one event.
- Retain the existing concurrent close, duplicate receipt, ambiguous commit and exact-envelope retry acceptance.
- Verify version and event history contain no duplicate mutations.

## M11 — Responsive acceptance

**Status:** VERIFIED — workflow 48008290886, exact candidate revision `8388ea275339168ffcf71eafa904b72c6927d92c`.

The disposable GoTrue/PostgREST/Chromium job passed the complete native portal responsive matrix:

- Viewports: desktop 1440×900, tablet portrait 834×1112, tablet landscape 1024×768, and mobile 390×844.
- Surfaces: Discussion Feed, New Thread, Thread Detail, Department Workspaces, Daily Toolbox, and Management Reports.
- Themes: light and dark on every surface at every viewport.
- Layout assertions: document, body and native portal bounds remain within the viewport; no horizontal page overflow.
- Functional assertions: native React renderer remains mounted, all five navigation entries remain available, department cards and toolbox/report content render, and no synthetic demo fallback appears.
- Runtime assertions: no uncaught browser errors, unexpected console errors, failed requests or unexpected HTTP responses.
- The same two disposable authenticated GoTrue sessions continue to exercise the actual signed repository and browser-rendered state. The PostgreSQL 17 job also passed all five persistence, read, signed RPC, concurrency and directory-reconciliation checks.

The browser log emitted `INTRACOM_M11_RESPONSIVE_ALL_PAGES_PASS · 4 viewports · 6 surfaces · 2 themes` and `INTRACOM_REAL_GOTRUE_NATIVE_BROWSER_PASS`.

## M12 — Release certification

**Status:** CANDIDATE VALIDATION VERIFIED — workflow 48060406334 on revision `b82b6d433b81ea7f61f95093b6c95fead9c484e5`; latest-main revalidation, mainline merge and hosted asset parity remain pending.

Required release checks:

- Shared full frontend validation workflow `48059212387` passed on candidate revision `22e06e97c5f1d802ffe8b2791ba08d58a23b0d6f`, including seven disposable PostgreSQL jobs, frontend regression tests, production build/package steps, local Workers HTTP validation, INTRACOM source quality and Cloudflare deployment dry-run/rollback simulation.
- Retain the passing INTRACOM disposable persistence workflow 48008290886 on M11 responsive acceptance revision `8388ea275339168ffcf71eafa904b72c6927d92c`.
- Reconcile the candidate with latest public main `bd247fa004982a6521f0a2f9d4d7b7962c7a4ff6` through merge commit `c3791d36e4906bdaa7186580335b1e1e7a5816d4`; the latest Project Leads UI commits and all concurrent mainline changes are preserved, with zero commits behind main.
- Confirm the candidate diff is limited to responsive acceptance tests, test assertions, workflow branch qualification and project documentation. No application runtime source, SQL migration, production record, CRM role, membership, permission or authentication is changed.
- Keep `INTRACOM_NATIVE_ENABLED=false`. The native React portal remains unactivated in production.
- Preserve the existing mainline release pipeline. After merge, the validated current main revision is the release intent; the standard Cloudflare Worker deployment and hosted asset verification must run. The runtime asset tree is expected to remain byte-for-byte identical because this candidate changes only tests, workflow qualification and documentation. Hosted verification must confirm that parity against the exact main revision.
- Do not bypass, weaken or replace the existing release-intent, deployment, hosted-verification or rollback steps.
- After merge, confirm public repository visibility, mainline CI results, unchanged production activation flag and no new production migration registration.

The standard deployment may publish a new Worker version while retaining the same application runtime assets. This is the existing release process, not a feature activation. The native React portal remains disabled in production.

## Native functionality boundaries

Implemented UI is limited to the current six signed RPC contracts: Discussion Feed, New Thread, Thread Detail, replies and activity, supported lifecycle commands, Department Workspaces, live Daily Toolbox counts and Management Reports when the signed directory response includes reporting capability.

Notifications, read/follow state, administrative membership editing, scheduled toolbox snapshots, recognition, office attribution and file storage remain deferred. The native UI must not simulate these capabilities.

The command receipt supports exact request-envelope retry while the mounted component retains the uncertain request. Recovery after a full browser reload or browser closure is not supported by the current contract and is not claimed. M9 verifies committed data after reload; it does not claim recovery of an unresolved in-memory request after the browser is closed.

## Candidate integrity

All four ordered SQL candidates remain outside `supabase/migrations` as source candidates; the production native foundation was separately applied and reconciled under CP-INTRACOM-NATIVE-01A. Their exact source fingerprints remain covered by the existing frontend regression:

| Order | Candidate                               | Bytes  | SHA-256                                                            |
| ----- | --------------------------------------- | ------ | ------------------------------------------------------------------ |
| 1     | `intracom-core-persistence.sql`         | 19,685 | `2b612356376d39643c49c5e3db6924195f829d70a929ad74a9137a9a1bd6a9b9` |
| 2     | `intracom-core-read.sql`                | 14,229 | `783cb6f0e042c17827caadc93b368978d226e2d7e6d0971953e3d429ab786688` |
| 3     | `intracom-signed-rpc.sql`               | 14,707 | `f819269bbc690387ea149a392710b5b025b5869734d65496a74f5151628d8bfe` |
| 4     | `intracom-directory-reconciliation.sql` | 6,163  | `5eb16470b1ccaacb1c70f7e676e4b12ee5a903ff4865d4d37b6e0fff024a3bae` |

## Required verification

- `npm run build:intracom-react` produces one self-contained React bundle and stylesheet with no unresolved React imports or imperative native renderer.
- `npm run test:intracom-ui-05a` passes component/adapter tests and the production-bundle browser fixture.
- `cp-ic-crm-03a-persistence.yml` replays the existing SQL candidates in disposable PostgreSQL 17 and verifies scoped reads, directory reconciliation, transaction behavior and concurrency.
- INTRACOM disposable persistence workflow 47995000382 passes PostgreSQL 17 and GoTrue/PostgREST/Chromium jobs, including M9 and M10 acceptance markers.
- M11 workflow 48008290886 passes PostgreSQL 17 and authenticated GoTrue/PostgREST/Chromium jobs; its browser log confirms four viewports × six native surfaces × two themes, no synthetic fallback, no horizontal overflow and no browser/console/network errors.
- Shared frontend validation workflow `48060406334` passed on the prior candidate revision; the latest main-reconciled candidate must pass the same full workflow before merge. After merge, the existing mainline release-intent gate controls Cloudflare deployment, hosted asset verification and rollback.
- Production native activation remains disabled until its separate release gate is explicitly completed.

## Release boundaries

- Keep the repository public and merge only after all candidate checks pass.
- Keep `INTRACOM_NATIVE_ENABLED=false`; production native activation remains a separate milestone.
- Do not register/apply SQL, seed memberships, change CRM roles/grants, change authentication, introduce new migrations or alter production discussion/HR data as part of this M12 release-certification candidate.
- Use the existing Cloudflare Worker release pipeline only for approved release changes; verify hosted asset fingerprints before declaring deployment acceptance.
- Do not introduce gradient descent, backpropagation, training, retraining, fine-tuning or model-parameter optimization mechanisms.
