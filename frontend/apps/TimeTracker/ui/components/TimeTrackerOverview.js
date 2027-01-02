import { createElement as h, Fragment } from "react";
import {
  filterTimeTrackerOverviewRows,
  manilaDay,
  timeTrackerClockParts,
} from "../../../../time-tracker-overview.js";
import { TT_LOCATIONS } from "../../../../time-tracker-policy.js";
import { formatTimeTrackerDurationMs } from "../../../../time-tracker-duration-format.js";
import { formatTimeTrackerClock } from "../../../../time-tracker-time-format.js";
import {
  memberAvatarPath,
  memberAvatarUserId,
  memberInitials,
} from "../../../../member-avatars.js";
import { timeTrackerReferenceOverviewModel } from "../../../../time-tracker-reference-pages.js";

const LOCATION_LABELS = Object.freeze({
  "Office-Base Duty": "Office-Base Duty",
  "Offsite (Home)": "Offsite (Home)",
  "Local Field Works": "Local field works",
  "Out of Town Assignment": "Out of town assignment",
  "International Field Assignments": "International field assignment",
});

const OVERVIEW_TABS = Object.freeze([
  ["overview", "Overview"],
  ["clock", "Clock"],
  ["employees", "Employees"],
  ["log", "Log"],
  ["ot", "OT"],
  ["leave", "Leave Manager"],
  ["reports", "Reports"],
  ["calendar", "Calendar"],
  ["hours", "My Hours"],
  ["team", "Team"],
  ["monitor", "Monitor"],
  ["gps", "GPS"],
]);

const text = (value) => String(value ?? "");
const hours = formatTimeTrackerDurationMs;
const clockTime = (value) => formatTimeTrackerClock(value);
const locationLabel = (value) => LOCATION_LABELS[value] || value;
const ratio = (value, total) => (total ? Math.round((100 * value) / total) : 0);
const bucket = (value) =>
  "tt-ov-p" + Math.max(0, Math.min(100, Math.round(Number(value) / 5) * 5));

function minutesLabel(value) {
  const minutes = Math.max(0, Math.floor(Number(value) || 0));
  return (
    (minutes >= 60 ? Math.floor(minutes / 60) + "h " : "") +
    (minutes % 60) +
    "m"
  );
}

function timeParts(value) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Manila",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .formatToParts(new Date(value))
    .reduce((parts, part) => {
      parts[part.type] = part.value;
      return parts;
    }, {});
}

function arrivalMinutes(value) {
  const parts = timeParts(value);
  return Number(parts.hour) * 60 + Number(parts.minute);
}

function arrivalPosition(value) {
  return ((arrivalMinutes(value) - 300) / 420) * 100;
}

function memberAvatarElements(name, ownerId) {
  const initials = memberInitials(name);
  const userId = memberAvatarUserId(ownerId);
  const path = userId ? memberAvatarPath(userId) : null;
  const elements = [
    h(
      "span",
      { key: "initials", "data-avatar-initials": "", "aria-hidden": "true" },
      initials,
    ),
  ];

  if (path && userId) {
    elements.push(
      h("img", {
        key: "image",
        "data-avatar-current": "",
        "data-avatar-path": path,
        "data-avatar-user-id": userId,
        alt: "",
        hidden: true,
      }),
    );
  }

  return elements;
}

function MemberAvatar({ name, ownerId }) {
  return h("span", null, ...memberAvatarElements(name, ownerId));
}

function filterChanged(event, key, onFiltersChange) {
  event.stopPropagation();
  if (typeof onFiltersChange === "function") {
    onFiltersChange({ [key]: event.target.value });
  }
}

function CommandSelect({
  id,
  label,
  options,
  value,
  filterKey,
  onFiltersChange,
}) {
  return h(
    "label",
    { htmlFor: id },
    label,
    h(
      "select",
      {
        id,
        value,
        onChange: (event) => filterChanged(event, filterKey, onFiltersChange),
      },
      options.map(([optionValue, optionLabel]) =>
        h("option", { key: optionValue, value: optionValue }, optionLabel),
      ),
    ),
  );
}

