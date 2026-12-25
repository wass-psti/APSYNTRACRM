# CP-TT-HOLIDAYS-01 — Philippine holiday indicators in Calendar, Log and Reports

Status 2026-12-25: PR open; **not merged, migration not applied**.
Migration: `supabase/migrations/20261225150000_cp_tt_holidays_01.sql`.

## Decisions (project owner, 2026-12-25)

- The holiday list is **kept by HR in the app** (not hard-coded). HR and System Admin can edit it.
  HR in the Cebu office keeps both the Cebu and the Makati (Manila) lists.
- A holiday is **national** (everyone) or **for one office** (Cebu Office or Makati Office).
- **Clock-in GPS decides the office.** An office holiday applies to an Office-Base Duty clock-in
  whose GPS fix is inside that office's geofence radius. Otherwise only national holidays apply.
  A per-employee base office can be added later as a fallback.
- **Indicators only.** Hours, OT and payroll are not changed.

## Types

| Type | Shown as |
|---|---|
| Regular holiday | red |
| Special non-working day | amber |
| Special working day | grey |

## Where it shows

- **Log:** a badge under the clock-in time; a Holiday card in the details (national, or e.g.
  "Local holiday · Cebu Office (from clock-in GPS)"); a Holiday column in the CSV export.
- **Reports:** a chip on the date; a **Worked on holidays** table with days per employee and
  type; the Holiday column in the export.
- **Calendar:** each day's holidays with their office; a Holidays table with type and place;
  **Manage holidays** (HR / System Admin) to add, change or delete, with a reason.

## Data

- `private.tt_holidays`: one entry per date and place per workspace.
- `private.tt_holiday_audit`: every seed, add, change and delete, with before, after, who and reason.
- Seeded with the 38 national holidays of Proclamations No. 1006 (2026) and No. 1427 (2027).
  HR adds the Eid'l Fitr and Eid'l Adha dates once proclaimed, plus any later proclamations
  and the local Cebu and Makati days.
- `timetracker_holidays_snapshot` returns the list and the office each clock-in matched,
  only on days with an office holiday. **Coordinates are never returned.**

Before the migration, the app keeps using the built-in national list, so nothing breaks.

## Rollout

1. Merge the PR. The Calendar, Log and Reports show national holidays from the built-in list.
2. Apply the migration by hand in the Supabase SQL editor (whole file, one transaction),
   outside ~6:00–9:00 PM. Expect the NOTICE `38 national holiday rows seeded`. Running it
   a second time refuses and changes nothing.
3. Record version `20261225150000`, name `cp_tt_holidays_01`, in the migration ledger.
4. HR: Calendar → Manage holidays. Add the local Cebu and Makati days and anything proclaimed after the seed.

Rollback: drop the three public functions. The app falls back to the built-in list.

## Tests

- `frontend/tests/time-tracker-holidays.test.mjs` (8).
- `sql/tests/cp-tt-holidays-01-disposable.sql` on PostgreSQL 16: seed, HR-only edits,
  duplicates, field sites refused, GPS office matching (Cebu, Makati, home, outside radius,
  other day, no GPS), audit for update and delete, no coordinates returned, re-run refused.
