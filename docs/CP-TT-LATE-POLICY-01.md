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

## Regular shift end, OT start and automatic clock-out (LATE-POLICY-04)

**Work duration = regular part (9h, or 9h − late time) + approved OT.**

| Rule / arrival | Regular shift ends | OT starts |
|---|---|---|
| Standard, on time | 9 credited hours | **6:00 PM**, or when the 9 hours end if later. Time between the 9 hours and 6:00 PM is an unpaid break |
| Standard, late (after 8:00) | 6:00 PM (late minutes deducted) | 6:00 PM |
| 10 AM rule (Extended / OT yesterday), on time | 9 credited hours | Right after the 9 hours |
| 10 AM rule, late (after 10:00) | 8:00 PM (late minutes deducted from 10:00) | 8:00 PM |
| Flexible | 9 credited hours | Right after the 9 hours |
| Arriving at/after the shift end (6 / 8 PM) | 9 credited hours | Right after |

Automatic clock-out = OT start + approved OT minutes (regular shift end without OT). The
recorded clock-out is the real time; when OT starts after a break, the record stores
`creditedMsOverride` so Work Duration shows 9h + OT (Log, History, Overview, board).

| Case | Clock-in | OT | Clock-out | Worked |
|---|---|---|---|---|
| Standard | 7:30 | – | 5:30 PM | 9:00 |
| Standard (break 5:30–6:00) | 7:30 | 60 | 7:00 PM | 10:00 |
| Standard, late | 8:24:39 | 60 | 7:00 PM | 9:35 |
| Standard, late | 8:24:39 | – | 6:00 PM | 8:35 |
| OT yesterday | 9:30 | 60 | 8:30 PM | 10:00 |
| OT yesterday, late | 10:30 | 60 | 9:00 PM | 9:30 |
| Extended, late | 10:30 | – | 8:00 PM | 8:30 |
| Flexible | 7:00 | 60 | 6:00 PM | 10:00 |

- Sales and Marketing (Extended) and Flexible employees may file OT.
- Clocking out manually earlier is always possible; the 9-hour shift is then not completed.
- The rule is fixed when the session starts (the session's stored threshold is
  authoritative). Changing someone's rule applies to their next clock-in.
- Revoking OT after an automatic OT clock-out restores the regular shift end and removes
  the duration override.
- Known limitations: OT approved *after* clock-out still extends continuously from the
  actual clock-out (no 6:00 PM floor); the Log's "– OT" tag appears only above 9 hours.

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

Follow-up migrations (apply in order):
- `20261208000000_cp_tt_late_policy_02_stored_threshold.sql` — the scheduler uses the
  session's stored threshold (`tt_auto_clockout_session_threshold`). Fixes the 2026-12-07
  incident: sessions enrolled before LATE-POLICY-01 kept 9-hour thresholds, the scheduler
  recomputed 6:00 PM, and its completion update violated `tt_auto_clockout_sessions_check1`
  → rollback → `ERROR`, so late employees were never clocked out. Repairs open sessions.
- `20261208010000_cp_tt_late_policy_03_ot_after_shift.sql` — OT added to the session's own
  shift (late minutes stay deducted); OT ledger and completed-OT credit follow.
- `20261208020000_cp_tt_late_policy_04_ot_start.sql` — late shift end = late time + 10h
  (6:00 / 8:00 PM); `tt_ot_start` (6:00 PM floor for Standard only); `tt_session_ot_cutoff`
  in the scheduler; the ledger writes `creditedMsOverride` after a break; the board
  projection honours it.

## Not changed

- OJT interns on the shared login keep their separate 9-hour auto clock-out and the
  standard 8:00 AM label.
- Historical sessions keep their recorded clock-out times; only labels use the new rules.
