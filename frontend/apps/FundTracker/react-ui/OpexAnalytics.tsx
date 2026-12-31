import { useEffect, useRef, useState } from "react";
import {
  Bell,
  Building2,
  Calendar,
  ChartNoAxesColumn,
  CircleCheck,
  Download,
  List,
  Plus,
  Target,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  Wallet,
  Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  amountCents,
  centsToDecimal,
  formatAmount,
  percentLabel,
  peso,
  pesoCompact,
  utilization,
} from "../ui/money";
import { downloadCsv, today } from "../ui/reference-state";
import { canExportOpexReport, downloadOpexReport, type OpexReportFormat } from "../ui/opex-report";
import {
  FundTrackerCategoryBarsReact,
  FundTrackerLiquidationAgingReact,
  FundTrackerTrendReact,
} from "./ExecutiveDashboard";

type CompanyCode = { code: string };
type MatrixAmount = {
  rowCompanyCode: string;
  columnCompanyCode: string;
  amount: string;
};

const count = (value: unknown) =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? String(value)
    : "—";

const signedAmountCents = (value: unknown) => {
  if (
    typeof value !== "string" ||
    !/^-?[0-9]{1,30}(?:\.[0-9]{1,2})?$/.test(value)
  ) {
    return 0n;
  }
  return value.startsWith("-")
    ? -amountCents(value.slice(1))
    : amountCents(value);
};

const formatSignedAmount = (value: unknown) => {
  const cents = signedAmountCents(value);
  return (cents < 0n ? "-" : "") + "₱" + formatAmount(centsToDecimal(cents));
};

function OpexUnavailable({
  title,
  explanation,
}: {
  title: string;
  explanation: string;
}) {
  return (
    <div className="frt-exec-empty frt-opex-source-unavailable" role="status">
      <strong>{title}</strong>
      <p>{explanation}</p>
    </div>
  );
}

function Panel({
  title,
  description,
  icon: Icon,
  className = "",
  onDownload,
  children,
}: {
  title: string;
  description: string;
  icon?: LucideIcon;
  className?: string;
  onDownload?: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className={"frt-opex-panel " + className}>
      <header>
        <div>
          <h3>{title}</h3>
          <p>{description}</p>
        </div>
        <div className="frt-opex-panel-tools">
          {onDownload && (
            <button
              type="button"
              data-frt-local
              onClick={onDownload}
              aria-label={"Download " + title + " as CSV"}
              title="Download CSV"
            >
              <Download size={18} />
            </button>
          )}
          {Icon && <Icon size={20} />}
        </div>
      </header>
      <div className="frt-opex-panel-body">{children}</div>
    </section>
  );
}

