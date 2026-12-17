import { For, Show } from "solid-js";
import { FundTrackerIcon } from "./FundTrackerIcon";
import { FundTrackerLiquidationAging, FundTrackerStatusDistribution } from "./FundTrackerOverview";

type Props = { result: any };

const formatAmount = (value: unknown) => {
  if (typeof value !== "string" || !/^\d{1,30}(?:\.\d{1,2})?$/.test(value)) return "—";
  const [whole, fraction = ""] = value.split(".");
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + fraction.padEnd(2, "0");
};
const amountCents = (value: unknown) => {
  if (typeof value !== "string" || !/^\d{1,30}(?:\.\d{1,2})?$/.test(value)) return 0n;
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
};
const chartPercent = (value: bigint, maximum: bigint) => {
  const max = maximum > 0n ? maximum : 1n;
  return Math.min(100, Number((value * 10000n) / max) / 100);
};
const monthLabel = (value: string) => {
  const [year, month] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-PH", {
    month: "short", year: "2-digit", timeZone: "UTC",
  });
};

export function FundTrackerCategoryBreakdown(props: { analytics: any }) {
  const categories = (): { category: string; requestedAmount: string }[] => Array.isArray(props.analytics?.topCategories) ? props.analytics.topCategories.slice(0, 5) : [];
  const maximum = () => categories().reduce((max, item) => {
    const value = amountCents(item.requestedAmount);
    return value > max ? value : max;
  }, 0n);
  return (
    <Show when={props.analytics} fallback={<div class="frt-exec-empty"><strong>Category breakdown unavailable</strong><p>Signed financial aggregates are not currently available. The existing Fund Tracker remains usable.</p></div>}>
      <Show when={categories().length > 0} fallback={<div class="frt-exec-empty"><strong>No categorized request items</strong><p>No expense-category line items were found for this company.</p></div>}>
        <div class="frt-exec-category-list" aria-label="Top requested expense categories">
          <For each={categories()}>{(item) => (
            <div class="frt-exec-category-row">
              <div class="frt-exec-category-heading"><span>{item.category}</span><b>{formatAmount(item.requestedAmount)}</b></div>
              <progress class="frt-exec-track" max="100" value={chartPercent(amountCents(item.requestedAmount), maximum())} aria-label={item.category + " requested amount"} />
            </div>
          )}</For>
        </div>
      </Show>
    </Show>
  );
}

function MonthlyTrend(props: { analytics: any }) {
  const months = (): { month: string; requestedAmount: string; spentAmount: string }[] => Array.isArray(props.analytics?.monthlyTrend) ? props.analytics.monthlyTrend : [];
  const maximum = () => months().reduce((max, item) => {
    const requested = amountCents(item.requestedAmount);
    const spent = amountCents(item.spentAmount);
    return requested > max ? (requested > spent ? requested : spent) : spent > max ? spent : max;
  }, 0n);
  return (
    <Show when={props.analytics} fallback={<div class="frt-exec-empty"><strong>Six-month trend unavailable</strong><p>Signed financial aggregates are not currently available. No trend values are estimated.</p></div>}>
      <div class="frt-exec-trend" aria-label="Six-month requested and spent amounts">
        <div class="frt-exec-trend-legend"><span><i class="is-requested" />Requested</span><span><i class="is-spent" />Spent</span></div>
        <For each={months()}>{(item) => (
          <div class="frt-exec-month-row">
            <span class="frt-exec-month-label">{monthLabel(item.month)}</span>
            <div class="frt-exec-month-series">
              <div><small>Requested</small><progress class="is-requested" max="100" value={chartPercent(amountCents(item.requestedAmount), maximum())} aria-label="Requested" /><b>{formatAmount(item.requestedAmount)}</b></div>
              <div><small>Spent</small><progress class="is-spent" max="100" value={chartPercent(amountCents(item.spentAmount), maximum())} aria-label="Spent" /><b>{formatAmount(item.spentAmount)}</b></div>
            </div>
          </div>
        )}</For>
      </div>
    </Show>
  );
}

