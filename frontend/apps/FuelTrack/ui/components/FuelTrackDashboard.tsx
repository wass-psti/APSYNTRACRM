import { useMemo, useState } from "react";
import { FuelTrackIcon, type FuelTrackIconName } from "./FuelTrackIcon";
import { Button } from "../../../../react/ui/Button";
import { cn } from "../../../../react/ui/utils";
import type {
  FuelTrackDashboardModel,
  FuelTrackSignedSnapshot,
} from "../types";

const numberFormat = new Intl.NumberFormat("en-PH", {
  maximumFractionDigits: 2,
});

const currencyFormat = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
});

const requestDateFormat = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const boardStatuses = [
  { key: "done", label: "Done" },
  { key: "approved", label: "Approved" },
  { key: "pending", label: "Pending" },
  { key: "rejected", label: "Rejected" },
  { key: "other", label: "Other" },
] as const;

const signedStatuses = [
  { key: "submitted", label: "Pending Approval" },
  { key: "approved", label: "Awaiting Refueling" },
  { key: "refueling_done", label: "Refueling Done" },
  { key: "completed", label: "Completed" },
  { key: "rejected", label: "Rejected" },
] as const;

function formatCurrency(value: number | string | null | undefined): string {
  if (value == null || !Number.isFinite(Number(value)) || Number(value) < 0) {
    return "—";
  }

  return currencyFormat.format(Number(value));
}

function formatRequestDate(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? requestDateFormat.format(date) : "—";
}

function signedReference(row: FuelTrackSignedSnapshot["rows"][number]): string {
  return "FT-" + row.id.replace(/-/g, "").slice(0, 12).toUpperCase();
}

function MetricCard({
  title,
  value,
  caption,
  tone,
  icon,
}: {
  title: string;
  value: string;
  caption: string;
  tone: string;
  icon: FuelTrackIconName;
}) {
  return (
    <article className={"ft3-metric ft3-tone-" + tone}>
      <div className="ft3-metric-label">
        <span>{title}</span>
        <span aria-hidden="true" className="ft3-metric-icon"><FuelTrackIcon name={icon} /></span>
      </div>
      <strong>{value}</strong>
      <p>{caption}</p>
    </article>
  );
}

