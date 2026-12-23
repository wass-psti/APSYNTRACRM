# CP-INTRACOM-06A.3 — Genuine Private Realtime WebSocket Certification

## Objective

Close the transport-evidence gap in CP-INTRACOM-06A.2 by exercising the existing INTRACOM notification flow over the actual Supabase Realtime v2 WebSocket service, rather than manually invoking browser callbacks.

## Finding

The existing scripts/intracom-native-gotrue.mjs test creates genuine disposable GoTrue sessions and verifies persisted inbox behavior. Its Realtime helper reads realtime.messages and dispatches those rows directly to a test callback. That is a useful UI-adapter test, but it does not prove WebSocket delivery. Its output markers are therefore explicitly labelled as dispatch-adapter evidence.

## Implementation

- Start an isolated Supabase CLI stack in GitHub Actions, including its real Auth, PostgREST, PostgreSQL and Realtime services.
- Apply the existing INTRACOM candidate SQL to that disposable database. Do not apply or register any new production migration.
- Use two real disposable GoTrue sessions, each with its own active Work Management membership and existing INTRACOM department posting grant.
- Reuse the production PlatformSync implementation and existing chatroom:user:<user-id> private topic.
- Create a discussion and a reply mentioning the second account through the existing signed INTRACOM RPCs.
- Verify the committed notification is visible through the recipient's signed inbox RPC and that the recipient receives the matching intracom-change over an actual WebSocket.
- Verify a signed account cannot join another account's private topic using the existing Chatroom per-user policy contract.
- Close the recipient's WebSocket, verify automatic reconnect and private-topic rejoin, then mark the notification read through the existing signed RPC.
- Verify the recipient receives the personal-state invalidation, the author does not receive that recipient-only event, and the persisted inbox state is read.
- Verify the broadcast remains a minimal invalidation hint and the notification outbox has no pending rows.

## Measurable acceptance criteria

| ID | Acceptance |
|---|---|
| M7.1 | Two distinct GoTrue accounts sign in and pass signed INTRACOM directory/workspace checks. |
| M7.2 | Both accounts join their own private chatroom:user:<id> topics through real Supabase Realtime WebSockets. |
| M7.3 | A signed mention reply persists exactly one recipient inbox notification and produces a live recipient activity invalidation. |
| M7.4 | The existing per-user private-topic policy rejects an attempt to join the other account's topic. |
| M7.5 | A forced socket close reconnects and rejoins the recipient's private topic. |
| M7.6 | Mark-read persists through the existing signed RPC and produces a live recipient-only personal-state invalidation. |
| M7.7 | Realtime payload contains only thread ID, event version and change type; no discussion body or reply content. |
| M7.8 | The notification outbox is fully processed, with zero pending rows. |
| M7.9 | CI retains a JSON acceptance artifact; all services and test accounts are disposable and cleaned up. |

## Boundaries

- The new bootstrap SQL is test-only and is not a Supabase migration or production schema change.
- Its private-topic policy mirrors the already-existing CP-CHATROOM-01B policy; no production Realtime policy, role, grant or authorization change is introduced.
- No production discussion, notification or user records are created or modified.
- Existing production migration 20261210040000_cp_intracom_06a2_notification_inbox is not reapplied.
- No frontend runtime behavior or public RPC signature is changed.
- No gradient descent, backpropagation, model training, fine-tuning or model-parameter update path is introduced.

## Delivery and verification

The realtime-websocket job in .github/workflows/cp-ic-crm-03a-persistence.yml provisions the disposable stack, executes the two-session WebSocket test and uploads intracom-06a3-live-realtime. The job does not access the production Supabase project or deploy application code.
