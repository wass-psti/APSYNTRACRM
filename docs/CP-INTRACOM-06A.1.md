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
- CI verifies the database fan-out records and the existing PlatformSync JSON/binary dispatch contract; genuine hosted WebSocket delivery remains an M8 acceptance after production activation.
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
| M8        | Production migration activation, Cloudflare deployment and genuine hosted WebSocket delivery are verified with two distinct signed accounts after activation.             |

## Deployment

The React host remains compatible with the current production RPC payload until migration `20261209064801` is explicitly activated: personal-state controls are hidden when the backend does not yet return the new fields.

The M45 replay baseline intentionally retains its captured 402-migration snapshot and latest version `20261205110000`; it is not a live production ledger readback. The latest mainline read-only production ledger reconciliation records 448 registered migrations, latest `20261209152708`; `20261209064801` remains absent. The proposed `thread_follow`, `thread_read_state` and `notification_outbox` tables, plus all three 06A.1 helper functions, are absent from production. The existing department grants remain unchanged (35 rows, 35 `can_post`, 0 `can_moderate`), and `group_grant` remains empty (0 rows). No production schema change was made.

The registered candidate is 15393 UTF-8 bytes with SHA-256 `832357cbe53d37a893e1b62b70103e937959b4bda713ee731caffd13533c4bbf`. The registered migration remains byte-for-byte identical to the candidate. Its version predates the current latest production migration. Any future activation must reconcile the exact remote version set and verify dependency/order compatibility; do not rely on the historical M45 snapshot as the current ledger. Production activation remains a separate explicit approval gate; the migration is not replayed if its version is already registered.
