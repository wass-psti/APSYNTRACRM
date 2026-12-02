# CP-IC-CRM-03A — native INTRACOM persistence contract

Status: **private candidate, not applied**. The existing hosted frontend remains a clearly labelled synthetic prototype until the signed native boundary and operational screen are validated. No production HR or discussion records are authorized for this candidate.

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

These are intentionally not in `supabase/migrations`. No live activation, public function grants, membership seeds or changes to existing CRM roles are included. Historical person and department IDs are snapshots validated against the shared directory on new commands, avoiding new cross-module delete restrictions or cascading history deletion. The thread version serializes both replies and closures; receipt keys are unique by workspace, actor and request. A retry must carry the identical request envelope. Stale writes return PT409 and roll back all effects. HR ID is HR as observed in the canonical registry; future audience mapping must preserve this boundary. Transfer clears the old workspace pin and waiting state, preserving permanent thread identity.

## Proposed signed RPC boundary (not installed)

The following are contracts of the unmounted frontend adapter, not existing public endpoints. Return the exact versioned JSON envelope produced by the corresponding private read or command. The signed server boundary derives actor and allowed departments; the browser never provides them.

| RPC | Arguments beyond workspace ID | Response |
| --- | --- | --- |
| intracom_directory_v1 | none | intracom-directory-v1 |
| intracom_list_v1 | filter, limit, cursor | intracom-list-v1 |
| intracom_detail_v1 | thread ID | intracom-detail-v1 |
| intracom_submit_v1 | request ID, thread ID, expected version, action, record | intracom-command-v1 |
| intracom_toolbox_v1 | department ID, owner ID | intracom-toolbox-v1 |
| intracom_participation_v1 | start, end, department ID, company, office | intracom-participation-v1 |

Before any signed API is exposed, reconcile approved posting memberships, department and group moderation, explicit HR/IT roster and HR posting grants, and reporting permission from the implementation guide. DDA supervisor designation, CRM administrator role and Employee Evaluation role are not substitutes. Recheck the existing active session, Work Management membership and action/audience authority on every request, including idempotent retries. The internal `intracom.submit` is not an authorization boundary and must never be granted to client roles. Scope read selectors, mentions, search, detail, related links and reporting consistently. Unknown or out-of-scope threads share the same missing-record response. Actual HR data must remain unavailable until the approved access model is tested.

The native adapter `frontend/apps/Intracom/native-repository.js` is deliberately not imported by the live portal. It binds to the existing CRM RPC client, checks account continuity before/after calls, validates acknowledgement identity and never falls back to synthetic state. No real discussion data is written to browser-local storage. Operational rendering, command recovery, notifications, read/follow state, start-of-day snapshot scheduling, recognition finalization, file storage and full signed role tests remain separate acceptance work. The current private toolbox is a live count, not a scheduled snapshot. Participation uses publication department and company snapshots; no office attribution is invented.

## Verification

Run the isolated PostgreSQL 17 workflow `cp-ic-crm-03a-persistence.yml` against the exact candidate. It replays both candidates on fixture tables shaped from observed contracts, checks transactional persistence, scoped reads, historical attribution, and independent concurrent connections (close/close, reply/close, identical create request). It does not apply production SQL or certify real signed-account authority. Native adapter tests run through the existing frontend regression. Production migration generation/activation and actual signed runtime acceptance require a subsequent exact-candidate release gate.
