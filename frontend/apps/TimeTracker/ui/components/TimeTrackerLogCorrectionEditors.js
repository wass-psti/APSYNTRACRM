import { timeTrackerLogNoteView } from "../../../../time-tracker-log.js";
import {
  h, Fragment, AdminForm, grid, section, inputField, selectField,
  textField, recordContext, locations
} from "./TimeTrackerLogAdminFields.js";
import {
  timeTrackerAdminEditorModel, timeTrackerAdminDateTimeLocal,
  manualClockOutNineHourReference, manualClockOutPreview
} from "../../../../time-tracker-record-management.js";
import { TT_LOCATIONS } from "../../../../time-tracker-policy.js";
import { formatTimeTrackerAdminWallDateTime, formatTimeTrackerDateTime } from "../../../../time-tracker-time-format.js";

const statuses = locations(["Active", "Completed"]);
const durationModes = [{ value: "auto", label: "Calculate from timestamps (shift policy)" }, { value: "manual", label: "Set manual credited duration" }];
function dateFields(label, prefix, timestamp, required = false) {
  const local = timeTrackerAdminDateTimeLocal(timestamp);
  return h(Fragment, null,
    inputField(label + " date", prefix + "Date", local.slice(0, 10), { type: "date", required }),
    inputField(label + " time", prefix + "At", formatTimeTrackerAdminWallDateTime(local).slice(11), { placeholder: required ? "08:19 AM" : "hh:mm AM/PM", required }));
}
function GpsFields({ record, kind, bulk, reference }) {
  const geo = (kind === "in" ? record?.clockIn?.geo : record?.clockOut?.geo) || {};
  const prefix = kind === "in" ? "clockInGeo" : "clockOutGeo";
  const number = (label, name, min, max) => inputField(label, prefix + name, bulk ? "" : geo[name] ?? "", { type: "number", step: "any", min, max, placeholder: bulk ? "Leave unchanged" : "" });
  return h("fieldset", { className: "tt-admin-gps" }, h("legend", null, reference ? "Location (GPS)" : kind === "in" ? "Clock-In GPS" : "Clock-Out GPS"),
    h("div", { className: "tt-admin-grid tt-admin-grid-three" }, number("Latitude", "latitude", -90, 90), number("Longitude", "longitude", -180, 180), number("Accuracy (m)", "accuracy", 0, 100000)),
    !reference && h("p", null, "Changed coordinates are stored as administrative corrections, not browser-captured GPS."));
}
/** CP-TT-LOG-03: note correction (HR / System Admin); changes appear in the log's Activity.
 *  CP-TT-FIELD-LOCATION-02: headed by what the note is for this work location. */
