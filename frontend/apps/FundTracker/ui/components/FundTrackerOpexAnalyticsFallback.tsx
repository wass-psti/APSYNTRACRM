import { For, Show, createSignal, onCleanup, onMount } from "solid-js";
import { FundTrackerIcon } from "./FundTrackerIcon";
import { FundTrackerCategoryBars, FundTrackerTrend } from "./FundTrackerCharts";
import { FundTrackerLiquidationAging } from "./FundTrackerOverviewFallback";
import {
  amountCents,
  centsToDecimal,
  formatAmount,
  percentLabel,
  pesoCompact,
  utilization,
} from "../money";
import { downloadCsv, today } from "../reference-state";
import { canExportOpexReport, downloadOpexReport, type OpexReportFormat } from "../opex-report";

type CompanyCode = { code: string };
type MatrixAmount = {
  rowCompanyCode: string;
  columnCompanyCode: string;
  amount: string;
};

const count = (value: unknown) =>
  Number.isSafeInteger(value) && Number(value) >= 0 ? String(value) : "—";
const signedAmountCents = (value: unknown) => {
  if (typeof value !== "string" || !/^-?\d{1,30}(?:\.\d{1,2})?$/.test(value))
    return 0n;
  return value.startsWith("-")
    ? -amountCents(value.slice(1))
    : amountCents(value);
};
const formatSignedAmount = (value: unknown) => {
  const cents = signedAmountCents(value);
  return (cents < 0n ? "-" : "") + "₱" + formatAmount(centsToDecimal(cents));
};

function OpexUnavailable(props: { title: string; explanation: string }) {
  return (
    <div class="frt-exec-empty frt-opex-source-unavailable" role="status">
      <strong>{props.title}</strong>
      <p>{props.explanation}</p>
    </div>
  );
}

function Panel(props: {
  title: string;
  description: string;
  icon?: string;
  class?: string;
  onDownload?: () => void;
  children: any;
}) {
  return (
    <section class={"frt-opex-panel " + (props.class || "")}>
      <header>
        <div>
          <h3>{props.title}</h3>
          <p>{props.description}</p>
        </div>
        <div class="frt-opex-panel-tools">
          <Show when={props.onDownload}>
            <button
              type="button"
              data-frt-local
              onClick={() => props.onDownload?.()}
              aria-label={"Download " + props.title + " as CSV"}
              title="Download CSV"
            >
              <FundTrackerIcon name="download" size={18} />
            </button>
          </Show>
          <Show when={props.icon}>
            <FundTrackerIcon name={props.icon!} size={20} />
          </Show>
        </div>
      </header>
      <div class="frt-opex-panel-body">{props.children}</div>
    </section>
  );
}

