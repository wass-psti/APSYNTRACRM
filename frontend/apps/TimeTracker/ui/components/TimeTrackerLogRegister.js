import { logShift } from "./TimeTrackerLogShift.js";
import { createElement as h, Fragment, createContext, useContext, useState, useLayoutEffect, useRef } from "react";
import {
  TT_LOG_DEFAULT_FILTERS, TT_LOG_COLUMNS, TT_LOG_QUICK_PICKS, TT_LOG_STATUSES, TT_LOG_SORT_MODES, timeTrackerLogRangeLabel,
  timeTrackerLogModel, timeTrackerLogSearchText, timeTrackerLogWorkDuration,
  timeTrackerLogHours, timeTrackerLogOtState, timeTrackerLogArrival, timeTrackerLogHoursText,
  timeTrackerLogOvertimeText, timeTrackerLogShiftStartNote, timeTrackerLogOtStartNote,
  timeTrackerManualEntryBy,
  logInitials, logRowTime, logRowDate, locationLabel, phtDate
} from "../../../../time-tracker-log.js";
import { memberAvatarUserId } from "../../../../member-avatars.js";
import { isTimeTrackerFieldLocation } from "../../../../time-tracker-offsite-note.js";
import { timeTrackerReportLeaveLabel } from "../../time-tracker-report-leave.js";
import { formatTimeTrackerDurationMs } from "../../../../time-tracker-duration-format.js";
import { clockOutConfirmView } from "../../time-tracker-clockout-confirm.js";
import { timeTrackerHolidayTitle } from "../../time-tracker-holidays.js";
import { timeTrackerSortHeader } from "../../time-tracker-sort-preference.js";

const actionButton = (label, action, props = {}, ...children) =>
  h("button", { type: "button", "data-action": action, ...props }, ...(children.length ? children : [label]));

