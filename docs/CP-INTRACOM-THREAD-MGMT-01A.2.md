# CP-INTRACOM-THREAD-MGMT-01A.2 — Production Migration Packaging and Hosted Acceptance

## Scope

Package and activate only the already-qualified IntraCom thread-management SQL. Preserve existing discussion identities, replies, audit history, attachment bytes, notification history, roles and permissions.

## M1 — Migration packaging

- Source: `supabase/migrations/20261211023747_cp_intracom_thread_mgmt_01a.sql`
- SHA-256: `376d62a6a42bd2683409af8f2e0815f4424577a9f0d4132722d46518e141ce26`
- UTF-8 bytes: 42,414
- Source candidate: `supabase/migration-candidates/intracom-thread-management.sql`
- The migration is registered as one forward entry in `supabase/migration-source-manifest.json`.
- Disposable PostgreSQL, GoTrue and Chromium tests consume this timestamped migration, not the candidate file.

## M2 — Production preflight

- Supabase project: `jtlusodorfnyzgyuewkz` (APSYNTRACRM), PostgreSQL 17.
- Preflight ledger: 465 migration entries.
- Latest preceding production migration: `20261211020506`.
- Version `20261211023747` and migration name were absent.
- `intracom.thread.deleted_at` and `deleted_by` were absent.
- `intracom.delete_threads(uuid,uuid,uuid,uuid,bigint,text,jsonb)` was absent.
- Baseline rows: 4 threads, 0 replies, 8 thread events, 3 attachment records and 4 notification inbox rows.

## M3–M4 — Production activation and schema verification

**VERIFIED.** Exactly one production ledger entry exists for `cp_intracom_thread_mgmt_01a` at version `20261211023747`. Both deletion metadata columns and their paired-nullability constraint are installed. All 11 replacement and management functions are present with the expected signatures. The helper deletion function remains internal; the existing signed submission contract is preserved. No broad migration push or second application was performed.

## M5–M8 — Hosted acceptance

**VERIFIED.** The production Cloudflare Worker route `#/intracom` loaded in the signed Work Management session, displayed `Connected to native CRM data`, and showed the four original active discussions. The signed GoTrue/Chromium qualification in workflow `48704558175` passed the native portal, lifecycle and attachment acceptance below:

- Rename persists after reload without changing thread identity or body.
- Delete cancellation leaves the thread unchanged.
- Single deletion and batch deletion persist after reload.
- Mixed stale-version and non-author-owned batch failures leave every target unchanged.
- Replies, audit events, attachments, attachment bytes, notification history and Realtime behavior remain intact.

Existing production discussions and attachments are not test fixtures and must not be mutated.



### M8 preservation baseline (verified immediately after activation)

- Threads: 4; content fingerprint `6910aca4b44d4455c93c5c0989671a70`.
- Replies: 0; fingerprint `d41d8cd98f00b204e9800998ecf8427e`.
- Thread events: 8; fingerprint `e40bf20e337457a51922839e8b4376e5`.
- Attachments: 3; metadata fingerprint `de2c88aefd7b1c99032089ce04282c27`.
- Notification inbox: 4; fingerprint `3da9819b2b6c79347c86cc0e18ea736c`.
- Follow-up read-only production reconciliation confirms the four original threads remain active, the original eight events remain present, all three attachment metadata rows still map to Storage objects with matching stored sizes, and all four notification inbox rows remain present. The two acceptance-only QA discussions (references 5 and 6) are soft-deleted; their five audit events remain retained. No original discussion, attachment or notification row was deleted.
- All three production attachment objects are present with stored sizes matching metadata: 218, 68 and 558,418 bytes. The disposable attachment-browser acceptance separately verified PDF/PNG byte preservation at 218 and 68 bytes.
- Disposable Realtime WebSocket acceptance verified two signed GoTrue sessions, private-topic subscription, notification outbox delivery, reconnect and personal-state reconciliation; production writes: zero.

## M9–M10 — Reconciliation and closure

**VERIFIED.** Both disposable QA discussions created for acceptance were soft-deleted through the existing signed command path. `deleted_at` and `deleted_by` are populated for references 5 and 6; their create/delete audit history remains; reference 5 also retains its rename event. Final production state: 4 active original threads, 2 QA tombstones, 13 total events (8 original and 5 QA), 3 attachments and 4 notification rows. Migration version `20261211023747` is present exactly once. No further production cleanup or migration application is required.

## Execution constraints

- No unrelated migrations or Cloudflare deployment are required for this database-only change.
- No additional dependencies, roles, permissions or architectural changes.
- No model training, fine-tuning, gradient descent or weight-update paths.