export function TimeTrackerHeader({ access, busy, view = "overview" }) {
  const role = access?.moduleRole || "";
  const roleLabel =
    role === "System Admin"
      ? "System admin"
      : role || (busy ? "Checking signed access…" : "Signed access required");
  const initials = role
    ? role
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word.charAt(0).toUpperCase())
        .join("")
    : "—";

  return h(
    "header",
    { className: "tt-app-header fm1-app-header" },
    h("div", {
      className: "tt-pixi-backdrop",
      "aria-hidden": "true",
      "data-pixi": "fallback",
    }),
    h(
      "div",
      { className: "tt-app-brand" },
      h(
        "span",
        { className: "tt-brand-icon", "aria-hidden": "true" },
        h(
          "svg",
          {
            viewBox: "0 0 24 24",
            fill: "none",
            stroke: "currentColor",
            strokeWidth: "1.7",
            strokeLinecap: "round",
            strokeLinejoin: "round",
            focusable: "false",
          },
          h("circle", { cx: "12", cy: "12", r: "9" }),
          h("path", { d: "M12 7v5l3 2" }),
        ),
      ),
      h(
        "div",
        null,
        h(
          "span",
          { className: "fm1-eyebrow" },
          "APSYNTRA CRM · ATTENDANCE OPERATIONS",
        ),
        h("h1", null, "TimeTracker ", h("span", null, "Attendance")),
        h("p", null, "Attendance, scheduling and team management"),
      ),
    ),
    h(
      "div",
      { className: "tt-header-actions fm1-header-status" },
      h(
        "div",
        { className: "tt-header-utilities" },
        view === "clock"
          ? h(
              "button",
              {
                type: "button",
                className: "tt-header-refresh",
                "data-action": "tt-refresh",
                disabled: busy,
                "aria-label": "Refresh TimeTracker attendance",
                title: "Refresh attendance",
              },
              "↻",
            )
          : null,
        h(
          "button",
          {
            type: "button",
            className: "tt-header-link",
            "data-action": "tt-tab",
            "data-target": "hours",
            disabled: busy,
          },
          h(
            "svg",
            {
              viewBox: "0 0 24 24",
              fill: "none",
              stroke: "currentColor",
              strokeWidth: "1.7",
              strokeLinecap: "round",
              strokeLinejoin: "round",
              "aria-hidden": "true",
              focusable: "false",
            },
            h("rect", { x: "3", y: "5", width: "15", height: "15", rx: "2" }),
            h("path", { d: "M7 3v4m7-4v4M3 10h15" }),
            h("circle", { cx: "18", cy: "17", r: "5" }),
            h("path", { d: "M18 14.5V17l1.5 1" }),
          ),
          h("span", null, "My hours"),
          h(
            "span",
            { className: "tt-header-chevron", "aria-hidden": "true" },
            "⌄",
          ),
        ),
      ),
      h(
        "span",
        {
          className: "tt-header-identity",
          title: "Existing centralized TimeTracker role",
        },
        h(
          "span",
          { className: "tt-header-avatar", "aria-hidden": "true" },
          initials,
        ),
        h("span", { className: "tt-header-role" }, roleLabel),
      ),
    ),
  );
}

export function TimeTrackerNavigation({
  busy,
  navigation = {},
  view = "overview",
}) {
  const visibleTabs = OVERVIEW_TABS.filter(
    ([key]) =>
      (key !== "team" || navigation.teamEligible === true) &&
      (key !== "gps" || navigation.gpsEligible === true) &&
      (key !== "employees" || navigation.employeesEligible === true) &&
      (key !== "leave" || navigation.leaveEligible === true),
  );

  return h(
    "nav",
    {
      className: "tt-navigation fm1-tabs",
      "aria-label": "TimeTracker sections",
    },
    h(
      "div",
      {
        className: "tt-navigation-scroll",
        role: "tablist",
        "aria-label": "TimeTracker views",
      },
      visibleTabs.map(([key, label]) =>
        h(
          "button",
          {
            key,
            type: "button",
            role: "tab",
            className:
              "tt-nav-tab fm1-tab" +
              (key === view ? " is-current is-active" : ""),
            "aria-selected": key === view,
            "data-action": "tt-tab",
            "data-target": key,
            disabled: busy,
            "aria-disabled": busy ? "true" : undefined,
          },
          label,
        ),
      ),
    ),
  );
}

function OverviewPageBanner() {
  const artPath = "./frontend/assets/tt-banners/";

  return h(
    "header",
    {
      className: "tt-page-banner",
      "data-tt-banner": "overview",
    },
    h("img", {
      className: "tt-page-banner-waves",
      src: artPath + "waves.svg",
      alt: "",
      "aria-hidden": true,
      width: 1000,
      height: 140,
      decoding: "async",
      draggable: false,
    }),
    h("img", {
      className: "tt-page-banner-icon",
      src: artPath + "overview.svg",
      alt: "",
      "aria-hidden": true,
      width: 120,
      height: 100,
      decoding: "async",
      draggable: false,
    }),
    h(
      "h2",
      { className: "tt-page-title", "data-tt-page-title": "" },
      "Overview",
    ),
    h(
      "p",
      { className: "tt-page-subtitle" },
      "Today’s attendance at a glance.",
    ),
  );
}

export function TimeTrackerPageHeading({ busy, view = "overview" }) {
  return h(
    "div",
    { className: "fm1-page-heading tt-application-heading" },
    h(
      "div",
      null,
      h("span", { className: "fm1-eyebrow" }, "TIMEKEEPING WORKSPACE"),
      h("h2", null, view === "clock" ? "Clock" : "Overview"),
      h(
        "p",
        null,
        view === "clock"
          ? "Start or end your attendance session using the existing clock workflow."
          : "Daily attendance activity and operational summary.",
      ),
    ),
    h(
      "button",
      {
        type: "button",
        className: "fm1-quiet-button tt-refresh-button",
        "data-action": "tt-refresh",
        disabled: busy,
      },
      "↻ Refresh",
    ),
  );
}

export function TimeTrackerNotices({ busy, writeReady }) {
  return h(
    "div",
    { className: "tt-notices", role: "status" },
    writeReady
      ? h(
          "span",
          { className: "tt-notice tt-notice-neutral" },
          "✓  Signed Clock writes active",
        )
      : h(
          "span",
          {
            className:
              "tt-notice " + (busy ? "tt-notice-neutral" : "tt-notice-warning"),
          },
          busy
            ? "◷  Verifying Clock access…"
            : "⚠  Clock actions pending backend acceptance",
        ),
    h(
      "span",
      { className: "tt-notice tt-notice-neutral" },
      "ⓘ  Signed workspace verified",
    ),
  );
}

export function TimeTrackerFooter() {
  return h(
    "footer",
    { className: "fm1-app-footer tt-application-footer" },
    h("span", null, "APSYNTRA CRM · TimeTracker Attendance"),
    h("span", null, "Asia/Manila (UTC+8) · Existing attendance records"),
  );
}

