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

## Remaining acceptance

This record confirms database activation, not genuine hosted signed acceptance. Cloudflare asset/deployment readback and signed administrator personnel, shared department editing, lifecycle and responsive verification must be separately established. No real personnel mutation or test fixture enrollment is implied by this record.
