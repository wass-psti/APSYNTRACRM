# CP-TT-OT-OVERNIGHT-01B.2 — Production Activation and Certification

Status: Production migration applied; exact-main M45 replay, hosted deployment, signed OT acceptance and production administrator UI acceptance passed. A live production employee-session acceptance remains the final account-level check.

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
- Existing OT row counts immediately after migration remained 57 total / 51 active.

## Production schema parity baseline

The production catalog fingerprint and full object-identity inventory were recaptured using the current M45 replay SQL definitions. The exact object delta against the prior certified baseline is:
- Removed: two employee/day unique indexes.
- Added: one interval lookup index and one private conflict helper.
- Changed: five existing OT routines.
- No other application-schema object additions, removals or definition changes.

The live inventory contains 6,159 objects. The fingerprint records 67 category/schema groups and zero application dependencies on excluded environment-only extensions. The optional INTRACOM schema was absent at capture time.

## Source manifest

The exact migration is registered as a forward migration in `supabase/migration-source-manifest.json`, and the canonical source file is placed in `supabase/migrations/`. The original pending source remains in place for the existing signed OT acceptance workflow.

The production ledger and M45 schema/object snapshots are reconciled to the same live production migration set and catalog state.

## Scope preservation

No employee records, roles, role assignments, workspace memberships, approval assignments or approval policies were rewritten. The migration introduces no new overtime subsystem. No model training, gradient descent, backpropagation, fine-tuning or parameter-update process was introduced or executed.

## Actual-account client receipt correction

Production administrator filing exposed a timestamp-format compatibility defect after the database successfully persisted the request. PostgreSQL/PostgREST returned equivalent UTC timestamp strings without the JavaScript ISO millisecond suffix. The manual filing client previously compared these strings directly, incorrectly rejecting a valid receipt after the write. The client now compares parsed instants, matching the existing employee filing path. A regression test covers equivalent `+00:00` and `.000Z` encodings. No RPC contract, database schema, role or approval policy changed.

## Exact-main replay certification

The M45-to-current replay was rerun against commit `da0489740cae1b977153f13edfa7bcb9c2804043`:

- Workflow run: `47053870988`
- PostgreSQL: 17.11
- Supabase CLI: 2.121.0
- 391 production migration-ledger versions; 390 replayable production migrations; 19 disposable historical fixtures.
- 410 replayed ledger versions including the M45 baseline.
- Latest production migration: `20261203120000`.
- All nine application schemas matched.
- Production and replay object inventories: 6,159 each.
- Missing, extra, changed and duplicate identities: zero.
- Fingerprint differences: zero.
- Production object inventory SHA-256: `670a6e68af2a3065d744986a020a23594492765935168eee73f4e16afc4acbdd`.
- Replay object inventory SHA-256: `07e96388267a5945fe674de62fcbeb7abccb7a99fe2ecdd85da44445504ef991`.
- Artifact ZIP SHA-256: `da9fe662de18abfb0c02b9bffec604d7d4cbca48613b899c75bf680b18a97a58`.

The replay artifact reports exact schema-fingerprint and object-identity parity. It also confirms that the production database was not modified, production rows were not exported, and no production credentials or secrets were used.

## Hosted release certification

The frontend validation and production deployment completed successfully against commit `da0489740cae1b977153f13edfa7bcb9c2804043`:

- Workflow run: `47044507515`
- Cloudflare Worker: `apsyntracrm`
- Deployed Worker version: `a443b60d-4169-4c99-aed8-778ae9dda7ab`
- Hosted production root and application assets matched the validated commit byte-for-byte.
- Hosted verification passed; rollback was not required.

## Signed OT acceptance

The signed OT workflow completed successfully on the same commit:

- Workflow run: `47046505485`
- 108 signed GoTrue, HTTP and SQL checks passed.
- 68 focused frontend OT tests passed; zero failed.
- Employee and administrator overnight interval submissions passed in signed GoTrue and Chromium acceptance.
- Same-date and cross-date overlap rejection passed.
- Reapproval overlap protection and concurrent overlap serialization passed.
- Adjacent intervals, approved blocking, adjacent-date overnight blocking, rejected/withdrawn release and duration-only compatibility passed.
- Approval, rejection, correction, withdrawal, audit and persistence checks passed.
- Both PostgreSQL 17 migration-order permutations passed: Manual Attendance first and OT first.

## Production administrator and responsive UI acceptance

The authenticated production administrator filed manual intervals for the Test Employee Account through the production OT UI. The database and immutable audit history confirmed the persisted Manila-time intervals:

- December 3, 2026, 00:00–01:00.
- December 3, 2026, 01:00–02:00.
- December 2, 2026, 23:00–December 3, 00:00.
- An additional December 2, 23:00–December 3, 01:00 QA interval was used for lifecycle testing.

The adjacent intervals and midnight boundary were accepted as separate requests. The production UI also exercised approval, rejection, decision correction and withdrawal. The timestamp receipt correction was verified against the live database response.

The four QA requests remain as auditable production test records: three Rejected and one Withdrawn; none is active. Production now contains 61 total OT requests and 51 active requests. The active count is unchanged from the 51-request preflight baseline. A read-only overlap check of active timestamp intervals returned zero overlapping pairs. The QA rows were not deleted or silently rewritten.

Responsive production UI checks passed at 1,440px desktop and 420px, 390px and 360px mobile widths. Both administrative and employee filing forms fit within the viewport in light and dark appearance checks; no horizontal document overflow was observed.

## Remaining acceptance

- Complete one live production employee-session filing and persistence check using an already authenticated employee session. The signed employee workflow has passed in the isolated GoTrue/PostgreSQL/Chromium acceptance environment; the current production desktop environment does not expose an authenticated employee session. No employee credentials were collected or substituted.

## CP-TT-OT-OVERNIGHT-01B.3 — Live employee-session acceptance attempt

On December 3, 2026, the available desktop browser environments were inspected without changing authentication state:

- Chromium: one APSYNTRA CRM tab, authenticated as the existing administrator.
- Brave: one APSYNTRA CRM tab, authenticated as the same administrator.
- No additional production CRM employee tab or already-authenticated employee browser session was present in either browser.
- The administrator OT queue and the previously retained four QA requests were visible. No employee filing was attempted from the administrator session.
- No account was signed out, no authentication token or password was read, no employee account was impersonated, and no new employee login was created.
- No production OT request rows or application code were changed during this acceptance attempt.

**Disposition:** CP-TT-OT-OVERNIGHT-01B.3 remains pending solely on access to an already-authenticated production employee browser session. Once that session is open, perform the employee filing, verify the original Manila OT date, refresh and confirm persistence, then cross-check the same request in the administrator queue and employee history. The repository remains public and no repository visibility settings were changed.
