import { useMemo, useState } from "react";
import { FuelTrackIcon, type FuelTrackIconName } from "./FuelTrackIcon";
import { Button } from "../../../../react/ui/Button";
import { cn } from "../../../../react/ui/utils";
import { FuelTrackAvatar } from "./FuelTrackAvatar";
import {
  Card, Chips, Empty, MetaCount, PageHead, Segmented, StatePill,
  countFormat, formatDay, formatPeso, literFormat, pesoFormat, timeAgo, toNumber, type Tone,
} from "./FuelTrackKit";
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

/**
 * CP-FT-MONDAY-PARITY-02 — the reference dashboard, 1:1: a greeting and title,
 * four headline figures, Top Vehicles beside Status Overview (with Top
 * Requestors), then Recent Transactions. Every figure comes from the signed
 * read; values a viewer is not authorised to see stay "—", never estimated.
 */
type Row = FuelTrackSignedSnapshot["rows"][number];

const DASH_GROUPS = [
  { key: "done", label: "Done", tone: "green" as Tone, states: ["completed"] },
  { key: "approved", label: "Approved", tone: "teal" as Tone, states: ["approved", "refueling_done"] },
  { key: "pending", label: "Pending", tone: "amber" as Tone, states: ["submitted"] },
  { key: "rejected", label: "Rejected", tone: "red" as Tone, states: ["rejected"] },
];

function manilaGreeting() {
  const hour = Number(new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila", hour: "numeric", hour12: false,
  }).format(new Date()));
  if (!Number.isFinite(hour)) return "Welcome";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function firstName(name: string | undefined) {
  const first = String(name || "").trim().split(/\s+/)[0];
  return first && !first.includes("@") ? first : "";
}

const displayReference = (row: Row) =>
  row.kind === "container"
    ? "Container × " + (row.details?.containerCount ?? "1")
    : String(row.reference || row.details?.plate || "Vehicle");
const requestorId = (row: Row) => row.requestor_id ?? row.requested_by ?? null;

type VehicleMetric = "cost" | "volume" | "trips";

export function TopVehicles({ rows, filterable = false, subtitle }: { rows: Row[]; filterable?: boolean; subtitle?: string }) {
  const vehicles = useMemo(() => {
    const byPlate = new Map<string, { plate: string; cost: number; volume: number; trips: number }>();
    for (const row of rows) {
      if (row.kind !== "vehicle") continue;
      const plate = String(row.reference || row.details?.plate || "").trim();
      if (!plate) continue;
      const entry = byPlate.get(plate) || { plate, cost: 0, volume: 0, trips: 0 };
      entry.trips += 1;
      entry.cost += toNumber(row.actual_amount) ?? 0;
      entry.volume += toNumber(row.fuel_liters) ?? 0;
      byPlate.set(plate, entry);
    }
    return [...byPlate.values()];
  }, [rows]);
  const hasCost = vehicles.some((vehicle) => vehicle.cost > 0);
  const [metric, setMetric] = useState<VehicleMetric>(hasCost ? "cost" : "trips");
  const [filter, setFilter] = useState("");
  const needle = filter.trim().toLocaleLowerCase();
  const ranked = [...vehicles]
    .filter((vehicle) => !needle || vehicle.plate.toLocaleLowerCase().includes(needle))
    .sort((a, b) => b[metric] - a[metric] || a.plate.localeCompare(b.plate)).slice(0, filterable ? 12 : 8);
  const top = ranked[0]?.[metric] || 0;
  const valueLabel = (value: number) =>
    metric === "cost" ? formatPeso(value) : metric === "volume" ? literFormat.format(value) + " L" : countFormat.format(value) + (value === 1 ? " trip" : " trips");

  return (
    <Card
      icon="chart-no-axes-column"
      title="Top Vehicles"
      subtitle={subtitle ?? (vehicles.length ? countFormat.format(vehicles.length) + " vehicles in loaded records" : "No vehicle requests yet")}
      actions={
        <>
        {filterable ? (
          <label className="ftx-search is-mini" aria-label="Filter vehicles">
            <FuelTrackIcon name="search" />
            <input type="search" value={filter} maxLength={40} placeholder="Filter…" onChange={(event) => setFilter(event.currentTarget.value)} />
          </label>
        ) : null}
        <Segmented
          label="Rank vehicles by"
          value={metric}
          onChange={setMetric}
          options={[{ key: "cost", label: "Cost" }, { key: "volume", label: "Volume" }, { key: "trips", label: "Trips" }] as const}
        />
        </>
      }
    >
      {ranked.length && top > 0 ? (
        <ol className="ftx-bars">
          {ranked.map((vehicle) => (
            <li key={vehicle.plate}>
              <span className="ftx-bars-label">{vehicle.plate}</span>
              <span className="ftx-bars-track" aria-hidden="true">
                <span style={{ width: Math.max(2, Math.round(vehicle[metric] / top * 100)) + "%" }} />
              </span>
              <span className="ftx-bars-value">{valueLabel(vehicle[metric])}</span>
            </li>
          ))}
        </ol>
      ) : (
        <Empty icon="truck" title={needle && vehicles.length ? "No vehicles match “" + filter.trim() + "”" : vehicles.length ? "Nothing to rank yet" : "No vehicles yet"}>
          {vehicles.length
            ? "Cost and volume appear once refueling details are recorded."
            : "Vehicle requests will be ranked here."}
        </Empty>
      )}
    </Card>
  );
}

