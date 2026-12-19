import { useRef, useState } from "react";
import {
  Activity,
  Archive,
  Bell,
  Building2,
  Download,
  FileText,
  Filter,
  Plus,
  RefreshCw,
  TriangleAlert,
  TrendingUp,
  Upload,
  CircleCheck,
} from "lucide-react";
import {
  frtFinanceRole,
  registryAmountLabel,
  registryLiquidationLabel,
  registryStatusLabel,
} from "../registry-model.js";
import { pesoWhole } from "../ui/money";
import { downloadCsv, today } from "../ui/reference-state";
import {
  FundTrackerReactComparison,
  FundTrackerReactStatusDistribution,
} from "./ExecutiveDashboard";
import { RegistryFilters } from "./RegistryFilters";

type Props = {
  result: any;
  model: any;
  busy?: boolean;
  searchQuery?: string;
};

const count = (value: unknown) =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? String(value)
    : "—";

const metrics = [
  {
    label: "Total Requests",
    key: "total_requests",
    tone: "violet",
    icon: TrendingUp,
    status: "all",
  },
  {
    label: "Approved",
    key: "completed",
    tone: "teal",
    icon: CircleCheck,
    status: "completed",
  },
  {
    label: "In Progress",
    key: "in_progress",
    tone: "orange",
    icon: Activity,
    status: "in_progress",
  },
  {
    label: "Blocked",
    key: "blocked",
    tone: "rose",
    icon: TriangleAlert,
    status: "BLOCKED",
  },
];

function CompanyMenu({ result, busy }: { result: any; busy?: boolean }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const close = () => {
    if (menu.current) menu.current.open = false;
  };
  return (
    <details className="frt-toolbar-menu" data-frt-company-menu ref={menu}>
      <summary
        className="frt-ref-action"
        aria-label={"Requesting company: " + result.companyCode}
      >
        <Building2 size={20} />
        {result.companyCode}
      </summary>
      <div className="frt-toolbar-menu-panel" onClick={close}>
        {(result.companies || []).map((company: any) => (
          <button
            type="button"
            data-frt-local
            data-action="frt-finance-company"
            data-code={company.code}
            disabled={!!busy}
            aria-pressed={company.code === result.companyCode}
            key={company.code}
          >
            <span>{company.name}</span>
            {company.code === result.companyCode && <em>Active</em>}
          </button>
        ))}
        <hr />
        <button
          type="button"
          data-frt-local
          className="is-banner"
          data-action="frt-company-banner"
          data-visible="true"
        >
          <TriangleAlert size={16} />
          <span>Show Company Banner</span>
        </button>
      </div>
    </details>
  );
}

