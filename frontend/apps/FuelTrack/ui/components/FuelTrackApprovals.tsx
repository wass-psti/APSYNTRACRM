import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Input } from "../../../../react/ui/Input";
import { cn } from "../../../../react/ui/utils";
import { FuelTrackIcon, type FuelTrackIconName } from "./FuelTrackIcon";
import { Button } from "../../../../react/ui/Button";
import { FuelTrackAvatar } from "./FuelTrackAvatar";
import { Empty, MetaCount, PageHead, Pill, StatStrip, TypeTag, countFormat, formatDateTime, timeAgo } from "./FuelTrackKit";
import type { FuelTrackApprovalModel, FuelTrackApprovalRequest } from "../types";

type Props = { model: FuelTrackApprovalModel | null; actionEnabled: boolean; busy?: boolean };
const numberFormat = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 2 });

function Fact({ icon, label, value, wide = false }: { icon: FuelTrackIconName; label: string; value: string | number | null | undefined; wide?: boolean }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <div className={cn("ftx-tile", wide && "is-wide")}>
      <span aria-hidden="true"><FuelTrackIcon name={icon} /></span>
      <div><small>{label}</small><strong>{value}</strong></div>
    </div>
  );
}

/**
 * One request awaiting a decision. The approve and reject buttons keep the
 * existing signed `data-action` contract; the rejection reason is read by the
 * shell from `#ft3-reason-<id>`. Also used by LightFuels' pending list.
 */
export function ApprovalCard({
  request: r,
  index,
  actionEnabled,
  open = true,
  onToggle,
}: {
  request: FuelTrackApprovalRequest;
  index: number;
  actionEnabled: boolean;
  open?: boolean;
  onToggle?: () => void;
}) {
  const canAct = actionEnabled && Number.isSafeInteger(r.revision) && (r.revision ?? 0) > 0;
  const reasonId = "ft3-reason-" + r.id;
  const vehicle = r.requestType === "vehicle";
  const bodyId = "ftx-approval-" + r.id;
  return (
    <li className={cn("ftx-approval", open && "is-open")} data-approval-index={index}>
      <article aria-label={"Fuel request from " + (r.requestorName || "requester") + " awaiting approval"}>
        <div className="ftx-approval-head">
          <button
            type="button"
            className="ftx-approval-toggle"
            data-approval-card=""
            aria-expanded={open}
            aria-controls={bodyId}
            onClick={onToggle}
          >
            <FuelTrackAvatar name={r.requestorName} userId={r.requestorId ?? null} />
            <span className="ftx-approval-who">
              <strong>{r.requestorName || "Unknown requester"}</strong>
              <small>{r.reference || (vehicle ? "Vehicle request" : "Container request")} · {timeAgo(r.createdAt)}</small>
            </span>
          </button>
          <span className="ftx-approval-tags">
            <TypeTag kind={r.requestType || "vehicle"} />
            <Pill tone="amber">Pending approval</Pill>
            <FuelTrackIcon name={open ? "chevron-down" : "chevron-right"} />
          </span>
        </div>
        {open ? (
          <div className="ftx-approval-body" id={bodyId}>
            <div className="ftx-tiles">
              <Fact icon="calendar" label="Submitted" value={formatDateTime(r.createdAt)} />
              <Fact icon="user" label="Vehicle owner" value={r.vehicleOwner} />
              <Fact icon="map-pin" label="Trip route" value={r.origin && r.destination ? r.origin + " → " + r.destination : null} />
              <Fact icon="gauge" label="Odometer" value={r.odometer == null ? null : numberFormat.format(r.odometer) + " km"} />
              <Fact icon="ruler" label="Distance" value={r.distance == null ? null : numberFormat.format(r.distance) + " km"} />
              <Fact icon="box" label="Containers" value={r.containerCount == null ? null : r.containerCount + " container" + (r.containerCount === 1 ? "" : "s")} />
              <Fact icon="users" label="Responsible person" value={r.responsiblePerson} />
            </div>
            {r.purpose ? (
              <div className="ftx-purpose"><span className="ftx-label">Purpose / Justification</span><p>{r.purpose}</p></div>
            ) : null}
            {canAct ? (
              <div className="ftx-decision">
                <label className="ftx-field" htmlFor={reasonId}>
                  <span className="ftx-field-label">Rejection reason <small className="ftx-hint">· required to reject</small></span>
                  <Input id={reasonId} maxLength={1000} placeholder="Enter the reason for rejection" autoComplete="off" />
                </label>
                <div className="ftx-decision-buttons">
                  <Button variant="outline" className="ftx-reject" type="button" data-action="ft3-reject" data-id={r.id}>
                    <FuelTrackIcon name="x" /> Reject
                  </Button>
                  <Button variant="default" className="ftx-approve" type="button" data-action="ft3-approve" data-id={r.id}>
                    <FuelTrackIcon name="check" /> Approve
                  </Button>
                </div>
              </div>
            ) : (
              <p className="ftx-note" role="note">Decision actions are unavailable for this request.</p>
            )}
          </div>
        ) : null}
      </article>
    </li>
  );
}

