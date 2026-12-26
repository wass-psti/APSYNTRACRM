# CP-DB-CPU-22B.1 — Board Status migration source reconciliation

The following four migration versions are already registered in production. All four were missing from the repository's forward-migration manifest, including the required-group recovery migration used by the signed group lifecycle fixture. Their exact original SQL was recovered from the single registered statement for each version in the Supabase migration ledger, with the database-calculated UTF-8 byte length and SHA-256. These are source-history registrations only; do not reapply them to production.

| Version | Migration | Bytes | SHA-256 |
|---|---|---:|---|
| 20261225131542 | cp_board_status_settings_04 | 32616 | `ad7825ab704db72782acad6fcc84ae7d05f869bc8bc560fcb8d23c1828705fe0` |
| 20261225131820 | cp_board_status_operations_04 | 14818 | `0bd58e3f3f82cff014028361c194998f02d26c97b5e55ef833b72a22593739f0` |
| 20261225164824 | cp_board_status_policy_indicators_05 | 2055 | `e0d295f1823f09326011b9e4ed4b379a5c8ace3ae5946c8e2e85d6f9474ed6ae` |
| 20261225184819 | cp_board_status_required_recovery_06 | 16713 | `ae5ac8d20d470d31c98297abb563e53c1015498b57d9584be18b72f9851db3dd` |

The exact files are recorded as forward migrations in chronological order. The frozen historical replay explicitly excludes post-baseline versions while still checking their file fingerprints. Preserve the existing live policy, permissions, operational records and migration ledger. No new Board Status capability or production migration is introduced by this source reconciliation.

The group conflict candidate remains separately guarded against the installed function fingerprint, with signed checks for stale conflicts, required Status seed behavior, locking, retained data and unchanged permissions. The unread badge candidate remains separately guarded and signed-tested. Their production activation must be recorded as two new migration versions only after validation. The FuelTrans benchmark correction changes only the test contract and workflow.

## Activated optimizations

Combined preliminary CI passed all 16 workflows before activation. The two guarded candidates were applied exactly once, then the production catalog was checked for the expected function body, volatility, security-definer setting, empty search path, and unchanged access grants. Both newly registered history statements match the tested SQL byte-for-byte.

| Version | Migration | Bytes | SHA-256 |
|---|---|---:|---|
| 20261226014536 | cp_board_group_conflict_pt409 | 1254 | `170cfcc05a37afba50dfbd43a675a71fb7e4f448ef878e22d7f334f6002ad908` |
| 20261226014546 | cp_board_feed_badge_perf_01 | 2504 | `e6b6a96cd102cd056e3aed2cb30e3f6a756c761ddf2be40ecdd3728bdc8f4a48` |

Installed group body MD5: `ea64b1be0b8226d589e7094e2127c7cd`; installed badge body MD5: `558b9091f71bc8ebf96b474e171c5c47`. Existing Status migrations remain untouched. Do not apply any of the six registered source files again to production.
