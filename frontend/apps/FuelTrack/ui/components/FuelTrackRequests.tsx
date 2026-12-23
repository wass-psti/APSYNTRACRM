import { Input } from "../../../../react/ui/Input";
import { FuelTrackIcon, type FuelTrackIconName } from "./FuelTrackIcon";
import { Button } from "../../../../react/ui/Button";
import { cn } from "../../../../react/ui/utils";
import { Fragment, type ReactNode } from "react";
import { FuelTrackAvatar } from "./FuelTrackAvatar";
import {
  Card, Empty, MetaCount, PageHead, StatePill, StatStrip, TypeTag,
  countFormat, formatDay, formatPeso, literFormat, timeAgo, toNumber,
} from "./FuelTrackKit";
import type {
  FuelTrackBoardRequestsModel,
  FuelTrackRequestFilterPatch,
  FuelTrackSignedRequest,
  FuelTrackSignedRequestsModel,
  FuelTrackSignedSnapshot,
} from "../types";

const numberFormat = new Intl.NumberFormat("en-PH", {
  maximumFractionDigits: 2,
});

const signedDateFormat = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const boardDateFormat = new Intl.DateTimeFormat("en-PH", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
  year: "numeric",
});

const boardStatuses = [
  { key: "all", label: "All" },
  { key: "done", label: "Done" },
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "other", label: "Other" },
];

const signedStatuses = [
  { key: "all", label: "All" },
  { key: "submitted", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "refueling_done", label: "Refueling Done" },
  { key: "completed", label: "Completed" },
  { key: "rejected", label: "Rejected" },
];

const signedStateLabels: Record<string, string> = {
  submitted: "Pending Approval",
  approved: "Awaiting Refueling",
  rejected: "Rejected",
  refueling_done: "Refueling Done",
  completed: "Completed",
};

function textValue(value: unknown, fallback = "—"): string {
  if (typeof value === "string" && value.trim()) {
    return value;
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }

  return fallback;
}

function formatBoardDate(value: string | null): string {
  if (!value) {
    return "—";
  }

  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) ? boardDateFormat.format(date) : "—";
}

function formatSignedDate(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? signedDateFormat.format(date) : "—";
}

function signedReference(row: FuelTrackSignedRequest): string {
  return "FT-" + row.id.replace(/-/g, "").slice(0, 12).toUpperCase();
}

function signedInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  return parts.map((part) => part.slice(0, 1)).join("").toUpperCase() || "M";
}

function BoardMetric({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: string;
  detail: string;
  icon: FuelTrackIconName;
}) {
  return (
    <article className="ft3-request-stat">
      <span className="ft3-request-stat-icon" aria-hidden="true"><FuelTrackIcon name={icon} /></span>
      <div>
        <strong>{value}</strong>
        <small>{label}</small>
        <span className="ft3-request-stat-detail">{detail}</span>
      </div>
    </article>
  );
}

function SignedMetric({
  label,
  value,
  note,
  tone,
  icon,
}: {
  label: string;
  value: number;
  note: string;
  tone: string;
  icon: FuelTrackIconName;
}) {
  return (
    <article
      className={"ft3-request-stat ft3-request-stat-" + tone}
      data-tone={tone}
    >
      <span className="ft3-request-stat-icon" aria-hidden="true"><FuelTrackIcon name={icon} /></span>
      <div className="ft3-request-stat-copy">
        <small>{label}</small>
        <strong>{numberFormat.format(value)}</strong>
        <span>{note}</span>
      </div>
    </article>
  );
}

