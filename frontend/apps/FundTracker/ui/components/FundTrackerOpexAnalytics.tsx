import { For, Show } from "solid-js";
import { FundTrackerIcon } from "./FundTrackerIcon";
import { FundTrackerCategoryBreakdown } from "./FundTrackerExecutiveDashboard";
import { FundTrackerLiquidationAging } from "./FundTrackerOverview";

type MonthAmount = { month: string; requestedAmount: string; spentAmount: string };
type CompanyCode = { code: string };
type MatrixAmount = { rowCompanyCode: string; columnCompanyCode: string; amount: string };

const count = (value: unknown) =>
  Number.isSafeInteger(value) && Number(value) >= 0 ? String(value) : "—";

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

const signedAmountCents = (value: unknown) => {
  if (typeof value !== "string" || !/^-?\d{1,30}(?:\.\d{1,2})?$/.test(value)) return 0n;
  const negative = value.startsWith("-");
  const cents = amountCents(negative ? value.slice(1) : value);
  return negative ? -cents : cents;
};

const formatSignedAmount = (value: unknown) => {
  const cents = signedAmountCents(value);
  const absolute = cents < 0n ? -cents : cents;
  const decimal = (absolute / 100n).toString() + "." + (absolute % 100n).toString().padStart(2, "0");
  return (cents < 0n ? "-" : "") + "₱" + formatAmount(decimal);
};

const monthLabel = (value: string) => {
  const [year, month] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-PH", {
    month: "short", year: "2-digit", timeZone: "UTC",
  });
};

function OpexUnavailable(props: { title: string; explanation: string }) {
  return (
    <div class="frt-exec-empty frt-opex-source-unavailable" role="status">
      <strong>{props.title}</strong><p>{props.explanation}</p>
    </div>
  );
}

function OpexLineChart(props: { analytics: any; spentOnly?: boolean }) {
  const months = (): MonthAmount[] =>
    Array.isArray(props.analytics?.monthlyTrend) ? props.analytics.monthlyTrend : [];
  const spentOnly = () => props.spentOnly === true;
  const maximum = () => months().reduce((max, item) => {
    const requested = amountCents(item.requestedAmount);
    const spent = amountCents(item.spentAmount);
    const current = spentOnly() ? spent : requested > spent ? requested : spent;
    return current > max ? current : max;
  }, 0n);
  const denominator = () => maximum() > 0n ? maximum() : 1n;
  const x = (index: number) => 52 + index * 112;
  const y = (amount: bigint) => 214 - Number(amount * 16800n / denominator()) / 100;
  const points = (key: "requestedAmount" | "spentAmount") =>
    months().map((item, index) => x(index) + "," + y(amountCents(item[key])).toFixed(2)).join(" ");
  const monthlySummary = () => months().map(item =>
    monthLabel(item.month) + ": requested " + formatAmount(item.requestedAmount) +
    ", submitted liquidation " + formatAmount(item.spentAmount)
  ).join("; ");

  return (
    <Show when={props.analytics}
      fallback={<OpexUnavailable title="Trend unavailable" explanation="The signed company financial aggregate is unavailable. No values have been estimated." />}>
      <Show when={months().length > 0}
        fallback={<OpexUnavailable title="No monthly trend data" explanation="No monthly aggregate values are available for this company." />}>
        <div class="frt-opex-line-chart">
          <svg role="img"
            aria-label={spentOnly() ? "Monthly submitted liquidation amounts" : "Monthly requested amounts and submitted liquidation amounts"}
            viewBox="0 0 660 255" preserveAspectRatio="xMidYMid meet">
            <For each={[0, 1, 2, 3, 4]}>
              {(line) => <line x1="46" x2="620" y1={214 - line * 42} y2={214 - line * 42} stroke="#e4ebf4" />}
            </For>
            <Show when={!spentOnly()}>
              <polyline points={points("requestedAmount")} fill="none" stroke="#ee9c9e" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
            </Show>
            <polyline points={points("spentAmount")} fill="none" stroke="#91b8db" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
            <For each={months()}>
              {(item, index) => <text x={x(index())} y="238" text-anchor="middle">{monthLabel(item.month)}</text>}
            </For>
          </svg>
          <div class="frt-opex-legend">
            <Show when={!spentOnly()}><span><i class="frt-opex-dot is-requested" />Requested</span></Show>
            <span><i class="frt-opex-dot is-spent" />Submitted liquidation</span>
          </div>
          <details class="frt-opex-values"><summary>View exact monthly amounts</summary><p>{monthlySummary()}</p></details>
        </div>
      </Show>
    </Show>
  );
}

