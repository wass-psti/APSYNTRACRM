import { For, Show } from "solid-js";
import { FundTrackerIcon } from "./FundTrackerIcon";

const count = (value: unknown) => Number.isSafeInteger(value) && Number(value) >= 0 ? String(value) : "—";
const colors = ["var(--frt-ui-complete, #16845b)", "var(--frt-ui-progress, #2563eb)", "var(--frt-ui-pending, #b45309)"];
const valuesFor = (summary: any) => [summary?.completed || 0, summary?.in_progress || 0, summary?.pending || 0];

export function FundTrackerStatusDistribution(props: { summary: any }) {
  const values = () => valuesFor(props.summary);
  const total = () => Math.max(values().reduce((sum, value) => sum + value, 0), props.summary?.total_requests || 0, 1);
  const arcs = () => {
    let offset = 0;
    return values().map((value, index) => {
      const span = Math.max(0, Math.min(100, Number((100 * value) / total()) || 0));
      const arc = { index, span, offset };
      offset += span;
      return arc;
    });
  };
  return (
    <svg class="frt-ref-donut" viewBox="0 0 120 120" role="img"
      aria-label={"Request distribution: " + values()[0] + " completed, " + values()[1] + " in progress, " + values()[2] + " pending approval"}>
      <circle cx="60" cy="60" r="43" fill="none" stroke="var(--ref-line, #e7ebf2)" stroke-width="18" />
      <For each={arcs()}>{(arc) => (
        <circle cx="60" cy="60" r="43" fill="none" stroke={colors[arc.index]} stroke-width="18"
          stroke-dasharray={arc.span.toFixed(2) + " " + (100 - arc.span).toFixed(2)}
          stroke-dashoffset={(-arc.offset).toFixed(2)} pathLength="100" transform="rotate(-90 60 60)" />
      )}</For>
      <text x="60" y="64" text-anchor="middle" class="frt-ref-donut-center">{count(props.summary?.total_requests)}</text>
    </svg>
  );
}

function Comparison(props: { summary: any }) {
  const values = () => valuesFor(props.summary);
  const max = () => Math.max(1, ...values());
  const bars = () => values().map((value, index) => ({ value, index, x: 58 + index * 105, height: Math.round((111 * value) / max()) }));
  const labels = ["Completed", "In progress", "Pending"];
  return (
    <svg viewBox="0 0 370 182" class="frt-ref-bars" role="img"
      aria-label={"Request status comparison: " + values()[0] + " completed, " + values()[1] + " in progress, " + values()[2] + " pending approval"}>
      <path d="M38 30H360 M38 58H360 M38 86H360 M38 114H360 M38 144H360" stroke="var(--ref-line, #e9edf4)" fill="none" />
      <For each={bars()}>{(bar) => (
        <>
          <rect x={bar.x} y={144 - bar.height} width="64" height={bar.height} rx="5" fill={colors[bar.index]} />
          <text x={bar.x + 32} y={137 - bar.height} text-anchor="middle" class="frt-ref-chart-number">{bar.value}</text>
        </>
      )}</For>
      <For each={labels}>{(label, index) => <text x={90 + index() * 105} y="165" text-anchor="middle">{label}</text>}</For>
    </svg>
  );
}

export function FundTrackerLiquidationAging(props: { result: any }) {
  const aging = () => props.result.aging;
  const available = () => props.result.agingStatus === "PASS" && !!aging();
  const cards = () => [
    ["Awaiting bank execution", aging()?.awaiting_bank_execution, "is-awaiting"],
    ["Due after 24 hours", aging()?.on_track, "is-on-track"],
    ["Due within 24 hours", aging()?.due_soon, "is-due-soon"],
    ["Overdue", aging()?.overdue, "is-overdue"],
    ["Liquidation approved", aging()?.completed, "is-approved"],
  ];
  return (
    <section class={"frt-exec-panel frt-exec-aging" + (available() ? "" : " frt-exec-aging-unavailable")} aria-label="Liquidation aging">
      <header><div><h3>Liquidation aging</h3><p>Signed {props.result.companyCode} aggregate · 72 hours after recorded bank execution</p></div></header>
      <Show when={available()} fallback={<p class="frt-exec-aging-empty" role="status">Signed company aging is unavailable; no overdue totals are inferred from GM verification.</p>}>
        <div class="frt-exec-aging-grid" role="list">
          <For each={cards()}>{(card) => <article class={"frt-exec-aging-card " + card[2]} role="listitem"><span class="frt-exec-aging-label">{card[0]}</span><strong class="frt-exec-aging-value">{count(card[1])}</strong></article>}</For>
        </div>
        <p class="frt-exec-aging-disclosure"><strong>Pending: {count(aging()?.pending_total)}.</strong>{" "}Bank execution reflects staff-entered evidence, not bank API confirmation. Unrecorded disbursements have no computed deadline. Approved liquidation is excluded from overdue totals.</p>
      </Show>
    </section>
  );
}

