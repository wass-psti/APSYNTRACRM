# CP-TT-CRM-02A.8 — M45-to-current replay execution

**Status: IMPLEMENTED-UNVERIFIED / RUNTIME BLOCKED BY GITHUB ACTIONS BILLING**

## Repository privacy

The repository `wass-psti/APSYNTRACRM` was changed from public to private using the authenticated GitHub account. The GitHub API independently returned `visibility=private`, `private=true`, `default_branch=main`, and `has_pages=false`. No branch history was rewritten and no production deployment was initiated.

## Production migration ledger

The live Supabase migration ledger was queried again after the December 2 account-approval migration:

- Production migration count: **384**
- Repository migration files: **384**
- First version: `20260917142647`
- Latest version: `20261202110000`
- Repository-only versions: **0**
- Production-only versions: **0**
- Duplicate repository versions: **0**
- Version-set parity: **exact**

The previous schema-only dump was generated at `2026-12-02T10:40:02+08:00` and captured 383 migrations through `20261202000000`. The later `20261202110000` migration was already registered in production. The previous dump is therefore not treated as the current production schema.

The exact current migration list is recorded in `supabase/baselines/production-migration-ledger-20261202.json`.

## Live production schema fingerprint

A read-only SQL fingerprint was executed against the current production database using `supabase/tests/m45-replay/schema-fingerprint.sql`. It includes the four application schemas `public`, `private`, `agt`, and `dda`, and fingerprints schemas, relations, columns, constraints, indexes, routine definitions and attributes, non-internal triggers, RLS policies, types, sequences, default privileges, and extension identity/version.

Production totals captured:

| Object category | Count |
|---|---:|
| Relations (tables, views, sequences) | 292 |
| Columns | 2,283 |
| Constraints | 1,351 |
| Indexes | 552 |
| Routines | 890 |
| Non-internal triggers | 114 |
| RLS policies | 108 |
| Sequences | 33 |
| Extensions | 10 |
| Default privilege entries | 6 |
| Application schemas | 4 |

The relation, index, routine, constraint, trigger, policy and extension totals reconcile with the December 2 schema inventory. The live fingerprint is stored in `supabase/baselines/production-schema-fingerprint-20261202.json`.

The fingerprint query is read-only. No production rows, credentials, or secrets were exported, and production was not modified.

## Replay implementation committed to main

The following files were added directly to `main`:

- `supabase/tests/m45-replay/schema-fingerprint.sql`
- `supabase/baselines/production-schema-fingerprint-20261202.json`
- `supabase/baselines/production-migration-ledger-20261202.json`
- `scripts/run-stage-g-m45-migration-replay.mjs`
- `.github/workflows/cp-tt-crm-02a8-m45-replay.yml`

The runner creates a temporary Supabase project with PostgreSQL 17, stages the recovered M45 baseline as synthetic version `20260916100000`, then replays only the 384 registered files from `supabase/migrations/`. It verifies the local migration ledger and compares the same catalog fingerprint against the live production fingerprint. The production-specific archived cleanup under `supabase/applied-only/` is not copied into the replay sequence; only its registered replay-compatible migration under `supabase/migrations/` is used.

The workflow uses the standard GitHub-hosted `ubuntu-latest` runner, pinned checkout/setup-node/upload-artifact actions, Supabase CLI `2.121.0`, read-only repository permissions, and no Supabase production credentials or secrets. The M45 baseline remains outside the production migration directory. The workflow cannot modify production.

## Static verification

- Node.js syntax check of the committed replay runner: **PASS** (`node --check`).
- Workflow YAML parse: **PASS** (Ruby YAML parser).
- GitHub recognized the workflow file and created the expected replay job.
- Production fingerprint SQL executed successfully against the live Supabase project.
- Exact 384-version production/repository migration parity: **PASS**.
- No local project checkout, local repository modification, Docker setup, Supabase branch, or paid/larger runner was created.

These checks do not substitute for PostgreSQL replay.

## Runtime blocker — GitHub account billing

GitHub Actions run [46807992311](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46807992311), at workflow commit `71fdfb2cf221c3521f9613d29b8ef6f528be1941`, was rejected before the job started.

The GitHub check annotation states:

> The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings.

The job contains zero executed steps. No Docker service started, no M45 SQL was applied, and no migration replay occurred. This is an account-level Actions billing gate, not a SQL or runner test failure.

No billing setting, payment method, spending limit, paid runner, or external service was changed to bypass the gate.

## Acceptance status

| Acceptance criterion | Status |
|---|---|
| Repository made private | **VERIFIED** |
| Exact 384-version production/repository ledger parity | **VERIFIED** |
| Current production schema fingerprint captured | **VERIFIED** |
| M45 replay runner and workflow committed | **VERIFIED — IMPLEMENTED** |
| Runner JavaScript syntax and workflow YAML | **VERIFIED** |
| Disposable Supabase PostgreSQL 17 stack started | **BLOCKED — GitHub Actions did not start** |
| M45 baseline applied | **PENDING** |
| M46 and all 384 migrations replayed | **PENDING** |
| Final production/replay fingerprint equality | **PENDING** |
| No production data/credentials exported or production changes | **VERIFIED** |
| No paid runner, unauthorized branch, or local setup | **VERIFIED** |

## Required continuation

After the GitHub account payment failure is resolved or the account's standard Actions allowance is made available, dispatch:

`CP-TT-CRM-02A.8 M45-to-current PostgreSQL 17 replay`

against the current `main` branch. The workflow supports `workflow_dispatch`. Inspect the actual job logs and uploaded result artifact. Fix any genuine migration/dependency/fingerprint mismatch, rerun, and commit the passing replay evidence to `main`.

Until then, the replay and final fingerprint parity remain **PENDING**. Do not apply the M45 baseline to production or substitute the older 383-migration snapshot for the current live fingerprint.
