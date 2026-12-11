# CP-INTRACOM-THREAD-MGMT-01A — qualified implementation

The qualified backend implementation is packaged as `supabase/migrations/20261211023747_cp_intracom_thread_mgmt_01a.sql` (SHA-256 `376d62a6a42bd2683409af8f2e0815f4424577a9f0d4132722d46518e141ce26`). Production migration was applied exactly once through the Supabase migration tool as version `20261211023747`; the original SQL checksum is unchanged.

- Rename uses the existing signed versioned command and preserves thread identity, body and relations.
- Delete and delete-batch use a logical-deletion tombstone, preserve audit history, replies and attachment bytes, and hide deleted records from signed reads, search, counts, inbox and new attachment access. Existing pre-issued signed attachment URLs can remain usable until expiry.
- Existing author edit capability is reused, and closed-thread read-only behavior is preserved; no new grants or roles.
- Batch accepts 1–50 unique ID/version pairs and an anchor matching the existing command envelope. Locks in UUID order; deterministic disposable PostgreSQL tests verify that stale-version and non-author-owned mixed batches roll back an earlier target update. Receipt replays do not repeat deletion.
- No AI training or model dependencies.

Qualification verified in disposable PostgreSQL 17 and signed GoTrue/Chromium: rename, unchanged body, blank/stale rejection, single delete, cancellation, batch delete, reload persistence, receipt recovery and retained audit rows. The follow-up SQL test also verifies stale and non-author-owned mixed-batch rollback. Production migration packaging and single activation are complete. Signed hosted UI acceptance and QA reconciliation remain in progress.