function OverviewHero({ overview, access, now, busy }) {
  const parts = timeTrackerClockParts(now);
  const firstName = text(access?.name).split(/\s+/)[0] || "";
  const heading = parts.greeting + " " + firstName;

  return h(
    "section",
    {
      className: "tt-overview-hero tt-overview-command-hero",
      "aria-label": "Authorized attendance intelligence",
    },
    h(
      "div",
      { className: "tt-overview-graphics", "aria-hidden": "true" },
      h("div", { className: "tt-pixi-backdrop", "data-pixi": "fallback" }),
      h("span", { className: "tt-ov-orbit tt-ov-orbit-outer" }),
      h("span", { className: "tt-ov-orbit tt-ov-orbit-inner" }),
      h("span", { className: "tt-ov-orbit tt-ov-orbit-ring" }),
    ),
    h(
      "div",
      { className: "tt-overview-hero-content" },
      h(
        "div",
        { className: "tt-ov-heading-kicker" },
        h("span", { className: "tt-ov-heading-dot", "aria-hidden": "true" }),
        "APSYNTRA ",
        h("span", { className: "tt-ov-heading-divider" }, "/"),
        " WORKFORCE INTELLIGENCE",
      ),
      h("h3", null, heading),
      h("p", null, parts.day),
      h(
        "div",
        { className: "tt-ov-scope" },
        h("span", {
          className: "tt-ov-scope-indicator",
          "aria-hidden": "true",
        }),
        overview.scope === "AUTHORIZED_WORKSPACE_TEAM"
          ? "Authorized workspace team"
          : "My authorized attendance",
      ),
    ),
    h(
      "div",
      { className: "tt-ov-telemetry" },
      h(
        "div",
        { className: "tt-ov-telemetry-title" },
        h("span", null, "SIGNED SNAPSHOT"),
        h("span", { className: "tt-ov-live-marker", "aria-hidden": "true" }),
      ),
      h(
        "div",
        { className: "tt-overview-live" },
        h(
          "time",
          { id: "tt-overview-time" },
          parts.hours +
            ":" +
            parts.minutes +
            ":" +
            parts.seconds +
            " " +
            parts.period,
        ),
        h("span", null, "Philippine Time · UTC +08:00"),
      ),
      h(
        "div",
        {
          className: "tt-ov-telemetry-stats",
          "aria-label": "Current attendance snapshot",
        },
        h(
          "div",
          null,
          h("strong", null, overview.activeCount),
          h("span", null, "Working now"),
        ),
        h(
          "div",
          null,
          h("strong", null, overview.completedCount),
          h("span", null, "Completed"),
        ),
        h(
          "div",
          null,
          h(
            "strong",
            null,
            overview.onTimeRate === null ? "—" : overview.onTimeRate + "%",
          ),
          h("span", null, "On-time rate"),
        ),
      ),
      h(
        "button",
        {
          type: "button",
          className: "secondary tt-ov-refresh",
          "data-action": "tt-refresh",
          "aria-label": "Refresh authorized attendance",
          disabled: busy,
        },
        "↻ Refresh authorized data",
      ),
    ),
  );
}

function OverviewSearch({ value, onFiltersChange }) {
  return h(
    "div",
    { className: "tt-overview-search" },
    h(
      "label",
      { htmlFor: "tt-overview-search" },
      "Search today’s authorized attendance",
    ),
    h("input", {
      id: "tt-overview-search",
      type: "search",
      placeholder: "Search by name, department, or location…",
      value,
      autoComplete: "off",
      onChange: (event) => filterChanged(event, "search", onFiltersChange),
    }),
  );
}

function OverviewMetrics({ overview }) {
  const metrics = [
    ["Employees", overview.peopleCount],
    ["Active", overview.activeCount],
    ["Completed", overview.completedCount],
    ["On-Site", overview.onsiteCount],
    ["Late", overview.lateCount],
    ["Avg Hours", hours(overview.averageCreditedMs)],
  ];

  return h(
    "section",
    {
      className: "tt-overview-metrics",
      "aria-label": "Today attendance summary",
    },
    ...metrics.map(([label, value]) =>
      h(
        "div",
        { className: "tt-overview-metric", key: label },
        h("strong", null, value),
        h("span", null, label),
      ),
    ),
    h(
      "div",
      { className: "tt-on-time" },
      h("span", null, "On-time rate"),
      h(
        "div",
        { className: "tt-on-time-bar" },
        h("i", { className: bucket(overview.onTimeRate ?? 0) }),
      ),
      h(
        "b",
        null,
        overview.onTimeRate === null
          ? "No arrivals"
          : overview.onTimeRate + "%",
      ),
    ),
  );
}

function OverviewFilters({ overview, filters, onFiltersChange }) {
  const departments = [
    ...new Set((overview.rows || []).map((row) => row.department)),
  ].sort();

  return h(
    "div",
    { className: "tt-overview-filters" },
    h(CommandSelect, {
      id: "tt-overview-location",
      label: "Location",
      options: [
        ["all", "All Locations"],
        ...TT_LOCATIONS.map((location) => [location, locationLabel(location)]),
      ],
      value: filters.location,
      filterKey: "location",
      onFiltersChange,
    }),
    h(CommandSelect, {
      id: "tt-overview-department",
      label: "Department",
      options: [
        ["all", "All Departments"],
        ...departments.map((department) => [department, department]),
      ],
      value: filters.department,
      filterKey: "department",
      onFiltersChange,
    }),
    h(CommandSelect, {
      id: "tt-overview-status",
      label: "Status",
      options: [
        ["all", "All Status"],
        ["Active", "Active"],
        ["Completed", "Completed"],
        ["Late", "Late"],
      ],
      value: filters.status,
      filterKey: "status",
      onFiltersChange,
    }),
    h(CommandSelect, {
      id: "tt-overview-sort",
      label: "Sort",
      options: [
        ["newest", "Time In (Newest)"],
        ["oldest", "Time In (Oldest)"],
      ],
      value: filters.sort,
      filterKey: "sort",
      onFiltersChange,
    }),
  );
}

