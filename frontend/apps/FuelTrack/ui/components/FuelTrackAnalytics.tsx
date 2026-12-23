import { FuelTrackIcon, type FuelTrackIconName } from "./FuelTrackIcon";
import { Button } from "../../../../react/ui/Button";
import type { ReactNode } from "react";
import { TopVehicles } from "./FuelTrackDashboard";
import { Card, Empty, MetaCount, PageHead, formatPeso, type Tone } from "./FuelTrackKit";
import type {
  FuelTrackBoardAnalyticsModel,
  FuelTrackSignedAnalyticsDaily,
  FuelTrackSignedAnalyticsModel,
  FuelTrackSignedSnapshot,
} from "../types";
import {
  FUELTRACK_ANALYTICS_VIEWS,
  fuelTrackAnalyticsHref,
  normalizeFuelTrackAnalyticsMetric,
  normalizeFuelTrackAnalyticsView,
} from "../../../../fueltrack-v3-analytics.js";

const numberFormat = new Intl.NumberFormat("en-PH", {
  maximumFractionDigits: 2,
});

const currencyFormat = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
});

const dayFormat = new Intl.DateTimeFormat("en-PH", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
  year: "numeric",
});

const analyticsIcons: Record<string, FuelTrackIconName> = {
  "fuel-price": "wallet", efficiency: "activity", frequency: "clock",
  requestors: "users", odometer: "truck",
};

const boardRanges = [
  { key: "all", label: "All Data" },
  { key: "six-months", label: "6 Months" },
  { key: "month", label: "This Month" },
  { key: "week", label: "This Week" },
];

const signedRanges = [
  { key: "all", label: "Last 365 days" },
  { key: "six-months", label: "Last 180 days" },
  { key: "month", label: "Last 30 days" },
  { key: "week", label: "Last 7 days" },
];

type DailyMetric = "amount" | "liters" | "transactions";
type DailyTableMode = "summary" | "price" | "frequency";

function formatNumber(value: number): string {
  return numberFormat.format(value);
}

function formatCurrency(value: number): string {
  return currencyFormat.format(value);
}

function formatDay(value: string): string {
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) ? dayFormat.format(date) : value;
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="ft3-analytics-void">
      <strong>{title}</strong>
      <p>{detail}</p>
    </div>
  );
}

function AnalyticsPanel({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <section className="ft3-panel ft3-analytics-panel">
      <header className="ft3-panel-head">
        <div>
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>
      </header>
      {children}
    </section>
  );
}

function AnalyticsTabs({
  view,
  range,
  metric,
}: {
  view: string;
  range: string;
  metric: string;
}) {
  return (
    <nav className="ft3-analytics-section-nav" aria-label="Analytics categories">
      {FUELTRACK_ANALYTICS_VIEWS.map((item) => (
        <a
          key={item.key}
          className={
            view === item.key
              ? "ft3-analytics-section-tab is-active"
              : "ft3-analytics-section-tab"
          }
          href={fuelTrackAnalyticsHref(item.key, range, metric)}
          aria-current={view === item.key ? "page" : undefined}
        >
          <FuelTrackIcon name={analyticsIcons[item.key] ?? "chart-no-axes-column"} />
          {item.label}
        </a>
      ))}
    </nav>
  );
}

function BoardRangeControls({
  range,
  view,
  metric,
}: {
  range: string;
  view: string;
  metric: string;
}) {
  return (
    <div className="ft3-analytics-range" aria-label="Date filters">
      {boardRanges.map((item) => (
        <a
          key={item.key}
          className={
            range === item.key ? "ft3-analytics-chip is-active" : "ft3-analytics-chip"
          }
          href={fuelTrackAnalyticsHref(view, item.key, metric)}
          aria-current={range === item.key ? "true" : undefined}
        >
          {item.label}
        </a>
      ))}
    </div>
  );
}

function MetricControls({
  metric,
  view,
  range,
}: {
  metric: string;
  view: string;
  range: string;
}) {
  const options = [
    { key: "spend", label: "Spend" },
    { key: "volume", label: "Volume" },
    { key: "both", label: "Both" },
  ];

  return (
    <div className="ft3-analytics-metric-filter" aria-label="Trend metric">
      {options.map((item) => (
        <a
          key={item.key}
          className={
            metric === item.key ? "ft3-analytics-chip is-active" : "ft3-analytics-chip"
          }
          href={fuelTrackAnalyticsHref(view, range, item.key)}
          aria-current={metric === item.key ? "true" : undefined}
        >
          {item.label}
        </a>
      ))}
    </div>
  );
}

