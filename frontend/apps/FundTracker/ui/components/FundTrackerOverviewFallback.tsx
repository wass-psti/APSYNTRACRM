import { For, Show, onCleanup, onMount } from "solid-js";
import { FundTrackerIcon } from "./FundTrackerIcon";
import { FundTrackerDonut } from "./FundTrackerCharts";
import { RegistryFiltersFallback as RegistryFilters } from "./FundTrackerFiltersFallback";
import { axisScale, pesoWhole } from "../money";
import {
  downloadCsv,
  filtersOpen,
  setFiltersOpen,
  today,
} from "../reference-state";
import {
  frtFinanceRole,
  registryAmountLabel,
  registryLiquidationLabel,
  registryStatusLabel,
} from "../../registry-model.js";

const count = (value: unknown) =>
  Number.isSafeInteger(value) && Number(value) >= 0 ? String(value) : "—";
const requestColors = ["is-done", "is-working", "is-pending"];
const valuesFor = (summary: any): number[] => [
  summary?.completed || 0,
  summary?.in_progress || 0,
  summary?.pending || 0,
];

export function FundTrackerStatusDistribution(props: {
  summary: any;
  variant?: "pastel" | "solid";
}) {
  const values = () => valuesFor(props.summary);
  return (
    <FundTrackerDonut
      class={"frt-ref-donut is-" + (props.variant || "pastel")}
      label={
        "Request distribution: " +
        values()[0] +
        " completed, " +
        values()[1] +
        " in progress, " +
        values()[2] +
        " pending approval"
      }
      slices={[
        { value: values()[2], tone: requestColors[2] },
        { value: values()[0], tone: requestColors[0] },
        { value: values()[1], tone: requestColors[1] },
      ]}
    />
  );
}

function Comparison(props: { summary: any }) {
  const values = () => valuesFor(props.summary);
  const scale = () => {
    const maximum = Math.max(1, ...values());
    const next = axisScale(maximum, 6);
    return next.step < 1 ? { max: maximum, step: 1, ticks: maximum } : next;
  };
  const bars = () =>
    [
      { value: values()[2], label: "Pending Approval" },
      { value: values()[0], label: "Done" },
      { value: values()[1], label: "Working on it" },
    ].map((bar, index) => ({
      ...bar,
      x: 70 + index * 180,
      height: (190 * bar.value) / scale().max,
    }));
  const ticks = () =>
    Array.from({ length: scale().ticks + 1 }, (_, index) => ({
      value: index * scale().step,
      y: 210 - (190 * index) / scale().ticks,
    }));
  return (
    <svg
      viewBox="0 0 600 240"
      class="frt-ref-bars"
      role="img"
      aria-label={
        "Request status comparison: " +
        values()[0] +
        " completed, " +
        values()[1] +
        " in progress, " +
        values()[2] +
        " pending approval"
      }
    >
      <For each={ticks()}>
        {(tick) => (
          <>
            <line
              x1="36"
              x2="594"
              y1={tick.y}
              y2={tick.y}
              class="frt-chart-grid"
            />
            <text x="28" y={tick.y + 4} text-anchor="end">
              {tick.value}
            </text>
          </>
        )}
      </For>
      <line x1="36" x2="36" y1="20" y2="210" class="frt-chart-axis" />
      <For each={bars()}>
        {(bar) => (
          <>
            <rect
              x={bar.x}
              y={210 - bar.height}
              width="126"
              height={bar.height}
              rx="4"
              class="frt-chart-bar"
            >
              <title>{bar.label + ": " + bar.value}</title>
            </rect>
            <text x={bar.x + 63} y="230" text-anchor="middle">
              {bar.label}
            </text>
          </>
        )}
      </For>
    </svg>
  );
}

export function FundTrackerLiquidationAging(props: { result: any }) {
  const aging = () => props.result.aging;
  const available = () => props.result.agingStatus === "PASS" && !!aging();
  const cards = () => [
    [
      "Awaiting bank execution",
      aging()?.awaiting_bank_execution,
      "is-awaiting",
    ],
    ["Due after 24 hours", aging()?.on_track, "is-on-track"],
    ["Due within 24 hours", aging()?.due_soon, "is-due-soon"],
    ["Overdue", aging()?.overdue, "is-overdue"],
    ["Liquidation approved", aging()?.completed, "is-approved"],
  ];
  return (
    <section
      class={
        "frt-exec-panel frt-exec-aging" +
        (available() ? "" : " frt-exec-aging-unavailable")
      }
      aria-label="Liquidation aging"
    >
      <header>
        <div>
          <h3>Liquidation aging</h3>
          <p>
            {props.result.companyCode} · 72 hours after recorded bank execution
          </p>
        </div>
      </header>
      <Show
        when={available()}
        fallback={
          <p class="frt-exec-aging-empty" role="status">
            Liquidation aging is unavailable right now. Refresh to try again.
          </p>
        }
      >
        <div class="frt-exec-aging-grid" role="list">
          <For each={cards()}>
            {(card) => (
              <article class={"frt-exec-aging-card " + card[2]} role="listitem">
                <span class="frt-exec-aging-label">{card[0]}</span>
                <strong class="frt-exec-aging-value">{count(card[1])}</strong>
              </article>
            )}
          </For>
        </div>
        <p class="frt-exec-aging-disclosure">
          <strong>Pending: {count(aging()?.pending_total)}.</strong> Deadlines
          use the bank execution recorded by Finance, not a bank confirmation.
          Releases without a recorded execution have no deadline yet.
        </p>
      </Show>
    </section>
  );
}

