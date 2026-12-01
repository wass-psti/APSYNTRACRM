# CP-EE-CRM-02A.3 — Controlled production activation

## Verified activation evidence

- Approved integration commit: ec062d67ab22e407d5f16e137b1cd31ad4912f1d.
- Approved SQL blob: dfa5e9c1b5f36202abe265f77ff4442405ce7633.
- SHA-256: b9b1abe4b39155692ec7eac16a0f6174cdd9b306e612ca2a64d8622fe9b756a0.
- Supabase migration version: 20261201051446, cp_ee_crm_02a3_canonical_directory.
- Exact migration ledger statement: 16533 bytes, matching approved SHA-256.
- Production migration count: 376 before, 377 after.
- Four new functional RPCs and the internal department trigger function present; authenticated execution of four RPCs granted, anonymous execution absent.
- Four employee records, four links, seven DDA departments, 42 DDA personnel, zero evaluations, three EE activities unchanged.
- Existing employee identity fingerprint b5686217bd789676e5fe6843622c4a43.
- Original employee columns fingerprint 41f0973ca6cc84051b0d9a7b43c5f764.
- DDA department fingerprint 3cb33d29541a1f44b1eaabdf982fd3ce.
- Scoped and legacy role and workspace membership fingerprints identical before and after.
- No automatic assignment/backfill. No other production migration applied.

## Prior candidate acceptance

PR #1023, workflow 46580559651: five foundation jobs passed; 36 targeted tests, three concurrent PostgreSQL transaction scenarios, Chromium fixture and production package build passed. All 48 candidate workflows passed after retry of an unrelated disposable PostgreSQL socket failure.

## Verified hosted release

- Activation record PR #1025 merged into main at 1e7c9485b01a82e354ed29313d753b9372839c7a after 18/18 applicable PR workflows succeeded.
- Exact production ledger versions and source manifest reconcile: 377 distinct versions, zero missing, zero unexpected. Release manifest verifier passed (222 recovered, 155 forward, one intentional applied-only compatibility archive).
- Documented manual Wrangler release executed from an isolated temporary checkout of exact main commit 1e7c9485b01a82e354ed29313d753b9372839c7a, using pinned Wrangler 4.166.0 and existing Worker apsyntracrm.
- Full regression: 4273 tests, 4272 passed, zero failed, one skipped. Syntax, build and local Workers static verification passed.
- Production Worker version a0c6592a-1316-44cf-8cfb-47717a052d8c deployed 2026-12-01T05:19:33.447Z; previous version 1262c331-8ea6-45ec-bee9-bda9970e187e retained for rollback.
- Eight changed assets uploaded. Existing hosted static verifier passed and all six directly relevant EE assets matched checkout byte-for-byte. Deployment and verification command exited zero.
- Post-deployment production readback: original employee rows, identity links, department registry, scoped and legacy application roles and workspace membership fingerprints match preactivation baseline. 4 linked employees, 7 departments, 42 DDA personnel, 0 canonical backfills, 0 evaluations, 3 activities, 377 migrations.
- Supabase advisor output includes intentional authenticated SECURITY DEFINER RPC exposure and preexisting default-deny RLS notices. No unrelated privilege or RLS changes were made.

## Remaining signed acceptance

Database activation and static production delivery are verified. The browser connector returned an originating-browser-context error both before and after deployment. No authenticated production UI test, real personnel mutation, or fixture enrollment was executed in this checkpoint. Actual signed administrator selection, department editing and persistence, reversible linked lifecycle on a designated test target, and desktop/mobile light/dark verification remain open. Attach the originating connected browser and resume only these gates; do not reapply the migration or redeploy the already verified Worker unless a demonstrated defect requires correction.
