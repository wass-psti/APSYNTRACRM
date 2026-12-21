# CP-DB-MIGRATION-HISTORY-01 — Production migration source recovery

**Status:** Recovered baseline and current production migration sources reconciled; Supabase Preview PR verification remains pending.
**Project:** jtlusodorfnyzgyuewkz (existing APSYNTRACRM project only).
**Scope:** Restore the exact applied migration versions and SQL statements to the repository so Git and the production migration ledger describe the same history.

## Production source of truth

The production supabase_migrations.schema_migrations ledger contains 222 distinct applied versions, from 20260917142647 through 20261115132051. Its statements array stores the SQL statements for each applied migration. A read-only catalog query confirmed 290 total SQL statements and no empty statement sets.

The missing source was recovered using Supabase CLI 2.121.0:

    supabase migration fetch --project-ref jtlusodorfnyzgyuewkz --workdir /path/to/isolated-recovery-workdir

The command was run against an isolated temporary directory, not the repository working tree. The recovered 222 SQL files were then compared with the production ledger using:

    supabase migration list --project-ref jtlusodorfnyzgyuewkz --workdir /path/to/isolated-recovery-workdir

All 222 local versions matched all 222 remote versions. The recovered SQL files are the canonical replay sources serialized from the production ledger. The CLI serializes statement arrays with SQL terminators; this can produce a final empty statement delimiter compared with older hand-authored source formatting. Two recovered files also had trailing horizontal whitespace removed for repository hygiene; no SQL tokens or statement order were changed. The manifest hashes the committed, whitespace-normalized recovery files.

## Repository reconciliation

- supabase/migrations/ contains the 222 recovered baseline migrations plus separately tracked forward migrations.
- supabase/migration-source-manifest.json records every version, filename, byte length, and SHA-256 digest.
- supabase/migration-recovery-map.json maps the previous 28 local filenames to their production-canonical filenames.
- The former local 20261113194500_cp_db_perf06_board_list_sql.sql was not present in the production ledger. It is preserved under supabase/migration-candidates/ and is deliberately excluded from the applied migration directory.
- Existing source/test references were updated to canonical production filenames. The CP-DB-PERF-06 candidate test continues to exercise the preserved candidate without treating it as an applied migration.

## Verification

Run the repository manifest check:

    node scripts/verify-migration-source-manifest.mjs

For a live read-only version comparison with the installed CLI 2.x syntax:

    supabase migration list --project-ref jtlusodorfnyzgyuewkz --workdir .

## Supabase GitHub integration status

The existing project integration is configured for repository wass-psti/APSYNTRACRM, working directory ., and production branch main. Deploy-to-production is enabled. Automatic preview branching is disabled, so the Supabase Preview check on PRs is skipped and no PR preview database is created.

The Supabase dashboard's latest main-branch workflow log (2026-11-15 14:02:35 UTC) confirms the historical failure was exactly: "Remote migration versions not found in local migrations directory." This branch supplies the complete 222-version source that was missing from main.

Before merge, the live CLI comparison confirms all 222 versions already exist in production. Therefore merging this recovery commit should not introduce a new migration version or execute new SQL against production; the enabled integration should only reconcile the repository source against the already-applied ledger. Verify the main-branch workflow after merge.

Preview-branch activation is intentionally separate. Enabling Automatic branching creates a preview database for each pull request and can incur additional compute charges. It remains disabled pending explicit cost authorization. No preview branch or new Supabase project was created as part of this recovery.

## Safety and non-goals

This increment does not execute migration repair, db push, db pull, db reset, or any production DDL. It does not modify supabase_migrations.schema_migrations, application tables, policies, roles, grants, permissions, or user/workspace access. It creates no new Supabase project and introduces no new authorization restrictions.

The production ledger remains unchanged. Future schema changes must be introduced as new, forward-only migrations with their source committed before deployment.

## Forward migrations after the recovered baseline

The manifest `files` array permanently records the 222-migration production recovery baseline. New, separately reviewed migrations are recorded in `forward_migrations` with their SHA-256 digests; the validator checks all committed files and forbids versions preceding the recovered ledger. This avoids rewriting the historical recovery evidence for each legitimate future deployment. Forward migrations now include CP-BOARD-TRASH-PERMANENT-DELETE-01 and CP-TT-AUTO-CLOCKOUT-01, with each SQL file's byte length and SHA-256 digest recorded separately from the 222-migration recovery baseline.


## CP-TL-OPT-02 current production ledger reconciliation — 2026-11-27

A read-only Supabase migration inventory returned 345 applied production versions. Before this follow-up, the repository had 344 files in `supabase/migrations/`, plus one intentionally archived production-only migration under `supabase/applied-only/`.

The comparison identified three remote versions absent from the automatic migration directory:

- `20261126044952_retire_apsyntra_timetracker_qa_account` — intentionally archived as production-only QA fixture retirement. It must remain outside the replay directory.
- `20261126072856_tradelink_universal_edit_shared_save` — already applied to production; its staged forward SQL matched the production ledger statement byte-for-byte and is restored to the canonical migration directory.
- `20261126082753_tradelink_shared_projection_verification` — already applied to production; its staged forward SQL matched the production ledger statement byte-for-byte and is restored to the canonical migration directory.

