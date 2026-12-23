import { For, Show } from "solid-js";
import { FundTrackerIcon } from "./FundTrackerIcon";
import { FundTrackerCategoryBars, FundTrackerTrend } from "./FundTrackerCharts";
import {
  FundTrackerLiquidationAging,
  FundTrackerStatusDistribution,
} from "./FundTrackerOverviewFallback";
import { percentLabel, peso, utilization } from "../money";

const count = (value: unknown) =>
  Number.isSafeInteger(value) && Number(value) >= 0 ? String(value) : "—";

export function FundTrackerExecutiveDashboardFallback(props: { result: any }) {
  const summary = () => props.result.summary || {};
  const analytics = () => props.result.analytics;
  const used = () => utilization(analytics());
  const categories = () =>
    Array.isArray(analytics()?.topCategories) ? analytics().topCategories : [];
  const months = () =>
    Array.isArray(analytics()?.monthlyTrend) ? analytics().monthlyTrend : [];
  const cards = () => [
    {
      tone: "is-blue",
      icon: "philippine-peso",
      value: peso(analytics()?.requestedTotal),
      label: "Total Fund Requests",
      note: "Cumulative requested amount",
    },
    {
      tone: "is-green",
      icon: "circle-check",
      value: peso(analytics()?.spentTotal),
      label: "Total Liquidated",
      note: "Submitted liquidation amount",
    },
    {
      tone: "is-red",
      icon: "activity",
      value: percentLabel(used()),
      label: "Budget Utilization",
      note: "Liquidated ÷ requested",
    },
    {
      tone: "is-purple",
      icon: "clock",
      value: count(summary().pending_liquidation_count),
      label: "Pending Liquidation",
      note: "Requests awaiting settlement",
    },
  ];
  return (
    <section
      class="frt-exec-dashboard"
      aria-label={"Executive Dashboard for " + props.result.companyCode}
      data-frt-solid-executive
    >
      <header class="frt-page-title">
        <span class="frt-page-icon is-violet" aria-hidden="true">
          <FundTrackerIcon name="target" size={32} strokeWidth={2.2} />
        </span>
        <div>
          <h2>Executive Dashboard</h2>
          <p>
            Real-time financial insights and performance metrics ·{" "}
            {props.result.companyCode}
          </p>
        </div>
      </header>
      <Show when={(used() || 0) > 9000}>
        <div class="frt-budget-alert" role="status">
          <FundTrackerIcon name="triangle-alert" size={20} />
          <strong>
            Budget utilization exceeds 90% - review spending controls
          </strong>
        </div>
      </Show>
      <Show when={!analytics()}>
        <div class="frt-budget-alert is-info" role="status">
          <FundTrackerIcon name="info" size={20} />
          <strong>
            Financial totals are unavailable right now. Refresh to try again.
          </strong>
        </div>
      </Show>
      <div class="frt-exec-cards">
        <For each={cards()}>
          {(card) => (
            <article class={"frt-exec-card " + card.tone}>
              <i aria-hidden="true">
                <FundTrackerIcon name={card.icon} size={24} strokeWidth={2} />
              </i>
              <strong>{card.value}</strong>
              <span>{card.label}</span>
              <small>{card.note}</small>
            </article>
          )}
        </For>
      </div>
      <div class="frt-exec-charts">
        <section class="frt-soft-panel">
          <header>
            <h3>Request Status Pipeline</h3>
            <p>Current workflow distribution</p>
          </header>
          <FundTrackerStatusDistribution summary={summary()} variant="solid" />
          <div class="frt-ref-legend is-solid">
            <button
              type="button"
              data-action="frt-finance-filter-status"
              data-status="pending"
            >
              <i class="frt-ref-dot is-pending" />
              Pending Approval
            </button>
            <button
              type="button"
              data-action="frt-finance-filter-status"
              data-status="in_progress"
            >
              <i class="frt-ref-dot is-progress" />
              In Progress
            </button>
            <button
              type="button"
              data-action="frt-finance-filter-status"
              data-status="completed"
            >
              <i class="frt-ref-dot is-complete" />
              Completed
            </button>
          </div>
        </section>
        <section class="frt-soft-panel">
          <header>
            <h3>Top 5 Expense Categories</h3>
            <p>Highest spending areas, by requested amount</p>
          </header>
          <Show
            when={categories().length}
            fallback={
              <p class="frt-chart-none">No categorized expenses yet.</p>
            }
          >
            <FundTrackerCategoryBars categories={categories()} />
          </Show>
        </section>
      </div>
      <section class="frt-soft-panel">
        <header>
          <h3>6-Month Financial Trends</h3>
          <p>Requested vs. actual spending comparison</p>
        </header>
        <Show
          when={months().length}
          fallback={<p class="frt-chart-none">No monthly figures yet.</p>}
        >
          <FundTrackerTrend months={months()} />
        </Show>
      </section>
      <FundTrackerLiquidationAging result={props.result} />
      <p class="frt-exec-disclosure">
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
