# CP-TT-OT-OVERNIGHT-01B.2 — Production Activation and Certification

Status: Production migration applied; source manifest and production replay baselines reconciled. Full replay and actual-account acceptance are pending.

## Production target

- Repository: `wass-psti/APSYNTRACRM` (public; default branch `main`)
- Supabase project: `jtlusodorfnyzgyuewkz`
- PostgreSQL: 17.6.1.165
- Migration: `20261203120000_cp_tt_ot_overnight_01b_multiple_intervals`
- Canonical source: `supabase/migrations/20261203120000_cp_tt_ot_overnight_01b_multiple_intervals.sql`
- Source SHA-256: `83af4527631533d835bc2ba242f9ea4319da98c388cb7f44b40da74d7711bd48`
- Source bytes: 10,090

## Preflight

Immediately before application, production contained 57 total OT requests and 51 active requests. The exact migration preflight conditions returned zero active timestamp overlaps and zero ambiguous duration-only same-date pairs. All five expected function-definition patch anchors were present. The target migration version and migration name were absent from the production ledger.

## Applied schema

The certified SQL was applied to production. The Supabase migration API initially assigned a server-UTC timestamp; the migration-history row was then atomically re-keyed to the canonical file version, preserving the original statements and metadata. The final production ledger contains 391 migrations and ends at `20261203120000`.

Verified database objects:
- Removed `tt_ot_duration_live_day` and `tt_ot_manual_duration_live_day`.
- Added `tt_ot_active_employee_interval_lookup`.
- Added `private.tt_ot_interval_conflicts(...)`.
- Patched the existing employee/admin interval submission, legacy submission and decision-edit routines.
- Existing OT row counts remained 57 total / 51 active.

## Production schema parity baseline

The production catalog fingerprint and full object-identity inventory were recaptured using the current M45 replay SQL definitions. The exact object delta against the prior certified baseline is:
- Removed: two employee/day unique indexes.
- Added: one interval lookup index and one private conflict helper.
- Changed: five existing OT routines.
- No other application-schema object additions, removals or definition changes.

The live inventory contains 6159 objects. The fingerprint records 67 category/schema groups and zero application dependencies on excluded environment-only extensions. The optional INTRACOM schema was absent at capture time.

## Source manifest

The exact migration is registered as a forward migration in `supabase/migration-source-manifest.json`, and the canonical source file is placed in `supabase/migrations/`. The original pending source remains in place for the existing signed OT acceptance workflow.

The production ledger and M45 schema/object snapshots are reconciled to the same live production migration set and catalog state.

## Scope preservation

No employee records, overtime request rows, roles, role assignments, workspace memberships, approval assignments or approval policies were rewritten. The migration introduces no new overtime subsystem. No model training, gradient descent, backpropagation, fine-tuning or parameter-update process was introduced or executed.

## Remaining acceptance

- Full M45-to-current PostgreSQL 17 replay against the updated production fingerprint and migration ledger.
- Coordinated main-branch deployment and hosted asset verification.
- Actual System Admin and employee-session filing, approval, rejected-correction, withdrawal and persistence acceptance.
- Desktop/mobile production acceptance.


## Actual-account client receipt correction

Production administrator filing exposed a timestamp-format compatibility defect after the database successfully persisted the request. PostgreSQL/PostgREST returned equivalent UTC timestamp strings without the JavaScript ISO millisecond suffix. The manual filing client previously compared these strings directly, incorrectly rejecting a valid receipt after the write. The client now compares parsed instants, matching the existing employee filing path. A regression test covers equivalent `+00:00` and `.000Z` encodings. No RPC contract, database schema, role or approval policy changed.
