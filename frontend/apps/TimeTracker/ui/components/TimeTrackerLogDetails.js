import { logShift } from "./TimeTrackerLogShift.js";
import { createElement as h, Fragment } from "react";
import { manilaDay } from "../../../../time-tracker-overview.js";
import {
  timeTrackerLogDetailModel, timeTrackerLogLocationDistribution,
  timeTrackerLogDailyOperations, timeTrackerLogShiftProgress,
  phtTime, dateTime, logRowDate, durationLabel, ratio, widthBucket,
  timeTrackerLogHours, timeTrackerLogOtDays, timeTrackerLogOtDay,
  timeTrackerLogActivity, timeTrackerLogHoursText, timeTrackerLogOtStartNote, timeTrackerManualEntryBy,
  timeTrackerLogNoteView,
  TT_LOG_ACTIVITY_NOTE, TT_LOG_OT_POLICY_NOTE
} from "../../../../time-tracker-log.js";
import { clockOutConfirmView } from "../../time-tracker-clockout-confirm.js";
import { LogAvatar, LogIcon } from "./TimeTrackerLogRegister.js";

const div = (className, ...children) => h("div", { className }, ...children);
const btn = (label, action, props = {}) => h("button", { type: "button", "data-action": action, ...props }, label);
const evidence = (label, value, tone = "neutral") =>
  div("tt-record-evidence-row", h("span", null, label), h("strong", { className: "tt-record-tone-" + tone }, value));
const field = (label, value, tone = "") =>
  div("tt-record-field", h("small", null, label), h("span", { className: tone }, value));
const pill = (label, value, tone = "neutral") =>
  div("tt-log-audit-pill tt-log-audit-" + tone, h("strong", null, value), h("span", null, label));