function WorkNoteSection({ record }) {
  const note = timeTrackerLogNoteView({ location: record?.clockIn?.location });
  return section(note.label,
    textField("Note shown on the log (leave empty to remove)", "workNote", String(record?.clockIn?.workNote ?? ""), { rows: 2, "data-tt-admin-work-note": "" }),
    h("p", null, "Only HR and System Admin can change this note. The previous note and who changed it appear in the log's Activity."));
}
function TimeCorrection({ editor, busy, error }) {
  const record = editor.records?.[0];
  if (!record || editor.mode === "bulk") return null;
  const active = !(record.clockOut && typeof record.clockOut === "object" && typeof record.clockOut.timestamp === "string" && Number.isFinite(Date.parse(record.clockOut.timestamp)));
  const allowLocation = editor.correctionFields?.includes("location") === true;
  const allowNote = editor.correctionFields?.includes("workNote") === true;
  return h(AdminForm, {
    title: allowLocation ? "Correct attendance log" : active ? "Correct clock-in time" : "Correct attendance times",
    eyebrow: allowLocation ? "SYSTEM ADMIN / HR · LOG CORRECTION" : "AUTHORIZED ADMIN · TIME CORRECTION ONLY",
    description: "Changes are recorded in the private append-only audit history.",
    busy, error, fieldsDisabled: busy || editor.stale === true,
    submitDisabled: busy || editor.stale === true,
    formProps: { "data-mode": "single", "data-tt-reference-correction": "" },
    submitLabel: "Save time correction", footnote: "Original timestamps and corrected values remain in the audit trail."
  },
    recordContext({ row: record, name: record.ownerName || record.name || "Employee", meta: (active ? "Active clock-in session" : "Completed attendance session") + " · " + timeTrackerAdminDateTimeLocal(record.clockIn?.timestamp).slice(0, 10), status: active ? "Active" : "Completed", completed: !active }),
    allowLocation && section("Work location", grid(selectField("Work location", "location", locations(TT_LOCATIONS), record.clockIn?.location || "", { required: false, emptyLabel: TT_LOCATIONS.includes(record.clockIn?.location) ? null : "Unspecified" }))),
    section("Philippine Time (UTC+08:00)", grid(dateFields("Clock-in", "clockIn", record.clockIn?.timestamp, true), !active && dateFields("Clock-out", "clockOut", record.clockOut?.timestamp, true)),
      h("p", null, "Active sessions remain active, and their Clock timer updates from the corrected start time after signed synchronization. Completed sessions recalculate credited hours. " + (active ? "Use Manual clock-out to record the time-out of an active session. " : "") + "GPS and employee ownership remain unchanged.")),
    section("Correction note (optional)", textField("Additional context, if needed", "reason", "", { rows: 3, placeholder: "Optional explanation for this time correction" })),
    allowNote && h(WorkNoteSection, { record }));
}
export function StandardAttendanceEditor({ editor, directory, departments, busy, error }) {
  if (editor.timeOnly) return h(TimeCorrection, { editor, busy, error });
  const model = timeTrackerAdminEditorModel({ editor, directory, departments });
  if (!model) return null;
  const { bulk, record, currentEmployee, currentDepartment, departmentItems, departmentCatalogUnavailable, employeeItems, locationItems, status, durationMode, hours, recordName, reasonLabel } = model;
  const employeeField = selectField("Employee", "employeeId", employeeItems, bulk ? "" : currentEmployee, { bulk, required: false });
  const departmentField = selectField("Department", "department", departmentItems, bulk ? "" : currentDepartment, { bulk, disabled: departmentCatalogUnavailable, required: false, emptyLabel: currentDepartment ? null : "Unassigned" });
  const locationField = selectField("Work location", "location", locationItems, bulk ? "" : record?.clockIn?.location || "", { bulk });
  const durationFields = grid(selectField("Duration calculation", "durationMode", durationModes, bulk ? "" : durationMode, { bulk }), inputField("Working duration (HH:MM:SS)", "durationHours", bulk ? "" : hours, { placeholder: bulk ? "Leave unchanged" : "00:00:00" }));
  const clockPanel = (kind, label, prefix, value) => h("section", { className: "tt-admin-field-section tt-edit-record-clock" }, h("h4", null, label), grid(dateFields(label, prefix, value)), h(GpsFields, { record, kind, reference: true }));
  const note = "Automatic duration follows the shift policy: paid from the paid start (Standard 6, 7 or 8 AM, or clock-in), never past the regular shift (9 paid hours, lunch excluded) plus approved OT. Manual duration is an explicit administrative override.";
  if (!bulk) {
    const timestamp = record?.clockIn?.timestamp;
    const dateLabel = Number.isFinite(Date.parse(timestamp || "")) ? new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "short", day: "numeric", year: "numeric" }).format(new Date(timestamp)) : "Date unavailable";
    return h(AdminForm, {
      title: "Edit attendance record", description: [recordName, record?.clockIn?.location || "Unspecified location", dateLabel].join(" · "),
      busy, error, fieldsDisabled: busy || editor.stale === true,
      submitDisabled: busy || editor.stale === true,
      backdropClass: "tt-edit-record-backdrop", headingClass: "tt-edit-record-heading", icon: "edit",
      formProps: { "data-mode": "single", "data-tt-edit-record": "", "aria-describedby": "tt-edit-record-subtitle" },
      bodyProps: {
        "data-tt-edit-record-scroll-region": "",
        role: "region",
        "aria-label": "Attendance record fields",
        tabIndex: 0,
      },
      submitLabel: busy ? "Saving changes…" : "Save changes", footnote: "Changes are saved to the existing attendance record."
    },
      h("div", { className: "tt-admin-grid tt-admin-grid-two tt-edit-record-identity" }, employeeField, departmentField, locationField, selectField("Status", "status", statuses, status)),
      h("div", { className: "tt-edit-record-clocks" }, clockPanel("in", "Clock in", "clockIn", record?.clockIn?.timestamp), clockPanel("out", "Clock out", "clockOut", record?.clockOut?.timestamp)),
      h("p", { className: "tt-edit-record-gps-note" }, "Times are Philippine Time (UTC+08:00). Changed GPS values are administrative corrections, not browser-captured evidence."),
      h("details", { className: "tt-edit-record-advanced", open: durationMode === "manual" }, h("summary", null, "Working duration (advanced)"), durationFields, h("p", null, note)),
      textField(h(Fragment, null, "Reason for change ", h("span", { className: "tt-edit-record-optional" }, "(optional)")), "reason", "", { rows: 2, placeholder: "Why is this record being edited?" }),
      h(WorkNoteSection, { record }));
  }
  const count = editor.recordIds?.length || 0;
  return h(AdminForm, {
    title: "Bulk edit attendance", eyebrow: "SYSTEM ADMIN · ATTENDANCE MANAGEMENT", modePill: "BULK CORRECTION", description: count + " selected records · Blank fields remain unchanged",
    busy, error, fieldsDisabled: busy || editor.stale === true,
    submitDisabled: busy || editor.stale === true,
    formProps: { "data-mode": "bulk" }, submitLabel: busy ? "Saving changes…" : "Save changes", footnote: "Changes apply to all selected records. Blank fields are preserved."
  },
    h("aside", { className: "tt-admin-bulk-guidance" }, h("span", { "aria-hidden": true }, "✦"), h("div", null, h("strong", null, count + " records selected"), h("p", null, "Only fields you change will be applied. Leave every other field set to “No change” or blank."))),
    section("Employee and attendance", grid(employeeField, locationField, departmentField, selectField("Attendance status", "status", statuses, "", { bulk: true }))),
    section("Clock-In correction", grid(inputField("Clock-In date and time", "clockInAt", "", { placeholder: "Leave unchanged" })), h(GpsFields, { record, kind: "in", bulk: true })),
    section("Clock-Out correction", grid(inputField("Clock-Out date and time", "clockOutAt", "", { placeholder: "Leave unchanged" })), h(GpsFields, { record, kind: "out", bulk: true })),
    section("Working duration", durationFields, h("p", null, note)),
    section("Correction note", textField(reasonLabel, "reason", "", { rows: 2, placeholder: "Optional explanation for the audit record" })));
}