function StatusOverview({ snapshot, sharedSummaryAvailable }: {
  snapshot: FuelTrackSignedSnapshot;
  sharedSummaryAvailable: boolean;
}) {
  const summary = snapshot.summary as Record<string, unknown>;
  const total = Number(summary.total || 0);
  const value = (key: string) => {
    if (key === "done") return Number(summary.completed || 0);
    if (key === "approved") return Number(summary.approved || 0) + Number(summary.refuelingDone || 0);
    if (key === "pending") return Number(summary.submitted || 0);
    return Number(summary.rejected || 0);
  };
  const leaders = useMemo(() => {
    const tally = new Map<string, { name: string; id: string | null; count: number }>();
    for (const row of snapshot.rows) {
      const name = String(row.requestor_name || "").trim();
      if (!name) continue;
      const entry = tally.get(name) || { name, id: requestorId(row), count: 0 };
      entry.count += 1;
      entry.id = entry.id || requestorId(row);
      tally.set(name, entry);
    }
    return [...tally.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 4);
  }, [snapshot]);

  return (
    <Card
      icon="circle-dot"
      title="Status Overview"
      subtitle={countFormat.format(total) + " total requests" + (sharedSummaryAvailable ? "" : " · your requests")}
    >
      <div className="ftx-stack" aria-hidden="true">
        {DASH_GROUPS.map((group) => {
          const count = value(group.key);
          return count > 0 ? <span key={group.key} className={"is-" + group.tone} style={{ flexGrow: count }} /> : null;
        })}
      </div>
      <ul className="ftx-legend">
        {DASH_GROUPS.map((group) => {
          const count = value(group.key);
          return (
            <li key={group.key}>
              <i className={"ftx-dot is-" + group.tone} aria-hidden="true" />
              <span>{group.label}</span>
              <b>{countFormat.format(count)}</b>
              <small>{total ? Math.round(count / total * 100) : 0}%</small>
            </li>
          );
        })}
      </ul>
      {leaders.length ? (
        <div className="ftx-leaders">
          <span className="ftx-label"><FuelTrackIcon name="users" /> Top requestors</span>
          <ol>
            {leaders.map((leader) => (
              <li key={leader.name}>
                <FuelTrackAvatar name={leader.name} userId={leader.id} size="sm" />
                <span>{leader.name}</span>
                <b>{countFormat.format(leader.count)}</b>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </Card>
  );
}

function RecentTransactions({ rows }: { rows: Row[] }) {
  const [filter, setFilter] = useState("all");
  const [shown, setShown] = useState(10);
  const counts = useMemo(() => {
    const map: Record<string, number> = { all: rows.length };
    for (const group of DASH_GROUPS) map[group.key] = rows.filter((row) => group.states.includes(row.state)).length;
    return map;
  }, [rows]);
  const group = DASH_GROUPS.find((item) => item.key === filter);
  const visible = group ? rows.filter((row) => group.states.includes(row.state)) : rows;
  const page = visible.slice(0, shown);
  const remaining = visible.length - page.length;

  return (
    <Card
      icon="receipt"
      title="Recent Transactions"
      subtitle={(group ? "Showing " + group.label : "Latest " + countFormat.format(rows.length)) + " · newest first"}
      actions={<Button asChild variant="ghost" size="sm" className="ftx-link"><a href="#/fueltrack/requests">View all <FuelTrackIcon name="arrow-right" /></a></Button>}
      bodyClassName="ftx-flush"
    >
      <div className="ftx-toolbar">
        <Chips
          label="Filter recent transactions by status"
          value={filter}
          onSelect={(key) => { setFilter(key); setShown(10); }}
          options={[{ key: "all", label: "All", count: counts.all }, ...DASH_GROUPS.map((item) => ({ key: item.key, label: item.label, count: counts[item.key], tone: item.tone }))]}
        />
      </div>
      {page.length ? (
        <div className="ftx-table-wrap">
          <table className="ftx-table">
            <thead>
              <tr>
                <th scope="col">Requestor</th>
                <th scope="col" className="is-num">Amount</th>
                <th scope="col">Status</th>
                <th scope="col">Date</th>
              </tr>
            </thead>
            <tbody>
              {page.map((row) => {
                const liters = toNumber(row.fuel_liters);
                return (
                  <tr key={row.id}>
                    <td data-label="Requestor">
                      <span className="ftx-person">
                        <FuelTrackAvatar name={row.requestor_name} userId={requestorId(row)} />
                        <span>
                          <strong>{row.requestor_name}</strong>
                          <small>{displayReference(row)} · FT-{row.id.replace(/-/g, "").slice(0, 12).toUpperCase()}</small>
                        </span>
                      </span>
                    </td>
                    <td data-label="Amount" className="is-num">
                      <strong>{formatPeso(row.actual_amount)}</strong>
                      {liters !== null ? <small>{literFormat.format(liters)} L</small> : null}
                    </td>
                    <td data-label="Status"><StatePill state={row.state} /></td>
                    <td data-label="Date">
                      <time dateTime={row.created_at}>{formatDay(row.created_at)}</time>
                      <small>{timeAgo(row.created_at)}</small>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty icon="receipt" title={rows.length ? "No " + (group?.label.toLowerCase() || "") + " transactions" : "No fuel requests yet"}>
          {rows.length ? (
            <button type="button" className="ftx-text-button" onClick={() => setFilter("all")}>Clear filter to show all</button>
          ) : "Submitted requests will appear here."}
        </Empty>
      )}
      {remaining > 0 ? (
        <button type="button" className="ftx-more" onClick={() => setShown((value) => value + 10)}>
          Show more ({countFormat.format(remaining)} remaining)
        </button>
      ) : null}
    </Card>
  );
}

function SignedDashboard({ snapshot, actorName }: { snapshot: FuelTrackSignedSnapshot; actorName?: string }) {
  const summary = snapshot.summary as Record<string, unknown>;
  const sharedSummaryAvailable = snapshot.sharedSummaryStatus === "VERIFIED_SHARED_SUMMARY_READ";
  const admin = snapshot.role === "Admin";
  // An Admin sees workspace money; a User sees only their own completed spend.
  const financialSummary = (admin ? summary : snapshot.personalSummary || summary) as Record<string, unknown>;
  const total = Number(summary.total || 0);
  const completed = Number(summary.completed || 0);
  const completion = total ? Math.round(completed / total * 100) : 0;
  const spend = toNumber(financialSummary.totalAmount);
  const liters = toNumber(financialSummary.totalLiters);
  const vehiclesWithSpend = new Set(
    snapshot.rows
      .filter((row) => row.kind === "vehicle" && row.state === "completed" && (toNumber(row.actual_amount) ?? 0) > 0)
      .map((row) => String(row.reference || row.details?.plate || "")),
  );
  vehiclesWithSpend.delete("");
  const perVehicle = spend !== null && vehiclesWithSpend.size ? spend / vehiclesWithSpend.size : null;
  const name = firstName(actorName);

  const kpis: { key: string; label: string; value: string; note: string; icon: FuelTrackIconName; tone: Tone; bar?: number }[] = [
    { key: "spent", label: admin ? "Total Spent" : "My Spend", value: spend === null ? "—" : pesoFormat.format(spend), note: "Completed transactions", icon: "dollar-sign", tone: "green" },
    { key: "volume", label: admin ? "Fuel Volume" : "My Fuel Volume", value: liters === null ? "—" : literFormat.format(liters) + " L", note: "Completed refueling", icon: "droplet", tone: "red" },
    { key: "requests", label: "Requests", value: countFormat.format(total), note: completion + "% completed", icon: "trending-up", tone: "blue", bar: completion },
    { key: "vehicle", label: "Avg / Vehicle", value: perVehicle === null ? "—" : pesoFormat.format(perVehicle), note: vehiclesWithSpend.size ? "Across " + vehiclesWithSpend.size + " vehicles" : "No completed vehicle spend", icon: "truck", tone: "amber" },
  ];

  return (
    <div className="ftx-page ftx-page-dashboard">
      <span className="ftx-eyebrow">{manilaGreeting()}{name ? ", " + name : ""}</span>
      <PageHead
        icon="layout-dashboard"
        title="Dashboard"
        meta={[
          <MetaCount key="total" value={countFormat.format(total)} label="total requests tracked" />,
          sharedSummaryAvailable ? null : "Showing your requests",
        ]}
        actions={
          <Button variant="outline" size="sm" type="button" data-action="refresh-board">
            <FuelTrackIcon name="refresh-cw" /> Refresh
          </Button>
        }
      />

      <div className="ftx-kpis" role="list" aria-label="Headline figures">
        {kpis.map((kpi) => (
          <div className={"ftx-kpi is-" + kpi.tone} role="listitem" key={kpi.key}>
            <span className="ftx-kpi-label">{kpi.label}</span>
            <span className="ftx-kpi-icon" aria-hidden="true"><FuelTrackIcon name={kpi.icon} /></span>
            <strong>{kpi.value}</strong>
            {kpi.bar !== undefined ? (
              <span className="ftx-kpi-bar" aria-hidden="true"><span style={{ width: kpi.bar + "%" }} /></span>
            ) : null}
            <small>{kpi.note}</small>
          </div>
        ))}
      </div>

      <nav className="ftx-quicklinks" aria-label="Quick links">
        <a href="#/fueltrack/requests"><i className="ftx-dot is-green" aria-hidden="true" />View all requests</a>
        <a href="#/fueltrack/new-request"><i className="ftx-dot is-amber" aria-hidden="true" />New fuel request</a>
      </nav>

      <div className="ftx-split">
        <TopVehicles rows={snapshot.rows} />
        <StatusOverview snapshot={snapshot} sharedSummaryAvailable={sharedSummaryAvailable} />
      </div>

      <RecentTransactions rows={snapshot.rows} />
    </div>
  );
}

export function FuelTrackDashboard({
  model,
  snapshot,
  actorName,
}: {
  model: FuelTrackDashboardModel | null;
  snapshot: FuelTrackSignedSnapshot | null;
  actorName?: string;
}) {
  if (snapshot) {
    return <SignedDashboard snapshot={snapshot} actorName={actorName} />;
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
