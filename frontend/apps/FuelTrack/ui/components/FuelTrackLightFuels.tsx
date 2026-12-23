import { useMemo, useState } from "react";
import { Input } from "../../../../react/ui/Input";
import { FuelTrackIcon } from "./FuelTrackIcon";
import { cn } from "../../../../react/ui/utils";
import { Button } from "../../../../react/ui/Button";
import { FuelTrackAvatar } from "./FuelTrackAvatar";
import { Card, Chips, Empty, MetaCount, PageHead, Pill, StatStrip, TypeTag, countFormat, formatDateTime, hoursSince, timeAgo } from "./FuelTrackKit";
import type { FuelTrackApprovalModel, FuelTrackLightFuelsModel, FuelTrackReceiptLink, FuelTrackRefuelingDialog } from "../types";
import { ApprovalCard } from "./FuelTrackApprovals";

/**
 * CP-FT-MONDAY-PARITY-02 — LightFuels, 1:1 with the reference.
 *
 * The workflow is unchanged and entirely signed: an Admin approves a request
 * (it becomes "Awaiting Refueling"), the attendant opens its card and confirms
 * "Mark as Refueling Done" (step 1), then records the amount, fuel quantity
 * and the optional private receipt (step 2), which completes it. Cards open
 * those steps through the existing data-action handlers; nothing here writes.
 */
type Props = {
  model: FuelTrackLightFuelsModel | null; actionEnabled: boolean; deleteEnabled?: boolean;
  receiptLink: FuelTrackReceiptLink | null; dialog: FuelTrackRefuelingDialog | null; busy: boolean;
  approvals?: FuelTrackApprovalModel | null; approvalActionEnabled?: boolean; selectedIds?: string[];
  deleteConfirm?: { ids: string[] } | null; cleanupPendingCount?: number;
  onSelectionChange?: (requestId: string, checked: boolean) => void;
};
type QueueItem = FuelTrackLightFuelsModel["queue"][number];
const kmFormat = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 1 });

const routeLine = (r: QueueItem) => {
  const parts = [];
  if (r.origin && r.destination) parts.push(r.origin + " → " + r.destination);
  else if (r.origin || r.destination) parts.push(r.origin || r.destination);
  if (r.distance !== undefined) parts.push(kmFormat.format(r.distance) + "km");
  return parts.join(" · ");
};

function QueueCard({ request: r, actionEnabled, selecting, deleteEnabled, isOwner, selectedIds, onSelectionChange }: {
  request: QueueItem; actionEnabled: boolean; selecting: boolean; deleteEnabled: boolean; isOwner: boolean;
  selectedIds: string[]; onSelectionChange?: (requestId: string, checked: boolean) => void;
}) {
  const canAct = actionEnabled && r.actionable !== false && Number.isSafeInteger(r.revision) && (r.revision ?? 0) > 0;
  const canDelete = deleteEnabled && Number.isSafeInteger(r.revision) && (r.revision ?? 0) > 0;
  const awaiting = r.status === "Awaiting Refueling";
  const waited = hoursSince(r.createdAt);
  const overdue = waited !== null && waited >= 24;
  const body = (
    <>
      <span className="ftx-lf-top">
        <FuelTrackAvatar name={r.requestor} userId={r.requestorId ?? null} />
        <span className="ftx-lf-tags">
          {waited !== null ? (
            <span className={cn("ftx-age", overdue ? "is-late" : "is-fresh")} title={"Waiting " + waited + " hours"}>
              <FuelTrackIcon name={overdue ? "triangle-alert" : "clock"} /> {waited}h
            </span>
          ) : null}
          <TypeTag kind={r.type} />
        </span>
      </span>
      <strong className="ftx-lf-name">{r.requestor}</strong>
      <span className="ftx-lf-ref">{r.reference}</span>
      {routeLine(r) ? <span className="ftx-lf-route">{routeLine(r)}</span> : null}
      <span className="ftx-lf-state"><Pill tone={awaiting ? "teal" : "blue"}>{r.status}</Pill></span>
      <span className="ftx-lf-foot">
        <span>Created {formatDateTime(r.createdAt)}</span>
        <span>{timeAgo(r.createdAt)}</span>
      </span>
    </>
  );
  return (
    <li className={cn("ftx-lf-card", overdue && "is-late", !awaiting && "is-refueled", selectedIds.includes(r.id) && "is-selected")}>
      {selecting && deleteEnabled ? (
        <div className="ftx-lf-select">
          <label>
            <input type="checkbox" data-ft3-delete-select="" data-id={r.id} checked={selectedIds.includes(r.id)}
              onChange={(event) => onSelectionChange?.(r.id, event.currentTarget.checked)} data-ft3-react-delete-select=""
              aria-label={"Select request from " + r.requestor} />
            Select
          </label>
          {canDelete ? (
            <button type="button" className="ftx-icon-button is-danger" data-action="ft3-delete-one" data-id={r.id} aria-label={"Delete request from " + r.requestor}>
              <FuelTrackIcon name="remove" />
            </button>
          ) : null}
        </div>
      ) : null}
      {canAct ? (
        awaiting ? (
          <button type="button" className="ftx-lf-open" data-action="ft3-mark-refueled" data-id={r.id}
            aria-label={"Mark " + r.requestor + "'s request " + r.reference + " as Refueling Done"}>{body}</button>
        ) : (
          <button type="button" className="ftx-lf-open" data-action="ft3-open-receipt" data-id={r.id}
            aria-label={"Enter refueling and receipt details for " + r.requestor + "'s request " + r.reference}>{body}</button>
        )
      ) : (
        <div className="ftx-lf-open is-static">
          {body}
          <span className="ftx-lf-note">{isOwner ? "Only the request owner can process this request." : "Signed Admin access and a current revision are required to process this request."}</span>
        </div>
      )}
    </li>
  );
}