export function ManualClockOutEditor({ editor, busy, error, now = new Date() }) {
  const record = editor.ojt ? editor.record : editor.records?.[0];
  if (!record) return null;
  const start = typeof record.clockIn === "string" ? record.clockIn : record.clockIn?.timestamp;
  const alreadyClosed = Boolean(record.clockOut);
  const day = timeTrackerAdminDateTimeLocal(start).slice(0, 10);
  const today = timeTrackerAdminDateTimeLocal(new Date(now).toISOString()).slice(0, 10);
  const date = editor.clockOutDateDraft ?? day, time = editor.clockOutDraft ?? "";
  const reference = manualClockOutNineHourReference(start);
  const draft = new FormData();
  draft.set("clockOutDate", date);
  draft.set("clockOutAt", time);
  const preview = manualClockOutPreview(draft, record, now);
  const metric = (label, key) => h("div", null, h("small", null, label), h("br"), h("strong", { "data-tt-clockout-preview": key }, preview[key]));
  return h(AdminForm, {
    title: "Clock out employee", eyebrow: "SYSTEM ADMIN · MANUAL CLOCK-OUT",
    description: "Close the selected active attendance session. This is an administrative action, not employee GPS evidence.",
    busy, error, fieldsDisabled: busy || alreadyClosed || editor.stale === true,
    submitDisabled: busy || alreadyClosed || !preview.valid || editor.stale === true,
    formProps: { "data-mode": "single", "data-tt-manual-clockout": "" },
    submitLabel: busy ? "Saving…" : "Confirm clock-out", footnote: "The original record and administrator identity remain in the audit history."
  },
    recordContext({ row: record, name: record.ownerName || record.name || "Selected employee", meta: "Active attendance · Philippine Time (UTC+08:00)", status: alreadyClosed ? "Completed" : "Active", completed: alreadyClosed }),
    alreadyClosed && h("p", { role: "status" }, "This session is already completed. Refresh the Log."),
    section("Shift reference", grid(h("div", null, h("small", null, "Clock-in (recorded)"), h("br"), h("strong", null, formatTimeTrackerDateTime(start, { seconds: true }))), h("div", null, h("small", null, "9-hour shift reference"), h("br"), h("strong", null, formatTimeTrackerDateTime(reference, { seconds: true })))), h("p", null, "Excludes unpaid lunch from 12:00 PM to 1:00 PM when the session overlaps it. Reference only; use the actual verified end time, including overtime if applicable.")),
    section("Verified clock-out · Philippine Time", grid(inputField("Clock-out date", "clockOutDate", date, { type: "date", min: day, max: today, required: true }), inputField("Clock-out time (AM/PM)", "clockOutAt", time, { placeholder: "06:48:32 PM", required: true })), h("p", null, "Attendance date: " + day + ". Select a later date for overnight work. Future times are not allowed.")),
    section("Working-hours preview", h("div", { className: "tt-admin-grid tt-admin-grid-three" }, metric("Elapsed", "elapsed"), metric("Unpaid break", "unpaid"), metric("Credited hours", "credited")), editor.ojt && textField("Reason for manual clock-out", "reason", "", { required: true }), h("p", { "data-tt-clockout-preview": "message", role: "status", "aria-live": "polite" }, time ? preview.message : "Enter a clock-out time to calculate working hours.")));
}

