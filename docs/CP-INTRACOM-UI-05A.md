# CP-INTRACOM-UI-05A — React-Native Repository Integration and Operational Workflow Parity

**Status:** Candidate implementation; CI and hosted acceptance pending  
**Repository:** `wass-psti/APSYNTRACRM` (public)  
**Pre-implementation public main:** `84f90a999ab372dce514f26b73a5d9d120285eec`  
**Production native activation:** Disabled — `INTRACOM_NATIVE_ENABLED=false`

## Objective

Unify the completed React portal and the existing native Supabase repository through one shared React application architecture. Replace the separate imperative native portal presentation without changing the existing repository adapter, six signed RPC contracts, four ordered SQL candidates, authentication, CRM roles, grants or database structure.

## Recommended technical approach

Use the shared React application host for both modes. Keep `DemoPortal` isolated as the existing synthetic demonstration mode and mount `NativePortal` only when the existing native-mode flag is explicitly enabled by its separate release gate. The native React component consumes `createIntracomRepository` and the existing CRM RPC client; it does not create a second data layer, persist native content in browser storage, or fall back to synthetic records.

This is the smallest complete integration: React owns presentation and component lifecycle; the existing signed repository remains authoritative for data and mutations; the existing six RPCs and four SQL candidate fingerprints remain unchanged.

## Implementation scope and milestones

| Milestone | Deliverable                     | Measurable acceptance                                                                                                                                                   |
| --------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1        | Architecture reconciliation     | Current public main, existing repository adapter, six signed RPC contracts and four candidate fingerprints reconciled                                                   |
| M2        | Shared React host               | Demo and native modes use one React mount lifecycle; no dynamic import or mount of the legacy imperative native renderer                                                |
| M3        | Native directory integration    | Existing TimeTracker-first UUID projection consumed dynamically; 43/43 reconciled Work Management identities remain authoritative                                       |
| M4        | React Discussion Feed           | Native search, filters, status views, sorting and cursor pagination use the signed list contract                                                                        |
| M5        | React Thread Detail             | Original post, replies, activity timeline, resolution history and search-result focus targets render from the signed detail contract                                    |
| M6        | Lifecycle integration           | Create, edit, reply, hide reply, update, transfer, request-close, close, request-reopen, reopen and pin use the existing command adapter                                |
| M7        | Department Workspaces           | Real department projection and department-filtered discussions; no synthetic department fallback                                                                        |
| M8        | Daily Toolbox and Reports       | Live toolbox counts and existing participation/report RPCs; no simulated scheduled snapshot or office attribution                                                       |
| M9        | Persistence and synchronization | Reload persistence and two distinct disposable authenticated users observe committed changes after refresh                                                              |
| M10       | Concurrency and recovery        | Existing request receipts, duplicate prevention, stale-write handling and exact-envelope retry remain intact                                                            |
| M11       | Responsive acceptance           | 1440×900, 834×1112, 1024×768 and 390×844 in light and dark themes, with no horizontal overflow                                                                          |
| M12       | Release certification           | Frontend regression, PostgreSQL candidate replay, disposable GoTrue/PostgREST browser tests, production build, Cloudflare deployment and hosted asset verification pass |

## Native functionality boundaries

Implemented UI is limited to the current six signed RPC contracts: Discussion Feed, New Thread, Thread Detail, replies and activity, supported lifecycle commands, Department Workspaces, live Daily Toolbox counts and Management Reports when the signed directory response includes reporting capability.

Notifications, read/follow state, administrative membership editing, scheduled toolbox snapshots, recognition, office attribution and file storage remain deferred. The native UI must not simulate these capabilities.

The command receipt supports exact request-envelope retry while the mounted component retains the uncertain request. Recovery after a full browser reload or browser closure is not supported by the current contract and is not claimed.

## Candidate integrity

All four SQL candidates remain outside `supabase/migrations` and are unchanged. Their exact source fingerprints are checked by the new frontend regression:

| Order | Candidate                               |  Bytes | SHA-256                                                            |
| ----: | --------------------------------------- | -----: | ------------------------------------------------------------------ |
|     1 | `intracom-core-persistence.sql`         | 19,685 | `2b612356376d39643c49c5e3db6924195f829d70a929ad74a9137a9a1bd6a9b9` |
|     2 | `intracom-core-read.sql`                | 14,229 | `783cb6f0e042c17827caadc93b368978d226e2d7e6d0971953e3d429ab786688` |
|     3 | `intracom-signed-rpc.sql`               | 14,707 | `f819269bbc690387ea149a392710b5b025b5869734d65496a74f5151628d8bfe` |
|     4 | `intracom-directory-reconciliation.sql` |  6,163 | `5eb16470b1ccaacb1c70f7e676e4b12ee5a903ff4865d4d37b6e0fff024a3bae` |

## Required verification

- `npm run build:intracom-react` produces one self-contained React bundle and stylesheet with no unresolved React imports or imperative native renderer.
- `npm run test:intracom-ui-05a` passes component/adapter tests and the production-bundle browser fixture.
- `cp-ic-crm-03a-persistence.yml` replays all four ordered candidates in a disposable PostgreSQL 17 database and verifies scoped reads, directory reconciliation, transaction behavior and concurrency.
- Two genuine disposable GoTrue sessions use PostgREST and the React native UI for create, exact-receipt retry, reply, cross-user refresh, transfer, close, reopen, toolbox and reporting.
- Browser acceptance covers all four viewports, both themes, no synthetic fallback, no duplicate form IDs, no horizontal overflow and no browser/console errors.
- The existing shared frontend workflow passes on the candidate revision.
- After merge, the existing Cloudflare Worker deployment completes and hosted static assets match the exact main revision.

## Release boundaries

- Keep the repository public and merge only after all candidate checks pass.
- Deploy through the existing Cloudflare Worker pipeline after merge; verify hosted asset fingerprints.
- Keep `INTRACOM_NATIVE_ENABLED=false`; production native activation remains a separate milestone.
- Do not register/apply SQL, seed memberships, change CRM roles/grants, change authentication, introduce new migrations or alter production discussion/HR data.
- Do not introduce gradient descent, backpropagation, training, retraining, fine-tuning or model-parameter optimization mechanisms.