function BoardMetric({
  label,
  value,
  caption,
  tone,
}: {
  label: string;
  value: string;
  caption: string;
  tone: string;
}) {
  return (
    <article className={"ft3-analytics-stat ft3-analytics-" + tone}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{caption}</small>
    </article>
  );
}

function BoardTrend({
  model,
  metric,
}: {
  model: FuelTrackBoardAnalyticsModel;
  metric: string;
}) {
  if (!model.dateAvailable) {
    return <EmptyState title="Event dates unavailable" detail="This chart requires the authorized Event Date column." />;
  }

  if (!model.volumeAvailable) {
    return (
      <EmptyState
        title="Incomplete fuel quantities"
        detail="A complete set of valid Quantity Liters values is required before showing a trend."
      />
    );
  }

  if (metric === "spend") {
    return (
      <EmptyState
        title="Spending trend unavailable"
        detail={model.unavailable.cost}
      />
    );
  }

  if (model.trend.length === 0) {
    return (
      <EmptyState
        title="No dated fuel consumption yet"
        detail="Dated fuel events will appear when authorized records are available."
      />
    );
  }

  const width = 780;
  const height = 214;
  const left = 38;
  const right = 20;
  const top = 18;
  const bottom = 40;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const max = Math.max(1, ...model.trend.map((row) => row.volume));
  const gap = model.trend.length > 1
    ? plotWidth / (model.trend.length - 1)
    : 0;

  const points = model.trend.map((row, index) => ({
    x: left + (model.trend.length === 1 ? plotWidth / 2 : index * gap),
    y: top + plotHeight * (1 - row.volume / max),
    month: row.month,
    volume: row.volume,
  }));

  const path = points.map((point, index) =>
    (index === 0 ? "M" : "L")
      + point.x.toFixed(2)
      + " "
      + point.y.toFixed(2)
  ).join(" ");

  return (
    <div className="ft3-analytics-chart-wrap">
      <svg
        className="ft3-analytics-chart"
        viewBox="0 0 780 214"
        role="img"
        aria-label="Monthly fuel volume trend in liters"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
          const y = top + plotHeight * fraction;

          return (
            <g key={fraction}>
              <line
                className="ft3-analytics-gridline"
                x1={left}
                y1={y}
                x2={width - right}
                y2={y}
              />
              <text className="ft3-analytics-axis" x="0" y={y + 3}>
                {formatNumber(max * (1 - fraction))} L
              </text>
            </g>
          );
        })}
        {points.length > 1 ? (
          <path className="ft3-analytics-trend-path" d={path} />
        ) : null}
        {points.map((point) => (
          <circle
            key={point.month}
            className="ft3-analytics-dot"
            cx={point.x}
            cy={point.y}
            r="4"
          >
            <title>{point.month + " · " + formatNumber(point.volume) + " L"}</title>
          </circle>
        ))}
        {points.map((point) => (
          <text
            key={point.month + "-label"}
            className="ft3-analytics-axis"
            textAnchor="middle"
            x={point.x}
            y={height - 12}
          >
            {point.month}
          </text>
        ))}
      </svg>
      <p className="ft3-analytics-chart-note">
        {metric === "both"
          ? "Fuel volume shown; spending data is not connected."
          : "Verified Quantity Liters by event month."}
      </p>
    </div>
  );
}