function CompanyMenu(props: { result: any; busy?: boolean }) {
  let menu: HTMLDetailsElement | undefined;
  const close = () => {
    if (menu) menu.open = false;
  };
  const outside = (event: Event) => {
    if (menu?.open && !menu.contains(event.target as Node)) close();
  };
  onMount(() => document.addEventListener("pointerdown", outside));
  onCleanup(() => document.removeEventListener("pointerdown", outside));
  return (
    <details
      class="frt-toolbar-menu"
      data-frt-company-menu
      ref={menu}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          close();
          menu?.querySelector("summary")?.focus();
        }
      }}
    >
      <summary
        class="frt-ref-action"
        aria-label={"Requesting company: " + props.result.companyCode}
      >
        <FundTrackerIcon name="building-2" size={20} />
        {props.result.companyCode}
      </summary>
      <div class="frt-toolbar-menu-panel" onClick={close}>
        <For each={props.result.companies}>
          {(company: any) => (
            <button
              type="button"
              data-frt-local
              data-action="frt-finance-company"
              data-code={company.code}
              disabled={!!props.busy}
              aria-pressed={company.code === props.result.companyCode}
            >
              <span>{company.name}</span>
              <Show when={company.code === props.result.companyCode}>
                <em>Active</em>
              </Show>
            </button>
          )}
        </For>
        <hr />
        <button
          type="button"
          data-frt-local
          class="is-banner"
          data-action="frt-company-banner"
          data-visible="true"
        >
          <FundTrackerIcon name="triangle-alert" size={16} />
          <span>Show Company Banner</span>
        </button>
      </div>
    </details>
  );
}

const metrics = [
  {
    label: "Total Requests",
    key: "total_requests",
    tone: "violet",
    icon: "trending-up",
    status: "all",
  },
  {
    label: "Approved",
    key: "completed",
    tone: "teal",
    icon: "circle-check",
    status: "completed",
  },
  {
    label: "In Progress",
    key: "in_progress",
    tone: "orange",
    icon: "clock",
    status: "in_progress",
  },
  {
    label: "Blocked",
    key: "blocked",
    tone: "rose",
    icon: "circle-x",
    status: "BLOCKED",
  },
];

