# CP-INTRACOM-NATIVE-06A.1 — Native Follows, Unread/Read States and Notification Foundation

**Implementation status:** Implemented on the qualification branch; disposable CI and production activation remain separate release gates.  
**Base revision:** `063a9ec6221aab1e97c2eee4620df8a13df104ce`  
**Repository:** `wass-psti/APSYNTRACRM` — PUBLIC

## Objective

Add durable per-user follow preferences, read cursors and a transactional notification-event foundation to the existing native INTRACOM application without changing its seven existing signed RPC contracts or discussion lifecycle.

## Design decisions

### Per-user follow state

`intracom.thread_follow` stores one row per workspace, thread and user. Follow state is independent between accounts. A user who can read a discussion may follow or unfollow it; no posting or moderation assignment is required.

The author is automatically marked as following a newly created discussion. Other users choose their own preference. Unfollowing does not alter the user's read cursor.

### Per-user read state

`intracom.thread_read_state` stores a monotonic `last_read_version` and timestamp per workspace, thread and user.

- Opening a discussion records the latest thread version as read.
- A user's own committed event advances that user's read cursor in the same transaction.
- A later event by another participant becomes unread until the user opens the discussion.
- The read operation locks the thread row, serializing it with discussion mutations so a concurrent reply is either included in the read or remains unread.
- The unread count is calculated from the latest journaled event version and the user's cursor.

### Transactional notification event journal

`intracom.notification_event` is an internal event journal, not the 06A.2 inbox.

An `AFTER INSERT` trigger on `intracom.thread_event` records one idempotent journal row per committed thread version and advances the actor's read cursor. The trigger runs in the same transaction as the original discussion command; a failed command cannot leave a notification event behind.

The journal contains event identity, workspace/thread/version, actor, event kind and occurrence time. It does not duplicate message bodies or create recipient inbox rows. 06A.2 can use the journal to generate notifications for current followers, mentions, assignees and lifecycle recipients.

No historical discussion events are backfilled. Existing threads therefore do not all appear unread at rollout. Their next activity after activation is recorded normally.

## Additive signed API

Three new wrappers are added alongside the existing seven:

| RPC | Arguments | Purpose |
|---|---|---|
| `intracom_follow_v1` | workspace, thread, following | Set the current user's follow preference |
| `intracom_mark_read_v1` | workspace, thread | Advance the current user's read cursor |
| `intracom_user_state_v1` | workspace, up to 100 thread IDs | Return per-thread follow/unread state and the visible unread count |

Each wrapper delegates to a signed internal function using the existing `intracom.require_actor` and `intracom.can_read` session/audience contracts. The new functions do not create roles, moderator assignments, group grants or direct table access. The existing seven public RPC definitions and their contracts are unchanged.

## React integration

The native repository validates the new response contracts. The React feed shows unread and following indicators and follow controls; the detail page provides the same follow action. Opening a discussion marks it read. State survives reload because it is stored in PostgreSQL, not browser storage.

### Production release gate

The production migration has not been applied. The UI therefore has a default-off feature flag:

`INTRACOM_FOLLOW_READ_STATE_ENABLED = false`

The production Worker can safely receive the additive frontend bundle without calling the new RPCs before their database objects exist. The disposable GoTrue/Chromium acceptance explicitly enables the flag to exercise the full feature. The flag is enabled for production only after the exact migration is explicitly approved and activated.

## Migration candidate

- Version: `20261209100000`
- File: `supabase/migrations/20261209100000_intracom_follow_read_state_notifications_cp_intracom_native_06a1.sql`
- Size: 12,384 bytes
- SHA-256: `38379d662639fb4c46551915b58742a19564df1fb62aecad419c365fb4b7dc03`
- Candidate source: `supabase/migration-candidates/intracom-follow-read-state-notifications.sql`

The source is registered in `supabase/migration-source-manifest.json`. It is an additive migration. No production database change has been performed as part of qualification.

## Acceptance plan

| Milestone | Measurable acceptance |
|---|---|
| M1 — Data model | Three new private tables, composite keys, foreign keys and indexes; existing tables unchanged |
| M2 — Event capture | One journal row per new event; author auto-follow; actor read cursor monotonic; no historical backfill |
| M3 — Signed RPCs | Three new wrappers; existing seven wrappers preserved; per-user state and visible unread count correct |
| M4 — Repository adapter | Validates follow, mark-read and user-state response shapes; rejects malformed results |
| M5 — React integration | Feed unread/follow indicators, detail follow control, persistent follow toggle and read-on-open |
| M6 — Authenticated persistence | Two distinct GoTrue users; cross-user unread, read, follow/unfollow, reload and event journal verified |
| M7 — Responsive acceptance | Desktop, tablet portrait, tablet landscape and mobile; light/dark themes; no console/network errors |
| M8 — Production activation | Apply the exact qualified migration once after explicit activation approval; verify three tables, trigger, three RPCs and registration; then enable the production feature flag |

## No-cost qualification route

Use the existing public-repository GitHub Actions workflow `cp-ic-crm-03a-persistence.yml`, its disposable PostgreSQL 17 service, pinned GoTrue/PostgREST containers and Chromium. The disposable shell removes its Docker containers and network on exit. No Supabase Preview branch, additional Supabase project or recurring compute is needed.

## Scope preservation

- No changes to the seven existing signed INTRACOM RPC definitions.
- No production discussion records, roster data, CRM roles, moderation assignments or group grants changed.
- No new direct table grants.
- No email, push or notification inbox delivery in 06A.1.
- No scheduled Daily Toolbox snapshots, mentions or assignment routing in this phase.
- No gradient descent, backpropagation, training, retraining, fine-tuning, weight-update loops, model-parameter mutation or model-training dependency is introduced.
- The existing inference-only execution architecture is unchanged.

## Current disposition

The implementation is isolated on the qualification branch. M1–M7 require successful disposable workflow evidence before merge. M8 remains a separate production activation gate because it changes the live Supabase schema. The repository remains public, and the production UI feature flag remains off until that activation is completed.
