# CP-INTRACOM-NATIVE-01B.4 — Supabase Migration Source Compatibility and Native Persistence Acceptance

**Status:** Implementation candidate. M1–M3 source and production-ledger reconciliation are ready for CI; M4 Preview integration and M7 closure remain gated.
**Repository:** `wass-psti/APSYNTRACRM` (public)
**Base revision:** `48bbb23cb06a5c49b0eed46bf4dfa486423a45ed`
**Production project:** Existing APSYNTRACRM Supabase project only.

## Objective

Reconcile the exact production migration versions with the repository inventory, preserve applied-only source history without replaying it, verify the existing client projection and receipt migration identities, and rerun authenticated INTRACOM persistence and responsive acceptance.

## Scope and invariants

- Keep the repository public and merge through the existing mainline review process.
- Preserve the exact applied-only archive and the canonical replayable migration.
- Use a no-op compatibility marker for the duplicate historical version; do not replay its archived SQL.
- Verify the existing receipt and client projection migration source against the production ledger.
- Run authenticated create/read/update tests only against disposable PostgreSQL and GoTrue services.
- Preserve the existing INTRACOM native flag, 35 ordinary department grants, zero group grants, and existing RPC contracts.
- Do not create production discussion records or modify production data.
- Do not apply, replay, repair, or otherwise activate the receipt migration under this increment.
- Do not add gradient descent, model training, fine-tuning, parameter updates, or training dependencies.

## Baseline findings

The production migration ledger contains 431 versions. The repository initially contained 436 migration files. The only remote version without a file in `supabase/migrations/` was `20261203031632`.

The exact SQL for that production-applied version is preserved in `supabase/applied-only/20261203031632_cp_tt_ot_bootstrap_self_review_recovery.sql`. It is byte-identical to the canonical replayable migration `20261203091000_cp_tt_ot_bootstrap_self_review_recovery.sql`. The canonical source is already registered in production.

The receipt migration `20261209000000` and client projection migration `20261209021002` are each registered exactly once. Direct read-only comparison confirms that both stored production SQL statements match their committed migration files byte-for-byte.

## Milestones and measurable acceptance

| Milestone | Execution                                                                                                        | Acceptance                                                                                                                                           |
| --------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1        | Add the exact-version compatibility marker for `20261203031632` and reconcile the manifest                       | Every production migration version has a corresponding file in the migration directory; manifest hashes validate                                     |
| M2        | Preserve the applied-only archive and keep `20261203091000` as the sole executable source for the historical SQL | Archive SHA-256 remains `33a277d31bf0488d14e93b54065bebd506b50a6c5147aeefb8dfa2c72f482cf5`; marker executes only `SELECT 1;`; no archived SQL replay |
| M3        | Compare the receipt and client projection migrations with the production ledger                                  | Each version has exactly one registration and exact stored-SQL/source equality                                                                       |
| M4        | Run the Supabase Preview integration check                                                                       | Supabase Preview check completes successfully against a disposable preview database                                                                  |
| M5        | Run disposable PostgreSQL and two independent authenticated GoTrue sessions                                      | Authenticated create, read, edit/update, stale-write rejection, receipt recovery and cross-session persistence pass                                  |
| M6        | Run Chromium responsive acceptance                                                                               | Four viewports, six native portal surfaces, two themes, no horizontal overflow or browser errors                                                     |
| M7        | Retain all evidence and close the increment                                                                      | M1–M6 verified, safe public-main merge, and production state unchanged                                                                               |

## M4 — Preview integration constraint

Automatic Supabase Preview branching is currently disabled. The existing Supabase Preview check is skipped on pull requests, and no preview database is created. Enabling preview branching or creating a new Supabase branch can incur compute charges and requires cost approval.

The Supabase production integration is configured to deploy from `main`. Six unrelated forward migrations are present in the repository but are not registered in the production ledger:

- `20261207130000` — FuelTrans role configuration
- `20261207140000` — TimeTracker workspace visibility
- `20261208000000` — TimeTracker stored late threshold
- `20261208010000` — TimeTracker overtime after shift
- `20261208020000` — TimeTracker overtime start
- `20261208030000` — TimeTracker 12-hour overtime maximum

These migrations are outside CP-INTRACOM-NATIVE-01B.4. A merge that resumes the production integration could apply them. The INTRACOM source-reconciliation pull request must therefore remain unmerged until the production deployment consequence is separately authorized or safely isolated. No production migration deployment is part of this increment.

## Production verification

Read-only checks on 2026-12-09 confirmed:

- 431 registered production migrations.
- Receipt migration `20261209000000`: one registration.
- Client projection migration `20261209021002`: one registration.
- Both receipt RPC functions are present.
- Zero production threads, replies or command receipts.
- 35 existing ordinary department grants and zero group grants.

No production DDL, migration repair, migration replay, or production test-data mutation was performed.

## Evidence and closure

The prior dedicated workflow `48212626417` passed PostgreSQL and real GoTrue/Chromium acceptance, including two-session create/read/update, lifecycle actions, ambiguous-commit recovery and the responsive matrix. The current candidate reruns are recorded in the associated GitHub Actions workflows.

M7 remains open until the Preview integration gate and safe mainline deployment disposition are resolved.
