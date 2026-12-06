import { createElement as h } from "react";
import { memberAvatarContent } from "../../../member-avatars.js";
import { TT_LOCATIONS } from "../../../time-tracker-policy.js";
import {
  arrivalMinutes,
  bucket,
  clockTime,
  filterTimeTrackerOverviewRows,
  hours,
  initials,
  locationLabel,
  ratio,
  timeTrackerClockParts,
  toMin,
} from "../../../time-tracker-overview.js";

function filterableAttributes(row) {
  return {
    className: "tt-overview-filterable",
    "data-tt-search": [row.name, row.department, row.location, row.id]
      .join(" ")
      .toLowerCase(),
    "data-tt-location": row.location,
    "data-tt-department": row.department,
    "data-tt-status": row.status,
    "data-tt-late": row.lateMinutes > 0 ? "true" : "false",
  };
}

function OverviewHero({ overview, access, now }) {
  const time = timeTrackerClockParts(now);
  const firstName = String(access.name || "").split(/\s+/)[0] || "";
  const heading = time.greeting + " " + firstName;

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
      h("p", null, time.day),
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
          time.hours +
            ":" +
            time.minutes +
            ":" +
            time.seconds +
            " " +
            time.period,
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
        },
        "↻ Refresh authorized data",
      ),
    ),
  );
}

function OverviewSearch({ value }) {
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
      defaultValue: value,
      autoComplete: "off",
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

function OverviewFilterSelect({ id, values, selected, caption }) {
  return h(
    "label",
    { htmlFor: id },
    caption,
    h(
      "select",
      { id, defaultValue: selected },
      ...values.map(([value, label]) =>
        h("option", { key: value, value }, label),
      ),
    ),
  );
}

function OverviewFilters({ overview, filters }) {
  const departments = [
    ...new Set((overview.rows || []).map((row) => row.department)),
  ].sort();

  return h(
    "div",
    { className: "tt-overview-filters" },
    h(OverviewFilterSelect, {
      id: "tt-overview-location",
      values: [
        ["all", "All Locations"],
        ...TT_LOCATIONS.map((location) => [
          location,
          locationLabel(location),
        ]),
      ],
      selected: filters.location || "all",
      caption: "Location",
    }),
    h(OverviewFilterSelect, {
      id: "tt-overview-department",
      values: [
        ["all", "All Departments"],
        ...departments.map((department) => [department, department]),
      ],
      selected: filters.department || "all",
      caption: "Department",
    }),
    h(OverviewFilterSelect, {
      id: "tt-overview-status",
      values: [
        ["all", "All Status"],
        ["Active", "Active"],
        ["Completed", "Completed"],
        ["Late", "Late"],
      ],
      selected: filters.status || "all",
      caption: "Status",
    }),
    h(OverviewFilterSelect, {
      id: "tt-overview-sort",
      values: [
        ["newest", "Time In (Newest)"],
        ["oldest", "Time In (Oldest)"],
      ],
      selected: filters.sort || "newest",
      caption: "Sort",
    }),
  );
}

function OverviewLocationCards({ overview }) {
  const total = (overview.locations || []).reduce(
    (sum, location) => sum + location.count,
    0,
  );

  return h(
    "section",
    {
      className: "tt-overview-locations",
      "aria-label": "Current work locations",
    },
    ...(overview.locations || []).map((location) =>
      h(
        "article",
        { className: "tt-overview-location", key: location.location },
        h("strong", null, location.count),
        h("span", null, locationLabel(location.location)),
        h(
          "small",
          null,
          location.count
            ? ratio(location.count, total) + "% of active workforce"
            : "No active employees",
        ),
      ),
    ),
  );
}

function LocationDistribution({ overview }) {
  const locations = overview.locations || [];
  const total = locations.reduce((sum, location) => sum + location.count, 0);

  return h(
    "section",
    { className: "tt-overview-panel tt-location-distribution" },
    h(
      "div",
      { className: "tt-overview-panel-heading" },
      h("h4", null, "Location distribution"),
      h("b", null, total + " active"),
    ),
    h(
      "div",
      {
        className: "tt-location-track",
        role: "img",
        "aria-label": "Location distribution for active workers",
      },
      ...locations
        .filter((location) => location.count)
        .map((location) => {
          const index = locations.indexOf(location);
          return h(
            "span",
            {
              className:
                "tt-location-segment tt-location-color-" +
                index +
                " " +
                bucket(ratio(location.count, total)),
              title: locationLabel(location.location) + ": " + location.count,
              key: location.location,
            },
            location.count,
          );
        }),
    ),
    h(
      "div",
      { className: "tt-location-legend" },
      ...locations.map((location, index) =>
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

function ClockInDistribution({ overview }) {
  const hourly = overview.hourly || [];
  const maximum = Math.max(1, ...hourly.map((item) => item.count));

  return h(
    "section",
    { className: "tt-overview-panel" },
    h(
      "div",
      { className: "tt-overview-panel-heading" },
      h("h4", null, "Clock-In Distribution"),
      h("small", null, "Arrivals by hour · PHT"),
    ),
    h(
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
              h("i", { className: bucket((item.count / maximum) * 100) }),
              h("span", null, item.hour + ":00"),
            ),
          )
        : h("p", null, "No attendance arrivals today."),
    ),
  );
}

function AttendancePulse({ overview }) {
  const metrics = [
    ["Before 8 AM", overview.arrivalBeforeEight],
    ["Late Today", overview.lateCount],
    ["Still Working", overview.activeCount],
    ["No Time-out", overview.activeCount],
    ["Completed", overview.completedCount],
    ["Stagnant (14h+)", overview.stagnantCount],
  ];

  return h(
    "section",
    { className: "tt-overview-panel" },
    h(
      "div",
      { className: "tt-overview-panel-heading" },
      h("h4", null, "Attendance Pulse"),
      h("small", null, (overview.rows || []).length + " records"),
    ),
    h(
      "div",
      { className: "tt-pulse-grid" },
      ...metrics.map(([label, value]) =>
        h(
          "div",
          { key: label },
          h("strong", null, value),
          h("small", null, label),
        ),
      ),
    ),
  );
}

function LateArrivals({ people }) {
  const late = people.filter((person) => person.lateMinutes > 0);

  return h(
    "section",
    { className: "tt-overview-panel" },
    h(
      "div",
      { className: "tt-overview-panel-heading" },
      h("h4", null, "Late Arrivals"),
      h("small", null, late.length + " late"),
    ),
    h(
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
                clockTime(person.clockIn) + " · +" + toMin(person.lateMinutes),
              ),
            ),
          )
        : h("p", null, "No late arrivals recorded today."),
    ),
  );
}

