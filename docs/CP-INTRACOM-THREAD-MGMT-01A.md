# CP-INTRACOM-THREAD-MGMT-01A — candidate

Backend qualification candidate; not active in production. Based on abf48e5845544bae75e5095965ab34f95e24f2fb.

- Rename uses the existing signed versioned command and preserves thread identity, body and relations.
- Delete and delete-batch use a reversible tombstone, preserve audit history, replies and attachment bytes, and hide deleted records from signed reads, search, counts, inbox and new attachment access. Existing pre-issued signed attachment URLs can remain usable until expiry.
- Existing author edit capability is reused (including existing closed-thread behavior); no new grants or roles.
- Batch accepts 1–50 unique ID/version pairs and an anchor matching the existing command envelope. Locks in UUID order; one stale or unauthorized item rolls the transaction back. Receipt replays do not repeat deletion.
- No AI training or model dependencies.

Qualification required: signed author rename, unchanged body and reference, blank/stale rejection, single delete, atomic batch and mixed stale/denied rollback, receipt recovery, list/detail/toolbox/participation/inbox/attachment visibility and realtime. Then implement React controls and run hosted acceptance on designated QA records after explicit production activation approval.
