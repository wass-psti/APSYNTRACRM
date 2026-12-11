# CP-INTRACOM-THREAD-MGMT-01A — qualified implementation

The qualified backend implementation is packaged as `supabase/migrations/20261211023747_cp_intracom_thread_mgmt_01a.sql` (SHA-256 `376d62a6a42bd2683409af8f2e0815f4424577a9f0d4132722d46518e141ce26`). It was applied exactly once to production under Supabase ledger version `20261211023747`.

- Rename uses the existing signed versioned command and preserves thread identity, body and relations.
- Delete and delete-batch use a logical-deletion tombstone, preserve audit history, replies and attachment bytes, and hide deleted records from signed reads, search, counts, inbox and new attachment access. Existing pre-issued signed attachment URLs can remain usable until expiry.
- Existing author edit capability is reused, and closed-thread read-only behavior is preserved; no new grants or roles.
- Batch accepts 1–50 unique ID/version pairs and an anchor matching the existing command envelope. Locks in UUID order; deterministic disposable PostgreSQL tests verify that stale-version and non-author-owned mixed batches roll back an earlier target update. Receipt replays do not repeat deletion.
- No AI training or model dependencies.

Qualification and hosted acceptance are complete. The production Cloudflare Worker route loaded in a signed Work Management session and displayed the four original active discussions. Workflow `48704558175` passed 74/74 frontend regression tests, native React host browser acceptance, two-session signed GoTrue/Chromium acceptance, PostgreSQL concurrency and receipt-recovery tests, and disposable Realtime/attachment acceptance. The signed-browser acceptance verified rename, cancellation, single deletion, atomic batch deletion, reload and retained audit rows. Production QA discussions 5 and 6 are soft-deleted; the original four active threads, eight original events, three attachment records/Storage objects and four notification rows remain.