function OverviewAnalytics({ overview, latePeople }) {
  return h(
    "div",
    { className: "tt-overview-analytics" },
    h(ClockInDistribution, { overview }),
    h(AttendancePulse, { overview }),
    h(LateArrivals, { people: latePeople }),
  );
}

function ArrivalPattern({ overview }) {
  const people = overview.people || [];

  return h(
    "section",
    { className: "tt-overview-panel" },
    h(
      "div",
      { className: "tt-overview-panel-heading" },
      h("h4", null, "Arrival Pattern"),
      h(
        "small",
        null,
        (overview.onTimeRate ?? "—") + "% on time",
      ),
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
      ...people.map((person) =>
        h("i", {
          key: person.id,
          title: person.name + ": " + clockTime(person.clockIn),
          className:
            bucket(((arrivalMinutes(person.clockIn) - 300) / 420) * 100) +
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

function DepartmentBreakdown({ overview }) {
  const departments = overview.departmentCounts || [];

  return h(
    "section",
    { className: "tt-overview-panel" },
    h(
      "div",
      { className: "tt-overview-panel-heading" },
      h("h4", null, "Department Breakdown"),
      h("small", null, departments.length + " departments"),
    ),
    ...departments.map((department) =>
      h(
        "div",
        { className: "tt-department-row", key: department.department },
        h(
          "div",
          null,
          h("b", null, department.department),
          h(
            "span",
            null,
            department.count +
              " (" +
              ratio(department.count, overview.peopleCount) +
              "%)",
          ),
        ),
        h(
          "div",
          null,
          h("i", {
            className: bucket(ratio(department.count, overview.peopleCount)),
          }),
        ),
      ),
    ),
  );
}

function EmployeeCard({ person }) {
  const userId =
    person.ownerId ?? person.userId ?? person.user_id ?? person.id;

  return h(
    "article",
    {
      ...filterableAttributes(person),
      className: "tt-employee-card tt-overview-filterable",
    },
    h(
      "div",
      { className: "tt-employee-identity" },
      h("span", {
        dangerouslySetInnerHTML: {
          __html: memberAvatarContent(initials(person.name), userId),
        },
      }),
      h("strong", null, person.name),
    ),
    h("p", null, person.department),
    h(
      "p",
      null,
      "In: ",
      h("b", null, clockTime(person.clockIn)),
    ),
    h("small", null, "Active · " + hours(person.creditedMs)),
  );
}

function EmployeeWhereabouts({ overview, activeRows }) {
  const activeLocations = (overview.locations || []).filter((location) =>
    activeRows.some((person) => person.location === location.location),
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
    activeLocations.length
      ? activeLocations.map((location) => {
          const people = activeRows.filter(
            (person) => person.location === location.location,
          );
          return h(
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
              ...people.map((person) =>
                h(EmployeeCard, { key: person.id, person }),
              ),
            ),
          );
        })
      : h(
          "p",
          { className: "tt-muted" },
          "No active workers in the authorized attendance scope.",
        ),
  );
}

function AttendanceRow({ row }) {
  return h(
    "tr",
    filterableAttributes(row),
    h("td", null, row.name),
    h("td", null, row.department),
    h("td", null, locationLabel(row.location)),
    h("td", null, clockTime(row.clockIn)),
    h("td", null, row.clockOut ? clockTime(row.clockOut) : "Active"),
    h("td", null, row.lateMinutes ? toMin(row.lateMinutes) : "—"),
    h("td", null, hours(row.creditedMs)),
    h(
      "td",
      null,
      h("span", {
        className:
          "tt-status-dot" + (row.status === "Active" ? " is-active" : ""),
      }),
      row.status,
    ),
  );
}

function AttendanceRecords({ rows }) {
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
        {
          className: "board-table",
          "aria-label": "Today’s attendance records",
        },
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
            ].map((label) => h("th", { scope: "col", key: label }, label)),
          ),
        ),
        h(
          "tbody",
          null,
          rows.length
            ? rows.map((row) => h(AttendanceRow, { key: row.id, row }))
            : h(
                "tr",
                { key: "empty" },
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

export function TimeTrackerOverview({
  overview,
  access,
  now = new Date(),
  filters = {},
} = {}) {
  if (!overview || !access) {
    return h(
      "div",
      { className: "tt-unavailable", role: "status" },
      "Signed TimeTracker overview unavailable.",
    );
  }

  const rows = filterTimeTrackerOverviewRows(overview.rows || [], filters);
  const people = overview.people || [];
  const latePeople = people.filter((person) => person.lateMinutes > 0);
  const activeRows = (overview.rows || []).filter(
    (person) => person.status === "Active",
  );

  return h(
    "div",
    {
      className: "tt-overview tt-overview-command",
      "data-tt-view": "overview",
    },
    h(OverviewHero, { overview, access, now }),
    h(OverviewSearch, { value: filters.search || "" }),
    h(OverviewMetrics, { overview }),
    h(OverviewFilters, { overview, filters }),
    h(OverviewLocationCards, { overview }),
    h(LocationDistribution, { overview }),
    h(OverviewAnalytics, { overview, latePeople }),
    h(
      "div",
      { className: "tt-overview-bottom" },
      h(ArrivalPattern, { overview }),
      h(DepartmentBreakdown, { overview }),
    ),
    h(EmployeeWhereabouts, { overview, activeRows }),
    h(AttendanceRecords, { rows }),
  );
}