function BoardRequestDetails({
  row,
}: {
  row: FuelTrackBoardRequestsModel["rows"][number];
}) {
  return (
    <section className="ft3-request-detail" aria-label="Request details">
      <h4>Request information</h4>
      <div className="ft3-request-detail-grid">
        <div className="ft3-request-field">
          <small>Request title</small>
          <strong>{row.title}</strong>
        </div>
        <div className="ft3-request-field">
          <small>Fuel event reference</small>
          <strong>{textValue(row.reference, "Not available")}</strong>
        </div>
        <div className="ft3-request-field">
          <small>Submitted</small>
          <strong>{row.created ? formatBoardDate(row.created.slice(0, 10)) : "Not available"}</strong>
        </div>
        <div className="ft3-request-field">
          <small>Current status</small>
          <strong>{row.status}</strong>
        </div>
      </div>
      <h4>Fuel event details</h4>
      <div className="ft3-request-detail-grid">
        <div className="ft3-request-field">
          <small>Event date</small>
          <strong>{formatBoardDate(row.date)}</strong>
        </div>
        <div className="ft3-request-field">
          <small>Quantity</small>
          <strong>{row.quantity ? row.quantity + " L" : "Not available"}</strong>
        </div>
        <div className="ft3-request-field">
          <small>Pump reference</small>
          <strong>{textValue(row.pump, "Not available")}</strong>
        </div>
        <div className="ft3-request-field">
          <small>Reconciliation status</small>
          <strong>{textValue(row.reconcile, "Not available")}</strong>
        </div>
      </div>
      {row.notes ? (
        <div className="ft3-request-notes">
          <strong>Notes</strong>
          <p>{row.notes}</p>
        </div>
      ) : null}
      <p className="ft3-request-data-note">
        Requester identity, vehicle details, routes, odometer readings,
        refueling personnel and approval history are not provided by this
        authorized board record. No lifecycle events are inferred.
      </p>
    </section>
  );
}

