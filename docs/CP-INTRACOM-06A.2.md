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
| M6 | Mainline and production migration reconciliation | PR #1331 merged; migration `20261210040000` applied once; production Worker `a04a0606-b9d2-4042-9094-02d814db2981` deployed and hosted asset parity verified | VERIFIED |
| M7 | Live private Realtime acceptance on an isolated Supabase Auth/PostgREST/Realtime stack | Two signed accounts receive actual private WebSocket invalidations; recipient unread badge refreshes from persisted inbox state; socket reconnect rejoins and reconciles | VERIFIED — run `48521168150` |
| M8 | Final acceptance | Follow/read/unread, mentions, assignments, lifecycle, reconnect recovery and desktop/tablet/mobile presentation pass across four viewports, seven surfaces and two themes | VERIFIED — run `48521168150` |

## Delivery constraints

- Repository remains public.
- GitHub branch and CI based; no local setup required.
- No production discussion fixtures or synthetic production notification records.
- No changes to existing public RPC signatures, role grants or Realtime authorization policy.
- No unrelated security or permission redesign.


## Inbox navigation and synchronization

- The INTRACOM portal provides All, Unread, Mentions, Assignments, Replies and Lifecycle filters.
- Inbox pages use a stable keyset cursor over `created_at` and `id`; older notifications remain reachable without OFFSET scans.
- The unread navigation count refreshes after notification read-state commands and every existing private per-user Realtime invalidation, including while another INTRACOM page is open.
- Opening an inbox item navigates to its exact discussion event or reply. The per-notification read state remains independent of the discussion-wide read watermark.
- The existing cross-application approvals drawer is unchanged; this milestone adds the native INTRACOM inbox without replacing unrelated notification sources.

## Additional acceptance criteria

- Unread filtering returns only notifications with no `read_at` value.
- Cursor pagination returns non-overlapping pages in descending `created_at`, `id` order and rejects malformed cursors.
- The navigation unread count increases on a second signed account's new mention and decreases when the recipient opens or marks the notification read.
- The generated React host is built and validated in CI and rebuilt by the existing Cloudflare packaging process; generated build output is not required to be committed separately.


## 06A.2 closure evidence

- Production migration `20261210040000_cp_intracom_06a2_notification_inbox.sql` is registered byte-for-byte against its candidate and appears once in the production migration ledger.
- Production Worker version `a04a0606-b9d2-4042-9094-02d814db2981` deployed the source-built INTRACOM React host; the release workflow verified hosted asset parity against main.
- CI run `48521168150` passed PostgreSQL 17, two-session GoTrue/Chromium, and live private Realtime jobs. The Realtime job uses an isolated disposable Supabase stack; no synthetic discussion or notification records were created in production.
- Live browser assertions cover the recipient's persisted unread count and navigation badge, actual private WebSocket delivery, reconnect/rejoin, and responsive desktop/tablet/mobile presentation.
