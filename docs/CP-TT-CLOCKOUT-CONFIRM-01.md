# CP-TT-CLOCKOUT-CONFIRM-01 — Employees must still clock out after an automatic clock-out

Status 2026-12-17: PR #1680 open; **not merged, migration not applied to production**.
Blocking the next clock-in until the employee clocks out: DECIDED 2026-12-17 with the project owner.
Migration: `supabase/migrations/20261217210000_cp_tt_clockout_confirm_01.sql`.

## Policy

1. The shift still closes by itself at the shift end, or at the end of approved OT. Excess time
   is still not paid. Recorded clock-out, credited hours, OT, reports and payroll do not change.
2. The employee must still press **Clock out**. That stores the actual time (server clock) and
   the actual location (fresh GPS) as separate evidence.
3. Until they do, they **cannot start a new session**. Server-enforced.
4. If HR or a System Admin corrects that log's clock-out, the employee is released.

| Situation | Result |
|---|---|
| Clocks out before the shift end | Unchanged: normal clock-out |
| Presses End session seconds after the automatic closure | The same press is kept as the actual clock-out |
| Clocks out late, same day | Log keeps 6:00 PM; details show e.g. "Dec 17, 07:42 PM, 1h 42m after" + GPS |
| Forgets and opens the app next morning | Must clock out first. Marked "Clocked out later": that GPS is where they are *then*, not where the shift ended |
| OT approved later and the session reopens, then closes again | A new clock-out is needed |
| OT approved later, only the recorded time moves | The earlier clock-out still counts |
| Outside an approved site | Allowed. Clock-out is never geofenced |
| Location blocked or unavailable | Not recorded; the employee is told how to fix it. HR can correct the clock-out to release them |

Not covered: the shared OJT login, and logs closed before the migration is applied.

## Where it shows

- **Clock:** "You still need to clock out" with one button. During a shift, a reminder to clock out.
- **Log row:** under Clock Out, `Actual 07:42 PM` (green), `Actual Dec 18` (amber, later day) or
  `No clock-out yet` (amber). **Details:** "Actual clock-out" card, Activity entry, GPS and map.
- **CSV export:** new last column, "Actual Clock Out".

## Rollout (order matters)

1. Tell staff first.
2. Merge the frontend. Without the migration nothing changes for anyone.
3. Apply the migration by hand in the Supabase SQL editor (whole file, one transaction), outside
   ~6:00–9:00 PM. It applies from that moment; older logs are never asked about. Applying it
   before the frontend is live would block clock-ins without showing the Clock out button.
   A second run refuses and changes nothing.
4. Record version `20261217210000`, name `cp_tt_clockout_confirm_01`, in the migration ledger.
5. Check: `SELECT * FROM private.tt_clockout_confirm_policy;` gives one row, `enabled = true`.

**Off switch** (keeps all evidence): `UPDATE private.tt_clockout_confirm_policy SET enabled=false;`

## Tests

- `scripts/cp-tt-clockout-confirm-01-disposable.sh` (PostgreSQL 16, throwaway cluster).
- `frontend/tests/time-tracker-clockout-confirm.test.mjs` and `cp-tt-clockout-confirm-react.test.mjs`.

Outstanding: one real automatic closure and clock-out in production by a real employee.