export function FundTrackerReactOverview({
  result,
  model,
  busy,
  searchQuery,
}: Props) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const summary = model.summary || {};
  const filter = model.filter || "all";
  const aging = result.agingStatus === "PASS" ? result.aging : null;
  const overdue = Number.isSafeInteger(aging?.overdue) ? aging.overdue : 0;
  const dueSoon = Number.isSafeInteger(aging?.due_soon) ? aging.due_soon : 0;
  const pendingLiquidation = Number.isSafeInteger(
    summary.pending_liquidation_count,
  )
    ? summary.pending_liquidation_count
    : 0;
  const attention = overdue > 0 || dueSoon > 0 || pendingLiquidation > 0;
  const alertText =
    [
      pendingLiquidation
        ? pendingLiquidation +
          " transferred " +
          (pendingLiquidation === 1 ? "item" : "items") +
          " awaiting liquidation"
        : "",
      pendingLiquidation && pesoWhole(result.totals?.pendingLiquidation)
        ? pesoWhole(result.totals.pendingLiquidation) + " to liquidate"
        : "",
      dueSoon ? dueSoon + " due within 24 hours" : "",
    ]
      .filter(Boolean)
      .join(" · ") || overdue + " overdue";
  const metricValue = (key: string) =>
    count(key === "blocked" ? model.blocked : summary[key]);
  const canImport = frtFinanceRole(result.role);
  const metricAmount = (key: string) => {
    const totals = result.totals;
    if (key === "total_requests") {
      return pesoWhole(totals?.requested || result.analytics?.requestedTotal);
    }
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
  const exportRegister = () =>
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
      ...model.filteredRows.map((row: any) => {
        const amount = registryAmountLabel(row, result.role);
        const liquidation = registryLiquidationLabel(row);
        return [
          row.title,
          row.companyCode || result.companyCode,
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

  return (
    <section
      className="frt-react-overview"
      data-frt-react-overview
      aria-label={"Fund Tracker overview for " + result.companyCode}
    >
      {attention && (
        <div
          className={
            "frt-alert-banner " +
            (overdue > 0
              ? "is-overdue"
              : dueSoon > 0
                ? "is-due-soon"
                : "is-pending")
          }
          role={overdue > 0 ? "alert" : "status"}
          data-frt-solid-deadline-alert
        >
          <span className="frt-alert-icon" aria-hidden="true">
            <TriangleAlert size={20} />
          </span>
          <div>
            <strong>Liquidation Deadlines</strong>
            <small>
              {alertText} · {result.companyCode}
            </small>
          </div>
          <b className="frt-alert-count">
            {overdue > 0
              ? overdue + " overdue"
              : dueSoon > 0
                ? dueSoon + " due soon"
                : pendingLiquidation + " pending"}
          </b>
        </div>
      )}
      <div className="frt-ref-hero">
        <div className="frt-ref-hero-title">
          <span className="frt-ref-icon" aria-hidden="true">
            <FileText size={28} />
          </span>
          <div>
            <h2>Fund Release Tracker</h2>
            <p>Complete workflow from request to liquidation</p>
          </div>
        </div>
        <div
          className="frt-ref-toolbar"
          role="group"
          aria-label="Fund Tracker actions"
        >
          <span
            className={
              "frt-ref-health " + (attention ? "is-attention" : "is-clear")
            }
            role="img"
            aria-label={
              attention
                ? "Liquidations need attention"
                : "No pending liquidations"
            }
            title={
              attention
                ? "Liquidations need attention"
                : "No pending liquidations"
            }
          >
            {attention ? <Activity size={16} /> : <CircleCheck size={16} />}
          </span>
          <button
            type="button"
            data-slot="button"
            className="frt-ref-action is-icon"
            data-action="frt-ui-dialog"
            data-frt-section="notifications"
            aria-label="Notifications"
            title="Notifications"
          >
            <Bell size={20} />
          </button>
          <CompanyMenu result={result} busy={busy} />
          <button
            type="button"
            data-slot="button"
            className="frt-ref-action is-primary"
            data-action="frt-ui-dialog"
            data-frt-section="new"
            title="Create an authorized fund request"
          >
            <Plus size={20} />
            New Fund Request
          </button>
          <button
            type="button"
            data-slot="button"
            className="frt-ref-action"
            data-action="frt-bulk-import"
            disabled={!!busy || !canImport}
            title={
              canImport
                ? "Create requests from a CSV file"
                : "Only Finance or an administrator can import requests"
            }
          >
            <Upload size={20} />
            Bulk Import
          </button>
          <button
            type="button"
            data-slot="button"
            className="frt-ref-action is-icon is-wide"
            data-action="frt-ui-dialog"
            data-frt-section="activity"
            aria-label="Activity Log"
            title="View the activity-log panel"
          >
            <Activity size={20} />
          </button>
          <button
            type="button"
            data-slot="button"
            className="frt-ref-action is-icon is-wide"
            data-action="frt-ui-dialog"
            data-frt-section="archive"
            aria-label="Archive Storage"
            title="Open archived requests"
          >
            <Archive size={20} />
            {model.archiveCount > 0 && (
              <span className="frt-ref-badge" aria-hidden="true">
                {model.archiveCount}
              </span>
            )}
          </button>
          <button
            type="button"
            data-slot="button"
            data-frt-local
            data-frt-filters-toggle
            className={"frt-ref-action" + (filtersOpen ? " is-on" : "")}
            aria-expanded={filtersOpen}
            aria-controls="frt-filter-panel"
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <Filter size={20} />
            Filters
            {(model.filtersActive || searchQuery) && (
              <i className="frt-ref-filter-dot" aria-label="Filters applied" />
            )}
          </button>
          <button
            type="button"
            data-slot="button"
            data-frt-local
            className="frt-ref-action"
            disabled={!!busy || model.archived || !model.filteredRows.length}
            title="Download the filtered request list as CSV"
            onClick={exportRegister}
          >
            <Download size={20} />
            Export
          </button>
          <button
            type="button"
            data-slot="button"
            className="frt-ref-action frt-ref-refresh"
            data-action="frt-finance-refresh"
            disabled={!!busy}
            aria-label="Refresh Fund Released Tracker"
            title="Refresh"
          >
            <RefreshCw size={20} />
          </button>
        </div>
      </div>
      <div
        id="frt-filter-panel"
        className="frt-filter-panel"
        hidden={!filtersOpen}
      >
        <RegistryFilters model={model} searchQuery={searchQuery} />
      </div>
      <div className="frt-ref-metrics">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <button
              type="button"
              data-slot="button"
              className={
                "frt-ref-metric frt-ref-metric-button frt-ref-" +
                metric.tone +
                (filter === metric.status && metric.status !== "all"
                  ? " is-selected"
                  : "")
              }
              data-action="frt-finance-filter-status"
              data-status={metric.status}
              aria-pressed={filter === metric.status}
              title={
                metric.key === "blocked" && model.blockedPartial
                  ? "Counted from the most recent requests loaded for " +
                    result.companyCode
                  : metric.label + " for " + result.companyCode
              }
              key={metric.key}
            >
              <span className="frt-ref-metric-copy">
                <span>{metric.label}</span>
                <strong>{metricValue(metric.key)}</strong>
                {metricAmount(metric.key) && (
                  <small>{metricAmount(metric.key)}</small>
                )}
              </span>
              <span className="frt-ref-metric-icon" aria-hidden="true">
                <Icon size={22} strokeWidth={2} />
              </span>
            </button>
          );
        })}
      </div>
      <div className="frt-ref-analytics">
        <section className="frt-ref-chart">
          <header>
            <strong>Status Distribution</strong>
            <small>Breakdown by approval status · {result.companyCode}</small>
          </header>
          <FundTrackerReactStatusDistribution summary={summary} />
          <div className="frt-ref-legend">
            {[
              ["Pending Approval", "pending", "is-pending"],
              ["Done", "completed", "is-complete"],
              ["Working on it", "in_progress", "is-progress"],
            ].map(([label, status, tone]) => (
              <button
                type="button"
                data-slot="button"
                data-action="frt-finance-filter-status"
                data-status={status}
                key={status}
              >
                <i className={"frt-ref-dot " + tone} aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        </section>
        <section className="frt-ref-chart">
          <header>
            <strong>Request Overview</strong>
            <small>Status comparison · {result.companyCode}</small>
          </header>
          <FundTrackerReactComparison summary={summary} />
        </section>
      </div>
    </section>
  );
}
