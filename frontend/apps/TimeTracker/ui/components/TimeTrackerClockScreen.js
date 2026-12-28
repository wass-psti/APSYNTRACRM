import {
  createElement as h,
  Fragment,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { TT_LOCATIONS } from "../../../../time-tracker-policy.js";
import {
  isTimeTrackerHomeNoteRequired,
  timeTrackerWorkNoteRule,
} from "../../../../time-tracker-offsite-note.js";
import { formatTimeTrackerDurationMs } from "../../../../time-tracker-duration-format.js";
import { formatTimeTrackerAutoClockoutTime } from "../../../../time-tracker-auto-clockout.js";
import {
  timeTrackerClockModel,
  timeTrackerGoalRemaining,
  TT_SELF_CLOCK_OUT_NOTE,
} from "../../../../time-tracker-ui.js";
import {
  TimeTrackerHeader,
  TimeTrackerNavigation,
  TimeTrackerPageHeading,
  TimeTrackerNotices,
  TimeTrackerFooter,
} from "./TimeTrackerOverview.js";

const div = (className, ...children) => h("div", { className }, ...children);
const span = (className, text) => h("span", { className }, text);
const button = (label, action, props = {}) =>
  h("button", { type: "button", "data-action": action, ...props }, label);
const status = (className, text) =>
  h("p", { className, role: "status", "aria-live": "polite" }, text);

function ClockBanner({ referenceShell, displayName, access, greeting, busy }) {
  const name = referenceShell
    ? String(displayName || "")
        .trim()
        .split(/\s+/)[0] || "there"
    : displayName ||
      (access?.moduleRole === "System Admin"
        ? "System admin"
        : access?.moduleRole) ||
      "";
  const welcome = h(
    "h2",
    { className: "tt-reference-welcome" },
    h("span", { "data-tt-welcome-greeting": "" }, greeting),
    " ",
    name,
    referenceShell ? "!" : "",
  );
  if (!referenceShell) return welcome;
  const art = (file, className, width, height) =>
    h("img", {
      src: "./frontend/assets/tt-banners/" + file + ".svg",
      className,
      width,
      height,
      alt: "",
      "aria-hidden": true,
      decoding: "async",
      draggable: false,
    });
  return h(
    Fragment,
    null,
    h(
      "header",
      {
        className: "tt-page-banner tt-clock-banner",
        "data-tt-banner": "clock",
      },
      art("waves", "tt-page-banner-waves", 1000, 140),
      art("clock", "tt-page-banner-icon", 120, 100),
      welcome,
      h(
        "p",
        { className: "tt-page-subtitle" },
        "Start or end your attendance session.",
      ),
    ),
    button("Refresh attendance", "tt-refresh", {
      className: "tt-reference-refresh",
      disabled: busy,
    }),
  );
}

function deadlineText(deadline, now) {
  const seconds = Math.max(
    0,
    Math.floor((Date.parse(deadline) - now.getTime()) / 1000),
  );
  if (Date.parse(deadline) <= now.getTime()) return "Due now";
  return [
    Math.floor(seconds / 3600),
    Math.floor((seconds % 3600) / 60),
    seconds % 60,
  ]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

function SessionProgress({ model, now }) {
  const {
    active,
    session,
    goalTargetMs,
    goalLabel,
    autoDeadline,
    autoClockout,
    autoUnavailable,
    autoLabel,
  } = model;
  if (!active) return null;
  return div(
    "tt-session-progress-wrap",
    div(
      "tt-session-ring",
      h(
        "svg",
        { viewBox: "0 0 128 128", focusable: "false", "aria-hidden": true },
        h("circle", {
          className: "tt-session-ring-track",
          cx: 64,
          cy: 64,
          r: 54,
        }),
        h("circle", {
          id: "tt-session-progress",
          className: "tt-session-ring-progress",
          cx: 64,
          cy: 64,
          r: 54,
          strokeDasharray: "339.292",
          strokeDashoffset: (339.292 * (1 - session.progress)).toFixed(3),
        }),
      ),
      h(
        "div",
        {
          className: "tt-compact-elapsed",
          role: "timer",
          "aria-label": "Elapsed time for active attendance session",
        },
        h("span", null, "Elapsed this session"),
        h(
          "strong",
          {
            id: "tt-session-elapsed",
            "data-clock-in": active.clockIn,
            "data-goal-target-ms": goalTargetMs,
          },
          session.label,
        ),
        span("tt-session-goal", "of " + goalLabel),
      ),
    ),
    h(
      "p",
      { className: "tt-active-copy" },
      "Started ",
      formatTimeTrackerAutoClockoutTime(active.clockIn),
      h(
        "span",
        { "data-tt-auto-clockout-inline": "", hidden: !autoDeadline },
        " · auto clock-out ",
        h(
          "strong",
          { "data-tt-auto-clockout-inline-time": "" },
          autoDeadline ? formatTimeTrackerAutoClockoutTime(autoDeadline) : "",
        ),
      ),
      " · ",
      h(
        "span",
        {
          "data-tt-goal-remaining": active.clockIn,
          "data-tt-goal-target-ms": goalTargetMs,
        },
        timeTrackerGoalRemaining(active.clockIn, now, goalTargetMs),
      ),
    ),
    span(
      "tt-compact-sr",
      "Elapsed session time includes lunch. Goal progress and total logged exclude the unpaid 12 PM to 1 PM Philippine lunch break.",
    ),
    h(
      "p",
      {
        className:
          "tt-clock-hint tt-auto-clockout-state" +
          (!autoUnavailable && autoClockout?.status === "MONITORING"
            ? " tt-compact-sr"
            : ""),
        role: "status",
        hidden: !autoClockout && !autoUnavailable,
      },
      h("span", { "data-tt-auto-clockout-label": "" }, autoLabel),
      autoDeadline &&
        h(
          "span",
          { "data-tt-auto-clockout-deadline-group": "" },
          h(
            "strong",
            { "data-tt-auto-clockout-time": "" },
            formatTimeTrackerAutoClockoutTime(autoDeadline),
          ),
          " · ",
          h(
            "span",
            {
              "data-tt-auto-clockout-countdown": "",
              "data-deadline": autoDeadline,
            },
            deadlineText(autoDeadline, now),
          ),
          " remaining",
        ),
    ),
  );
}

function ClockDashboard({ model, now }) {
  const { t, active, todayRows, credited } = model;
  const live =
    active &&
    todayRows.some((row) => row.id === active.id && row.creditedMs === null);
  return h(
    "section",
    {
      className: "tt-time-dashboard",
      "aria-label": "Live time and attendance summary",
    },
    h(
      "div",
      { className: "tt-time-scene", "aria-hidden": true },
      h("div", { className: "tt-pixi-backdrop", "data-pixi": "fallback" }),
      span("tt-time-orbit tt-time-orbit-outer"),
      span("tt-time-orbit tt-time-orbit-inner"),
      span("tt-time-orbit tt-time-orbit-horizon"),
    ),
    div(
      "tt-time-dashboard-head",
      h(
        "span",
        { className: "tt-dashboard-kicker" },
        "APSYNTRA ",
        span("tt-kicker-separator", "/"),
        " TIMEKEEPING",
      ),
      span("tt-timezone-pill", "UTC +08:00"),
    ),
    div(
      "tt-clock-hero",
      span("tt-clock-eyebrow", "PHILIPPINE STANDARD TIME"),
      h(
        "h3",
        { id: "tt-clock-greeting", className: "tt-compact-sr" },
        t.greeting,
      ),
      div("tt-compact-header", h("p", { id: "tt-clock-date" }, t.day)),
      h(
        "div",
        {
          className: "tt-clock-face",
          role: "timer",
          "aria-label": "Current Philippine time",
        },
        h("span", { id: "tt-clock-hours" }, t.hours),
        h("span", { className: "tt-clock-colon", "aria-hidden": true }, ":"),
        h("span", { id: "tt-clock-minutes" }, t.minutes),
        h(
          "span",
          { className: "tt-clock-suffix" },
          h("span", { id: "tt-clock-seconds" }, t.seconds),
          h("span", { id: "tt-clock-period" }, t.period),
        ),
      ),
      span("tt-idle-badge " + (active ? "tt-badge-active" : ""), model.status),
      h(
        "p",
        { className: "tt-clock-source" },
        "Live device time displayed in the organization’s timezone",
      ),
    ),
    h(SessionProgress, { model, now }),
    div("tt-dashboard-section-label", "TODAY’S ATTENDANCE"),
    h(
      "div",
      { className: "tt-session-summary", "aria-label": "My attendance today" },
      h(
        "div",
        null,
        h("span", null, "Sessions today"),
        h("strong", null, todayRows.length),
      ),
      h(
        "div",
        live
          ? {
              "data-tt-live-total": active.clockIn,
              "data-credited-base": todayRows
                .filter((row) => row.id !== active.id)
                .reduce((sum, row) => sum + (row.creditedMs || 0), 0),
            }
          : {},
        h("span", null, "Total logged"),
        h("strong", null, formatTimeTrackerDurationMs(credited)),
      ),
    ),
    h(
      "p",
      { className: "tt-dashboard-source" },
      "Attendance totals use your authorized TimeTracker records.",
    ),
  );
}

function ClockForm({ model, screen }) {
  const {
    active,
    clockOutDue,
    employeeDepartment,
    showActiveHomeNote,
    adminLogged,
    writeReady,
  } = model;
  const [location, setLocation] = useState(model.location);
  const [draft, setDraft] = useState(screen.workPlanDraft || "");
  const [signedNote, setSignedNote] = useState(active?.workNote || "");
  const [invalid, setInvalid] = useState(false);
  const noteRef = useRef(null);
  const formRef = useRef(null);
  // CP-TT-FIELD-LOCATION-01: the shared rule labels one note field per work location.
  const noteRule = screen.ojtMode
    ? timeTrackerWorkNoteRule(location)
    : timeTrackerWorkNoteRule(
        location,
        model.access?.email,
        model.access?.userId,
      );
  const activeNoteRule = screen.ojtMode
    ? timeTrackerWorkNoteRule(active?.location)
    : timeTrackerWorkNoteRule(
        active?.location,
        model.access?.email,
        model.access?.userId,
      );
  const requireHomeNote = !active && !clockOutDue && noteRule.required;
  const noteRuleShown = active ? activeNoteRule : noteRule;
  const noteValue = active ? signedNote : draft;
  useLayoutEffect(() => {
    const node = formRef.current;
    const changeLocation = (event) => setLocation(event.detail);
    node.addEventListener("tt-clock-location", changeLocation);
    return () => node.removeEventListener("tt-clock-location", changeLocation);
  }, []);
  useLayoutEffect(() => {
    if (
      active &&
      noteRef.current?.ownerDocument.activeElement !== noteRef.current
    )
      setSignedNote(active.workNote || "");
  }, [active]);
  useLayoutEffect(() => {
    noteRef.current?.setCustomValidity(
      requireHomeNote && draft && !draft.trim() ? noteRule.message : "",
    );
    if (!requireHomeNote || draft.trim()) setInvalid(false);
  }, [requireHomeNote, draft, noteRule.message]);
  const {
    busy,
    clockPending,
    clockPendingAction,
    ojtMode,
    geoPromptVisible,
    clockStage,
  } = screen;
  const {
    expected,
    canChangeShift,
    shiftChoice,
    regularHint,
    autoClockoutPending,
    autoClockoutConfirmPending,
  } = model;
  const automaticPending = autoClockoutPending || autoClockoutConfirmPending;
  const start = expected && formatTimeTrackerAutoClockoutTime(expected);
  const label =
    (busy &&
      {
        "auto-location": "Getting GPS for automatic clock-out…",
        "auto-saving": "Completing automatic clock-out…",
        location: "Getting GPS…",
        saving: "Saving securely…",
        verifying: "Verifying record…",
      }[clockStage]) ||
    (clockOutDue
      ? "Clock out"
      : active
        ? "End session"
        : shiftChoice
          ? "Start my " + start + " shift"
          : "Start session");
  return h(
    "form",
    { id: "tt-clock-form", ref: formRef },
    automaticPending
      ? status(
          "tt-clock-hint",
          "Automatic clock-out is pending. TimeTracker is obtaining a fresh GPS location and will complete this without a manual action.",
        )
      : clockOutDue
        ? null
        : active
          ? h(
              "div",
              {
                className: "tt-active-session-context",
                "aria-label": "Active attendance details",
              },
              h(
                "div",
                null,
                h("span", null, "⌖ Location"),
                h(
                  "strong",
                  null,
                  active.location === "Offsite (Home)"
                    ? "Offsite · Home"
                    : active.location,
                ),
              ),
              h(
                "div",
                null,
                h("span", null, "▦ Department"),
                h("strong", null, active.department),
              ),
            )
          : h(
              Fragment,
              null,
              h(
                "label",
                { htmlFor: "tt-location" },
                "Work Location",
                h(
                  "select",
                  {
                    id: "tt-location",
                    name: "tt-location",
                    required: true,
                    value: location,
                    onChange: (event) => setLocation(event.target.value),
                  },
                  h("option", { value: "" }, "Select location…"),
                  ...TT_LOCATIONS.map((value) =>
                    h("option", { key: value, value }, value),
                  ),
                ),
              ),
              div(
                "tt-quick-location",
                h("span", null, "Quick select"),
                ...[
                  ["Office-Base Duty", "◴  Office"],
                  ["Offsite (Home)", "⌖  Home"],
                ].map(([value, text]) =>
                  button(text, "tt-location-shortcut", {
                    key: value,
                    "data-location": value,
                    "aria-pressed": location === value,
                    className: location === value ? "is-selected" : "",
                  }),
                ),
              ),
              h(
                "div",
                {
                  className: "tt-employee-department",
                  "aria-label": "Assigned employee department",
                },
                h("span", null, "Department"),
                h("strong", null, employeeDepartment || "Not assigned"),
                !employeeDepartment &&
                  h(
                    "small",
                    null,
                    "Ask your TimeTracker administrator to assign your department before clocking in.",
                  ),
              ),
            ),
    h(
      "label",
      {
        htmlFor: "tt-note",
        className: "tt-note-field",
        id: "tt-note-wrap",
        hidden:
          automaticPending || !(active ? showActiveHomeNote : requireHomeNote),
        "data-tt-note-kind": noteRuleShown.kind || "",
      },
      h("span", { id: "tt-note-label" }, noteRuleShown.label),
      !active &&
        h(
          "span",
          { id: "tt-note-requirement" },
          requireHomeNote ? " (required)" : " (optional)",
        ),
      h("textarea", {
        id: "tt-note",
        required: !active && requireHomeNote,
        readOnly: Boolean(active),
        ref: noteRef,
        value: noteValue,
        "aria-invalid": invalid ? true : undefined,
        ...(active
          ? {
              "data-tt-synced-work-note": signedNote,
              onBlur: () => setSignedNote(active.workNote || ""),
            }
          : {
              onChange: (event) => setDraft(event.target.value),
              onInvalid: () => setInvalid(true),
            }),
        maxLength: 500,
        rows: noteRuleShown.kind === "field-location" ? 2 : 3,
        "aria-describedby": "tt-work-plan-validation",
        placeholder: noteRuleShown.placeholder,
      }),
      h(
        "span",
        {
          id: "tt-work-plan-validation",
          className: "tt-work-plan-validation",
          role: "alert",
          hidden: !invalid || !requireHomeNote,
        },
        noteRule.message,
      ),
    ),
    geoPromptVisible &&
      h(
        "div",
        {
          className:
            "tt-location-readiness " +
            (model.locationEnabled
              ? "is-ready"
              : model.geoWarning
                ? "needs-action"
                : "needs-permission"),
          role: "status",
          "aria-live": "polite",
        },
        h(
          "span",
          { className: "tt-location-indicator", "aria-hidden": true },
          model.locationEnabled ? "✓" : "⌖",
        ),
        div(
          "tt-location-content",
          h("strong", null, model.geoTitle),
          h("p", null, model.geoDescription),
        ),
      ),
    automaticPending
      ? null
      : clockPending
        ? h(
            Fragment,
            null,
            status(
              "tt-clock-hint",
              (clockPendingAction === "clock-in" ? "Clock-in" : "Clock-out") +
                " status needs verification. A second attendance write is blocked until a fresh signed read confirms the result.",
            ),
            button(
              "Verify session status",
              ojtMode ? "tt-refresh" : "tt-clock-verify",
              { className: "tt-start-button", disabled: busy },
            ),
          )
        : clockOutDue
          ? h(
              Fragment,
              null,
              button(label, "tt-clockout-confirm", {
                className: "tt-start-button",
                value: "clock-out",
                disabled: Boolean(busy),
              }),
              h("p", { className: "tt-clock-hint" }, clockOutDue.hint),
            )
          : h(
              "button",
              {
                className: "tt-start-button",
                ...(ojtMode
                  ? { type: "button", "data-action": "tt-ojt-clock" }
                  : { type: "submit", name: "tt-action" }),
                "data-tt-shift": shiftChoice ? "changed" : undefined,
                value: active ? "clock-out" : "clock-in",
                disabled: Boolean(
                  busy ||
                  !writeReady ||
                  (!active && !employeeDepartment) ||
                  adminLogged,
                ),
              },
              label,
            ),
    shiftChoice &&
      !automaticPending &&
      h(
        Fragment,
        null,
        h(
          "small",
          { className: "tt-clock-hint" },
          "Late after " +
            start +
            ". Ends 10 hours after the later of this time or clock-in (1-hour break).",
        ),
        h(
          "button",
          {
            className: "tt-secondary-button",
            type: "submit",
            name: "tt-action",
            value: "clock-in",
            "data-tt-shift": "regular",
            disabled: Boolean(
              busy || !writeReady || !employeeDepartment || adminLogged,
            ),
          },
          "Start regular shift",
        ),
        h("small", { className: "tt-clock-hint" }, regularHint),
      ),
    !ojtMode &&
      expected &&
      !shiftChoice &&
      status("tt-clock-hint", "Changed shift · " + start + " PHT"),
    canChangeShift &&
      h(
        Fragment,
        null,
        button("Change Shift", "tt-change-shift", {
          className: "tt-secondary-button",
          disabled: Boolean(busy),
        }),
        h(
          "small",
          { className: "tt-clock-hint" },
          "For today only. Pick a later start time. Saving the change requires GPS.",
        ),
      ),
    adminLogged &&
      !clockOutDue &&
      !automaticPending &&
      h(
        "p",
        {
          className: "tt-write-restriction",
          role: "status",
          "data-tt-admin-logged": "",
        },
        "HR or a System Admin already recorded your attendance for today (",
        formatTimeTrackerAutoClockoutTime(adminLogged.clockIn),
        adminLogged.clockOut
          ? " – " + formatTimeTrackerAutoClockoutTime(adminLogged.clockOut)
          : "",
        "). Ask them to correct that log if it needs changes.",
      ),
    !writeReady &&
      status(
        "tt-write-restriction",
        "Live writes remain disabled until server-side offsite work-note, dedicated-board authorization and audit logging are accepted.",
      ),
  );
}

function ClockConsole({ model, screen }) {
  const {
    active,
    clockOutDue,
    selfClockOut,
    autoClockoutPending,
    autoClockoutConfirmPending,
  } = model;
  const automaticPending = autoClockoutPending || autoClockoutConfirmPending;
  return h(
    "section",
    {
      className:
        "tt-clock-card tt-attendance-console" +
        (active ? " tt-compact-active" : ""),
      "aria-label": "Attendance clock form",
    },
    screen.success &&
      h(
        "div",
        {
          className: "tt-clock-confirmed",
          role: "status",
          "aria-live": "polite",
        },
        h(
          "span",
          { className: "tt-clock-confirmed-icon", "aria-hidden": true },
          "✓",
        ),
        h(
          "div",
          null,
          h(
            "strong",
            null,
            /^automatic clock[- ]out/i.test(screen.success)
              ? "Automatic clock-out confirmed"
              : /^clock out/i.test(screen.success) ||
                  screen.success.startsWith(
                    "Attendance closed on the server.",
                  ) ||
                  screen.success.startsWith(
                    "This attendance session was closed manually",
                  )
                ? "Successfully clocked out"
                : "Successfully clocked in",
          ),
          h("p", null, screen.success),
        ),
      ),
    screen.clockCorrectionNotice &&
      status("tt-clock-sync-status", screen.clockCorrectionNotice),
    div(
      "tt-console-kicker",
      h("span", { className: "tt-console-kicker-mark", "aria-hidden": true }),
      " ATTENDANCE CONTROL",
    ),
    !active &&
      div(
        "tt-clock-card-head",
        h(
          "h4",
          null,
          automaticPending
            ? "Automatic clock-out pending"
            : clockOutDue
              ? clockOutDue.title
              : "Ready to start",
        ),
      ),
    h(
      "p",
      {
        className: "tt-console-description",
        role: clockOutDue || automaticPending ? "status" : undefined,
      },
      automaticPending
        ? autoClockoutPending
          ? "The scheduled automatic clock-out is pending. A fresh GPS fix will complete it without a manual action."
          : "The previous automatic clock-out is awaiting GPS confirmation. TimeTracker will complete it automatically."
        : clockOutDue
          ? clockOutDue.description
          : active
            ? selfClockOut
              ? TT_SELF_CLOCK_OUT_NOTE
              : "End the current signed attendance session using a fresh GPS fix."
            : "GPS is requested when you change shift, start or end a session.",
    ),
    h(ClockForm, {
      key: (screen.identityKey || "") + ":" + (active?.id || "idle"),
      model,
      screen,
    }),
  );
}

export function TimeTrackerClockScreen(screen) {
  const {
    snapshot,
    referenceShell,
    navigation,
    busy,
    error,
    displayName,
    ojtMode,
  } = screen;
  const stageRef = useRef(null);
  const [tick, setTick] = useState(null);
  useLayoutEffect(() => {
    const node = stageRef.current;
    const onTick = (event) => setTick(event.detail);
    node.addEventListener("tt-clock-tick", onTick);
    return () => node.removeEventListener("tt-clock-tick", onTick);
  }, []);
  const now = new Date(tick ?? screen.now ?? Date.now());
  const model = timeTrackerClockModel(
    snapshot,
    busy,
    now,
    screen.clockPending,
    screen.clockPendingAction,
    screen.locationPreference,
    screen,
  );
  return h(
    "section",
    {
      className: "tt-native",
      "aria-label": "TimeTracker attendance application",
    },
    h(
      "div",
      {
        className: "fm1-app tt-application",
        "data-tt-view": "clock",
        "data-tt-application-root": "",
        ...(referenceShell ? { "data-tt-reference-shell": "" } : {}),
      },
      !referenceShell &&
        h(TimeTrackerHeader, { access: snapshot.access, busy, view: "clock" }),
      h(TimeTrackerNavigation, { busy, navigation, view: "clock" }),
      h(TimeTrackerPageHeading, { busy, view: "clock" }),
      !model.writeReady && h(TimeTrackerNotices, { busy, writeReady: false }),
      busy &&
        status("tt-clock-sync-status", "Synchronizing signed attendance…"),
      error &&
        h(
          "div",
          { className: "tt-feedback tt-feedback-error", role: "alert" },
          error,
        ),
      h(
        "div",
        {
          ref: stageRef,
          className: "tt-clock-stage tt-command-center",
          "data-tt-react-clock": "",
        },
        h(ClockBanner, {
          referenceShell,
          displayName,
          access: snapshot.access,
          greeting: model.t.greeting,
          busy,
        }),
        h(
          "div",
          {
            className: "tt-command-layout tt-clock-compact",
            "data-session-state": model.active ? "active" : "idle",
          },
          h(ClockDashboard, { model, now }),
          h(ClockConsole, { model, screen }),
          h(
            "p",
            { className: "tt-clock-footnote" },
            model.writeReady
              ? "Session is secured with a fresh GPS fix on start and end."
              : "Clock actions require signed workspace and backend verification.",
          ),
          screen.gpsDiagnosticsAvailable &&
            !ojtMode &&
            div(
              "tt-gps-diagnostics-tools",
              button("Copy GPS diagnostics", "tt-gps-diagnostics-copy", {
                className: "tt-secondary-button",
              }),
              h(
                "small",
                null,
                "Local browser diagnostics only. Precise coordinates are excluded.",
              ),
            ),
        ),
      ),
      h(TimeTrackerFooter),
    ),
  );
}
