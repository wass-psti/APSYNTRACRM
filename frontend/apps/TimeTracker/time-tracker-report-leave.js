/** CP-TT-REPORTS-LEAVE-41: approved leave as read-only rows in Reports.
 *
 * Decided 2026-12-16 (provisional until HR confirms): "Approved" (with pay)
 * leave counts as a 9-hour regular shift for each working day (Mon–Fri);
 * "Approved Without Pay" is listed with 0 hours. Leave never creates or edits
 * attendance. A leave day on which the employee also clocked in is flagged
 * and counts 0 leave hours, so HR decides instead of the day counting twice.
 *
 * Source: the signed Leave Manager snapshot (timetracker_lrm_snapshot), which
 * every TimeTracker member can read workspace-wide. */

export const TT_LEAVE_PAID_SHIFT_MS = 9 * 3600000;
const APPROVED = new Set(['Approved', 'Approved Without Pay']);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 400;

function workingDays(start, end) {
 if (!DAY.test(start || '') || !DAY.test(end || '') || end < start) return [];
 const out = [];
 for (let d = new Date(start + 'T00:00:00Z'), n = 0; d.toISOString().slice(0, 10) <= end && n < MAX_DAYS; d.setUTCDate(d.getUTCDate() + 1), n++) {
  const w = d.getUTCDay();
  if (w !== 0 && w !== 6) out.push(d.toISOString().slice(0, 10));
 }
 return out;
}

const manilaDay = iso => new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date(iso));

/**
 * Expands approved leave into one row per working day, shaped like an
 * attendance row so the Reports filters (date range, employee, search) apply
 * unchanged. `attendance` is used only to flag days with a clock-in.
 */
export function timeTrackerReportLeaveRows(leave, attendance = []) {
 const requests = Array.isArray(leave?.requests) ? leave.requests : [];
 if (!requests.length) return [];
 const types = new Map((leave.types || []).map(t => [t.id, t.name]));
 const departments = new Map((leave.employees || []).map(e => [e.id, e.department || '']));
 const clockedIn = new Set();
 for (const r of attendance) {
  if (!r?.ownerId || !r.clockIn || r.leave) continue;
  const t = new Date(r.clockIn);
  if (Number.isFinite(t.getTime())) clockedIn.add(r.ownerId + '|' + manilaDay(t.toISOString()));
 }
 const rows = [];
 for (const r of requests) {
  if (!APPROVED.has(r?.status) || !r.employee_id) continue;
  const paid = r.status === 'Approved';
  const ownerId = 'cloud:' + r.employee_id;
  const type = types.get(r.type_id) || 'Leave';
  for (const day of workingDays(r.start_date, r.end_date)) {
   const conflict = clockedIn.has(ownerId + '|' + day);
   rows.push(Object.freeze({
    id: 'leave:' + r.id + ':' + day,
    ownerId,
    name: r.employee_name || 'Signed member',
    department: departments.get(r.employee_id) || '',
    location: 'Leave',
    clockIn: day + 'T08:00:00+08:00',
    clockOut: null,
    status: 'Leave',
    classification: 'Leave',
    creditedMs: paid && !conflict ? TT_LEAVE_PAID_SHIFT_MS : 0,
    leave: Object.freeze({paid, type, conflict, requestId: r.id})
   }));
  }
 }
 return rows;
}

/** Regular / OT / Total for a leave row (never overtime). */
export function timeTrackerReportLeaveHours(row) {
 const ms = Number.isFinite(row?.creditedMs) ? row.creditedMs : 0;
 return {regularMs: ms, overtimeMs: 0, totalMs: ms, shiftStartAt: null, otStartAt: null};
}

/** Status label for a leave row. */
export function timeTrackerReportLeaveLabel(row) {
 const l = row?.leave;
 if (!l) return '';
 if (l.conflict) return l.type + ' · clocked in — HR review';
 return l.type + (l.paid ? ' · Paid' : ' · Unpaid');
}

/** CP-TT-LOG-LEAVE-01: the same approved leave, shaped for the attendance Log.
 *
 * Decided 2026-12-23 with the product owner. A paid leave day is a counted
 * 9-hour shift in its own right, so it belongs in the Log and not only in
 * Reports. The row carries no clock-in and no clock-out: nobody was present.
 *
 * `status` is 'Leave', which is neither 'Active' nor 'Completed', so the Log's
 * Active and Completed tabs and counts are untouched. The row is read-only:
 * it is never selectable, editable or deletable, because leave lives in Leave
 * Manager and an attendance record is never created from it.
 */
export function timeTrackerLogLeaveRows(leave, attendance = []) {
 return timeTrackerReportLeaveRows(leave, attendance).map(row => Object.freeze({
  ...row,
  workDurationMs: row.creditedMs,
  statusLabel: timeTrackerReportLeaveLabel(row),
  isLeave: true,
  isReadOnly: true
 }));
}
