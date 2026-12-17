import { Input } from "../../../../react/ui/Input";
import { FuelTrackIcon } from "./FuelTrackIcon";
import { Button } from "../../../../react/ui/Button";
import type {FuelTrackApprovalModel,FuelTrackLightFuelsModel,FuelTrackReceiptLink,FuelTrackRefuelingDialog} from "../types";
import { ApprovalCard } from "./FuelTrackApprovals";
type Props={model:FuelTrackLightFuelsModel|null;actionEnabled:boolean;receiptLink:FuelTrackReceiptLink|null;dialog:FuelTrackRefuelingDialog|null;busy:boolean;approvals?:FuelTrackApprovalModel|null;approvalActionEnabled?:boolean};
const displayDate=(value:string)=>new Intl.DateTimeFormat("en-PH",{timeZone:"Asia/Manila",month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit",hour12:true}).format(new Date(value));
function Metric({label,value}:{label:string;value:string|number}){return <div className="ft3-light-metric"><small>{label}</small><strong>{value}</strong></div>;}
function QueueCard({request:r,actionEnabled}:{request:FuelTrackLightFuelsModel["queue"][number];actionEnabled:boolean}){
 const canAct=actionEnabled&&Number.isSafeInteger(r.revision)&&(r.revision??0)>0,awaiting=r.status==="Awaiting Refueling";
 return <article className="ft3-light-card" aria-label="Refueling request">
  <div className="ft3-light-card-top"><div className="ft3-light-card-person"><span className="ft3-light-card-icon" aria-hidden="true"><FuelTrackIcon name={r.type==="vehicle"?"fuel":"package-search"} /></span><div><span className="ft3-light-card-overline">FUEL REQUEST</span><h3>{r.requestor}</h3></div></div><span className="ft3-light-card-type">{r.type==="vehicle"?"Vehicle":"Container"}</span></div>
  <div className="ft3-light-card-info"><div><span>Reference</span><strong>{r.reference}</strong></div><div><span>Submitted</span><strong>{displayDate(r.createdAt)}</strong></div></div>
  {r.purpose?<div className="ft3-light-purpose"><span>Request purpose</span><p>{r.purpose}</p></div>:null}
  <div className="ft3-light-card-status"><span className={"ft3-light-state"+(awaiting?" is-awaiting":"")}><FuelTrackIcon name="circle-dot" /> {r.status}</span></div>
  {canAct?(awaiting?<Button variant="default" className="ft3-light-mark" type="button" data-action="ft3-mark-refueled" data-id={r.id}><FuelTrackIcon name="check" /> Mark as Refueling Done</Button>:<Button variant="default" className="ft3-light-mark" type="button" data-action="ft3-open-receipt" data-id={r.id}><FuelTrackIcon name="receipt" /> Enter Refueling &amp; Receipt Details</Button>):<p className="ft3-light-action-note" role="status">A verified request-owner or Admin session and a current request revision are required to process this request.</p>}
 </article>;
}
function CompletedRow({request:r,actionEnabled,receiptLink}:{request:FuelTrackLightFuelsModel["recent"][number];actionEnabled:boolean;receiptLink:FuelTrackReceiptLink|null}){
 const ready=receiptLink?.requestId===r.id&&receiptLink.expiresAt>Date.now()&&typeof receiptLink.href==="string"&&/^https:\/\//.test(receiptLink.href);
 return <tr className="ft3-light-history-row">
  <td data-label="Requestor"><div className="ft3-light-history-person"><span className="ft3-light-history-avatar" aria-hidden="true"><FuelTrackIcon name="circle-check" /></span><div><strong>{r.requestor}</strong><small>Fuel transaction</small></div></div></td>
  <td data-label="Vehicle / Container"><span className="ft3-light-history-reference">{r.reference}</span></td>
  <td data-label="Completed"><time dateTime={r.completedAt}>{displayDate(r.completedAt)}</time></td>
  <td data-label="Receipt"><div className="ft3-light-history-actions">{actionEnabled?<><Button variant="outline" size="sm" type="button" className="ft3-light-history-action" data-action="ft3-attach-receipt" data-id={r.id}>Attach receipt if missing</Button>{ready?<a className="ft3-light-history-action is-primary" href={receiptLink.href} target="_blank" rel="noopener noreferrer" aria-label={"Open private receipt for "+r.requestor}>Open receipt</a>:<Button variant="outline" size="sm" type="button" className="ft3-light-history-action is-primary" data-action="ft3-view-receipt" data-id={r.id}>Get receipt link</Button>}<Button variant="outline" size="sm" type="button" className="ft3-light-history-action" data-action="ft3-verify-receipt" data-id={r.id}>Verify file</Button></>:<span className="ft3-light-history-unavailable">Request-owner or Admin access required</span>}</div></td>
 </tr>;
}
function RefuelingDialog({model,dialog,busy}:{model:FuelTrackLightFuelsModel|null;dialog:FuelTrackRefuelingDialog|null;busy:boolean}){
 if(!model||!dialog||!["confirm","details"].includes(dialog.stage))return null;
 const request=model.queue.find(item=>item.id===dialog.id),step=dialog.stage==="confirm"?1:2;
 if(!request||!Number.isSafeInteger(request.revision)||(request.revision??0)<1||(step===1&&request.status!=="Awaiting Refueling")||(step===2&&request.status!=="Refueling Done"))return null;
 const receipt=step===2;
 return <div className="ft3-refuel-overlay" data-ft3-refuel-overlay=""><section className="ft3-refuel-dialog" role="dialog" aria-modal="true" aria-labelledby="ft3-refuel-title" aria-describedby="ft3-refuel-subtitle" tabIndex={-1}>
  <header className="ft3-refuel-dialog-header"><div><span className="ft3-refuel-kicker">FUELTRACK+ · LIGHTFUELS</span><h2 id="ft3-refuel-title">{receipt?"Enter Refueling & Receipt Details":"Mark as Refueling Done"}</h2><p id="ft3-refuel-subtitle">Step {step} of 2 — {receipt?"record final transaction details":"confirm the physical refueling"}</p></div><button type="button" className="ft3-refuel-close" data-action="ft3-refuel-cancel" aria-label="Close refueling dialog" disabled={busy}><FuelTrackIcon name="x" /></button></header>
  <div className="ft3-refuel-dialog-body">
   <div className="ft3-refuel-person"><span className="ft3-refuel-person-icon" aria-hidden="true"><FuelTrackIcon name={request.type==="vehicle"?"fuel":"package-search"} /></span><div><strong>{request.requestor}</strong><small>{request.reference} · {request.type==="vehicle"?"Vehicle":"Container"}</small></div></div>
   {request.purpose?<div className="ft3-light-purpose"><span>Request purpose</span><p>{request.purpose}</p></div>:null}
   <div className="ft3-refuel-progress" aria-label="Refueling workflow progress"><span className="is-complete">Pending</span><span className="is-complete">Awaiting Refueling</span><span className={receipt?"is-complete":"is-current"}>Refueling Done</span><span className={receipt?"is-current":""}>Processed</span></div>
   {receipt?<><div className="ft3-refuel-confirmation is-done" role="status">✓ Refueling completed — enter the final transaction details.</div>
    <form id="ft3-refuel-details-form" className="ft3-light-receipt-form" data-ft3-receipt={request.id}>
     <div className="ft3-refuel-field"><label htmlFor="ft3-refuel-amount">Actual Amount <span className="ft3-refuel-required" aria-label="required">*</span></label><div className="ft3-refuel-input-wrap"><span className="ft3-refuel-unit" aria-hidden="true">₱</span><Input id="ft3-refuel-amount" name="amount" type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="0.00" required/></div><small>Enter the actual cost of this refueling.</small></div>
     <div className="ft3-refuel-quick" aria-label="Suggested amounts">{[500,1000,1500,2000,2500,3000].map(n=><button key={n} type="button" data-action="ft3-refuel-amount" data-value={n}>₱{n.toLocaleString("en-PH")}</button>)}</div>
     <div className="ft3-refuel-field"><label htmlFor="ft3-refuel-receipt-number">Invoice / Receipt Number <span className="ft3-refuel-optional">Optional</span></label><Input id="ft3-refuel-receipt-number" name="receiptNumber" type="text" maxLength={120} placeholder="e.g. INV-2026-001" autoComplete="off"/></div>
     <div className="ft3-refuel-field"><label htmlFor="ft3-refuel-liters">Fuel Quantity <span className="ft3-refuel-required" aria-label="required">*</span></label><div className="ft3-refuel-input-wrap"><Input id="ft3-refuel-liters" name="liters" type="number" min="0.001" step="0.001" inputMode="decimal" placeholder="0.000" required/><span className="ft3-refuel-unit" aria-hidden="true">L</span></div><small>Actual fuel dispensed, in liters.</small></div>
     <div className="ft3-refuel-quick" aria-label="Suggested quantities">{[5,10,15,20,25,50].map(n=><button key={n} type="button" data-action="ft3-refuel-liters" data-value={n}>{n}L</button>)}</div>
     <div className="ft3-refuel-field ft3-refuel-upload"><label htmlFor="ft3-refuel-photo">Receipt / Photo <span className="ft3-refuel-optional">Optional · Private</span></label><div className="ft3-refuel-upload-surface"><span className="ft3-refuel-upload-icon" aria-hidden="true"><FuelTrackIcon name="receipt" /></span><div className="ft3-refuel-upload-copy"><strong>Attach receipt image</strong><small>JPG, PNG or WebP · up to 5 MB</small></div><Input id="ft3-refuel-photo" name="receiptPhoto" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Choose a private receipt image"/></div></div>
     <footer className="ft3-refuel-dialog-footer"><button type="button" data-action="ft3-refuel-cancel" disabled={busy}>Cancel</button><Button variant="default" type="submit" className="ft3-refuel-primary" disabled={busy}>{busy?"Saving…":"✓ Save & Complete"}</Button></footer>
    </form>
   </>:<><div className="ft3-refuel-confirmation">Confirm that this vehicle or container has actually been refueled. The final receipt fields will open once the signed transaction is saved.</div><div className="ft3-refuel-dialog-footer"><button type="button" data-action="ft3-refuel-cancel" disabled={busy}>Cancel</button><Button variant="default" type="button" className="ft3-refuel-primary" data-action="ft3-refuel-confirm" disabled={busy}>{busy?"Saving…":"✓ Mark as Refueling Done"}</Button></div></>}
  </div>
 </section></div>;
}
// CP-FT3-LIGHTFUELS-APPROVE-42: Admins approve or reject submitted requests
// here too, through the same signed decision action as the Approvals page.
function PendingApprovals({approvals,actionEnabled,busy}:{approvals:FuelTrackApprovalModel|null|undefined;actionEnabled:boolean;busy:boolean}){
 if(!approvals||!actionEnabled)return null;
 return <section className="ft3-approvals ft3-light-pending" aria-labelledby="ft3-light-pending-title">
  <div className="ft3-light-queue-head"><div><span>NEEDS APPROVAL</span><h3 id="ft3-light-pending-title">Pending approval</h3></div><strong>{approvals.pendingCount} pending</strong></div>
  {approvals.pendingCount===0?<div className="ft3-light-empty"><h3>Nothing to approve</h3><p>New fuel requests appear here for approval before they join the refueling queue.</p></div>:<>
   {busy?<p className="ft3-approval-readonly" role="status">Saving decision…</p>:null}
   <ul className="ft3-approval-cards">{approvals.pending.map((r,i)=><ApprovalCard key={r.id} request={r} index={i} actionEnabled={actionEnabled&&!busy}/>)}</ul>
   {approvals.pendingCount>approvals.pending.length?<p className="ft3-approval-pagination-note">More pending requests are on the Approvals page.</p>:null}
  </>}
 </section>;
}
export function FuelTrackLightFuels({model,actionEnabled,receiptLink,dialog,busy,approvals=null,approvalActionEnabled=false}:Props){
 const isOwner=model?.role==="User";
 return <>
  <section className="ft3-light ft3-react-section" aria-labelledby="ft3-light-heading">
   <header className="ft3-light-head"><div><h2 id="ft3-light-heading">LightFuels</h2><p>{model?(isOwner?model.activeCount+" of your requests awaiting refueling · "+model.processedCount+" completed":model.activeCount+" in queue · "+model.processedCount+" processed"):"Queue and processing data unavailable"}</p></div><Button variant="outline" size="sm" type="button" data-action="refresh-board"><FuelTrackIcon name="refresh-cw" /> Refresh</Button></header>
   <aside className="ft3-light-reminder"><strong><FuelTrackIcon name="info" /> {isOwner?"Your refueling reminder":"Fuel attendant reminder"}</strong><p>{isOwner?"After approval, mark your own request Refueling Done, record the actual amount and fuel quantity, and attach your receipt.":"Mark a request as Refueling Done only after physical refueling. Then record the actual amount, fuel quantity and receipt details."}</p></aside>
   <PendingApprovals approvals={approvals} actionEnabled={approvalActionEnabled} busy={busy}/>
   {model&&model.overdueCount>0?<p className="ft3-light-warning">{model.overdueCount} overdue requests require attention</p>:null}
   <div className="ft3-light-metrics"><Metric label={isOwner?"My Active Requests":"Active Queue"} value={model?model.activeCount:"—"}/><Metric label="Completed Today" value={model?model.completedToday:"—"}/><Metric label={isOwner?"My Completed Requests":"Total Processed"} value={model?model.processedCount:"—"}/></div>
   {!model?<p className="ft3-light-unavailable" role="status">The signed LightFuels queue and refueling workflow are not connected. No request or completion totals are inferred from Board items, and no refueling operation was attempted.</p>:model.activeCount===0?<div className="ft3-light-empty"><h3>{isOwner?"No requests awaiting refueling":"Queue clear"}</h3><p>{isOwner?"Your approved requests will appear here.":"No requests awaiting refueling."}</p></div>:<>
    <div className="ft3-light-queue-head"><div><span>{isOwner?"MY REQUESTS":"ACTIVE REQUESTS"}</span><h3>{isOwner?"My refueling requests":"Refueling queue"}</h3></div><strong>{model.activeCount}{isOwner?" of your requests":" awaiting processing"}</strong></div>
    <div className="ft3-light-queue">{model.queue.map(r=><QueueCard key={r.id} request={r} actionEnabled={actionEnabled}/>)}{model.activeCount>model.queue.length?<p>More queue records require a signed paginated response.</p>:null}</div>
   </>}
   <section className="ft3-light-completed" aria-labelledby="ft3-light-history-title"><header className="ft3-light-history-head"><div><span className="ft3-light-history-eyebrow">TRANSACTION HISTORY</span><h3 id="ft3-light-history-title">{isOwner?"My Completed Transactions":"Recently Completed"}</h3><p>{isOwner?"Your latest verified fuel transactions":"Latest verified fuel transactions"}</p></div>{model?<span className="ft3-light-history-count">{model.processedCount}{isOwner?" completed":" processed"}</span>:null}</header>
    {model&&model.recent.length?<div className="ft3-light-table-scroll"><table className="ft3-light-history-table"><thead><tr><th scope="col">Requestor</th><th scope="col">Vehicle / Container</th><th scope="col">Completed</th><th scope="col">Receipt</th></tr></thead><tbody>{model.recent.map(r=><CompletedRow key={r.id} request={r} actionEnabled={actionEnabled} receiptLink={receiptLink}/>)}</tbody></table></div>:<div className="ft3-light-completed-empty"><FuelTrackIcon name="circle-check" /><p>{model?"No completed transactions in the verified response.":"Completed records unavailable without a signed service."}</p></div>}
   </section>
   <details className="ft3-light-guide"><summary>Refueling workflow requirements</summary><div className="ft3-light-guide-steps"><section><h3>1. Mark as Refueling Done</h3><p>{isOwner?"After approval, mark only your own request as Refueling Done. The signed operation records the request-owner action.":"Confirm physical refueling is complete. This transition requires an authorized, audited server operation."}</p></section><section><h3>2. Enter Refueling &amp; Receipt Details</h3><p>Record the actual amount and fuel quantity. The invoice or receipt number and receipt photo remain optional.</p><p>{isOwner?"Attach the receipt to your own request in LightFuels.":"Complete the signed form inside the Refueling Done request card. Private receipt uploads are attached to the verified Board request."}</p></section></div></details>
  </section>
  <RefuelingDialog model={model} dialog={dialog} busy={busy}/>
 </>;
}