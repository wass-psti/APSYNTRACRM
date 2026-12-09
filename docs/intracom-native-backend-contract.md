# CP-IC-CRM-03A — native INTRACOM persistence contract

## CP-INTRACOM-06A.1 — Personal thread state and notification outbox

The additive 06A.1 implementation adds per-user thread follows, per-user read watermarks, unread counts, and a transactional notification outbox. The existing `intracom_submit_v1` command channel handles `follow`, `unfollow`, `mark-read`, and `mark-unread`; these commands retain idempotent receipts and the current signed Work Management session boundary. Personal-state commands do not increment shared thread versions or create discussion events. The existing list and detail response contracts are enriched with `isFollowing`, `isUnread`, `unreadCount`, and `lastReadVersion` state. Opening an unread thread marks it read; users can also toggle follow and read state explicitly.

A trigger writes one outbox row for each newly committed `thread_event` and advances the author’s read watermark in the same transaction. Existing events are backfilled as processed to avoid sending historical notifications. The outbox is the durable source for the next recipient-fan-out and inbox milestone. The implementation adds no public RPC, role, membership, grant, or direct table permission. The original seven signed RPC definitions and their authenticated grants remain unchanged.



Status: **CP-INTRACOM-NATIVE-01B production activation and R9/R10 acceptance are complete.** The seventh signed wrapper, `intracom_receipt_v1`, is installed through production migration `20261209000000`; the six original signed wrappers remain unchanged. Production retains six private persistence tables, twelve internal read/lifecycle functions, two INTRACOM grant tables, seven signed public invoker RPC wrappers, and two TimeTracker-first directory projection views. The approved Work Management roster contains 35 ordinary posting grants (ENG 21, FIN 3, GA 1, IT 3, ML 5, SALES 2); all have `can_post=true` and `can_moderate=false`. The production `group_grant` table remains empty, HR grant rows remain zero, and OJT_PENDING/unassigned identities have no posting grants. The three IT memberships apply only to the IT department and do not provide HR read access. The six signed RPC contracts, existing CRM roles, and TimeTracker/DDA source rows are unchanged. No production discussion test records were created.

## Verified upstream contracts (2026-12-03 PHT)

- Work Management: existing canonical workspace ID in `frontend/workspace-identity.js`.
- Account identity: `public.profiles.id` (auth user UUID); active `public.workspace_members(workspace_id,user_id)`.
- DDA directory: `dda.person(workspace_id,id)` and `dda.department(workspace_id,id)`. Existing Employee Evaluation personnel snapshot joins DDA person ID to the active CRM profile and workspace member; this does not make Employee Evaluation roles authoritative for INTRACOM.
- The 2026-12-03 catalog snapshot below is historical and superseded for identity projection by CP-IC-CRM-03B. Its later read-only UUID reconciliation verified 43/43 active Work Management identities. UUID joins remain authoritative; do not fabricate, enroll or name-match identities.
- Observed department IDs: SALES, ENG, IT, HR, FIN, ML, OJT_PENDING. Proposed Management has no corresponding DDA ID. OJT_PENDING is a placement category, not a presumed discussion workspace. Confirm Management and OJT treatment; do not change the shared registry automatically.
- DDA company codes: WASS, WAO, PSTI or empty. No authoritative office field was located in the inspected personnel contracts. Store office as unknown; office-filter requests explicitly report unavailability rather than inventing a value.
- Existing CRM session helpers: `private.wm_board_config_session_active()`, `public.current_workspace_id(uuid)`. DDA's signed RPC pattern uses a private transaction with a signed boundary; do not reuse its module-specific write authority as INTRACOM moderation authority.

## Candidate ordering and data

1. `supabase/migration-candidates/intracom-core-persistence.sql`: six private tables, indexes and atomic lifecycle command.
2. `supabase/migration-candidates/intracom-core-read.sql`: private directory, bounded discussion search, thread detail, live toolbox and participation reads.
3. `supabase/migration-candidates/intracom-signed-rpc.sql`: signed session and workspace checks, explicit INTRACOM-specific grant tables, six public invoker RPC wrappers over checked private functions.
4. `supabase/migration-candidates/intracom-directory-reconciliation.sql`: additive TimeTracker-first UUID directory projection, General Administration `GA` identity and the existing six RPCs bound to reconciled department/people views.

