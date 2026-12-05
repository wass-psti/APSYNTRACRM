# CP-TT-OT-OVERNIGHT-01D.4.1 — cumulative migration certification

This checkpoint continues PR #1082. Do not activate in production until the exact registered revision passes its targeted PostgreSQL tests, mandatory CI, and full current-baseline replay.

## Verified pre-registration evidence
- d2fc6108f839c1ee874030997b62de69c2c7556b: 48/48 workflows passed; OT workflow 47531147866 passed both migration orders and signed browser.
- aa88b6672d0c02bedcc6122e7b95eb9ad532493e: 48/48 workflows passed; OT workflow 47533564165 proved approved duration edits, 815 cumulative minutes and signed payable projection, and actual worker closure at the 482-minute cutoff using the existing rollback-only evaluation-clock fixture.
- 529b4d17e19593c4484e378530be06f152362ffd: 48/48 workflows passed; OT workflow 47533899748 proved genuine concurrent overlapping submissions, duplicate approval, and distinct concurrent approvals totaling 815 minutes on one attendance record under both migration orders.

## Atomic forward candidate
- 20261205150444_cp_tt_ot_cumulative_exact_minutes.sql
- SHA-256: 3a100d5b09526ca8101339e7306ce44ffe7ee21ba4b3c7db67dcfebaaad57d44
- UTF-8 bytes: 41079.
- The former three staged SQL slices are consolidated into one transaction; use only the registered forward migration.

## Current production baseline
Read-only catalog snapshot: 402 versions, latest 20261205110000, 6222 catalog object identities. The three already registered but unapplied versions (20261203170000, 20261203180000, 20261204140000) remain outside this activation. The new replay context checks exact applied-version and source-manifest parity and baseline fingerprints, then applies the cumulative candidate alone in a disposable Supabase PostgreSQL 17 stack. It certifies the local migration ledger, allowed catalog delta, unchanged existing synthetic attendance/OT state, and post-candidate schema fingerprint. It does not remove the historical replay context or relax checks.

## Release gate
Production baseline + registered candidate replay and exact revision CI must pass before merge and activation. No real attendance/OT rows, role assignments, or credentials have been changed by this checkpoint. Production activation, hosted fingerprints and actual-account acceptance remain pending.

## 01D.4.2 controlled production activation

- PR #1082 merged at 243fde7db19bf9a7cb847591fa77c2b241235208; exact reconciled candidate f79d521 passed all 54 workflows and full replay 47536384750 (artifact 15940025165).
- The pre-activation live schema matched all 6,222 baseline identities. The production management API applied the exact certified 41,079-byte SQL (SHA-256 3a100d5b09526ca8101339e7306ce44ffe7ee21ba4b3c7db67dcfebaaad57d44) once and recorded it at 20261205153336. The earlier candidate timestamp 20261205150444 was used only for disposable certification. This metadata-only rename records the actual version, preserving the Git blob and SQL bytes; do not reapply.
- Live catalog: 403 recorded versions, 6,227 identities, SHA-256 4db9c9898cde9a85cc761293409f6ae31f2a09223a1513fa08a890df82370c43, matching the certified post-migration catalog. Existing OT and audit counts unchanged (83 and 187).
- Historical production ledger-only FuelTrans sources and three registered but unapplied unrelated migrations remain unchanged. Exact historical statements for the two FuelTrans ledger-only entries remain unavailable; no claim that their DDL was applied.
- Hosted frontend and actual-account acceptance are tracked separately; the backend activation does not itself certify those gates.