function IntercompanyMatrixTable(props: {
  title: string;
  description: string;
  matrix: MatrixAmount[];
  companies: CompanyCode[];
  rowLabel: string;
  tone?: string;
}) {
  const amountFor = (row: CompanyCode, column: CompanyCode) => {
    if (row.code === column.code) return "—";
    const item = props.matrix.find(
      (entry) =>
        entry.rowCompanyCode === row.code &&
        entry.columnCompanyCode === column.code,
    );
    return item ? "₱" + formatAmount(item.amount) : "₱0.00";
  };
  return (
    <section class={"frt-ic-matrix-panel " + (props.tone || "")}>
      <header>
        <div>
          <h4>{props.title}</h4>
          <p>{props.description}</p>
        </div>
      </header>
      <div class="frt-ic-table-scroll">
        <table class="frt-ic-matrix-table">
          <thead>
            <tr>
              <th scope="col">{props.rowLabel}</th>
              <For each={props.companies}>
                {(company) => <th scope="col">{company.code}</th>}
              </For>
            </tr>
          </thead>
          <tbody>
            <For each={props.companies}>
              {(row) => (
                <tr>
                  <th scope="row">{row.code}</th>
                  <For each={props.companies}>
                    {(column) => (
                      <td
                        class={
                          row.code === column.code
                            ? "is-diagonal"
                            : "frt-ic-money"
                        }
                      >
                        {amountFor(row, column)}
                      </td>
                    )}
                  </For>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </div>
    </section>
  );
}

function IntercompanyMatrix(props: { result: any }) {
  const snapshot = () => props.result.icSnapshot;
  const canWrite = () =>
    ["GENERAL_MANAGER", "FINANCE_MANAGER", "FINANCE_APPROVER"].includes(
      props.result.role,
    );
  const summary = () => snapshot()?.summary || {};
  const entities = () =>
    Array.isArray(snapshot()?.entities) ? snapshot().entities : [];
  const companies = (): CompanyCode[] =>
    Array.isArray(snapshot()?.companies) ? snapshot().companies : [];
  const loans = () =>
    Array.isArray(snapshot()?.loans) ? snapshot().loans : [];
  const obligations = () =>
    Array.isArray(snapshot()?.obligations) ? snapshot().obligations : [];
  const metrics = () => [
    [
      "Total Receivables",
      "₱" + formatAmount(summary().totalReceivables),
      "Outstanding creditor exposure",
      "",
    ],
    [
      "Total Payables",
      "₱" + formatAmount(summary().totalPayables),
      "Outstanding debtor obligations",
      "",
    ],
    [
      "Net Intercompany Position",
      "₱" + formatAmount(summary().netIntercompanyPosition),
      "Consolidated bilateral net",
      "",
    ],
    [
      "Active Loans",
      count(summary().activeLoanCount),
      "₱" + formatAmount(summary().activeLoanBalance) + " outstanding",
      "",
    ],
    [
      "Overdue Items",
      count(summary().overdueCount),
      "Past maturity date",
      "is-risk",
    ],
    [
      "High Exposure Pairs",
      count(summary().highExposurePairCount),
      "At or above ₱" + formatAmount(summary().exposureThreshold),
      "is-risk",
    ],
  ];

  return (
    <section
      id="frt-intercompany-ledger"
      class="frt-opex-ic frt-ic-dashboard"
      aria-label="Risk-Aware Intercompany Matrix"
      data-frt-solid-intercompany
    >
      <Show
        when={snapshot()}
        fallback={
          <>
            <header>
              <div>
                <h3>Risk-Aware IC Matrix</h3>
                <p>
                  Bilateral intercompany receivables, payables and loan maturity
                </p>
              </div>
              <span>Unavailable</span>
            </header>
            <OpexUnavailable
              title="Intercompany ledger unavailable"
              explanation={
                props.result.icStatus === "INVALID_CONTRACT"
                  ? "The signed intercompany ledger response did not match the expected contract. No balances are displayed."
                  : "The intercompany ledger service is not available yet. Existing FRT workflows remain usable."
              }
            />
            <button
              type="button"
              class="frt-ic-row-action"
              data-action="frt-ic-retry-read"
            >
              Retry signed ledger read
            </button>
            <p class="frt-ic-disclosure">
              Retry performs a read only. It cannot create or repeat any
              financial transaction.
            </p>
          </>
        }
      >
        <header class="frt-ic-heading">
          <div>
            <h3>
              <i class="frt-ic-dot" aria-hidden="true" />
              Risk-Aware IC Matrix
            </h3>
            <p>
              Bilateral Exposure Monitor • {count(summary().activeLoanCount)}{" "}
              active loans • Heat zones highlight ≥ ₱
              {formatAmount(summary().exposureThreshold)} exposure • As of{" "}
              {snapshot().asOfDate}
            </p>
          </div>
          <div class="frt-ic-heading-actions">
            <span class="frt-ic-balanced">
              <FundTrackerIcon name="circle-check" size={14} />
              Reconciled
            </span>
            <Show
              when={canWrite()}
              fallback={
                <span class="frt-ic-readonly-note">Read-only FRT access</span>
              }
            >
              <button
                type="button"
                class="frt-ic-primary-action"
                data-action="frt-ic-new-obligation"
              >
                <FundTrackerIcon name="plus" size={16} />
                New Intercompany Entry
              </button>
            </Show>
          </div>
        </header>
        <div class="frt-ic-metrics">
          <For each={metrics()}>
            {(metric) => (
              <article class={"frt-ic-metric " + metric[3]}>
                <span>{metric[0]}</span>
                <strong>{metric[1]}</strong>
                <small>{metric[2]}</small>
              </article>
            )}
          </For>
        </div>
        <section class="frt-ic-entity-panel">
          <header>
            <div>
              <h4>Net Intercompany Position by Entity</h4>
              <p>Receivables less payables for each company</p>
            </div>
          </header>
          <div class="frt-ic-table-scroll">
            <table class="frt-ic-data-table">
              <thead>
                <tr>
                  <th>Entity</th>
                  <th>Total Receivables</th>
                  <th>Total Payables</th>
                  <th>Net Position</th>
                </tr>
              </thead>
              <tbody>
                <For each={entities()}>
                  {(row: any) => (
                    <tr>
                      <th scope="row">{row.companyCode}</th>
                      <td>₱{formatAmount(row.receivables)}</td>
                      <td>₱{formatAmount(row.payables)}</td>
                      <td
                        class={
                          "frt-ic-net " +
                          (signedAmountCents(row.netPosition) >= 0n
                            ? "is-positive"
                            : "is-negative")
                        }
                      >
                        {formatSignedAmount(row.netPosition)}
                      </td>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          </div>
        </section>
        <div class="frt-ic-matrix-grid">
          <IntercompanyMatrixTable
            title="Receivables Matrix (Lender Exposure)"
            description="Creditor company ↓ · Debtor company →"
            matrix={snapshot().receivablesMatrix || []}
            companies={companies()}
            rowLabel="Lender ↓ | Borrower →"
            tone="is-receivable"
          />
          <IntercompanyMatrixTable
            title="Payables Matrix (Borrower Obligation)"
            description="Debtor company ↓ · Creditor company →"
            matrix={snapshot().payablesMatrix || []}
            companies={companies()}
            rowLabel="Borrower ↓ | Lender →"
            tone="is-payable"
          />
        </div>
        <section class="frt-ic-entity-panel">
          <header>
            <div>
              <h4>Active Intercompany Loans</h4>
              <p>Outstanding principal and maturity risk</p>
            </div>
          </header>
          <div class="frt-ic-table-scroll">
            <table class="frt-ic-data-table frt-ic-wide-table">
              <thead>
                <tr>
                  <th>Lender</th>
                  <th>Borrower</th>
                  <th>Original Amount</th>
                  <th>Outstanding Balance</th>
                  <th>Issue Date</th>
                  <th>Days Outstanding</th>
                  <th>Maturity</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                <Show
                  when={loans().length > 0}
                  fallback={
                    <tr>
                      <td colSpan={8} class="frt-ic-empty-cell">
                        No active intercompany loans.
                      </td>
                    </tr>
                  }
                >
                  <For each={loans()}>
                    {(row: any) => (
                      <tr>
                        <td>
                          <strong>{row.lenderCode}</strong>
                        </td>
                        <td>{row.borrowerCode}</td>
                        <td>₱{formatAmount(row.originalAmount)}</td>
                        <td class="frt-ic-money">
                          ₱{formatAmount(row.outstandingBalance)}
                        </td>
                        <td>{row.issueDate}</td>
                        <td>{count(row.daysOutstanding)}</td>
                        <td>{row.maturityDate}</td>
                        <td>
                          <span
                            class={
                              "frt-ic-risk is-" +
                              String(row.riskStatus || "").toLowerCase()
                            }
                          >
                            {String(row.riskStatus || "").replaceAll("_", " ")}
                          </span>
                        </td>
                      </tr>
                    )}
                  </For>
                </Show>
              </tbody>
            </table>
          </div>
        </section>
        <section class="frt-ic-entity-panel">
          <header>
            <div>
              <h4>Intercompany Obligations &amp; Settlements</h4>
              <p>
                Latest {obligations().length} ledger entries · record partial or
                full settlement against an outstanding balance
              </p>
            </div>
          </header>
          <div class="frt-ic-table-scroll">
            <table class="frt-ic-data-table frt-ic-wide-table">
              <thead>
                <tr>
                  <th>Reference / Type</th>
                  <th>Creditor</th>
                  <th>Debtor</th>
                  <th>Principal</th>
                  <th>Settled</th>
                  <th>Outstanding</th>
                  <th>Due Date</th>
                  <th>Risk</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                <Show
                  when={obligations().length > 0}
                  fallback={
                    <tr>
                      <td colSpan={9} class="frt-ic-empty-cell">
                        No intercompany obligations recorded. Add opening
                        balances from verified source documents.
                      </td>
                    </tr>
                  }
                >
                  <For each={obligations()}>
                    {(row: any) => (
                      <tr>
                        <td>
                          <strong>{row.reference}</strong>
                          <small>{row.kind}</small>
                        </td>
                        <td>{row.creditorCode}</td>
                        <td>{row.debtorCode}</td>
                        <td>₱{formatAmount(row.principalAmount)}</td>
                        <td>₱{formatAmount(row.settledAmount)}</td>
                        <td class="frt-ic-money">
                          ₱{formatAmount(row.outstandingAmount)}
                        </td>
                        <td>{row.dueOn || "—"}</td>
                        <td>
                          <span
                            class={
                              "frt-ic-risk is-" +
                              String(row.riskStatus || "").toLowerCase()
                            }
                          >
                            {String(row.riskStatus || "").replaceAll("_", " ")}
                          </span>
                        </td>
                        <td>
                          <Show
                            when={
                              canWrite() &&
                              amountCents(row.outstandingAmount) > 0n
                            }
                          >
                            <button
                              type="button"
                              class="frt-ic-row-action"
                              data-action="frt-ic-settle"
                              data-obligation-id={row.id}
                              data-reference={row.reference}
                            >
                              Record settlement
                            </button>
                          </Show>
                        </td>
                      </tr>
                    )}
                  </For>
                </Show>
              </tbody>
            </table>
          </div>
        </section>
        <div class="frt-ic-disclosure">
          <strong>Ledger basis</strong>
          <p>
            {snapshot().disclosure} Entries are recorded from source documents
            by an existing FRT finance role. Recording an obligation or
            settlement does not initiate a bank transfer, certify a payment, or
            confirm the counterparty’s books. High exposure threshold: ₱
            {formatAmount(summary().exposureThreshold)}.
          </p>
        </div>
      </Show>
    </section>
  );
}

const isoDay = (date: Date) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
/** Filed-date presets. Finance and Admin only; the database enforces the same rule. */
const presets = () => {
  const now = new Date(),
    year = now.getFullYear(),
    month = now.getMonth(),
    to = isoDay(now);
  return [
    ["All time", "", ""],
    ["Month", isoDay(new Date(year, month, 1)), to],
    ["Quarter", isoDay(new Date(year, month - (month % 3), 1)), to],
    ["YTD", isoDay(new Date(year, 0, 1)), to],
  ];
};

function OpexRange(props: { from: string; to: string }) {
  const [from, setFrom] = createSignal(props.from);
  const [to, setTo] = createSignal(props.to);
  return (
    <>
      <div class="frt-segments" role="group" aria-label="Date filed">
        <FundTrackerIcon name="calendar" size={15} />
        <For each={presets()}>
          {([label, start, end]) => (
            <button
              type="button"
              data-frt-local
              data-action="frt-opex-range"
              data-from={start}
              data-to={end}
              aria-pressed={props.from === start && props.to === end}
            >
              {label}
            </button>
          )}
        </For>
      </div>
      <div class="frt-opex-dates">
        <label>
          <span class="sr-only">Filed from</span>
          <input
            type="date"
            data-frt-local
            value={props.from}
            max={to() || undefined}
            onInput={(event) => setFrom(event.currentTarget.value)}
          />
        </label>
        <i aria-hidden="true">–</i>
        <label>
          <span class="sr-only">Filed to</span>
          <input
            type="date"
            data-frt-local
            value={props.to}
            min={from() || undefined}
            onInput={(event) => setTo(event.currentTarget.value)}
          />
        </label>
        <button
          type="button"
          data-frt-local
          class="frt-ref-action"
          data-action="frt-opex-range"
          data-from={from()}
          data-to={to()}
          disabled={!from() || !to() || from() > to()}
        >
          Apply
        </button>
      </div>
    </>
  );
}

function DepartmentMatrix(props: {
  departments: {
    department: string;
    count: number;
    requestedAmount: string;
    spentAmount: string;
  }[];
}) {
  return (
    <div class="frt-opex-departments">
      <table>
        <thead>
          <tr>
            <th scope="col">Department</th>
            <th scope="col">Requests</th>
            <th scope="col">Requested</th>
            <th scope="col">Liquidated</th>
            <th scope="col">Used</th>
          </tr>
        </thead>
        <tbody>
          <For each={props.departments}>
            {(row) => {
              const used = () =>
                utilization({
                  requestedTotal: row.requestedAmount,
                  spentTotal: row.spentAmount,
                });
              return (
                <tr>
                  <th scope="row">{row.department}</th>
                  <td>{row.count}</td>
                  <td>₱{formatAmount(row.requestedAmount)}</td>
                  <td>₱{formatAmount(row.spentAmount)}</td>
                  <td>
                    <progress
                      max="100"
                      value={Math.min(100, (used() || 0) / 100)}
                      aria-label={row.department + " budget used"}
                    />
                    {percentLabel(used())}
                  </td>
                </tr>
              );
            }}
          </For>
        </tbody>
      </table>
    </div>
  );
}

const ranges = [
  ["Month", 1],
  ["Quarter", 3],
  ["6 Months", 6],
] as const;

export function FundTrackerOpexAnalyticsFallback(props: { result: any }) {
  const summary = () => props.result.summary || {};
  const analytics = () => props.result.analytics;
  const opex = () => props.result.opex;
  const finance = () => !!opex()?.departments;
  const departments = () => opex()?.departments || [];
  const [range, setRange] = createSignal(6);
  const requested = () => amountCents(analytics()?.requestedTotal);
  const spent = () => amountCents(analytics()?.spentTotal);
  const variance = () => requested() - spent();
  const used = () => utilization(analytics());
  const pending = () => count(summary().pending_liquidation_count);
  const months = () =>
    (Array.isArray(analytics()?.monthlyTrend)
      ? analytics().monthlyTrend
      : []
    ).slice(finance() ? 0 : -range());
  const categories = () =>
    Array.isArray(analytics()?.topCategories) ? analytics().topCategories : [];
  const code = () => props.result.companyCode;
  let reportMenu: HTMLDetailsElement | undefined;
  let active = true;
  const [exportBusy,setExportBusy] = createSignal(false);
  const [exportStatus,setExportStatus] = createSignal("");
  const closeOutside = (event: PointerEvent) => {
    if (reportMenu?.open && !reportMenu.contains(event.target as Node)) reportMenu.open = false;
  };
  onMount(() => document.addEventListener("pointerdown",closeOutside));
  onCleanup(() => { active=false;document.removeEventListener("pointerdown",closeOutside); });
  const exportReport = async (format: OpexReportFormat) => {
    if (exportBusy() || !canExportOpexReport(props.result, months())) return;
    if (reportMenu) reportMenu.open=false;
    const captured=props.result, selectedRange=range(), visibleMonths=months().slice();
    const isCurrent=()=>active && props.result===captured && range()===selectedRange;
    setExportBusy(true);setExportStatus("Preparing OPEX report…");
    try {
      const downloaded=await downloadOpexReport(captured,visibleMonths,format,isCurrent);
      if(active)setExportStatus(downloaded?"OPEX report downloaded.":"Report scope changed. Export the current report again.");
    } catch {
      if(active)setExportStatus("OPEX report could not be exported. Please try again.");
    } finally { if(active)setExportBusy(false); }
  };
  const cards = () => [
    {
      label: "Net position",
      value: analytics() ? pesoCompact(requested()) : "—",
      note:
        used() === null
          ? "Total requested"
          : percentLabel(used()) + " utilized",
      icon: "target",
      tone: "is-blue",
    },
    {
      label: "Budget used",
      value: percentLabel(used()),
      note: analytics()
        ? pesoCompact(spent()) + " consumed"
        : "Totals unavailable",
      icon: "zap",
      tone: "is-red",
    },
    {
      label: "Variance",
      value: analytics() ? pesoCompact(variance()) : "—",
      note: !analytics()
        ? "Totals unavailable"
        : variance() >= 0n
          ? "Under requested total"
          : "Over requested total",
      icon: "trending-down",
      tone: analytics() && variance() < 0n ? "is-red" : "is-green",
    },
    {
      label: "Risk alerts",
      value: pending(),
      note: pending() + " pending liquidations",
      icon: "triangle-alert",
      tone: "is-red",
    },
  ];
  const trendCsv = () =>
    downloadCsv("opex-trend-" + code() + "-" + today() + ".csv", [
      ["Month", "Requested (PHP)", "Liquidated (PHP)"],
      ...months().map((month: any) => [
        month.month,
        month.requestedAmount,
        month.spentAmount,
      ]),
    ]);
  const categoryCsv = () =>
    downloadCsv("opex-categories-" + code() + "-" + today() + ".csv", [
      ["Category", "Requested (PHP)"],
      ...categories().map((item: any) => [item.category, item.requestedAmount]),
    ]);
  const departmentCsv = () =>
    downloadCsv("opex-departments-" + code() + "-" + today() + ".csv", [
      ["Department", "Requests", "Requested (PHP)", "Liquidated (PHP)"],
      ...departments().map((row: any) => [
        row.department,
        row.count,
        row.requestedAmount,
        row.spentAmount,
      ]),
    ]);
  const obligations = () =>
    Array.isArray(props.result.icSnapshot?.obligations)
      ? props.result.icSnapshot.obligations
      : [];
  const registerCsv = () =>
    downloadCsv("ic-register-" + today() + ".csv", [
      [
        "Reference",
        "Type",
        "Creditor",
        "Debtor",
        "Principal",
        "Settled",
        "Outstanding",
        "Due",
        "Risk",
      ],
      ...obligations().map((row: any) => [
        row.reference,
        row.kind,
        row.creditorCode,
        row.debtorCode,
        row.principalAmount,
        row.settledAmount,
        row.outstandingAmount,
        row.dueOn || "",
        row.riskStatus,
      ]),
    ]);
  return (
    <section
      class="frt-exec-dashboard frt-opex-dashboard"
      aria-label={"OPEX Analytics for " + code()}
      data-frt-solid-opex
    >
      <header class="frt-opex-bar">
        <div>
          <h2>
            <FundTrackerIcon
              name="layout-dashboard"
              size={20}
              strokeWidth={2.2}
            />
            OPEX Analytics
          </h2>
          <small>Financial command center · {code()}</small>
        </div>
        <div class="frt-opex-tools">
          <Show
            when={finance()}
            fallback={
              <div class="frt-segments" role="group" aria-label="Trend period">
                <FundTrackerIcon name="calendar" size={15} />
                <For each={ranges}>
                  {([label, size]) => (
                    <button
                      type="button"
                      data-frt-local
                      aria-pressed={range() === size}
                      onClick={() => setRange(size)}
                    >
                      {label}
                    </button>
                  )}
                </For>
              </div>
            }
          >
            <Show when={opex().from + "|" + opex().to} keyed>
              {(_key) => <OpexRange from={opex().from} to={opex().to} />}
            </Show>
          </Show>
          <button
            type="button"
            class="frt-ref-action"
            data-action="frt-finance-ledger"
          >
            <FundTrackerIcon name="list" size={16} />
            Open Intercompany Ledger
          </button>
          <Show when={canExportOpexReport(props.result,months())&&!exportBusy()}
            fallback={<button type="button" class="frt-ref-action" aria-label="Export OPEX report" disabled><FundTrackerIcon name="download" size={16}/>{exportBusy()?"Preparing Report…":"Export Report"}</button>}>
            <details ref={reportMenu} class="frt-toolbar-menu" data-frt-local
              onKeyDown={event => { if(event.key==="Escape"&&reportMenu){event.preventDefault();reportMenu.open=false;reportMenu.querySelector("summary")?.focus();} }}>
              <summary class="frt-ref-action" aria-label="Export OPEX report"><FundTrackerIcon name="download" size={16}/>Export Report</summary>
              <div class="frt-toolbar-menu-panel">
                <For each={([["csv","CSV"],["xlsx","Excel (.xlsx)"],["pdf","PDF"]] as const)}>
                  {([format,label])=><button type="button" data-frt-local data-frt-report-format={format} onClick={()=>void exportReport(format)}>{label}</button>}
                </For>
              </div>
            </details>
          </Show>
          <button
            type="button"
            data-frt-local
            class="frt-ref-action"
            onClick={registerCsv}
            disabled={!obligations().length}
            title="Download the intercompany register as CSV"
          >
            <FundTrackerIcon name="download" size={16} />
            IC Register
          </button>
        </div>
      </header>
      <Show when={exportStatus()}><p class="frt-lifecycle-note" role="status">{exportStatus()}</p></Show>
      <div class="frt-opex-cards">
        <For each={cards()}>
          {(card) => (
            <article class={card.tone}>
              <span>{card.label}</span>
              <FundTrackerIcon name={card.icon} size={18} strokeWidth={2} />
              <strong>{card.value}</strong>
              <small>{card.note}</small>
            </article>
          )}
        </For>
      </div>
      <div class="frt-opex-grid is-main">
        <Panel
          title="Requested vs. Actual Trend"
          description="Monthly comparative"
          icon="trending-up"
          onDownload={months().length ? trendCsv : undefined}
        >
          <Show
            when={months().length}
            fallback={
              <OpexUnavailable
                title="No monthly figures"
                explanation="Monthly totals are not available for this company yet."
              />
            }
          >
            <FundTrackerTrend months={months()} height={300} />
          </Show>
        </Panel>
        <Panel
          title="Category Breakdown"
          description="Top 5 by requested amount"
          icon="chart-pie"
          onDownload={categories().length ? categoryCsv : undefined}
        >
          <Show
            when={categories().length}
            fallback={
              <OpexUnavailable
                title="No categorized expenses"
                explanation="No expense categories were found for this company."
              />
            }
          >
            <FundTrackerCategoryBars categories={categories()} />
          </Show>
        </Panel>
      </div>
      <div class="frt-opex-grid">
        <Panel
          title="Department Performance Matrix"
          description="Requested and liquidated by department"
          icon="building-2"
          onDownload={departments().length ? departmentCsv : undefined}
        >
          <Show
            when={departments().length}
            fallback={
              <OpexUnavailable
                title={
                  finance()
                    ? "No requests in this period"
                    : "Department totals are not available"
                }
                explanation={
                  finance()
                    ? "Choose a wider date range to see department totals."
                    : opex()
                      ? "Finance and administrators can see department totals."
                      : "Department totals need the Fund Tracker database update."
                }
              />
            }
          >
            <DepartmentMatrix departments={departments()} />
          </Show>
        </Panel>
        <Panel
          title="Burn Rate Analysis"
          description="Spending velocity over time"
        >
          <Show
            when={months().length}
            fallback={
              <OpexUnavailable
                title="No monthly figures"
                explanation="Monthly totals are not available for this company yet."
              />
            }
          >
            <FundTrackerTrend months={months()} spentOnly height={300} />
          </Show>
        </Panel>
      </div>
      <FundTrackerLiquidationAging result={props.result} />
      <IntercompanyMatrix result={props.result} />
      <p class="frt-exec-disclosure">
        Net position is the total requested, not an approved budget.{" "}
        {opex()
          ? "Archived requests are included and deleted ones are not. Dates use the day each request was filed."
          : "Archived requests are not included."}{" "}
        Budget used compares liquidated with requested amounts. Liquidated
        figures are the latest submitted liquidations, not proof of a bank
        payment.
      </p>
    </section>
  );
}
