# CP-INTRACOM-UI-05A — React-Native Repository Integration and Operational Workflow Parity

**Status:** M1–M12 verified; production native activation and durable receipt recovery subsequently completed; technical handover recorded in `docs/CP-INTRACOM-UI-05A-OPERATIONAL-HANDOVER.md`.  
**Repository:** `wass-psti/APSYNTRACRM` (public)  
**Implementation baseline:** `10223cfecc3790b6ec1b66770f58718cea5cddce`  
**Production native activation:** Enabled by CP-INTRACOM-NATIVE-01A.1 — `INTRACOM_NATIVE_ENABLED=true` (hosted release verification tracked by the mainline pipeline)

## Objective

Unify the completed React portal and the existing native Supabase repository through one shared React application architecture. Preserve the existing repository adapter, six signed RPC contracts, ordered SQL candidates, authentication, CRM roles, grants and production database structure.

## Recommended technical approach

Use the shared React application host for both modes. Keep `DemoPortal` isolated as the existing synthetic demonstration mode and mount `NativePortal` only when the existing native-mode flag is explicitly enabled by its separate release gate. The native React component consumes `createIntracomRepository` and the existing CRM RPC client; it does not create a second data layer, persist native content in browser storage, or fall back to synthetic records.

React owns presentation and component lifecycle; the existing signed repository remains authoritative for data and mutations. Continue using the existing six RPC contracts and disposable GoTrue/PostgREST/Chromium harness. No new production data model or permission surface is required for M9–M10.

## Implementation scope and milestones

| Milestone | Deliverable                     | Status                          | Measurable acceptance                                                                                                                                                                                                      |
| --------- | ------------------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1        | Architecture reconciliation     | VERIFIED — PR #1192             | Shared host, repository adapter, six signed RPC contracts and ordered SQL candidates reconciled                                                                                                                            |
| M2        | Shared React host               | VERIFIED — PR #1192             | Demo and native modes use one React mount lifecycle; no legacy imperative native renderer is mounted                                                                                                                       |
| M3        | Native directory integration    | VERIFIED — PR #1192             | TimeTracker-first UUID projection; 43 reconciled Work Management identities remain authoritative                                                                                                                           |
| M4        | React Discussion Feed           | VERIFIED — PR #1192             | Native search, filters, status views, sorting and cursor pagination use the signed list contract                                                                                                                           |
| M5        | React Thread Detail             | VERIFIED — PR #1192             | Original post, replies, activity timeline, resolution history and focus targets use the signed detail contract                                                                                                             |
| M6        | Lifecycle integration           | VERIFIED — PR #1215             | All 11 lifecycle commands; revision history, receipt replay, moderation, stale-write rejection and two-session browser lifecycle                                                                                           |
| M7        | Department Workspaces           | VERIFIED — PR #1219             | Seven live department projections, 43 unique disposable identities, department-filtered lists and browser acceptance                                                                                                       |
| M8        | Daily Toolbox and Reports       | VERIFIED — PR #1220             | Live status/owner counts, priority/due metrics, report filters, contributor rankings and publication-department attribution                                                                                                |
| M9        | Persistence and synchronization | VERIFIED — workflow 47995000382 | Both authenticated users read the same final committed thread snapshot; both browser contexts reload and render the persisted description, replies, activity and resolution                                                |
| M10       | Concurrency and recovery        | VERIFIED — workflow 47995000382 | Exact receipt replay creates one mutation; mismatched receipt payload and stale revisions return PT409; conflicting writes from two sessions produce one winner; ambiguous commit retries reuse the exact request envelope |
| M11       | Responsive acceptance           | VERIFIED — workflow 48008290886 | Four viewports, six native portal surfaces and both themes; no document/body/portal horizontal overflow, no browser errors, and both disposable authenticated sessions remain on native data                               |
| M12       | Release certification           | VERIFIED                        | Candidate, post-merge INTRACOM and mainline workflows passed; Worker `47e729c8-8b32-41ac-a006-9d0eaff2d785` deployed; hosted and live browser checks passed; activation and migration ledger unchanged                     |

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

**Status:** VERIFIED — candidate workflow `48062059028` on revision `2058be9bf1852055ace542e2636a896203235367`; mainline workflow `48064266099` on revision `0479c14623ed810aee43d2e6e85734bb8d772241`.

Release evidence:

- Candidate full frontend validation workflow `48062059028` passed all eight jobs on the exact M12 candidate revision.
- Post-merge INTRACOM disposable persistence workflow `48063090923` passed PostgreSQL 17 and authenticated GoTrue/PostgREST/Chromium jobs. Browser logs confirmed M6–M11 lifecycle, persistence, concurrency, department workspace, toolbox, reports and responsive acceptance markers.
- Mainline frontend validation workflow `48064266099` passed all seven disposable PostgreSQL jobs and every frontend validation step, including production build, local Workers HTTP checks, TypeScript, source quality, project regression tests, and desktop/mobile browser acceptance.
- The exact main revision passed the release-intent check. The public release package and SHA-256 manifest were retained as artifact `16168489714` (`public-release-0479c14623ed810aee43d2e6e85734bb8d772241-1`, 9,383,727 bytes).
- Cloudflare Worker version `47e729c8-8b32-41ac-a006-9d0eaff2d785` was deployed. Hosted assets matched the exact mainline build, and live responsive shell, INTRACOM and TimeTracker browser acceptance passed.
- The isolated rollback-failure simulation passed. Production rollback was not required.
- At the M12 release point, `INTRACOM_NATIVE_ENABLED=false` remained unchanged. The later CP-INTRACOM-NATIVE-01A.1 addendum below supersedes that historical release-time state. This M12 release added no INTRACOM migration, production discussion data, role, membership, permission or authentication changes.
- The repository remains public.

