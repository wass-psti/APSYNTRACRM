import { For, Show } from "solid-js";
import { friendlyStatus, statusTone } from "../../registry-model.js";
import { projectFRTApprovalStage } from "../../approval-stage.js";
import { projectFRTWorkflowProgress } from "../../../../frt-workflow-progress.js";
import { frtActionSpec } from "../../../../frt-board-domain-actions.js";
import { describeFRTBankExecution } from "../../../../frt-bank-execution.js";
import { frtLiquidationPanel } from "../../../../frt-inline-liquidation.js";
import {
  frtActorLabel,
  frtEventLabel,
  frtAuditDetailEntries,
} from "../../../../frt-collaboration.js";
import { FundTrackerApprovalCards } from "./FundTrackerApprovalCards";
import { FundTrackerDetailNavigation } from "./FundTrackerDetailNavigation";
import { FundTrackerIcon } from "./FundTrackerIcon";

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
const stageIcons = ["circle-check", "clock", "send", "file-text", "archive"];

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
function InfoField(props: {
  label: string;
  value: unknown;
  icon: string;
  tone?: string;
}) {
  return (
    <div class={"frt-reference-field " + (props.tone || "")}>
      <span>{props.label}</span>
      <strong>
        <FundTrackerIcon name={props.icon} />
        {props.value === null || props.value === undefined || props.value === ""
          ? "—"
          : String(props.value)}
      </strong>
    </div>
  );
}
function DetailButton(props: DetailButtonProps) {
  return (
    <button
      type="button"
      class={props.primary ? "primary frt-reference-primary" : "secondary"}
      data-action={props.action}
      data-request-id={props.requestId || undefined}
      data-frt-section={props.section || undefined}
      data-frt-action={props.frtAction || undefined}
      disabled={props.disabled === true}
      title={props.title || undefined}
    >
      <Show when={props.icon}>
        <FundTrackerIcon name={props.icon || "circle-dot"} />
      </Show>
      {props.label}
    </button>
  );
}
function DetailFrame(props: any) {
  return (
    <>
      <div class="frt-detail-backdrop" aria-hidden="true" />
      <section
        class="panel frt-request-details frt-reference-detail"
        data-frt-detail-root
        role="dialog"
        aria-modal="true"
        aria-labelledby="frt-reference-title"
      >
        <div class="panel-header frt-reference-detail-head">
          <div class="frt-reference-detail-title">
            <div>
              <h2 id="frt-reference-title">Fund Request Details</h2>
              {props.header}
            </div>
            <button
              type="button"
              class="frt-reference-close"
              data-action="frt-finance-detail-close"
              aria-label="Close request details"
            >
              <FundTrackerIcon name="x" />
            </button>
          </div>
        </div>
        <div
          class="panel-body frt-reference-detail-body"
          tabindex="0"
          ref={props.bodyRef}
        >
          {props.children}
        </div>
        <footer class="frt-reference-detail-footer">
          {props.footer}
          <DetailButton label="Close" action="frt-finance-detail-close" />
        </footer>
      </section>
    </>
  );
}
function DetailMessage(props: { message: string; alert?: boolean }) {
  return (
    <DetailFrame>
      <p role={props.alert ? "alert" : "status"}>{props.message}</p>
    </DetailFrame>
  );
}

