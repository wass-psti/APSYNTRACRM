# CP-TT-FIELD-LOCATION-01 and CP-TT-LOG-LEAVE-01

Decided with the product owner on 2026-12-23. Two changes to TimeTracker that
ship together in one pull request.

---

## 1. CP-TT-LOG-LEAVE-01 — approved leave appears in the Log

### What changes

Approved leave now shows in **Log** as well as **Reports**. One leave day is one
read-only row:

| Column | Leave row |
|---|---|
| Clock In | `—` |
| Employee | name and date, as usual |
| Working Location | `Leave` |
| Department | the employee's department |
| Arrival | `—` |
| Clock Out | `—` |
| Regular | `09:00:00` paid · `00:00:00` approved without pay |
| OT | `00:00:00` — leave never earns overtime |
| Total | same as Regular |
| Status | the leave type, e.g. `Vacation Leave · Paid` |

### Decisions

| Topic | Decision |
|---|---|
| Which leave shows | **Approved only.** `Approved` and `Approved Without Pay`. Pending, Rejected and Cancelled never appear, in Log or Reports. |
| Hours | A paid approved day counts **9 regular hours**; `Approved Without Pay` counts **0** and is still listed, so HR can see the absence was authorised. |
| Weekends | **Monday to Friday only**, matching the leave request's own working-day count. A Saturday or Sunday inside a leave range produces no row and no hours. |
| Public holidays | There is no holiday calendar in TimeTracker, so a holiday inside a leave range counts as an ordinary 9-hour leave day. Future work. |
| Leave type | Shown in both Log and Reports, with `· Paid` or `· Unpaid`. |
| A leave day with a clock-in | Both rows show. The leave row is flagged `clocked in — HR review` and counts **0** hours, so the day is never paid twice. Unchanged from Reports. |
| Read-only | A leave row has no checkbox and no detail dialog. It cannot be selected, edited, deleted or clocked out. Leave is changed in Leave Manager only. |
| Counts | Counted in **All sessions** and in the credited-hours total. Never in **Active** or **Completed**. A new **On leave** status filter isolates them. |
| Export | Included in the Log's CSV, naming the type and its hours. |
| Attendance records | Leave **never** creates or edits an attendance record. The rows are a projection of the signed Leave Manager snapshot, computed when the page renders. |

### How it works

`frontend/apps/TimeTracker/time-tracker-report-leave.js` already projected
approved leave for Reports (CP-TT-REPORTS-LEAVE-41). `timeTrackerLogLeaveRows`
reuses that exact projection and shapes it for the Log, so the two screens can
never disagree. `timeTrackerLogRowsWithLeave(snapshot, leave)` is what the Log
**displays**; `timeTrackerLogRowsForSnapshot(snapshot)` is still what every
mutation, selection and detail lookup reads, which is why a leave row cannot be
acted on even by a crafted request.

The Leave Manager snapshot (`timetracker_lrm_snapshot`) is already readable
workspace-wide (CP-TT-VISIBILITY-01), so showing the leave type in the Log
exposes nothing that employees could not already see.

**No database change.** This half of the work is frontend only and goes live
with the Cloudflare deploy.

---

## 2. CP-TT-FIELD-LOCATION-01 — field work must name the place

### What changes

An employee clocking in with a field work location must now type where they will
actually be working, the same way `Offsite (Home)` requires a work plan:

- `Local Field Works`
- `Out of Town Assignment`
- `International Field Assignments`

The field is labelled **Specific Field Works Location**, e.g.
*"Shangri-La Mactan, Cebu"*.

### Decisions

