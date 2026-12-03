# CP-TT-OT-NO-CUTOFF-01 and CP-TT-HR-ATTENDANCE-01

TimeTracker overtime that always reaches the attendance log, and System Admin / HR
attendance logging and correction.

## 1. Filing for OT

| Situation | Result |
| --- | --- |
| Filing time | No shift-end cutoff. Employees may file before, during or after the shift, for the past 30 days through the next 7 days. |
| Approved, log **active** | The request is bound to the log. The server auto clock-out moves from 9 credited hours to 9 hours + approved OT (07:00 clock-in + 3h OT → 20:00 instead of 17:00). |
| Approved, log **completed** | The OT is added to the log. A log closed by the 9-hour auto clock-out whose extended end is still ahead is reopened and closed by the scheduler at the extended end; otherwise the clock-out moves to the extended end. |
| Two logs on the same date | The active log is used; otherwise the latest one. |
| Rejected | Nothing is added; the 9-hour auto clock-out stays. |
| Rejected after approval, log completed | The OT is deducted (the exact pre-approval clock-out is restored when untouched since). |
| Rejected after approval, log active | The auto clock-out returns to the 9-hour mark. |

Adjustments are recorded on the attendance record (`overtimeAdjustments`), in the
private attendance audit and in the OT audit, and the Board projection is updated.
The Log labels such sessions “… + approved overtime”.

Migration: `supabase/migrations/20261203130000_cp_tt_ot_no_cutoff_attendance_sync.sql`.

## 2. System Admin / HR attendance logs

- HR joins System Admin on **Log › Add Log**.
- Today: *Active* clocks the employee in now (it appears on their Clock and is closed by the auto clock-out), or *Completed* records a shift that has already ended.
- Past dates: completed logs (standard 9 credited hours or an actual clock-out).
- The employee’s Clock is synchronized: while a log recorded for them by HR/System Admin exists for today, their own Clock In is disabled and refused by the server (`TT_ADMIN_ATTENDANCE_EXISTS`).

## 3. Time correction / log editing

- HR: **Correct log** edits the location, time-in and time-out of one log; **Manual clock-out** closes an active session. Delete, bulk edits, reassignment, GPS and duration overrides remain System Admin only.
- Correcting the time of a completed log no longer requires a new GPS fix; the original clock-out evidence is kept and the edit is stamped `timeCorrectedAt` / `timeCorrectedBy`.

Migration: `supabase/migrations/20261203140000_cp_tt_hr_attendance_admin_and_corrections.sql`.

Both migrations patch existing functions with exact-anchor drift checks and roll back entirely if production source differs.

## Follow-up: CP-TT-OT-NO-CUTOFF-02 (administrative OT)

OT filed by a System Admin for an employee (**Overtime › + File Overtime**, “Administrative entry”) follows the same no-cutoff rule: any past date, today, or up to 7 days ahead. Once approved, the hours are added to the employee’s log for that date; an active log is clocked out automatically at 9 hours + approved OT, and rejection after approval caps it at 9 hours again.

Migration: `supabase/migrations/20261203150000_cp_tt_admin_ot_no_cutoff.sql` (requires `20261203130000`).

## Follow-up: CP-TT-OT-EXACT-01 (exact minutes, edit and delete)

- **Exact duration:** OT is entered as Hours (0–8) + Minutes (0–59): any whole number of minutes from 1 minute to 8 h 00 m, for employee and administrative requests.
- **Edit (reason + duration):** the filer while the request is pending; System Admin / HR at any stage. Changing the duration of an approved request removes the previous overtime from the attendance log and applies the new one (active sessions re-evaluate the auto clock-out).
- **Delete:** System Admin / HR at any stage. Deleting an approved request removes its overtime from the log. The request is kept as *Withdrawn* with a `deleted` audit event.
- The decision button is now labelled **Change decision**; **Edit** opens the request editor.

Migration: `supabase/migrations/20261203160000_cp_tt_ot_edit_delete_exact_minutes.sql` (requires `20261203130000` and `20261203150000`).

## Follow-up: CP-TT-OT-INTERNS-NOTIFY-01 (interns, HR filing, no-log flag, bell)

- **OT employee picker** (System Admin **and HR**): the live TimeTracker directory plus active interns from the OJT roster, labelled “(OJT)”.
- **Intern OT by date:** `timetracker_ojt_file_ot_admin` links the intern’s log for that date when one exists (active first). Without a log, the request is still filed.
- **No log found:** OT rows for employees and interns without an attendance log on that date show a “No log found” badge and can still be approved or rejected. If a log appears later for that date, approved OT applies to its automatic clock-out.
- Intern OT uses the exact-minute rule (1 minute to 8 hours).
- **Employees page:** the “Recent intern attendance” list is removed (use Log).
- **Bell:** `timetracker_notifications` shows pending OT (employees and interns) to HR and System Admin, and pending leave requests to HR only. Badge count, list, and clicking an item opens OT or Leave Manager. Refreshes on load, on opening the bell, after TimeTracker reloads and every minute.
- **GPS tab:** clicking now works for HR / System Admin / Supervisor (it was ignored for anyone but Supervisors and bootstrap admins). It is a read-only evidence map; clock-in GPS capture is separate and unchanged.

Migration: `supabase/migrations/20261203170000_cp_tt_ot_interns_hr_notifications.sql` (requires `20261203160000`).

## Follow-up: intern OT edit / delete (CP-TT-OJT-OT-EDIT-DELETE-01)

Migration `20261203180000_cp_tt_ojt_ot_edit_delete.sql` (requires 20261203170000):

- `timetracker_ojt_edit_ot(board, request, expected_status, minutes, reason)`:
  System Admin / HR (and platform admin / bootstrap) edit an intern request's
  reason and exact duration (1 min–8 h) at any stage. Editing an approved
  request recalculates the linked session's automatic clock-out.
- `timetracker_ojt_delete_ot(board, request, expected_status)`: the same roles
  delete an intern request at any stage. Deleting an approved request returns
  an automatically closed or still-open session to the 9-hour clock-out.
  Manual clock-outs are never moved. Both actions are audited.
- Intern OT rows now carry `canEditRequest` / `canDeleteRequest` for
  reviewers, so the OT table shows the pencil and trash actions. The client
  routes `ojt:` ids to these RPCs.
- Disposable PostgreSQL acceptance: `sql/tests/ojt-ot-edit-delete.sql`, run by
  `scripts/test-ojt-attendance-parity.mjs`.

## Follow-up: UI polish (CP-TT-UI-POLISH-01)

- Every signed TimeTracker page except Clock renders one centered page title
  (`.tt-page-title`) in Montserrat, in the Clock greeting colour (#2b2170;
  #d7d0ff in dark theme): Overview, Employees, Attendance Log, Overtime,
  Leave Manager, Reports, Calendar, My Hours, Monitor (and Team / GPS).
  Each view's own title text is hidden under `[data-tt-page-titled]`;
  descriptions and actions stay. Clock is unchanged.
- OT table actions are 30px icon buttons: check = approve, X = reject,
  pencil = edit, circular arrows = change decision, trash = delete/remove.
  Each keeps its `data-action`, a tooltip and an `aria-label` naming the
  employee; the text label stays in a visually hidden span.
- Leave Manager request rows use the same compact icons (approve, reject,
  cancel, view).