const metrics = [
  { label: "Requested", note: "Total requested across active company records", tone: "violet", icon: "wallet" },
  { label: "Spent", note: "Submitted liquidation totals for this company", tone: "teal", icon: "circle-check" },
  { label: "Budget Utilization", note: "No authoritative company budget source is present in the current FRT schema", tone: "blue", icon: "chart-no-axes-column" },
  { label: "Pending Liquidation", note: "Verified company-scoped request count", tone: "rose", icon: "clock" },
];

export function FundTrackerExecutiveDashboard(props: Props) {
  const summary = () => props.result.summary || {};
  const analytics = () => props.result.analytics;
  const metricValues = () => [
    analytics() ? formatAmount(analytics().requestedTotal) : "—",
    analytics() ? formatAmount(analytics().spentTotal) : "—",
    "—",
    Number.isSafeInteger(summary().pending_liquidation_count) && summary().pending_liquidation_count >= 0 ? String(summary().pending_liquidation_count) : "—",
  ];
  const metricNotes = () => [
    analytics() ? metrics[0].note : "Signed aggregate data unavailable",
    analytics() ? metrics[1].note : "Signed aggregate data unavailable",
    metrics[2].note,
    metrics[3].note,
  ];
  return (
    <section class="frt-exec-dashboard" aria-label={"Executive Dashboard for " + props.result.companyCode} data-frt-solid-executive>
      <header class="frt-exec-heading">
        <div><span class="frt-exec-eyebrow">{props.result.companyCode} / FINANCIAL OVERVIEW</span><h2>Executive Dashboard</h2><p>Company-scoped fund request performance and workflow health.</p></div>
        <span class="frt-exec-source">Signed company aggregates</span>
      </header>
      <div class="frt-exec-kpis">
        <For each={metrics}>{(metric, index) => (
          <article class={"frt-exec-kpi frt-exec-" + metric.tone}>
            <div><span>{metric.label}</span><strong>{metricValues()[index()]}</strong><small>{metricNotes()[index()]}</small></div>
            <i aria-hidden="true"><FundTrackerIcon name={metric.icon} /></i>
          </article>
        )}</For>
      </div>
      <div class="frt-exec-grid">
        <section class="frt-exec-panel">
          <header><div><h3>Request Status Pipeline</h3><p>Verified workflow counts for {props.result.companyCode}</p></div></header>
          <FundTrackerStatusDistribution summary={summary()} />
          <div class="frt-ref-legend">
            <button type="button" data-action="frt-finance-filter-status" data-status="completed"><i class="frt-ref-dot is-complete" />Completed <b>{summary().completed || 0}</b></button>
            <button type="button" data-action="frt-finance-filter-status" data-status="in_progress"><i class="frt-ref-dot is-progress" />In progress <b>{summary().in_progress || 0}</b></button>
            <button type="button" data-action="frt-finance-filter-status" data-status="pending"><i class="frt-ref-dot is-pending" />Pending approval <b>{summary().pending || 0}</b></button>
          </div>
        </section>
        <section class="frt-exec-panel">
          <header><div><h3>Top 5 Expense Categories</h3><p>Requested line-item totals · {props.result.companyCode}</p></div></header>
          <FundTrackerCategoryBreakdown analytics={analytics()} />
        </section>
        <section class="frt-exec-panel frt-exec-panel-wide">
          <header><div><h3>Requested vs. Spent — Last 6 Months</h3><p>Request creation month versus liquidation submission month</p></div></header>
          <MonthlyTrend analytics={analytics()} />
        </section>
      </div>
      <FundTrackerLiquidationAging result={props.result} />
      <p class="frt-exec-disclosure">Requested totals use active, non-archived fund requests. Spent totals use the latest currently saved submitted liquidation record per request; resubmission replaces the prior snapshot. This is not a historical revision ledger or a verified bank-transfer total. Category totals use requested line items. Monthly requested values are grouped by request creation date; spent values by liquidation submission date. Budget utilization and the 90% warning remain unavailable until an authoritative company budget source exists.</p>
    </section>
  );
}
