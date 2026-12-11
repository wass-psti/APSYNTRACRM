# CP-INTRACOM-THREAD-MGMT-01A.2 — Production Migration Packaging and Hosted Acceptance

## Scope

Package and activate only the already-qualified IntraCom thread-management SQL. Preserve existing discussion identities, replies, audit history, attachment bytes, notification history, roles and permissions.

## M1 — Migration packaging

- Source: `supabase/migrations/20261211023747_cp_intracom_thread_mgmt_01a.sql`
- SHA-256: `376d62a6a42bd2683409af8f2e0815f4424577a9f0d4132722d46518e141ce26`
- UTF-8 bytes: 42,414
- Source candidate: `supabase/migration-candidates/intracom-thread-management.sql`
- The migration is registered as one forward entry in `supabase/migration-source-manifest.json`.
- Disposable PostgreSQL, signed GoTrue/Chromium, Realtime and attachment tests consume this timestamped migration, not the candidate file; all passed.

## M2 — Production preflight

- Supabase project: `jtlusodorfnyzgyuewkz` (APSYNTRACRM), PostgreSQL 17.
- Preflight ledger: 465 migration entries.
- Latest preceding production migration: `20261211020506`.
- Version `20261211023747` and migration name were absent.
- `intracom.thread.deleted_at` and `deleted_by` were absent.
- `intracom.delete_threads(uuid,uuid,uuid,uuid,bigint,text,jsonb)` was absent.
- Baseline rows: 4 threads, 0 replies, 8 thread events, 3 attachment records and 4 notification inbox rows.

## M3 — Production activation

- Applied exactly once through the Supabase migration tool.
- Registered entry: version `20261211023747`, name `cp_intracom_thread_mgmt_01a`.
- Production ledger after activation: 466 entries.
- No broad migration push was used.

## M4 — Production schema verification

- `intracom.thread.deleted_at` exists as nullable `timestamptz`.
- `intracom.thread.deleted_by` exists as nullable `uuid`.
- `intracom.delete_threads(uuid,uuid,uuid,uuid,bigint,text,jsonb)` exists.
- Existing signed RPC entry points remain executable by `authenticated`.
- The internal deletion helper is not directly executable by `anon`, `authenticated` or `service_role`.
- Existing thread, reply, event, attachment and inbox row counts remained 4, 0, 8, 3 and 4 immediately after activation.
- No duplicate migration ledger entry exists.

## M5–M8 — Hosted acceptance

Use signed IntraCom sessions and clearly labeled disposable discussions to verify:

- Rename persists after reload without changing thread identity or body.
- Delete cancellation leaves the thread unchanged.
- Single deletion and batch deletion persist after reload.
- Mixed stale-version and non-author-owned batch failures leave every target unchanged.
- Replies, audit events, attachments, attachment bytes, notification history and Realtime behavior remain intact.

Existing production discussions and attachments are not test fixtures and must not be mutated.

## M9–M10 — Reconciliation and closure

Reconcile and remove only the disposable QA discussions created for this acceptance. Confirm the original production row counts and content fingerprints remain unchanged. Close only after all hosted checks and the exact migration ledger entry are verified.

## Execution constraints

- No unrelated migrations or Cloudflare deployment are required for this database-only change.
- No additional dependencies, roles, permissions or architectural changes.
- No model training, fine-tuning, gradient descent or weight-update paths.