function CompletedRow({ request: r, actionEnabled, selecting, deleteEnabled, receiptLink, selectedIds, onSelectionChange }: {
  request: FuelTrackLightFuelsModel["recent"][number]; actionEnabled: boolean; selecting: boolean; deleteEnabled?: boolean;
  receiptLink: FuelTrackReceiptLink | null; selectedIds: string[]; onSelectionChange?: (requestId: string, checked: boolean) => void;
}) {
  const ready = receiptLink?.requestId === r.id && receiptLink.expiresAt > Date.now() && typeof receiptLink.href === "string" && /^https:\/\//.test(receiptLink.href);
  return (
    <tr>
      {selecting && deleteEnabled ? (
        <td data-label="Select">
          <input type="checkbox" data-ft3-delete-select="" data-id={r.id} checked={selectedIds.includes(r.id)}
            onChange={(event) => onSelectionChange?.(r.id, event.currentTarget.checked)} data-ft3-react-delete-select=""
            aria-label={"Select completed request from " + r.requestor} />
        </td>
      ) : null}
      <td data-label="Requestor">
        <span className="ftx-person"><FuelTrackAvatar name={r.requestor} userId={r.requestorId ?? null} size="sm" /><span><strong>{r.requestor}</strong></span></span>
      </td>
      <td data-label="Vehicle">{r.reference}</td>
      <td data-label="Completed"><time dateTime={r.completedAt}>{formatDateTime(r.completedAt)}</time></td>
      <td data-label="Receipt" className="is-actions">
        {actionEnabled && r.actionable !== false ? (
          <span className="ftx-row-actions">
            {ready ? (
              <a className="ftx-mini is-primary" href={receiptLink.href} target="_blank" rel="noopener noreferrer" aria-label={"Open private receipt for " + r.requestor}>Open receipt</a>
            ) : (
              <button type="button" className="ftx-mini is-primary" data-action="ft3-view-receipt" data-id={r.id}>View receipt</button>
            )}
            <button type="button" className="ftx-mini" data-action="ft3-attach-receipt" data-id={r.id}>Attach</button>
            <button type="button" className="ftx-mini" data-action="ft3-verify-receipt" data-id={r.id}>Verify</button>
            {selecting && deleteEnabled ? (
              <button type="button" className="ftx-mini is-danger" data-action="ft3-delete-one" data-id={r.id}>Delete</button>
            ) : null}
          </span>
        ) : <span className="ftx-muted">Owner or Admin only</span>}
      </td>
    </tr>
  );
}

const STEPS = ["Pending", "Awaiting Refueling", "Refueling Done", "Processed"];