const toolbarActions = [
  { label: "New Fund Request", icon: "plus", section: "new", title: "Create an authorized fund request", variant: " is-primary" },
  { label: "Bulk Approval", icon: "circle-check", action: "frt-bulk-approve", title: "Review selected approvals" },
  { label: "Batch Liquidate", icon: "clipboard-list", action: "frt-batch-liquidate", title: "Select eligible requests and submit liquidation sequentially" },
  { label: "Bulk Import", icon: "upload", title: "Bulk fund-request import is not connected" },
  { label: "Activity Log", icon: "activity", section: "activity", title: "View the activity-log panel" },
  { label: "Export", icon: "download", title: "Domain export is not connected in this phase" },
];
const metrics = [
  { label: "Total Requests", key: "total_requests", tone: "violet", icon: "clipboard-list", status: "all" },
  { label: "Completed", key: "completed", tone: "teal", icon: "circle-check", status: "completed" },
  { label: "In Progress", key: "in_progress", tone: "orange", icon: "clock", status: "in_progress" },
  { label: "Pending Approval", key: "pending", tone: "rose", icon: "triangle-alert", status: "pending" },
];

export function FundTrackerOverview(props: { result: any; model: any; busy?: boolean }) {
  const summary = () => props.model.summary || {};
  const filter = () => props.model.filter || "all";
  const selectedCompany = () => props.model.selectedCompany;
  const aging = () => props.result.agingStatus === "PASS" ? props.result.aging : null;
  const overdue = () => Number.isSafeInteger(aging()?.overdue) ? aging().overdue : 0;
  const dueSoon = () => Number.isSafeInteger(aging()?.due_soon) ? aging().due_soon : 0;
  const pendingLiquidation = () => Number.isSafeInteger(summary().pending_liquidation_count) ? summary().pending_liquidation_count : 0;
  const alertParts = () => [
    overdue() ? overdue() + " overdue" : "",
    dueSoon() ? dueSoon() + " due within 24 hours" : "",
    pendingLiquidation() ? pendingLiquidation() + " awaiting liquidation" : "",
  ].filter(Boolean).join(" · ");
  return (
    <>
      <Show when={overdue() > 0 || dueSoon() > 0 || pendingLiquidation() > 0}>
        <div class={"frt-alert-banner " + (overdue() > 0 ? "is-overdue" : dueSoon() > 0 ? "is-due-soon" : "is-pending")} role={overdue() > 0 ? "alert" : "status"} data-frt-solid-deadline-alert>
          <span class="frt-alert-icon" aria-hidden="true"><FundTrackerIcon name="triangle-alert" /></span>
          <div><strong>Liquidation deadlines</strong><small>{props.result.companyCode} · {alertParts()}</small></div>
          <b class="frt-alert-count">{overdue() > 0 ? overdue() + " overdue" : pendingLiquidation() + " pending"}</b>
        </div>
      </Show>
      <div class="frt-ref-hero">
        <div class="frt-ref-hero-title"><span class="frt-ref-icon" aria-hidden="true"><FundTrackerIcon name="wallet" /></span><div><h2>Fund Release Tracker</h2><p>Complete workflow from request to liquidation</p></div></div>
        <div class="frt-ref-toolbar" role="group" aria-label="Fund Tracker actions">
          <span class="frt-ref-pill" title="Signed FRT company">{props.result.companyCode}</span>
          <span class="frt-ref-company-name">{selectedCompany()?.name || ""}</span>
          <For each={toolbarActions}>{(action) => (
            <button type="button" data-slot="button" class={"frt-ref-action" + (action.variant || "")} title={action.title}
              data-action={action.action || (action.section ? "frt-ui-dialog" : undefined)} data-frt-section={action.section}
              disabled={action.action ? !!props.busy || !props.result.requests?.length : !action.section}>
              <FundTrackerIcon name={action.icon} />{action.label}
            </button>
          )}</For>
          <button type="button" data-slot="button" class="frt-ref-action frt-ref-refresh" data-action="frt-finance-refresh"
            disabled={!!props.busy} aria-label="Refresh Fund Released Tracker">
            <FundTrackerIcon name="refresh" />Refresh
          </button>
        </div>
      </div>
      <p class="frt-lifecycle-note">Company-specific metrics: {props.result.companyCode} · Status shortcuts filter the request register below.</p>
      <div class="frt-ref-metrics">
        <For each={metrics}>{(metric) => (
          <button type="button" data-slot="button"
            class={"frt-ref-metric frt-ref-metric-button frt-ref-" + metric.tone + (filter() === metric.status && metric.status !== "all" ? " is-selected" : "")}
            data-action="frt-finance-filter-status" data-status={metric.status} aria-pressed={filter() === metric.status}>
            <span class="frt-ref-metric-copy"><span>{metric.label}</span><strong>{count(summary()[metric.key])}</strong></span>
            <span class="frt-ref-metric-icon" aria-hidden="true"><FundTrackerIcon name={metric.icon} size={21} /></span>
          </button>
        )}</For>
      </div>
      <FundTrackerLiquidationAging result={props.result} />
      <div class="frt-ref-analytics">
        <section class="frt-ref-chart"><header><strong>Status Distribution</strong><small>Verified domain status counts · select a status to open its requests</small></header>
          <FundTrackerStatusDistribution summary={summary()} />
          <div class="frt-ref-legend">
            <For each={[["Completed", "completed", "is-complete"], ["In progress", "in_progress", "is-progress"], ["Pending approval", "pending", "is-pending"]]}>
              {(item) => <button type="button" data-slot="button" data-action="frt-finance-filter-status" data-status={item[1]}><i class={"frt-ref-dot " + item[2]} aria-hidden="true" />{item[0]}</button>}
            </For>
          </div>
        </section>
        <section class="frt-ref-chart"><header><strong>Request Overview</strong><small>Status comparison</small></header><Comparison summary={summary()} /></section>
      </div>
      <FundTrackerLiquidationAging result={props.result} />
    </>
  );
}
