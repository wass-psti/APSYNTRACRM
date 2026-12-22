import { useMemo, useState } from "react";
import { Input } from "../../../../react/ui/Input";
import { cn } from "../../../../react/ui/utils";
import { FuelTrackIcon, type FuelTrackIconName } from "./FuelTrackIcon";
import { Button } from "../../../../react/ui/Button";
import type { FuelTrackApprovalModel, FuelTrackApprovalRequest } from "../types";
type Props = { model: FuelTrackApprovalModel | null; actionEnabled: boolean; busy?: boolean };
const dateFormat = new Intl.DateTimeFormat("en-PH",{month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit",timeZone:"Asia/Manila",hour12:true});
const numberFormat = new Intl.NumberFormat("en-PH",{maximumFractionDigits:2});
function Fact({label,value}:{label:string;value:string|number|null|undefined}) {
  return value===null||value===undefined||value===""?null:<div><span>{label}</span><strong>{value}</strong></div>;
}
function RequestFacts({request:r}:{request:FuelTrackApprovalRequest}) {
  const vehicle=r.requestType==="vehicle";
  return <>
    <div className="ft3-approval-card-details ft3-approval-request-facts" aria-label="Fuel request details">
      <Fact label="Request type" value={vehicle?"Vehicle fuel":r.requestType==="container"?"Container refill":null}/>
      <Fact label="Requested by" value={r.requestorName}/>
      <Fact label={vehicle?"Vehicle plate":"Asset reference"} value={r.reference}/>
      <Fact label="Vehicle owner" value={r.vehicleOwner}/>
      <Fact label="Trip route" value={r.origin&&r.destination?r.origin+" → "+r.destination:null}/>
      <Fact label="Odometer" value={r.odometer==null?null:numberFormat.format(r.odometer)+" km"}/>
      <Fact label="Distance" value={r.distance==null?null:numberFormat.format(r.distance)+" km"}/>
      <Fact label="Container quantity" value={r.containerCount==null?null:r.containerCount+" container"+(r.containerCount===1?"":"s")}/>
      <Fact label="Responsible person" value={r.responsiblePerson}/>
    </div>
    {r.purpose?<div className="ft3-approval-card-details ft3-approval-purpose" aria-label="Request purpose"><Fact label="Purpose" value={r.purpose}/></div>:null}
  </>;
}
export function ApprovalCard({request:r,index,actionEnabled}:{request:FuelTrackApprovalRequest;index:number;actionEnabled:boolean}) {
  const canAct=actionEnabled&&Number.isSafeInteger(r.revision)&&(r.revision??0)>0;
  const reasonId="ft3-reason-"+r.id;
  return <li className="ft3-approval-card"><article aria-label="Fuel request awaiting approval">
    <div className="ft3-approval-card-top">
      <div className="ft3-approval-identity"><span className="ft3-approval-card-index" aria-hidden="true">{String(index+1).padStart(2,"0")}</span>
        <div className="ft3-approval-card-title"><span className="ft3-approval-eyebrow">FUEL REQUEST / REVIEW REQUIRED</span><h4>{r.title}</h4></div>
      </div><span className="ft3-approval-status"><span aria-hidden="true">●</span> Pending approval</span>
    </div>
    <div className="ft3-approval-card-details"><Fact label="Submitted" value={dateFormat.format(new Date(r.createdAt))}/><Fact label="Next step" value="Approval decision"/></div>
    <RequestFacts request={r}/>
    {canAct?<div className="ft3-approval-decision">
      <div className="ft3-approval-decision-copy"><span>REVIEW ACTION</span><strong>Record your decision</strong><p>Approve the request or provide a reason to reject it.</p></div>
      <div className="ft3-approval-controls">
        <label className="ft3-approval-reason" htmlFor={reasonId}><span>Rejection reason <b>Required to reject</b></span>
          <Input id={reasonId} maxLength={1000} placeholder="Enter the reason for rejection" autoComplete="off" aria-describedby={reasonId+"-hint"}/>
          <small id={reasonId+"-hint"}>Up to 1,000 characters. Required before rejecting.</small>
        </label>
        <div className="ft3-approval-buttons">
          <Button variant="default" className="ft3-approval-accept" type="button" data-action="ft3-approve" data-id={r.id}><FuelTrackIcon name="check" /> Approve request</Button>
          <Button variant="destructive" className="ft3-approval-reject" type="button" data-action="ft3-reject" data-id={r.id}><FuelTrackIcon name="x" /> Reject request</Button>
        </div>
      </div>
    </div>:<p className="ft3-approval-readonly" role="note">Decision actions are unavailable for this request.</p>}
  </article></li>;
}
function Metric({value,label,icon,tone}:{value:string|number;label:string;icon: FuelTrackIconName;tone:string}) {
  return <article className={"ft3-approval-metric ft3-approval-metric-"+tone}><span className="ft3-approval-metric-icon" aria-hidden="true"><FuelTrackIcon name={icon} /></span><div><small>{label}</small><strong>{value}</strong></div></article>;
}

/** CP-FT-MONDAY-PARITY-01 — the reference decision centre lists its keyboard
 * path next to the queue, so a reviewer can work a long queue without the
 * mouse. These mirror the shortcuts the existing approval screen already
 * handles; nothing new is bound here. */
function KeyboardShortcuts() {
  const shortcuts = [
    { keys: "\u2191 \u2193", action: "Navigate requests" },
    { keys: "Enter", action: "Expand or collapse" },
    { keys: "A", action: "Approve focused" },
    { keys: "R", action: "Reject focused" },
  ];
  return (
    <section className="ft3-approvals-shortcuts" aria-label="Keyboard shortcuts">
      <span className="ft3-approvals-shortcuts-label">Keyboard shortcuts</span>
      <dl>
        {shortcuts.map((shortcut) => (
          <div key={shortcut.action}>
            <dt><kbd>{shortcut.keys}</kbd></dt>
            <dd>{shortcut.action}</dd>
          </div>
        ))}
      </dl>
    </section>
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
  if (order === "oldest") return rows.sort((a, b) => at(a.createdAt) - at(b.createdAt));
  // Urgency is simply how long a request has been waiting for a decision.
  if (order === "urgency") return rows.sort((a, b) => at(a.createdAt) - at(b.createdAt));
  if (order === "name") {
    return rows.sort((a, b) =>
      String(a.requestorName || "").localeCompare(String(b.requestorName || "")) ||
      at(b.createdAt) - at(a.createdAt));
  }
  return rows.sort((a, b) => at(b.createdAt) - at(a.createdAt));
}

export function FuelTrackApprovals({model,actionEnabled,busy=false}:Props) {
  const rate=model&&model.decisionsToday>0?Math.round(model.approvedToday/model.decisionsToday*100)+"%":"—";
  const [order,setOrder]=useState<QueueOrder>("newest");
  const pending=useMemo(()=>sortPending(model?.pending??[],order),[model,order]);
  return <section className="ft3-approvals ft3-react-section" aria-labelledby="ft3-approvals-heading">
    <header className="ft3-approvals-heading"><div className="ft3-approvals-heading-main">
      <span className="ft3-approval-eyebrow">FUEL OPERATIONS / DECISION CENTER</span>
      <div className="ft3-approvals-title-row"><h2 id="ft3-approvals-heading">Approvals</h2>
        <span className={"ft3-approvals-data-state "+(model?"is-verified":"is-unavailable")}><span aria-hidden="true">{model?"●":"○"}</span> {model?"Verified approval data":"Data unavailable"}</span>
      </div>
      <p>Review submitted fuel requests and record decisions through the existing approval workflow.</p>
      <span className="ft3-approvals-pending-summary">{model?model.pendingCount+" pending review":"Pending review unavailable"}</span>
    </div><div className="ft3-approvals-actions"><Button variant="outline" size="sm" type="button" data-action="refresh-board"><FuelTrackIcon name="refresh-cw" /> Refresh queue</Button></div></header>
    <div className="ft3-approvals-metrics" aria-label="Verified approval statistics">
      <Metric value={model?model.approvedToday:"—"} label="Approved today" icon="circle-check" tone="approved"/>
      <Metric value={model?model.rejectedToday:"—"} label="Rejected today" icon="x" tone="rejected"/>
      <Metric value={model?model.decisionsToday:"—"} label="Decisions today" icon="activity" tone="decisions"/>
      <Metric value={rate} label="Approval rate" icon="clock" tone="rate"/>
    </div>
    <KeyboardShortcuts/>
    <div className="ft3-approvals-sort" role="group" aria-label="Queue ordering"><span>Queue order</span>
      {QUEUE_ORDERS.map(option=>
        <button key={option.key} type="button" className={cn("ft3-approvals-sort-option",order===option.key&&"is-active")} aria-pressed={order===option.key} onClick={()=>setOrder(option.key)}>{option.label}</button>)}
    </div>
    {!model?<div className="ft3-approval-unavailable" role="status"><span className="ft3-approval-unavailable-icon" aria-hidden="true"><FuelTrackIcon name="clock" /></span><div>
      <span className="ft3-approval-eyebrow">SIGNED DATA NOT VERIFIED</span><h3>Approval queue unavailable</h3>
      <p>Approval statistics and pending requests are unavailable until the signed FuelTrack approval service is connected. No decision or delegation was attempted.</p>
    </div></div>:model.pendingCount===0?<div className="ft3-approvals-empty"><span className="ft3-approvals-empty-icon" aria-hidden="true"><FuelTrackIcon name="circle-check" /></span><span className="ft3-approval-eyebrow">QUEUE STATUS</span><h3>All clear!</h3><p>No pending requests to review. New submissions will appear here.</p></div>:
    <div className="ft3-approvals-queue" role="region" aria-label="Pending approval requests">
      <div className="ft3-approvals-queue-heading"><div><span className="ft3-approval-queue-label">REVIEW QUEUE</span><h3>Awaiting your decision</h3><p>{model.pendingCount} request{model.pendingCount===1?"":"s"} waiting for an approval decision</p></div><span className="ft3-approval-queue-count">{model.pendingCount} pending</span></div>
      {busy?<p className="ft3-approval-readonly" role="status">Saving decision…</p>:!actionEnabled?<p className="ft3-approval-readonly">Review actions are unavailable until the existing signed decision workflow is ready.</p>:null}
      <ul className="ft3-approval-cards">{pending.map((request,index)=><ApprovalCard key={request.id} request={request} index={index} actionEnabled={actionEnabled}/>)}</ul>
      {model.pendingCount>pending.length?<p className="ft3-approval-pagination-note">Additional requests require a signed paginated response.</p>:null}
    </div>}
  </section>;
}
