# CP-TT-LATE-POLICY-01 — Late rules and late-aware automatic clock-out

All times are Philippine Time (Asia/Manila). A "9-hour shift" means 9 credited hours,
with 12:00–1:00 PM unpaid (existing TimeTracker policy), so 8:00 AM → 6:00 PM.

## Late time per employee

| Rule | Late after | Who |
|---|---|---|
| Standard | 8:00 AM | Default for everyone |
| Extended | 10:00 AM | Default for the **Sales and Marketing** department; can be set for anyone |
| Flexible | never late | Set per employee (complete late exemption) |

- **OT the day before:** an approved OT request dated the previous calendar day gives a
  Standard employee a 10:00 AM late time for that day.
- Late is measured to the minute: 8:00:59 is on time, 8:01 is late.

## Automatic clock-out

| Arrival | Automatic clock-out |
|---|---|
| On time (or Flexible) | After exactly 9 credited hours (7:30 → 5:30 PM, 9:45 → 7:45 PM) |
| Late | 6:00 PM the same day — late minutes are deducted from the 9 hours |
| Late at or after 6:00 PM | After 9 credited hours (6:00 PM has already passed) |

- Approved overtime still extends the cutoff exactly as before.
- Clocking out manually earlier is always possible; the 9-hour shift is then not completed.
- The rule is fixed when the session starts. Changing someone's rule applies to their next clock-in.

## Labels (Log, Reports, Overview, My Hours)

- **On time** — clocked in at or before the employee's late time.
- **Late** — clocked in after it (Extended and next-day-after-OT employees only after 10:00 AM).
- **Flexible** — employees with complete late exemption; never counted as late.

## Managing rules

TimeTracker → Employees → Directory: each employee shows their late rule under their
department. The clock button (System Admin / IT Administrator; HR may also use the API)
sets **Follow department**, **Standard**, **Extended** or **Flexible**. Changes are audited.

## One source of truth

- Department comes from `private.tt_employee_departments`, the same store Teams and
  TimeTracker already use. Changing a department in Teams or TimeTracker changes the
  default late rule immediately.
- Only an explicit per-employee override is stored (`private.tt_late_policies`).
  "Follow department" stores nothing.
- The employee's TimeTracker role still comes from Role Configuration; nothing is copied.

## Backend

Migration `supabase/migrations/20261207120000_cp_tt_late_policy_01.sql`:
- `private.tt_late_rule`, `private.tt_late_cutoff_minutes`, `private.tt_late_aware_threshold`.
- BEFORE trigger on `private.tt_auto_clockout_sessions` applies the rule whenever
  `threshold_at` or `clock_in_at` is written (Clock display, OT continuity).
- Patches the live scheduler `private.tt_process_auto_clockouts()` expression
  `tt_auto_clockout_threshold(v_clock_in)`; the migration stops if that baseline differs.
- RPCs: `timetracker_late_policy_snapshot(board)` and `timetracker_late_policy_set(board, user, rule|null)`.
- Existing open sessions are not changed.

Disposable verification: `sql/cp-tt-late-policy-01-test.sql`
(`.github/workflows/cp-tt-late-policy-01.yml`).

## Not changed

- OJT interns on the shared login keep their separate 9-hour auto clock-out and the
  standard 8:00 AM label.
- The OT ledger's OT start for late employees still begins after 9 credited hours.
- Historical sessions keep their recorded clock-out times; only labels use the new rules.
