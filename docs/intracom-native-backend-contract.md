# CP-IC-CRM-03A — native INTRACOM persistence contract

Status: **native activation candidate, not applied**. The existing hosted frontend remains a clearly labelled synthetic prototype until the signed native boundary and operational screen are validated. No production HR or discussion records are authorized for this candidate.

## Verified upstream contracts (2026-12-03 PHT)

- Work Management: existing canonical workspace ID in `frontend/workspace-identity.js`.
- Account identity: `public.profiles.id` (auth user UUID); active `public.workspace_members(workspace_id,user_id)`.
- DDA directory: `dda.person(workspace_id,id)` and `dda.department(workspace_id,id)`. Existing Employee Evaluation personnel snapshot joins DDA person ID to the active CRM profile and workspace member; this does not make Employee Evaluation roles authoritative for INTRACOM.
- Production catalog read: 43 active Work Management CRM members, 43 DDA people, 39 matching active IDs. Do not fabricate or enroll the four unmatched identities.
- Observed department IDs: SALES, ENG, IT, HR, FIN, ML, OJT_PENDING. Proposed Management has no corresponding DDA ID. OJT_PENDING is a placement category, not a presumed discussion workspace. Confirm Management and OJT treatment; do not change the shared registry automatically.
- DDA company codes: WASS, WAO, PSTI or empty. No authoritative office field was located in the inspected personnel contracts. Store office as unknown; office-filter requests explicitly report unavailability rather than inventing a value.
- Existing CRM session helpers: `private.wm_board_config_session_active()`, `public.current_workspace_id(uuid)`. DDA's signed RPC pattern uses a private transaction with a signed boundary; do not reuse its module-specific write authority as INTRACOM moderation authority.

## Candidate ordering and data

1. `supabase/migration-candidates/intracom-core-persistence.sql`: six private tables, indexes and atomic lifecycle command.
2. `supabase/migration-candidates/intracom-core-read.sql`: private directory, bounded discussion search, thread detail, live toolbox and participation reads.
3. `supabase/migration-candidates/intracom-signed-rpc.sql`: signed session and workspace checks, explicit INTRACOM-specific grant tables, six public invoker RPC wrappers over checked private functions.

These are intentionally not in `supabase/migrations`. No live activation, membership seeds or changes to existing CRM roles are included. The third candidate grants only its new RPC boundaries to authenticated accounts. Historical person and department IDs are snapshots validated against the shared directory on new commands, avoiding new cross-module delete restrictions or cascading history deletion. The thread version serializes both replies and closures; receipt keys are unique by workspace, actor and request. A retry must carry the identical request envelope. Stale writes return PT409 and roll back all effects. HR ID is HR as observed in the canonical registry; future audience mapping must preserve this boundary. Transfer clears the old workspace pin and waiting state, preserving permanent thread identity.

## Candidate signed RPC boundary (not installed)

The following are implemented candidate contracts, not installed production endpoints. Return the exact versioned JSON envelope produced by the corresponding private read or command. The signed server boundary derives actor and allowed departments; the browser never provides them.

| RPC | Arguments beyond workspace ID | Response |
| --- | --- | --- |
| intracom_directory_v1 | none | intracom-directory-v1 |
| intracom_list_v1 | filter, limit, cursor | intracom-list-v1 |
| intracom_detail_v1 | thread ID | intracom-detail-v1 |
| intracom_submit_v1 | request ID, thread ID, expected version, action, record | intracom-command-v1 |
| intracom_toolbox_v1 | department ID, owner ID | intracom-toolbox-v1 |
| intracom_participation_v1 | start, end, department ID, company, office | intracom-participation-v1 |

Before any signed API is exposed, reconcile approved posting memberships, department and group moderation, explicit HR/IT roster and HR posting grants, and reporting permission from the implementation guide. DDA supervisor designation, CRM administrator role and Employee Evaluation role are not substitutes. Every mutation checks the active session, Work Management membership, and action/audience authority under the thread lock. An identical receipt replay checks the current session and thread visibility and returns only the original acknowledgement; it does not re-execute the mutation. The internal `intracom.submit` is not an authorization boundary and must never be granted to client roles. Scope read selectors, mentions, search, detail, related links and reporting consistently. Unknown or out-of-scope threads share the same missing-record response. Actual HR data must remain unavailable until the approved access model is tested.

The native adapter `frontend/apps/Intracom/native-repository.js` is imported by the operational renderer `native-portal.js`. The existing route and stylesheet are retained; `INTRACOM_NATIVE_ENABLED=false` in `frontend/intracom-host.js` until controlled activation. It binds to the existing CRM RPC client, checks account continuity before/after calls, validates acknowledgement identity and never falls back to synthetic state. No real discussion data is written to browser-local storage. Operational mode implements the discussion feed, department navigation, thread forms, lifecycle actions, live toolbox and participation. An uncertain submission can be retried with its exact request identifier during the mounted session; recovery after closing or refreshing a tab is not yet implemented. Notifications, read/follow state, administrative membership editing, start-of-day snapshot scheduling, recognition and file storage remain deferred; they are not simulated in native mode. The current private toolbox is a live count, not a scheduled snapshot. Participation uses publication department and company snapshots; no office attribution is invented.

## Verification

Run the isolated PostgreSQL 17 workflow `cp-ic-crm-03a-persistence.yml` against the exact candidate. It replays all three candidates on fixture tables shaped from observed contracts, checks transactional persistence, scoped reads, historical attribution, and independent concurrent connections (close/close, reply/close, identical create request). It does not apply production SQL or certify production accounts. The additional GoTrue/PostgREST/Chromium job exercises real disposable account sessions with fixture CRM session helper contracts. Native adapter tests run through the existing frontend regression. Production migration generation/activation and actual signed runtime acceptance require a subsequent exact-candidate release gate.

## Activation decisions still required

- Confirm the posting roster and moderator/backups, restricted HR/IT read/post/moderation grants and reporting/group moderation grants. No global administrator is automatically granted HR access. The existing CRM workspace membership gives access to group discussions only.
- Use six operational DDA department IDs (SALES, ENG, IT, HR, FIN, ML), with HR shown only if explicitly approved. OJT_PENDING is excluded as a provisional placement category; Management is not invented. This mapping requires management confirmation before launch. No DDA records are modified.
- Confirm whether to reconcile the four unmatched active CRM profiles with the shared personnel registry. They retain group reading and replying; no invented department or posting entitlement is assigned.
- Approve the exact production migration and roster only after all candidate tests pass. Enable the native runtime only after successful activation and endpoint readback. Until then, production remains the labelled synthetic prototype.
