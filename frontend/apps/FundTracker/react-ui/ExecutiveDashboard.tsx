import {
  Activity,
  CircleCheck,
  Clock3,
  Info,
  Target,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  amountCents,
  axisScale,
  percentLabel,
  peso,
  pesoCompact,
  utilization,
} from "../ui/money";

type Summary = Record<string, unknown>;
type Category = { category: string; requestedAmount: string };
type Month = {
  month: string;
  requestedAmount: string;
  spentAmount: string;
};
type Aging = {
  awaiting_bank_execution?: number;
  on_track?: number;
  due_soon?: number;
  overdue?: number;
  completed?: number;
  pending_total?: number;
};
type Result = {
  companyCode: string;
  summary?: Summary;
  analytics?: {
    requestedTotal?: string;
    spentTotal?: string;
    topCategories?: Category[];
    monthlyTrend?: Month[];
  } | null;
  aging?: Aging | null;
  agingStatus?: string;
};

type Props = { result: Result };

const count = (value: unknown) =>
  Number.isSafeInteger(value) && Number(value) >= 0 ? String(value) : "—";

const metrics: Array<{
  label: string;
  tone: string;
  value: (analytics: Result["analytics"], summary: Summary) => string;
  note: string;
  icon: LucideIcon;
}> = [
  {
    label: "Total Fund Requests",
    tone: "is-blue",
    value: (analytics) => peso(analytics?.requestedTotal),
    note: "Cumulative requested amount",
    icon: Wallet,
  },
  {
    label: "Total Liquidated",
    tone: "is-green",
    value: (analytics) => peso(analytics?.spentTotal),
    note: "Submitted liquidation amount",
    icon: CircleCheck,
  },
  {
    label: "Budget Utilization",
    tone: "is-red",
    value: (analytics) => percentLabel(utilization(analytics)),
    note: "Liquidated ÷ requested",
    icon: Activity,
  },
  {
    label: "Pending Liquidation",
    tone: "is-purple",
    value: (_analytics, summary) => count(summary.pending_liquidation_count),
    note: "Requests awaiting settlement",
    icon: Clock3,
  },
];

function StatusDistribution({ summary }: { summary: Summary }) {
  const values = [
    {
      label: "Pending Approval",
      value: Number(summary.pending) || 0,
      tone: "is-pending",
    },
    { label: "Done", value: Number(summary.completed) || 0, tone: "is-done" },
    {
      label: "Working on it",
      value: Number(summary.in_progress) || 0,
      tone: "is-working",
    },
  ];
  const total = values.reduce((sum, item) => sum + item.value, 0);
  let start = 0;

  return (
    <>
      <svg
        className="frt-ref-donut is-solid"
        viewBox="0 0 240 240"
        role="img"
        aria-label={
          "Request distribution: " +
          values[1].value +
          " completed, " +
          values[2].value +
          " in progress, " +
          values[0].value +
          " pending approval"
        }
      >
        {total === 0 ? (
          <circle
            cx="120"
            cy="120"
            r="84"
            fill="none"
            strokeWidth="42"
            className="frt-chart-empty"
          />
        ) : (
          values
            .filter((item) => item.value > 0)
            .map((item) => {
              const span = (360 * item.value) / total;
              const from = start;
              start += span;
              if (span >= 359.9) {
                return (
                  <circle
                    key={item.label}
                    cx="120"
                    cy="120"
                    r="84"
                    fill="none"
                    strokeWidth="42"
                    className={"frt-chart-ring " + item.tone}
                  />
                );
              }
              const point = (angle: number, radius: number) => {
                const radians = ((angle - 90) * Math.PI) / 180;
                return [
                  (120 + radius * Math.cos(radians)).toFixed(2),
                  (120 + radius * Math.sin(radians)).toFixed(2),
                ];
              };
              const [x1, y1] = point(from, 105);
              const [x2, y2] = point(from + span, 105);
              const [x3, y3] = point(from + span, 63);
              const [x4, y4] = point(from, 63);
              const large = span > 180 ? 1 : 0;
              const path =
                "M" +
                x1 +
                " " +
                y1 +
                "A105 105 0 " +
                large +
                " 1 " +
                x2 +
                " " +
                y2 +
                "L" +
                x3 +
                " " +
                y3 +
                "A63 63 0 " +
                large +
                " 0 " +
                x4 +
                " " +
                y4 +
                "Z";
              const [labelX, labelY] = point(from + span / 2, 84);
              return (
                <g key={item.label}>
                  <path d={path} className={"frt-chart-slice " + item.tone} />
                  {span >= 14 && (
                    <text x={labelX} y={Number(labelY) + 4} textAnchor="middle">
                      {item.value}
                    </text>
                  )}
                </g>
              );
            })
        )}
      </svg>
      <div className="frt-ref-legend is-solid">
        <button
          type="button"
          data-action="frt-finance-filter-status"
          data-status="pending"
        >
          <i className="frt-ref-dot is-pending" />
          Pending Approval
        </button>
        <button
          type="button"
          data-action="frt-finance-filter-status"
          data-status="completed"
        >
          <i className="frt-ref-dot is-complete" />
          Done
        </button>
        <button
          type="button"
          data-action="frt-finance-filter-status"
          data-status="in_progress"
        >
          <i className="frt-ref-dot is-progress" />
          Working on it
        </button>
      </div>
    </>
  );
}

