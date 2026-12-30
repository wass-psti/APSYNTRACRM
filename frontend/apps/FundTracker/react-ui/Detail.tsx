import { useRef } from "react";
import {
  Activity,
  Archive,
  AtSign,
  Building2,
  Calculator,
  Calendar,
  CircleCheck,
  CircleDot,
  Clock3,
  FileText,
  History,
  MessageSquare,
  Paperclip,
  Receipt,
  RotateCcw,
  Send,
  ShieldCheck,
  SquarePen,
  User,
  Wallet,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { friendlyStatus, statusTone } from "../registry-model.js";
import { projectFRTApprovalStage } from "../approval-stage.js";
import { projectFRTWorkflowProgress } from "../../../frt-workflow-progress.js";
import { frtActionSpec } from "../../../frt-board-domain-actions.js";
import { describeFRTBankExecution } from "../../../frt-bank-execution.js";
import { frtLiquidationPanel } from "../../../frt-inline-liquidation.js";
import {
  frtActorLabel,
  frtEventLabel,
  frtAuditDetailEntries,
} from "../../../frt-collaboration.js";

type Props = {
  result: any;
  detailResult: any;
  detailBusy?: boolean;
  selectedRequestId?: string;
};

type DetailButtonProps = {
  label: string;
  action: string;
  requestId?: string;
  icon?: string;
  section?: string;
  frtAction?: string;
  primary?: boolean;
  disabled?: boolean;
  title?: string;
};

const editRoles = new Set([
  "FINANCE_MANAGER",
  "FINANCE_APPROVER",
  "GENERAL_MANAGER",
]);
const approvalLabels: Record<string, string> = {
  pending_finance_approval: "Pending Finance Approval",
  pending_gm_approval: "Pending GM Approval",
  approved_for_release: "Approved for Release",
  released: "Released",
  closed: "Closed",
  blocked: "Stuck",
  rejected: "Rejected",
};
const stageIcons = [CircleCheck, Clock3, Send, FileText, Archive];
const iconMap: Record<string, LucideIcon> = {
  activity: Activity,
  archive: Archive,
  "at-sign": AtSign,
  "building-2": Building2,
  calculator: Calculator,
  calendar: Calendar,
  "circle-check": CircleCheck,
  "circle-dot": CircleDot,
  clock: Clock3,
  "file-text": FileText,
  history: History,
  "message-square": MessageSquare,
  paperclip: Paperclip,
  receipt: Receipt,
  "rotate-ccw": RotateCcw,
  send: Send,
  "shield-check": ShieldCheck,
  "square-pen": SquarePen,
  user: User,
  wallet: Wallet,
  x: X,
};

function AppIcon({ name, size = 18 }: { name: string; size?: number }) {
  const Icon = iconMap[name] || CircleDot;
  return <Icon size={size} aria-hidden="true" />;
}

function dateLabel(value: unknown) {
  const parsed = Date.parse(String(value ?? ""));
  if (!Number.isFinite(parsed)) return "—";
  return new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(parsed);
}

function activityIcon(action: string) {
  const icons: Record<string, string> = {
    REQUEST_CREATED: "file-text",
    FINANCE_APPROVED: "circle-check",
    REQUEST_REJECTED: "x",
    GM_VERIFIED: "shield-check",
    BANK_EXECUTION_RECORDED: "wallet",
    LIQUIDATION_SUBMITTED: "file-text",
    LIQUIDATION_APPROVED: "circle-check",
    COMMENT_ADDED: "message-square",
    FINANCE_APPROVAL_REVOKED: "rotate-ccw",
    GM_VERIFICATION_REVOKED: "rotate-ccw",
    REQUEST_CLOSED: "archive",
    REQUEST_ARCHIVED: "archive",
    REQUEST_FILING_STATUS_CHANGED: "file-text",
    REQUEST_DATE_CORRECTED: "clock",
    REQUEST_PERSON_ASSIGNED: "user",
  };
  return icons[action] || "activity";
}

function InfoField({
  label,
  value,
  icon,
  tone,
}: {
  label: string;
  value: unknown;
  icon: string;
  tone?: string;
}) {
  const display =
    value === null || value === undefined || value === "" ? "—" : String(value);
  return (
    <div className={"frt-reference-field " + (tone || "")}>
      <span>{label}</span>
      <strong>
        <AppIcon name={icon} />
        {display}
      </strong>
    </div>
  );
}

function DetailButton({
  label,
  action,
  requestId,
  icon,
  section,
  frtAction,
  primary,
  disabled,
  title,
}: DetailButtonProps) {
  return (
    <button
      type="button"
      className={primary ? "primary frt-reference-primary" : "secondary"}
      data-action={action}
      data-request-id={requestId || undefined}
      data-frt-section={section || undefined}
      data-frt-action={frtAction || undefined}
      disabled={disabled === true}
      title={title || undefined}
    >
      {icon && <AppIcon name={icon} />}
      {label}
    </button>
  );
}

function ApprovalCards({
  requestId,
  financeEligible,
  gmEligible,
  bankEligible,
  bankInfo,
  gmApprovalRequired = true,
  financeReleaseNote = "GM approval is not required for this request.",
}: {
  requestId: string;
  financeEligible: boolean;
  gmEligible: boolean;
  bankEligible: boolean;
  bankInfo: string;
  gmApprovalRequired?: boolean;
  financeReleaseNote?: string;
}) {
  return (
    <div data-frt-solid-approval className="tw:flex tw:flex-col tw:gap-3">
      {financeEligible && (
        <section
          className="frt-reference-card tw:rounded-lg tw:border tw:p-4"
          data-frt-approval-card
        >
          <h3 className="tw:flex tw:items-center tw:gap-2">
            <CircleCheck size={18} />
            Finance Approval Required
          </h3>
          <p>
            {gmApprovalRequired
              ? "Review and endorse this fund request to GM."
              : "Review and authorize this fund request for release."}
          </p>
          <label htmlFor="frt-finance-remarks">Approval Notes</label>
          <textarea
            id="frt-finance-remarks"
            data-frt-approval-remarks=""
            maxLength={500}
            className="tw:w-full tw:rounded-md tw:border tw:p-2"
          />
          <button
            type="button"
            data-slot="button"
            data-action="frt-finance-action"
            data-request-id={requestId}
            data-frt-action="approve"
            className="primary frt-reference-primary tw:w-full"
          >
            <CircleCheck size={16} />
            {gmApprovalRequired
              ? "Approve & Endorse to GM"
              : "Approve Fund Request"}
          </button>
        </section>
      )}
      <section
        className="frt-reference-card frt-reference-transfer tw:rounded-lg tw:border tw:p-4"
        data-frt-gm-card
      >
        <h3 className="tw:flex tw:items-center tw:gap-2">
          <Send size={18} />
          Fund Release & Transfer
        </h3>
        {gmApprovalRequired ? (
          <>
            <label htmlFor="frt-gm-remarks">GM Approval Notes</label>
            <textarea
              id="frt-gm-remarks"
              data-frt-approval-remarks=""
              maxLength={500}
              disabled={!gmEligible}
              className="tw:w-full tw:rounded-md tw:border tw:p-2"
            />
            <button
              type="button"
              data-slot="button"
              className="primary frt-reference-primary tw:w-full"
              disabled={!gmEligible}
              data-action="frt-finance-action"
              data-request-id={requestId}
              data-frt-action="transfer"
            >
              <Send size={16} />
              Approve for Release
            </button>
          </>
        ) : (
          <p className="frt-lifecycle-note" data-frt-finance-release-note>
            {financeReleaseNote}
          </p>
        )}
        <p className="frt-lifecycle-note">
          {gmApprovalRequired
            ? "GM verification is not proof of bank transfer."
            : "Finance authorization is not proof of bank transfer."}{" "}
          The liquidation deadline is calculated only from separately recorded
          bank-execution evidence.
        </p>
      </section>
      <section className="frt-reference-card tw:rounded-lg tw:border tw:p-4">
        <h4 className="tw:flex tw:items-center tw:gap-2">
          <Receipt size={18} />
          Bank execution information
        </h4>
        <p className="frt-lifecycle-note">{bankInfo}</p>
        {bankEligible && (
          <>
            <label htmlFor="frt-transfer-details">
              Transfer Confirmation Details
            </label>
            <textarea
              id="frt-transfer-details"
              rows={5}
              placeholder="Enter transfer confirmation details."
              className="tw:w-full tw:rounded-md tw:border tw:p-2"
            />
            <button
              type="button"
              data-slot="button"
              className="primary frt-reference-primary tw:w-full"
              data-action="frt-bank-record"
              data-request-id={requestId}
            >
              <Receipt size={16} />
              Confirm Fund Transfer
            </button>
          </>
        )}
      </section>
    </div>
  );
}

function DetailNavigation({
  navigate,
}: {
  navigate: (
    section: "information" | "transfer" | "activity" | "discussion",
  ) => void;
}) {
  const sections = [
    {
      id: "information" as const,
      label: "Request information",
      icon: FileText,
    },
    { id: "transfer" as const, label: "Transfer", icon: Wallet },
    { id: "activity" as const, label: "Activity", icon: Activity },
    { id: "discussion" as const, label: "Discussion", icon: MessageSquare },
  ];
  return (
    <nav
      className="frt-detail-navigation"
      data-frt-detail-solid
      data-frt-react-detail-navigation
      aria-label="Request detail sections"
    >
      {sections.map((section) => {
        const Icon = section.icon;
        return (
          <button
            type="button"
            data-slot="button"
            className="frt-ref-action"
            onClick={() => navigate(section.id)}
            key={section.id}
          >
            <Icon size={16} />
            {section.label}
          </button>
        );
      })}
    </nav>
  );
}

function DetailFrame({
  header,
  footer,
  children,
  bodyRef,
}: {
  header?: React.ReactNode;
  footer?: React.ReactNode;
  children?: React.ReactNode;
  bodyRef?: React.RefObject<HTMLDivElement | null>;
}) {
  return (
    <>
      <div className="frt-detail-backdrop" aria-hidden="true" />
      <section
        className="panel frt-request-details frt-reference-detail"
        data-frt-detail-root
        data-frt-react-detail
        role="dialog"
        aria-modal="true"
        aria-labelledby="frt-reference-title"
      >
        <div className="panel-header frt-reference-detail-head">
          <div className="frt-reference-detail-title">
            <div>
              <h2 id="frt-reference-title">Fund Request Details</h2>
              {header}
            </div>
            <button
              type="button"
              className="frt-reference-close"
              data-action="frt-finance-detail-close"
              aria-label="Close request details"
            >
              <X />
            </button>
          </div>
        </div>
        <div
          className="panel-body frt-reference-detail-body"
          tabIndex={0}
          ref={bodyRef}
        >
          {children}
        </div>
        <footer className="frt-reference-detail-footer">
          {footer}
          <DetailButton label="Close" action="frt-finance-detail-close" />
        </footer>
      </section>
    </>
  );
}

function DetailMessage({
  message,
  alert = false,
}: {
  message: string;
  alert?: boolean;
}) {
  return (
    <DetailFrame>
      <p role={alert ? "alert" : "status"}>{message}</p>
    </DetailFrame>
  );
}

function DetailContent({ result, detailResult, selectedRequestId }: Props) {
  const detail = detailResult.detail;
  const bank = detailResult.bankRelease;
  const metadata = detailResult.presentation;
  const collaboration = detailResult.collaboration || {};
  const actor = collaboration.actor || {};
  const requestId = selectedRequestId || "";
  const onBehalfOf =
    metadata?.onBehalfOf ??
    ((result.register?.requests || result.requests || []).find(
      (row: any) => row.requestId === selectedRequestId,
    )?.onBehalfOf || "");
  const approvalStage = projectFRTApprovalStage(detail, bank);
  const status =
    approvalLabels[approvalStage || ""] || "Approval stage unavailable";
  const statusValue =
    approvalStage === "released"
      ? "DONE"
      : approvalStage === "closed"
        ? "CLOSED"
        : approvalStage === "rejected"
          ? "REJECTED"
          : approvalStage === "blocked"
            ? "BLOCKED"
            : approvalStage === "pending_finance_approval"
              ? "PENDING_APPROVAL"
              : "IN_PROGRESS";
  const workflow = Array.isArray(detail.workflow) ? detail.workflow : [];
  const balance = detail.liquidationBalance;
  const balanceLabel = balance?.remainingAmount?.startsWith("-")
    ? "Excess"
    : balance?.remainingAmount === "0.00"
      ? "Balanced"
      : "To Return";
  const balanceValue = String(balance?.remainingAmount || "").replace(/^-/, "");
  const balanceTone =
    balance?.remainingAmount === "0.00" ? "is-green" : "is-orange";
  const gmApprovalRequired = detail.gmApprovalRequired !== false;
  const financeEligible =
    approvalStage === "pending_finance_approval" &&
    workflow.some(
      (item: any) => item.code === "approve" && item.candidate === true,
    );
  const gmEligible = workflow.some(
    (item: any) => item.code === "transfer" && item.candidate === true,
  );
  const bankEligible =
    !!bank &&
    bank.recorded === false &&
    bank.eligible === true &&
    ["FINANCE_MANAGER", "FINANCE_APPROVER"].includes(result.role);
  const financeReleaseNote = [
    "approved_for_release",
    "released",
    "closed",
  ].includes(approvalStage || "")
    ? "Release authorized by Finance. GM approval is not required."
    : "GM approval is not required for this request.";
  const bankInfo = (() => {
    if (!bank?.recorded) {
      return (
        detailResult.bankReleaseError ||
        "No recorded bank execution; liquidation due date unavailable."
      );
    }
    return (
      describeFRTBankExecution(bank) +
      " · Bank-executed: " +
      bank.executedAt +
      " · Due (72h): " +
      bank.deadlineAt +
      (bank.confirmationDetails != null
        ? " · Transfer details: " + bank.confirmationDetails
        : " · Bank: " + (bank.bankName || "—")) +
      " · Recorded evidence, not independently bank-verified."
    );
  })();
  const stages = projectFRTWorkflowProgress(detail) || [];
  const audit = collaboration.audit;
  const auditEvents = Array.isArray(audit?.events) ? audit.events : [];
  const requestMap = new Map<string, any>(
    (Array.isArray(audit?.requests) ? audit.requests : []).map(
      (request: any) => [request.requestId, request] as [string, any],
    ),
  );
  const comments = Array.isArray(collaboration.comments)
    ? collaboration.comments
    : [];
  const canAttach = Number.isSafeInteger(result.attachmentCounts?.[requestId]);
  const liquidationPanel = frtLiquidationPanel(detail, bank);
  const footerHasAudit = auditEvents.length > 0;
  const body = useRef<HTMLDivElement>(null);

  const navigate = (
    section: "information" | "transfer" | "activity" | "discussion",
  ) => {
    const target = body.current?.querySelector<HTMLElement>(
      '[data-frt-detail-section="' + section + '"]',
    );
    if (!target || !body.current) return;
    body.current.scrollTop +=
      target.getBoundingClientRect().top -
      body.current.getBoundingClientRect().top -
      8;
    const heading = target.querySelector("h3");
    if (heading instanceof HTMLElement) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  };

  return (
    <DetailFrame
      bodyRef={body}
      header={
        <>
          <span
            className={"frt-reference-status is-" + statusTone(statusValue)}
            data-frt-approval-stage={approvalStage || "unknown"}
          >
            {status}
          </span>
          <p className="frt-reference-detail-subtitle">{detail.title}</p>
          <p className="frt-detail-context">
            {detailResult.companyCode || result.companyCode} ·{" "}
            {detail.voucher || "—"}
          </p>
        </>
      }
      footer={
        <DetailButton
          label="Export Audit Trail"
          action="frt-detail-audit-export"
          requestId={requestId}
          icon="file-text"
          disabled={!footerHasAudit}
          title={
            footerHasAudit
              ? "Export the displayed request audit events"
              : undefined
          }
        />
      }
    >
      <div className="frt-detail-overview">
        <h3>Request progress</h3>
        {stages.length > 0 && (
          <section
            className="frt-lifecycle frt-reference-lifecycle"
            aria-label="Signed fund request lifecycle"
          >
            <ol>
              {stages.map((stage: any, index: number) => {
                const active = stages.some(
                  (item: any) => item.state === "stopped",
                )
                  ? -1
                  : stages.findIndex((item: any) =>
                      ["pending", "in-progress", "attention"].includes(
                        item.state,
                      ),
                    );
                const StageIcon = stageIcons[index] || CircleDot;
                return (
                  <li
                    className={
                      "frt-lifecycle-" +
                      stage.state +
                      (index === active ? " is-current" : "")
                    }
                    title={stage.title + ": " + stage.detail}
                    aria-current={index === active ? "step" : undefined}
                    key={stage.code || stage.title}
                  >
                    <span className="frt-reference-step-icon">
                      <StageIcon />
                    </span>
                    <strong>{stage.title}</strong>
                  </li>
                );
              })}
            </ol>
          </section>
        )}
        {!!metadata?.categories?.length && (
          <div className="frt-reference-categories">
            {metadata.categories.map((category: string) => (
              <span key={category}>{category}</span>
            ))}
          </div>
        )}
      </div>

      <DetailNavigation navigate={navigate} />

      <div className="frt-detail-grid">
        <div className="frt-detail-column">
          <div data-frt-detail-section="information">
            <section className="frt-reference-card">
              <header className="frt-reference-card-head">
                <span className="frt-reference-card-icon">
                  <FileText />
                </span>
                <div>
                  <h3>Fund Request Information</h3>
                  <p>Complete request details and metadata</p>
                </div>
              </header>
              <div className="frt-reference-card-body">
                <div className="frt-reference-info-grid">
                  <InfoField
                    label="Requestor"
                    value={metadata?.requestor || "Unresolved requestor"}
                    icon="user"
                    tone="is-blue"
                  />
                  {onBehalfOf && (
                    <InfoField
                      label="On Behalf Of"
                      value={onBehalfOf}
                      icon="user"
                    />
                  )}
                  <InfoField
                    label="Date Needed"
                    value={detail.dateNeeded}
                    icon="calendar"
                    tone="is-purple"
                  />
                  <InfoField
                    label="Fund Source Account"
                    value={metadata?.fundSource}
                    icon="building-2"
                    tone="is-green is-wide"
                  />
                  <InfoField
                    label="Voucher"
                    value={detail.voucher}
                    icon="file-text"
                  />
                  <InfoField
                    label="Liquidation status"
                    value={friendlyStatus(detail.liquidationStatus)}
                    icon="receipt"
                  />
                  {balance && (
                    <>
                      <InfoField
                        label="Original request"
                        value={"₱" + balance.requestedAmount}
                        icon="wallet"
                      />
                      <InfoField
                        label="Cumulative submitted"
                        value={"₱" + balance.cumulativeSpentAmount}
                        icon="receipt"
                      />
                      <InfoField
                        label={balanceLabel}
                        value={"₱" + balanceValue}
                        icon="calculator"
                        tone={balanceTone}
                      />
                      <InfoField
                        label="Submission history"
                        value={String(balance.submissionCount)}
                        icon="history"
                      />
                    </>
                  )}
                </div>
                {!metadata && (
                  <p className="frt-lifecycle-note">
                    Requestor, fund source and expense categories are
                    unavailable from the signed voucher projection.
                  </p>
                )}
                {editRoles.has(result.role) && (
                  <div className="frt-reference-controls">
                    <DetailButton
                      label="Edit date"
                      action="frt-date-edit"
                      requestId={requestId}
                      icon="calendar"
                    />
                    <DetailButton
                      label="Correct payee"
                      action="frt-payee-correct"
                      requestId={requestId}
                      icon="square-pen"
                      disabled={detail.status !== "PENDING_APPROVAL"}
                    />
                    <DetailButton
                      label="Assign person"
                      action="frt-person-edit"
                      requestId={requestId}
                      icon="user"
                    />
                  </div>
                )}
              </div>
            </section>
            {liquidationPanel && (
              <section className={"frt-reference-card frt-inline-liquidation-card"+(liquidationPanel.overdue?" is-overdue":"")}>
                <div className="frt-inline-liquidation-notice">
                  <Receipt size={22} aria-hidden="true"/>
                  <div><h3>{liquidationPanel.title}</h3><p>{liquidationPanel.message}</p>
                  {liquidationPanel.days!==null&&<small>Days since transfer: {liquidationPanel.days} / 3</small>}</div>
                </div>
                <div className="frt-inline-liquidation-entry">
                  <div><h4>Complete Liquidation</h4><p>Record expenses and supporting receipts for Finance review.</p></div>
                  <DetailButton label="Submit Liquidation" action="frt-liquidation-open" requestId={requestId} icon="receipt" primary/>
                </div>
                <div data-frt-inline-liquidation-host data-request-id={requestId} hidden/>
              </section>
            )}
          </div>

          <div data-frt-detail-section="transfer">
            <div
              data-frt-approval-island
              data-gm-approval-required={String(gmApprovalRequired)}
              data-request-id={requestId}
            >
              <ApprovalCards
                requestId={requestId}
                financeEligible={financeEligible}
                gmEligible={gmEligible}
                bankEligible={bankEligible}
                bankInfo={bankInfo}
                gmApprovalRequired={gmApprovalRequired}
                financeReleaseNote={financeReleaseNote}
              />
            </div>
            <details className="frt-reference-workflow">
              <summary>Other financial workflow actions</summary>
              <p className="muted">
                Financial workflow contract: informational role-and-state
                assessment only. The server determines whether execution is
                permitted.
              </p>
              <div className="table-scroll">
                <table className="board-table">
                  <thead>
                    <tr>
                      <th>Existing backend action</th>
                      <th>Role and request state</th>
                      <th>Execution authority</th>
                    </tr>
                  </thead>
                  <tbody>
                    {workflow.map((item: any) => (
                      <tr key={item.code}>
                        <td>{item.label}</td>
                        <td>
                          {item.candidate
                            ? "Candidate — requires server authorization"
                            : "Not eligible by role/state"}
                        </td>
                        <td>
                          {item.candidate &&
                          frtActionSpec(item.code) &&
                          requestId ? (
                            item.code === "transfer" ? (
                              "Use Fund Release & Transfer above"
                            ) : (
                              <button
                                type="button"
                                className="secondary"
                                data-action="frt-finance-action"
                                data-request-id={requestId}
                                data-frt-action={item.code}
                              >
                                Review {item.label}
                              </button>
                            )
                          ) : (
                            "Unavailable for this request"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
            <div className="frt-request-detail-actions frt-reference-controls">
              <DetailButton
                label="Comments & Updates"
                action="frt-ui-dialog"
                requestId={requestId}
                icon="message-square"
                section="discussion"
              />
              <DetailButton
                label="Disbursement Voucher"
                action="frt-voucher-open"
                requestId={requestId}
                icon="file-text"
              />

            </div>
          </div>
        </div>

        <div className="frt-detail-column">
          <div data-frt-detail-section="activity">
            <section className="frt-reference-card frt-reference-activity">
              <h3>Activity Timeline</h3>
              <div data-frt-detail-audit>
                {!audit ? (
                  <p className="frt-collab-empty">
                    Activity history unavailable. Reopen the request or open
                    Activity Log to retry.
                  </p>
                ) : auditEvents.length === 0 ? (
                  <p className="frt-collab-empty">
                    No persisted activity events match these filters.
                  </p>
                ) : (
                  <ol className="frt-collab-events frt-collab-timeline">
                    {auditEvents.map((event: any) => {
                      const request = requestMap.get(event.requestId);
                      const details = frtAuditDetailEntries(event.details);
                      return (
                        <li
                          className="frt-collab-event"
                          data-frt-activity-event
                          key={event.id || event.createdAt + event.action}
                        >
                          <span className="frt-collab-event-icon">
                            <AppIcon name={activityIcon(event.action)} />
                          </span>
                          <div className="frt-collab-event-body">
                            <div className="frt-collab-event-head">
                              <div className="frt-collab-event-heading">
                                <strong>{frtEventLabel(event.action)}</strong>
                                <span className="frt-collab-event-code">
                                  {event.action}
                                </span>
                              </div>
                              <time dateTime={event.createdAt}>
                                {dateLabel(event.createdAt)}
                              </time>
                            </div>
                            <p className="frt-collab-event-reference">
                              {request?.voucher || ""}
                              {request ? " · " : ""}
                              {request?.title || event.requestId}
                            </p>
                            <div className="frt-collab-event-actor">
                              <User />
                              <span>
                                Actor: {frtActorLabel(event.userId, actor, event.userName)}
                              </span>
                            </div>
                            {details.length > 0 && (
                              <dl>
                                {details.map((entry: any) => (
                                  <div key={entry.label}>
                                    <dt>{entry.label}</dt>
                                    <dd>{entry.value}</dd>
                                  </div>
                                ))}
                              </dl>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
                {audit?.hasMore && (
                  <p className="frt-lifecycle-note">
                    Showing the latest {auditEvents.length} events. Open
                    Activity Log for additional pages.
                  </p>
                )}
              </div>
              <DetailButton
                label="Open Activity Log"
                action="frt-ui-dialog"
                requestId={requestId}
                icon="activity"
                section="activity"
              />
            </section>
          </div>

          <div data-frt-detail-section="discussion">
            <section
              className="frt-reference-card frt-reference-comments"
              aria-label="Request discussion"
            >
              <div data-frt-detail-comments>
                {!Array.isArray(collaboration.comments) ? (
                  <p className="frt-collab-empty">
                    Discussion unavailable. Open Comments &amp; Updates to
                    retry.
                  </p>
                ) : comments.length > 0 ? (
                  <ol className="frt-collab-thread">
                    {comments.map((comment: any) => (
                      <li
                        className="frt-collab-comment"
                        key={comment.id || comment.createdAt}
                      >
                        <header>
                          <strong>
                            {frtActorLabel(comment.userId, actor, comment.userName)}
                          </strong>
                          <time dateTime={comment.createdAt}>
                            {dateLabel(comment.createdAt)}
                          </time>
                        </header>
                        <p>{comment.body}</p>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <div className="frt-collab-empty">
                    No comments yet. Start the discussion for this request.
                  </div>
                )}
              </div>
            </section>
            <section className="frt-reference-card">
              <header className="frt-reference-card-head">
                <span className="frt-reference-card-icon">
                  <MessageSquare />
                </span>
                <div>
                  <h3>Add Comment</h3>
                  <p>Discuss this fund request with your team</p>
                </div>
              </header>
              <div className="frt-reference-card-body">
                <form data-frt-detail-comment data-request-id={requestId}>
                  <label className="sr-only" htmlFor="frt-detail-comment-body">
                    Add comment
                  </label>
                  <textarea
                    id="frt-detail-comment-body"
                    name="body"
                    maxLength={4000}
                    required
                    placeholder="Type your comment here..."
                  />
                  <div className="frt-reference-controls">
                    <button
                      type="button"
                      className="secondary"
                      data-frt-mention-toggle
                      title="Insert a workspace member name in the comment"
                    >
                      <AtSign />
                      Mention User
                    </button>
                    <DetailButton
                      label="Attach Files"
                      action="frt-ui-dialog"
                      requestId={requestId}
                      icon="paperclip"
                      section="attachment-upload"
                      disabled={!canAttach}
                    />
                  </div>
                  <div data-frt-mention-options hidden />
                  <p
                    className="frt-collab-status"
                    data-frt-detail-comment-status
                    role="status"
                    aria-live="polite"
                  />
                  <button
                    type="submit"
                    className="primary frt-reference-primary"
                    disabled
                  >
                    <Send />
                    Post Comment
                  </button>
                </form>
              </div>
            </section>
          </div>
        </div>
      </div>
    </DetailFrame>
  );
}

export function FundTrackerReactDetail({
  result,
  detailResult,
  detailBusy,
  selectedRequestId,
}: Props) {
  if (!detailBusy && !detailResult) return null;
  if (detailBusy) {
    return <DetailMessage message="Retrieving signed FRT request details…" />;
  }
  if (detailResult?.status !== "PASS" || !detailResult?.detail) {
    const reason = /^[A-Z0-9_]{1,70}$/.test(detailResult?.reason || "")
      ? detailResult.reason
      : "FRT_DETAIL_NOT_VERIFIED";
    return (
      <DetailMessage
        message={
          "Request details unavailable: " +
          reason +
          ". No request was modified."
        }
        alert
      />
    );
  }
  return (
    <DetailContent
      result={result}
      detailResult={detailResult}
      selectedRequestId={selectedRequestId}
    />
  );
}