export function OjtAttendanceEditor({ editor, busy, error }) {
  const record = editor.record;
  if (!record) return null;
  const timeOnly = editor.timeOnly === true, active = !record.clockOut;
  const ready = Number.isSafeInteger(editor.revision) && editor.revision >= 1 && !editor.verifying;
  const display = (label, value) => h("label", { className: "tt-admin-field" }, h("span", null, label), h("input", { type: "text", value, readOnly: true, "aria-readonly": true }));
  const time = value => formatTimeTrackerAdminWallDateTime(timeTrackerAdminDateTimeLocal(value));
  const clockIn = inputField("Clock-In date and time", "clockInAt", time(record.clockIn), { required: true, placeholder: "YYYY-MM-DD hh:mm AM/PM" });
  const clockOut = inputField("Clock-Out date and time", "clockOutAt", time(record.clockOut), { placeholder: active ? "Enter a time to complete this session" : "YYYY-MM-DD hh:mm AM/PM" });
  return h(AdminForm, {
    title: timeOnly ? "Correct attendance times" : "Edit attendance record",
    eyebrow: timeOnly ? "AUTHORIZED ADMIN · TIME CORRECTION ONLY" : "SYSTEM ADMIN · ATTENDANCE MANAGEMENT", modePill: timeOnly ? null : "INDIVIDUAL CORRECTION",
    description: timeOnly ? "Original OJT timestamps and corrected values remain in the private audit history." : "Review and correct this intern attendance record without changing the intern identity or original GPS evidence.",
    busy, error, warning: !error && !ready && h("p", { className: "tt-admin-error", role: "status" }, editor.verifying ? "Verifying current signed OJT attendance before editing…" : "Signed OJT administration is unavailable. Deploy the OJT admin migration and refresh Logs before saving."),
    submitDisabled: busy || !ready, formProps: { "data-ojt-admin-editor": "true" }, submitLabel: busy ? "Verifying…" : timeOnly ? "Save time correction" : "Save changes", footnote: "Before/after corrections are retained in private append-only audit history."
  },
    recordContext({ row: null, name: record.name, meta: "OJT intern · Shared login · " + (active ? "Active session" : "Completed session"), status: active ? "Active" : "Completed" }),
    timeOnly ? section("Philippine Time (UTC+08:00)", grid(clockIn, !active && clockOut), h("p", null, "Active sessions keep running after Clock-In corrections. Completed sessions recalculate credited working hours. Original GPS evidence remains unchanged.")) :
      h(Fragment, null,
        section("Employee and attendance", grid(display("Employee", record.name), selectField("Work location", "location", locations(TT_LOCATIONS), record.location, { required: false }), display("Department", "OJT"), display("Attendance status", active ? "Active" : "Completed")), h("p", null, "OJT identity and department are fixed. Adding a Clock-Out time completes an active session; completed sessions cannot be reopened through this editor.")),
        section("Clock-In correction", grid(clockIn)), section("Clock-Out correction", grid(clockOut), h("p", null, "Original browser GPS is retained unchanged; an administrator-entered Clock-Out never fabricates GPS evidence.")),
        section("Work details", textField(timeTrackerLogNoteView(record).label, "workNote", record.workNote || "", { rows: 3 }))),
    section("Correction reason", textField("Reason for the change", "reason", "", { rows: 3, required: true, placeholder: "Why are these values being corrected?" })));
}