const iconShapes = {
  filter: ["M4 7h9m4 0h3M4 17h3m4 0h9"],
  chevron: ["m6 9 6 6 6-6"],
  calendar: ["M8 3v4M16 3v4M3.5 10h17"],
  edit: ["M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"],
  delete: ["M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"],
  clear: ["m6 6 12 12M18 6 6 18"],
  add: ["M12 5v14M5 12h14"],
  export: ["M12 4v11m-5-4 5 5 5-5M5 20h14"],
  refresh: ["M20 4v5h-5M20 9a8 8 0 1 0 0 6"],
  info: ["M12 11v5m0-8h.01"],
  search: ["m15.5 15.5 5 5"]
};
export function LogIcon({ name, size }) {
  return h("svg", { ...(size ? { width: size, height: size } : {}), viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, focusable: false },
    (iconShapes[name] || []).map(d => h("path", { key: d, d })),
    name === "filter" && h("circle", { cx: 15, cy: 7, r: 2 }),
    name === "filter" && h("circle", { cx: 9, cy: 17, r: 2 }),
    name === "info" && h("circle", { cx: 12, cy: 12, r: 9 }),
    name === "calendar" && h("rect", { x: 3.5, y: 5, width: 17, height: 15, rx: 2 }),
    name === "search" && h("circle", { cx: 10.5, cy: 10.5, r: 6.5 }));
}
function iconButton(action, label, icon, disabled = false, extraClass = "") {
  return actionButton(label, action, { className: "tt-log-icon " + extraClass, title: label, "aria-label": label, disabled }, h(LogIcon, { name: icon }));
}
/** CP-TT-SORT-PREF-01: Employee header orders sessions by clock-in date, newest or oldest first. */
function LogSortButton({ label, order }) {
  const sort = timeTrackerSortHeader(order);
  return h("button", { type: "button", className: "tt-sort-header", "data-action": "tt-log-sort-toggle", title: sort.title },
    h("span", null, label),
    // Sized and hidden by their own attributes, so the header stays compact even while a
    // long-open tab still has an older stylesheet.
    h("span", { className: "tt-sort-icon-wrap" + (order === "oldest" ? " is-up" : ""), "aria-hidden": true, style: { display: "inline-flex", width: 14, height: 14, flex: "none", transform: order === "oldest" ? "rotate(180deg)" : undefined } }, h(LogIcon, { name: "chevron", size: 14 })),
    h("span", { className: "tt-sr-only", style: srOnly }, ", " + sort.hint));
}
const srOnly = { position: "absolute", width: 1, height: 1, margin: -1, padding: 0, overflow: "hidden", clip: "rect(0, 0, 0, 0)", whiteSpace: "nowrap", border: 0 };
export const LogAvatarPaths = createContext(null);
export function LogAvatar({ row, className = "tt-log-avatar" }) {
  const id = memberAvatarUserId(row.ownerId);
  const avatarPaths = useContext(LogAvatarPaths);
  const path = id && avatarPaths?.get(id);
  const initials = logInitials(row.name);
  return h("span", { className, "aria-hidden": true },
    path ? h("span", { "data-avatar-initials": "", "aria-hidden": true }, initials) : initials,
    path && h("img", { key: path, "data-avatar-current": "", alt: "", hidden: true, "data-avatar-path": path, "data-avatar-user-id": id }));
}
function FilterField({ label, id, choices, value, onChange }) {
  return h("label", { className: "tt-log-filter-field" },
    h("span", null, label),
    h("select", { id, value, onChange: e => onChange(e.target.value) },
      choices.map(([key, text]) => h("option", { key, value: key }, text))));
}
const filterKeys = ["status", "location", "department", "sort"];
function filterDraft(options) {
  return Object.fromEntries(filterKeys.map(key => [key, options[key]]));
}
/** CP-TT-LOG-RANGE-02: one Date Range button; From–To and quick picks open in its popover. Changes go to the app's handlers. */
function LogRange({ range }) {
  const key = range.period + range.start + range.end;
  const set = range.period !== "all";
  const label = timeTrackerLogRangeLabel(range);
  return h("details", { className: "tt-log-range tt-log-range-popover" + (set ? " is-set" : "") },
    h("summary", { className: "tt-log-range-trigger", "aria-label": "Date range, Philippine time: " + label },
      h(LogIcon, { name: "calendar" }), h("span", { className: "tt-log-range-label" }, label), h(LogIcon, { name: "chevron" })),
    h("div", { className: "tt-log-range-panel", role: "group", "aria-label": "Select date range, Philippine time" },
      h("p", { className: "tt-log-range-title" }, "Select range"),
      h("div", { className: "tt-log-range-fields" },
        h("label", { className: "tt-log-range-field" }, h("span", null, "From"),
          h("input", { type: "date", id: "tt-log-from", defaultValue: range.start, max: range.end || undefined, key: "f" + key })),
        h("label", { className: "tt-log-range-field" }, h("span", null, "To"),
          h("input", { type: "date", id: "tt-log-to", defaultValue: range.end, min: range.start || undefined, key: "t" + key }))),
      h("div", { className: "tt-log-range-picks", role: "group", "aria-label": "Quick picks" },
        TT_LOG_QUICK_PICKS.map(([id, text]) => actionButton(text, "tt-log-period-pick", { key: id, className: "tt-log-range-pick" + (range.period === id ? " is-current" : ""), "aria-pressed": range.period === id, "data-period": id }))),
      set && h("div", { className: "tt-log-range-footer" }, actionButton("Clear dates", "tt-log-date-clear", { className: "tt-log-date-clear" }))));
}
export function LogFilters({ model, search, onSearch }) {
  const { options, totals, places, departments } = model;
  const [draft, setDraft] = useState(() => filterDraft(options));
  const draftKey = JSON.stringify(filterDraft(options));
  const committedKey = useRef(draftKey);
  const popover = useRef(null);
  useLayoutEffect(() => {
    if (committedKey.current !== draftKey) {
      committedKey.current = draftKey;
      setDraft(JSON.parse(draftKey));
      if (popover.current) popover.current.open = false;
    }
  }, [draftKey]);
  const update = key => value => setDraft(previous => ({ ...previous, [key]: value }));
  const field = (label, key, choices) => h(FilterField, { label, id: "tt-log-" + key, choices, value: draft[key], onChange: update(key) });
  return h(Fragment, null,
    h("header", { className: "tt-log-reference-header" },
      h("h2", null, "Attendance Log"),
      h("section", { className: "tt-log-controls", "aria-label": "Attendance Log filters" },
        h("label", { className: "tt-log-search" },
          h("span", { className: "tt-log-filter-label" }, "Search employee or department"),
          h(LogIcon, { name: "search" }),
          h("input", { type: "search", id: "tt-log-search", maxLength: 120, value: search, placeholder: "Search employee or department", autoComplete: "off", "data-aps-search-native": "", onChange: e => onSearch(e.target.value) }))),
      options.employeeId && actionButton("Clear employee filter", "tt-log-employee-clear", { className: "tt-log-employee-clear" })),
    h("nav", { className: "tt-log-flat-stats", "aria-label": "Signed attendance history snapshot" },
      [["all", "All sessions", totals.sessions], ["today", "Today", totals.today], ["Completed", "Completed", totals.completed], ["Active", "Active", totals.active]].map(([key, label, count]) =>
        actionButton(label, "tt-log-view", { key, className: "tt-log-view-tab" + (options.view === key ? " is-current" : ""), "aria-pressed": options.view === key, "data-target": key }, label, h("span", null, count))),
      h(LogRange, { range: model.range }),
      h("div", { className: "tt-log-filter-slot" },
        h("details", { className: "tt-log-filter-popover", ref: popover },
          h("summary", { className: "tt-log-filter-trigger" }, h(LogIcon, { name: "filter" }), "Filter", h(LogIcon, { name: "chevron" })),
          h("div", { className: "tt-log-filter-panel" },
            h("div", { className: "tt-log-filter-grid" },
              field("Status", "status", TT_LOG_STATUSES),
              field("Working location", "location", [["all", "All locations"], ...places.map(value => [value, locationLabel(value)])]),
              field("Department", "department", [["all", "All departments"], ...departments.map(value => [value, value])]),
              field("Sort by", "sort", TT_LOG_SORT_MODES),
            ),
            h("div", { className: "tt-log-filter-footer" },
              actionButton("Reset", "tt-log-filter-reset", { onClick: () => { setDraft(filterDraft(TT_LOG_DEFAULT_FILTERS)); if (popover.current) popover.current.open = false; } }),
              actionButton("Apply filters", "tt-log-filter-apply", { onClick: () => { if (popover.current) popover.current.open = false; } })))))));
}
export function LogToolbar({ model, screen }) {
  const { adminFullAccess, adminCanCreate, adminBusy, adminEditor, adminDeleteConfirm, selectedIds = [], busy } = screen;
  const { selectionLabel, editableVisible, standardSelected, visible } = model;
  return h("div", { className: "tt-log-reference-toolbar" },
    adminFullAccess ? h("div", { className: "tt-log-admin-toolbar", role: "region", "aria-label": "System Admin attendance record management" },
      h("div", { className: "tt-log-admin-toolbar-copy" },
        actionButton("Select visible standard employee records", "tt-log-admin-select-visible", { className: "tt-log-checkbox", role: "checkbox", "aria-label": "Select visible standard employee records", "aria-checked": selectionLabel, disabled: !editableVisible || adminBusy }, selectionLabel === "true" ? "✓" : selectionLabel === "mixed" ? "−" : ""),
        h("span", { className: "tt-log-admin-selection-status" }, h("strong", { className: "tt-log-admin-selected" }, selectedIds.length), " selected")),
      h("div", { className: "tt-log-admin-toolbar-actions" },
        iconButton("tt-log-admin-bulk-edit", "Edit selected", "edit", !standardSelected.length || adminBusy),
        iconButton("tt-log-admin-bulk-delete", "Delete selected", "delete", !standardSelected.length || adminBusy, "tt-log-admin-delete"),
        iconButton("tt-log-admin-clear-selection", "Clear selection", "clear", !selectedIds.length || adminBusy))) : h("span"),
    h("div", { className: "tt-log-reference-actions" },
      (adminFullAccess || adminCanCreate) && actionButton("Add Log", "tt-log-admin-add", { className: "tt-log-add", disabled: !!(adminBusy || adminEditor || adminDeleteConfirm) }, h(LogIcon, { name: "add" }), "Add Log"),
      iconButton("tt-log-export", "Export CSV", "export", busy || !visible.length),
      iconButton("tt-refresh", "Refresh attendance", "refresh", busy),
      iconButton("tt-log-insights", "About this page and attendance insights", "info")));
}
/** CP-TT-LOG-HOLIDAY-COL-01: the holiday a log falls on, in its own column after Status. */
function LogHolidayCell({ row }) {
  const holiday = row.holiday;
  if (!holiday) return h("span", { className: "tt-log-row-holiday" });
  return h("span", { className: "tt-log-row-holiday", title: timeTrackerHolidayTitle(holiday) },
    h("span", { className: "tt-log-manual-badge tt-log-holiday tt-log-holiday-" + holiday.tone }, holiday.short),
    h("small", { className: "tt-log-holiday-name" }, holiday.name));
}
/** CP-TT-LOG-LEAVE-01: an approved leave day. Read-only, with no clock times
 * and no detail dialog, because there is no attendance record behind it. */