function DetailContent(props: Props) {
  const detail = () => props.detailResult.detail;
  const bank = () => props.detailResult.bankRelease;
  const metadata = () => props.detailResult.presentation;
  const collaboration = () => props.detailResult.collaboration || {};
  const actor = () => collaboration().actor || {};
  const requestId = () => props.selectedRequestId || "";
  const onBehalfOf = () =>
    metadata()?.onBehalfOf ??
    ((props.result.register?.requests || props.result.requests || []).find(
      (row: any) => row.requestId === props.selectedRequestId,
    )?.onBehalfOf || "");
  const approvalStage = () => projectFRTApprovalStage(detail(), bank());
  const status = () =>
    approvalLabels[approvalStage() || ""] || "Approval stage unavailable";
  const statusValue = () => {
    const stage = approvalStage();
    if (stage === "released") return "DONE";
    if (stage === "closed") return "CLOSED";
    if (stage === "rejected") return "REJECTED";
    if (stage === "blocked") return "BLOCKED";
    if (stage === "pending_finance_approval") return "PENDING_APPROVAL";
    return "IN_PROGRESS";
  };
  const workflow = () =>
    Array.isArray(detail().workflow) ? detail().workflow : [];
  const balance = () => detail().liquidationBalance;
  const balanceLabel = () =>
    balance()?.remainingAmount?.startsWith("-")
      ? "Excess"
      : balance()?.remainingAmount === "0.00"
        ? "Balanced"
        : "To Return";
  const balanceValue = () =>
    String(balance()?.remainingAmount || "").replace(/^-/, "");
  const balanceTone = () =>
    balance()?.remainingAmount === "0.00" ? "is-green" : "is-orange";
  const gmApprovalRequired = () => detail().gmApprovalRequired !== false;
  const financeEligible = () =>
    approvalStage() === "pending_finance_approval" &&
    workflow().some(
      (item: any) => item.code === "approve" && item.candidate === true,
    );
  const gmEligible = () =>
    workflow().some(
      (item: any) => item.code === "transfer" && item.candidate === true,
    );
  const bankEligible = () =>
    !!bank() &&
    bank().recorded === false &&
    bank().eligible === true &&
    ["FINANCE_MANAGER", "FINANCE_APPROVER"].includes(props.result.role);
  const financeReleaseNote = () =>
    ["approved_for_release", "released", "closed"].includes(
      approvalStage() || "",
    )
      ? "Release authorized by Finance. GM approval is not required."
      : "GM approval is not required for this request.";
  const bankInfo = () => {
    const current = bank();
    if (!current?.recorded)
      return (
        props.detailResult.bankReleaseError ||
        "No recorded bank execution; liquidation due date unavailable."
      );
    return (
      describeFRTBankExecution(current) +
      " · Bank-executed: " +
      current.executedAt +
      " · Due (72h): " +
      current.deadlineAt +
      (current.confirmationDetails != null
        ? " · Transfer details: " + current.confirmationDetails
        : " · Bank: " + (current.bankName || "—")) +
      " · Recorded evidence, not independently bank-verified."
    );
  };
  const stages = () => projectFRTWorkflowProgress(detail()) || [];
  const audit = () => collaboration().audit;
  const auditEvents = () =>
    Array.isArray(audit()?.events) ? audit().events : [];
  const requestMap = () =>
    new Map<string, any>(
      (Array.isArray(audit()?.requests) ? audit().requests : []).map(
        (request: any) => [request.requestId, request] as [string, any],
      ),
    );
  const comments = () =>
    Array.isArray(collaboration().comments) ? collaboration().comments : [];
  const canAttach = () =>
    Number.isSafeInteger(props.result.attachmentCounts?.[requestId()]);
  const liquidationPanel = () => frtLiquidationPanel(detail(), bank());
  const footerHasAudit = () => auditEvents().length > 0;
  let body: HTMLDivElement | undefined;
  const navigate = (
    section: "information" | "transfer" | "activity" | "discussion",
  ) => {
    const target = body?.querySelector<HTMLElement>(
      '[data-frt-detail-section="' + section + '"]',
    );
    if (!target || !body) return;
    body.scrollTop +=
      target.getBoundingClientRect().top - body.getBoundingClientRect().top - 8;
    const heading = target.querySelector("h3");
    if (heading instanceof HTMLElement) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  };

  return (
    <DetailFrame
      bodyRef={(element: HTMLDivElement) => {
        body = element;
      }}
      header={
        <>
          <span
            class={"frt-reference-status is-" + statusTone(statusValue())}
            data-frt-approval-stage={approvalStage() || "unknown"}
          >
            {status()}
          </span>
          <p class="frt-reference-detail-subtitle">{detail().title}</p>
          <p class="frt-detail-context">
            {props.detailResult.companyCode || props.result.companyCode} ·{" "}
            {detail().voucher || "—"}
          </p>
        </>
      }
      footer={
        <DetailButton
          label="Export Audit Trail"
          action="frt-detail-audit-export"
          requestId={requestId()}
          icon="file-text"
          disabled={!footerHasAudit()}
          title={
            footerHasAudit()
              ? "Export the displayed request audit events"
              : undefined
          }
        />
      }
    >
      <div class="frt-detail-overview">
        <h3>Request progress</h3>
        <Show when={stages().length > 0}>
          <section
            class="frt-lifecycle frt-reference-lifecycle"
            aria-label="Signed fund request lifecycle"
          >
            <ol>
              <For each={stages()}>
                {(stage, index) => {
                  const active = () =>
                    stages().some((item: any) => item.state === "stopped")
                      ? -1
                      : stages().findIndex((item: any) =>
                          ["pending", "in-progress", "attention"].includes(
                            item.state,
                          ),
                        );
                  return (
                    <li
                      class={
                        "frt-lifecycle-" +
                        stage.state +
                        (index() === active() ? " is-current" : "")
                      }
                      title={stage.title + ": " + stage.detail}
                      aria-current={index() === active() ? "step" : undefined}
                    >
                      <span class="frt-reference-step-icon">
                        <FundTrackerIcon
                          name={stageIcons[index()] || "circle-dot"}
                        />
                      </span>
                      <strong>{stage.title}</strong>
                    </li>
                  );
                }}
              </For>
            </ol>
          </section>
        </Show>
        <Show when={metadata()?.categories?.length}>
          <div class="frt-reference-categories">
            <For each={metadata().categories}>
              {(category: string) => <span>{category}</span>}
            </For>
          </div>
        </Show>
      </div>

      <FundTrackerDetailNavigation navigate={navigate} />

      <div class="frt-detail-grid">
        <div class="frt-detail-column">
          <div data-frt-detail-section="information">
            <section class="frt-reference-card">
              <header class="frt-reference-card-head">
                <span class="frt-reference-card-icon">
                  <FundTrackerIcon name="file-text" />
                </span>
                <div>
                  <h3>Fund Request Information</h3>
                  <p>Complete request details and metadata</p>
                </div>
              </header>
              <div class="frt-reference-card-body">
                <div class="frt-reference-info-grid">
                  <InfoField
                    label="Requestor"
                    value={metadata()?.requestor || "Unresolved requestor"}
                    icon="user"
                    tone="is-blue"
                  />
                  <Show when={onBehalfOf()}>
                    <InfoField
                      label="On Behalf Of"
                      value={onBehalfOf()}
                      icon="user"
                    />
                  </Show>
                  <InfoField
                    label="Date Needed"
                    value={detail().dateNeeded}
                    icon="calendar"
                    tone="is-purple"
                  />
                  <InfoField
                    label="Fund Source Account"
                    value={metadata()?.fundSource}
                    icon="building-2"
                    tone="is-green is-wide"
                  />
                  <InfoField
                    label="Voucher"
                    value={detail().voucher}
                    icon="file-text"
                  />
                  <InfoField
                    label="Liquidation status"
                    value={friendlyStatus(detail().liquidationStatus)}
                    icon="receipt"
                  />
                  <Show when={balance()}>
                    <InfoField
                      label="Original request"
                      value={"₱" + balance().requestedAmount}
                      icon="wallet"
                    />
                    <InfoField
                      label="Cumulative submitted"
                      value={"₱" + balance().cumulativeSpentAmount}
                      icon="receipt"
                    />
                    <InfoField
                      label={balanceLabel()}
                      value={"₱" + balanceValue()}
                      icon="calculator"
                      tone={balanceTone()}
                    />
                    <InfoField
                      label="Submission history"
                      value={String(balance().submissionCount)}
                      icon="history"
                    />
                  </Show>
                </div>
                <Show when={!metadata()}>
                  <p class="frt-lifecycle-note">
                    Requestor, fund source and expense categories are
                    unavailable from the signed voucher projection.
                  </p>
                </Show>
                <Show when={editRoles.has(props.result.role)}>
                  <div class="frt-reference-controls">
                    <DetailButton
                      label="Edit date"
                      action="frt-date-edit"
                      requestId={requestId()}
                      icon="calendar"
                    />
                    <DetailButton
                      label="Correct payee"
                      action="frt-payee-correct"
                      requestId={requestId()}
                      icon="square-pen"
                      disabled={detail().status !== "PENDING_APPROVAL"}
                    />
                    <DetailButton
                      label="Assign person"
                      action="frt-person-edit"
                      requestId={requestId()}
                      icon="user"
                    />
                  </div>
                </Show>
              </div>
            </section>
            <Show when={liquidationPanel()}>{panel=>(
              <section class={"frt-reference-card frt-inline-liquidation-card"+(panel().overdue?" is-overdue":"")}>
                <div class="frt-inline-liquidation-notice"><FundTrackerIcon name="receipt"/><div><h3>{panel().title}</h3><p>{panel().message}</p>
                <Show when={panel().days!==null}><small>Days since transfer: {panel().days} / 3</small></Show></div></div>
                <div class="frt-inline-liquidation-entry"><div><h4>Complete Liquidation</h4><p>Record expenses and supporting receipts for Finance review.</p></div>
                <DetailButton label="Submit Liquidation" action="frt-liquidation-open" requestId={requestId()} icon="receipt" primary/></div>
                <div data-frt-inline-liquidation-host data-request-id={requestId()} hidden/>
              </section>
            )}</Show>
          </div>

          <div data-frt-detail-section="transfer">
            <div
              data-frt-approval-island
              data-gm-approval-required={String(gmApprovalRequired())}
              data-request-id={requestId()}
            >
              <FundTrackerApprovalCards
                requestId={requestId()}
                financeEligible={financeEligible()}
                gmEligible={gmEligible()}
                bankEligible={bankEligible()}
                bankInfo={bankInfo()}
                gmApprovalRequired={gmApprovalRequired()}
                financeReleaseNote={financeReleaseNote()}
              />
            </div>
            <details class="frt-reference-workflow">
              <summary>Other financial workflow actions</summary>
              <p class="muted">
                Financial workflow contract: informational role-and-state
                assessment only. The server determines whether execution is
                permitted.
              </p>
              <div class="table-scroll">
                <table class="board-table">
                  <thead>
                    <tr>
                      <th>Existing backend action</th>
                      <th>Role and request state</th>
                      <th>Execution authority</th>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={workflow()}>
                      {(item: any) => (
                        <tr>
                          <td>{item.label}</td>
                          <td>
                            {item.candidate
                              ? "Candidate — requires server authorization"
                              : "Not eligible by role/state"}
                          </td>
                          <td>
                            <Show
                              when={
                                item.candidate &&
                                !!frtActionSpec(item.code) &&
                                !!requestId()
                              }
                              fallback="Unavailable for this request"
                            >
                              <Show
                                when={item.code === "transfer"}
                                fallback={
                                  <button
                                    type="button"
                                    class="secondary"
                                    data-action="frt-finance-action"
                                    data-request-id={requestId()}
                                    data-frt-action={item.code}
                                  >
                                    Review {item.label}
                                  </button>
                                }
                              >
                                Use Fund Release & Transfer above
                              </Show>
                            </Show>
                          </td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
              </div>
            </details>
            <div class="frt-request-detail-actions frt-reference-controls">
              <DetailButton
                label="Comments & Updates"
                action="frt-ui-dialog"
                requestId={requestId()}
                icon="message-square"
                section="discussion"
              />
              <DetailButton
                label="Disbursement Voucher"
                action="frt-voucher-open"
                requestId={requestId()}
                icon="file-text"
              />

            </div>
          </div>
        </div>

        <div class="frt-detail-column">
          <div data-frt-detail-section="activity">
            <section class="frt-reference-card frt-reference-activity">
              <h3>Activity Timeline</h3>
              <div data-frt-detail-audit>
                <Show
                  when={audit()}
                  fallback={
                    <p class="frt-collab-empty">
                      Activity history unavailable. Reopen the request or open
                      Activity Log to retry.
                    </p>
                  }
                >
                  <Show
                    when={auditEvents().length > 0}
                    fallback={
                      <p class="frt-collab-empty">
                        No persisted activity events match these filters.
                      </p>
                    }
                  >
                    <ol class="frt-collab-events frt-collab-timeline">
                      <For each={auditEvents()}>
                        {(event: any) => {
                          const request = () =>
                            requestMap().get(event.requestId);
                          const details = () =>
                            frtAuditDetailEntries(event.details);
                          return (
                            <li
                              class="frt-collab-event"
                              data-frt-activity-event
                            >
                              <span class="frt-collab-event-icon">
                                <FundTrackerIcon
                                  name={activityIcon(event.action)}
                                />
                              </span>
                              <div class="frt-collab-event-body">
                                <div class="frt-collab-event-head">
                                  <div class="frt-collab-event-heading">
                                    <strong>
                                      {frtEventLabel(event.action)}
                                    </strong>
                                    <span class="frt-collab-event-code">
                                      {event.action}
                                    </span>
                                  </div>
                                  <time datetime={event.createdAt}>
                                    {dateLabel(event.createdAt)}
                                  </time>
                                </div>
                                <p class="frt-collab-event-reference">
                                  {request()?.voucher || ""}
                                  {request() ? " · " : ""}
                                  {request()?.title || event.requestId}
                                </p>
                                <div class="frt-collab-event-actor">
                                  <FundTrackerIcon name="user" />
                                  <span>
                                    Actor:{" "}
                                    {frtActorLabel(event.userId, actor(), event.userName)}
                                  </span>
                                </div>
                                <Show when={details().length > 0}>
                                  <dl>
                                    <For each={details()}>
                                      {(entry: any) => (
                                        <div>
                                          <dt>{entry.label}</dt>
                                          <dd>{entry.value}</dd>
                                        </div>
                                      )}
                                    </For>
                                  </dl>
                                </Show>
                              </div>
                            </li>
                          );
                        }}
                      </For>
                    </ol>
                  </Show>
                  <Show when={audit()?.hasMore}>
                    <p class="frt-lifecycle-note">
                      Showing the latest {auditEvents().length} events. Open
                      Activity Log for additional pages.
                    </p>
                  </Show>
                </Show>
              </div>
              <DetailButton
                label="Open Activity Log"
                action="frt-ui-dialog"
                requestId={requestId()}
                icon="activity"
                section="activity"
              />
            </section>
          </div>

          <div data-frt-detail-section="discussion">
            <section
              class="frt-reference-card frt-reference-comments"
              aria-label="Request discussion"
            >
              <div data-frt-detail-comments>
                <Show
                  when={Array.isArray(collaboration().comments)}
                  fallback={
                    <p class="frt-collab-empty">
                      Discussion unavailable. Open Comments &amp; Updates to
                      retry.
                    </p>
                  }
                >
                  <Show
                    when={comments().length > 0}
                    fallback={
                      <div class="frt-collab-empty">
                        No comments yet. Start the discussion for this request.
                      </div>
                    }
                  >
                    <ol class="frt-collab-thread">
                      <For each={comments()}>
                        {(comment: any) => (
                          <li class="frt-collab-comment">
                            <header>
                              <strong>
                                {frtActorLabel(comment.userId, actor(), comment.userName)}
                              </strong>
                              <time datetime={comment.createdAt}>
                                {dateLabel(comment.createdAt)}
                              </time>
                            </header>
                            <p>{comment.body}</p>
                          </li>
                        )}
                      </For>
                    </ol>
                  </Show>
                </Show>
              </div>
            </section>
            <section class="frt-reference-card">
              <header class="frt-reference-card-head">
                <span class="frt-reference-card-icon">
                  <FundTrackerIcon name="message-square" />
                </span>
                <div>
                  <h3>Add Comment</h3>
                  <p>Discuss this fund request with your team</p>
                </div>
              </header>
              <div class="frt-reference-card-body">
                <form data-frt-detail-comment data-request-id={requestId()}>
                  <label class="sr-only" for="frt-detail-comment-body">
                    Add comment
                  </label>
                  <textarea
                    id="frt-detail-comment-body"
                    name="body"
                    maxLength={4000}
                    required
                    placeholder="Type your comment here..."
                  />
                  <div class="frt-reference-controls">
                    <button
                      type="button"
                      class="secondary"
                      data-frt-mention-toggle
                      title="Insert a workspace member name in the comment"
                    >
                      <FundTrackerIcon name="at-sign" />
                      Mention User
                    </button>
                    <DetailButton
                      label="Attach Files"
                      action="frt-ui-dialog"
                      requestId={requestId()}
                      icon="paperclip"
                      section="attachment-upload"
                      disabled={!canAttach()}
                    />
                  </div>
                  <div data-frt-mention-options hidden />
                  <p
                    class="frt-collab-status"
                    data-frt-detail-comment-status
                    role="status"
                    aria-live="polite"
                  />
                  <button
                    type="submit"
                    class="primary frt-reference-primary"
                    disabled
                  >
                    <FundTrackerIcon name="send" />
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

export function FundTrackerDetailFallback(props: Props) {
  return (
    <Show when={props.detailBusy || props.detailResult}>
      <Show
        when={props.detailBusy}
        fallback={
          <Show
            when={
              props.detailResult?.status === "PASS" &&
              props.detailResult?.detail
            }
            fallback={
              <DetailMessage
                message={
                  "Request details unavailable: " +
                  (/^[A-Z0-9_]{1,70}$/.test(props.detailResult?.reason || "")
                    ? props.detailResult.reason
                    : "FRT_DETAIL_NOT_VERIFIED") +
                  ". No request was modified."
                }
                alert
              />
            }
          >
            <DetailContent
              result={props.result}
              detailResult={props.detailResult}
              selectedRequestId={props.selectedRequestId}
            />
          </Show>
        }
      >
        <DetailMessage message="Retrieving signed FRT request details…" />
      </Show>
    </Show>
  );
}
