# CP-TT-SHIFT-CAP-01 + CP-TT-AUTO-CLOCKOUT-ALL-ACCOUNTS-01: the 9-hour shift cap for everyone

## What happened (2026-12-27)

Lucky Ampalayohan clocked in at 07:47 (Standard rule, paid from 8:00 AM, shift end 6:00 PM). Her session was never closed at 6:00 PM. Her own Clock out press at 8:52 PM became the recorded clock-out, and the Log credited about 12 hours. Editing it back to 6:00 PM still showed 9:13, because the edit dropped the paid-from-8:00 credit.

## Policy check

| Rule | Status |
|---|---|
| Standard: paid from 6/7/8 AM, closed 10 hours later; late → 6:00 PM | Rules correct; **not enforced** for most accounts since 2026-12-27 |
| Next-day grace (≥ 9 h paid OT the previous day) | Rules correct |
| Extended / Flexible: 9 paid hours after clock-in | Rules correct |
| Change Shift: paid start + 10 hours, break in the 5th hour | Rules correct |
| Approved OT extends the cutoff (paid minutes) | Rules correct |
| Everyone clocks out for GPS; the press never extends the day | **Broken** |

**Cause 1, the main one: an account allowlist.** Migration `20261227160000_cp_tt_auto_clockout_account_allowlist` (PR #1864, merged 2026-12-27 17:39) restricted the automatic clock-out to three e-mail addresses. Every other session was cancelled with "Account is not enabled for automatic clock-out" and stayed open until the employee pressed Clock out. Lucky's session was the one open at that moment. From the next working day it would have affected everyone else too.

**Cause 2: no cap outside the scheduler.** The server's credit rule applied the paid start but never stopped at the shift end, so three paths credited every minute up to the recorded clock-out:

- the employee's own Clock out after the shift end (Angelo, Dec 17: 9:03; Mervin, Dec 14: 9:01);
- an HR / System Admin / IT Administrator edit of the times with automatic duration, which also lost the paid start (Lucky, Dec 27: 9:13; Lex, Dec 25);
- an admin clock-out of an active session.

## Fix

1. **`20261227210000_cp_tt_auto_clockout_all_accounts_restore.sql`:** removes the allowlist, which is the exact inverse of #1864. The worker is back to the shared eligibility check (active member with a TimeTracker role; the shared OJT login excluded). Sessions the allowlist cancelled that are still open are monitored again.
2. **`20261227210100_cp_tt_shift_cap_enforcement.sql`:** one cutoff for every write path: the session's stored shift end (`tt_auto_clockout_session_threshold`) plus approved paid OT (`tt_session_ot_cutoff`).
   - **Employee Clock out after the cutoff:** the log closes **at** the cutoff, exactly as the scheduler would have. The press time and GPS are stored as the actual clock-out (Log: "Actual 08:52 PM"), so the next clock-in is not blocked.
   - **Admin edit or admin clock-out with automatic duration:** stores the paid start → MIN(clock-out, cutoff) credit. A System Admin's explicit manual duration still wins. Edits that touch neither the times nor the duration keep the stored credit.
   - Not capped: the shared OJT login, and days with approved legacy time-range OT.
   - Existing logs are not rewritten.
3. **Edit form:** "Calculate from timestamps (shift policy)", with a note explaining the cap.

## Verified against production (read-only and rolled back, 2026-12-27)

- All 228 closed logs since Dec 10 were recalculated with the new rule:
  - 101 of the 110 automatically closed logs with a stored credit match exactly;
  - the other 9 are OT days from Dec 11–17 whose clock-out came from an older OT path. They are only recalculated if someone changes their times.
  - Today's logs all come out at 9:00, as do Angelo's (9:03) and Mervin's (9:01).
- End to end, in a transaction that was rolled back: 07:47 in, Clock out pressed at 8:52 PM →
  - clock-out recorded at 6:00 PM, closed automatically, credited 9:00;
  - session completed;
  - actual clock-out stored with GPS, nothing pending.
- An ordinary 5:10 PM clock-out is unchanged. Editing Lucky's clock-out gives 9:00; editing only the location leaves the credit untouched.
- The three patched functions compile against the live definitions; the worker anchor matches.

## Apply (Supabase SQL editor, in order, outside 6–9 PM)

1. Run `supabase/migrations/20261227210000_cp_tt_auto_clockout_all_accounts_restore.sql`.
2. Run `supabase/migrations/20261227210100_cp_tt_shift_cap_enforcement.sql`.
3. Record both versions in the migration ledger.
4. Check:

   ```sql
   SELECT to_regprocedure('private.tt_auto_clockout_account_allowed(uuid)') IS NULL AS allowlist_gone,
          strpos(pg_get_functiondef('public.timetracker_commit_attendance_raw_gps03(text,text,text,text,jsonb,text,jsonb)'::regprocedure),'tt_clock_out_policy_cap')>0 AS clock_out_capped;
   ```

   Both should be `true`.

Logs already credited past the cap stay as they are. HR can correct one by re-saving it with automatic duration, or with a list from the query in the PR.