function OverviewLocationCards({ locations, totalLocations }) {
  return h(
    "section",
    {
      className: "tt-overview-locations",
      "aria-label": "Current work locations",
    },
    locations.map((location) =>
      h(
        "article",
        { className: "tt-overview-location", key: location.location },
        h("strong", null, location.count),
        h("span", null, locationLabel(location.location)),
        h(
          "small",
          null,
          location.count
            ? ratio(location.count, totalLocations) + "% of active workforce"
            : "No active employees",
        ),
      ),
    ),
  );
}

function OverviewLocationDistribution({ locations, totalLocations }) {
  return h(
    "section",
    { className: "tt-overview-panel tt-location-distribution" },
    h(
      "div",
      { className: "tt-overview-panel-heading" },
      h("h4", null, "Location distribution"),
      h("b", null, totalLocations + " active"),
    ),
    h(
      "div",
      {
        className: "tt-location-track",
        role: "img",
        "aria-label": "Location distribution for active workers",
      },
      locations.map((location, index) =>
        location.count
          ? h(
              "span",
              {
                key: location.location,
                className:
                  "tt-location-segment tt-location-color-" +
                  index +
                  " " +
                  bucket(ratio(location.count, totalLocations)),
                title: locationLabel(location.location) + ": " + location.count,
              },
              location.count,
            )
          : null,
      ),
    ),
    h(
      "div",
      { className: "tt-location-legend" },
      locations.map((location, index) =>
        h(
          "span",
          { key: location.location },
          h("i", { className: "tt-location-color-" + index }),
          locationLabel(location.location) + " · " + location.count,
        ),
      ),
    ),
  );
}

function OverviewArrivalBars({ hourly }) {
  const maxHourly = Math.max(1, ...hourly.map((item) => item.count));

  return h(
    "div",
    {
      className: "tt-arrival-bars",
      role: "img",
      "aria-label": "Hourly attendance arrivals",
    },
    hourly.length
      ? hourly.map((item) =>
          h(
            "div",
            { className: "tt-arrival-bar", key: item.hour },
            h("b", null, item.count),
            h("i", { className: bucket((item.count / maxHourly) * 100) }),
            h("span", null, item.hour + ":00"),
          ),
        )
      : h("p", null, "No attendance arrivals today."),
  );
}

function OverviewAttendancePulse({ overview }) {
  const items = [
    ["Before 8 AM", overview.arrivalBeforeEight],
    ["Late Today", overview.lateCount],
    ["Still Working", overview.activeCount],
    ["No Time-out", overview.activeCount],
    ["Completed", overview.completedCount],
    ["Stagnant (14h+)", overview.stagnantCount],
  ];

  return h(
    "div",
    { className: "tt-pulse-grid" },
    items.map(([label, value]) =>
      h(
        "div",
        { key: label },
        h("strong", null, value),
        h("small", null, label),
      ),
    ),
  );
}

function OverviewLateArrivals({ people }) {
  const late = people.filter((person) => person.lateMinutes > 0);

  return h(
    "div",
    { className: "tt-late-list" },
    late.length
      ? late.map((person) =>
          h(
            "div",
            { key: person.id },
            h("b", null, person.name),
            h(
              "span",
              null,
              clockTime(person.clockIn) +
                " · +" +
                minutesLabel(person.lateMinutes),
            ),
          ),
        )
      : h("p", null, "No late arrivals recorded today."),
  );
}

function OverviewAnalytics({ overview, people }) {
  return h(
    "div",
    { className: "tt-overview-analytics" },
    h(
      "section",
      { className: "tt-overview-panel" },
      h(
        "div",
        { className: "tt-overview-panel-heading" },
        h("h4", null, "Clock-In Distribution"),
        h("small", null, "Arrivals by hour · PHT"),
      ),
      h(OverviewArrivalBars, { hourly: overview.hourly || [] }),
    ),
    h(
      "section",
      { className: "tt-overview-panel" },
      h(
        "div",
        { className: "tt-overview-panel-heading" },
        h("h4", null, "Attendance Pulse"),
        h("small", null, (overview.rows || []).length + " records"),
      ),
      h(OverviewAttendancePulse, { overview }),
    ),
    h(
      "section",
      { className: "tt-overview-panel" },
      h(
        "div",
        { className: "tt-overview-panel-heading" },
        h("h4", null, "Late Arrivals"),
        h(
          "small",
          null,
          people.filter((person) => person.lateMinutes > 0).length + " late",
        ),
      ),
      h(OverviewLateArrivals, { people }),
    ),
  );
}

function OverviewArrivalPattern({ overview }) {
  const people = overview.people || [];

  return h(
    "section",
    { className: "tt-overview-panel" },
    h(
      "div",
      { className: "tt-overview-panel-heading" },
      h("h4", null, "Arrival Pattern"),
      h("small", null, (overview.onTimeRate ?? "—") + "% on time"),
    ),
    h(
      "div",
      { className: "tt-arrival-summary" },
      h("b", null, overview.arrivalBeforeEight),
      " before 8 AM · ",
      h("b", null, overview.lateCount),
      " late",
    ),
    h(
      "div",
      { className: "tt-arrival-timeline" },
      people.map((person) =>
        h("i", {
          key: person.id,
          title: person.name + ": " + clockTime(person.clockIn),
          className:
            bucket(arrivalPosition(person.clockIn)) +
            " " +
            (person.lateMinutes ? "is-late" : "is-ontime"),
        }),
      ),
    ),
    h(
      "div",
      { className: "tt-arrival-hours" },
      h("span", null, "5 AM"),
      h("span", null, "8 AM"),
      h("span", null, "12 PM"),
    ),
  );
}

