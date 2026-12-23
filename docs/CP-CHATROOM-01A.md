# CP-CHATROOM-01A — Native Workspace Registration and Existing Personnel Integration

**Repository:** `wass-psti/APSYNTRACRM`  
**Branch:** `feat/cp-chatroom-01a-native-shell`  
**Target:** `main`  
**Blueprint:** Chatroom Product Blueprint v2.0

## Objective

Establish Chatroom as a native APSYNTRA CRM application, reuse the existing authenticated CRM runtime and personnel records, and deliver the responsive desktop/tablet/mobile React foundation without creating a parallel employee directory or inventing conversation data.

## Implementation decisions

1. Keep the existing Vanilla JS/Vite CRM shell and routing lifecycle.
2. Mount Chatroom through the existing `mountCrmReactHost` and `createCrmRuntime` contracts.
3. Pass the existing `AuthClient` and `DomainApi` instances into the React host. No second Supabase client or session manager is created.
4. Register Chatroom as an auxiliary native application in the existing Work Management catalog, with route `#/chatroom`.
5. Reuse the existing `dda_snapshot_v1(p_workspace_id)` read contract for personnel references. The adapter reads only the DDA directory arrays and creates no personnel records.
6. Keep the existing pinned Lucide 0.456.0 registry and the distinct Chatroom `message-circle` icon.
7. Remove the preview-mode sample names and message fixtures from the production component. Contacts come from the existing CRM snapshot; conversations remain empty until persistent messaging is implemented.
8. Build one self-contained React JS/CSS bundle and include it in the existing Cloudflare asset package.

## Scope

- Native route and application navigation registration.
- Existing CRM session, API client and workspace context reuse.
- Existing DDA personnel and unassigned workspace-member directory integration.
- React host lifecycle, stylesheet loading, readiness and disposal.
- Desktop three/four-pane layout, tablet two-pane layout, and mobile single-pane layout.
- Light and dark theme integration.
- Accessible navigation, personnel search, empty/error states and responsive controls.
- Build, Cloudflare packaging and automated tests.

## Explicit non-goals

- No new Supabase project, authentication system, personnel table, RPC, Storage bucket, Realtime publication, notification service or calling infrastructure.
- No new CRM roles, platform permissions, approval steps, or changes to existing authorization.
- No production fixture messages or fictitious personnel.
- No changes to the legacy Chatroom board.
- No gradient descent, backpropagation, model training, retraining, fine-tuning, weight updates, or training dependencies.

## Live backend inspection

The existing Supabase project is active and uses PostgreSQL 17. Read-only inspection established:

| Existing contract                              | Verified result |
| ---------------------------------------------- | --------------- |
| Work Management DDA personnel                  | 44 records      |
| DDA departments                                | 8 records       |
| DDA unassigned workspace members               | 3 records       |
| DDA activity rows in Work Management           | 0 records       |
| Chatroom-specific tables                       | None found      |
| Chatroom-specific RPCs                         | None found      |
| Application tables in the Realtime publication | None found      |
| Chatroom-specific Storage bucket               | None found      |

The existing `public.dda_snapshot_v1(p_workspace_id)` function delegates to `dda.signed_snapshot`, which validates the signed CRM workspace context through `dda.require_actor`. The snapshot provides `directory.people`, `directory.departments` and `directory.unassigned`. The current Work Management snapshot is small: it contains no DDA activity rows.

The DDA personnel list includes records that do not currently map to an active CRM workspace account. The Contacts screen therefore presents them as personnel references only. It does not create conversations, enable sending, or claim that every personnel record is a messageable account. The next phase must resolve active account identity before enabling conversation creation.

The existing Teams organizational snapshot and general user-directory RPC are administrator-scoped; the module directory is application-scoped. They are not substituted for the signed DDA personnel snapshot.

No production database writes, migrations, role changes, grants, Storage changes or Realtime changes were performed in this phase.

## Milestones and acceptance criteria

| Milestone                   | Acceptance criterion                                                                                        | Current disposition                             |
| --------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| M1 — Repository integration | Public repository and mainline conventions retained                                                         | VERIFIED                                        |
| M2 — CRM runtime            | Chatroom receives the existing authenticated CRM AuthClient and DomainApi through the shared React runtime  | IMPLEMENTED; CI pending                         |
| M3 — Personnel integration  | Existing DDA personnel and unassigned workspace-member records are referenced without a duplicate directory | IMPLEMENTED; unit verification pending          |
| M4 — Native navigation      | Chatroom appears in Work Management navigation and route ownership resolves correctly                       | IMPLEMENTED; browser regression being corrected |
| M5 — Backend compatibility  | Live PostgreSQL, personnel RPC, Storage and Realtime contracts inspected before data changes                | VERIFIED                                        |
| M6 — Responsive shell       | Desktop, tablet, mobile, light and dark layouts render; no preview records are shipped                      | IMPLEMENTED; CI/browser verification pending    |
| M7 — Delivery packaging     | Chatroom JS/CSS bundle is built and included in the existing Cloudflare package                             | IMPLEMENTED; CI pending                         |

## Next implementation

**CP-CHATROOM-01B — Active Account Resolution and Persistent Messaging Backend**

1. Resolve which existing personnel records map to active CRM accounts, without creating a second personnel directory.
2. Inspect the existing workspace membership and account contracts for a reusable active-account projection.
3. Define the minimum additive conversation, participant, message, idempotency and read-state structures only where the live database has no compatible structures.
4. Reuse the existing CRM AuthClient, DomainApi and workspace context; do not add new roles or an app-specific permission system.
5. Implement one-to-one private conversations, persistent history, chronological ordering, unread/read state and real-time reconciliation.
6. Verify two actual CRM accounts, duplicate-send retry, refresh persistence, reconnection and desktop/mobile rendering.
7. Evaluate attachments and calling as separate capabilities after the existing Storage and Realtime contracts are reviewed.

The current Contacts screen is a personnel reference, not a messaging backend. Message creation and delivery must not be enabled until active account identity and persistent conversation contracts are verified.
