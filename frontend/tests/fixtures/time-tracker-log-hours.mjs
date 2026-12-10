/** CP-TT-LOG-04 shared fixtures: Regular / OT / Total, Arrival, shift and OT start notes, Activity. */
import { timeTrackerLogApprovedOtRecords, timeTrackerLogOtDays } from "../../time-tracker-log.js";

export const now = new Date("2026-12-10T06:00:00Z");
export const dale = "cloud:21000000-0000-4000-8000-000000000001";
export const ana = "cloud:21000000-0000-4000-8000-000000000002";
export const pht = t => new Date(t + "+08:00").toISOString();
export const H = 3600000;
// 6:30 AM arrival, paid from 7:00; 4h requested -> 3h 30m final; clock-out 5 PM + 3h 30m.
export const withOt = { id: "a", ownerId: dale, name: "Dale Rusiana", department: "IT", location: "Office-Base Duty",
  clockIn: pht("2026-12-02T06:30:00"), clockOut: pht("2026-12-02T20:30:00"), status: "Completed", classification: "On time",
  workDurationMs: 12.5 * H, creditedMs: 12.5 * H, overtimeMinutes: 210, clockOutMethod: "automatic",
  manualEntry: { addedByName: "Lucky Ampalayohan", addedByRole: "System Admin", reason: "Biometric was down", addedAt: pht("2026-12-03T09:00:00") },
  noteHistory: [{ previous: "", note: "Server room", changedByName: "Hana HR", changedByRole: "HR", changedAt: pht("2026-12-03T10:00:00") }] };
// 8:24 AM late arrival, no OT: shift still ends at 6 PM.
export const late = { id: "b", ownerId: ana, name: "Ana Cruz", department: "HR", location: "Offsite (Home)", workNote: "Payroll",
  clockIn: pht("2026-12-03T08:24:00"), clockOut: pht("2026-12-03T18:00:00"), status: "Completed", classification: "Late",
  workDurationMs: 8.6 * H, creditedMs: 8.6 * H, overtimeMinutes: 0, clockOutMethod: "automatic", noteHistory: [] };
// Older log extended by approved OT before the OT ledger existed (no overtimeMinutes).
export const legacy = { id: "c", ownerId: ana, name: "Ana Cruz", department: "HR", location: "Office-Base Duty",
  clockIn: pht("2026-12-01T08:00:00"), clockOut: pht("2026-12-01T20:00:00"), status: "Completed", classification: "On time",
  workDurationMs: 11 * H, creditedMs: 11 * H, overtimeMinutes: 0, clockOutMethod: "automatic", noteHistory: [] };
export const active = { id: "d", ownerId: dale, name: "Dale Rusiana", department: "IT", location: "Office-Base Duty",
  clockIn: pht("2026-12-10T07:10:00"), clockOut: null, status: "Active", classification: "On time", noteHistory: [] };
// Reported 2026-12-10: 5:51:55 AM arrival (paid from 6:00), 3h filed and approved, but the
// snapshot carries no OT ledger because that migration is not applied yet. The stored
// clock-out still follows the old nine-hours-from-clock-in rule, so wall-clock time after
// the 4 PM shift end is 2:51:55 — the Log must still show the granted 3 hours.
export const earlyBird = { id: "e", ownerId: dale, name: "Joyce Adlawan", department: "Engineering", location: "Local Field Works",
  clockIn: pht("2026-12-09T05:51:55"), clockOut: pht("2026-12-09T18:51:55"), status: "Completed", classification: "On time",
  workDurationMs: 12 * H, creditedMs: 12 * H, clockOutMethod: "automatic", noteHistory: [] };
export const records = [withOt, late, legacy, active, earlyBird];
export const otRequests = [
  { id: "r1", ownerId: dale, date: "2026-12-02", status: "Approved", durationMinutes: 240, reviewerName: "Lucky Ampalayohan", decidedAt: pht("2026-12-02T15:00:00"), attendanceRecordId: "a" },
  { id: "r2", ownerId: ana, date: "2026-12-01", status: "Approved", durationMinutes: 120, attendanceRecordId: "c" },
  { id: "r3", ownerId: dale, date: "2026-12-10", status: "Submitted", durationMinutes: 300 },
  { id: "r4", ownerId: dale, date: "2026-12-09", status: "Approved", durationMinutes: 180, reviewerName: "Lucky Ampalayohan", decidedAt: pht("2026-12-09T16:00:00") }
];
export const base = { records, otRequests, otContractActive: true, now, filters: {}, scope: "AUTHORIZED_WORKSPACE_TEAM" };
export const approved = timeTrackerLogApprovedOtRecords(records, otRequests, true);
export const otDays = timeTrackerLogOtDays(otRequests);
/** One row's cells. Regular and OT hold a value plus a note line. */
export const cells = (markup, id) => {
  const row = markup.match(new RegExp('<tr[^>]*data-record-id="' + id + '"[\\s\\S]*?</summary>'))?.[0] || "";
  const cell = cls => row.match(new RegExp('class="tt-log-row-' + cls + '[^"]*"[^>]*>([\\s\\S]*?)</span>'))?.[1] ?? "";
  const text = cls => cell(cls).replace(/<[^>]*>/g, "");
  const note = cls => cell(cls).match(/<small>([^<]*)<\/small>/)?.[1] ?? "";
  return { row, arrival: text("arrival"), regular: cell("regular").match(/<strong>([^<]*)<\/strong>/)?.[1] ?? "",
    shiftNote: note("regular"), overtime: cell("overtime").match(/<strong>([^<]*)<\/strong>/)?.[1] ?? "",
    otNote: note("overtime"), total: text("duration") };
};