function BoardStatusPanel({ model }: { model: FuelTrackDashboardModel }) {
  const activeStatuses = boardStatuses.filter(
    (status) => model.status[status.key] > 0,
  );
  const scale = model.count || 1;
  let offset = 0;

  return (
    <section className="ft3-panel">
      <header className="ft3-panel-head">
        <div>
          <h3>Status Overview</h3>
          <p>Statuses from authorized board records</p>
        </div>
      </header>
      <svg
        className="ft3-status-track"
        role="img"
        aria-label="Status distribution"
        viewBox="0 0 1000 12"
        preserveAspectRatio="none"
      >
        <rect x="0" y="0" width="1000" height="12" rx="6" fill="#e1ecee" />
        {activeStatuses.map((status) => {
          const count = model.status[status.key];
          const width = 1000 * count / scale;
          const x = offset;
          offset += width;

          return (
            <rect
              key={status.key}
              className={"ft3-status-segment ft3-status-" + status.key}
              x={x}
              y="0"
              width={width}
              height="12"
            >
              <title>{status.label + ": " + count}</title>
            </rect>
          );
        })}
      </svg>
      <div className="ft3-status-list">
        {boardStatuses.map((status) => {
          const count = model.status[status.key];
          const percent = model.count
            ? Math.round(count * 100 / model.count)
            : 0;

          return (
            <div className="ft3-status-row" key={status.key}>
              <span className={"ft3-dot ft3-dot-" + status.key} aria-hidden="true" />
              <span>{status.label}</span>
              <strong>{numberFormat.format(count)}</strong>
              <small>{percent}%</small>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function BoardDashboard({ model }: { model: FuelTrackDashboardModel }) {
  return (
    <div className="ft3-dashboard ft3-dashboard-view">
      <header className="ft3-dashboard-head">
        <div>
          <span className="ft3-eyebrow">FUEL OPERATIONS / OVERVIEW</span>
          <h2>Dashboard</h2>
          <p>{model.source}</p>
        </div>
        <div className="ft3-dashboard-actions">
          <a href="#/fueltrack/requests" className="ft3-soft-action">View requests</a>
          <Button variant="outline" size="sm" type="button" className="ft3-soft-action" data-action="refresh-board">
            <FuelTrackIcon name="refresh-cw" /> Refresh
          </Button>
        </div>
      </header>

      <p className="ft3-info" role="note">
        Reference screenshots show another system with historical fuel data.
        Only live authorized APSYNTRA CRM board records are counted here.
        Cost and vehicle rankings require separate verified domain data.
      </p>

      <div className="ft3-metric-grid">
        <MetricCard
          title="Total spent"
          value="—"
          caption="Financial ledger not connected"
          tone="teal"
          icon="wallet"
        />
        <MetricCard
          title="Fuel volume"
          value={model.volume === null ? "—" : numberFormat.format(model.volume) + " L"}
          caption={model.volume === null
            ? "Incomplete or unavailable quantity data"
            : "Quantity Liters from board items"}
          tone="coral"
          icon="fuel"
        />
        <MetricCard
          title="Requests"
          value={numberFormat.format(model.count)}
          caption="Current board records"
          tone="blue"
          icon="activity"
        />
        <MetricCard
          title="Avg / vehicle"
          value="—"
          caption="Vehicle and cost data not connected"
          tone="gold"
          icon="truck"
        />
      </div>

      <div className="ft3-dashboard-grid">
        <section className="ft3-panel">
          <header className="ft3-panel-head">
            <div>
              <h3>Top Vehicles</h3>
              <p>Cost, volume and trips rankings</p>
            </div>
          </header>
          <div className="ft3-empty">
            <strong>Vehicle rankings unavailable</strong>
            <p>
              The current board has no verified vehicle-cost contract.
              No sample rankings are shown.
            </p>
          </div>
        </section>
        <BoardStatusPanel model={model} />
      </div>

      <section className="ft3-panel">
        <header className="ft3-panel-head">
          <div>
            <h3>Recent Transactions</h3>
            <p>Latest 30 records from this board — read-only</p>
          </div>
          <a className="ft3-text-link" href="#/fueltrack/requests">All requests</a>
        </header>
        {model.recent.length > 0 ? (
          <div className="ft3-recent-scroll">
            <table className="ft3-recent-table">
              <thead>
                <tr>
                  <th scope="col">Request</th>
                  <th scope="col">Status</th>
                  <th scope="col">Event date</th>
                </tr>
              </thead>
              <tbody>
                {model.recent.map((row) => (
                  <tr key={row.id}>
                    <td><span className="ft3-request-title">{row.title}</span></td>
                    <td>
                      <span className={"ft3-status-pill ft3-status-" + row.category}>
                        {row.status}
                      </span>
                    </td>
                    <td>{row.date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="ft3-empty">
            <strong>No transactions on this board yet</strong>
            <p>
              Authorized fuel requests will appear here after the backend is
              integrated and records exist.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function SignedStatusPanel({
  snapshot,
  sharedSummaryAvailable,
}: {
  snapshot: FuelTrackSignedSnapshot;
  sharedSummaryAvailable: boolean;
}) {
  const parts = signedStatuses.map((status) => ({
    ...status,
    count: Number(snapshot.summary[
      status.key === "refueling_done" ? "refuelingDone" : status.key
    ] || 0),
  }));
  const total = parts.reduce((sum, part) => sum + part.count, 0);
  let offset = 0;

  return (
    <section className="ft3-panel ft3-dashboard-pipeline">
      <header className="ft3-panel-head">
        <div>
          <h3>Request pipeline</h3>
          <p>{sharedSummaryAvailable
            ? "Shared workspace request status"
            : snapshot.role === "Admin" ? "Existing administrator request status" : "Your request status"}</p>
        </div>
        <span className="ft3-dashboard-pipeline-total">
          {numberFormat.format(total)} classified
        </span>
      </header>
      <div className="ft3-dashboard-pipeline-body">
        <svg
          className="ft3-dashboard-status-track"
          role="img"
          aria-label={"Request status distribution: " + parts.map((part) =>
            part.label + ": " + part.count
          ).join(", ")}
          viewBox="0 0 1000 14"
          preserveAspectRatio="none"
        >
          <rect
            className="ft3-dashboard-status-track-base"
            x="0"
            y="0"
            width="1000"
            height="14"
            rx="7"
          />
          {parts.map((part) => {
            const width = total ? 1000 * part.count / total : 0;
            const x = offset;
            offset += width;

            return (
              <rect
                key={part.key}
                className={"ft3-dashboard-status-segment ft3-dashboard-status-" + part.key}
                x={x}
                y="0"
                width={width}
                height="14"
              >
                <title>{part.label + ": " + part.count}</title>
              </rect>
            );
          })}
        </svg>
        <div className="ft3-dashboard-stage-grid" role="list">
          {parts.map((part) => {
            const percent = total ? Math.round(part.count * 100 / total) : 0;

            return (
              <article
                className={"ft3-dashboard-stage ft3-dashboard-stage-" + part.key}
                role="listitem"
                data-status={part.key}
                key={part.key}
              >
                <span className="ft3-dashboard-stage-dot" aria-hidden="true" />
                <div className="ft3-dashboard-stage-copy">
                  <span className="ft3-dashboard-stage-label">{part.label}</span>
                  <strong className="ft3-dashboard-stage-count">
                    {numberFormat.format(part.count)}
                  </strong>
                </div>
                <small className="ft3-dashboard-stage-percent">{percent}%</small>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function SignedDashboard({ snapshot }: { snapshot: FuelTrackSignedSnapshot }) {
  const summary = snapshot.summary;
  const sharedSummaryAvailable = snapshot.sharedSummaryStatus === "VERIFIED_SHARED_SUMMARY_READ";
  const financialSummary = snapshot.role === "Admin" ? summary : snapshot.personalSummary || summary;
  const spendLabel = snapshot.role === "Admin" ? "Total spent" : "My completed spend";
  const spendNote = snapshot.role === "Admin"
    ? "Completed workspace fuel transactions"
    : "Your completed fuel transactions";
  const volumeLabel = snapshot.role === "Admin" ? "Fuel volume" : "My completed fuel volume";
  const volumeNote = snapshot.role === "Admin"
    ? "Completed workspace refueling volume"
    : "Your completed refueling volume";
  const total = Number(summary.total || 0);
  const completed = Number(summary.completed || 0);
  const active = Number(summary.submitted || 0)
    + Number(summary.approved || 0)
    + Number(summary.refuelingDone || 0);
  const rejected = Number(summary.rejected || 0);
  const completion = total ? Math.min(100, Math.round(completed / total * 100)) : 0;
  const progress = 251.2 * completion / 100;
  const volume = financialSummary.totalLiters != null && Number.isFinite(Number(financialSummary.totalLiters))
    ? numberFormat.format(Number(financialSummary.totalLiters)) + " L"
    : "—";

  // CP-FT-MONDAY-PARITY-01 — the reference dashboard filters the recent list in
  // place. Purely a view filter over the rows the signed read already returned.
  const [recentFilter, setRecentFilter] = useState<string>("all");
  const recentChips = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of snapshot.rows) {
      counts.set(row.state, (counts.get(row.state) || 0) + 1);
    }
    return [
      { key: "all", label: "All", count: snapshot.rows.length },
      ...signedStatuses
        .filter((status) => (counts.get(status.key) || 0) > 0)
        .map((status) => ({
          key: status.key as string,
          label: status.label as string,
          count: counts.get(status.key) || 0,
        })),
    ];
  }, [snapshot]);
  const recentRows = useMemo(
    () => (recentFilter === "all"
      ? snapshot.rows
      : snapshot.rows.filter((row) => row.state === recentFilter)
    ).slice(0, 8),
    [snapshot, recentFilter],
  );

  return (
    <div className="ft3-dashboard ft3-signed-rich ft3-dashboard-view">
      <section className="ft3-dashboard-hero" aria-label="Fuel operations summary">
        <div className="ft3-dashboard-hero-top">
          <div>
            <span className="ft3-dashboard-kicker">
              <FuelTrackIcon name="layout-dashboard" /> {manilaGreeting()}
            </span>
            <h2>Fuel operations at a glance</h2>
            <p>{sharedSummaryAvailable
              ? "Shared workspace request status and authorized financial totals"
              : snapshot.role === "Admin"
                ? "Existing administrator request status and authorized financial totals"
                : "Your request status and authorized financial totals"}</p>
          </div>
          <span className="ft3-dashboard-live">
            <span aria-hidden="true" />
            Verified signed data
          </span>
        </div>

        <div className="ft3-dashboard-hero-main">
          <div className="ft3-dashboard-financials">
            <article className="ft3-dashboard-financial-card">
              <span className="ft3-dashboard-financial-label"><FuelTrackIcon name="wallet" /> {spendLabel}</span>
              <strong className="ft3-dashboard-financial-value">
                {formatCurrency(financialSummary.totalAmount)}
              </strong>
              <small className="ft3-dashboard-financial-note">{spendNote}</small>
            </article>
            <article className="ft3-dashboard-financial-card">
              <span className="ft3-dashboard-financial-label"><FuelTrackIcon name="fuel" /> {volumeLabel}</span>
              <strong className="ft3-dashboard-financial-value">{volume}</strong>
              <small className="ft3-dashboard-financial-note">{volumeNote}</small>
            </article>
          </div>

          <aside className="ft3-dashboard-completion" aria-label="Request completion">
            <div className="ft3-dashboard-progress-wrap">
              <svg
                className="ft3-dashboard-progress"
                viewBox="0 0 96 96"
                role="img"
                aria-label={"Completion rate " + completion + " percent"}
              >
                <circle className="ft3-dashboard-progress-track" cx="48" cy="48" r="40" />
                <circle
                  className="ft3-dashboard-progress-value"
                  cx="48"
                  cy="48"
                  r="40"
                  strokeDasharray={progress + " 251.2"}
                  transform="rotate(-90 48 48)"
                />
              </svg>
              <div className="ft3-dashboard-progress-copy">
                <strong>{completion}%</strong>
                <span>Completed</span>
              </div>
            </div>
            <p>
              {numberFormat.format(completed)} of {numberFormat.format(total)} requests completed
            </p>
          </aside>
        </div>

        <div className="ft3-dashboard-hero-footer">
          <div><span>Total requests</span><strong>{numberFormat.format(total)}</strong></div>
          <div><span>In workflow</span><strong>{numberFormat.format(active)}</strong></div>
          <div><span>Rejected</span><strong>{numberFormat.format(rejected)}</strong></div>
        </div>
      </section>

      {!sharedSummaryAvailable ? (
        <p className="ft3-analytics-footnote" role="status">
          Shared workspace summary unavailable. The figures below reflect only the existing authorized view.
        </p>
      ) : null}
      <div className="ft3-dashboard-insight-grid">
        <SignedStatusPanel snapshot={snapshot} sharedSummaryAvailable={sharedSummaryAvailable} />
        <section className="ft3-panel ft3-dashboard-leaderboard" aria-label="Requestor leaderboard">
          <header className="ft3-panel-head">
            <div>
              <h3>Requestor activity</h3>
              <p>Who is submitting the fuel requests in this response</p>
            </div>
          </header>
          <TopRequestors snapshot={snapshot} />
        </section>
      </div>

      <section className="ft3-panel ft3-dashboard-recent">
        <header className="ft3-panel-head">
          <div>
            <h3>Recent Fuel Requests</h3>
            <p>{sharedSummaryAvailable
              ? "Latest shared requests · up to 8 shown"
              : snapshot.role === "Admin"
                ? "Latest administrator-visible requests · up to 8 shown"
                : "Your latest requests · up to 8 shown"}</p>
          </div>
          <Button asChild variant="ghost" size="sm" className="ft3-text-link tw:h-auto tw:p-0"><a href="#/fueltrack/requests">View all requests <FuelTrackIcon name="arrow-right" /></a></Button>
        </header>
        {snapshot.rows.length > 0 ? (
          <div className="ft3-dashboard-recent-filters" role="group" aria-label="Filter recent fuel requests by status">
            {recentChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                className={cn("ft3-dashboard-recent-chip", "is-" + chip.key, recentFilter === chip.key && "is-active")}
                aria-pressed={recentFilter === chip.key}
                onClick={() => setRecentFilter(chip.key)}
              >
                <span>{chip.label}</span>
                <strong>{numberFormat.format(chip.count)}</strong>
              </button>
            ))}
          </div>
        ) : null}
        {recentRows.length > 0 ? (
          <div className="ft3-recent-scroll">
            <table className="ft3-recent-table ft3-signed-table">
              <thead>
                <tr>
                  <th scope="col">Requestor</th>
                  <th scope="col">Reference</th>
                  <th scope="col">Status</th>
                  <th scope="col">Submitted</th>
                </tr>
              </thead>
              <tbody>
                {recentRows.map((row) => (
                  <tr key={row.id}>
                    <td><strong className="ft3-request-title">{row.requestor_name}</strong></td>
                    <td>
                      <strong>{signedReference(row)}</strong>
                      {!row.summary_only && row.kind === "vehicle" && row.details?.plate ? (
                        <small>{String(row.details.plate)}</small>
                      ) : null}
                      {!row.summary_only && row.kind === "container" && row.details?.containerCount ? (
                        <small>Container × {Number(row.details.containerCount)}</small>
                      ) : null}
                    </td>
                    <td>
                      <span className={"ft3-status-pill ft3-signed-status-" + row.state}>
                        {signedStatuses.find((status) => status.key === row.state)?.label || row.state}
                      </span>
                    </td>
                    <td>
                      <time dateTime={row.created_at}>{formatRequestDate(row.created_at)}</time>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="ft3-empty">
            <strong>{snapshot.rows.length ? "No requests with this status" : "No fuel requests in this signed response"}</strong>
            <p>{snapshot.rows.length
              ? "Choose another status to see the loaded requests."
              : "Submitted requests will appear after they are saved."}</p>
          </div>
        )}
      </section>
    </div>
  );
}


/** CP-FT-MONDAY-PARITY-01 — the reference dashboard opens with a greeting, so
 * the operator sees whose workspace this is before the figures. Manila-local,
 * matching every other date on this screen. */
function manilaGreeting() {
  const hour = Number(
    new Intl.DateTimeFormat("en-PH", {
      timeZone: "Asia/Manila",
      hour: "numeric",
      hour12: false,
    }).format(new Date()),
  );
  if (!Number.isFinite(hour)) return "WELCOME";
  if (hour < 12) return "GOOD MORNING";
  if (hour < 18) return "GOOD AFTERNOON";
  return "GOOD EVENING";
}

function requestorInitials(name: string) {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2)
    .map((part) => Array.from(part)[0] || "").join("").toUpperCase() || "A";
}

/** Counts only the verified rows already returned by the signed read. No
 * request totals are inferred for requestors outside that response. */
function TopRequestors({ snapshot }: { snapshot: FuelTrackSignedSnapshot }) {
  const leaders = useMemo(() => {
    const tally = new Map<string, number>();
    for (const row of snapshot.rows) {
      const name = String(row.requestor_name || "").trim();
      if (!name) continue;
      tally.set(name, (tally.get(name) || 0) + 1);
    }
    return [...tally.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 5);
  }, [snapshot]);

  if (!leaders.length) return null;
  const top = leaders[0][1] || 1;

  return (
    <div className="ft3-dashboard-requestors" aria-label="Top requestors">
      <span className="ft3-dashboard-requestors-label">
        <FuelTrackIcon name="users" /> TOP REQUESTORS
      </span>
      <ol className="ft3-dashboard-requestor-list">
        {leaders.map(([name, count]) => (
          <li className="ft3-dashboard-requestor" key={name}>
            <span className="ft3-dashboard-requestor-avatar" aria-hidden="true">
              {requestorInitials(name)}
            </span>
            <span className="ft3-dashboard-requestor-name">{name}</span>
            <span className="ft3-dashboard-requestor-bar" aria-hidden="true">
              <span style={{ width: Math.round(count / top * 100) + "%" }} />
            </span>
            <strong className="ft3-dashboard-requestor-count">{count}</strong>
          </li>
        ))}
      </ol>
      <small className="ft3-dashboard-requestors-note">
        Counted from the {snapshot.rows.length} records in this signed response.
      </small>
    </div>
  );
}

export function FuelTrackDashboard({
  model,
  snapshot,
}: {
  model: FuelTrackDashboardModel | null;
  snapshot: FuelTrackSignedSnapshot | null;
}) {
  if (snapshot) {
    return <SignedDashboard snapshot={snapshot} />;
  }

  if (!model) {
    return (
      <section className="ft3-unavailable" role="alert">
        FuelTrack dashboard is unavailable for this board or session.
      </section>
    );
  }

  return <BoardDashboard model={model} />;
}
