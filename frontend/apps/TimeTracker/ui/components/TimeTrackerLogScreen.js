import { createElement as h, Fragment } from "react";
import { TimeTrackerHeader, TimeTrackerNavigation, TimeTrackerFooter } from "./TimeTrackerOverview.js";
import { TimeTrackerLogRegister, LogAvatarPaths } from "./TimeTrackerLogRegister.js";
import { LogRecordDetails, LogDetailDialog, LogInsights } from "./TimeTrackerLogDetails.js";
import { LogAdminDialogs } from "./TimeTrackerLogAdminDialogs.js";

function LogBanner() {
  const artPath = "./frontend/assets/tt-banners/";
  return h("header", { className: "tt-page-banner", "data-tt-banner": "log" },
    h("img", { className: "tt-page-banner-waves", src: artPath + "waves.svg", alt: "", "aria-hidden": true, width: 1000, height: 140, decoding: "async", draggable: false }),
    h("img", { className: "tt-page-banner-icon", src: artPath + "log.svg", alt: "", "aria-hidden": true, width: 120, height: 100, decoding: "async", draggable: false }),
    h("h2", { className: "tt-page-title", "data-tt-page-title": "" }, "Attendance Log"),
    h("p", { className: "tt-page-subtitle" }, "Review attendance history and attendance evidence."));
}
function LogLoading() {
  return h("section", { className: "tt-log tt-log-command", "aria-label": "Attendance Log", "data-tt-log-reference": "", "aria-busy": true },
    h("header", { className: "tt-log-reference-header" }, h("h2", null, "Attendance Log")),
    h("div", { className: "tt-log-entry-status", role: "status", "aria-live": "polite" },
      h("span", { className: "tt-inline-spinner", "aria-hidden": true }), "Loading attendance sessions…"));
}
export function TimeTrackerLogScreen(screen) {
  const { snapshot, referenceShell, navigation, busy, error, success, identityKey, now = new Date() } = screen;
  return h(LogAvatarPaths.Provider, { value: screen.avatarPaths || null },
    h("section", { className: "tt-native", "aria-label": "TimeTracker attendance application" },
      h("div", { className: "fm1-app tt-application", "data-tt-view": "log", "data-tt-application-root": "", "data-tt-page-titled": "", "data-tt-react-log": "", ...(referenceShell ? { "data-tt-reference-shell": "" } : {}) },
        !referenceShell && h(TimeTrackerHeader, { access: snapshot?.access, busy, view: "log" }),
        h(TimeTrackerNavigation, { busy, navigation, view: "log" }),
        h(LogBanner),
        error && h("div", { className: "tt-feedback tt-feedback-error", role: "alert" }, error),
        success && h("div", { className: "tt-feedback tt-feedback-success", role: "status" }, success),
        screen.ojtSharedReadUnavailable && h("p", { className: "tt-muted", role: "status" }, "Shared records are unavailable. Only verified personal attendance is available; refresh to retry."),
        screen.ojtPeerReadUnavailable && h("p", { className: "tt-muted", role: "status" }, "OJT intern attendance is temporarily unavailable. Standard attendance remains available; refresh to retry."),
        snapshot?.clockOnly === true ? h(LogLoading) :
          h(TimeTrackerLogRegister, { key: identityKey || "log", screen,
            inlineDetails: row => h(LogRecordDetails, { row, screen }),
            renderExtras: model => h(Fragment, null,
              h(LogInsights, { rows: model.rows, summary: model.summary, now, adminEligible: screen.adminEligible }),
              !screen.adminEditor && !screen.adminDeleteConfirm && h(LogDetailDialog, { row: model.rows.find(row => screen.expandedRecordIds?.includes(row.id)), screen }),
              h(LogAdminDialogs, { screen })) }),
        h(TimeTrackerFooter))));
}
