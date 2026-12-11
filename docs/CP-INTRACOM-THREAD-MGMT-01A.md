# CP-INTRACOM-THREAD-MGMT-01A — candidate

Backend qualification candidate; not active in production. Based on abf48e5845544bae75e5095965ab34f95e24f2fb.

- Rename uses the existing signed versioned command and preserves thread identity, body and relations.
- Delete and delete-batch use a logical-deletion tombstone, preserve audit history, replies and attachment bytes, and hide deleted records from signed reads, search, counts, inbox and new attachment access. Existing pre-issued signed attachment URLs can remain usable until expiry.
- Existing author edit capability is reused, and closed-thread read-only behavior is preserved; no new grants or roles.
- Batch accepts 1–50 unique ID/version pairs and an anchor matching the existing command envelope. Locks in UUID order; deterministic disposable PostgreSQL tests verify that stale-version and non-author-owned mixed batches roll back an earlier target update. Receipt replays do not repeat deletion.
- No AI training or model dependencies.

Qualification verified in disposable PostgreSQL 17 and signed GoTrue/Chromium: rename, unchanged body, blank/stale rejection, single delete, cancellation, batch delete, reload persistence, receipt recovery and retained audit rows. The follow-up SQL test also verifies stale and non-author-owned mixed-batch rollback. Production activation and hosted production acceptance remain pending explicit authorization.