Both restored TradeLink versions are added to `forward_migrations` with byte lengths and SHA-256 digests. They are already present in the production ledger, so this source reconciliation does not require rerunning them.

Two local forward migrations remain unapplied in the production ledger at the time of comparison: `20261126120000_cp_tt_duration_overtime` and `20261127100000_cp_tt_ot_duration_approver_scope_and_manual_duration`. They remain pending and are outside this TradeLink increment.

After restoration, the repository migration directory contains 346 files. The 345 applied production versions are accounted for by the migration directory plus the single intentionally archived production-only version; the two local forward versions remain pending. The Supabase CLI may continue to report `20261126044952` as remote-only because the applied-only archive is deliberately excluded from automatic replay. Do not use `migration repair`, move the QA cleanup into the replay directory, or replace it with a misleading no-op migration merely to hide that intentional difference.

Automatic Supabase Preview branching remains disabled. This increment does not create a preview database or incur preview compute charges. Preview-branch execution remains unverified; the source-level reconciliation and repository manifest checks are the available evidence for this increment.

No `migration repair`, `db push`, `db pull`, `db reset`, production DDL, or production data mutation was performed.


## CP-INTRACOM-NATIVE-01B.4 — Supabase migration source compatibility and native persistence acceptance

**Scope boundary:** reconcile migration source inventory and verify existing native persistence. Do not execute production DDL, run migration repair, replay historical SQL, alter existing RPC contracts, or activate/reapply the receipt migration.

### Historical duplicate source

Production records both 20261203031632 and canonical 20261203091000 exactly once. Their archived/canonical SQL sources are byte-identical (33a277d31bf0488d14e93b54065bebd506b50a6c5147aeefb8dfa2c72f482cf5). The exact 20261203031632 production source remains in supabase/applied-only/.

The migration inventory now requires a same-version replayable compatibility marker for this archived version. The marker checks the exact original or canonical function definition and performs no DDL or data mutation. The canonical 20261203091000 migration remains the only source that performs the function change during a fresh Preview replay. Unexpected function-definition drift aborts.

### Existing INTRACOM projection and persistence evidence

Read-only production ledger checks confirmed one registration each for 20261208024123 (TimeTracker-first directory projection), 20261208024930 (General Administration projection correction), 20261208135043 (ordinary posting roster), and 20261209000000 (command receipt recovery). The receipt migration is already registered from its separately authorized activation; this increment does not apply, reapply, modify, or roll it back.

The production intracom schema currently contains eight base tables and two directory projection views. Existing signed RPCs, directory data, grants, and production records are outside this increment's mutation scope.

### Validation record

The dedicated PostgreSQL 17 compatibility workflow verifies fresh Preview ordering, canonical application, already-applied idempotence, exact archive/source hashes, and rejection of unexpected schema drift. The existing INTRACOM disposable persistence workflow is also run on the candidate branch to qualify authenticated native create/read/update behavior.

Hosted desktop/mobile acceptance is retained from the successful production Worker validation run 48223666861 and its release artifact 16246677197. Supabase Preview branch execution remains separate from production activation and requires no changes to production data.

### Chronological replay correction (CP-PL-PDE-01H-UAT.2C.5B-R1)

The actual M45 replay reaches 20261203031632 before 20261203090000 replaces the duration decision RPC. The marker recognizes the exact multiline Bootstrap self-review clause installed by 20261127110000, in addition to the two compact overnight states. Each accepted clause must be unique and mutually exclusive. Unknown drift still aborts. The marker remains validation-only; the original archive and canonical source are untouched. Same-version manifest fixtures replace obsolete cross-version expectations, including explicit rejection of identical and differing cross-version mappings.


## R143E8 — Boards production ledger source restoration (2026-12-21)

Main deployment log at 04:16:13 UTC: `Remote migration versions not found in local migrations directory.` Read-only comparison of the GitHub main directory (525 SQL versions) with the production ledger (517 versions) establishes 515 shared, two remote-only, and ten Git-only versions.

Restore the two already-applied Boards version names from the production ledger, preserving the order and text of the 10 and 137 statement arrays. Only missing statement terminators and separation newlines were added to serialize executable SQL; recovered hashes and lengths were independently compared against the server calculation. The original projection artifacts under release/boards-r143e6 are unchanged. Register the two restored sources in the forward manifest without changing the recovered baseline.

- `20261212190000_cp_board_group_operations_v1.sql`: 21,061 bytes, SHA-256 `684c07e9f8ccdb6cada421b3ba8cad226acdd57bf2d6e4ca8bc914f87e428860`.
- `20261216010000_cp_wm_r143d1_group_recovery.sql`: 132,767 bytes, SHA-256 `f1d283b1e57f56b81972ed8d57762b00a5304dd6b2b884ec81122bf565212a3e`.

These are historical production sources, not newly authorized SQL. Do not manually run these against production, and do not repair or remove migration history. Historical replay on a clean database is unqualified; the existing catalog/hash guards are retained unchanged. Keep this PR draft until compatibility and fresh CI are verified. The source-level difference predicts zero remote-only versions after merge if production and main do not change. Ten Git-only versions touching other modules still remain: do not use this fix to automatically activate those migrations without reviewing them and deployment behavior. No database writes or production merge were performed.
