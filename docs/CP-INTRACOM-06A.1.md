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
- Backfilled existing events as processed to prevent historical notification bursts.
- Added feed badges, follow/unfollow controls, explicit mark-read/unread controls and automatic read acknowledgement when opening an unread discussion.

## Delivery boundary

- 06A.1 persists per-user follow/read state and writes the transactional outbox; it does not yet fan out events to recipients or deliver notification inbox items.
- No new INTRACOM Realtime channel or polling loop is introduced in this phase. Other signed sessions observe persisted state on their next signed refresh/read. Recipient resolution and live inbox delivery belong to 06A.2, where existing department and HR visibility rules can be reused without duplicating audience logic.
- This keeps the 06A.1 database work bounded and avoids adding polling load to the shared Supabase project.

## Preserved invariants

- Repository remains public.
- The existing seven signed public RPC definitions and authenticated grants remain unchanged.
- No new public RPC, role, workspace membership, department grant, group grant, moderator assignment or reporting permission.
- No direct authenticated table access to the new tables; they remain behind the existing signed command channel.
- Personal-state commands do not increment discussion versions or add thread events.
- Existing thread, reply, resolution and event records remain unchanged.
- No gradient descent, backpropagation, training, fine-tuning, model parameter updates or training dependencies.

## Measurable acceptance

| ID | Acceptance criterion |
|---|---|
| M1 | Follow/unfollow persist across signed sessions and are isolated per user/thread. |
| M2 | Mark-read and mark-unread update the user's read watermark without changing the shared thread version. |
| M3 | Replaying the same request returns the original receipt; reusing the key with a different envelope returns PT409. |
| M4 | The signed list and detail responses expose consistent follow/read/unread state. |
| M5 | Opening an unread discussion marks it read; explicit follow and read controls remain available. |
| M6 | Every new thread event creates exactly one pending outbox row in the same transaction; historical events are marked processed. |
| M7 | The event author is marked read atomically with their event. |
| M8 | PostgreSQL 17 fixture, two real GoTrue sessions, repository tests and responsive browser acceptance pass. |
| M9 | Existing seven RPC definitions/grants and the 35 production posting grants remain unchanged. |
| M10 | No training or gradient-descent execution paths, dependencies or processes are introduced. |

## Deployment

The React host remains compatible with the current production RPC payload until migration `20261209064801` is explicitly activated: personal-state controls are hidden when the backend does not yet return the new fields.

The M45 replay baseline intentionally retains its captured 438-migration snapshot and latest version `20261209060152`; it is not a live production ledger readback. A fresh read-only production verification on 2026-12-09 found 447 registered migrations, latest `20261209140100`; `20261209064801` remains absent. The proposed `thread_follow`, `thread_read_state` and `notification_outbox` tables, plus all three 06A.1 helper functions, are absent from production. The existing department grants remain unchanged (35 rows, 35 `can_post`, 0 `can_moderate`), and `group_grant` remains empty (0 rows). No production schema change was made.

The registered candidate is 12,772 UTF-8 bytes (12,770 characters) with SHA-256 `e3e52609cb168bf55e49fe4f740a737afda476f055239af411bb8c987f562076`. Its version predates the current latest production migration. Any future activation must reconcile the exact remote version set and verify dependency/order compatibility; do not rely on the historical M45 snapshot as the current ledger. Production activation remains a separate explicit approval gate; the migration is not replayed if its version is already registered.