The four ordered candidates are applied in production as versions `20261208021027`, `20261208021107`, `20261208024009` and `20261208024123`. A fifth additive correction, `20261208024930`, canonicalizes General Administration as `GA` in the INTRACOM projection while preserving the legacy DDA row and DDA fallback behavior. The third candidate creates two RLS-enabled grant tables and six signed public invoker RPC wrappers; it seeds no memberships or elevated grants. No existing CRM roles or TimeTracker/DDA source rows are changed. Historical person and department IDs are snapshots validated against the shared directory on new commands, avoiding new cross-module delete restrictions or cascading history deletion. The thread version serializes both replies and closures; receipt keys are unique by workspace, actor and request. A retry must carry the identical request envelope. Stale writes return PT409 and roll back all effects. HR ID is HR as observed in the canonical registry; future audience mapping must preserve this boundary. Transfer clears the old workspace pin and waiting state, preserving permanent thread identity.

## Installed signed RPC boundary

The following seven production endpoints are installed. The six original endpoints are unchanged; `intracom_receipt_v1` is the additive receipt lookup deployed by migration `20261209000000`. They return the exact versioned JSON envelope produced by the corresponding private read or command. The signed server boundary derives actor and allowed departments; the browser never provides them. Public wrappers are security-invoker functions and the grant tables remain inaccessible to direct authenticated table operations.

| RPC                       | Arguments beyond workspace ID                           | Response                    |
| ------------------------- | ------------------------------------------------------- | --------------------------- |
| intracom_directory_v1     | none                                                    | intracom-directory-v1       |
| intracom_list_v1          | filter, limit, cursor                                   | intracom-list-v1            |
| intracom_detail_v1        | thread ID                                               | intracom-detail-v1          |
| intracom_submit_v1        | request ID, thread ID, expected version, action, record | intracom-command-v1         |
| intracom_toolbox_v1       | department ID, owner ID                                 | intracom-toolbox-v1         |
| intracom_participation_v1 | start, end, department ID, company, office              | intracom-participation-v1   |
| intracom_receipt_v1       | request ID                                              | intracom-command-receipt-v1 |

The approved ordinary posting roster was reconciled and applied under CP-INTRACOM-NATIVE-01A.1. Department moderators/backups, group moderation, restricted HR/IT cross-access and Management reporting remain separate assignments and are not prerequisites for ordinary posting. DDA supervisor designation, CRM administrator role and Employee Evaluation role are not substitutes for explicit INTRACOM assignments. Production currently has exactly 35 ordinary department grants and no group grants. Every mutation continues to use the existing signed RPC boundary and thread transaction. An identical receipt replay checks the current session and thread visibility and returns only the original acknowledgement; it does not re-execute the mutation. The internal `intracom.submit` is not a client RPC. The six existing signed RPC contracts and their audience semantics remain unchanged. The installed `intracom_receipt_v1` wrapper uses the same workspace/actor/request advisory lock as submission, waits for an in-flight transaction to commit or roll back, and returns only that actor's committed acknowledgement after rechecking current thread visibility. A missing receipt is definitive only after the lock is acquired. Migration `20261209000000` is registered in production exactly once. HR data remains unavailable to ordinary accounts.

The native adapter `frontend/apps/Intracom/native-repository.js` is consumed by the React `NativePortal` component in `frontend/apps/Intracom/ui/NativePortal.js`. `frontend/apps/Intracom/native-portal.js` remains a compatibility export for the React component; the separate imperative native presentation is retired. The existing route and shared design system are retained. `INTRACOM_NATIVE_ENABLED=true` in `frontend/intracom-host.js` after the approved ordinary roster activation. It binds to the existing CRM RPC client, checks account continuity before/after calls, validates acknowledgement identity and never falls back to synthetic state. No real discussion data or command envelopes are written to browser-local storage; CP-INTRACOM-NATIVE-01B persists only opaque request UUIDs for recovery. Native React mode implements the discussion feed, department navigation, thread detail and activity timeline, thread forms, supported lifecycle actions, live Daily Toolbox counts and Management Reports when the signed directory response includes reporting capability. Demo fixtures and browser-local demo persistence remain isolated to `DemoPortal`; native mode does not read synthetic storage or fall back to synthetic state. An uncertain submission can be retried with its exact request identifier during the mounted session. CP-INTRACOM-NATIVE-01B adds signed receipt lookup so a committed submission can be recovered after a page reload or browser closure; an uncommitted request can be safely re-entered. If the receipt RPC is temporarily unavailable, the portal retains the opaque reference, reports the unavailable recovery endpoint, and leaves ordinary navigation available. CP-INTRACOM-06A.1 delivers persistent follow/read state and the transactional notification outbox. Notification inbox fan-out, administrative membership editing, start-of-day snapshot scheduling, recognition and file storage remain deferred; they are not simulated in native mode. The current private toolbox is a live count, not a scheduled snapshot. Participation uses publication department and company snapshots; no office attribution is invented.

## Verification