function AnalyticsPanel(props: { title: string; description: string; className?: string; children: any }) {
  return (
    <section class={"frt-exec-panel " + (props.className || "")}>
      <header><div><h3>{props.title}</h3><p>{props.description}</p></div></header>
      {props.children}
    </section>
  );
}

function IntercompanyMatrixTable(props: {
  title: string; description: string; matrix: MatrixAmount[]; companies: CompanyCode[]; rowLabel: string;
}) {
  const amountFor = (row: CompanyCode, column: CompanyCode) => {
    if (row.code === column.code) return "—";
    const item = props.matrix.find(entry =>
      entry.rowCompanyCode === row.code && entry.columnCompanyCode === column.code
    );
    return item ? "₱" + formatAmount(item.amount) : "₱0.00";
  };
  return (
    <section class="frt-ic-matrix-panel">
      <header><div><h4>{props.title}</h4><p>{props.description}</p></div></header>
      <div class="frt-ic-table-scroll">
        <table class="frt-ic-matrix-table">
          <thead><tr><th scope="col">{props.rowLabel}</th><For each={props.companies}>{(company) => <th scope="col">{company.code}</th>}</For></tr></thead>
          <tbody>
            <For each={props.companies}>
              {(row) => (
                <tr>
                  <th scope="row">{row.code}</th>
                  <For each={props.companies}>{(column) => <td class={row.code === column.code ? "is-diagonal" : "frt-ic-money"}>{amountFor(row, column)}</td>}</For>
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
  const canWrite = () => ["GENERAL_MANAGER", "FINANCE_MANAGER", "FINANCE_APPROVER"].includes(props.result.role);
  const summary = () => snapshot()?.summary || {};
  const entities = () => Array.isArray(snapshot()?.entities) ? snapshot().entities : [];
  const companies = (): CompanyCode[] => Array.isArray(snapshot()?.companies) ? snapshot().companies : [];
  const loans = () => Array.isArray(snapshot()?.loans) ? snapshot().loans : [];
  const obligations = () => Array.isArray(snapshot()?.obligations) ? snapshot().obligations : [];
  const metrics = () => [
    ["Total Receivables", "₱" + formatAmount(summary().totalReceivables), "Outstanding creditor exposure", ""],
    ["Total Payables", "₱" + formatAmount(summary().totalPayables), "Outstanding debtor obligations", ""],
    ["Net Intercompany Position", "₱" + formatAmount(summary().netIntercompanyPosition), "Consolidated bilateral net", ""],
    ["Active Loans", count(summary().activeLoanCount), "₱" + formatAmount(summary().activeLoanBalance) + " outstanding", ""],
    ["Overdue Items", count(summary().overdueCount), "Past maturity date", "is-risk"],
    ["High Exposure Pairs", count(summary().highExposurePairCount), "At or above ₱" + formatAmount(summary().exposureThreshold), "is-risk"],
  ];

  return (
    <section id="frt-intercompany-ledger" class="frt-opex-ic frt-ic-dashboard" aria-label="Risk-Aware Intercompany Matrix" data-frt-solid-intercompany>
      <Show when={snapshot()} fallback={
        <>
          <header>
            <div><h3>Risk-Aware IC Matrix</h3><p>Bilateral intercompany receivables, payables and loan maturity</p></div>
            <span>Unavailable</span>
          </header>
          <OpexUnavailable
            title="Intercompany ledger unavailable"
            explanation={props.result.icStatus === "INVALID_CONTRACT"
              ? "The signed intercompany ledger response did not match the expected contract. No balances are displayed."
              : "The intercompany ledger service is not available yet. Existing FRT workflows remain usable."}
          />
          <button type="button" class="frt-ic-row-action" data-action="frt-ic-retry-read">Retry signed ledger read</button>
          <p class="frt-ic-disclosure">Retry performs a read only. It cannot create or repeat any financial transaction.</p>
        </>
      }>
        <header class="frt-ic-heading">
          <div><h3>Risk-Aware IC Matrix</h3><p>Bilateral exposure monitor · {companies().map(company => company.code).join(" · ")} · As of {snapshot().asOfDate}</p></div>
          <div class="frt-ic-heading-actions">
            <span class="frt-ic-balanced">✓ Internally balanced</span>
            <Show when={canWrite()} fallback={<span class="frt-ic-readonly-note">Read-only FRT access</span>}>
              <button type="button" class="frt-ic-primary-action" data-action="frt-ic-new-obligation">＋ New Intercompany Entry</button>
            </Show>
          </div>
        </header>
        <div class="frt-ic-metrics">
          <For each={metrics()}>{(metric) => (
            <article class={"frt-ic-metric " + metric[3]}>
              <span>{metric[0]}</span><strong>{metric[1]}</strong><small>{metric[2]}</small>
            </article>
          )}</For>
        </div>
        <section class="frt-ic-entity-panel">
          <header><div><h4>Net Intercompany Position by Entity</h4><p>Receivables less payables for each company</p></div></header>
          <div class="frt-ic-table-scroll">
            <table class="frt-ic-data-table">
              <thead><tr><th>Entity</th><th>Total Receivables</th><th>Total Payables</th><th>Net Position</th></tr></thead>
              <tbody>
                <For each={entities()}>{(row: any) => (
                  <tr>
                    <th scope="row">{row.companyCode}</th>
                    <td>₱{formatAmount(row.receivables)}</td><td>₱{formatAmount(row.payables)}</td>
                    <td class={"frt-ic-net " + (signedAmountCents(row.netPosition) >= 0n ? "is-positive" : "is-negative")}>{formatSignedAmount(row.netPosition)}</td>
                  </tr>
                )}</For>
              </tbody>
            </table>
          </div>
        </section>
        <div class="frt-ic-matrix-grid">
          <IntercompanyMatrixTable title="Receivables Matrix (Lender Exposure)"
            description="Creditor company ↓ · Debtor company →" matrix={snapshot().receivablesMatrix || []}
            companies={companies()} rowLabel="Creditor ↓ / Debtor →" />
          <IntercompanyMatrixTable title="Payables Matrix (Borrower Obligation)"
            description="Debtor company ↓ · Creditor company →" matrix={snapshot().payablesMatrix || []}
            companies={companies()} rowLabel="Debtor ↓ / Creditor →" />
        </div>
        <section class="frt-ic-entity-panel">
          <header><div><h4>Active Intercompany Loans</h4><p>Outstanding principal and maturity risk</p></div></header>
          <div class="frt-ic-table-scroll">
            <table class="frt-ic-data-table frt-ic-wide-table">
              <thead><tr><th>Lender</th><th>Borrower</th><th>Original Amount</th><th>Outstanding Balance</th><th>Issue Date</th><th>Days Outstanding</th><th>Maturity</th><th>Status</th></tr></thead>
              <tbody>
                <Show when={loans().length > 0} fallback={<tr><td colSpan={8} class="frt-ic-empty-cell">No active intercompany loans.</td></tr>}>
                  <For each={loans()}>{(row: any) => (
                    <tr>
                      <td><strong>{row.lenderCode}</strong></td><td>{row.borrowerCode}</td>
                      <td>₱{formatAmount(row.originalAmount)}</td><td class="frt-ic-money">₱{formatAmount(row.outstandingBalance)}</td>
                      <td>{row.issueDate}</td><td>{count(row.daysOutstanding)}</td><td>{row.maturityDate}</td>
                      <td><span class={"frt-ic-risk is-" + String(row.riskStatus || "").toLowerCase()}>{String(row.riskStatus || "").replaceAll("_", " ")}</span></td>
                    </tr>
                  )}</For>
                </Show>
              </tbody>
            </table>
          </div>
        </section>
        <section class="frt-ic-entity-panel">
          <header><div><h4>Intercompany Obligations &amp; Settlements</h4><p>Latest {obligations().length} ledger entries · record partial or full settlement against an outstanding balance</p></div></header>
          <div class="frt-ic-table-scroll">
            <table class="frt-ic-data-table frt-ic-wide-table">
              <thead><tr><th>Reference / Type</th><th>Creditor</th><th>Debtor</th><th>Principal</th><th>Settled</th><th>Outstanding</th><th>Due Date</th><th>Risk</th><th>Action</th></tr></thead>
              <tbody>
                <Show when={obligations().length > 0} fallback={<tr><td colSpan={9} class="frt-ic-empty-cell">No intercompany obligations recorded. Add opening balances from verified source documents.</td></tr>}>
                  <For each={obligations()}>{(row: any) => (
                    <tr>
                      <td><strong>{row.reference}</strong><small>{row.kind}</small></td>
                      <td>{row.creditorCode}</td><td>{row.debtorCode}</td>
                      <td>₱{formatAmount(row.principalAmount)}</td><td>₱{formatAmount(row.settledAmount)}</td>
                      <td class="frt-ic-money">₱{formatAmount(row.outstandingAmount)}</td><td>{row.dueOn || "—"}</td>
                      <td><span class={"frt-ic-risk is-" + String(row.riskStatus || "").toLowerCase()}>{String(row.riskStatus || "").replaceAll("_", " ")}</span></td>
                      <td><Show when={canWrite() && amountCents(row.outstandingAmount) > 0n}>
                        <button type="button" class="frt-ic-row-action" data-action="frt-ic-settle" data-obligation-id={row.id} data-reference={row.reference}>Record settlement</button>
                      </Show></td>
                    </tr>
                  )}</For>
                </Show>
              </tbody>
            </table>
          </div>
        </section>
        <div class="frt-ic-disclosure">
          <strong>Ledger basis</strong>
          <p>{snapshot().disclosure} Entries are recorded from source documents by an existing FRT finance role. Recording an obligation or settlement does not initiate a bank transfer, certify a payment, or confirm the counterparty’s books. High exposure threshold: ₱{formatAmount(summary().exposureThreshold)}.</p>
        </div>
      </Show>
    </section>
  );
}

const metrics = [
  { label: "Total Requested", note: "Active, non-archived requests", icon: "wallet" },
  { label: "Submitted Liquidation", note: "Latest saved liquidation submissions", icon: "circle-check" },
  { label: "Budget Used", note: "Company budget source not connected", icon: "chart-no-axes-column" },
  { label: "Pending Liquidations", note: "Verified company-scoped request count", icon: "clock" },
] as const;

export function FundTrackerOpexAnalytics(props: { result: any }) {
  const summary = () => props.result.summary || {};
  const analytics = () => props.result.analytics;
  const metricValues = () => [
    analytics() ? formatAmount(analytics().requestedTotal) : "—",
    analytics() ? formatAmount(analytics().spentTotal) : "—",
    "—",
    count(summary().pending_liquidation_count),
  ];
  const metricNotes = () => [
    analytics() ? metrics[0].note : "Signed aggregate data unavailable",
    analytics() ? metrics[1].note : "Signed aggregate data unavailable",
    metrics[2].note,
    metrics[3].note,
  ];
  return (
    <section class="frt-exec-dashboard frt-opex-dashboard" aria-label={"OPEX Analytics for " + props.result.companyCode} data-frt-solid-opex>
      <header class="frt-opex-toolbar">
        <div><h2>OPEX Analytics</h2><small>FINANCIAL COMMAND CENTER · {props.result.companyCode}</small></div>
        <div class="frt-opex-toolbar-actions">
          <span class="frt-exec-source">Signed company aggregates · Last six months</span>
          <button type="button" class="frt-ref-action" data-action="frt-finance-ledger"><FundTrackerIcon name="list" />Open Intercompany Ledger</button>
        </div>
      </header>
      <div class="frt-exec-kpis">
        <For each={metrics}>{(metric, index) => (
          <article class="frt-exec-kpi">
            <div><span>{metric.label}</span><strong>{metricValues()[index()]}</strong><small>{metricNotes()[index()]}</small></div>
            <i aria-hidden="true"><FundTrackerIcon name={metric.icon} /></i>
          </article>
        )}</For>
      </div>
      <div class="frt-exec-grid frt-opex-reference-grid">
        <AnalyticsPanel title="Requested vs. Liquidated Trend" description="Six-month company-scoped comparison · not an approved budget" className="frt-opex-chart-main">
          <OpexLineChart analytics={analytics()} />
        </AnalyticsPanel>
        <AnalyticsPanel title="Category Breakdown" description="Top 5 categories by requested line-item value">
          <FundTrackerCategoryBreakdown analytics={analytics()} />
        </AnalyticsPanel>
        <AnalyticsPanel title="Department Performance Matrix" description="Budget and department expense allocations">
          <OpexUnavailable title="Department financial allocation unavailable" explanation="The signed FRT aggregate does not provide department budgets or department-level spent totals." />
        </AnalyticsPanel>
        <AnalyticsPanel title="Burn Rate Analysis" description="Submitted liquidation volume by month">
          <OpexLineChart analytics={analytics()} spentOnly />
        </AnalyticsPanel>
      </div>
      <section class="frt-opex-pending">
        <div><h3>Pending Liquidations</h3><p>Authorized company-scoped workflow count; private request details are not included in this aggregate.</p></div>
        <strong aria-label={count(summary().pending_liquidation_count) + " pending liquidations"}>{count(summary().pending_liquidation_count)}</strong>
      </section>
      <FundTrackerLiquidationAging result={props.result} />
      <IntercompanyMatrix result={props.result} />
      <p class="frt-exec-disclosure">All figures are sourced from signed {props.result.companyCode} aggregates. Requested means non-archived fund requests, not an approved budget. Submitted liquidation is the latest saved liquidation snapshot, not proof of a bank payment. Category totals represent requested line items, not actual categorized spend. Budget utilization, department allocations, individual financial row details require separate authorized data contracts; aging is provided only as signed company aggregates.</p>
    </section>
  );
}
