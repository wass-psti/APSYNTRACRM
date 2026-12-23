import { h, AdminForm, inputField, selectField } from "./TimeTrackerLogAdminFields.js";
import { LogAvatar } from "./TimeTrackerLogRegister.js";
import { manualAttendanceEditorModel } from "../../time-tracker-manual-attendance-ui.js";
import { TT_MANUAL_LOCATIONS } from "../../time-tracker-manual-attendance.js";
import { formatTimeTrackerDateTime } from "../../../../time-tracker-time-format.js";
import { StandardAttendanceEditor, ManualClockOutEditor, OjtAttendanceEditor } from "./TimeTrackerLogCorrectionEditors.js";

export function ManualAttendanceEditor({ editor, busy, error, now }) {
  const model = manualAttendanceEditorModel({ editor, now });
  if (!model) return null;
  const { today, d, date, policy, status, completed, clockOutMode, location, offsite, noteRule, noteLabel, ready, warning, employee, policyText } = model;
  const actual = completed && clockOutMode === "actual";
  const roster = (editor.roster || []).filter(member => member.active).map(member => ({ value: member.type + ":" + member.id, label: member.name }));
  const options = TT_MANUAL_LOCATIONS.map(value => ({ value, label: value === "Offsite (Home)" ? "Offsite – Home" : value }));
  return h(AdminForm, {
    title: "Add Attendance Log", description: "Log attendance on behalf of an employee who could not clock in from their device.",
    busy, error, backdropClass: "tt-manual-attendance-backdrop", headingClass: "tt-manual-attendance-heading", icon: "add",
    formProps: { "data-mode": "manual", "data-tt-manual-attendance": "", "aria-describedby": "tt-manual-policy" },
    warning: h("p", { className: "tt-admin-error", role: "status", "data-tt-manual-readiness-warning": "", hidden: !warning }, warning),
    submitDisabled: !ready || busy, submitLabel: busy ? "Saving Attendance Log…" : "Save Attendance Log",
    footnote: completed ? "Completed logs are kept as HR records. A log for today stops the employee from clocking in again today." : "The log appears on the employee’s Clock; they can clock out from their own screen."
  },
    selectField("Employee", "employee", roster, employee, { emptyLabel: "Select employee…", className: "tt-admin-field tt-manual-employee-field" }),
    h("div", { className: "tt-admin-grid tt-admin-grid-two tt-manual-form-grid" },
      inputField("Attendance date", "date", date, { type: "date", required: true, max: today, "data-previous-date": date }),
      inputField("Clock-in time", "clockInTime", d.clockInTime || "", { type: "time", required: true }),
      selectField("Session status", "status", [{ value: "active", label: "Active / Ongoing", disabled: !policy.activeAllowed }, { value: "completed", label: "Completed", disabled: !policy.historicalAllowed }], status),
      selectField("Work location", "location", options, location)),
    h("div", { className: "tt-manual-history", "data-tt-manual-history": "", hidden: !completed },
      h("label", { className: "tt-admin-field", "data-tt-manual-clockout-mode": "", hidden: !completed },
        h("span", null, "Historical clock-out method"),
        h("select", { name: "clockOutMode", defaultValue: clockOutMode, disabled: !completed },
          h("option", { value: "standard" }, "Standard · 9 credited hours (lunch excluded)"), h("option", { value: "actual" }, "Enter actual clock-out time"))),
      h("div", { className: "tt-admin-grid tt-admin-grid-two", "data-tt-manual-out": "", hidden: !actual },
        inputField("Actual clock-out date", "clockOutDate", actual ? d.clockOutDate || date : "", { type: "date", min: date, max: today, required: actual, disabled: !actual }),
        inputField("Actual clock-out time", "clockOutTime", actual ? d.clockOutTime || "" : "", { type: "time", required: actual, disabled: !actual }))),
    h("label", { className: "tt-admin-field tt-manual-work-note", "data-tt-manual-work-note": "", hidden: !offsite, "data-tt-note-kind": noteRule.kind || "" },
      h("span", null, h("span", { "data-tt-manual-note-label": "" }, noteLabel), " ", h("span", { className: "tt-manual-required", "data-tt-manual-note-required": "", hidden: !noteRule.required }, "Required")),
      h("textarea", { name: "workNote", maxLength: 500, required: noteRule.required, placeholder: offsite ? noteRule.placeholder : "", defaultValue: d.workNote || "" })),
    h("label", { className: "tt-admin-field tt-manual-reason-field" }, h("span", null, "Reason for manual entry"), h("textarea", { name: "reason", maxLength: 500, rows: 2, required: true, defaultValue: d.reason || "" })),
    h("p", { className: "tt-manual-policy", id: "tt-manual-policy", "data-tt-manual-policy": "" }, policyText));
}
export function LogDeleteDialog({ confirmation, busy }) {
  const ids = Array.isArray(confirmation?.recordIds) ? confirmation.recordIds : [];
  if (!ids.length) return null;
  const records = Array.isArray(confirmation.records) ? confirmation.records : [];
  const bulk = ids.length > 1;
  const names = records.slice(0, 4).map(record => record?.name || record?.ownerName || "Attendance record");
  const extra = Math.max(0, ids.length - names.length);
  const button = (text, action, props = {}) => h("button", { type: "button", "data-action": action, disabled: busy, ...props }, text);
  return h("div", { className: "tt-admin-delete-backdrop", "data-tt-admin-delete-backdrop": "" },
    h("section", { className: "tt-admin-delete-dialog", role: "alertdialog", "aria-modal": true, "aria-labelledby": "tt-admin-delete-title", "aria-describedby": "tt-admin-delete-description", tabIndex: -1, "data-tt-admin-dialog": "" },
      button("×", "tt-log-admin-delete-cancel", { className: "tt-admin-close tt-admin-reference-delete-close", "aria-label": "Close confirmation" }),
      h("div", { className: "tt-admin-delete-icon", "aria-hidden": true }, "!"),
      h("span", { className: "tt-admin-eyebrow" }, "SYSTEM ADMIN · RECORD REMOVAL"),
      h("h3", { id: "tt-admin-delete-title" }, bulk ? "Delete selected attendance records" : confirmation.ojt ? "Delete OJT attendance record" : "Delete attendance record"),
      h("p", { id: "tt-admin-delete-description" }, (bulk ? "You are about to remove " + ids.length + " attendance records." : "You are about to remove this attendance record.") + (confirmation.ojt ? " The OJT attendance record will be removed, but its before/after evidence is retained in the private audit history." : " The records will disappear from the TimeTracker Log and their linked attendance-board projection. This action cannot be undone from the Log.")),
      names.length > 0 && (!bulk ? h("div", { className: "tt-admin-delete-records tt-admin-reference-delete-person" },
        h(LogAvatar, { row: { name: names[0] }, className: "tt-admin-record-avatar" }), h("div", null, h("strong", null, names[0]), h("small", null, formatTimeTrackerDateTime(typeof records[0]?.clockIn === "string" ? records[0].clockIn : records[0]?.clockIn?.timestamp)))) :
        h("div", { className: "tt-admin-delete-records" }, h("span", null, "Selected records"), h("ul", null, names.map((name, index) => h("li", { key: index }, name)), extra > 0 && h("li", null, "and " + extra + " more")))),
      h("div", { className: "tt-admin-delete-audit-note" }, h("strong", null, "Audit evidence is retained"), h("span", null, "The private administrative before/after audit history is not deleted.")),
      confirmation.error && h("p", { className: "tt-admin-error", role: "alert" }, confirmation.error),
      h("footer", { className: "tt-admin-delete-actions" }, button("Cancel", "tt-log-admin-delete-cancel"),
        button(busy ? "Deleting…" : bulk ? "Delete " + ids.length + " records" : "Delete record", "tt-log-admin-delete-confirm", { className: "tt-admin-delete-confirm", disabled: busy || !!(confirmation.ojt && (!Number.isSafeInteger(confirmation.revision) || confirmation.revision < 1)) }))));
}
export function LogAdminDialogs({ screen }) {
  const editor = screen.adminEditor;
  if (screen.adminDeleteConfirm) return h(LogDeleteDialog, { confirmation: screen.adminDeleteConfirm, busy: screen.adminBusy });
  if (!editor) return null;
  const props = { editor, busy: screen.adminBusy, error: screen.adminError, now: screen.now,
    directory: screen.adminDirectory || [], departments: screen.adminDepartments || [] };
  const key = [editor.mode, editor.timeOnly, editor.manualClockout, editor.ojt, ...(editor.recordIds || []), editor.ojt ? editor.revision : ""].join(":");
  if ((screen.adminFullAccess || screen.adminCanCreate) && editor.manualClockout) return h(ManualClockOutEditor, { ...props, key });
  if ((screen.adminFullAccess || screen.adminCanCreate) && editor.mode === "manual") return h(ManualAttendanceEditor, { ...props, key });
  if (editor.ojt) return h(OjtAttendanceEditor, { ...props, key });
  return h(StandardAttendanceEditor, { ...props, key });
}
