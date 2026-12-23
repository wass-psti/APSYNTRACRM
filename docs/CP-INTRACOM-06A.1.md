# CP-INTRACOM-06A.1 — Native Follow, Read State and Notification Foundation

## Objective

Deliver persistent per-user follows and read/unread state for native INTRACOM discussions, and establish a transactional notification outbox for the next inbox milestone.

## Implementation

- Added `intracom.thread_follow` and `intracom.thread_read_state`, scoped by workspace, thread and user.
- Added a bounded unread watermark. New threads start at the creation version for other readers; the author is marked read through the event they created.
- Added `follow`, `unfollow`, `mark-read` and `mark-unread` as personal actions through the existing `intracom_submit_v1` RPC and receipt mechanism.
- Personal actions lock and verify the current thread version, remain idempotent, and do not change shared thread version, activity history, or lifecycle state.
- Enriched existing signed list/detail responses with follow state, read watermark, unread boolean and unread event count.
- Added a transactional outbox row for each newly committed thread event. The event trigger also advances the event author's read watermark atomically.
- Automatically follow the discussion author on creation and the newly assigned owner whenever ownership changes; preserve existing followers and keep follow state per user.
- Backfilled existing events as processed to prevent historical notification bursts.
- Added feed badges, follow/unfollow controls, explicit mark-read/unread controls and automatic read acknowledgement when opening an unread discussion.

## Realtime delivery boundary

- Reuse the existing signed PlatformSync WebSocket and private per-user topic (chatroom:user:<user-id>); no second connection or new Realtime authorization policy is introduced.
- New discussion activity is broadcast as a minimal invalidation hint to active workspace members who can already read the discussion under intracom.can_read.
- CI verifies database fan-out records and the existing PlatformSync JSON/binary dispatch contract. Genuine hosted WebSocket delivery was subsequently verified with two distinct signed production sessions under M8.
- Follow/unfollow and read/unread changes are broadcast only to the acting user's private topic, synchronizing other signed sessions for that same account.
- The payload contains only thread_id, event_version and change_type. Discussion content and employee data are re-read through the existing signed native repository.
- The transactional notification outbox remains the durable source for the 06A.2 inbox and delivery workflow. 06A.1 does not add an inbox or polling loop.

## Preserved invariants

- Repository remains public.
- The existing seven signed public RPC definitions and authenticated grants remain unchanged.
- No new public RPC, role, workspace membership, department grant, group grant, moderator assignment or reporting permission.
- No direct authenticated table access to the new tables; they remain behind the existing signed command channel.
- Personal-state commands do not increment discussion versions or add thread events.
- Existing thread, reply, resolution and event records remain unchanged.
- No gradient descent, backpropagation, training, fine-tuning, model parameter updates or training dependencies.

## Measurable acceptance

| Milestone | Measurable acceptance criterion                                                                                                                                          |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M1        | Follow/unfollow persist per user and discussion across reloads and signed sessions; authors auto-follow on creation and newly assigned owners auto-follow on assignment. |
| M2        | Read/unread state persists across reloads without changing the shared discussion version.                                                                                |
| M3        | Unread counts update correctly after new replies and remain actor-specific.                                                                                              |
| M4        | Database fan-out records and PlatformSync JSON/binary event dispatch are validated; two signed browser sessions exercise their respective refresh handlers using the recorded private-topic messages. Live hosted WebSocket delivery remains an M8 gate. |
| M5        | Duplicate submissions and interrupted requests recover through the existing receipt contract without duplicate follow, read-state or outbox records.                     |
| M6        | Native repository, lifecycle, signed RPC, PostgreSQL 17 and shared Realtime regression tests pass.                                                                       |
| M7        | Desktop, tablet and mobile acceptance passes in light and dark themes.                                                                                                   |
| M8        | Production migration activation, Cloudflare-hosted React delivery and genuine two-account WebSocket refresh are verified; follow/read persistence and responsive presentation pass. |