Run the isolated PostgreSQL 17 workflow `cp-ic-crm-03a-persistence.yml` against the exact candidate. It replays the four ordered foundation candidates on fixture tables shaped from observed contracts and checks transactional persistence, scoped reads, historical attribution, reconciled directory projection and independent concurrent connections (close/close, reply/close, identical create request). It does not apply production SQL or certify production accounts. The GoTrue/PostgREST/Chromium job exercises two genuine disposable account sessions and the React native portal, including committed-write retry, cross-user refresh, lifecycle operations and four viewport sizes in light and dark themes. Native adapter and React component tests run through the existing frontend regression. The separate production-specific 01A.1 migration and its exact roster readback are verified against the live project; mainline Worker deployment and hosted acceptance remain the final release gates.

## Remaining separate assignments

- The approved ordinary roster is complete: 35 active identities can post in their assigned department, with no moderator grants.
- HR remains excluded. The three IT identities have ordinary IT posting only; they do not receive HR visibility or HR posting.
- OJT_PENDING and unassigned identities have no department posting membership. Group-visible read/reply behavior remains as provided by the existing signed contracts.
- Department moderators/backups, group moderation and Management reporting remain separate assignments. No extra role or grant is inferred from the ordinary posting roster.

## React/native integration — CP-INTRACOM-UI-05A

The native operational UI uses the same React application host and shared design-system components as the synthetic portal. The shared host statically includes the native React component and existing repository adapter; it no longer dynamically imports or mounts a separate imperative native renderer.

Supported native UI surfaces are limited to the current signed contracts: Discussion Feed, New Thread, Thread Detail, replies and activity, supported lifecycle actions, Department Workspaces, live Daily Toolbox counts, and Management Reports when the signed directory response includes reporting capability. Follow/read state and the transactional notification outbox are delivered by CP-INTRACOM-06A.1; notification inbox fan-out, administrative membership editing, scheduled snapshots, recognition and file storage remain deferred and are not simulated.

At the CP-INTRACOM-UI-05A release, the native adapter supported exact request-envelope retries only while the mounted component retained the uncertain request. CP-INTRACOM-NATIVE-01B extends that behavior with signed receipt lookup and recovery after a full page reload or browser closure. The browser still stores only opaque request UUIDs, never command envelopes or discussion content. If the receipt RPC is temporarily unavailable, unresolved requests remain pending; reads and navigation continue while new mutations are paused.

CP-INTRACOM-UI-05A itself was frontend-only and did not register SQL candidates, seed memberships or enable production native mode. The subsequent CP-INTRACOM-NATIVE-01A.1 activation applied the approved 35 ordinary posting grants and enabled the existing React host; it did not change CRM roles, authentication, RLS policies or the six signed RPC contracts.

## CP-INTRACOM-NATIVE-01A.1 — Ordinary posting activation

- Production migration: `20261208135043` (`cp_intracom_native_01a1_ordinary_posting_roster`), preserved byte-for-byte under `supabase/applied-only/` because its exact UUID roster is production-specific and must not be replayed into unrelated environments.
- Directory preflight: 35/35 unique approved UUIDs matched their current TimeTracker-first department assignments; 0 missing identities and 0 department mismatches.
- Production readback: 35 department grants, 35 `can_post=true`, 0 `can_moderate=true`, 0 HR grants, 0 group grants, 0 grants for HR/OJT_PENDING/unassigned identities, and 0 IT identities with HR read access.
- Ordinary users retain group-visible read/reply behavior through the existing six signed RPCs. Moderator-only lifecycle operations and Management reporting remain unavailable until separate assignments are approved.
- Native React activation is enabled through the existing shared host; demo storage remains isolated to DemoPortal and native mode has no synthetic fallback.
- No new RPC, CRM role, TimeTracker/DDA row, RLS policy, production thread/reply fixture, or training-related dependency was introduced.

## CP-INTRACOM-NATIVE-01B — unresolved command recovery

The browser stores only opaque request UUIDs for commands whose outcome may be ambiguous. If the receipt RPC is unavailable, the native portal retains those identifiers and continues to allow ordinary reads and navigation, but blocks new mutations until the earlier command can be confirmed. This prevents a second request UUID from creating a duplicate command after a full page reload. Once the signed receipt lookup confirms either a committed acknowledgement or a definitive missing receipt, normal mutations resume. The command envelope and discussion content are never stored in browser storage.

A failed receipt lookup caused by session expiry, changed workspace context, revoked visibility, or a transient transport failure is not evidence that the original command did not commit. The portal therefore retains the request UUID, keeps ordinary navigation available, and blocks new mutations until a later signed lookup returns either the committed acknowledgement or a definitive missing receipt.
