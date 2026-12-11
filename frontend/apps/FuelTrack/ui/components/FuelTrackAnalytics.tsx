import { FuelTrackIcon, type FuelTrackIconName } from "./FuelTrackIcon";
import { Button } from "../../../../react/ui/Button";
import type { ReactNode } from "react";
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

function SignedAnalytics({
  model,
  snapshot,
}: {
  model: FuelTrackSignedAnalyticsModel;
  snapshot: FuelTrackSignedSnapshot;
}) {
  const effectiveCost = model.totals.liters > 0
    ? formatCurrency(model.totals.amount / model.totals.liters)
    : "—";
  const averageTransaction = model.totals.count > 0
    ? formatCurrency(model.totals.amount / model.totals.count)
    : "—";

  return (
    <section className="ft3-analytics ft3-signed-rich ft3-analytics-v2">
      <header className="ft3-analytics-hero">
        <div className="ft3-analytics-hero-copy">
          <span className="ft3-analytics-kicker">FUEL INTELLIGENCE / ANALYTICS</span>
          <h2>Fuel Analytics</h2>
          <p>Completed refueling performance · Manila-local calendar</p>
        </div>
        <div className="ft3-analytics-hero-actions">
          <span className="ft3-analytics-live">
            <span aria-hidden="true" />
            Verified signed data
          </span>
          <Button variant="outline" size="sm"
            type="button"
            className="ft3-soft-action ft3-analytics-export"
            data-action="ft3-analytics-export"
            aria-label="Export verified analytics as CSV"
            disabled={model.daily.length === 0}
          >
            <FuelTrackIcon name="download" /> Export CSV
          </Button>
          <Button variant="outline" size="sm" type="button" className="ft3-soft-action" data-action="refresh-board">
            <FuelTrackIcon name="refresh-cw" /> Refresh
          </Button>
        </div>
      </header>

      <div className="ft3-analytics-toolbar">
        <div className="ft3-analytics-control-group">
          <span className="ft3-analytics-control-label">Reporting window</span>
          <div className="ft3-analytics-range" aria-label="Date filters">
            {signedRanges.map((item) => (
              <a
                key={item.key}
                className={
                  model.selected === item.key
                    ? "ft3-analytics-chip is-active"
                    : "ft3-analytics-chip"
                }
                href={fuelTrackAnalyticsHref(model.chosen, item.key, model.trendMetric)}
                aria-current={model.selected === item.key ? "true" : undefined}
              >
                {item.label}
              </a>
            ))}
          </div>
        </div>
        <div className="ft3-analytics-control-group ft3-analytics-metric-group">
          <span className="ft3-analytics-control-label">Trend metric</span>
          <MetricControls
            metric={model.trendMetric}
            view={model.chosen}
            range={model.selected}
          />
        </div>
      </div>

      <div className="ft3-metric-grid ft3-analytics-summary">
        <article className="ft3-analytics-kpi ft3-analytics-kpi-spend">
          <div className="ft3-analytics-kpi-top"><span>Total spent</span><FuelTrackIcon name="wallet" /></div>
          <strong>{formatCurrency(model.totals.amount)}</strong>
          <small>Completed transactions in period</small>
        </article>
        <article className="ft3-analytics-kpi ft3-analytics-kpi-volume">
          <div className="ft3-analytics-kpi-top"><span>Fuel volume</span><FuelTrackIcon name="fuel" /></div>
          <strong>{formatNumber(model.totals.liters)} L</strong>
          <small>Verified dispensed liters</small>
        </article>
        <article className="ft3-analytics-kpi ft3-analytics-kpi-count">
          <div className="ft3-analytics-kpi-top"><span>Transactions</span><FuelTrackIcon name="activity" /></div>
          <strong>{formatNumber(model.totals.count)}</strong>
          <small>Completed refueling events</small>
        </article>
        <article className="ft3-analytics-kpi ft3-analytics-kpi-rate">
          <div className="ft3-analytics-kpi-top"><span>Effective cost / L</span><FuelTrackIcon name="sliders-horizontal" /></div>
          <strong>{effectiveCost}</strong>
          <small>
            Weighted amount ÷ liters · avg / transaction {averageTransaction}
          </small>
        </article>
      </div>

      <p className="ft3-analytics-data-note">
        <strong>Verified data only.</strong> Figures include completed refueling
        transactions returned by the signed FuelTrack analytics service.
        Showing last {model.days} days ({model.dateFloor} to {model.dateCeiling})
        · dates use Asia/Manila.
      </p>

      <AnalyticsPanel
        title="Consumption Trend"
        subtitle="Daily spending and dispensed volume · latest 14 active days"
      >
        <DailyBars rows={model.daily} metric={model.trendMetric} />
      </AnalyticsPanel>

      <div className="ft3-analytics-grid">
        <AnalyticsPanel
          title="Daily Summary"
          subtitle="Completed transaction totals for the selected period"
        >
          <DailyTable rows={model.daily} />
        </AnalyticsPanel>
        <AnalyticsPanel title="Request Status" subtitle="Current signed workflow totals">
          <SignedRequestStatus snapshot={snapshot} />
        </AnalyticsPanel>
      </div>

      <AnalyticsTabs
        view={model.chosen}
        range={model.selected}
        metric={model.trendMetric}
      />
      <div className="ft3-analytics-detail">
        <SignedAnalyticsDetail model={model} />
      </div>

      <p className="ft3-analytics-footnote">
        Effective cost per liter is a weighted calculation from recorded amount
        and dispensed volume. It is not a station-listed pump price. Older
        trends require a signed backend query beyond the available 365-day window.
      </p>
    </section>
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