function OverviewDepartmentBreakdown({ overview }) {
  return h(
    "section",
    { className: "tt-overview-panel" },
    h(
      "div",
      { className: "tt-overview-panel-heading" },
      h("h4", null, "Department Breakdown"),
      h(
        "small",
        null,
        (overview.departmentCounts || []).length + " departments",
      ),
    ),
    (overview.departmentCounts || []).map((item) =>
      h(
        "div",
        { className: "tt-department-row", key: item.department },
        h(
          "div",
          null,
          h("b", null, item.department),
          h(
            "span",
            null,
            item.count + " (" + ratio(item.count, overview.peopleCount) + "%)",
          ),
        ),
        h(
          "div",
          null,
          h("i", {
            className: bucket(ratio(item.count, overview.peopleCount)),
          }),
        ),
      ),
    ),
  );
}

function filterAttributes(row) {
  return {
    "data-tt-search": [row.name, row.department, row.location, row.id]
      .join(" ")
      .toLowerCase(),
    "data-tt-location": row.location,
    "data-tt-department": row.department,
    "data-tt-status": row.status,
    "data-tt-late": row.lateMinutes > 0 ? "true" : "false",
  };
}

function OverviewEmployeeWhereabouts({ overview, filters }) {
  const activeRows = filterTimeTrackerOverviewRows(
    (overview.rows || []).filter((row) => row.status === "Active"),
    filters,
  );
  const groups = (overview.locations || []).filter((location) =>
    activeRows.some((row) => row.location === location.location),
  );

  return h(
    "section",
    { className: "tt-overview-whereabouts" },
    h(
      "div",
      { className: "tt-overview-panel-heading" },
      h("h4", null, "Employee Whereabouts"),
      h("small", null, activeRows.length + " active"),
    ),
    groups.length
      ? groups.map((location) =>
          h(
            "div",
            { className: "tt-whereabouts-group", key: location.location },
            h(
              "h5",
              null,
              locationLabel(location.location),
              " ",
              h("span", null, "· " + location.count),
            ),
            h(
              "div",
              { className: "tt-employee-grid" },
              activeRows
                .filter((row) => row.location === location.location)
                .map((row) =>
                  h(
                    "article",
                    {
                      key: row.id,
                      className: "tt-employee-card tt-overview-filterable",
                      ...filterAttributes(row),
                    },
                    h(
                      "div",
                      { className: "tt-employee-identity" },
                      h(MemberAvatar, {
                        name: row.name,
                        ownerId:
                          row.ownerId ?? row.userId ?? row.user_id ?? row.id,
                      }),
                      h("strong", null, row.name),
                    ),
                    h("p", null, row.department),
                    h("p", null, "In: ", h("b", null, clockTime(row.clockIn))),
                    h("small", null, "Active · " + hours(row.creditedMs)),
                  ),
                ),
            ),
          ),
        )
      : h(
          "p",
          { className: "tt-muted" },
          "No active workers in the authorized attendance scope.",
        ),
  );
}

function OverviewAttendanceRecords({ rows }) {
  return h(
    "section",
    { className: "tt-overview-panel tt-attendance-list" },
    h(
      "div",
      { className: "tt-overview-panel-heading" },
      h("h4", null, "Attendance Records"),
      h("span", null, rows.length + " entries"),
      h(
        "button",
        {
          type: "button",
          className: "secondary",
          "data-action": "tt-overview-export",
          disabled: rows.length === 0,
        },
        "Export CSV",
      ),
    ),
    h(
      "div",
      { className: "table-scroll" },
      h(
        "table",
        { className: "board-table" },
        h(
          "thead",
          null,
          h(
            "tr",
            null,
            ...[
              "Name",
              "Department",
              "Location",
              "In",
              "Out",
              "Late",
              "Hours",
              "Status",
            ].map((label) => h("th", { key: label, scope: "col" }, label)),
          ),
        ),
        h(
          "tbody",
          null,
          rows.length
            ? rows.map((row) =>
                h(
                  "tr",
                  {
                    key: row.id,
                    className: "tt-overview-filterable",
                    ...filterAttributes(row),
                  },
                  h("td", null, row.name),
                  h("td", null, row.department),
                  h("td", null, locationLabel(row.location)),
                  h("td", null, clockTime(row.clockIn)),
                  h(
                    "td",
                    null,
                    row.clockOut ? clockTime(row.clockOut) : "Active",
                  ),
                  h(
                    "td",
                    null,
                    row.lateMinutes ? minutesLabel(row.lateMinutes) : "—",
                  ),
                  h("td", null, hours(row.creditedMs)),
                  h(
                    "td",
                    null,
                    h("span", {
                      className:
                        "tt-status-dot " +
                        (row.status === "Active" ? "is-active" : ""),
                    }),
                    row.status,
                  ),
                ),
              )
            : h(
                "tr",
                null,
                h(
                  "td",
                  { colSpan: 8 },
                  "No authorized attendance records today.",
                ),
              ),
        ),
      ),
    ),
    h(
      "p",
      { className: "tt-muted" },
      "Data is limited to the current workspace and your central TimeTracker role. Exact GPS positions and private audit data are not included.",
    ),
  );
}