function LogMap({ available, enabled, theme }) {
  return h(Fragment, null,
    available && h("div", { className: "tt-log-map-modes", role: "group", "aria-label": "Street map style" },
      ["map", "dark"].map(mode => btn(mode === "map" ? "Street" : "Dark", "tt-map-style", { key: mode, "data-theme": mode, "aria-pressed": mode === theme, className: mode === theme ? "is-active" : "" }))),
    !available ? h("div", { className: "tt-map-empty", role: "status" }, "No signed GPS coordinates available for this selection. Select a date range and load signed evidence.") :
      !enabled ? h("div", { className: "tt-map-empty", role: "status" }, "GPS map authorization required.") :
        h("div", { className: "tt-map-host", "data-map-scope": "log", role: "group", "aria-label": "Interactive Leaflet map of authorized attendance fixes" },
          h("div", { className: "tt-map-loading", role: "status" }, "Preparing recorded location map…")),
    available && h("p", { className: "tt-map-note" }, "Green: Clock In · Orange: Clock Out. Connecting lines show straight-line distance, not a tracked route."));
}
function LocationEvidence({ row, screen, model }) {
  if (row.isOjt || !screen.gpsEligible) return h("span", null, "Exact coordinates are restricted to bootstrap administrators and assigned TimeTracker Supervisors.");
  const { events, available, covered } = model;
  return h(Fragment, null,
    available ? h("div", { className: "tt-log-gps-evidence", "aria-label": "Signed attendance GPS fixes" },
      events.map((point, index) => h("div", { key: point.kind + ":" + point.timestamp + ":" + index, className: "tt-log-gps-fix" },
        h("strong", null, (point.kind === "in" ? "Clock In" : "Clock Out") + " · " + dateTime(point.timestamp)),
        h("code", null, point.latitude.toFixed(6) + ", " + point.longitude.toFixed(6)),
        h("span", null, "±" + Math.round(point.accuracyM) + " m · " + point.source),
        h("a", { target: "_blank", rel: "noopener noreferrer", referrerPolicy: "no-referrer", title: "Opens external OpenStreetMap and shares the selected point only after you click", href: "https://www.openstreetmap.org/?mlat=" + point.latitude + "&mlon=" + point.longitude + "#map=17/" + point.latitude + "/" + point.longitude }, "Open point on map")))) :
      h("span", null, screen.gpsBusy ? "Loading signed GPS evidence…" : covered && !screen.gpsData?.truncated ? "No captured GPS fix is available for this record." : "Exact GPS details are available through the privileged signed evidence endpoint."),
    btn(available ? "Refresh GPS evidence" : "Load recorded GPS", "tt-log-gps-load", { className: "tt-log-evidence-load", "data-record-id": row.id, disabled: screen.gpsBusy }),
    screen.gpsError && (!screen.gpsErrorRecordId || screen.gpsErrorRecordId === row.id) &&
      h("p", { className: "tt-log-gps-error", role: "alert" }, screen.gpsError));
}
function RecordActions({ row, screen }) {
  const ojtAdminEligible = screen.ojtAdminEligible ??
    ['System Admin', 'IT Administrator'].includes(screen.snapshot?.access?.moduleRole);
  if (!screen.adminEligible || (row.isOjt && !ojtAdminEligible)) return null;
  const { adminFullAccess, adminCanCreate, adminBusy } = screen;
  const props = { "data-record-id": row.id, disabled: adminBusy };
  return div("tt-log-admin-row-actions",
    h("span", null, adminFullAccess ? "System Admin record management" : adminCanCreate ? "HR attendance correction" : "Authorized time correction"),
    btn(adminCanCreate && !adminFullAccess ? "Correct log" : "Correct time", "tt-log-admin-correct-time", props),
    (adminFullAccess || adminCanCreate) && row.status === "Active" && btn("Manual clock-out", "tt-log-admin-manual-clock-out", props),
    adminFullAccess && btn("Edit log", "tt-log-admin-edit", props),
    adminFullAccess && btn("Delete log", "tt-log-admin-delete", { ...props, className: "tt-log-admin-delete" }));
}
function RecordMap({ row, screen, model }) {
  return !row.isOjt && screen.gpsEligible ?
    h(LogMap, { available: model.available, enabled: screen.mapEnabled, theme: screen.mapTheme || "map" }) :
    div("tt-map-empty", "Precise GPS maps require a privileged signed session.");
}
/** CP-TT-HOLIDAYS-01: the holiday a log falls on. */
function HolidayCard({ row }) {
  const holiday = row.holiday;
  if (!holiday) return null;
  return h("section", { className: "tt-record-card", "data-tt-holiday": "" },
    div("tt-record-card-head", h("h4", null, "Holiday"),
      h("span", { className: "tt-record-chip tt-record-chip-" + (holiday.tone === "regular" ? "red" : holiday.tone === "special" ? "amber" : "neutral") }, holiday.label)),
    h("p", { className: "tt-record-manual-by" }, h("strong", null, holiday.name)),
    h("p", { className: "tt-record-disclaimer" }, (holiday.local ? "Local holiday · " + holiday.basis : "National holiday") + ". Shown for HR records; hours and pay are not changed here."));
}
/** CP-TT-CLOCKOUT-CONFIRM-01: when the employee really clocked out after an automatic closure. */
function ClockOutConfirmCard({ row }) {
  const view = clockOutConfirmView(row);
  if (!view) return null;
  return h("section", { className: "tt-record-card", "data-tt-clockout-confirm": "" },
    div("tt-record-card-head", h("h4", null, "Actual clock-out"),
      h("span", { className: "tt-record-chip tt-record-chip-" + view.tone }, view.confirmed ? view.laterDay ? "Clocked out later" : "Clocked out" : "Waiting for employee")),
    h("p", { className: "tt-record-manual-by" }, h("strong", null, view.value)),
    h("p", { className: "tt-record-disclaimer" }, view.note));
}
/** CP-TT-LOG-03: Regular, OT and Total hours, and when OT starts. */
function HoursCard({ row, otDays }) {
  if (row.isOjt) return null;
  const hours = timeTrackerLogHours(row, otDays);
  if (hours.totalMs === null && hours.shiftStartAt === null) return null;
  const cell = (label, value, className = "") => h("div", { className }, h("small", null, label), h("strong", null, value));
  return h("section", { className: "tt-record-card tt-record-hours", "data-tt-log-hours": "" },
    div("tt-record-card-head", h("h4", null, "Hours"), hours.otStartAt !== null && h("span", null, timeTrackerLogOtStartNote(hours.otStartAt))),
    div("tt-record-hours-grid", cell("Regular", timeTrackerLogHoursText(hours.regularMs)),
      cell("OT", timeTrackerLogHoursText(hours.overtimeMs), hours.overtimeMs > 0 ? "has-ot" : ""),
      cell("Total", timeTrackerLogHoursText(hours.totalMs), "is-total")));
}
function OtItem({ item, approved }) {
  return h("li", null, h("strong", null, durationLabel(item.paidMinutes * 60000) + " final"),
    h("span", null, " · " + durationLabel(item.requestedMinutes * 60000) + " requested"),
    approved && item.reviewerName && h("small", null, " · approved by " + item.reviewerName + (item.decidedAt ? " · " + dateTime(item.decidedAt) : "")));
}
/** CP-TT-LOG-03: OT filed for this employee and date. */
function OvertimeCard({ day }) {
  if (!day || (!day.approved.length && !day.pending.length)) return null;
  return h("section", { className: "tt-record-card tt-record-ot", "data-tt-log-ot": "" },
    div("tt-record-card-head", h("h4", null, "Overtime for this date"),
      day.approved.length ? h("span", { className: "tt-record-chip tt-record-chip-green" }, "Approved OT") : h("span", { className: "tt-record-chip tt-record-chip-amber" }, "OT pending approval")),
    day.approved.length > 0 && h("ul", { className: "tt-record-ot-list is-approved" }, day.approved.map((item, i) => h(OtItem, { key: "a" + i, item, approved: true }))),
    day.pending.length > 0 && h(Fragment, null, h("p", { className: "tt-record-ot-label" }, "Pending approval"),
      h("ul", { className: "tt-record-ot-list is-pending" }, day.pending.map((item, i) => h(OtItem, { key: "p" + i, item, approved: false })))),
    h("p", { className: "tt-record-ot-policy" }, TT_LOG_OT_POLICY_NOTE));
}
/** CP-TT-MANUAL-ENTRY-01: who added a manual log and why. */
function ManualEntryCard({ entry }) {
  if (!entry) return null;
  return h("section", { className: "tt-record-card tt-record-manual-card", "data-tt-manual-entry": "" },
    div("tt-record-card-head", h("h4", null, "Manual attendance entry"), h("span", { className: "tt-record-chip tt-record-chip-accent" }, "Manual entry")),
    h("p", { className: "tt-record-manual-by" }, h("strong", null, timeTrackerManualEntryBy(entry)), entry.addedAt && h("small", null, " · " + dateTime(entry.addedAt))),
    div("tt-record-manual-reason", h("small", null, "Reason"), h("p", null, entry.reason || "No reason was recorded for this entry.")));
}
/** CP-TT-LOG-03: who did what to this log, oldest first. */
function ActivityCard({ row, day }) {
  const items = timeTrackerLogActivity(row, day);
  return h("section", { className: "tt-record-card tt-record-activity", "data-tt-log-activity": "" }, h("h4", null, "Activity"),
    h("ol", { className: "tt-record-activity-list" }, items.map((item, i) => h("li", { key: i },
      h("span", { className: "tt-record-activity-time" }, item.at ? dateTime(item.at) : "—"),
      h("strong", null, item.title), item.detail && h("small", null, item.detail)))),
    h("p", { className: "tt-record-activity-note" }, TT_LOG_ACTIVITY_NOTE));
}
export function LogRecordDetails({ row, screen, modal = false }) {
  const gpsEligible = !row.isOjt && screen.gpsEligible === true;
  const model = timeTrackerLogDetailModel(row, screen.now || new Date(), { gpsEligible, gpsData: row.isOjt ? null : screen.gpsData });
  const { elapsed, active, duration, credit, eventLabel, available, gpsStatus } = model;
  const location = row.location || "Unspecified";
  const arrival = row.classification || "Unknown";
  const status = row.status || "Unknown";
  const otDays = timeTrackerLogOtDays(screen.otRequests || []);
  const otDay = timeTrackerLogOtDay(row, otDays);
  // CP-TT-FIELD-LOCATION-02: an Offsite (Home) work plan or a field work place.
  const note = timeTrackerLogNoteView(row);
  if (modal) return div("tt-record-grid tt-record-columns",
    div("tt-record-column tt-record-column-main",
      h("section", { className: "tt-record-card tt-record-shift" },
        div("tt-record-card-head", h("h4", null, "Shift"), h("span", null, logRowDate(row.clockIn))),
        div("tt-record-timeline", div("", h("small", null, "Clock in"), h("strong", null, phtTime(row.clockIn))), h("div", { className: "tt-record-track", "aria-hidden": true }), div("", h("small", null, "Clock out"), h("strong", null, active ? "Active" : phtTime(row.clockOut)))),
        div("tt-record-metrics", div("", h("small", null, duration), h("strong", null, durationLabel(elapsed))), div("tt-record-credit", h("small", null, "Credited hours"), h("strong", null, credit)))),
      h(HolidayCard, { row }),
      h(ClockOutConfirmCard, { row }),
      h(HoursCard, { row, otDays }),
      h(OvertimeCard, { day: otDay }),
      note.visible && h("section", { className: "tt-record-card tt-record-note-card" }, h("h4", null, note.label), h("p", { className: "tt-record-note-text" }, note.text)),
      h(ManualEntryCard, { entry: row.manualEntry }),
      h(ActivityCard, { row, day: otDay }),
      h("section", { className: "tt-record-card tt-record-details" }, h("h4", null, "Details"),
        div("tt-record-fields", field("Shift", logShift(row, screen)?.detail || "Regular"), field("Department", row.department || "Unassigned"), field("Location", location), field("Arrival", arrival, arrival === "Late" ? "tt-record-tone-amber" : arrival === "On time" ? "tt-record-tone-green" : ""), field("Status", status, status === "Completed" ? "tt-record-tone-green" : active ? "tt-record-tone-accent" : ""), field("Clock-out basis", row.clockOutBasis || "Not recorded")))),
    div("tt-record-column tt-record-column-side",
      h("section", { className: "tt-record-card tt-record-location" + (gpsEligible ? " tt-record-location-privileged" : "") }, h("h4", null, "Location"),
        gpsEligible && available ? div("tt-record-map", h(RecordMap, { row, screen, model })) :
          h("div", { className: "tt-record-map-placeholder", role: "img", "aria-label": "Map unavailable" },
            h("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, "aria-hidden": true }, h("path", { d: "M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" }), h("circle", { cx: 12, cy: 10, r: 2.5 })), "Map unavailable"),
        div("tt-record-location-summary", h("span", null, location), h("small", null, "GPS " + gpsStatus.toLowerCase())),
        div("tt-record-location-access", h(LocationEvidence, { row, screen, model }))),
      h("section", { className: "tt-record-card tt-record-evidence" },
        div("tt-record-card-head", h("h4", null, "Evidence"), h("span", { className: "tt-record-chip tt-record-chip-amber" }, "Not independently verified")),
        div("tt-record-evidence-list", evidence("GPS", gpsStatus, available ? "green" : "neutral"), evidence("Timing", "Recorded", "green"), evidence("Edits", "Not verified", "amber"), evidence("Device", "Unavailable"), evidence("Audit score", "N/A")),
        h("p", { className: "tt-record-disclaimer" }, "Read-only view. " + note.label + " changes are listed under Activity; time corrections stay in the private audit trail."))),
    screen.adminEligible && div("tt-record-admin", h(RecordActions, { row, screen })));
  return div("tt-log-expanded",
    div("tt-log-evidence-title", h("strong", null, "AUDIT DETAILS"), h("span", { className: "tt-log-evidence-unverified" }, "Evidence not independently verified")),
    div("tt-log-audit-grid", pill("GPS", gpsStatus, available ? "green" : "neutral"), pill("Timing", "Recorded", "green"), pill("Edits", "Not verified"), pill("Device", "Unavailable"), pill("Audit score", "N/A")),
    h("section", { className: "tt-log-shift-card" },
      div("tt-log-detail-title", h("h6", null, "SHIFT SUMMARY"), h("span", null, manilaDay(row.clockIn))),
      div("tt-log-shift-timeline", div("", h("small", null, "IN"), h("strong", null, phtTime(row.clockIn))), div("tt-log-time-track", h("i")), div("", h("small", null, duration.toUpperCase()), h("strong", null, durationLabel(elapsed))), div("", h("small", null, "OUT"), h("strong", null, active ? "Active" : phtTime(row.clockOut)))),
      h("p", null, "Credited hours: " + credit)),
    h("section", { className: "tt-log-evidence-info" },
      h("strong", null, "RECORDED SESSION"),
      h("p", null, eventLabel + ". Historical event modifications and independent audit verification are not available in this read-only projection."),
      div("tt-log-detail-fields", [["Employee", row.name || "Signed member"], ["Shift", logShift(row, screen)?.detail || "Regular"], ["Clock In", dateTime(row.clockIn)], ["Clock Out", dateTime(row.clockOut)], ["Clock-out Basis", row.clockOutBasis || "Not recorded"], ...(clockOutConfirmView(row) ? [["Actual Clock Out", clockOutConfirmView(row).value]] : []), ["Department", row.department || "Unassigned"], ["Location", location], ["Arrival", arrival]].map(([label, value]) => h("span", { key: label }, h("small", null, label), value))),
      note.correctable && note.text && h("p", { className: "tt-log-offsite-note" }, h("strong", null, note.inlineLabel), " " + note.text)),
    div("tt-log-evidence-title", h("strong", null, "DEVICE & LOCATION")),
    div("tt-log-location-evidence", div("", h("h6", null, "LOCATION EVIDENCE"), h("p", null, location), h(LocationEvidence, { row, screen, model })), div("tt-log-street-map", h(RecordMap, { row, screen, model }))),
    h(RecordActions, { row, screen }));
}
export function LogDetailDialog({ row, screen }) {
  if (!row) return null;
  const status = row.status || "Unknown";
  const arrival = row.classification || "Unknown";
  const chip = (label, tone) => h("span", { className: "tt-record-chip tt-record-chip-" + tone }, label);
  return h("div", { className: "tt-log-details-backdrop", "data-tt-log-detail-backdrop": "" },
    h("section", { className: "tt-log-details-dialog", "data-tt-log-detail-dialog": "", "data-record-id": row.id, role: "dialog", "aria-modal": true, "aria-labelledby": "tt-log-modal-title", tabIndex: -1 },
      h("div", { className: "tt-record-grip", "aria-hidden": true }),
      h("header", { className: "tt-record-header" },
        h(LogAvatar, { row, className: "tt-record-avatar" }),
        div("tt-record-heading", h("span", { className: "tt-record-eyebrow" }, row.isOjt ? "SIGNED OJT ATTENDANCE" : "SIGNED ATTENDANCE RECORD"), h("h3", { id: "tt-log-modal-title" }, row.name || "Attendance details")),
        h("button", { type: "button", className: "tt-record-close", "data-action": "tt-log-detail-close", "aria-label": "Close attendance details" }, h(LogIcon, { name: "clear" })),
        div("tt-record-chips", chip(status, status === "Completed" ? "green" : status === "Active" ? "accent" : "neutral"), chip(arrival === "Late" ? "Late arrival" : arrival, arrival === "Late" ? "amber" : arrival === "On time" ? "green" : "neutral"), chip(row.location || "Unspecified", "neutral"), row.manualEntry && chip("Manual entry", "accent"))),
      div("tt-record-body", h(LogRecordDetails, { row, screen, modal: true })),
      h("footer", { className: "tt-record-footer" }, h("span", { className: "tt-record-footnote" }, row.isOjt ? "Shared-login OJT attendance · Admin corrections are audited" : "Signed attendance details"), div("", btn("Close details", "tt-log-detail-close", { className: "primary" })))));
}
export function LogInsights({ rows, summary, now, adminEligible }) {
  const distribution = timeTrackerLogLocationDistribution(rows);
  const buckets = distribution.buckets.filter(item => item.count > 0);
  const daily = timeTrackerLogDailyOperations(rows, now);
  const shift = timeTrackerLogShiftProgress(rows, now);
  return h("details", { className: "tt-log-secondary-analytics" },
    h("summary", null, "Attendance insights · " + summary.historical + " earlier · " + summary.today + " today"),
    h("section", { className: "tt-log-location-panel", "aria-label": "Location distribution" },
      div("tt-log-section-heading", h("h4", null, "⌖  LOCATION DISTRIBUTION"), h("span", null, distribution.total + " sessions across " + buckets.length + " location" + (buckets.length === 1 ? "" : "s"))),
      h("div", { className: "tt-log-location-track", role: "img", "aria-label": "Attendance session location distribution" },
        distribution.total ? buckets.map(item => h("span", { key: item.location, className: "tt-log-segment tt-log-segment-" + item.color + " " + widthBucket(100 * item.count / distribution.total), title: item.location + ": " + item.count + " session(s)" }, ratio(item.count, distribution.total) >= 12 ? item.count + " (" + ratio(item.count, distribution.total) + "%)" : "")) : h("span", { className: "tt-log-no-location" }, "No signed sessions in this selection")),
      div("tt-log-location-legend", buckets.map(item => h("span", { key: item.location }, h("i", { className: "tt-log-dot tt-log-dot-" + item.color }), item.location + " ", h("strong", null, item.count))))),
    h("section", { className: "tt-log-operations", "aria-label": "Today daily operations" },
      div("tt-log-section-heading", h("h4", null, "DAILY OPERATIONS"), h("span", null, daily.total + " authorized clock-in" + (daily.total === 1 ? "" : "s") + " today · Philippine Time")),
      div("tt-log-operation-grid", daily.items.map(([symbol, label, value, rate, color]) => h("article", { key: label, className: "tt-log-operation tt-log-operation-" + color }, div("", h("span", { "aria-hidden": true }, symbol), h("small", null, rate === null ? "Not verified" : rate + "%")), h("strong", null, value), h("span", null, label), div("tt-log-operation-meter", h("i", { className: widthBucket(rate === null ? 0 : rate) })))))),
    h("div", { className: "tt-log-shift-strip", "aria-label": "Today shift progress" },
      div("tt-log-shift-cards", shift.cards.map(([label, value]) => h("div", { key: label }, h("strong", null, value), h("span", null, label)))),
      div("tt-log-progress", h("span", null, "SHIFT PROGRESS"), h("progress", { value: shift.complete, max: Math.max(1, shift.total), "aria-label": "Completed sessions among today clock-ins" }), h("strong", null, shift.complete + " / " + shift.total))),
    !adminEligible && h("p", { className: "tt-log-footnote" }, "Read-only history of authorized sessions, today and earlier."),
    h("p", { className: "tt-log-footnote" }, "Daily operations use the current Philippine date. Search narrows records and CSV only. Click any record to view its details in a popup. Authorized standard employee records can be selected in bulk; OJT corrections are individual. Intern attendance is drawn from the latest signed OJT snapshot."));
}
