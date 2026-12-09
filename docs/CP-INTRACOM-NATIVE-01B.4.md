# CP-INTRACOM-NATIVE-01B.4 — Supabase Migration Source Compatibility and Native Persistence Acceptance

**Status:** M1–M3 and M5–M6 VERIFIED on the current candidate. M4 Preview integration and M7 formal closure remain open.
**Repository:** `wass-psti/APSYNTRACRM` (public)
**Mainline base:** `7985e5b1111faf7f4b7e13cc07a7f770ebf75c95`
**Current candidate:** `8d95adedb4e0419c758f99f93415a9ed529007ac`
**Production project:** Existing APSYNTRACRM Supabase project only.

## Objective

Reconcile exact production migration versions with the repository inventory, preserve applied-only source history without replay, verify receipt and client-projection migration checksums, and qualify authenticated INTRACOM persistence and responsive acceptance.

## Scope and invariants

- Keep the repository public.
- Preserve the exact applied-only archive and canonical replayable migration.
- Use a no-op compatibility marker for the duplicate historical version; never replay its archived SQL.
- Verify exact receipt and client projection checksums and single production registrations.
- Run authenticated create/read/update tests only against disposable PostgreSQL and GoTrue services.
- Preserve the existing INTRACOM native flag, 35 ordinary department grants, zero group grants, and existing RPC contracts.
- Do not create production discussion records or modify production data.
- Do not apply, replay, repair, or otherwise activate the receipt migration under this increment.
- Do not add gradient descent, model training, fine-tuning, parameter updates, or training dependencies.

## M1 — Historical migration source reconciliation

Read-only production inventory now returns 432 registered migration versions. The candidate repository contains 438 versioned files under `supabase/migrations/` after restoring one source mirror discovered during current-mainline reconciliation.

- Production versions without a matching migration file after this change: **0**.
- Local migration versions not yet registered in production: **6**, all outside this INTRACOM increment.
- Production migration `20261209051711` was registered after the previous 431-version inventory. Its exact 14,141-byte SQL source was present in `supabase/migration-candidates/project-leads-engineering-foundation.sql` but missing from the versioned migration directory. The new versioned mirror preserves the exact production-applied SQL; its SHA-256 is `d4671119abae94e8d6d609381b01817cbdf321a53fc6c67ce02c24a695a140f0`.
- The exact-version compatibility file for `20261203031632` contains only `SELECT 1;`.
- Its archived source remains in `supabase/applied-only/`; the canonical replayable source remains `20261203091000`.

The current-mainline manifest validator on workflow `48235768470` reported 222 recovered baseline and 216 forward migration files matching SHA-256, three applied-only archives matching SHA-256, three compatibility pairs, 438 unique versions, and one no-op compatibility marker. The workflow completed successfully with zero failed checks; Supabase Preview remained skipped.

## M2 — Applied-only archive preservation

The applied-only source for `20261203031632` remains 1,463 bytes with SHA-256 `33a277d31bf0488d14e93b54065bebd506b50a6c5147aeefb8dfa2c72f482cf5`. It remains byte-identical to canonical migration `20261203091000`.

The exact-version migration-directory file is a separate no-op marker with SHA-256 `94f6b2e3781d5fb0bfbfa78d6d58ee8738807e386e621b50e2e5a2d21dc127db`. The validator strips SQL comments and asserts that its complete executable content is exactly `SELECT 1;`. The archived SQL is not replayed.

## M3 — Receipt and projection migration verification

Both migrations are registered exactly once in the production migration ledger. Their stored SQL bytes and SHA-256 digests match the corresponding committed source manifest entries:

| Migration                                 | Bytes | SHA-256                                                            | Production registrations |
| ----------------------------------------- | ----: | ------------------------------------------------------------------ | -----------------------: |
| `20261209000000` receipt recovery         | 2,620 | `56204213bb8da8e5728d355785dc4951ecde0e06e318046d7424aa7cf7c6cdc3` |                        1 |
| `20261209021002` client detail projection | 8,380 | `83e304d5b2852eb11f80059c180499c45c5349dcc9ec681eea2d5392d2dd354e` |                        1 |

No migration was applied or replayed during these checks.

## M4 — Supabase Preview integration

The Supabase Preview check is currently **skipped** because automatic Preview branching is disabled. No Preview database was created.

The Supabase branch-cost estimate returned **US$0.01344 per hour** (approximately US$0.32256 per 24 hours while running). No billable Preview branch was created; explicit cost approval is required before creating one.

The production Supabase project is linked to this public GitHub repository. Six unrelated repository migrations are not yet registered in production:

- `20261207130000` — FuelTrans role configuration
- `20261207140000` — TimeTracker workspace visibility
- `20261208000000` — TimeTracker stored late threshold
- `20261208010000` — TimeTracker overtime after shift
- `20261208020000` — TimeTracker overtime start
- `20261208030000` — TimeTracker 12-hour overtime maximum

These six migrations are outside this INTRACOM scope. A mainline merge could cause the linked Supabase integration to attempt applying them. Do not merge this increment until that deployment consequence is isolated or separately authorized. No production migration deployment is part of this increment.

## M5 — Authenticated native persistence

Workflow `48234771632` passed against disposable PostgreSQL 17 and two independent GoTrue sessions, including the strengthened writer-session and second-session update read-back assertions. Evidence includes:

- Authenticated create, read, and update round-trip.
- Writer-session and second-session read-back after update.
- Idempotent request replay and conflicting-envelope rejection.
- Stale-write rejection and optimistic concurrency.
- Cross-session persistence, all 11 lifecycle actions, and durable receipt recovery.
- Ambiguous-commit recovery and same-session Refresh recovery.

The current follow-up strengthens the explicit writer-session and reader-session update assertions.

## M6 — Responsive and hosted acceptance

Workflow `48229333167` passed Chromium acceptance for four viewports, six INTRACOM surfaces, and light/dark themes, with no browser page errors or horizontal overflow. The run recorded `INTRACOM_M11_RESPONSIVE_ALL_PAGES_PASS`. The current-mainline frontend validation `48235768470` also completed successfully after the source-mirror update.

A separate read-only inspection of the hosted CRM confirmed that the IntraCom Portal loads under an authenticated session, reports a native CRM data connection, and renders the Discussion Feed. No production discussion was created.

## M7 — Formal closure

M7 remains open until M4 Preview compatibility is verified and the six unrelated pending production migrations are safely dispositioned. The repository remains public. No production DDL, migration repair, migration replay, or production test-data mutation was performed.