export function LogLeaveRow({ row, visible }) {
  const label = row.statusLabel || timeTrackerReportLeaveLabel(row);
  const tone = row.leave?.conflict ? "tt-log-badge-unknown" : row.leave?.paid ? "tt-log-badge-leave" : "tt-log-badge-unpaid";
  const hours = formatTimeTrackerDurationMs(Number.isFinite(row.creditedMs) ? row.creditedMs : 0);
  const person = row.name || "Signed member";
  return h("tr", { className: "tt-log-filterable tt-log-leave-row", "data-record-id": row.id, "data-log-search": timeTrackerLogSearchText(row), "data-tt-leave": "true", hidden: !visible },
    h("td", { className: "tt-log-check-cell" }),
    h("td", { colSpan: TT_LOG_COLUMNS.length },
      h("div", { className: "tt-log-row-summary tt-log-leave-summary" },
        h("span", { className: "tt-log-row-clock", title: phtDate(row.clockIn) },
          h("strong", null, "—"), h("span", { className: "tt-log-leave-tag" }, "On leave")),
        h("span", { className: "tt-log-row-person" }, h(LogAvatar, { row }), h("strong", { title: person }, person),
          h("small", { className: "tt-log-row-date" }, logRowDate(row.clockIn))),
        h("span", { className: "tt-log-row-location", title: "Approved leave · no attendance recorded" }, "Leave"),
        h("span", { className: "tt-log-row-department", title: row.department || "Unassigned" }, row.department || "Unassigned"),
        h("span", { className: "tt-log-row-arrival" }, "—"),
        h("span", { className: "tt-log-row-out" }, "—"),
        h("span", { className: "tt-log-row-regular", title: "Approved leave counted as a regular shift" }, h("strong", null, hours)),
        h("span", { className: "tt-log-row-overtime" }, h("strong", null, formatTimeTrackerDurationMs(0))),
        h("span", { className: "tt-log-row-duration", title: "Approved leave counted as a regular shift" }, hours),
        h("span", { className: "tt-log-row-status" }, h("span", { className: "tt-log-badge " + tone, title: label }, label)),
        h(LogHolidayCell, { row }))));
}
export function LogSessionRow({ row, screen, model, visible, inlineDetails }) {
  if (row.leave) return h(LogLeaveRow, { row, visible });
  const shift = logShift(row, screen);
  const selected = screen.selectedIds?.includes(row.id) === true;
  const viewing = screen.expandedRecordIds?.includes(row.id) === true;
  const done = row.status === "Completed";
  const state = row.classification === "Administrative closure" ? "Administrative closure" : done ? "Completed" : row.status === "Active" ? "Active" : "Unknown";
  const approvedOt = row.isOjt && row.shiftPolicy?.policyVersion ? row.shiftPolicy.creditedOtMs > 0 : model.approvedOtRecords.has(row) || row.overtimeMinutes > 0;
  const clockOutText = logRowTime(row.clockOut) + (approvedOt ? " - OT" : "");
  // CP-TT-LOG-03: Arrival, OT Starts, Regular, OT and Total; OT row colours.
  const hours = timeTrackerLogHours(row, model.otDays);
  const otState = timeTrackerLogOtState(row, model.otDays);
  const arrival = timeTrackerLogArrival(row.classification);
  const confirm = clockOutConfirmView(row);
  const person = row.name || "Signed member";
  const location = row.location || "Unspecified";
  const department = row.department || "Unassigned";
  return h("tr", { className: "tt-log-filterable aps-record-selectable" + (selected ? " is-selected board-row-selected" : "") + (viewing ? " is-viewing" : ""), "aria-selected": selected, "data-record-id": row.id, "data-log-search": timeTrackerLogSearchText(row), hidden: !visible },
    h("td", { className: "tt-log-check-cell" }, screen.adminFullAccess && actionButton("Select " + person, "tt-log-row-select", { className: "tt-log-checkbox", role: "checkbox", "aria-checked": selected, "aria-label": "Select " + person, "data-record-id": row.id, disabled: screen.adminBusy }, selected ? "✓" : "")),
    h("td", { colSpan: TT_LOG_COLUMNS.length },
      h("details", { className: "tt-log-detail", "data-record-id": row.id },
        h("summary", { className: "tt-log-row-summary", "data-action": "tt-log-open-detail", "data-record-id": row.id, "aria-haspopup": "dialog", "aria-label": "Open attendance details for " + person },
          h("span", { className: "tt-log-row-clock", title: phtDate(row.clockIn) },
            h("strong", null, logRowTime(row.clockIn)), (row.location === "Offsite (Home)" || isTimeTrackerFieldLocation(row.location)) && row.workNote && h("span", { className: "tt-log-work-plan", title: row.workNote }, row.workNote),
            row.manualEntry && h("span", { className: "tt-log-manual-badge", title: "Manual entry · " + timeTrackerManualEntryBy(row.manualEntry) + (row.manualEntry.reason ? " · " + row.manualEntry.reason : "") }, "Manual · " + row.manualEntry.addedByName)),
          h("span", { className: "tt-log-row-person" }, h(LogAvatar, { row }), h("strong", { title: person }, person), h("small", { className: "tt-log-row-date" }, logRowDate(row.clockIn))),
          h("span", { className: "tt-log-row-location", title: location }, locationLabel(location)),
          h("span", { className: "tt-log-row-department", title: row.isOjt ? "OJT intern · Shared login" : department }, department),
          // CP-TT-LOG-SHIFT-02: a changed shift is shown under Arrival, which it decides.
          h("span", { className: "tt-log-row-arrival" + (arrival === "Late" ? " is-late" : arrival === "On-Time" ? " is-ontime" : "") + (shift ? " has-shift" : ""), title: shift ? (row.classification || "") + " · " + shift.detail : row.classification || "" },
            shift ? h("strong", null, arrival) : arrival,
            shift && h("small", { className: "tt-log-shift-note" }, shift.label)),
          h("span", { className: "tt-log-row-out", title: clockOutText === "—" ? "" : phtDate(row.clockOut) + (approvedOt ? " · Approved OT · " + clockOutText : "") }, clockOutText,
            confirm?.badge && h("span", { className: "tt-log-manual-badge tt-log-clockout-" + confirm.tone, title: confirm.value + " · " + confirm.note }, confirm.badge)),
          h("span", { className: "tt-log-row-regular", title: "Regular hours; unpaid lunch excluded" },
            h("strong", null, timeTrackerLogHoursText(hours.regularMs)),
            timeTrackerLogShiftStartNote(hours.shiftStartAt) && h("small", null, timeTrackerLogShiftStartNote(hours.shiftStartAt))),
          h("span", { className: "tt-log-row-overtime" + (hours.overtimeMs > 0 ? " has-ot" : ""), title: otState === "pending" ? "Overtime pending approval" : "Final overtime added to this log" },
            h("strong", null, timeTrackerLogOvertimeText(hours, otState)),
            timeTrackerLogOtStartNote(hours.otStartAt) && h("small", null, timeTrackerLogOtStartNote(hours.otStartAt))),
          h("span", { className: "tt-log-row-duration", title: "Total work duration; unpaid lunch overlap excluded" }, timeTrackerLogWorkDuration(row)),
          h("span", { className: "tt-log-row-status" }, h("span", { className: "tt-log-badge " + (done ? "tt-log-badge-done" : state === "Active" ? "tt-log-badge-active" : "tt-log-badge-unknown") }, state)),
          h(LogHolidayCell, { row })),
        !viewing && inlineDetails?.(row))));
}
export function LogRecords({ model, screen, inlineDetails }) {
  const visibleIds = new Set(model.visible.map(row => row.id));
  return h("section", { className: "tt-log-panel tt-log-records", "aria-label": "Attendance Records" },
    h(LogToolbar, { model, screen }),
    screen.adminError && !screen.adminEditor && h("p", { className: "tt-log-admin-feedback is-error", role: "alert" }, screen.adminError),
    screen.adminSuccess && h("p", { className: "tt-log-admin-feedback is-success", role: "status" }, screen.adminSuccess),
    model.rows.length ? h("div", { className: "tt-log-day", hidden: !model.visible.length },
      h("div", { className: "tt-log-table-scroll" },
        h("table", { className: "board-table tt-log-table" },
          h("colgroup", null, ["check", ...TT_LOG_COLUMNS.map(([key]) => key)].map(key => h("col", { key, className: "tt-log-col-" + key }))),
          h("thead", null, h("tr", null, h("th", { className: "tt-log-check-heading", "aria-label": "Selection" }),
            TT_LOG_COLUMNS.map(([key, label]) => h("th", { key, ...(key === "person" ? { "aria-sort": timeTrackerSortHeader(model.options.sort).ariaSort } : {}) },
              key === "person" ? h(LogSortButton, { label, order: model.options.sort }) : label, h("span", { className: "tt-log-resize", role: "separator", tabIndex: 0, "aria-orientation": "vertical", "aria-label": "Resize " + label + " column", "aria-valuemin": 96, "aria-valuemax": 960, "aria-valuenow": 160, "data-tt-log-resize": key }))))),
          h("tbody", null, model.rows.map(row => h(LogSessionRow, { key: row.id, row, screen, model, visible: visibleIds.has(row.id), inlineDetails })))))) :
      h("p", { className: "tt-log-empty" }, "No authorized attendance sessions match these filters."),
    model.rows.length > 0 && h("p", { id: "tt-log-empty-search", className: "tt-log-empty", hidden: !!model.visible.length }, "No sessions match the current search."),
    h("p", { className: "tt-log-results-count", role: "status" }, h("span", { id: "tt-log-visible-count" }, model.visible.length), " of ", model.summary.sessions, " authorized sessions"));
}
export function TimeTrackerLogRegister({ screen, inlineDetails, renderExtras }) {
  const options = screen.filters || {};
  const [search, setSearch] = useState(options.search || "");
  const previousSearch = useRef(options.search || "");
  useLayoutEffect(() => {
    if (previousSearch.current !== (options.search || "")) {
      previousSearch.current = options.search || "";
      setSearch(previousSearch.current);
    }
  }, [options.search]);
  const model = timeTrackerLogModel({ ...screen, filters: { ...options, search } });
  return h("section", { className: "tt-log tt-log-command", "aria-label": model.scopeLabel, "data-tt-log-reference": "", "data-tt-react-log-register": "" },
    h(LogFilters, { model, search, onSearch: setSearch }),
    h(LogRecords, { model, screen, inlineDetails }),
    renderExtras?.(model));
}