function TimeTrackerCommandOverview({
  overview,
  access,
  now,
  filters,
  onFiltersChange,
}) {
  const currentFilters = {
    search: filters?.search || "",
    location: filters?.location || "all",
    department: filters?.department || "all",
    status: filters?.status || "all",
    sort: filters?.sort || "newest",
  };
  const rows = filterTimeTrackerOverviewRows(
    overview.rows || [],
    currentFilters,
  );
  const locations = overview.locations || [];
  const people = overview.people || [];
  const totalLocations = locations.reduce(
    (total, item) => total + item.count,
    0,
  );
  const firstName = text(access?.name).trim().split(/\s+/)[0] || "";

  return h(
    "div",
    {
      className: "tt-overview tt-overview-command",
      "data-tt-view": "overview",
    },
    h(OverviewHero, { overview, access: { ...access, name: firstName }, now }),
    h(OverviewSearch, { value: currentFilters.search, onFiltersChange }),
    h(OverviewMetrics, { overview }),
    h(OverviewFilters, {
      overview,
      filters: currentFilters,
      onFiltersChange,
    }),
    h(OverviewLocationCards, { locations, totalLocations }),
    h(OverviewLocationDistribution, { locations, totalLocations }),
    h(OverviewAnalytics, { overview, people }),
    h(
      "div",
      { className: "tt-overview-bottom" },
      h(OverviewArrivalPattern, { overview }),
      h(OverviewDepartmentBreakdown, { overview }),
    ),
    h(OverviewEmployeeWhereabouts, { overview, filters: currentFilters }),
    h(OverviewAttendanceRecords, { rows }),
  );
}

function ReferenceHeader({ title, description, actions }) {
  return h(
    "header",
    { className: "ttr-head" },
    h("div", null, h("h2", null, title), h("p", null, description)),
    h("div", { className: "ttr-head-actions" }, actions),
  );
}

function ReferenceButton({
  label,
  action,
  target,
  disabled = false,
  primary = false,
  ariaLabel,
}) {
  return h(
    "button",
    {
      type: "button",
      className: "ttr-button" + (primary ? " ttr-primary" : ""),
      "data-action": action,
      "data-target": target,
      disabled,
      "aria-label": ariaLabel,
    },
    label,
  );
}

function ReferenceChip({ label, tone = "neutral" }) {
  return h("span", { className: "ttr-chip ttr-" + tone }, label);
}

function ReferenceMetric({ label, value, detail = "", tone = "" }) {
  return h(
    "article",
    { className: "ttr-metric " + (tone ? "ttr-metric-" + tone : "") },
    h("span", null, label),
    h("strong", null, value),
    h("small", null, detail),
  );
}

function ReferenceMetrics({ items }) {
  return h(
    "div",
    { className: "ttr-metrics" },
    items.map((item) => h(ReferenceMetric, { ...item, key: item.label })),
  );
}

function ReferencePanel({ title, children, extra = null }) {
  return h(
    "section",
    { className: "ttr-panel" },
    h("header", null, h("h3", null, title), extra),
    children,
  );
}

function ReferenceTable({ headers, rows }) {
  return h(
    "div",
    { className: "ttr-table-scroll" },
    h(
      "table",
      { className: "ttr-table" },
      h(
        "thead",
        null,
        h(
          "tr",
          null,
          headers.map((label) => h("th", { key: label, scope: "col" }, label)),
        ),
      ),
      h(
        "tbody",
        null,
        rows.length
          ? rows.map((row, index) =>
              h(
                "tr",
                { key: row.key || index },
                row.cells.map((cell, cellIndex) =>
                  h(
                    "td",
                    { key: cellIndex, "data-label": headers[cellIndex] },
                    cell,
                  ),
                ),
              ),
            )
          : h(
              "tr",
              null,
              h("td", { colSpan: headers.length }, "No authorized records."),
            ),
      ),
    ),
  );
}

function ReferenceBars({ items }) {
  const max = Math.max(1, ...items.map((item) => item.value));

  return h(
    "svg",
    {
      className: "ttr-bars",
      viewBox: "0 0 560 155",
      role: "img",
      "aria-label": "Bar chart",
    },
    items.map((item, index) => {
      const slot = 560 / Math.max(1, items.length);
      const width = Math.min(57, slot * 0.62);
      const height = item.value ? Math.max(3, (item.value / max) * 92) : 3;
      const x = slot * (index + 0.5) - width / 2;
      const label = item.display ?? (item.value ? item.value : "—");

      return h(
        "g",
        { key: item.label + "-" + index },
        h("rect", {
          className: item.value ? "ttr-bar" : "ttr-bar-empty",
          x: x.toFixed(1),
          y: (116 - height).toFixed(1),
          width: width.toFixed(1),
          height: height.toFixed(1),
          rx: "4",
        }),
        h(
          "text",
          {
            x: (x + width / 2).toFixed(1),
            y: (108 - height).toFixed(1),
            textAnchor: "middle",
          },
          label,
        ),
        h(
          "text",
          {
            x: (x + width / 2).toFixed(1),
            y: "140",
            textAnchor: "middle",
          },
          item.label,
        ),
      );
    }),
  );
}

