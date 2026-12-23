# CP-TL-USE-TIME-03A — Repeatable assigned validation

The immutable initial review remains the approval evidence. Each intentional
click on an activated current revision carries a UUID and appends a validation
command linked to the original review. Replays of the same command are
idempotent. Existing assigned-account, revision, policy and Board checks are
reused. Original approved PDF timestamps and revision snapshots are unchanged.

The exact SQL candidate was qualified and applied to production once. The
ledger assigned version 20261210133613; this registration preserves the exact
qualified bytes and excludes the later migration from the historical OT replay. The frontend enables repeat
behavior only on a signed projection with repeatValidation=true; older servers
retain the initial one-time validation contract.

The existing React-authored native button, signed client, and delegated action
remain in use. No new package, public table, or role assignment is required.


## Production activation evidence
- PR #1363 merged at 670667fe21e89a34cedcfdfaa74f64ccc40b647e.
- 55/55 PR workflows; 8/8 candidate and mainline CRM jobs; 5196 frontend tests passed, 0 failed, 2 skipped.
- Production run 48552385803 deployed Worker 7d686b6f-0a15-465b-9e31-d1fe6ce8f10c; 4/4 hosted appearance fixtures.
- Mainline repeat-validation run 48552385711 succeeded.
- Authorized exact migration applied once; ledger 459 to 460; version 20261210133613.
- Database ledger statement SHA-256 dd048e6a2ef2cacedf3ed59bf380a7c80bc7700e95fddde8b15d9db05abb97ab, 10050 bytes.
- All 33 original review records, 93 snapshots, and 60 document content/workflow entries retained their preactivation fingerprints.
- Signed hosted QA document acceptance remains outstanding; no genuine quotation was modified for testing.