function IntercompanyMatrixTable({
  title,
  description,
  matrix,
  companies,
  rowLabel,
  tone = "",
}: {
  title: string;
  description: string;
  matrix: MatrixAmount[];
  companies: CompanyCode[];
  rowLabel: string;
  tone?: string;
}) {
  const amountFor = (row: CompanyCode, column: CompanyCode) => {
    if (row.code === column.code) return "—";
    const item = matrix.find(
      (entry) =>
        entry.rowCompanyCode === row.code &&
        entry.columnCompanyCode === column.code,
    );
    return item ? "₱" + formatAmount(item.amount) : "₱0.00";
  };

  return (
    <section className={"frt-ic-matrix-panel " + tone}>
      <header>
        <div>
          <h4>{title}</h4>
          <p>{description}</p>
        </div>
      </header>
      <div className="frt-ic-table-scroll">
        <table className="frt-ic-matrix-table">
          <thead>
            <tr>
              <th scope="col">{rowLabel}</th>
              {companies.map((company) => (
                <th scope="col" key={company.code}>
                  {company.code}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {companies.map((row) => (
              <tr key={row.code}>
                <th scope="row">{row.code}</th>
                {companies.map((column) => (
                  <td
                    className={
                      row.code === column.code ? "is-diagonal" : "frt-ic-money"
                    }
                    key={column.code}
                  >
                    {amountFor(row, column)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function IntercompanyMatrix({ result }: { result: any }) {
  const snapshot = result.icSnapshot;
  const canWrite = [
    "GENERAL_MANAGER",
    "FINANCE_MANAGER",
    "FINANCE_APPROVER",
  ].includes(result.role);
  const summary = snapshot?.summary || {};
  const entities = Array.isArray(snapshot?.entities) ? snapshot.entities : [];
  const companies: CompanyCode[] = Array.isArray(snapshot?.companies)
    ? snapshot.companies
    : [];
  const loans = Array.isArray(snapshot?.loans) ? snapshot.loans : [];
  const obligations = Array.isArray(snapshot?.obligations)
    ? snapshot.obligations
    : [];
  const metrics = [
    [
      "Total Receivables",
      "₱" + formatAmount(summary.totalReceivables),
      "Outstanding creditor exposure",
      "",
    ],
    [
      "Total Payables",
      "₱" + formatAmount(summary.totalPayables),
      "Outstanding debtor obligations",
      "",
    ],
    [
      "Net Intercompany Position",
      "₱" + formatAmount(summary.netIntercompanyPosition),
      "Consolidated bilateral net",
      "",
    ],
    [
      "Active Loans",
      count(summary.activeLoanCount),
      "₱" + formatAmount(summary.activeLoanBalance) + " outstanding",
      "",
    ],
    [
      "Overdue Items",
      count(summary.overdueCount),
      "Past maturity date",
      "is-risk",
    ],
    [
      "High Exposure Pairs",
      count(summary.highExposurePairCount),
      "At or above ₱" + formatAmount(summary.exposureThreshold),
      "is-risk",
    ],
  ];

  if (!snapshot) {
    return (
      <section
        id="frt-intercompany-ledger"
        className="frt-opex-ic frt-ic-dashboard"
        aria-label="Risk-Aware Intercompany Matrix"
        data-frt-solid-intercompany
        data-frt-react-intercompany
      >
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
            result.icStatus === "INVALID_CONTRACT"
              ? "The signed intercompany ledger response did not match the expected contract. No balances are displayed."
              : "The intercompany ledger service is not available yet. Existing FRT workflows remain usable."
          }
        />
        <button
          type="button"
          className="frt-ic-row-action"
          data-action="frt-ic-retry-read"
        >
          Retry signed ledger read
        </button>
        <p className="frt-ic-disclosure">
          Retry performs a read only. It cannot create or repeat any financial
          transaction.
        </p>
      </section>
    );
  }

  return (
    <section
      id="frt-intercompany-ledger"
      className="frt-opex-ic frt-ic-dashboard"
      aria-label="Risk-Aware Intercompany Matrix"
      data-frt-solid-intercompany
      data-frt-react-intercompany
    >
      <header className="frt-ic-heading">
        <div>
          <h3>
            <i className="frt-ic-dot" aria-hidden="true" />
            Risk-Aware IC Matrix
          </h3>
          <p>
            Bilateral Exposure Monitor • {count(summary.activeLoanCount)} active
            loans • Heat zones highlight ≥ ₱
            {formatAmount(summary.exposureThreshold)} exposure • As of{" "}
            {snapshot.asOfDate}
          </p>
        </div>
        <div className="frt-ic-heading-actions">
          <span className="frt-ic-balanced">
            <CircleCheck size={14} />
            Reconciled
          </span>
          {canWrite ? (
            <button
              type="button"
              className="frt-ic-primary-action"
              data-action="frt-ic-new-obligation"
            >
              <Plus size={16} />
              New Intercompany Entry
            </button>
          ) : (
            <span className="frt-ic-readonly-note">Read-only FRT access</span>
          )}
        </div>
      </header>
      <div className="frt-ic-metrics">
        {metrics.map((metric) => (
          <article className={"frt-ic-metric " + metric[3]} key={metric[0]}>
            <span>{metric[0]}</span>
            <strong>{metric[1]}</strong>
            <small>{metric[2]}</small>
          </article>
        ))}
      </div>
      <section className="frt-ic-entity-panel">
        <header>
          <div>
            <h4>Net Intercompany Position by Entity</h4>
            <p>Receivables less payables for each company</p>
          </div>
        </header>
        <div className="frt-ic-table-scroll">
          <table className="frt-ic-data-table">
            <thead>
              <tr>
                <th>Entity</th>
                <th>Total Receivables</th>
                <th>Total Payables</th>
                <th>Net Position</th>
              </tr>
            </thead>
            <tbody>
              {entities.map((row: any) => (
                <tr key={row.companyCode}>
                  <th scope="row">{row.companyCode}</th>
                  <td>₱{formatAmount(row.receivables)}</td>
                  <td>₱{formatAmount(row.payables)}</td>
                  <td
                    className={
                      "frt-ic-net " +
                      (signedAmountCents(row.netPosition) >= 0n
                        ? "is-positive"
                        : "is-negative")
                    }
                  >
                    {formatSignedAmount(row.netPosition)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="frt-ic-matrix-grid">
        <IntercompanyMatrixTable
          title="Receivables Matrix (Lender Exposure)"
          description="Creditor company ↓ · Debtor company →"
          matrix={snapshot.receivablesMatrix || []}
          companies={companies}
          rowLabel="Lender ↓ | Borrower →"
          tone="is-receivable"
        />
        <IntercompanyMatrixTable
          title="Payables Matrix (Borrower Obligation)"
          description="Debtor company ↓ · Creditor company →"
          matrix={snapshot.payablesMatrix || []}
          companies={companies}
          rowLabel="Borrower ↓ | Lender →"
          tone="is-payable"
        />
      </div>
      <section className="frt-ic-entity-panel">
        <header>
          <div>
            <h4>Active Intercompany Loans</h4>
            <p>Outstanding principal and maturity risk</p>
          </div>
        </header>
        <div className="frt-ic-table-scroll">
          <table className="frt-ic-data-table frt-ic-wide-table">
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
              {loans.length ? (
                loans.map((row: any) => (
                  <tr key={row.id || row.reference}>
                    <td>
                      <strong>{row.lenderCode}</strong>
                    </td>
                    <td>{row.borrowerCode}</td>
                    <td>₱{formatAmount(row.originalAmount)}</td>
                    <td className="frt-ic-money">
                      ₱{formatAmount(row.outstandingBalance)}
                    </td>
                    <td>{row.issueDate}</td>
                    <td>{count(row.daysOutstanding)}</td>
                    <td>{row.maturityDate}</td>
                    <td>
                      <span
                        className={
                          "frt-ic-risk is-" +
                          String(row.riskStatus || "").toLowerCase()
                        }
                      >
                        {String(row.riskStatus || "").replaceAll("_", " ")}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="frt-ic-empty-cell">
                    No active intercompany loans.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <section className="frt-ic-entity-panel">
        <header>
          <div>
            <h4>Intercompany Obligations &amp; Settlements</h4>
            <p>
              Latest {obligations.length} ledger entries · record partial or
              full settlement against an outstanding balance
            </p>
          </div>
        </header>
        <div className="frt-ic-table-scroll">
          <table className="frt-ic-data-table frt-ic-wide-table">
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
              {obligations.length ? (
                obligations.map((row: any) => (
                  <tr key={row.id}>
                    <td>
                      <strong>{row.reference}</strong>
                      <small>{row.kind}</small>
                    </td>
                    <td>{row.creditorCode}</td>
                    <td>{row.debtorCode}</td>
                    <td>₱{formatAmount(row.principalAmount)}</td>
                    <td>₱{formatAmount(row.settledAmount)}</td>
                    <td className="frt-ic-money">
                      ₱{formatAmount(row.outstandingAmount)}
                    </td>
                    <td>{row.dueOn || "—"}</td>
                    <td>
                      <span
                        className={
                          "frt-ic-risk is-" +
                          String(row.riskStatus || "").toLowerCase()
                        }
                      >
                        {String(row.riskStatus || "").replaceAll("_", " ")}
                      </span>
                    </td>
                    <td>
                      {canWrite && amountCents(row.outstandingAmount) > 0n && (
                        <button
                          type="button"
                          className="frt-ic-row-action"
                          data-action="frt-ic-settle"
                          data-obligation-id={row.id}
                          data-reference={row.reference}
                        >
                          Record settlement
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={9} className="frt-ic-empty-cell">
                    No intercompany obligations recorded. Add opening balances
                    from verified source documents.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <div className="frt-ic-disclosure">
        <strong>Ledger basis</strong>
        <p>
          {snapshot.disclosure} Entries are recorded from source documents by an
          existing FRT finance role. Recording an obligation or settlement does
          not initiate a bank transfer, certify a payment, or confirm the
          counterparty’s books. High exposure threshold: ₱
          {formatAmount(summary.exposureThreshold)}.
        </p>
      </div>
    </section>
  );
}

const isoDay = (date: Date) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");

function presets() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const to = isoDay(now);
  return [
    ["All time", "", ""],
    ["Month", isoDay(new Date(year, month, 1)), to],
    ["Quarter", isoDay(new Date(year, month - (month % 3), 1)), to],
    ["YTD", isoDay(new Date(year, 0, 1)), to],
  ];
}

function OpexRange({
  from: initialFrom,
  to: initialTo,
}: {
  from: string;
  to: string;
}) {
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  useEffect(() => setFrom(initialFrom), [initialFrom]);
  useEffect(() => setTo(initialTo), [initialTo]);

  return (
    <>
      <div className="frt-segments" role="group" aria-label="Date filed">
        <Calendar size={15} />
        {presets().map(([label, start, end]) => (
          <button
            type="button"
            data-frt-local
            data-action="frt-opex-range"
            data-from={start}
            data-to={end}
            aria-pressed={initialFrom === start && initialTo === end}
            key={label}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="frt-opex-dates">
        <label>
          <span className="sr-only">Filed from</span>
          <input
            type="date"
            data-frt-local
            value={from}
            max={to || undefined}
            onChange={(event) => setFrom(event.currentTarget.value)}
          />
        </label>
        <i aria-hidden="true">–</i>
        <label>
          <span className="sr-only">Filed to</span>
          <input
            type="date"
            data-frt-local
            value={to}
            min={from || undefined}
            onChange={(event) => setTo(event.currentTarget.value)}
          />
        </label>
        <button
          type="button"
          data-frt-local
          className="frt-ref-action"
          data-action="frt-opex-range"
          data-from={from}
          data-to={to}
          disabled={!from || !to || from > to}
        >
          Apply
        </button>
      </div>
    </>
  );
}

function DepartmentMatrix({
  departments,
}: {
  departments: {
    department: string;
    count: number;
    requestedAmount: string;
    spentAmount: string;
  }[];
}) {
  return (
    <div className="frt-opex-departments">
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
          {departments.map((row) => {
            const used = utilization({
              requestedTotal: row.requestedAmount,
              spentTotal: row.spentAmount,
            });
            return (
              <tr key={row.department}>
                <th scope="row">{row.department}</th>
                <td>{row.count}</td>
                <td>₱{formatAmount(row.requestedAmount)}</td>
                <td>₱{formatAmount(row.spentAmount)}</td>
                <td>
                  <progress
                    max="100"
                    value={Math.min(100, (used || 0) / 100)}
                    aria-label={row.department + " budget used"}
                  />
                  {percentLabel(used)}
                </td>
              </tr>
            );
          })}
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

const deadlineLabel = (row: any) =>
  row.deadlineState === "OVERDUE"
    ? row.daysOverdue > 0
      ? row.daysOverdue + (row.daysOverdue === 1 ? " day" : " days") + " overdue"
      : "Overdue"
    : row.deadlineState === "DUE_SOON"
      ? "Due within 24 hours"
      : "On track";

const liquidationLabel = (status: string) =>
  ({
    NOT_SUBMITTED: "Not submitted",
    SUBMITTED: "Submitted, awaiting review",
    UNDER_REVIEW: "Under review",
    APPROVED: "Approved, balance open",
    RETURNED: "Returned for correction",
  })[status] || status;

/** Finance follow-up: pending liquidations with reconciliation and reminders. */
function PendingLiquidations({ result }: { result: any }) {
  const status = result.followupStatus;
  const rows: any[] =
    status === "PASS" && Array.isArray(result.followup?.rows)
      ? result.followup.rows
      : [];
  const [selected, setSelected] = useState<string[]>([]);
  useEffect(() => {
    const ids = new Set(rows.map((row) => row.requestId));
    setSelected((current) => current.filter((id) => ids.has(id)));
  }, [result.followup]);
  if (status === "NOT_REQUESTED" || status === undefined) return null;
  const toggle = (id: string) =>
    setSelected((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  const overdueIds = rows
    .filter((row) => row.deadlineState === "OVERDUE")
    .map((row) => row.requestId);
  const allSelected = rows.length > 0 && selected.length === rows.length;
  return (
    <section
      className="frt-exec-panel frt-liquidation-followup"
      aria-label="Pending liquidations"
      data-frt-liquidation-followup
    >
      <header>
        <div>
          <h3>Pending liquidations</h3>
          <p>
            {result.companyCode} · Released requests still awaiting a full,
            approved liquidation
          </p>
        </div>
        {rows.length ? (
          <div className="frt-liquidation-followup-actions">
            <button
              type="button"
              className="secondary"
              disabled={!overdueIds.length}
              onClick={() => setSelected(overdueIds)}
            >
              Select overdue
            </button>
            <button
              type="button"
              className="primary"
              data-action="frt-liquidation-remind"
              data-request-ids={selected.join(",")}
              disabled={!selected.length}
            >
              <Bell size={16} aria-hidden="true" />
              Notify {selected.length ? "(" + selected.length + ")" : ""}
            </button>
          </div>
        ) : null}
      </header>
      {status !== "PASS" ? (
        <p className="frt-exec-aging-empty" role="status">
          Pending liquidations are unavailable right now. Refresh to try again.
        </p>
      ) : !rows.length ? (
        <p className="frt-exec-aging-empty" role="status">
          No released requests are waiting on a liquidation.
        </p>
      ) : (
        <div className="table-scroll">
          <table className="board-table frt-liquidation-followup-table">
            <thead>
              <tr>
                <th scope="col">
                  <input
                    type="checkbox"
                    aria-label="Select all pending liquidations"
                    checked={allSelected}
                    onChange={() =>
                      setSelected(
                        allSelected ? [] : rows.map((row) => row.requestId),
                      )
                    }
                  />
                </th>
                <th scope="col">Request</th>
                <th scope="col">Deadline</th>
                <th scope="col">Liquidation</th>
                <th scope="col">Released</th>
                <th scope="col">Spent</th>
                <th scope="col">To return</th>
                <th scope="col">Reimbursement due</th>
                <th scope="col">Last reminder</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.requestId}
                  className={
                    row.deadlineState === "OVERDUE"
                      ? "is-overdue"
                      : row.deadlineState === "DUE_SOON"
                        ? "is-due-soon"
                        : ""
                  }
                >
                  <td>
                    <input
                      type="checkbox"
                      aria-label={"Select " + row.voucher}
                      checked={selected.includes(row.requestId)}
                      onChange={() => toggle(row.requestId)}
                    />
                  </td>
                  <td>
                    <strong>{row.voucher}</strong>
                    <div className="muted">{row.title}</div>
                    <div>{row.requestor || "Unresolved requestor"}</div>
                    {row.onBehalfOf && <small>For {row.onBehalfOf}</small>}
                  </td>
                  <td>
                    <span
                      className={
                        "frt-ref-status is-" +
                        (row.deadlineState === "OVERDUE"
                          ? "blocked"
                          : row.deadlineState === "DUE_SOON"
                            ? "pending"
                            : "completed")
                      }
                    >
                      {row.deadlineState === "OVERDUE" ? (
                        <TriangleAlert size={14} aria-hidden="true" />
                      ) : null}
                      {deadlineLabel(row)}
                    </span>
                    <div className="muted">
                      {new Date(row.deadlineAt).toLocaleString()}
                    </div>
                  </td>
                  <td>{liquidationLabel(row.liquidationStatus)}</td>
                  <td>{peso(row.releasedAmount)}</td>
                  <td>{peso(row.spentAmount)}</td>
                  <td>{peso(row.balanceToReturn)}</td>
                  <td>{peso(row.reimbursementDue)}</td>
                  <td>
                    {row.lastReminderAt
                      ? new Date(row.lastReminderAt).toLocaleString()
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="frt-exec-aging-disclosure">
        Deadlines are 72 hours after the bank execution Finance recorded.
        &ldquo;To return&rdquo; is released minus spent so far, which includes
        receipts not yet submitted. Notify adds an in-app reminder to the
        requestor&rsquo;s notifications; each request can be reminded once
        every 12 hours.
      </p>
    </section>
  );
}

export function FundTrackerReactOpexAnalytics({ result }: { result: any }) {
  const summary = result.summary || {};
  const analytics = result.analytics;
  const opex = result.opex;
  const finance = !!opex?.departments;
  const departments = opex?.departments || [];
  const [range, setRange] = useState(6);
  const requested = amountCents(analytics?.requestedTotal);
  const spent = amountCents(analytics?.spentTotal);
  const variance = requested - spent;
  const used = utilization(analytics);
  const pending = count(summary.pending_liquidation_count);
  const allMonths = Array.isArray(analytics?.monthlyTrend)
    ? analytics.monthlyTrend
    : [];
  const months = finance ? allMonths : allMonths.slice(-range);
  const categories = Array.isArray(analytics?.topCategories)
    ? analytics.topCategories
    : [];
  const code = result.companyCode;
  const reportMenu = useRef<HTMLDetailsElement>(null);
  const active = useRef(true);
  const rendered = useRef({ result, range });
  rendered.current = { result, range };
  const [exportBusy, setExportBusy] = useState(false);
  const [exportStatus, setExportStatus] = useState("");
  useEffect(() => {
    active.current = true;
    const closeOutside = (event: PointerEvent) => {
      if (reportMenu.current?.open && !reportMenu.current.contains(event.target as Node))
        reportMenu.current.open = false;
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => { active.current = false; document.removeEventListener("pointerdown", closeOutside); };
  }, []);
  const exportReport = async (format: OpexReportFormat) => {
    if (exportBusy || !canExportOpexReport(result, months)) return;
    if (reportMenu.current) reportMenu.current.open = false;
    const captured = result, selectedRange = range, visibleMonths = months.slice();
    const isCurrent = () => active.current && rendered.current.result === captured && rendered.current.range === selectedRange;
    setExportBusy(true); setExportStatus("Preparing OPEX report…");
    try {
      const downloaded = await downloadOpexReport(captured, visibleMonths, format, isCurrent);
      if (active.current) setExportStatus(downloaded ? "OPEX report downloaded." : "Report scope changed. Export the current report again.");
    } catch {
      if (active.current) setExportStatus("OPEX report could not be exported. Please try again.");
    } finally { if (active.current) setExportBusy(false); }
  };
  const cards = [
    {
      label: "Net position",
      value: analytics ? pesoCompact(requested) : "—",
      note:
        used === null ? "Total requested" : percentLabel(used) + " utilized",
      icon: Target,
      tone: "is-blue",
    },
    {
      label: "Budget used",
      value: percentLabel(used),
      note: analytics ? pesoCompact(spent) + " consumed" : "Totals unavailable",
      icon: Zap,
      tone: "is-red",
    },
    {
      label: "Variance",
      value: analytics ? pesoCompact(variance) : "—",
      note: !analytics
        ? "Totals unavailable"
        : variance >= 0n
          ? "Under requested total"
          : "Over requested total",
      icon: TrendingDown,
      tone: analytics && variance < 0n ? "is-red" : "is-green",
    },
    {
      label: "Risk alerts",
      value: pending,
      note: pending + " pending liquidations",
      icon: TriangleAlert,
      tone: "is-red",
    },
  ];
  const trendCsv = () =>
    downloadCsv("opex-trend-" + code + "-" + today() + ".csv", [
      ["Month", "Requested (PHP)", "Liquidated (PHP)"],
      ...months.map((month: any) => [
        month.month,
        month.requestedAmount,
        month.spentAmount,
      ]),
    ]);
  const categoryCsv = () =>
    downloadCsv("opex-categories-" + code + "-" + today() + ".csv", [
      ["Category", "Requested (PHP)"],
      ...categories.map((item: any) => [item.category, item.requestedAmount]),
    ]);
  const departmentCsv = () =>
    downloadCsv("opex-departments-" + code + "-" + today() + ".csv", [
      ["Department", "Requests", "Requested (PHP)", "Liquidated (PHP)"],
      ...departments.map((row: any) => [
        row.department,
        row.count,
        row.requestedAmount,
        row.spentAmount,
      ]),
    ]);
  const obligations = Array.isArray(result.icSnapshot?.obligations)
    ? result.icSnapshot.obligations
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
      ...obligations.map((row: any) => [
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
      className="frt-exec-dashboard frt-opex-dashboard"
      aria-label={"OPEX Analytics for " + code}
      data-frt-solid-opex
      data-frt-react-opex
    >
      <header className="frt-opex-bar">
        <div>
          <h2>
            <ChartNoAxesColumn size={20} strokeWidth={2.2} />
            OPEX Analytics
          </h2>
          <small>Financial command center · {code}</small>
        </div>
        <div className="frt-opex-tools">
          {finance ? (
            <OpexRange from={opex.from} to={opex.to} />
          ) : (
            <div
              className="frt-segments"
              role="group"
              aria-label="Trend period"
            >
              <Calendar size={15} />
              {ranges.map(([label, size]) => (
                <button
                  type="button"
                  data-frt-local
                  aria-pressed={range === size}
                  onClick={() => setRange(size)}
                  key={label}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            className="frt-ref-action"
            data-action="frt-finance-ledger"
          >
            <List size={16} />
            Open Intercompany Ledger
          </button>
          {canExportOpexReport(result, months) && !exportBusy ? (
            <details ref={reportMenu} className="frt-toolbar-menu" data-frt-local
              onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); reportMenu.current!.open = false; reportMenu.current!.querySelector("summary")?.focus(); } }}>
              <summary className="frt-ref-action" aria-label="Export OPEX report"><Download size={16} />Export Report</summary>
              <div className="frt-toolbar-menu-panel">
                {([["csv","CSV"],["xlsx","Excel (.xlsx)"],["pdf","PDF"]] as const).map(([format,label]) =>
                  <button key={format} type="button" data-frt-local data-frt-report-format={format} onClick={() => void exportReport(format)}>{label}</button>)}
              </div>
            </details>
          ) : <button type="button" className="frt-ref-action" disabled aria-label="Export OPEX report"><Download size={16}/>{exportBusy ? "Preparing Report…" : "Export Report"}</button>}
          <button
            type="button"
            data-frt-local
            className="frt-ref-action"
            onClick={registerCsv}
            disabled={!obligations.length}
            title="Download the intercompany register as CSV"
          >
            <Download size={16} />
            IC Register
          </button>
        </div>
      </header>
      {exportStatus && <p className="frt-lifecycle-note" role="status">{exportStatus}</p>}
      <div className="frt-opex-cards">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <article className={card.tone} key={card.label}>
              <span>{card.label}</span>
              <Icon size={18} strokeWidth={2} />
              <strong>{card.value}</strong>
              <small>{card.note}</small>
            </article>
          );
        })}
      </div>
      <div className="frt-opex-grid is-main">
        <Panel
          title="Requested vs. Actual Trend"
          description="Monthly comparative"
          icon={TrendingUp}
          onDownload={months.length ? trendCsv : undefined}
        >
          {months.length ? (
            <FundTrackerTrendReact months={months} height={300} />
          ) : (
            <OpexUnavailable
              title="No monthly figures"
              explanation="Monthly totals are not available for this company yet."
            />
          )}
        </Panel>
        <Panel
          title="Category Breakdown"
          description="Top 5 by requested amount"
          icon={ChartNoAxesColumn}
          onDownload={categories.length ? categoryCsv : undefined}
        >
          {categories.length ? (
            <FundTrackerCategoryBarsReact categories={categories} />
          ) : (
            <OpexUnavailable
              title="No categorized expenses"
              explanation="No expense categories were found for this company."
            />
          )}
        </Panel>
      </div>
      <div className="frt-opex-grid">
        <Panel
          title="Department Performance Matrix"
          description="Requested and liquidated by department"
          icon={Building2}
          onDownload={departments.length ? departmentCsv : undefined}
        >
          {departments.length ? (
            <DepartmentMatrix departments={departments} />
          ) : (
            <OpexUnavailable
              title={
                finance
                  ? "No requests in this period"
                  : "Department totals are not available"
              }
              explanation={
                finance
                  ? "Choose a wider date range to see department totals."
                  : opex
                    ? "Finance and administrators can see department totals."
                    : "Department totals need the Fund Tracker database update."
              }
            />
          )}
        </Panel>
        <Panel
          title="Burn Rate Analysis"
          description="Spending velocity over time"
        >
          {months.length ? (
            <FundTrackerTrendReact months={months} spentOnly height={300} />
          ) : (
            <OpexUnavailable
              title="No monthly figures"
              explanation="Monthly totals are not available for this company yet."
            />
          )}
        </Panel>
      </div>
      <FundTrackerLiquidationAgingReact result={result} />
      <PendingLiquidations result={result} />
      <IntercompanyMatrix result={result} />
      <p className="frt-exec-disclosure">
        Net position is the total requested, not an approved budget.{" "}
        {opex
          ? "Archived requests are included and deleted ones are not. Dates use the day each request was filed."
          : "Archived requests are not included."}{" "}
        Budget used compares liquidated with requested amounts. Liquidated
        figures are the latest submitted liquidations, not proof of a bank
        payment.
      </p>
    </section>
  );
}
