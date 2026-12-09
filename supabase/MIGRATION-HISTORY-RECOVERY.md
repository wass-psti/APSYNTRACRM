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

## CP-INTRACOM-NATIVE-01B.4 — exact-version source compatibility (2026-12-09)

A read-only comparison of the 432-version production ledger with the repository migration directory identified one remote version without a matching local migration file: `20261203031632`. Its exact applied SQL remains preserved in `supabase/applied-only/20261203031632_cp_tt_ot_bootstrap_self_review_recovery.sql` and is byte-identical to canonical replayable version `20261203091000`.

The migration directory contains a no-op compatibility marker at the exact historical version. The marker executes only `SELECT 1;`; it does not repeat the archived SQL. The canonical `20261203091000` migration remains the sole executable source for the underlying change. The applied-only archive remains byte-for-byte unchanged and is still excluded from replay. The current-mainline manifest validator passed in workflow `48235768470` with 222 recovered baseline and 216 forward migration files, three applied-only archives, three compatibility pairs, 438 unique versions, and one no-op marker.

The production receipt migration `20261209000000` and client projection migration `20261209021002` are each registered exactly once. Stored SQL lengths and SHA-256 digests match their repository source manifest entries exactly. This increment does not apply or replay either migration.

The disposable persistence workflow `48234771632` passed PostgreSQL 17 and two independent authenticated GoTrue sessions, including create/read/update, writer and reader read-back, stale-write rejection, idempotency, all 11 lifecycle actions, cross-session persistence, and receipt recovery. The frontend workflow `48229333167` passed the four-viewport, six-surface, light/dark responsive matrix with no browser errors or horizontal overflow. Current-mainline frontend and migration-manifest validation then passed in workflow `48235768470`; the Supabase Preview check remained skipped.

The production migration inventory currently has 432 registered versions and the repository contains 438 migration files. No production version is missing a corresponding repository migration file. Six unrelated forward migrations remain in the repository but are not registered in production: `20261207130000`, `20261207140000`, `20261208000000`, `20261208010000`, `20261208020000`, and `20261208030000`. They are outside this INTRACOM increment. The Supabase project is linked to the public GitHub repository; do not merge this increment until the possible production application of these six migrations is isolated or separately authorized.

Automatic Supabase Preview branching remains disabled and the Preview check is skipped. The branch-cost estimate is US$0.01344 per hour. No Preview branch was created because explicit cost approval is required. No production DDL, migration repair, migration replay, or production data mutation was performed.

Current-mainline reconciliation also identified production migration `20261209051711` (`cp_pl_pde_01h_uat_2c5a_engineering_foundation`) missing from `supabase/migrations/`. Its exact source was preserved in `supabase/migration-candidates/project-leads-engineering-foundation.sql`. The production ledger SQL and source file both contain 14,141 bytes and SHA-256 `d4671119abae94e8d6d609381b01817cbdf321a53fc6c67ce02c24a695a140f0`. The source is restored as `supabase/migrations/20261209051711_cp_pl_pde_01h_uat_2c5a_engineering_foundation.sql` and added to the forward migration manifest. This is a source mirror of an already-applied migration, not a new production activation; it allows a fresh Preview database to replay the actual SQL.
