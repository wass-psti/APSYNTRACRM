import { Input } from "../../../../react/ui/Input";
import { FuelTrackIcon, type FuelTrackIconName } from "./FuelTrackIcon";
import { Button } from "../../../../react/ui/Button";
import { cn } from "../../../../react/ui/utils";
import { Fragment } from "react";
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

/** CP-FT-MONDAY-PARITY-01 — the reference register shows each request's progress
 * through the existing signed workflow: a request is submitted, an Admin
 * approves it, it waits for refueling, and it closes once the receipt and
 * refueling details are recorded. Stage dates come only from the verified row;
 * nothing is inferred for a stage the record has not reached. */
const LIFECYCLE_STAGES = [
  { key: "submitted", label: "Submitted" },
  { key: "approved", label: "Approved" },
  { key: "refueling_done", label: "Refueling Done" },
  { key: "completed", label: "Completed" },
] as const;

function RequestLifecycle({ row }: { row: FuelTrackSignedRequest }) {
  const rejected = row.state === "rejected";
  const reachedIndex = rejected
    ? 0
    : LIFECYCLE_STAGES.findIndex((stage) => stage.key === row.state);
  const updated = row.updated_at || row.created_at;

  return (
    <div className="ft3-request-lifecycle" aria-label="Request lifecycle">
      <span className="ft3-request-lifecycle-label">REQUEST LIFECYCLE</span>
      <ol className={cn("ft3-request-lifecycle-track", rejected && "is-rejected")}>
        {LIFECYCLE_STAGES.map((stage, index) => {
          const done = reachedIndex >= 0 && index < reachedIndex;
          const current = index === reachedIndex;
          const at = index === 0
            ? row.created_at
            : current
              ? updated
              : null;
          return (
            <li
              key={stage.key}
              className={cn(
                "ft3-request-lifecycle-stage",
                done && "is-done",
                current && "is-current",
              )}
              aria-current={current ? "step" : undefined}
            >
              <span className="ft3-request-lifecycle-dot" aria-hidden="true" />
              <span className="ft3-request-lifecycle-copy">
                <strong>{stage.label}</strong>
                <small>{at ? formatSignedDate(at) : "\u2014"}</small>
              </span>
            </li>
          );
        })}
      </ol>
      {rejected ? (
        <p className="ft3-request-lifecycle-note" role="status">
          This request was rejected on {formatSignedDate(updated)} and did not enter the refueling queue.
        </p>
      ) : null}
    </div>
  );
}