function ReferenceDonut({ items, center, label }) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  let offset = 0;
  const arcs = items.map((item, index) => {
    const value = total ? (item.value / total) * 100 : 0;
    const currentOffset = offset;
    offset += value;
    return h("circle", {
      key: item.label,
      className: "ttr-donut-" + index,
      cx: "65",
      cy: "65",
      r: "49",
      fill: "none",
      pathLength: "100",
      strokeWidth: "15",
      strokeDasharray: value.toFixed(4) + " " + (100 - value).toFixed(4),
      strokeDashoffset: (-currentOffset).toFixed(4),
      transform: "rotate(-90 65 65)",
    });
  });

  return h(
    "div",
    { className: "ttr-donut-wrap" },
    h(
      "svg",
      { viewBox: "0 0 130 130", role: "img", "aria-label": label },
      h("circle", {
        className: "ttr-donut-base",
        cx: "65",
        cy: "65",
        r: "49",
        fill: "none",
        strokeWidth: "15",
      }),
      ...arcs,
      h(
        "text",
        {
          className: "ttr-donut-number",
          x: "65",
          y: "64",
          textAnchor: "middle",
        },
        center,
      ),
      h("text", { x: "65", y: "80", textAnchor: "middle" }, label),
    ),
    h(
      "div",
      { className: "ttr-legend" },
      items.map((item, index) =>
        h(
          "div",
          { key: item.label },
          h("i", { className: "ttr-key-" + index }),
          h("span", null, item.label),
          h("b", null, item.value),
        ),
      ),
    ),
  );
}

// The circle holds only the photo / initials; the name sits beside it
// (same structure as the HTML reference table).
function ReferenceAvatar({ name, row }) {
  return h(
    Fragment,
    null,
    h(
      "span",
      { className: "ttr-avatar" },
      ...memberAvatarElements(
        name,
        row?.ownerId ?? row?.userId ?? row?.user_id,
      ),
    ),
    h("strong", null, name || "Signed member"),
  );
}

function ReferenceSelect({
  id,
  label,
  options,
  value,
  filterKey,
  onFiltersChange,
}) {
  return h(
    "label",
    null,
    label,
    " ",
    h(
      "select",
      {
        className: "ttr-button",
        id,
        value,
        onChange: (event) => filterChanged(event, filterKey, onFiltersChange),
      },
      options.map(([optionValue, optionLabel]) =>
        h("option", { key: optionValue, value: optionValue }, optionLabel),
      ),
    ),
  );
}