export function FundTrackerReactStatusDistribution({
  summary,
}: {
  summary: Summary;
}) {
  return <StatusDistribution summary={summary} />;
}

export function FundTrackerReactComparison({ summary }: { summary: Summary }) {
  const values = [
    Number(summary.pending) || 0,
    Number(summary.completed) || 0,
    Number(summary.in_progress) || 0,
  ];
  const maximum = Math.max(1, ...values);
  const rawStep = maximum / 6;
  const power = 10 ** Math.floor(Math.log10(rawStep));
  const niceStep =
    [1, 2, 2.5, 5, 10]
      .map((factor) => factor * power)
      .find((candidate) => candidate >= rawStep) || rawStep;
  const step = niceStep < 1 ? 1 : niceStep;
  const ticks = niceStep < 1 ? maximum : Math.max(1, Math.ceil(maximum / step));
  const axisMaximum = step * ticks;
  const bars = [
    { value: values[0], label: "Pending Approval" },
    { value: values[1], label: "Done" },
    { value: values[2], label: "Working on it" },
  ].map((bar, index) => ({
    ...bar,
    x: 70 + index * 180,
    height: (190 * bar.value) / axisMaximum,
  }));
  return (
    <svg
      viewBox="0 0 600 240"
      className="frt-ref-bars"
      role="img"
      aria-label={
        "Request status comparison: " +
        values[1] +
        " completed, " +
        values[2] +
        " in progress, " +
        values[0] +
        " pending approval"
      }
    >
      {Array.from({ length: ticks + 1 }, (_, index) => (
        <g key={index}>
          <line
            x1="36"
            x2="594"
            y1={210 - (190 * index) / ticks}
            y2={210 - (190 * index) / ticks}
            className="frt-chart-grid"
          />
          <text x="28" y={214 - (190 * index) / ticks} textAnchor="end">
            {index * step}
          </text>
        </g>
      ))}
      <line x1="36" x2="36" y1="20" y2="210" className="frt-chart-axis" />
      {bars.map((bar) => (
        <g key={bar.label}>
          <rect
            x={bar.x}
            y={210 - bar.height}
            width="126"
            height={bar.height}
            rx="4"
            className="frt-chart-bar"
          >
            <title>{bar.label + ": " + bar.value}</title>
          </rect>
          <text x={bar.x + 63} y="230" textAnchor="middle">
            {bar.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function FundTrackerCategoryBarsReact({
  categories,
}: {
  categories: Category[];
}) {
  const items = categories.slice(0, 5);
  const scale = axisScale(
    Math.max(
      0,
      ...items.map((item) => Number(amountCents(item.requestedAmount))),
    ),
    6,
  );
  const width = (value: string) =>
    (470 * Number(amountCents(value))) / scale.max;
  const floor = items.length * 56 + 14;

  if (!items.length) {
    return <p className="frt-chart-none">No categorized expenses yet.</p>;
  }

  return (
    <div className="frt-trend-scroll">
      <svg
        className="frt-category-bars"
        viewBox={"0 0 680 " + (floor + 34)}
        role="img"
        aria-label={
          "Top requested expense categories. " +
          items
            .map((item) => item.category + ": " + peso(item.requestedAmount))
            .join("; ")
        }
      >
        {Array.from({ length: scale.ticks + 1 }, (_, index) => (
          <g key={index}>
            <line
              x1={176 + (470 * index) / scale.ticks}
              x2={176 + (470 * index) / scale.ticks}
              y1="8"
              y2={floor}
              className={index ? "frt-chart-grid" : "frt-chart-axis"}
            />
            <text
              x={176 + (470 * index) / scale.ticks}
              y={floor + 22}
              textAnchor="middle"
            >
              {pesoCompact(BigInt(Math.round(index * scale.step)))}
            </text>
          </g>
        ))}
        {items.map((item, index) => {
          const label =
            item.category.length > 24
              ? item.category.slice(0, 22).trimEnd() + "…"
              : item.category;
          return (
            <g key={item.category + index}>
              <text x="166" y={index * 56 + 40} textAnchor="end">
                {label}
                <title>{item.category}</title>
              </text>
              <rect
                x="176"
                y={index * 56 + 18}
                width={width(item.requestedAmount)}
                height="36"
                rx="4"
                className="frt-category-bar"
              >
                <title>
                  {item.category + ": " + peso(item.requestedAmount)}
                </title>
              </rect>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function smoothPath(points: Array<[number, number]>) {
  if (points.length < 2) {
    return points.length ? "M" + points[0].join(" ") : "";
  }

  const slopes = points
    .slice(1)
    .map(
      (next, index) =>
        (next[1] - points[index][1]) / (next[0] - points[index][0]),
    );
  const tangents = points.map((_, index) => {
    if (index === 0) return slopes[0];
    if (index === points.length - 1) return slopes[index - 1];
    const before = slopes[index - 1];
    const after = slopes[index];
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });

  return (
    "M" +
    points[0].map((value) => value.toFixed(2)).join(" ") +
    points
      .slice(1)
      .map((next, index) => {
        const from = points[index];
        const third = (next[0] - from[0]) / 3;
        return (
          "C" +
          [
            from[0] + third,
            from[1] + tangents[index] * third,
            next[0] - third,
            next[1] - tangents[index + 1] * third,
            next[0],
            next[1],
          ]
            .map((value) => value.toFixed(2))
            .join(" ")
        );
      })
      .join("")
  );
}

function monthLabel(value: string) {
  const [year, month] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-PH", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function FundTrackerTrendReact({
  months,
  spentOnly = false,
  height = 340,
}: {
  months: Month[];
  spentOnly?: boolean;
  height?: number;
}) {
  const cents = (value: string) => Number(amountCents(value));
  const scale = axisScale(
    Math.max(
      0,
      ...months.flatMap((month) =>
        spentOnly
          ? [cents(month.spentAmount)]
          : [cents(month.requestedAmount), cents(month.spentAmount)],
      ),
    ),
    8,
  );
  const floor = height - 34;
  const x = (index: number) =>
    months.length < 2 ? 515 : 76 + (index * 890) / (months.length - 1);
  const y = (value: number) => floor - ((floor - 14) * value) / scale.max;
  const line = (key: "requestedAmount" | "spentAmount") =>
    months.map((month, index): [number, number] => [
      x(index),
      y(cents(month[key])),
    ]);
  const area = (key: "requestedAmount" | "spentAmount") =>
    smoothPath(line(key)) +
    "L" +
    x(months.length - 1) +
    " " +
    floor +
    "L" +
    x(0) +
    " " +
    floor +
    "Z";
  const ticks = Array.from(
    { length: scale.ticks + 1 },
    (_, index) => index * scale.step,
  );
  const label =
    (spentOnly
      ? "Monthly submitted liquidation amounts. "
      : "Monthly requested amounts and submitted liquidation amounts. ") +
    months
      .map(
        (month) =>
          monthLabel(month.month) +
          ": requested " +
          peso(month.requestedAmount) +
          ", spent " +
          peso(month.spentAmount),
      )
      .join("; ");

  if (!months.length) {
    return <p className="frt-chart-none">No monthly figures yet.</p>;
  }

  return (
    <div className="frt-trend">
      <div className="frt-trend-scroll">
        <svg viewBox={"0 0 1000 " + height} role="img" aria-label={label}>
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                x1="76"
                x2="966"
                y1={y(tick)}
                y2={y(tick)}
                className="frt-chart-grid"
              />
              <text x="66" y={y(tick) + 4} textAnchor="end">
                {pesoCompact(BigInt(Math.round(tick)))}
              </text>
            </g>
          ))}
          <line x1="76" x2="76" y1="14" y2={floor} className="frt-chart-axis" />
          {months.length > 1 && (
            <>
              <path
                d={area("requestedAmount")}
                className="frt-trend-area is-requested"
              />
              <path
                d={area("spentAmount")}
                className="frt-trend-area is-spent"
              />
              <path
                d={smoothPath(line("requestedAmount"))}
                className="frt-trend-line is-requested"
              />
              <path
                d={smoothPath(line("spentAmount"))}
                className="frt-trend-line is-spent"
              />
            </>
          )}
          {months.map((month, index) => (
            <g key={month.month}>
              <circle
                cx={x(index)}
                cy={y(cents(month.requestedAmount))}
                r="4"
                className="frt-trend-point is-requested"
              >
                <title>
                  {monthLabel(month.month) +
                    " requested: " +
                    peso(month.requestedAmount)}
                </title>
              </circle>
              <circle
                cx={x(index)}
                cy={y(cents(month.spentAmount))}
                r="4"
                className="frt-trend-point is-spent"
              >
                <title>
                  {monthLabel(month.month) +
                    " spent: " +
                    peso(month.spentAmount)}
                </title>
              </circle>
              <text
                x={x(index)}
                y={height - 10}
                textAnchor={
                  index === months.length - 1 && months.length > 1
                    ? "end"
                    : "middle"
                }
              >
                {monthLabel(month.month)}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <div className="frt-chart-legend">
        <span>
          <i className="is-requested" />
          Requested
        </span>
        <span>
          <i className="is-spent" />
          Spent
        </span>
      </div>
    </div>
  );
}

export function FundTrackerLiquidationAgingReact({
  result,
}: {
  result: Result;
}) {
  const aging = result.aging;
  const available = result.agingStatus === "PASS" && !!aging;
  const cards: Array<[string, number | undefined, string]> = [
    ["Awaiting bank execution", aging?.awaiting_bank_execution, "is-awaiting"],
    ["Due after 24 hours", aging?.on_track, "is-on-track"],
    ["Due within 24 hours", aging?.due_soon, "is-due-soon"],
    ["Overdue", aging?.overdue, "is-overdue"],
    ["Liquidation approved", aging?.completed, "is-approved"],
  ];

  return (
    <section
      className={
        "frt-exec-panel frt-exec-aging" +
        (available ? "" : " frt-exec-aging-unavailable")
      }
      aria-label="Liquidation aging"
    >
      <header>
        <div>
          <h3>Liquidation aging</h3>
          <p>{result.companyCode} · 72 hours after recorded bank execution</p>
        </div>
      </header>
      {available ? (
        <>
          <div className="frt-exec-aging-grid" role="list">
            {cards.map(([label, value, tone]) => (
              <article
                className={"frt-exec-aging-card " + tone}
                role="listitem"
                key={label}
              >
                <span className="frt-exec-aging-label">{label}</span>
                <strong className="frt-exec-aging-value">{count(value)}</strong>
              </article>
            ))}
          </div>
          <p className="frt-exec-aging-disclosure">
            <strong>Pending: {count(aging?.pending_total)}.</strong> Deadlines
            use the bank execution recorded by Finance, not a bank confirmation.
            Releases without a recorded execution have no deadline yet.
          </p>
        </>
      ) : (
        <p className="frt-exec-aging-empty" role="status">
          Liquidation aging is unavailable right now. Refresh to try again.
        </p>
      )}
    </section>
  );
}

export function ExecutiveDashboard({ result }: Props) {
  const summary = result.summary || {};
  const analytics = result.analytics;
  const used = utilization(analytics);
  const categories = Array.isArray(analytics?.topCategories)
    ? analytics.topCategories
    : [];
  const months = Array.isArray(analytics?.monthlyTrend)
    ? analytics.monthlyTrend
    : [];

  return (
    <section
      className="frt-exec-dashboard"
      aria-label={"Executive Dashboard for " + result.companyCode}
      data-frt-react-executive
    >
      <header className="frt-page-title">
        <span className="frt-page-icon is-violet" aria-hidden="true">
          <Target size={32} strokeWidth={2.2} />
        </span>
        <div>
          <h2>Executive Dashboard</h2>
          <p>
            Real-time financial insights and performance metrics ·{" "}
            {result.companyCode}
          </p>
        </div>
      </header>

      {used !== null && used > 9000 && (
        <div className="frt-budget-alert" role="status">
          <TriangleAlert size={20} />
          <strong>
            Budget utilization exceeds 90% - review spending controls
          </strong>
        </div>
      )}
      {!analytics && (
        <div className="frt-budget-alert is-info" role="status">
          <Info size={20} />
          <strong>
            Financial totals are unavailable right now. Refresh to try again.
          </strong>
        </div>
      )}

      <div className="frt-exec-cards">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <article
              className={"frt-exec-card " + metric.tone}
              key={metric.label}
            >
              <i aria-hidden="true">
                <Icon size={24} strokeWidth={2} />
              </i>
              <strong>{metric.value(analytics, summary)}</strong>
              <span>{metric.label}</span>
              <small>{metric.note}</small>
            </article>
          );
        })}
      </div>

      <div className="frt-exec-charts">
        <section className="frt-soft-panel">
          <header>
            <h3>Request Status Pipeline</h3>
            <p>Current workflow distribution</p>
          </header>
          <StatusDistribution summary={summary} />
        </section>
        <section className="frt-soft-panel">
          <header>
            <h3>Top 5 Expense Categories</h3>
            <p>Highest spending areas, by requested amount</p>
          </header>
          <FundTrackerCategoryBarsReact categories={categories} />
        </section>
      </div>

      <section className="frt-soft-panel">
        <header>
          <h3>6-Month Financial Trends</h3>
          <p>Requested vs. actual spending comparison</p>
        </header>
        <FundTrackerTrendReact months={months} />
      </section>

      <FundTrackerLiquidationAgingReact result={result} />
      <p className="frt-exec-disclosure">
        Requested totals cover active, non-archived requests. Spent and
        liquidated totals use the latest submitted liquidation for each request
        and are not proof of a bank transfer. Requests are grouped by creation
        month; spending by liquidation submission month. Utilization compares
        liquidated with requested amounts because no separate company budget is
        recorded.
      </p>
    </section>
  );
}
