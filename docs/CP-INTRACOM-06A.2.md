# CP-INTRACOM-06A.2 — Native Notification Inbox, Mentions, Assignments and Lifecycle Alerts

## Objective

Deliver a native, persistent notification inbox for INTRACOM using the existing discussion event stream, signed RPCs, follow relationships and private per-user Realtime transport.

## Architectural decisions

- Reuse the existing `intracom.notification_outbox` and process each committed event in the same transaction.
- Add one recipient inbox table with a unique recipient/event key. The first applicable notification reason wins in this order: mention, assignment, reply, lifecycle.
- Derive recipients from existing mention relationships, current owners, quoted-reply authors and discussion followers.
- Do not copy discussion bodies into notifications. Store event references and retrieve current content through the existing signed detail RPC.
- Extend the existing `intracom_list_v1` response through its internal signed implementation. Preserve all seven public RPC signatures and grants.
- Reuse the existing `mark-read` / `mark-unread` command envelope for both thread read watermarks and individual inbox records. An empty record preserves existing thread read behavior; a single `notificationId` updates an inbox record.
- Reuse the existing `chatroom:user:<user-id>` private channel and `intracom-change` invalidations. Do not create another socket, Realtime policy, role or direct table grant.
- The React portal provides All, Mentions, Assignments, Replies and Lifecycle filters, persistent read/unread controls and exact reply/event navigation.
- No training, gradient-descent, backpropagation, model-weight update or model-parameter optimization code or dependency is introduced.

## Implementation milestones

| Milestone | Execution | Measurable acceptance |
|---|---|---|
| M1 | Add native notification inbox and recipient/event indexes | One inbox row maximum per recipient and committed event; RLS enabled; no direct authenticated table access |
| M2 | Add transactional fan-out for mentions, assignments, replies and lifecycle changes | Mention, assignment, follower-reply, quoted-reply and lifecycle fixtures pass; outbox processed atomically |
| M3 | Extend internal signed list and personal-state handling | Inbox listing, unread count, read/unread persistence and exact event references work through existing seven public RPCs |
| M4 | Integrate React inbox | Filters, unread badge, open discussion, exact reply focus and responsive layout pass |
| M5 | Disposable PostgreSQL 17 qualification | Historical boundary, deduplication, transaction rollback, RPC definition/grant parity and all event cases pass |
| M6 | Mainline and production migration reconciliation | PR checks pass; public main contains candidate and registered migration; production migration applied exactly once |
| M7 | Hosted Realtime acceptance | Two distinct signed accounts receive private WebSocket invalidations and reconcile the same persisted inbox state |
| M8 | Final acceptance | Follow/read/unread, mentions, assignments, lifecycle, reconnect recovery and desktop/tablet/mobile presentation pass |

## Delivery constraints

- Repository remains public.
- GitHub branch and CI based; no local setup required.
- No production discussion fixtures or synthetic production notification records.
- No changes to existing public RPC signatures, role grants or Realtime authorization policy.
- No unrelated security or permission redesign.