function ReferenceOverview({ snapshot, now, filters, onFiltersChange }) {
  const model = timeTrackerReferenceOverviewModel(snapshot, now, filters);

  if (!model) {
    return h(
      "section",
      {
        className: "tt-reference-pages ttr-overview",
        "aria-label": "TimeTracker Overview",
      },
      h(ReferenceHeader, {
        title: "Overview",
        description: "Attendance data unavailable.",
        actions: h(ReferenceButton, {
          label: "↻",
          action: "tt-refresh",
          ariaLabel: "Refresh attendance",
        }),
      }),
    );
  }

  const overview = model.overview;
  const pendingText = model.pendingRows
    ? model.pendingRows.length + " overtime requests need approval"
    : "Overtime availability unverified";
  const attention = h(
    "div",
    { className: "ttr-attention" },
    h(
      "div",
      null,
      h(ReferenceChip, { label: "OT", tone: "warn" }),
      h("strong", null, pendingText),
      h(ReferenceButton, {
        label: "Review",
        action: "tt-tab",
        target: "ot",
        ariaLabel: "Review overtime",
      }),
    ),
    h(
      "div",
      null,
      h(ReferenceChip, { label: "Active" }),
      h("strong", null, overview.stagnantCount + " active sessions at 14h+"),
      h(ReferenceButton, {
        label: "View",
        action: "tt-tab",
        target: "log",
        ariaLabel: "View attendance log",
      }),
    ),
    h(
      "div",
      null,
      h(ReferenceChip, { label: "Late", tone: "warn" }),
      h("strong", null, overview.lateCount + " employees arrived late today"),
      h(ReferenceButton, {
        label: "View",
        action: "tt-tab",
        target: "log",
        ariaLabel: "View late attendance",
      }),
    ),
  );

  const whoRows = model.people.slice(0, 12).map((person) => {
    const status =
      person.status === "Active"
        ? person.lateMinutes
          ? "Late"
          : "Working"
        : person.status === "Completed"
          ? "Completed"
          : "Not in yet";
    const tone =
      person.status === "Active"
        ? person.lateMinutes
          ? "warn"
          : "good"
        : "neutral";
    return {
      key: person.ownerId,
      cells: [
        h(ReferenceAvatar, { name: person.name, row: person }),
        h(ReferenceChip, { label: status, tone }),
        person.clockIn ? clockTime(person.clockIn) : "—",
        h(
          "strong",
          null,
          Number.isFinite(person.creditedMs) ? hours(person.creditedMs) : "—",
        ),
      ],
    };
  });

  const sessionRows = model.selected.map((row) => ({
    key: row.id,
    cells: [
      h(ReferenceAvatar, { name: row.name, row }),
      manilaDay(row.clockIn),
      clockTime(row.clockIn),
      row.clockOut ? clockTime(row.clockOut) : "—",
      row.location || "Unspecified",
      row.department || "Unassigned",
      row.classification || "—",
      h(ReferenceChip, {
        label: row.status || "Unknown",
        tone: row.status === "Completed" ? "good" : "neutral",
      }),
      h(
        "strong",
        null,
        row.status === "Completed" ? hours(row.creditedMs) : "—",
      ),
    ],
  }));

  const hourly = (overview.hourly || []).map((item) => ({
    label: item.hour + ":00",
    value: item.count,
  }));
  const locationRows = (overview.locations || []).map((item) => ({
    key: item.location,
    cells: [item.location, item.count],
  }));

  return h(
    "section",
    {
      className: "tt-reference-pages ttr-overview",
      "aria-label": "TimeTracker Overview",
    },
    h(ReferenceHeader, {
      title: "Overview",
      description: "Today’s attendance at a glance.",
      actions: [
        h("span", { className: "ttr-date", key: "date" }, model.todayLabel),
        h(ReferenceButton, {
          key: "refresh",
          label: "↻",
          action: "tt-refresh",
          ariaLabel: "Refresh attendance",
        }),
      ],
    }),
    h(ReferenceMetrics, {
      items: [
        {
          label: "Clocked in now",
          value: overview.activeCount,
          detail: "of " + model.people.length + " authorized employees",
        },
        {
          label: "Late today",
          value: overview.lateCount,
          detail: "Recorded arrivals",
        },
        { label: "On leave", value: "—", detail: "Leave data unavailable" },
        {
          label: "Awaiting OT approval",
          value: model.pendingRows ? model.pendingRows.length : "—",
          detail: model.pendingHours,
          tone: "warn",
        },
      ],
    }),
    h(
      "div",
      { className: "ttr-grid ttr-grid-wide" },
      h(
        ReferencePanel,
        {
          title: "Hours this week",
          extra: h("span", null, hours(model.weekTotal) + " total"),
        },
        h(ReferenceBars, { items: model.week }),
      ),
      h(
        ReferencePanel,
        { title: "Today’s attendance" },
        h(ReferenceDonut, {
          items: [
            { label: "On time", value: model.onTime },
            { label: "Late", value: overview.lateCount },
            { label: "Not in yet", value: model.notIn },
          ],
          center: overview.peopleCount,
          label: "clocked in",
        }),
      ),
    ),
    h(
      "div",
      { className: "ttr-grid ttr-grid-wide" },
      h(
        ReferencePanel,
        {
          title: "Who’s in today",
          extra: h(ReferenceButton, {
            label: "View attendance log →",
            action: "tt-tab",
            target: "log",
            ariaLabel: "View attendance log",
          }),
        },
        h(ReferenceTable, {
          headers: ["Employee", "Status", "Clocked in", "Time worked"],
          rows: whoRows,
        }),
      ),
      h(ReferencePanel, { title: "Needs your attention" }, attention),
    ),
    h(
      ReferencePanel,
      {
        title: "Today’s attendance records",
        extra: h(ReferenceButton, {
          label: "Export attendance",
          action: "tt-overview-export",
          disabled: model.selected.length === 0,
        }),
      },
      h(
        "div",
        { className: "ttr-filterbar" },
        h(
          "label",
          null,
          "Search attendance ",
          h("input", {
            className: "ttr-button",
            id: "tt-overview-search",
            type: "search",
            maxLength: 120,
            value: filters.search || "",
            onChange: (event) =>
              filterChanged(event, "search", onFiltersChange),
          }),
        ),
        h(ReferenceSelect, {
          id: "tt-overview-location",
          label: "Location",
          options: model.locationOptions,
          value: filters.location || "all",
          filterKey: "location",
          onFiltersChange,
        }),
        h(ReferenceSelect, {
          id: "tt-overview-department",
          label: "Department",
          options: model.departmentOptions,
          value: filters.department || "all",
          filterKey: "department",
          onFiltersChange,
        }),
        h(ReferenceSelect, {
          id: "tt-overview-status",
          label: "Status",
          options: [
            ["all", "All"],
            ["Active", "Active"],
            ["Completed", "Completed"],
            ["Late", "Late"],
          ],
          value: filters.status || "all",
          filterKey: "status",
          onFiltersChange,
        }),
        h(ReferenceSelect, {
          id: "tt-overview-sort",
          label: "Sort",
          options: [
            ["newest", "Newest"],
            ["oldest", "Oldest"],
          ],
          value: filters.sort || "newest",
          filterKey: "sort",
          onFiltersChange,
        }),
      ),
      h(ReferenceTable, {
        headers: [
          "Employee",
          "Date",
          "Clock in",
          "Clock out",
          "Location",
          "Department",
          "Arrival",
          "Status",
          "Credited hours",
        ],
        rows: sessionRows,
      }),
    ),
    h(
      "div",
      { className: "ttr-grid" },
      h(
        ReferencePanel,
        { title: "Clock-ins by hour" },
        hourly.length
          ? h(ReferenceBars, { items: hourly })
          : h("p", { className: "ttr-note" }, "No attendance arrivals today."),
      ),
      h(
        ReferencePanel,
        { title: "Active work locations" },
        h(ReferenceTable, {
          headers: ["Location", "Employees"],
          rows: locationRows,
        }),
      ),
    ),
  );
}

export function TimeTrackerOverviewScreen({
  overview,
  access,
  snapshot,
  now = new Date(),
  filters = {},
  busy = false,
  writeReady = false,
  navigation = {},
  referenceShell = false,
  onFiltersChange,
} = {}) {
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
        "data-tt-view": "overview",
        "data-tt-application-root": "",
        "data-tt-page-titled": "",
        ...(referenceShell ? { "data-tt-reference-shell": "" } : {}),
      },
      referenceShell ? null : h(TimeTrackerHeader, { access, busy }),
      h(TimeTrackerNavigation, { busy, navigation }),
      h(OverviewPageBanner),
      referenceShell ? null : h(TimeTrackerPageHeading, { busy }),
      referenceShell ? null : h(TimeTrackerNotices, { busy, writeReady }),
      referenceShell
        ? h(ReferenceOverview, { snapshot, now, filters, onFiltersChange })
        : h(TimeTrackerCommandOverview, {
            overview: overview || {},
            access,
            now,
            filters,
            onFiltersChange,
          }),
      h(TimeTrackerFooter),
    ),
  );
}