const QUEUE_ORDERS = [
  { key: "newest", label: "Newest" },
  { key: "oldest", label: "Oldest" },
  { key: "urgency", label: "Urgency" },
  { key: "name", label: "Name" },
] as const;
type QueueOrder = (typeof QUEUE_ORDERS)[number]["key"];

function sortPending(pending: FuelTrackApprovalRequest[], order: QueueOrder) {
  const rows = [...pending];
  const at = (value: string) => {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  };
  // Urgency is how long a request has waited for a decision, longest first.
  if (order === "oldest" || order === "urgency") return rows.sort((a, b) => at(a.createdAt) - at(b.createdAt));
  if (order === "name") {
    return rows.sort((a, b) =>
      String(a.requestorName || "").localeCompare(String(b.requestorName || "")) || at(b.createdAt) - at(a.createdAt));
  }
  return rows.sort((a, b) => at(b.createdAt) - at(a.createdAt));
}

const SHORTCUTS = [
  { keys: "↑ ↓", action: "Move between requests" },
  { keys: "Enter", action: "Expand or collapse" },
  { keys: "A", action: "Approve the focused request" },
  { keys: "R", action: "Reject (asks for a reason first)" },
];

/**
 * CP-FT-MONDAY-PARITY-02 — the reference decision centre. Keyboard shortcuts
 * are handled here, on the queue: they move focus and press the same signed
 * approve/reject buttons a mouse would, so no new decision path exists.
 */
