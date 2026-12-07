# CP-CHATROOM-01C — Message and conversation management

Candidate backend only; do not activate or merge until compatible frontend and all acceptance gates are ready.

- Sender-only edit with an expected revision; preserve sequence, sender, creation date and original client idempotency contract.
- Sender-only deletion presents a tombstone to all participants; original send text remains private for idempotency. No physical deletion.
- Delete conversation for me clears the caller's visible history and hides its list entry; later new activity restores the entry, not cleared history. Other participants are unaffected.
- Existing group creator manages active membership; no new CRM role. Existing groups may retain two active members. Creator removal and direct membership changes are excluded.
- New/rejoining members receive only subsequent messages. Inactive participant records preserve sender references. Per-message recipient snapshots preserve historical receipt counts.
- Same existing user-scoped invalidation events; no message body in broadcasts.
- Frontend must negotiate managementVersion, accept two-member groups, clear selection on authoritative list removal, support join/clear pagination floors, and reconcile loaded older pages on invalidation.
- Deployment: complete UI, verify original and new integration tests plus concurrency and browser acceptance, activate reviewed additive migration using canonical production ledger process, verify signed accounts. No live data modifications in candidate validation.

The previous production release remains unchanged.