function SignedRequestDetails({ row }: { row: FuelTrackSignedRequest }) {
  const summaryOnly = row.summary_only === true;
  const reference = signedReference(row);
  const type = row.kind === "vehicle" ? "Vehicle" : "Container";
  const details = row.details || {};
  const fields: Array<[string, unknown]> = summaryOnly
    ? [
        ["Request ID", reference],
        ["Requestor", row.requestor_name],
        ["Request type", type],
        ["Status", signedStateLabels[row.state] || "Unknown"],
        ["Revision", row.revision],
        ["Created", formatSignedDate(row.created_at)],
        ["Updated", formatSignedDate(row.updated_at || row.created_at)],
        ["Is mine", row.is_mine ? "Yes" : "No"],
      ]
    : [
        ["Requestor", row.requestor_name],
        ["Reference", reference],
        ["Request type", type],
        ["Status", signedStateLabels[row.state] || "Unknown"],
        ["Submitted", formatSignedDate(row.created_at)],
        ["Purpose", details.purpose],
        ...(row.kind === "vehicle"
          ? [
              ["Vehicle plate", details.plate],
              ["Vehicle owner", details.owner],
              ["Origin", details.origin],
              ["Destination", details.destination],
              ["Odometer", details.odometer],
              ["Distance", details.distance],
            ] as Array<[string, unknown]>
          : [
              ["Responsible person", details.responsiblePerson],
              ["Container count", details.containerCount],
            ] as Array<[string, unknown]>),
      ];

  const visibleFields = fields.filter(([, value]) =>
    value !== undefined && value !== null && String(value).trim() !== ""
  );

  return (
    <section
      className="ft3-request-detail"
      aria-label={summaryOnly ? "Shared request summary" : "Verified request details"}
    >
      <header className="ft3-request-detail-heading">
        <div>
          <span>{summaryOnly ? "SHARED SUMMARY" : "VERIFIED RECORD"}</span>
          <h4>{summaryOnly ? "Shared request summary" : "Verified request details"}</h4>
        </div>
        <span className="ft3-request-detail-reference">
          {summaryOnly ? "Summary only" : reference}
        </span>
      </header>
      <RequestLifecycle row={row} />
      <div className="ft3-request-detail-grid">
        {visibleFields.map(([label, value]) => (
          <div className="ft3-request-detail-field" key={label}>
            <small>{label}</small>
            <strong>{textValue(value)}</strong>
          </div>
        ))}
      </div>
      {summaryOnly ? (
        <p className="ft3-analytics-footnote">
          Detailed request fields and receipts remain subject to their existing permissions.
        </p>
      ) : null}
    </section>
  );
}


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
  const scopeTitle = model.filters.scope === "mine" ? "My Requests" : "All Requests";
  const scopeDescription = model.filters.scope === "mine"
    ? "Review the requests you submitted."
    : sharedSummaryAvailable
      ? "Review shared request summaries and your authorized request details."
      : "Review the existing administrator request view; shared summary is temporarily unavailable.";
  const emptyTitle = Number(summary.total || 0) === 0
    ? model.filters.scope === "mine" ? "No requests created by you yet" : "No requests yet"
    : "No matching requests";
  const emptyDescription = Number(summary.total || 0) === 0
    ? model.filters.scope === "mine"
      ? "Your submitted fuel requests will appear here."
      : "Shared fuel requests will appear here after they are submitted."
    : "Try another search term or select a different status.";

  const metrics = [
    { label: "Total requests", key: "all", note: model.filters.scope === "mine" ? "Your requests" : "Shared workspace records", tone: "total", icon: "clipboard-list" },
    { label: "Pending approval", key: "submitted", note: "Awaiting review", tone: "pending", icon: "clock" },
    { label: "Approved", key: "approved", note: "Awaiting refueling", tone: "approved", icon: "check" },
    { label: "Refueling done", key: "refueling_done", note: "Awaiting final receipt", tone: "refueling", icon: "fuel" },
    { label: "Completed", key: "completed", note: "Finalized transactions", tone: "completed", icon: "circle-check" },
    { label: "Rejected", key: "rejected", note: "Declined requests", tone: "rejected", icon: "x" },
  ] as const;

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

  return (
    <section className="ft3-requests ft3-signed-rich">
      <header className="ft3-requests-hero">
        <div className="ft3-requests-hero-copy">
          <span className="ft3-requests-kicker">FUEL CONTROL / REQUEST REGISTER</span>
          <h2>{scopeTitle}</h2>
          <p>{scopeDescription}</p>
        </div>
        <div className="ft3-requests-hero-actions">
          <span className="ft3-requests-verified">
            <span aria-hidden="true" />Verified signed data
          </span>
          <div className="ft3-requests-total">
            <strong>{numberFormat.format(counts.all)}</strong>
            <span>Total requests</span>
          </div>
          <Button variant="outline" size="sm" type="button" className="ft3-soft-action" data-action="refresh-board">
            <FuelTrackIcon name="refresh-cw" /> Refresh
          </Button>
        </div>
      </header>

      <div className="ft3-request-stats">
        {metrics.map((metric) => (
          <SignedMetric
            key={metric.key}
            label={metric.label}
            value={counts[metric.key]}
            note={metric.note}
            tone={metric.tone}
            icon={metric.icon}
          />
        ))}
      </div>

      <section className="ft3-request-workspace" aria-label="Request filters and register">
        <div className="ft3-request-workspace-head">
          <div>
            <span>REQUEST WORKSPACE</span>
            <h3>Find a request</h3>
            <p>Filter the verified ledger without changing request records.</p>
          </div>
          <span className="ft3-request-workspace-count" aria-live="polite">
            {numberFormat.format(model.count)} matching in loaded records
          </span>
        </div>

        <div className="ft3-request-filters ft3-request-scope" role="group" aria-label="Request ownership view">
          {scopes.map((scope) => (
            <button
              type="button"
              disabled={scope.disabled}
              className={cn("ft3-request-filter", model.filters.scope === scope.key && "is-active")}
              data-action="ft3-signed-request-scope"
              data-scope={scope.key}
              aria-pressed={model.filters.scope === scope.key}
              key={scope.key}
            >
              <span>{scope.label}</span>
              <strong className="ft3-request-filter-count">{numberFormat.format(scope.count)}</strong>
            </button>
          ))}
        </div>
        {scopeWarning ? <p className="ft3-analytics-footnote" role="status">{scopeWarning}</p> : null}

        <div className="ft3-request-filters" aria-label="Request status filters">
          {signedStatuses.map((status) => (
            <button
              type="button"
              className={cn("ft3-request-filter", model.filters.status === status.key && "is-active")}
              data-action="ft3-signed-request-status"
              data-status={status.key}
              aria-pressed={model.filters.status === status.key}
              key={status.key}
            >
              <span>{status.label}</span>
              <strong className="ft3-request-filter-count">
                {numberFormat.format(counts[status.key] || 0)}
              </strong>
            </button>
          ))}
        </div>

        <div className="ft3-requests-toolbar">
          <label className="ft3-request-search" htmlFor="ft3-signed-request-search">
            <FuelTrackIcon name="search" />
            <Input
              id="ft3-signed-request-search"
              type="search"
              aria-label="Search verified fuel requests"
              maxLength={120}
              value={model.filters.search}
              placeholder={model.filters.scope === "mine"
                ? "Search your requests, plate, purpose or ID"
                : "Search requestor, type, status, ID or authorized details"}
              onChange={(event) => onFilterChange?.({
                search: event.currentTarget.value,
                limit: 25,
                expandedId: null,
              })}
            />
          </label>
          <div className="ft3-request-toolbar-actions">
            <Button variant="outline" size="sm"
              type="button"
              className="ft3-soft-action"
              data-action="ft3-signed-request-sort"
              aria-label={"Sort requests " + (model.filters.sort === "newest" ? "oldest first" : "newest first")}
            >
              {model.filters.sort === "newest" ? "↓ Newest first" : "↑ Oldest first"}
            </Button>
            <Button variant="outline" size="sm" type="button" className="ft3-soft-action" data-action="ft3-signed-request-clear">
              Clear filters
            </Button>
          </div>
        </div>
      </section>

      <section className="ft3-panel ft3-request-register">
        <header className="ft3-panel-head">
          <div>
            <h3>Request Log</h3>
            <p>{numberFormat.format(model.count)} matching · {numberFormat.format(model.rows.length)} shown</p>
          </div>
          <span className="ft3-request-register-tag">READ ONLY</span>
        </header>

        {model.rows.length > 0 ? (
          <div className="ft3-request-table-scroll" role="region" aria-label="Fuel request records" tabIndex={0}>
            <table className="ft3-request-table">
              <thead>
                <tr>
                  <th scope="col">Request</th>
                  <th scope="col">Type</th>
                  <th scope="col">Status</th>
                  <th scope="col">Refueled at</th>
                  <th scope="col">Submitted</th>
                  <th scope="col"><span className="ft3-visually-hidden">Details</span></th>
                </tr>
              </thead>
              <tbody>
                {model.rows.map((row) => {
                  const expanded = row.id === model.filters.expandedId;
                  const summaryOnly = row.summary_only === true;
                  const name = textValue(row.requestor_name, "Member").trim();
                  const reference = signedReference(row);
                  const type = row.kind === "vehicle" ? "Vehicle" : "Container";
                  const purpose = !summaryOnly ? textValue(row.details?.purpose, "") : "";
                  const authorizedReference = !summaryOnly
                    ? row.kind === "vehicle"
                      ? textValue(row.details?.plate, "")
                      : row.details?.containerCount != null
                        ? "Container × " + Number(row.details.containerCount)
                        : ""
                    : "";

                  return (
                    <Fragment key={row.id}>
                      <tr className={expanded ? "ft3-request-row is-expanded" : "ft3-request-row"}>
                        <td data-label="Request">
                          <div className="ft3-request-identity">
                            <span className="ft3-request-avatar" aria-hidden="true">
                              {signedInitials(name)}
                            </span>
                            <span className="ft3-request-person-copy">
                              <strong>{name}</strong>
                              <small>{reference}</small>
                              {authorizedReference ? <small>{authorizedReference}</small> : null}
                              {purpose ? <small className="ft3-request-purpose">{purpose}</small> : null}
                            </span>
                          </div>
                        </td>
                        <td data-label="Type">
                          <span className="ft3-request-type-badge">
                            <FuelTrackIcon name={row.kind === "vehicle" ? "truck" : "package-search"} />
                            {type}
                          </span>
                        </td>
                        <td data-label="Status">
                          <span className={"ft3-status-pill ft3-signed-status-" + row.state}>
                            {signedStateLabels[row.state] || "Unknown"}
                          </span>
                        </td>
                        <td data-label="Refueled at">
                          {row.state === "completed" || row.state === "refueling_done" ? (
                            <span className="ft3-request-refueled">
                              <FuelTrackIcon name="fuel" />
                              <time dateTime={row.completed_at || row.updated_at || row.created_at}>
                                {formatSignedDate(row.completed_at || row.updated_at || row.created_at)}
                              </time>
                            </span>
                          ) : (
                            <span className="ft3-request-refueled is-pending" aria-label="Not refueled yet">{"\u2014"}</span>
                          )}
                        </td>
                        <td data-label="Submitted">
                          <time dateTime={row.created_at}>{formatSignedDate(row.created_at)}</time>
                        </td>
                        <td data-label="Details">
                          <button
                            className="ft3-request-view"
                            type="button"
                            data-action="ft3-signed-request-expand"
                            data-id={row.id}
                            aria-expanded={expanded}
                            aria-label={(expanded ? "Collapse" : summaryOnly ? "View summary" : "View details") + " for " + name}
                          >
                            <span>{expanded ? "Hide details" : summaryOnly ? "View summary" : "View details"}</span>
                            <span className="ft3-request-view-icon" aria-hidden="true">
                              <FuelTrackIcon name={expanded ? "chevron-left" : "chevron-right"} />
                            </span>
                          </button>
                        </td>
                      </tr>
                      {expanded ? (
                        <tr className="ft3-request-detail-row" key={row.id + "-detail"}>
                          <td colSpan={6}><SignedRequestDetails row={row} /></td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="ft3-empty ft3-request-empty">
            <strong>{emptyTitle}</strong>
            <p>{emptyDescription}</p>
          </div>
        )}

        {model.hasMore ? (
          <div className="ft3-request-load-more">
            <button
              type="button"
              className="ft3-soft-action"
              data-action="ft3-signed-request-more"
            >
              Load more · {numberFormat.format(model.count - model.rows.length)} remaining
            </button>
          </div>
        ) : null}

        {model.serverHasMore ? (
          <p className="ft3-analytics-footnote ft3-request-limit-note">
            {model.filters.scope === "mine"
              ? "Showing your latest 200 requests. Older records require server pagination."
              : "Showing the latest 200 shared request summaries. Older records require server pagination."}
          </p>
        ) : null}
      </section>
    </section>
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