export function FuelTrackApprovals({ model, actionEnabled, busy = false }: Props) {
  const rate = model && model.decisionsToday > 0 ? Math.round(model.approvedToday / model.decisionsToday * 100) + "%" : "—";
  const [order, setOrder] = useState<QueueOrder>("newest");
  const [showKeys, setShowKeys] = useState(false);
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [hint, setHint] = useState("");
  const queueRef = useRef<HTMLUListElement>(null);
  const pending = useMemo(() => sortPending(model?.pending ?? [], order), [model, order]);
  // The first request starts open; the rest start collapsed.
  const isOpen = (id: string, index: number) => closed[id] === undefined ? index === 0 : !closed[id];
  const toggle = (id: string, index: number) => setClosed((state) => ({ ...state, [id]: isOpen(id, index) }));

  const onQueueKey = (event: KeyboardEvent<HTMLUListElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea, select") || event.altKey || event.ctrlKey || event.metaKey) return;
    const cards = [...(queueRef.current?.querySelectorAll<HTMLButtonElement>("[data-approval-card]") ?? [])];
    const current = target.closest("li")?.querySelector<HTMLButtonElement>("[data-approval-card]") ?? null;
    const index = current ? cards.indexOf(current) : -1;
    const card = index >= 0 ? pending[index] : null;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = cards[Math.max(0, Math.min(cards.length - 1, index + (event.key === "ArrowDown" ? 1 : -1)))];
      next?.focus();
      return;
    }
    if (!card) return;
    const key = event.key.toLowerCase();
    if (key === "a" || key === "r") {
      event.preventDefault();
      if (!isOpen(card.id, index)) toggle(card.id, index);
      if (key === "a") {
        queueRef.current?.querySelector<HTMLButtonElement>('[data-action="ft3-approve"][data-id="' + card.id + '"]')?.click();
        return;
      }
      // Reject needs a reason: focus the field, and reject only once it is filled.
      requestAnimationFrame(() => {
        const reason = document.getElementById("ft3-reason-" + card.id) as HTMLInputElement | null;
        if (reason && !reason.value.trim()) {
          reason.focus();
          setHint("Enter a rejection reason, then press Reject.");
          return;
        }
        queueRef.current?.querySelector<HTMLButtonElement>('[data-action="ft3-reject"][data-id="' + card.id + '"]')?.click();
      });
    }
  };

  return (
    <div className="ftx-page ftx-page-approvals">
      <PageHead
        icon="clipboard-check"
        title="Approvals"
        meta={[<MetaCount key="p" value={model ? countFormat.format(model.pendingCount) : "—"} label="pending review" tone="amber" />]}
        actions={
          <>
            <Button variant="outline" size="sm" type="button" aria-pressed={showKeys} aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts" onClick={() => setShowKeys((value) => !value)}>
              <FuelTrackIcon name="keyboard" />
            </Button>
            <Button variant="outline" size="sm" type="button" data-action="refresh-board">
              <FuelTrackIcon name="refresh-cw" /> Refresh
            </Button>
          </>
        }
      />

      {showKeys ? (
        <section className="ftx-shortcuts" aria-label="Keyboard shortcuts">
          <span className="ftx-label">Keyboard shortcuts</span>
          <dl>
            {SHORTCUTS.map((shortcut) => (
              <div key={shortcut.action}><dt><kbd>{shortcut.keys}</kbd></dt><dd>{shortcut.action}</dd></div>
            ))}
          </dl>
        </section>
      ) : null}

      <StatStrip
        tinted
        label="Verified approval statistics"
        items={[
          { key: "approved", label: "Approved today", value: model ? model.approvedToday : "—", icon: "circle-check", tone: "green" },
          { key: "rejected", label: "Rejected today", value: model ? model.rejectedToday : "—", icon: "x", tone: "red" },
          { key: "decisions", label: "Decisions today", value: model ? model.decisionsToday : "—", icon: "trending-up", tone: "neutral" },
          { key: "rate", label: "Approval rate", value: rate, icon: "clock", tone: "blue" },
        ]}
      />

      <div className="ftx-sortbar" role="group" aria-label="Queue ordering">
        <FuelTrackIcon name="arrow-up-down" />
        {QUEUE_ORDERS.map((option) => (
          <button key={option.key} type="button" className={cn("ftx-sort", order === option.key && "is-active")}
            aria-pressed={order === option.key} onClick={() => setOrder(option.key)}>{option.label}</button>
        ))}
      </div>

      {!model ? (
        <Empty icon="shield-check" title="Approval queue unavailable">
          Pending requests appear once the signed FuelTrack approval service is connected. No decision was attempted.
        </Empty>
      ) : model.pendingCount === 0 ? (
        <Empty icon="inbox" title="All clear!">No pending requests to review.</Empty>
      ) : (
        <div className="ftx-approvals" role="region" aria-label="Pending approval requests">
          {busy ? <p className="ftx-note" role="status">Saving decision…</p>
            : !actionEnabled ? <p className="ftx-note">Review actions are unavailable until the signed decision workflow is ready.</p> : null}
          {hint ? <p className="ftx-note" role="status">{hint}</p> : null}
          <ul ref={queueRef} className="ftx-approval-list" onKeyDown={onQueueKey}>
            {pending.map((request, index) => (
              <ApprovalCard key={request.id} request={request} index={index} actionEnabled={actionEnabled}
                open={isOpen(request.id, index)} onToggle={() => toggle(request.id, index)} />
            ))}
          </ul>
          {model.pendingCount > pending.length ? <p className="ftx-note">Additional requests require a signed paginated response.</p> : null}
        </div>
      )}
    </div>
  );
}