function RefuelingDialog({ model, dialog, busy }: { model: FuelTrackLightFuelsModel | null; dialog: FuelTrackRefuelingDialog | null; busy: boolean }) {
  if (!model || !dialog || !["confirm", "details"].includes(dialog.stage)) return null;
  const request = model.queue.find((item) => item.id === dialog.id), step = dialog.stage === "confirm" ? 1 : 2;
  if (!request || request.actionable === false || !Number.isSafeInteger(request.revision) || (request.revision ?? 0) < 1 ||
    (step === 1 && request.status !== "Awaiting Refueling") || (step === 2 && request.status !== "Refueling Done")) return null;
  const receipt = step === 2;
  const reached = receipt ? 3 : 2;
  // CP-FT-REQUIRED-RECEIPT-01A: completion needs a verified private receipt.
  // A receipt already registered on the request satisfies it; the signed
  // bootstrap exemption arrives as receiptRequired === false. The draft keeps
  // what was typed so a failed completion can be retried without re-entry.
  const registered = dialog.receiptRegistered === true;
  const photoRequired = dialog.receiptRequired !== false && !registered;
  const draft = dialog.draft;
  const selected = !registered && !!draft?.receiptFile;
  return (
    <div className="ftx-overlay" data-ft3-refuel-overlay="">
      <section className="ftx-dialog ft3-refuel-dialog" role="dialog" aria-modal="true" aria-labelledby="ft3-refuel-title" aria-describedby="ft3-refuel-subtitle" tabIndex={-1}>
        <header className="ftx-dialog-head">
          <div>
            <h2 id="ft3-refuel-title"><FuelTrackIcon name={receipt ? "receipt" : "fuel"} /> {receipt ? "Enter Refueling & Receipt Details" : "Mark as Refueling Done"}</h2>
            <p id="ft3-refuel-subtitle">Step {step} of 2 — {receipt ? "record the final transaction details" : "confirm only after refueling is physically complete"}</p>
          </div>
          <button type="button" className="ftx-icon-button" data-action="ft3-refuel-cancel" aria-label="Close refueling dialog" disabled={busy}><FuelTrackIcon name="x" /></button>
        </header>
        <div className="ftx-dialog-body">
          <div className="ftx-person">
            <FuelTrackAvatar name={request.requestor} userId={request.requestorId ?? null} size="lg" />
            <span><strong>{request.requestor}</strong><small>{request.reference} · {request.type === "vehicle" ? "Vehicle" : "Container"}</small></span>
          </div>
          {request.origin || request.distance !== undefined || request.odometer !== undefined ? (
            <div className="ftx-facts-inline">
              {request.origin || request.destination ? <span><FuelTrackIcon name="map-pin" /> {[request.origin, request.destination].filter(Boolean).join(" → ")}</span> : null}
              {request.distance !== undefined ? <span><FuelTrackIcon name="ruler" /> {kmFormat.format(request.distance)} km</span> : null}
              {request.odometer !== undefined ? <span><FuelTrackIcon name="gauge" /> Odo {kmFormat.format(request.odometer)} km</span> : null}
            </div>
          ) : null}
          <ol className="ftx-steps" aria-label="Refueling workflow progress">
            {STEPS.map((label, index) => (
              <li key={label} className={cn(index < reached && "is-done", index === reached && "is-current")}>{label}</li>
            ))}
          </ol>
          {request.purpose ? <div className="ftx-purpose"><span className="ftx-label">Purpose</span><p>{request.purpose}</p></div> : null}
          {receipt ? (
            <>
              <p className="ftx-banner is-green" role="status"><FuelTrackIcon name="circle-check" /> Refueling completed — enter the final transaction details.</p>
              <form id="ft3-refuel-details-form" className="ftx-dialog-form" data-ft3-receipt={request.id}>
                <div className="ftx-field">
                  <label className="ftx-field-label" htmlFor="ft3-refuel-amount">Actual Amount <b aria-label="required">*</b></label>
                  <div className="ftx-affix"><span aria-hidden="true">₱</span><Input id="ft3-refuel-amount" name="amount" type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="0.00" defaultValue={draft?.amount ?? ""} required /></div>
                  <div className="ftx-quick" aria-label="Suggested amounts">
                    {[500, 1000, 1500, 2000, 2500, 3000].map((n) => <button key={n} type="button" data-action="ft3-refuel-amount" data-value={n}>₱{n.toLocaleString("en-PH")}</button>)}
                  </div>
                </div>
                <div className="ftx-field">
                  <label className="ftx-field-label" htmlFor="ft3-refuel-liters">Fuel Quantity <b aria-label="required">*</b></label>
                  <div className="ftx-affix is-end"><Input id="ft3-refuel-liters" name="liters" type="number" min="0.001" step="0.001" inputMode="decimal" placeholder="0.000" defaultValue={draft?.liters ?? ""} required /><span aria-hidden="true">L</span></div>
                  <div className="ftx-quick" aria-label="Suggested quantities">
                    {[5, 10, 15, 20, 25, 50].map((n) => <button key={n} type="button" data-action="ft3-refuel-liters" data-value={n}>{n}L</button>)}
                  </div>
                </div>
                <div className="ftx-field">
                  <label className="ftx-field-label" htmlFor="ft3-refuel-receipt-number">Invoice / Receipt Number <small className="ftx-hint">· optional</small></label>
                  <Input id="ft3-refuel-receipt-number" name="receiptNumber" type="text" maxLength={120} placeholder="e.g. INV-2026-001" autoComplete="off" defaultValue={draft?.receiptNumber ?? ""} />
                </div>
                <div className="ftx-field">
                  <label className="ftx-field-label" htmlFor="ft3-refuel-photo">
                    Receipt / Photo{" "}
                    {photoRequired
                      ? <b aria-label="required">*</b>
                      : <small className="ftx-hint">· {registered ? "already attached" : "optional"} · private</small>}
                  </label>
                  <label className={cn("ftx-upload", photoRequired && !selected && "is-required")} htmlFor="ft3-refuel-photo">
                    <FuelTrackIcon name="camera" />
                    <span>
                      <strong>{registered ? "Existing receipt retained" : selected ? "Selected image retained for retry" : "Capture Receipt / Photo"}</strong>
                      <small>{photoRequired ? "Required to complete · " : ""}JPG, PNG or WebP · up to 5 MB</small>
                    </span>
                    <Input id="ft3-refuel-photo" name="receiptPhoto" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Choose a private receipt image" required={photoRequired && !selected} />
                  </label>
                </div>
                <footer className="ftx-dialog-foot">
                  <Button variant="outline" type="button" data-action="ft3-refuel-cancel" disabled={busy}>Cancel</Button>
                  <Button variant="default" type="submit" className="ftx-primary" disabled={busy}><FuelTrackIcon name="check" /> {busy ? "Saving…" : "Save & Complete"}</Button>
                </footer>
              </form>
            </>
          ) : (
            <>
              <p className="ftx-banner is-blue"><span>Confirm that the vehicle or container has actually been refueled. Receipt fields unlock once this request is marked as <b>Refueling Done</b>.</span></p>
              <footer className="ftx-dialog-foot">
                <Button variant="outline" type="button" data-action="ft3-refuel-cancel" disabled={busy}>Cancel</Button>
                <Button variant="default" type="button" className="ftx-primary" data-action="ft3-refuel-confirm" disabled={busy}><FuelTrackIcon name="fuel" /> {busy ? "Saving…" : "Mark as Refueling Done"}</Button>
              </footer>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

// CP-FT3-LIGHTFUELS-APPROVE-42: Admins approve or reject submitted requests
// here too, through the same signed decision action as the Approvals page.
function PendingApprovals({ approvals, actionEnabled, busy }: { approvals: FuelTrackApprovalModel | null | undefined; actionEnabled: boolean; busy: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null);
  if (!approvals || !actionEnabled || approvals.pendingCount === 0) return null;
  return (
    <Card icon="clipboard-check" title="Needs approval" subtitle="Approve here or on the Approvals page — approved requests join the queue above"
      actions={<Pill tone="amber">{approvals.pendingCount} pending</Pill>}>
      {busy ? <p className="ftx-note" role="status">Saving decision…</p> : null}
      <ul className="ftx-approval-list">
        {approvals.pending.map((r, i) => (
          <ApprovalCard key={r.id} request={r} index={i} actionEnabled={actionEnabled && !busy}
            open={openId === r.id} onToggle={() => setOpenId((id) => (id === r.id ? null : r.id))} />
        ))}
      </ul>
      {approvals.pendingCount > approvals.pending.length ? <p className="ftx-note">More pending requests are on the Approvals page.</p> : null}
    </Card>
  );
}

export function FuelTrackLightFuels({ model, actionEnabled, deleteEnabled = false, receiptLink, dialog, busy, approvals = null, approvalActionEnabled = false, selectedIds = [], deleteConfirm = null, cleanupPendingCount = 0, onSelectionChange }: Props) {
  const isOwner = model?.role === "User";
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | "vehicle" | "container">("all");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const selecting = deleteEnabled && (selectMode || selectedIds.length > 0);
  const needle = query.trim().toLocaleLowerCase();
  const queue = useMemo(() => (model?.queue ?? []).filter((r) => (kind === "all" || r.type === kind) &&
    (!needle || [r.requestor, r.reference, r.status, r.purpose ?? "", r.origin ?? "", r.destination ?? ""].join(" ").toLocaleLowerCase().includes(needle))),
  [model, kind, needle]);
  const late = (model?.queue ?? []).filter((r) => (hoursSince(r.createdAt) ?? 0) >= 24).length;

  return (
    <>
      <div className="ftx-page ftx-page-lightfuels">
        <PageHead
          icon="fuel"
          title="Light Fuels"
          meta={model ? [
            <MetaCount key="q" value={countFormat.format(model.activeCount)} label="in queue" />,
            <span key="p"><b>{countFormat.format(model.processedCount)}</b>&nbsp;processed</span>,
          ] : ["Queue unavailable"]}
          actions={
            <>
              {deleteEnabled ? (
                selecting ? (
                  <>
                    <Button variant="outline" size="sm" type="button" data-action="ft3-delete-select-all">Select All</Button>
                    <Button variant="outline" size="sm" type="button" data-action="ft3-delete-clear" disabled={!selectedIds.length}
                      onClick={() => setSelectMode(false)}>Clear</Button>
                    <Button variant="destructive" size="sm" type="button" data-action="ft3-delete-selected" disabled={!selectedIds.length || busy}>
                      <FuelTrackIcon name="remove" /> Delete ({selectedIds.length})
                    </Button>
                    <Button variant="ghost" size="sm" type="button" onClick={() => setSelectMode(false)} disabled={selectedIds.length > 0}>Done</Button>
                  </>
                ) : (
                  <Button variant="outline" size="sm" type="button" onClick={() => setSelectMode(true)}>Select</Button>
                )
              ) : null}
              <Button variant="outline" size="sm" type="button" data-action="refresh-board"><FuelTrackIcon name="refresh-cw" /> Refresh</Button>
              {deleteEnabled && cleanupPendingCount > 0 ? (
                <Button variant="destructive" size="sm" type="button" data-action="ft3-delete-cleanup-retry" disabled={busy}>Retry receipt cleanup ({cleanupPendingCount})</Button>
              ) : null}
            </>
          }
        />

        <div className="ftx-banner is-blue ftx-reminder" role="note">
          <FuelTrackIcon name="info" />
          <span>
            <b className="ftx-label">{isOwner ? "Your refueling reminder" : "Fuel attendant reminder"}</b>
            {isOwner
              ? <>After approval, mark your own request as <b>Refueling Done</b> right after refueling, then add the amount, fuel quantity and receipt.</>
              : <>Fuel Attendants must always mark a submitted fuel request as <b>Refueling Done</b> immediately after refueling, then complete the required receipt and refueling details.</>}
          </span>
        </div>
        {late > 0 ? (
          <p className="ftx-banner is-red" role="status"><FuelTrackIcon name="triangle-alert" /> {late} request{late === 1 ? "" : "s"} waiting 24+ hours — prioritize these</p>
        ) : null}

        <StatStrip label="Refueling totals" items={[
          { key: "queue", label: "Active Queue", value: model ? model.activeCount : "—", icon: "activity", tone: "teal" },
          { key: "done", label: "Session Done", value: model ? (model.completedToday ?? "—") : "—", icon: "circle-check", tone: "green" },
          { key: "total", label: "Total Processed", value: model ? model.processedCount : "—", icon: "chart-no-axes-column", tone: "neutral" },
        ]} />

        {!model ? (
          <Empty icon="shield-check" title="LightFuels unavailable">
            The signed refueling queue is not connected. No totals are inferred and no refueling operation was attempted.
          </Empty>
        ) : model.activeCount === 0 ? (
          <Empty icon="circle-check" title="Queue clear">No requests awaiting refueling.</Empty>
        ) : (
          <>
            <div className="ftx-toolbar is-bare">
              <label className="ftx-search is-compact" htmlFor="ft3-light-search">
                <FuelTrackIcon name="search" />
                <Input id="ft3-light-search" type="search" maxLength={120} value={query} placeholder="Search queue…"
                  aria-label="Search the refueling queue" onChange={(event) => setQuery(event.currentTarget.value)} />
              </label>
              <Chips label="Filter the queue by request type" value={kind} onSelect={(key) => setKind(key as typeof kind)}
                options={[{ key: "all", label: "All" }, { key: "vehicle", label: "Vehicle" }, { key: "container", label: "Container" }]} />
            </div>
            {queue.length ? (
              <ul className="ftx-lf-grid" aria-label="Refueling queue">
                {queue.map((r) => (
                  <QueueCard key={r.id} request={r} actionEnabled={actionEnabled} selecting={selecting} deleteEnabled={deleteEnabled}
                    isOwner={isOwner} selectedIds={selectedIds} onSelectionChange={onSelectionChange} />
                ))}
              </ul>
            ) : (
              <Empty icon="search" title="No matching requests">No request in the queue matches this search or type.</Empty>
            )}
            <p className="ftx-note ftx-note-center">
              {queue.length !== model.queue.length ? "Showing " + queue.length + " of " + model.queue.length + " · " : ""}
              Select a card to process it{model.activeCount > model.queue.length ? " · more records need a signed paginated response" : ""}
            </p>
          </>
        )}

        <PendingApprovals approvals={approvals} actionEnabled={approvalActionEnabled} busy={busy} />

        <Card
          title="Recently Completed"
          subtitle="Latest fuel transactions"
          actions={model && model.recent.length ? (
            <Button variant="ghost" size="sm" type="button" aria-expanded={historyOpen} onClick={() => setHistoryOpen((open) => !open)}>
              <FuelTrackIcon name={historyOpen ? "chevron-down" : "chevron-right"} /> {historyOpen ? "Hide History" : "Load History"}
            </Button>
          ) : null}
          bodyClassName="ftx-flush"
        >
          {model && model.recent.length && historyOpen ? (
            <div className="ftx-table-wrap">
              <table className="ftx-table">
                <thead><tr>{selecting ? <th scope="col"><span className="ftx-visually-hidden">Select</span></th> : null}<th scope="col">Requestor</th><th scope="col">Vehicle</th><th scope="col">Completed</th><th scope="col" className="is-num">Receipt</th></tr></thead>
                <tbody>
                  {model.recent.map((r) => (
                    <CompletedRow key={r.id} request={r} actionEnabled={actionEnabled} selecting={selecting} deleteEnabled={deleteEnabled}
                      receiptLink={receiptLink} selectedIds={selectedIds} onSelectionChange={onSelectionChange} />
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty icon="history" title={model && model.recent.length ? "History hidden" : "No completed transactions"}>
              {model && model.recent.length ? "Select “Load History” to view completed transactions." : model ? "Completed refuelings will appear here." : "Completed records need a signed service."}
            </Empty>
          )}
        </Card>
      </div>

      {deleteConfirm ? (
        <div className="ftx-overlay" role="presentation">
          <section className="ftx-dialog ft3-refuel-dialog is-small" role="alertdialog" aria-modal="true" aria-labelledby="ft3-delete-title" aria-describedby="ft3-delete-copy">
            <header className="ftx-dialog-head">
              <div>
                <h2 id="ft3-delete-title"><FuelTrackIcon name="remove" /> Permanently delete {deleteConfirm.ids.length === 1 ? "this request" : deleteConfirm.ids.length + " requests"}?</h2>
                <p id="ft3-delete-copy">This action cannot be undone. Associated Board records and receipt files will also be deleted.</p>
              </div>
            </header>
            <footer className="ftx-dialog-foot">
              <Button variant="outline" type="button" data-action="ft3-delete-cancel" disabled={busy}>Cancel</Button>
              <Button variant="destructive" type="button" data-action="ft3-delete-confirm" disabled={busy}>{busy ? "Deleting…" : "Permanently Delete"}</Button>
            </footer>
          </section>
        </div>
      ) : null}
      <RefuelingDialog model={model} dialog={dialog} busy={busy} />
    </>
  );
}