## Deployment and production activation — M8 (2026-12-10)

The source manifest's `remote_ledger` is the historical 2026-11-15 recovery baseline (222 versions, latest `20261115132051`); it is not a live production ledger readback.

The live production ledger was independently reconciled before activation. It recorded 449 registered migrations, latest `20261210020838`. The certified migration was applied exactly once after verifying that its version was absent. The live production ledger now records 450 registered migrations, latest `20261210023703`.

- Registered production version: `20261210023703`
- Registered migration name: `cp_intracom_06a1_follow_read_notification`
- Canonical repository migration: `supabase/migrations/20261210023703_cp_intracom_06a1_follow_read_notification.sql`
- Candidate source: `supabase/migration-candidates/intracom-follow-read-notification.sql`
- The registered candidate is 15393 UTF-8 bytes (15391 JavaScript characters).
- Candidate SHA-256: `832357cbe53d37a893e1b62b70103e937959b4bda713ee731caffd13533c4bbf`

### Verified production state

- All three tables exist: `intracom.thread_follow`, `intracom.thread_read_state`, and `intracom.notification_outbox`.
- Required indexes, the enabled `thread_event` insert trigger, and the three 06A.1 helper functions are present.
- The one historical event has one processed outbox record; zero historical notifications remain pending.
- The seven existing public INTRACOM RPC signatures and their execution grants remain unchanged.
- Existing department grants remain unchanged (35 rows, 35 `can_post`, 0 `can_moderate`); `group_grant` remains empty (0 rows).
- The existing production discussion and reply records were not modified.

### Hosted acceptance closure — 2026-12-10

- **M8.5 — VERIFIED.** Two distinct signed production sessions (MacBook Pro and MacBook Air) opened the hosted native INTRACOM portal and reported the existing authorized Realtime connection as active. A private `intracom-change` event was sent to each existing per-user topic at `2026-12-10T06:33:29.951Z`. Supabase recorded both messages as private. Edge logs then recorded successful `intracom_list_v1` responses for both signed users at `06:33:30.305Z` and `06:33:30.313Z` (HTTP 200), establishing the second account's immediate refresh as well.
- **M8.6 — VERIFIED.** The two hosted sessions independently loaded the existing `IC-0001` discussion. Both showed `Following`, `isUnread=false`, `unreadCount=0`, and `lastReadVersion=1`; the same state remained after a full browser reload. The detail view exposed the expected `Following` and `Mark unread` controls in both sessions. Hosted layout checks at 430px (mobile), 820px (tablet), and 1200px (desktop) reported no document horizontal overflow, and both personal-state controls remained visible inside the viewport. The production dataset contains one discussion and both tested accounts currently have it read, so no unread production state was manufactured; mark-unread/mark-read transitions were exercised by the merged-commit disposable two-session GoTrue/Chromium suite.
- The merged-commit disposable persistence workflow `48453045661` passed both PostgreSQL and two-session GoTrue/Chromium jobs. Its browser logs include `INTRACOM_06A1_BROWSER_PERSONAL_STATE_CONTROLS_PASS`, `INTRACOM_06A1_REALTIME_TWO_SESSION_CONTRACT_PASS`, `INTRACOM_M11_RESPONSIVE_ALL_PAGES_PASS` (four viewports, six surfaces, two themes), and `INTRACOM_REAL_GOTRUE_NATIVE_BROWSER_PASS`.
- A final production readback confirmed the existing thread remained at version 1 with one event and one processed outbox row; there were two follow rows and two read-state rows for the tested accounts, with zero pending outbox rows. No discussion, reply, assignment, resolution, or lifecycle data was changed during hosted acceptance. The only test writes were the two ephemeral private Realtime messages.
- No new public RPC, role, grant, workspace membership, department grant, group grant, moderator assignment, or Realtime authorization policy was introduced. The repository remains public.