function BoardRequests({
  model,
  onFilterChange,
}: {
  model: FuelTrackBoardRequestsModel;
  onFilterChange?: (patch: FuelTrackRequestFilterPatch) => void;
}) {
  const filters = model.filters;

  return (
    <section className="ft3-requests" aria-label="FuelTrack request log">
      <header className="ft3-dashboard-head">
        <div>
          <span className="ft3-eyebrow">FUEL CONTROL / RECORDS</span>
          <h2>All Requests</h2>
          <p>{model.counts.all} authorized board items · {model.counts.pending} pending</p>
        </div>
        <div className="ft3-dashboard-actions">
          <Button variant="outline" size="sm" type="button" className="ft3-soft-action" data-action="ft3-request-copy">
            <FuelTrackIcon name="clipboard-list" /> Copy Summary
          </Button>
          <Button variant="outline" size="sm" type="button" className="ft3-soft-action" data-action="ft3-request-export">
            <FuelTrackIcon name="download" /> Export CSV
          </Button>
          <Button variant="outline" size="sm" type="button" className="ft3-soft-action" data-action="refresh-board">
            <FuelTrackIcon name="refresh-cw" /> Refresh
          </Button>
        </div>
      </header>

      <div className="ft3-request-stats">
        <BoardMetric label="Today" value={numberFormat.format(model.today)} detail="Submitted today" icon="clipboard-list" />
        <BoardMetric label="This Week" value={numberFormat.format(model.week)} detail="Submitted this week" icon="activity" />
        <BoardMetric label="Completion" value={model.completion + "%"} detail="Done / all requests" icon="circle-check" />
        <BoardMetric label="Processed" value={model.processedPercent + "%"} detail="Done + approved + rejected" icon="clock" />
      </div>

      <div className="ft3-request-filters" aria-label="Status filters">
        {boardStatuses.map((status) => (
          <button
            type="button"
            className={cn("ft3-request-filter", filters.status === status.key && "is-active")}
            data-action="ft3-request-status"
            data-status={status.key}
            aria-pressed={filters.status === status.key}
            key={status.key}
          >
            {status.label} <strong>{model.counts[status.key as keyof typeof model.counts]}</strong>
          </button>
        ))}
      </div>

      <div className="ft3-request-controls">
        <label className="ft3-request-search-label" htmlFor="ft3-request-search">
          Search requests
        </label>
        <Input
          id="ft3-request-search"
          type="search"
          maxLength={120}
          autoComplete="off"
          placeholder="Search by request title or authorized reference"
          value={filters.search}
          onChange={(event) => onFilterChange?.({
                search: event.currentTarget.value,
                limit: 25,
                expandedId: null,
              })}
        />
        <label htmlFor="ft3-request-from">Event date from</label>
        <Input
          id="ft3-request-from"
          type="date"
          value={filters.from}
          onChange={(event) => onFilterChange?.({
            from: event.currentTarget.value,
            limit: 25,
            expandedId: null,
          })}
        />
        <label htmlFor="ft3-request-to">Event date to</label>
        <Input
          id="ft3-request-to"
          type="date"
          value={filters.to}
          onChange={(event) => onFilterChange?.({
            to: event.currentTarget.value,
            limit: 25,
            expandedId: null,
          })}
        />
        <Button variant="outline" size="sm"
          type="button"
          className="ft3-soft-action"
          data-action="ft3-request-sort"
          aria-label={"Sort requests " + (filters.sort === "newest" ? "oldest first" : "newest first")}
        >
          {filters.sort === "newest" ? "↓ Newest first" : "↑ Oldest first"}
        </Button>
        <Button variant="outline" size="sm" type="button" className="ft3-soft-action" data-action="ft3-request-clear">
          Clear filters
        </Button>
      </div>

      <div className="ft3-request-quick-dates" aria-label="Quick event date ranges">
        {[
          ["today", "Today"],
          ["week", "This Week"],
          ["month", "This Month"],
          ["last-month", "Last Month"],
        ].map(([key, label]) => (
          <button type="button" data-action="ft3-request-period" data-period={key} key={key}>
            {label}
          </button>
        ))}
      </div>

      {model.invalidRange ? (
        <p role="alert" className="ft3-request-invalid">
          The starting date must not be after the ending date.
        </p>
      ) : null}

      <section className="ft3-panel ft3-request-log">
        <header className="ft3-panel-head">
          <div>
            <h3>Request Log</h3>
            <p>Use the expand button to review available signed record fields</p>
          </div>
          <span className="ft3-request-count">
            {model.visible.length} of {model.filteredCount} shown
          </span>
        </header>
        <div className="ft3-request-table-scroll">
          <table className="ft3-request-table">
            <thead>
              <tr>
                <th scope="col">Request</th>
                <th scope="col">Pump ref</th>
                <th scope="col">Type</th>
                <th scope="col">Status</th>
                <th scope="col">Refueled by / at</th>
                <th scope="col">Event date</th>
                <th scope="col">Details</th>
              </tr>
            </thead>
            <tbody>
              {model.visible.length > 0 ? model.visible.map((row) => {
                const expanded = filters.expandedId === row.id;

                return (
                  <Fragment key={row.id}>
                    <tr
                      className="ft3-request-row"
                      data-action="ft3-request-expand"
                      data-id={row.id}
                      key={row.id}
                    >
                      <td>
                        <button
                          type="button"
                          className="ft3-request-expand"
                          data-action="ft3-request-expand"
                          data-id={row.id}
                          aria-label={(expanded ? "Collapse" : "Expand") + " request " + row.title}
                          aria-expanded={expanded}
                        >
                          <span className="ft3-request-person" aria-hidden="true"><FuelTrackIcon name="users" /></span>
                          <span className="ft3-request-heading">
                            {row.title}
                            <small>{row.reference || "Fuel event reference unavailable"}</small>
                          </span>
                        </button>
                      </td>
                      <td>{row.pump || "—"}</td>
                      <td><span className="ft3-request-type">Fuel event</span></td>
                      <td>
                        <span className={"ft3-status-pill ft3-status-" + row.category}>
                          {row.status}
                        </span>
                      </td>
                      <td>—</td>
                      <td>{formatBoardDate(row.date)}</td>
                      <td>
                        <button
                          type="button"
                          className="ft3-request-chevron"
                          data-action="ft3-request-expand"
                          data-id={row.id}
                          aria-label={expanded ? "Collapse request details" : "Expand request details"}
                          aria-expanded={expanded}
                        >
                          <FuelTrackIcon name={expanded ? "chevron-left" : "chevron-right"} />
                        </button>
                      </td>
                    </tr>
                    {expanded ? (
                      <tr className="ft3-request-detail-row" key={row.id + "-detail"}>
                        <td colSpan={7}><BoardRequestDetails row={row} /></td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              }) : (
                <tr>
                  <td colSpan={7}>
                    <div className="ft3-empty">
                      <strong>No matching requests</strong>
                      <p>No authorized board items match the current filters.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {model.canLoadMore ? (
          <footer className="ft3-request-footer">
            <button type="button" data-action="ft3-request-more">
              Load more ({model.filteredCount - model.visible.length} remaining)
            </button>
          </footer>
        ) : null}
      </section>

      <p className="ft3-request-data-note">
        Source: current authorized FuelTrack+ v3 board records. The screenshots
        are layout references; requester, vehicle, approval and trip histories
        require separate backend integration.
      </p>
    </section>
  );
}

/** CP-FT-MONDAY-PARITY-02 — submitted → approved → refueling done → completed,
 * as the reference register draws it. Dates only from the verified row. */
const LIFECYCLE_STAGES = [
  { key: "submitted", label: "Submitted" },
  { key: "approved", label: "Approved" },
  { key: "refueling_done", label: "Refueling Done" },
  { key: "completed", label: "Completed" },
] as const;

function stageDate(row: FuelTrackSignedRequest, key: string) {
  if (key === "submitted") return row.created_at;
  if (key === "approved") return row.decided_at || null;
  if (key === "refueling_done") return row.refueled_at || null;
  return row.completed_at || null;
}

function RequestLifecycle({ row }: { row: FuelTrackSignedRequest }) {
  const rejected = row.state === "rejected";
  const reached = rejected ? 0 : LIFECYCLE_STAGES.findIndex((stage) => stage.key === row.state);
  return (
    <div className="ftx-lifecycle" aria-label="Request lifecycle">
      <span className="ftx-label">Request lifecycle</span>
      <ol className={cn(rejected && "is-rejected")}>
        {LIFECYCLE_STAGES.map((stage, index) => {
          const done = reached >= 0 && index < reached;
          const current = index === reached;
          const at = done || current ? stageDate(row, stage.key) : null;
          return (
            <li key={stage.key} className={cn(done && "is-done", current && "is-current")} aria-current={current ? "step" : undefined}>
              <i aria-hidden="true" />
              <strong>{rejected && current ? "Rejected" : stage.label}</strong>
              <small>{at ? formatSignedDate(at) : "—"}</small>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function DetailTile({ icon, label, value }: { icon: FuelTrackIconName; label: string; value: ReactNode }) {
  return (
    <div className="ftx-tile">
      <span aria-hidden="true"><FuelTrackIcon name={icon} /></span>
      <div><small>{label}</small><strong>{value}</strong></div>
    </div>
  );
}

function SignedRequestDetails({ row }: { row: FuelTrackSignedRequest }) {
  const details = row.details || {};
  const reference = "FT-" + row.id.replace(/-/g, "").slice(0, 12).toUpperCase();
  if (row.summary_only) {
    // Another member's request: only the shared summary fields are shown.
    const summaryFields: [string, ReactNode][] = [
      ["Request type", row.kind === "container" ? "Container refill" : "Vehicle fuel"],
      ["Revision", row.revision],
      ["Created", formatSignedDate(row.created_at)],
      ["Updated", row.updated_at ? formatSignedDate(row.updated_at) : "—"],
      ["Is mine", row.is_mine ? "Yes" : "No"],
    ];
    return (
      <div className="ftx-detail">
        <span className="ftx-label">Shared request summary · {reference}</span>
        <dl className="ftx-facts">
          {summaryFields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        <p className="ftx-note">Detailed request fields and receipts remain subject to existing permissions.</p>
        <RequestLifecycle row={row} />
      </div>
    );
  }
  const vehicle = row.kind !== "container";
  return (
    <div className="ftx-detail">
      <span className="ftx-label">Request information · {reference}</span>
      <div className="ftx-tiles">
        <DetailTile icon="user" label="Requestor" value={row.requestor_name} />
        <DetailTile icon={vehicle ? "truck" : "box"} label={vehicle ? "Vehicle / Plate" : "Containers"} value={vehicle ? textValue(details.plate) : textValue(details.containerCount)} />
        <DetailTile icon="fuel" label="Type" value={vehicle ? "Vehicle Fuel" : "Container Refill"} />
        <DetailTile icon="calendar" label="Submitted" value={formatSignedDate(row.created_at)} />
      </div>
      <div className="ftx-purpose">
        <span className="ftx-label">Purpose / Justification</span>
        <p>{textValue(details.purpose)}</p>
      </div>
      {vehicle ? (
        <>
          <span className="ftx-label">Trip details</span>
          <div className="ftx-tiles">
            <DetailTile icon="map-pin" label="Origin" value={textValue(details.origin)} />
            <DetailTile icon="navigation" label="Destination" value={textValue(details.destination)} />
            <DetailTile icon="ruler" label="Distance" value={details.distance != null ? numberFormat.format(Number(details.distance)) + " km" : "—"} />
            <DetailTile icon="gauge" label="Odometer reading" value={details.odometer != null ? numberFormat.format(Number(details.odometer)) + " km" : "—"} />
          </div>
          <span className="ftx-label">Vehicle owner</span>
          <div className="ftx-tiles"><DetailTile icon="user" label="Owner" value={textValue(details.owner)} /></div>
        </>
      ) : (
        <>
          <span className="ftx-label">Responsibility</span>
          <div className="ftx-tiles"><DetailTile icon="user" label="Responsible person" value={textValue(details.responsiblePerson)} /></div>
        </>
      )}
      {row.state === "completed" || row.receipt_number ? (
        <>
          <span className="ftx-label">Refueling</span>
          <div className="ftx-tiles">
            <DetailTile icon="dollar-sign" label="Actual amount" value={formatPeso(row.actual_amount)} />
            <DetailTile icon="droplet" label="Fuel quantity" value={toNumber(row.fuel_liters) !== null ? literFormat.format(Number(row.fuel_liters)) + " L" : "—"} />
            <DetailTile icon="receipt" label="Receipt number" value={textValue(row.receipt_number)} />
          </div>
        </>
      ) : null}
      <RequestLifecycle row={row} />
    </div>
  );
}

/** Manila calendar day for "today" / "this week" counts. */
const manilaDay = (value: string | Date) => {
  const date = typeof value === "string" ? new Date(Date.parse(value)) : value;
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(date)
    : "";
};

const PERIODS = [
  { key: "today", label: "Today" },
  { key: "week", label: "This Week" },
  { key: "month", label: "This Month" },
  { key: "last-month", label: "Last Month" },
] as const;

function SignedRequests({
  model,
  snapshot,
  onFilterChange,
}: {
  model: FuelTrackSignedRequestsModel;
  snapshot: FuelTrackSignedSnapshot;
  onFilterChange?: (patch: FuelTrackRequestFilterPatch) => void;
}) {
  const summary = model.summary;
  const sharedSummaryAvailable = snapshot.sharedSummaryStatus === "VERIFIED_SHARED_SUMMARY_READ";
  const counts: Record<string, number> = {
    all: Number(summary.total || 0),
    submitted: Number(summary.submitted || 0),
    approved: Number(summary.approved || 0),
    refueling_done: Number(summary.refuelingDone || 0),
    completed: Number(summary.completed || 0),
    rejected: Number(summary.rejected || 0),
  };
  const mineCount = Number(snapshot.mySummary?.total ?? (
    snapshot.role === "User"
      ? snapshot.summary.total
      : snapshot.rows.filter((row) => row.is_mine === true).length
  ));
  const scopeWarning = !sharedSummaryAvailable
    ? snapshot.role === "Admin"
      ? "Shared summary unavailable. Showing the existing administrator read."
      : "Shared summary unavailable. Showing only your existing personal requests."
    : "";
  const scopes = [
    { key: "all", label: "All Requests", count: Number(snapshot.summary.total || 0), disabled: !sharedSummaryAvailable && snapshot.role !== "Admin" },
    { key: "mine", label: "My Requests", count: mineCount, disabled: !sharedSummaryAvailable && snapshot.role === "Admin" && !snapshot.rows.some((row) => row.is_mine === true) },
  ] as const;

  // Stat strip: counted from the loaded signed records.
  const today = manilaDay(new Date());
  const weekAgo = manilaDay(new Date(Date.now() - 6 * 86400000));
  const source = model.filters.scope === "mine" ? (snapshot.myRows ?? snapshot.rows.filter((row) => row.is_mine)) : snapshot.rows;
  const createdToday = source.filter((row) => manilaDay(row.created_at) === today).length;
  const createdWeek = source.filter((row) => manilaDay(row.created_at) >= weekAgo).length;
  const decided = counts.all - counts.submitted;
  const percent = (value: number) => (counts.all ? Math.round(value / counts.all * 100) : 0) + "%";
  const datesActive = Boolean(model.filters.from || model.filters.to);
  const emptyTitle = counts.all === 0
    ? model.filters.scope === "mine" ? "No requests created by you yet" : "No requests yet"
    : "No matching requests";

  const statusChips = [
    { key: "all", label: "All", tone: null },
    { key: "completed", label: "Done", tone: "green" },
    { key: "submitted", label: "Pending", tone: "amber" },
    { key: "approved", label: "Approved", tone: "teal" },
    { key: "refueling_done", label: "Refueling Done", tone: "blue" },
    { key: "rejected", label: "Rejected", tone: "red" },
  ] as const;

  return (
    <div className="ftx-page ftx-page-requests">
      <PageHead
        icon="layers"
        title={model.filters.scope === "mine" ? "My Requests" : "All Requests"}
        meta={[
          <MetaCount key="t" value={countFormat.format(counts.all)} label="total" />,
          <MetaCount key="p" value={countFormat.format(counts.submitted)} label="pending" tone="amber" />,
          scopeWarning || null,
        ]}
        actions={
          <>
            <div className="ftx-segmented" role="group" aria-label="Request ownership view">
              {scopes.map((scope) => (
                <button
                  type="button"
                  key={scope.key}
                  disabled={scope.disabled}
                  className={cn(model.filters.scope === scope.key && "is-active")}
                  data-action="ft3-signed-request-scope"
                  data-scope={scope.key}
                  aria-pressed={model.filters.scope === scope.key}
                >
                  {scope.label} <span className="ftx-segmented-count">{countFormat.format(scope.count)}</span>
                </button>
              ))}
            </div>
            <Button variant="outline" size="sm" type="button" data-action="refresh-board">
              <FuelTrackIcon name="refresh-cw" /> Refresh
            </Button>
          </>
        }
      />

      <StatStrip
        label="Request activity"
        items={[
          { key: "today", label: "Today", value: countFormat.format(createdToday), icon: "calendar", tone: "blue" },
          { key: "week", label: "This Week", value: countFormat.format(createdWeek), icon: "trending-up", tone: "red" },
          { key: "completion", label: "Completion", value: percent(counts.completed), icon: "circle-check", tone: "green" },
          { key: "processed", label: "Processed", value: percent(decided), icon: "clock", tone: "teal" },
        ]}
      />

      <div className="ftx-chips" role="group" aria-label="Request status filters">
        {statusChips.map((chip) => (
          <button
            type="button"
            key={chip.key}
            className={cn("ftx-chip", chip.tone && "is-" + chip.tone, model.filters.status === chip.key && "is-active")}
            data-action="ft3-signed-request-status"
            data-status={chip.key}
            aria-pressed={model.filters.status === chip.key}
          >
            {chip.tone ? <i aria-hidden="true" /> : null}
            {chip.label}
            <b>{countFormat.format(counts[chip.key] || 0)}</b>
          </button>
        ))}
      </div>

      <div className="ftx-filters">
        <label className="ftx-search" htmlFor="ft3-signed-request-search">
          <FuelTrackIcon name="search" />
          <Input
            id="ft3-signed-request-search"
            type="search"
            aria-label="Search verified fuel requests"
            maxLength={120}
            value={model.filters.search}
            placeholder={model.filters.scope === "mine" ? "Search your requests, plate or purpose…" : "Search by name or vehicle…"}
            onChange={(event) => onFilterChange?.({
              search: event.currentTarget.value,
              limit: 25,
              expandedId: null,
            })}
          />
        </label>
        <div className="ftx-dates">
          <div className="ftx-date-range">
            <FuelTrackIcon name="calendar" />
            <Input type="date" aria-label="Submitted from" value={model.filters.from || ""} max={model.filters.to || undefined}
              onChange={(event) => onFilterChange?.({ from: event.currentTarget.value, limit: 25, expandedId: null })} />
            <span>to</span>
            <Input type="date" aria-label="Submitted to" value={model.filters.to || ""} min={model.filters.from || undefined}
              onChange={(event) => onFilterChange?.({ to: event.currentTarget.value, limit: 25, expandedId: null })} />
          </div>
          <div className="ftx-periods" role="group" aria-label="Quick date ranges">
            {PERIODS.map((period) => (
              <button type="button" key={period.key} data-action="ft3-signed-request-period" data-period={period.key}>{period.label}</button>
            ))}
          </div>
        </div>
        <div className="ftx-filter-actions">
          <Button variant="outline" size="sm"
            type="button"
            data-action="ft3-signed-request-sort"
            aria-label={"Sort requests " + (model.filters.sort === "newest" ? "oldest first" : "newest first")}
          >
            <FuelTrackIcon name="arrow-up-down" /> {model.filters.sort === "newest" ? "Newest First" : "Oldest First"}
          </Button>
          {model.filters.search || model.filters.status !== "all" || datesActive ? (
            <Button variant="ghost" size="sm" type="button" data-action="ft3-signed-request-clear">Clear</Button>
          ) : null}
        </div>
      </div>

      <Card
        title="Request Log"
        subtitle="Select a row for full details"
        actions={<span className="ftx-card-count" aria-live="polite">{countFormat.format(model.rows.length)} of {countFormat.format(model.count)} shown</span>}
        bodyClassName="ftx-flush"
      >
        {model.rows.length > 0 ? (
          <div className="ftx-table-wrap">
            <table className="ftx-table ftx-log">
              <thead>
                <tr>
                  <th scope="col">Requestor</th>
                  <th scope="col">Vehicle</th>
                  <th scope="col">Type</th>
                  <th scope="col">Status</th>
                  <th scope="col">Refueled by / at</th>
                  <th scope="col">Date</th>
                  <th scope="col"><span className="ftx-visually-hidden">Details</span></th>
                </tr>
              </thead>
              <tbody>
                {model.rows.map((row) => {
                  const expanded = model.filters.expandedId === row.id;
                  const refuelAt = row.refueled_at || (row.state === "completed" ? row.completed_at : null);
                  return (
                    <Fragment key={row.id}>
                      <tr className={cn("ftx-log-row", expanded && "is-open")}>
                        <td data-label="Requestor">
                          <button
                            type="button"
                            className="ftx-row-button"
                            data-action="ft3-signed-request-expand"
                            data-id={row.id}
                            aria-expanded={expanded}
                            aria-controls={"ftx-detail-" + row.id}
                          >
                            <span className="ftx-person">
                              <FuelTrackAvatar name={row.requestor_name} userId={row.requestor_id ?? row.requested_by ?? null} size="sm" />
                              <span><strong>{row.requestor_name}</strong></span>
                            </span>
                          </button>
                        </td>
                        <td data-label="Vehicle">{row.kind === "container" ? "Container × " + textValue(row.details?.containerCount, "1") : textValue(row.reference || row.details?.plate)}</td>
                        <td data-label="Type"><TypeTag kind={row.kind} /></td>
                        <td data-label="Status">
                          <StatePill state={row.state} />
                          {row.summary_only ? <span className="ftx-lock" title="Shared summary — details follow existing permissions"><FuelTrackIcon name="shield-check" /></span> : null}
                        </td>
                        <td data-label="Refueled by / at">
                          {row.refueler_name ? (
                            <span className="ftx-person ftx-person-compact">
                              <FuelTrackAvatar name={row.refueler_name} userId={row.refueler_id ?? null} size="sm" />
                              <span><strong>{row.refueler_name}</strong>{refuelAt ? <small>{formatSignedDate(refuelAt)}</small> : null}</span>
                            </span>
                          ) : refuelAt ? (
                            <span className="ftx-muted">{formatSignedDate(refuelAt)}</span>
                          ) : <span className="ftx-muted" aria-label="Not refueled yet">—</span>}
                        </td>
                        <td data-label="Date">
                          <time dateTime={row.created_at}>{formatDay(row.created_at)}</time>
                          <small>{timeAgo(row.created_at)}</small>
                        </td>
                        <td data-label="Details" className="ftx-chevron-cell">
                          <button type="button" className="ftx-chevron" data-action="ft3-signed-request-expand" data-id={row.id}
                            aria-expanded={expanded} aria-label={(expanded ? "Hide" : "Show") + " details for " + row.requestor_name}>
                            <FuelTrackIcon name={expanded ? "chevron-down" : "chevron-right"} />
                          </button>
                        </td>
                      </tr>
                      {expanded ? (
                        <tr className="ftx-detail-row" id={"ftx-detail-" + row.id}>
                          <td colSpan={7} className="is-full"><SignedRequestDetails row={row} /></td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty icon="search" title={emptyTitle}>
            {counts.all === 0
              ? model.filters.scope === "mine" ? "Your submitted fuel requests will appear here." : "Fuel requests will appear here after they are submitted."
              : "Try another search, status or date range."}
          </Empty>
        )}
        {model.hasMore ? (
          <button type="button" className="ftx-more" data-action="ft3-signed-request-more">Load more</button>
        ) : model.serverHasMore ? (
          <p className="ftx-note ftx-note-center">The newest 200 records are loaded.</p>
        ) : null}
      </Card>
    </div>
  );
}

export function FuelTrackRequests({
  boardModel,
  signedModel,
  snapshot,
  onFilterChange,
}: {
  boardModel: FuelTrackBoardRequestsModel | null;
  signedModel: FuelTrackSignedRequestsModel | null;
  snapshot: FuelTrackSignedSnapshot | null;
  onFilterChange?: (patch: FuelTrackRequestFilterPatch) => void;
}) {
  if (snapshot) {
    if (!signedModel) {
      return (
        <p className="ft3-approval-unavailable" role="status">
          Signed requests unavailable.
        </p>
      );
    }

    return (
      <SignedRequests
        model={signedModel}
        snapshot={snapshot}
        onFilterChange={onFilterChange}
      />
    );
  }

  if (!boardModel) {
    return (
      <section className="ft3-unavailable" role="alert">
        All Requests is unavailable for this board or session.
      </section>
    );
  }

  return <BoardRequests model={boardModel} onFilterChange={onFilterChange} />;
}
