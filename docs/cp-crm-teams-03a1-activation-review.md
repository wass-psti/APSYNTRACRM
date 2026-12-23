# CP-CRM-TEAMS-03A.1 production activation review
Status: preflight, not activation certification.

The candidate is additive and transactional: four private feature tables and three functions. No existing functions, roles or policies are modified. No team-derived authority, automatic team seeding or employee duplication. Existing signed workspace and CRM admin predicates are reused. The public RPC wrappers use the existing definer convention to avoid exposing private tables directly. No credentials or personnel data are in fixtures.

The signed fixture executes seven production pg_get_functiondef definitions with synthetic Auth, workspace and role rows. It validates database session/selection semantics, not cryptographic JWT issuance or live GoTrue login.

## Activation and rollback
1. Require focused signed/rollback and mainline validation; compare exact runtime hashes to hosted Worker.
2. Confirm prerequisites and absence of new objects; record candidate SHA-256 and tracked migration identity with established project migration tooling. Confirm recovery point. Apply the exact validated additive transaction once, verify catalog and migration history.
3. Verify signed actual-account readback and controlled acceptance. Do not populate teams from TimeTracker or mutate departments. Use disposable acceptance records.
4. If rollback is required, suspend only the two new RPCs by revoking authenticated EXECUTE in one transaction; retain organizational rows and audit. Restore only those two grants after corrective validation. Never drop populated tables or revert existing CRM/session functions. Before commit the DDL transaction can roll back atomically.
5. Final certification requires hosted functional and responsive evidence.

Production activation and actual-account acceptance remain separate gates.

## Activation evidence — 2026-12-04
- [Focused workflow 47320466223](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47320466223): both jobs passed, signed-contract and rollback acceptance markers present.
- [Mainline workflow 47319971234](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47319971234): 8/8 jobs passed, 4565 frontend tests passed, 0 failed, 2 skipped. Automatic Worker deployment version d01d4019-b8d4-4fb0-80ab-9998e01bffe7. All four changed Teams runtime assets and unchanged stylesheet independently matched the deployed revision.
- Explicit CP-CRM-TEAMS-03A.1 authorization and successful disposable gates preceded production activation. The exact candidate transaction was applied via tracked Supabase migration 20261204105716; ledger statement byte-for-byte matches the committed candidate (10130 bytes, SHA-256 c5e04721d5464a5af7a6945643b2babed07405a091f32af452772749bcf41d56). Its historical candidate header is retained for exact replay provenance. No pre-existing object was modified. No existing employee, department, role or membership data was written by the migration.
- Live catalog: four feature tables present, RLS enabled and no direct authenticated/anon CRUD; two public feature RPCs authenticated-executable and anon-denied, private actor helper not executable by those roles. No role assignment changes.
- The rollback exercise was disposable only; no production rollback or destructive operation. A separate backup restoration was not performed or verified; the migration is additive, transactional and has a data-preserving endpoint suspension option.
- Actual-account functional and responsive acceptance remains pending at this evidence capture. This is not final production certification.