export function FundTrackerOverviewFallback(props: {
  result: any;
  model: any;
  busy?: boolean;
  searchQuery?: string;
}) {
  const summary = () => props.model.summary || {};
  const filter = () => props.model.filter || "all";
  const aging = () =>
    props.result.agingStatus === "PASS" ? props.result.aging : null;
  const overdue = () =>
    Number.isSafeInteger(aging()?.overdue) ? aging().overdue : 0;
  const dueSoon = () =>
    Number.isSafeInteger(aging()?.due_soon) ? aging().due_soon : 0;
  const pendingLiquidation = () =>
    Number.isSafeInteger(summary().pending_liquidation_count)
      ? summary().pending_liquidation_count
      : 0;
  const attention = () =>
    overdue() > 0 || dueSoon() > 0 || pendingLiquidation() > 0;
  const alertText = () =>
    [
      pendingLiquidation()
        ? pendingLiquidation() +
          " transferred " +
          (pendingLiquidation() === 1 ? "item" : "items") +
          " awaiting liquidation"
        : "",
      pendingLiquidation() && pesoWhole(props.result.totals?.pendingLiquidation)
        ? pesoWhole(props.result.totals.pendingLiquidation) + " to liquidate"
        : "",
      dueSoon() ? dueSoon() + " due within 24 hours" : "",
    ]
      .filter(Boolean)
      .join(" · ") || overdue() + " overdue";
  const metricValue = (key: string) =>
    count(key === "total_requests"&&(props.model.exactFacets||props.model.facetUnavailable)?props.model.exactMatchCount:key === "blocked" ? props.model.blocked : summary()[key]);
  const canImport = () => frtFinanceRole(props.result.role);
  const metricAmount = (key: string) => {
    const totals = props.result.totals;
    if (key === "total_requests"&&(props.model.exactFacets||props.model.facetUnavailable))return "";
    if (key === "total_requests")
      return pesoWhole(
        totals?.requested || props.result.analytics?.requestedTotal,
      );
    if (key === "blocked" && !totals?.blockedCount) return "";
    return totals
      ? pesoWhole(
          (
            {
              completed: totals.completed,
              in_progress: totals.inProgress,
              blocked: totals.blocked,
            } as any
          )[key],
        )
      : "";
  };
  const exportRegister = () => {
    const role = props.result.role;
    downloadCsv("fund-requests-" + today() + ".csv", [
      [
        "Request name",
        "Company",
        "Amount (PHP)",
        "Voucher",
        "Status",
        "Liquidation",
        "BPI BizLink",
        "Date needed",
        "Requestor",
        "On behalf of",
      ],
      ...props.model.filteredRows.map((row: any) => {
        const amount = registryAmountLabel(row, role),
          liquidation = registryLiquidationLabel(row);
        return [
          row.title,
          row.companyCode || props.result.companyCode,
          amount === "—" ? "" : amount.replace(/[₱,]/g, ""),
          row.voucher,
          registryStatusLabel(row),
          liquidation === "—" ? "" : liquidation,
          row.filingStatus === "FILED" ? "Filed" : "Not Filed",
          row.dateNeeded === "—" ? "" : row.dateNeeded,
          row.requestor || "",
          row.onBehalfOf || "",
        ];
      }),
    ]);
  };
  return (
    <>
      <Show when={attention()}>
        <div
          class={
            "frt-alert-banner " +
            (overdue() > 0
              ? "is-overdue"
              : dueSoon() > 0
                ? "is-due-soon"
                : "is-pending")
          }
          role={overdue() > 0 ? "alert" : "status"}
          data-frt-solid-deadline-alert
        >
          <span class="frt-alert-icon" aria-hidden="true">
            <FundTrackerIcon name="triangle-alert" size={20} />
          </span>
          <div>
            <strong>Liquidation Deadlines</strong>
            <small>
              {alertText()} · {props.result.companyCode}
            </small>
          </div>
          <b class="frt-alert-count">
            {overdue() > 0
              ? overdue() + " overdue"
              : dueSoon() > 0
                ? dueSoon() + " due soon"
                : pendingLiquidation() + " pending"}
          </b>
        </div>
      </Show>
      <div class="frt-ref-hero">
        <div class="frt-ref-hero-title">
          <span class="frt-ref-icon" aria-hidden="true">
            <FundTrackerIcon name="file-text" size={28} />
          </span>
          <div>
            <h2>Fund Release Tracker</h2>
            <p>Complete workflow from request to liquidation</p>
          </div>
        </div>
        <div
          class="frt-ref-toolbar"
          role="group"
          aria-label="Fund Tracker actions"
        >
          <span
            class={
              "frt-ref-health " + (attention() ? "is-attention" : "is-clear")
            }
            role="img"
            aria-label={
              attention()
                ? "Liquidations need attention"
                : "No pending liquidations"
            }
            title={
              attention()
                ? "Liquidations need attention"
                : "No pending liquidations"
            }
          >
            <FundTrackerIcon
              name={attention() ? "activity" : "circle-check"}
              size={16}
              strokeWidth={2.2}
            />
          </span>
          <button
            type="button"
            data-slot="button"
            class="frt-ref-action is-icon"
            data-action="frt-ui-dialog"
            data-frt-section="notifications"
            aria-label="Notifications"
            title="Notifications"
          >
            <FundTrackerIcon name="bell" size={20} />
          </button>
          <CompanyMenu result={props.result} busy={props.busy} />
          <button
            type="button"
            data-slot="button"
            class="frt-ref-action is-primary"
            data-action="frt-ui-dialog"
            data-frt-section="new"
            title="Create an authorized fund request"
          >
            <FundTrackerIcon name="plus" size={20} />
            New Fund Request
          </button>
          <button
            type="button"
            data-slot="button"
            class="frt-ref-action"
            data-action="frt-bulk-import"
            disabled={!!props.busy || !canImport()}
            title={
              canImport()
                ? "Create requests from a CSV file"
                : "Only Finance or an administrator can import requests"
            }
          >
            <FundTrackerIcon name="upload" size={20} />
            Bulk Import
          </button>
          <button
            type="button"
            data-slot="button"
            class="frt-ref-action is-icon is-wide"
            data-action="frt-ui-dialog"
            data-frt-section="activity"
            aria-label="Activity Log"
            title="View the activity-log panel"
          >
            <FundTrackerIcon name="activity" size={20} />
          </button>
          <button
            type="button"
            data-slot="button"
            class="frt-ref-action is-icon is-wide"
            data-action="frt-ui-dialog"
            data-frt-section="archive"
            aria-label="Archive Storage"
            title="Open archived requests"
          >
            <FundTrackerIcon name="archive" size={20} />
            <Show when={props.model.archiveCount > 0}>
              <span class="frt-ref-badge" aria-hidden="true">
                {props.model.archiveCount}
              </span>
            </Show>
          </button>
          <button
            type="button"
            data-slot="button"
            data-frt-local
            data-frt-filters-toggle
            class={"frt-ref-action" + (filtersOpen() ? " is-on" : "")}
            aria-expanded={filtersOpen()}
            aria-controls="frt-filter-panel"
            onClick={() => setFiltersOpen(!filtersOpen())}
          >
            <FundTrackerIcon name="filter" size={20} />
            Filters
            <Show when={props.model.filtersActive || props.searchQuery}>
              <i class="frt-ref-filter-dot" aria-label="Filters applied" />
            </Show>
          </button>
          <button
            type="button"
            data-slot="button"
            data-frt-local
            class="frt-ref-action"
            disabled={
              !!props.busy ||
              props.model.archived ||
              !props.model.filteredRows.length
            }
            title="Download the filtered request list as CSV"
            onClick={exportRegister}
          >
            <FundTrackerIcon name="download" size={20} />
            Export
          </button>
          <button
            type="button"
            data-slot="button"
            class="frt-ref-action frt-ref-refresh"
            data-action="frt-finance-refresh"
            disabled={!!props.busy}
            aria-label="Refresh Fund Released Tracker"
            title="Refresh"
          >
            <FundTrackerIcon name="refresh" size={20} />
          </button>
        </div>
      </div>
      <div
        id="frt-filter-panel"
        class="frt-filter-panel"
        hidden={!filtersOpen()}
      >
        <RegistryFilters model={props.model} searchQuery={props.searchQuery} />
      </div>
      <div class="frt-ref-metrics">
        <For each={metrics}>
          {(metric) => (
            <button
              type="button"
              data-slot="button"
              class={
                "frt-ref-metric frt-ref-metric-button frt-ref-" +
                metric.tone +
                (filter() === metric.status && metric.status !== "all"
                  ? " is-selected"
                  : "")
              }
              data-action="frt-finance-filter-status"
              data-status={metric.status}
              aria-pressed={filter() === metric.status}
              title={
                metric.key === "total_requests"&&props.model.exactFacets?"Verified matching requests in the current register filters":metric.key === "blocked" && props.model.blockedPartial
                  ? "Counted from the most recent requests loaded for " +
                    props.result.companyCode
                  : metric.label + " for " + props.result.companyCode
              }
            >
              <span class="frt-ref-metric-copy">
                <span>{metric.label}</span>
                <strong data-frt-filtered-total={metric.key==="total_requests"&&props.model.exactFacets?"" :undefined}>{metricValue(metric.key)}</strong>
                <Show when={metric.key==="total_requests"&&props.model.exactFacets}><small>Matching register · company amounts unchanged</small></Show>
                <Show when={metricAmount(metric.key)}>
                  {(amount) => <small>{amount()}</small>}
                </Show>
              </span>
              <span class="frt-ref-metric-icon" aria-hidden="true">
                <FundTrackerIcon name={metric.icon} size={22} strokeWidth={2} />
              </span>
            </button>
          )}
        </For>
      </div>
      <div class="frt-ref-analytics">
        <section class="frt-ref-chart">
          <header>
            <strong>Status Distribution</strong>
            <small>
              Breakdown by approval status · {props.result.companyCode}
            </small>
          </header>
          <FundTrackerStatusDistribution summary={summary()} />
          <div class="frt-ref-legend">
            <For
              each={[
                ["Pending Approval", "pending", "is-pending"],
                ["Done", "completed", "is-complete"],
                ["Working on it", "in_progress", "is-progress"],
              ]}
            >
              {(item) => (
                <button
                  type="button"
                  data-slot="button"
                  data-action="frt-finance-filter-status"
                  data-status={item[1]}
                >
                  <i class={"frt-ref-dot " + item[2]} aria-hidden="true" />
                  {item[0]}
                </button>
              )}
            </For>
          </div>
        </section>
        <section class="frt-ref-chart">
          <header>
            <strong>Request Overview</strong>
            <small>Status comparison · {props.result.companyCode}</small>
          </header>
          <Comparison summary={summary()} />
        </section>
      </div>
    </>
  );
}