A later independent Chatroom enhancement merged as PR #1232 after this M12 deployment. It does not change INTRACOM. Its latest-main validation is tracked by workflow `48065961288`.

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
- Candidate full frontend validation `48062059028` and mainline frontend validation/deployment `48064266099` both passed on their exact revisions. The mainline workflow verified the Cloudflare Worker deployment, hosted asset manifest, and live responsive shell, INTRACOM and TimeTracker acceptance.
- At the M12 release point, production native activation remained disabled. The separate activation gate was subsequently completed under CP-INTRACOM-NATIVE-01A.1.

## Release boundaries

- Keep the repository public and merge only after all candidate checks pass.
- The M12 candidate retained `INTRACOM_NATIVE_ENABLED=false` until the separate activation gate. Current production activation is enabled by CP-INTRACOM-NATIVE-01A.1; the UI-05A closure does not change the roster or permission assignments.
- Do not register/apply SQL, seed memberships, change CRM roles/grants, change authentication, introduce new migrations or alter production discussion/HR data as part of this M12 release-certification candidate.
- Use the existing Cloudflare Worker release pipeline only for approved release changes; verify hosted asset fingerprints before declaring deployment acceptance.
- Do not introduce gradient descent, backpropagation, training, retraining, fine-tuning or model-parameter optimization mechanisms.

## CP-INTRACOM-NATIVE-01A.1 — Controlled ordinary posting activation

The M12 frontend baseline above intentionally retained the disabled native flag. This addendum supersedes that release-state statement after the approved roster prerequisite was applied.

- Exactly 35 active Work Management identities receive ordinary posting in their own department: ENG 21, FIN 3, GA 1, IT 3, ML 5, SALES 2.
- The four HR identities, three OJT_PENDING identities, and one unassigned identity receive no department posting membership.
- Every production grant is `can_post=true`, `can_moderate=false`; no group grants or Management reporting grants exist.
- The IT assignments are ordinary IT workspace posting only; they do not grant HR visibility.
- The existing six signed RPC contracts and React repository adapter are unchanged.
- The native React host flag is enabled and all INTRACOM assets use cache key `cp-intracom-native-01a1-20261208`.
- No production thread/reply test records, CRM role changes, TimeTracker/DDA source edits, or training-related code/dependencies were introduced.

## CP-INTRACOM-NATIVE-01B — Subsequent durable receipt recovery

The M12 release certification above preceded the separate durable receipt-recovery workstream. CP-INTRACOM-NATIVE-01B subsequently completed R1–R10:

- Production migration `20261209000000_intracom_command_receipt_recovery_cp_intracom_native_01b.sql` is registered exactly once.
- The six original signed RPC contracts remain unchanged; `intracom_receipt_v1` is the additive seventh endpoint.
- Receipt recovery uses the existing workspace/actor/request transaction lock and persists only opaque request UUIDs in browser storage.
- Two-session GoTrue/PostgREST/Chromium acceptance covers exact receipt replay, mismatched-envelope rejection, missing-receipt behavior, ambiguous commit recovery, reload and concurrency.
- Production read-only acceptance verified the signed receipt lookup contract without inserting a test discussion, command or receipt.
- Formal R10 closure is recorded in [CP-INTRACOM-NATIVE-01B](CP-INTRACOM-NATIVE-01B.md).

## Final integration certification and operational closure

**Disposition: CP-INTRACOM-UI-05A M1–M12 COMPLETE.** This closure applies to the defined React-native repository integration scope; it does not claim that every feature in the broader INTRACOM Portal Implementation Guide is implemented.

The authoritative M1–M12 meanings are retained in the milestone table above. In particular, M9 is persistence and synchronization, and M10 is concurrency and recovery. Company Announcements and onboarding are not M9/M10 deliverables in this approved milestone record and are not claimed as completed by this phase.

Production read-only verification on 2026-12-09 established:

- `INTRACOM_NATIVE_ENABLED=true`; the signed-in hosted portal displays `Native CRM data` and `Live synced`.
- Seven public RPCs are installed: directory, list, detail, submit, toolbox, participation and receipt.
- The six original RPCs remain present. Authenticated execution is available; anonymous execution is not granted.
- The ordinary posting roster remains 35: ENG 21, FIN 3, GA 1, IT 3, ML 5 and SALES 2. Moderation grants and group grants remain zero.
- A fresh read-only production snapshot now contains one thread (reference `IC-0001`), one create event and one command receipt; replies, resolutions and revisions remain zero. The thread is an Issue in GA, Open, High. Its creator has an active profile, active Work Management membership and an INTRACOM directory entry. The thread author, create-event actor and receipt actor match; the receipt response points to the same thread. The signed-in hosted portal was refreshed and rendered `IC-0001`, with the Open counter at 1. No synthetic or disposable discussion record was inserted into production during acceptance. This demonstrates one genuine production use, not broad organizational adoption.
- The four-viewport M11 matrix passed without horizontal overflow. Production Worker delivery and hosted asset verification passed in workflow `48239145971` (8/8 jobs; 19/19 hosted assets). The subsequent source-only migration compatibility reconciliation did not change the shipped INTRACOM React assets. The post-R1 M45 PostgreSQL 17 replay passed in workflow `48244317686`; the native repository current-main contract passed in workflow `48244317918` (2/2 jobs), including two authenticated GoTrue sessions, Chromium browser behavior, scoped reads, persistence, and concurrency.

The technical handover is provided in [CP-INTRACOM-UI-05A Operational Handover](CP-INTRACOM-UI-05A-OPERATIONAL-HANDOVER.md). Deferred capabilities and the remaining organizational sign-off boundaries are explicitly listed there.

No additional production migration, discussion fixture, role, grant, membership, moderator, authentication change or training-related execution path is introduced by this closure.
