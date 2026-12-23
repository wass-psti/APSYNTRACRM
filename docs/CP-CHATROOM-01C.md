# CP-CHATROOM-01C — Message and conversation management

Candidate backend and React frontend; do not activate until acceptance gates and production migration review are complete.

- Sender-only edit with an expected revision; preserve sequence, sender, creation date and original client idempotency contract.
- Sender-only deletion presents a tombstone to all participants; original send text remains private for idempotency. No physical deletion.
- Delete conversation for me clears the caller's visible history and hides its list entry; later new activity restores the entry, not cleared history. Other participants are unaffected.
- Existing group creator manages active membership; no new CRM role. Existing groups may retain two active members. Creator removal and direct membership changes are excluded.
- New/rejoining members receive only subsequent messages. Inactive participant records preserve sender references. Per-message recipient snapshots preserve historical receipt counts.
- Same existing user-scoped invalidation events; no message body in broadcasts.
- Frontend negotiates managementVersion, accepts two-member groups, clears selection on authoritative list removal, supports join/clear pagination floors, and reconciles loaded older pages on invalidation. Confirmation dialogs preserve draft edits and validate expected message revisions and the current conversation sequence.
- Deployment: complete UI, verify original and new integration tests plus concurrency and browser acceptance, activate reviewed additive migration using canonical production ledger process, verify signed accounts. No live data modifications in candidate validation.

The previous production release remains unchanged.
