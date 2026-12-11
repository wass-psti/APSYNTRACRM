# CP-INTRACOM-07A.1 - Daily Toolbox Snapshot and Scheduled Morning Briefing

## Objective

Publish a stable Daily Toolbox snapshot for the group workspaces and a separate HR & Administration briefing. Keep the existing native INTRACOM repository, signed session, React portal and live discussion links.

## Behaviour

- Default audience: All Group Workspaces. The restricted HR workspace is excluded; General Administration remains part of the group audience.
- HR & Administration is a separate, explicit audience. The existing signed `can_read` contract is rechecked on every request. HR and IT members need an existing HR workspace grant to read it.
- The schedule defaults to 07:00 Asia/Manila, Monday to Friday. IT can change the time and workdays through the existing signed session.
- One active pg_cron job checks the tenant schedule every minute. The migration requires the existing scheduler and aborts on a missing scheduler or a conflicting same-owner job definition instead of silently skipping registration. An identically named job owned by another database user is preserved. It captures both audience snapshots, retries failures, and uses the workspace/date/audience key to prevent duplicate publication.
- The first briefing starts at local midnight. Later snapshots use the previous successful briefing as their comparison boundary, so Friday-to-Monday closures are included.
- Published rows retain status, priority, owner, due date, next action, waiting information and resolution data as captured. Live discussion links open the current thread.
- A missing or late briefing shows the last successful snapshot with its date and a live-view link. If no snapshot exists, the page clearly labels the current data as live.
- IT sees the latest unresolved scheduler failure and retry time. A later successful publication clears the failure.

## Implementation

- Additive tables: `intracom.toolbox_settings` and `intracom.toolbox_briefings`.
- Internal capture, scheduler and signed read/save functions are isolated in the INTRACOM schema.
- Public RPCs: `intracom_toolbox_briefing_v1` and `intracom_toolbox_settings_save_v1`.
- The React portal retains the existing live Toolbox view as a compatibility fallback until the production migration is activated.
- No new server, database, paid service, dependency or model-training path is introduced.

## Qualification

Run `scripts/sql/intracom-toolbox-briefing-test.sql` after the existing signed RPC, thread-management and directory-reconciliation fixtures. Its disposable `cron` fixture verifies exactly one active minute-schedule job. It also covers status counts, audience separation, HR access, snapshot stability, logical deletion, Friday-to-Monday closure ordering, schedule changes, failure visibility, late retry and duplicate prevention.

Production activation is a separate database operation and must be explicitly authorized after the migration passes qualification.