| Topic | Decision |
|---|---|
| Storage | The existing signed `clockIn.workNote`. **No new column**, no new grant, no new table. Only the label, placeholder and validation text change by location. |
| GPS | The typed place is **not** matched against the GPS fix. People name where they are going before they travel. |
| Geofence | **Unchanged.** Where CP-TT-GEOFENCE-01 pins an employee to a field site (Shangri-La, for instance), that radius check still decides whether clock-in is allowed. The new field is descriptive only. |
| Exemptions | None. The two accounts exempt from the Offsite (Home) work plan must still name the place for field work. |
| Who must fill it | Employees, OJT interns, and HR / System Admin manual entries (both today's and past-dated). |
| Office-Base Duty | Unchanged — no note. |
| Offsite (Home) | Unchanged — work plan, with its two account exemptions. |
| Existing logs | **Not backfilled.** A past field log simply has no place recorded. HR can add one through the existing signed note correction (CP-TT-LOG-03). |
| Corrections | HR and System Admin correct the place the same way they correct an offsite note; every change is kept in the log's Activity history. |

### Enforcement

The rule is defined once, in `frontend/time-tracker-offsite-note.js`
(`timeTrackerWorkNoteRule`), and mirrored in the database by
`private.tt_requires_field_location`. Four signed clock-in paths enforce it, so
no client can skip it:

| Path | Function |
|---|---|
| Employee | `public.timetracker_attendance_commit_v2` |
| HR / Admin, today | `public.timetracker_attendance_admin_create` |
| HR / Admin, past date | `public.timetracker_attendance_admin_create_historical` |
| OJT intern | `public.timetracker_ojt_commit` |

---

## Shipping order

**The frontend can ship first and works on its own.** The place is carried by
the existing `p_work_note` parameter, which the production database already
accepts and stores, so merging this PR gives the complete feature to users.

The migration adds the server-side guarantee that the place cannot be omitted by
a stale tab or a hand-made request. Apply it when convenient; nothing breaks
before or after.

### Applying the migration

`supabase/migrations/20261223080000_cp_tt_field_location_note.sql`, applied by
hand in the Supabase SQL Editor on project `jtlusodorfnyzgyuewkz`.

1. Back up / confirm PITR. Avoid the auto clock-out window (~6:00–8:00 PM
   Asia/Manila) and avoid the morning clock-in rush.
2. Paste the file whole into a new, empty query and run it. It is one
   transaction and rolls back as a whole.
3. **Read the NOTICEs.** Expect four:
   ```
   CP-TT-FIELD-LOCATION-01: employee clock-in patched.
   CP-TT-FIELD-LOCATION-01: public.timetracker_attendance_admin_create patched.
   CP-TT-FIELD-LOCATION-01: public.timetracker_attendance_admin_create_historical patched.
   CP-TT-FIELD-LOCATION-01: OJT clock-in patched.
   ```
   `already patched; left as is` means that path was done by an earlier run —
   the migration is safe to re-run. An `anchor drift` error means a function no
   longer matches its expected shape: nothing was changed, and it needs a
   developer.
4. Verify:
   ```sql
   SELECT private.tt_requires_field_location('Local Field Works')        AS field_true,
          private.tt_requires_field_location('Office-Base Duty')         AS office_false,
          pg_catalog.strpos(pg_catalog.pg_get_functiondef(
            'public.timetracker_attendance_commit_v2(uuid,text,text,text,text,jsonb,text)'::regprocedure),
            'tt_requires_field_location') > 0                            AS employee_patched;
   ```
   Expect `t, f, t`.
5. Spot-check in the app: clock in with `Local Field Works` and an empty place —
   it is refused. With a place — it is accepted and the place shows on the log.

### Rollback

```sql
BEGIN;
CREATE OR REPLACE FUNCTION private.tt_requires_field_location(p_location text)
 RETURNS boolean LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $f$ SELECT false $f$;
COMMIT;
```

Every patched function keeps calling it and the rule simply stops applying. No
function needs reverting and no attendance record is touched.

---

## Tests

- `frontend/tests/cp-tt-field-location-and-log-leave.test.mjs` — the note rule
  for all five work locations and both exemptions, manual-entry validation, the
  leave projection (approved only, Mon–Fri, 9h / 0h, the clocked-in conflict),
  the Log merge, filters, counts, credited total and CSV, and that Reports and
  the Log project identical leave.
- `sql/tests/cp-tt-field-location-01-disposable-setup.sql` and
  `-disposable-acceptance.sql` — 19 checks on PostgreSQL 16 against stand-ins
  carrying the production anchor lines: each field location refused empty and
  whitespace-only, accepted with a place, Office-Base Duty and Offsite (Home)
  unchanged with their own message, clock-out never blocked, and all four
  clock-in paths. The migration was also confirmed safe to re-run.

**Outstanding:** a run against the full TimeTracker schema with real signed
sessions, and one real field clock-in on a phone.

## Not changed

Geofence enforcement, OT approval and paid-OT policy, the late policy and shift
rules, auto clock-out, attendance corrections and the audit ledger, Leave
Manager approval, and the Offsite (Home) work plan with its two exemptions.

---

# CP-TT-FIELD-LOCATION-02 — the place is shown in the log details

Follow-up to CP-TT-FIELD-LOCATION-01, 2026-12-23.

CP-TT-FIELD-LOCATION-01 made employees name the place for field work and
labelled it on the legacy Log surfaces, but the **React log detail panel**
(`TimeTrackerLogDetails.js`) still decided whether to show the note by testing
`row.location === "Offsite (Home)"`. A field-work log therefore recorded a place
that was never shown in its details.

The place now appears in the log details exactly the way the Offsite (Home) work
plan does — in the detail modal as its own card, and in the inline expanded
audit details as a line under the fields.

## One rule for every surface

`timeTrackerLogNoteView(row)` in `frontend/time-tracker-log.js` decides, from
the record's work location, what the stored note is and how it is headed:

| Work location | Card heading | Inline label |
|---|---|---|
| Local Field Works, Out of Town Assignment, International Field Assignments | `Specific Field Works Location` | `Specific Field Works Location` |
| Offsite (Home) | `Offsite work note` | `Offsite Work Note` |
| Office-Base Duty | no note shown | no note shown |

Every surface that shows or edits the note reads it, so they cannot drift apart
again:

- the legacy detail card and inline detail (`time-tracker-log.js`)
- the React detail modal and inline detail (`TimeTrackerLogDetails.js`)
- the HR / System Admin note correction section and the OJT editor
  (`TimeTrackerLogCorrectionEditors.js`)
- the React manual-entry dialog (`TimeTrackerLogAdminDialogs.js`), which now
  also requires the note for field work, matching the legacy dialog

The read-only disclaimer names the note it is talking about rather than always
saying "Offsite note".

### Preserved

- **Offsite (Home) wording is unchanged** everywhere, including the capitalised
  inline `Offsite Work Note`.
- A note left on a record whose location later changed still shows, through the
  existing `noteHistory` case.
- A field log recorded before CP-TT-FIELD-LOCATION-01 simply has no place yet
  and shows no note section; HR can add one through the existing correction.

**Frontend only — no database change.**

## Tests

`frontend/tests/cp-tt-field-location-02-log-details.test.mjs` — the note view
across all five work locations, the empty and `noteHistory` cases, a `null` row,
both detail layouts for field work and for Offsite (Home), office work showing
no note, HTML escaping of the typed place, and source checks that no surface
re-introduces a hard-coded `Offsite (Home)` test or heading.
