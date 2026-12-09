# CP-DB-CPU-19A — Attendance revision conflict pre-lock optimization

## Production evidence

The observed production window contained approximately 86,278 attendance revision-conflict log entries. Three long-lived PostgREST backend sessions repeatedly submitted expected revision 753 while the authoritative revision advanced to 829.

The current mainline already invalidates a stale attendance editor and blocks another save from that editor. Its authenticated API client also does not retry mutation RPCs. The matching Edge API log query returned only one request, so the initiating client or deployment mismatch is not yet conclusively attributed.

The implementation addresses the database cost of each stale request while strengthening the current client against repeated use of a rejected revision. It does not claim to have identified the external request source.

## Implementation

1. Read the current attendance revision without a row lock.
2. Return a structured HTTP 409 response through PostgREST's transaction-local `response.status` setting when the submitted revision is already stale.
3. Keep the original `FOR UPDATE` and compare-and-swap check for the race where a revision changes after the preflight read.
4. Preserve the existing function owner, SECURITY DEFINER setting, empty search path, authenticated execute grant, audit behavior, GPS evidence, and role/business rules.
5. Remember rejected/consumed revisions in a bounded 64-board client map. A repeat using the same or an older revision is rejected locally before another API request; a newer revision remains eligible.
6. Handle the structured conflict code in both the editor and deletion workflow.
7. Bump the app and TimeTracker module URLs to prevent old cached modules from surviving the release.

## Acceptance

- Disposable PostgreSQL 17 acceptance returns `mode=CONFLICT`, `code=TT_ATTENDANCE_REVISION_CONFLICT`, expected/current revision metadata, and HTTP status 409.
- A stale request adds no attendance audit record and does not change the authoritative revision.
- A concurrent test holds the attendance row lock for six seconds; a request already stale at preflight must return within two seconds.
- A request that becomes stale after the preflight is still rejected by the retained locked compare-and-swap.
- Client tests prove the same/older revision is blocked before another mutation RPC, a newer revision is allowed, unrelated 409 responses do not poison the attendance revision guard, and the guard remains bounded.
- Existing roles, permissions, RLS, audit requirements, GPS records, and attendance policy remain unchanged.
- Migration source manifest verification, syntax checks, and the focused TimeTracker regression suite pass.
- No gradient descent, model training, fine-tuning, or model-parameter update code is introduced.

## Release note

The Supabase migration is a narrow replacement of the existing attendance mutation function. The Cloudflare Worker still requires the normal Wrangler production release and a fresh hosted asset comparison. Desktop Commander currently reports no connected devices, so that final MacBook-controlled deployment step remains separate from the GitHub merge and database migration.


## Current-main integration and cache correction

The implementation is integrated with the latest public `main` history, preserving the intervening Chatroom and Project Leads changes. The candidate migration is listed in `supabase/migration-source-manifest.json` and in the historical M45 replay context's `unapplied_repository_versions`; the captured production ledger and schema fingerprints are not rewritten.

The attendance admin RPCs `timetracker_attendance_admin_mutate` and `timetracker_attendance_admin_clock_out` are also classified as board mutations. Failed revision conflicts therefore preserve existing board caches; successful commits invalidate only the affected board. Regression coverage verifies both paths.

The normal production Worker release remains governed by the existing main-only GitHub Actions workflow, exact release-intent check, Wrangler preflight, hosted asset verification and rollback path.