function EmptyTable({
  columns,
  reason,
}: {
  columns: string[];
  reason: string;
}) {
  return (
    <div className="ft3-analytics-data-scroll">
      <table className="ft3-analytics-data-table">
        <thead>
          <tr>
            {columns.map((column) => <th scope="col" key={column}>{column}</th>)}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td colSpan={columns.length}>
              <EmptyState title="No verified records available" detail={reason} />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function BoardAnalyticsDetail({
  model,
  view,
}: {
  model: FuelTrackBoardAnalyticsModel;
  view: string;
}) {
  const details: Record<string, { title: string; description: string; reason: string }> = {
    "fuel-price": {
      title: "Fuel Price",
      description: "Historical price per liter",
      reason: model.unavailable.cost,
    },
    efficiency: {
      title: "Efficiency vs Benchmarks",
      description: "Vehicle fuel economy and efficiency targets",
      reason: model.unavailable.efficiency,
    },
    frequency: {
      title: "Request Frequency",
      description: "Request frequency by vehicle and requester",
      reason: model.unavailable.vehicles,
    },
    requestors: {
      title: "Requestor Leaderboard",
      description: "Requester activity ranked by trip count",
      reason: model.unavailable.requestors,
    },
    odometer: {
      title: "Odometer Monitoring",
      description: "Mileage, fuel efficiency and chronological readings",
      reason: model.unavailable.odometer,
    },
  };

  const detail = details[view] || details["fuel-price"];
  let content: ReactNode;

  if (view === "fuel-price") {
    content = (
      <div className="ft3-analytics-price-space">
        <EmptyState title="Fuel price history unavailable" detail={detail.reason} />
      </div>
    );
  } else if (view === "efficiency") {
    content = (
      <EmptyTable
        columns={["Vehicle", "Actual km/L", "Target km/L", "Difference"]}
        reason={detail.reason}
      />
    );
  } else if (view === "frequency") {
    content = (
      <EmptyTable
        columns={["Requestor", "Vehicle", "Trips", "Avg. Gap", "Dates"]}
        reason={detail.reason}
      />
    );
  } else if (view === "requestors") {
    content = (
      <div className="ft3-analytics-ranking-empty">
        <EmptyState title="No ranked requestors" detail={detail.reason} />
      </div>
    );
  } else {
    content = (
      <EmptyTable
        columns={["Vehicle", "Readings", "Total Km", "Avg Km / Refuel", "Km/L"]}
        reason={detail.reason}
      />
    );
  }

  return (
    <AnalyticsPanel title={detail.title} subtitle={detail.description}>
      {content}
      <p className="ft3-analytics-footnote">
        Reference screenshots guide layout only. No vehicle, requester,
        mileage or pricing data were fabricated.
      </p>
    </AnalyticsPanel>
  );
}

function BoardAnalytics({ model, view, metric }: {
  model: FuelTrackBoardAnalyticsModel;
  view: string;
  metric: string;
}) {
  const selectedView = normalizeFuelTrackAnalyticsView(view);
  const chosenMetric = normalizeFuelTrackAnalyticsMetric(metric);

  return (
    <div className="ft3-analytics" aria-label="FuelTrack analytics">
      <header className="ft3-dashboard-head">
        <div>
          <span className="ft3-eyebrow">FUEL CONTROL / ANALYTICS</span>
          <h2>Analytics</h2>
          <p>{formatNumber(model.requestCount)} authorized board requests in selected period</p>
        </div>
        <div className="ft3-dashboard-actions">
          <Button variant="outline" size="sm" type="button" className="ft3-soft-action" data-action="refresh-board">
            <FuelTrackIcon name="refresh-cw" /> Refresh
          </Button>
        </div>
      </header>

      <BoardRangeControls
        range={model.range}
        view={selectedView}
        metric={chosenMetric}
      />

      {model.undatedExcluded > 0 ? (
        <p className="ft3-analytics-footnote">
          {model.undatedExcluded} requests without a valid Event Date were
          excluded from the selected period.
        </p>
      ) : null}

      <p className="ft3-info" role="note">
        Reference screenshots are used for interface design only. Financial,
        vehicle, requester and odometer values require their authorized
        FuelTrack domain records.
      </p>

      <MetricControls metric={chosenMetric} view={selectedView} range={model.range} />

      <div className="ft3-analytics-overview">
        <div className="ft3-metric-grid ft3-analytics-summary">
          <BoardMetric
            label="Total spent"
            value="—"
            caption="Expenditure unavailable"
            tone="teal"
          />
          <BoardMetric
            label="Fuel volume"
            value={model.totalVolume === null
              ? "—"
              : formatNumber(model.totalVolume) + " L"}
            caption={model.totalVolume === null
              ? "Complete quantities required"
              : "Verified board quantities"}
            tone="coral"
          />
          <BoardMetric
            label="Completed requests"
            value={formatNumber(model.completed)}
            caption="Based on signed board status"
            tone="blue"
          />
          <BoardMetric
            label="Avg / vehicle"
            value="—"
            caption="Vehicle mapping unavailable"
            tone="gold"
          />
        </div>

        <AnalyticsPanel
          title="Consumption Trend"
          subtitle={"Event-month aggregation · " + model.requestCount + " scoped requests"}
        >
          <BoardTrend model={model} metric={chosenMetric} />
        </AnalyticsPanel>

        <div className="ft3-analytics-grid">
          <AnalyticsPanel title="Top Vehicles" subtitle="Vehicle rankings by cost, volume or trips">
            <EmptyState
              title="No verified vehicle rankings"
              detail={model.unavailable.vehicles}
            />
          </AnalyticsPanel>
          <AnalyticsPanel title="Anomalies" subtitle="High-usage and mileage exception signals">
            <EmptyState
              title="Anomaly detection not connected"
              detail="Verified vehicle-level baseline and transaction history are required."
            />
          </AnalyticsPanel>
        </div>
      </div>

      <AnalyticsTabs view={selectedView} range={model.range} metric={chosenMetric} />
      <section className="ft3-analytics-detail">
        <BoardAnalyticsDetail model={model} view={selectedView} />
      </section>
    </div>
  );
}

function dailyValue(key: DailyMetric, value: number): string {
  if (key === "amount") {
    return formatCurrency(value);
  }

  if (key === "liters") {
    return formatNumber(value) + " L";
  }

  return formatNumber(value);
}

function DailyBars({
  rows,
  metric,
}: {
  rows: FuelTrackSignedAnalyticsDaily[];
  metric: string;
}) {
  if (rows.length === 0) {
    return (
      <div className="ft3-empty">
        <strong>No completed transactions in this period</strong>
        <p>Verified daily charts will appear after completed refueling transactions are recorded.</p>
      </div>
    );
  }

  let keys: DailyMetric[];
  if (metric === "both") {
    keys = ["amount", "liters"];
  } else if (metric === "spend") {
    keys = ["amount"];
  } else if (metric === "transactions") {
    keys = ["transactions"];
  } else {
    keys = ["liters"];
  }

  const labels: Record<DailyMetric, string> = {
    amount: "Daily spending",
    liters: "Daily fuel volume",
    transactions: "Daily transactions",
  };

  return (
    <div className={"ft3-analytics-trend-grid" + (keys.length === 1 ? " is-single" : "")}>
      {keys.map((key) => {
        const visible = rows.slice(-14);
        const max = Math.max(1, ...visible.map((row) => Number(row[key])));
        const total = rows.reduce((sum, row) => sum + Number(row[key]), 0);

        return (
          <section className="ft3-analytics-series" data-metric={key} key={key}>
            <header className="ft3-analytics-series-head">
              <div>
                <strong>{labels[key]}</strong>
                <small>Daily · latest 14 active days</small>
              </div>
              <strong className="ft3-analytics-series-total">
                {dailyValue(key, total)}
              </strong>
            </header>
            <div className="ft3-signed-bars" role="group" aria-label={labels[key] + " chart"}>
              {visible.map((row) => {
                const value = Number(row[key]);
                const height = value > 0
                  ? Math.max(1, Math.min(20, Math.ceil(value / max * 20)))
                  : 0;
                const formatted = dailyValue(key, value);
                const accessible = row.day + " · " + labels[key] + ": " + formatted;

                return (
                  <div
                    className="ft3-signed-bar"
                    tabIndex={0}
                    role="group"
                    aria-label={accessible}
                    title={accessible}
                    key={row.day}
                  >
                    <div className="ft3-signed-bar-track">
                      <div className={"ft3-signed-bar-fill ft3-signed-bar-height-" + height} />
                    </div>
                    <small>{row.day.slice(5)}</small>
                    <span className="ft3-signed-bar-tip">{formatted}</span>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function DailyTable({
  rows,
  mode = "summary",
}: {
  rows: FuelTrackSignedAnalyticsDaily[];
  mode?: DailyTableMode;
}) {
  if (rows.length === 0) {
    return (
      <div className="ft3-empty">
        <strong>No daily records available</strong>
        <p>Completed transaction records will appear here when available.</p>
      </div>
    );
  }

  const headers = mode === "price"
    ? ["Completion date", "Spent", "Liters", "Effective cost / L"]
    : mode === "frequency"
      ? ["Completion date", "Completed transactions"]
      : ["Completion date", "Transactions", "Fuel volume", "Total spent", "Effective cost / L"];

  return (
    <div className="ft3-analytics-table-scroll">
      <table className="ft3-analytics-table">
        <thead>
          <tr>{headers.map((header) => <th scope="col" key={header}>{header}</th>)}</tr>
        </thead>
        <tbody>
          {rows.slice().reverse().map((row) => {
            const cost = row.liters > 0 ? formatCurrency(row.amount / row.liters) : "—";

            if (mode === "price") {
              return (
                <tr key={row.day}>
                  <td>{formatDay(row.day)}</td>
                  <td>{formatCurrency(row.amount)}</td>
                  <td>{formatNumber(row.liters)} L</td>
                  <td>{cost}</td>
                </tr>
              );
            }

            if (mode === "frequency") {
              return (
                <tr key={row.day}>
                  <td>{formatDay(row.day)}</td>
                  <td>{formatNumber(row.transactions)}</td>
                </tr>
              );
            }

            return (
              <tr key={row.day}>
                <td>{formatDay(row.day)}</td>
                <td>{formatNumber(row.transactions)}</td>
                <td>{formatNumber(row.liters)} L</td>
                <td>{formatCurrency(row.amount)}</td>
                <td>{cost}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SignedRequestStatus({ snapshot }: { snapshot: FuelTrackSignedSnapshot }) {
  const statuses = [
    { key: "submitted", label: "Pending approval", count: snapshot.summary.submitted },
    { key: "approved", label: "Awaiting refueling", count: snapshot.summary.approved },
    { key: "refueling_done", label: "Refueling done", count: snapshot.summary.refuelingDone },
    { key: "completed", label: "Completed", count: snapshot.summary.completed },
    { key: "rejected", label: "Rejected", count: snapshot.summary.rejected },
  ];

  return (
    <div className="ft3-analytics-status-grid" role="list">
      {statuses.map((status) => (
        <article className="ft3-analytics-status-item" role="listitem" key={status.key}>
          <span className={"ft3-dot ft3-dot-" + status.key} aria-hidden="true" />
          <span>{status.label}</span>
          <strong>{formatNumber(Number(status.count || 0))}</strong>
        </article>
      ))}
    </div>
  );
}

function SignedAnalyticsDetail({
  model,
}: {
  model: FuelTrackSignedAnalyticsModel;
}) {
  if (model.chosen === "fuel-price") {
    const validRows = model.daily.filter((row) => row.liters > 0);

    if (validRows.length === 0) {
      return (
        <AnalyticsPanel
          title="Effective Fuel Cost"
          subtitle="Daily realized cost per liter from signed completed transactions"
        >
          <div className="ft3-analytics-insight-empty">
            <strong>Effective cost per liter unavailable</strong>
            <p>
              At least one completed transaction with a positive recorded fuel
              volume is required. A posted pump price is not present in the
              signed analytics contract.
            </p>
          </div>
        </AnalyticsPanel>
      );
    }

    const effectiveCost = model.totals.liters > 0
      ? formatCurrency(model.totals.amount / model.totals.liters)
      : "—";

    return (
      <AnalyticsPanel
        title="Effective Fuel Cost"
        subtitle="Daily realized cost per liter from signed completed transactions"
      >
        <div className="ft3-analytics-price-highlight">
          <div>
            <span>Weighted effective cost per liter</span>
            <strong>{effectiveCost}</strong>
            <small>Total recorded amount ÷ total recorded liters</small>
          </div>
          <p>
            This is the realized cost across completed refueling transactions,
            not a posted station price.
          </p>
        </div>
        <DailyTable rows={validRows} mode="price" />
      </AnalyticsPanel>
    );
  }

  if (model.chosen === "frequency") {
    return (
      <AnalyticsPanel
        title="Completed Transaction Frequency"
        subtitle="Daily completed refueling count · Manila-local dates"
      >
        <div className="ft3-analytics-frequency-chart">
          <DailyBars rows={model.daily} metric="transactions" />
        </div>
        <DailyTable rows={model.daily} mode="frequency" />
      </AnalyticsPanel>
    );
  }

  const details: Record<string, { title: string; description: string }> = {
    efficiency: {
      title: "Efficiency Insights",
      description: "The current signed analytics response does not include distance travelled, vehicle mileage, or efficiency targets. Vehicle-level km/L and benchmark comparisons cannot yet be calculated.",
    },
    requestors: {
      title: "Requestor Insights",
      description: "The current signed analytics response is aggregated by completion date and does not expose requestor-level totals. A leaderboard would require a signed requestor breakdown.",
    },
    odometer: {
      title: "Odometer Insights",
      description: "Verified odometer readings and vehicle-level mileage are not included in the current signed analytics response. No distance or km/L values are inferred.",
    },
  };
  const detail = details[model.chosen] || details["fuel-price"];

  return (
    <AnalyticsPanel title={detail.title} subtitle="Data availability">
      <div className="ft3-analytics-insight-empty">
        <strong>Additional signed data required</strong>
        <p>{detail.description}</p>
      </div>
    </AnalyticsPanel>
  );
}

/**
 * CP-FT-MONDAY-PARITY-02 — Analytics, 1:1 with the reference: range chips,
 * four headline figures with sparklines, a period comparison, the
 * Consumption Trend, Top Vehicles beside Anomalies, then the view tabs.
 * Every figure is the signed analytics series or the loaded completed rows in
 * the same window; nothing is projected.
 */
const signedRangeLabels: Record<string, string> = { all: "1 Year", "six-months": "6 Months", month: "30 Days", week: "7 Days" };

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2 || !values.some((value) => value > 0)) return <span className="ftx-spark is-empty" aria-hidden="true" />;
  const max = Math.max(...values), w = 100, h = 24;
  const points = values.map((value, index) => (index / (values.length - 1)) * w + "," + (h - (value / max) * (h - 2) - 1)).join(" ");
  return (
    <svg className="ftx-spark" viewBox={"0 0 " + w + " " + h} preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function TrendChart({ rows, metric }: { rows: FuelTrackSignedAnalyticsDaily[]; metric: string }) {
  const series = [...rows].sort((a, b) => a.day.localeCompare(b.day));
  if (series.length < 2) {
    return <Empty icon="trending-up" title="Not enough data for a trend">A trend appears once two or more days have completed refuelings.</Empty>;
  }
  const W = 1040, H = 250, L = 56, R = metric === "both" ? 48 : 12, T = 10, B = 26;
  const iw = W - L - R, ih = H - T - B;
  const maxSpend = Math.max(...series.map((row) => row.amount), 1);
  const maxVolume = Math.max(...series.map((row) => row.liters), 1);
  const x = (index: number) => L + (index / (series.length - 1)) * iw;
  const line = (key: "amount" | "liters", max: number) =>
    series.map((row, index) => (index ? "L" : "M") + x(index).toFixed(1) + " " + (T + ih - (row[key] / max) * ih).toFixed(1)).join(" ");
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const labelEvery = Math.max(1, Math.ceil(series.length / 6));
  const showSpend = metric !== "volume", showVolume = metric !== "spend";
  const compact = (value: number) => (value >= 1000 ? Math.round(value / 100) / 10 + "k" : String(Math.round(value)));
  return (
    <figure className="ftx-trend">
      <svg viewBox={"0 0 " + W + " " + H} role="img"
        aria-label={"Daily " + (metric === "both" ? "spend and volume" : metric) + " from " + series[0].day + " to " + series[series.length - 1].day}>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={L} x2={W - R} y1={T + ih - tick * ih} y2={T + ih - tick * ih} className="ftx-grid" />
            {showSpend ? <text x={L - 6} y={T + ih - tick * ih} className="ftx-axis is-start">₱{compact(maxSpend * tick)}</text>
              : <text x={L - 6} y={T + ih - tick * ih} className="ftx-axis is-start">{compact(maxVolume * tick)}L</text>}
            {metric === "both" ? <text x={W - R + 6} y={T + ih - tick * ih} className="ftx-axis">{compact(maxVolume * tick)}L</text> : null}
          </g>
        ))}
        {series.map((row, index) => index % labelEvery === 0 || (index === series.length - 1 && (series.length - 1) % labelEvery >= labelEvery / 2) ? (
          <text key={row.day} x={x(index)} y={H - 6} className="ftx-axis is-middle">{row.day.slice(5)}</text>
        ) : null)}
        {showVolume ? <path d={line("liters", maxVolume)} className="ftx-line is-volume" /> : null}
        {showSpend ? <path d={line("amount", maxSpend)} className="ftx-line is-spend" /> : null}
      </svg>
      <figcaption className="ftx-legend-inline">
        {showSpend ? <span><i className="ftx-dot is-teal" aria-hidden="true" />Spend</span> : null}
        {showVolume ? <span><i className="ftx-dot is-red" aria-hidden="true" />Volume</span> : null}
      </figcaption>
    </figure>
  );
}

function SignedAnalytics({ model, snapshot }: { model: FuelTrackSignedAnalyticsModel; snapshot: FuelTrackSignedSnapshot }) {
  const series = [...model.daily].sort((a, b) => a.day.localeCompare(b.day));
  const inWindow = (value: string | null | undefined) => {
    if (!value) return false;
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.parse(value)));
    return day >= model.dateFloor && day <= model.dateCeiling;
  };
  const windowRows = snapshot.rows.filter((row) => row.state === "completed" && inWindow(row.completed_at || row.updated_at));
  const plates = new Set(windowRows.filter((row) => row.kind === "vehicle").map((row) => String(row.reference || row.details?.plate || "")).filter(Boolean));
  const perVehicle = plates.size ? model.totals.amount / plates.size : null;

  // Period comparison: the earlier half of the window against the recent half.
  const middle = Math.floor(series.length / 2);
  const halves = [series.slice(0, middle), series.slice(middle)].map((part) => ({
    amount: part.reduce((sum, row) => sum + row.amount, 0),
    liters: part.reduce((sum, row) => sum + row.liters, 0),
    count: part.reduce((sum, row) => sum + row.transactions, 0),
  }));
  const delta = (before: number, after: number) => (before > 0 ? Math.round((after - before) / before * 100) : null);
  const comparisons = series.length >= 4 ? [
    { key: "spend", label: "Spend", before: formatPeso(halves[0].amount), after: formatPeso(halves[1].amount), change: delta(halves[0].amount, halves[1].amount) },
    { key: "volume", label: "Volume", before: formatNumber(halves[0].liters) + " L", after: formatNumber(halves[1].liters) + " L", change: delta(halves[0].liters, halves[1].liters) },
    { key: "count", label: "Requests", before: formatNumber(halves[0].count), after: formatNumber(halves[1].count), change: delta(halves[0].count, halves[1].count) },
    { key: "rate", label: "Cost per liter",
      before: halves[0].liters ? formatPeso(halves[0].amount / halves[0].liters) : "—",
      after: halves[1].liters ? formatPeso(halves[1].amount / halves[1].liters) : "—",
      change: halves[0].liters && halves[1].liters ? delta(halves[0].amount / halves[0].liters, halves[1].amount / halves[1].liters) : null },
  ] : [];

  // Anomalies: vehicles refuelled far more often than the fleet's average.
  const trips = new Map<string, number>();
  for (const row of windowRows) {
    if (row.kind !== "vehicle") continue;
    const plate = String(row.reference || row.details?.plate || "");
    if (plate) trips.set(plate, (trips.get(plate) || 0) + 1);
  }
  const average = trips.size ? [...trips.values()].reduce((a, b) => a + b, 0) / trips.size : 0;
  const anomalies = [...trips.entries()].filter(([, count]) => count >= 3 && count >= average * 1.5)
    .sort((a, b) => b[1] - a[1]).slice(0, 6);
  const topTrips = anomalies[0]?.[1] || 1;

  const kpis: { key: string; label: string; value: string; icon: FuelTrackIconName; tone: Tone; spark: number[] }[] = [
    { key: "spent", label: "Total Spent", value: formatPeso(model.totals.amount), icon: "dollar-sign", tone: "green", spark: series.map((row) => row.amount) },
    { key: "volume", label: "Fuel Volume", value: formatNumber(model.totals.liters) + " L", icon: "droplet", tone: "red", spark: series.map((row) => row.liters) },
    { key: "count", label: "Completed Requests", value: formatNumber(model.totals.count), icon: "trending-up", tone: "blue", spark: series.map((row) => row.transactions) },
    { key: "vehicle", label: "Avg / Vehicle", value: perVehicle === null ? "—" : formatPeso(perVehicle), icon: "truck", tone: "amber", spark: [] },
  ];

  return (
    <div className="ftx-page ftx-page-analytics">
      <PageHead
        icon="chart-no-axes-column"
        title="Analytics"
        meta={[
          <MetaCount key="v" value={formatNumber(plates.size)} label="vehicles" />,
          <span key="r"><b>{formatNumber(model.totals.count)}</b>&nbsp;requests</span>,
          <span key="w">{model.dateFloor} – {model.dateCeiling}</span>,
        ]}
        actions={
          <>
            <Button variant="outline" size="sm" type="button" className="ft3-analytics-export" data-action="ft3-analytics-export"
              aria-label="Export verified analytics as CSV" disabled={model.daily.length === 0}>
              <FuelTrackIcon name="download" /> Export CSV
            </Button>
            <Button variant="outline" size="sm" type="button" data-action="refresh-board">
              <FuelTrackIcon name="refresh-cw" /> Refresh
            </Button>
          </>
        }
      />

      <nav className="ftx-chips" aria-label="Reporting window">
        {signedRanges.map((item) => (
          <a key={item.key} className={"ftx-chip" + (model.selected === item.key ? " is-active" : "")}
            href={fuelTrackAnalyticsHref(model.chosen, item.key, model.trendMetric)}
            aria-current={model.selected === item.key ? "true" : undefined} title={item.label}>
            {signedRangeLabels[item.key] ?? item.label}
          </a>
        ))}
      </nav>

      <div className="ftx-kpis" role="list" aria-label="Headline figures">
        {kpis.map((kpi) => (
          <div className={"ftx-kpi is-" + kpi.tone} role="listitem" key={kpi.key}>
            <span className="ftx-kpi-label">{kpi.label}</span>
            <span className="ftx-kpi-icon" aria-hidden="true"><FuelTrackIcon name={kpi.icon} /></span>
            <strong>{kpi.value}</strong>
            {kpi.spark.length ? <Sparkline values={kpi.spark} /> : <small>{plates.size ? "Across " + plates.size + " vehicles" : "No completed vehicle spend"}</small>}
          </div>
        ))}
      </div>

      {comparisons.length ? (
        <section className="ftx-compare" aria-label="Period comparison">
          <span className="ftx-label">Period comparison <span className="ftx-muted">· earlier half → recent half</span></span>
          <div>
            {comparisons.map((item) => (
              <div key={item.key}>
                <small>{item.label}</small>
                <span>{item.before} <span className="ftx-muted">→</span> <b>{item.after}</b></span>
                {item.change !== null ? (
                  <em className={item.change > 0 ? "is-up" : item.change < 0 ? "is-down" : ""}>
                    {item.change > 0 ? "↑" : item.change < 0 ? "↓" : ""} {Math.abs(item.change)}%
                  </em>
                ) : <em>—</em>}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <Card title="Consumption Trend" subtitle={"Daily completed refueling · last " + model.days + " days · Manila dates"}
        actions={
          <nav className="ftx-segmented" aria-label="Trend metric">
            {[{ key: "spend", label: "Spend" }, { key: "volume", label: "Volume" }, { key: "both", label: "Both" }].map((item) => (
              <a key={item.key} className={model.trendMetric === item.key ? "is-active" : undefined}
                href={fuelTrackAnalyticsHref(model.chosen, model.selected, item.key)}
                aria-current={model.trendMetric === item.key ? "true" : undefined}>{item.label}</a>
            ))}
          </nav>
        }>
        <TrendChart rows={model.daily} metric={model.trendMetric} />
      </Card>

      <div className="ftx-split">
        <TopVehicles rows={windowRows} filterable
          subtitle={plates.size ? formatNumber(plates.size) + " vehicles · completed in this window" : "No completed vehicle refuelings in this window"} />
        <Card icon="triangle-alert" title="Anomalies" subtitle="Refuelled at least 1.5× the fleet average">
          {anomalies.length ? (
            <ul className="ftx-anomalies">
              {anomalies.map(([plate, count]) => (
                <li key={plate}>
                  <span><strong>{plate}</strong><small>High usage</small></span>
                  <b>{count} trips</b>
                  <span className="ftx-anomaly-bar" aria-hidden="true"><span style={{ width: Math.round(count / topTrips * 100) + "%" }} /></span>
                </li>
              ))}
            </ul>
          ) : <Empty icon="circle-check" title="No anomalies detected">No vehicle stands out from the fleet in this window.</Empty>}
        </Card>
      </div>

      <nav className="ftx-viewtabs" aria-label="Analytics categories">
        {FUELTRACK_ANALYTICS_VIEWS.map((item) => (
          <a key={item.key} className={model.chosen === item.key ? "is-active" : undefined}
            href={fuelTrackAnalyticsHref(item.key, model.selected, model.trendMetric)}
            aria-current={model.chosen === item.key ? "page" : undefined}>
            <FuelTrackIcon name={analyticsIcons[item.key] ?? "chart-no-axes-column"} />{item.label}
          </a>
        ))}
      </nav>
      <div className="ftx-analytics-detail">
        <SignedAnalyticsDetail model={model} />
      </div>
    </div>
  );
}

export function FuelTrackAnalytics({
  boardModel,
  signedModel,
  snapshot,
  view,
  metric,
}: {
  boardModel: FuelTrackBoardAnalyticsModel | null;
  signedModel: FuelTrackSignedAnalyticsModel | null;
  snapshot: FuelTrackSignedSnapshot | null;
  view: string;
  metric: string;
}) {
  if (snapshot) {
    if (!signedModel) {
      return (
        <p className="ft3-approval-unavailable" role="status">
          Signed analytics unavailable.
        </p>
      );
    }

    return <SignedAnalytics model={signedModel} snapshot={snapshot} />;
  }

  if (!boardModel) {
    return (
      <section className="ft3-unavailable" role="alert">
        FuelTrack analytics is unavailable for this board or session.
      </section>
    );
  }

  return <BoardAnalytics model={boardModel} view={view} metric={metric} />;
}
