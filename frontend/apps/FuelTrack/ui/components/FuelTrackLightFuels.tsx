import { useMemo, useState } from "react";
import { Input } from "../../../../react/ui/Input";
import { FuelTrackIcon } from "./FuelTrackIcon";
import { cn } from "../../../../react/ui/utils";
import { Button } from "../../../../react/ui/Button";
import type {FuelTrackApprovalModel,FuelTrackLightFuelsModel,FuelTrackReceiptLink,FuelTrackRefuelingDialog} from "../types";
import { ApprovalCard } from "./FuelTrackApprovals";
type Props={model:FuelTrackLightFuelsModel|null;actionEnabled:boolean;deleteEnabled?:boolean;receiptLink:FuelTrackReceiptLink|null;dialog:FuelTrackRefuelingDialog|null;busy:boolean;approvals?:FuelTrackApprovalModel|null;approvalActionEnabled?:boolean;selectedIds?:string[];deleteConfirm?:{ids:string[]}|null;cleanupPendingCount?:number;onSelectionChange?:(requestId:string,checked:boolean)=>void};
const displayDate=(value:string)=>new Intl.DateTimeFormat("en-PH",{timeZone:"Asia/Manila",month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit",hour12:true}).format(new Date(value));
const relativeAge=(value:string)=>{
 const started=Date.parse(value);
 if(!Number.isFinite(started))return null;
 const hours=Math.floor((Date.now()-started)/3600000);
 return hours<0?null:hours;
};
const relativeLabel=(hours:number)=>hours<1?"<1h":hours<72?hours+"h":Math.floor(hours/24)+"d";
/** CP-FT-MONDAY-PARITY-01: the reference queue ranks by how long a request has
 * been waiting, so the oldest approved requests are refuelled first. */
function WaitBadge({hours}:{hours:number|null}){
 if(hours===null)return null;
 const tone=hours>=168?"is-critical":hours>=24?"is-overdue":"is-fresh";
 return <span className={cn("ft3-light-age",tone)} title={"Waiting "+relativeLabel(hours)}><FuelTrackIcon name="clock" /> {relativeLabel(hours)}</span>;
}
function Metric({label,value,icon,tone}:{label:string;value:string|number;icon:"activity"|"circle-check"|"chart-no-axes-column";tone:string}){return <div className={"ft3-light-metric ft3-light-metric-"+tone}><span className="ft3-light-metric-icon" aria-hidden="true"><FuelTrackIcon name={icon} /></span><div><small>{label}</small><strong>{value}</strong></div></div>;}
function QueueCard({request:r,actionEnabled,deleteEnabled,isOwner,selectedIds,onSelectionChange}:{request:FuelTrackLightFuelsModel["queue"][number];actionEnabled:boolean;deleteEnabled:boolean;isOwner:boolean;selectedIds:string[];onSelectionChange?:(requestId:string,checked:boolean)=>void}){
 const canAct=actionEnabled&&r.actionable!==false&&Number.isSafeInteger(r.revision)&&(r.revision??0)>0,canDelete=deleteEnabled&&Number.isSafeInteger(r.revision)&&(r.revision??0)>0,awaiting=r.status==="Awaiting Refueling";
 const waited=relativeAge(r.createdAt);
 return <article className={cn("ft3-light-card",awaiting?"is-awaiting":"is-refueled",waited!==null&&waited>=24&&"is-overdue")} aria-label="Refueling request">
  <div className="ft3-light-card-top">{deleteEnabled?<label className="ft3-delete-select"><input type="checkbox" data-ft3-delete-select="" data-id={r.id} checked={selectedIds.includes(r.id)} onChange={event=>onSelectionChange?.(r.id,event.currentTarget.checked)} data-ft3-react-delete-select="" aria-label={"Select request from "+r.requestor}/><span>Select</span></label>:null}<div className="ft3-light-card-person"><span className="ft3-light-card-icon" aria-hidden="true"><FuelTrackIcon name={r.type==="vehicle"?"fuel":"package-search"} /></span><div><span className="ft3-light-card-overline">FUEL REQUEST</span><h3>{r.requestor}</h3></div></div><span className="ft3-light-card-tags"><WaitBadge hours={waited}/><span className="ft3-light-card-type">{r.type==="vehicle"?"Vehicle":"Container"}</span></span></div>
  <div className="ft3-light-card-info"><div><span>Reference</span><strong>{r.reference}</strong></div><div><span>Submitted</span><strong>{displayDate(r.createdAt)}</strong></div></div>
  {r.purpose?<div className="ft3-light-purpose"><span>Request purpose</span><p>{r.purpose}</p></div>:null}
  <div className="ft3-light-card-status"><span className={"ft3-light-state"+(awaiting?" is-awaiting":"")}><FuelTrackIcon name="circle-dot" /> {r.status}</span></div>
  {canDelete?<Button variant="outline" size="sm" type="button" data-action="ft3-delete-one" data-id={r.id}><FuelTrackIcon name="remove" /> Delete request</Button>:null}
  {canAct?(awaiting?<Button variant="default" className="ft3-light-mark" type="button" data-action="ft3-mark-refueled" data-id={r.id}><FuelTrackIcon name="check" /> Mark as Refueling Done</Button>:<Button variant="default" className="ft3-light-mark" type="button" data-action="ft3-open-receipt" data-id={r.id}><FuelTrackIcon name="receipt" /> Enter Refueling &amp; Receipt Details</Button>):<p className="ft3-light-action-note" role="status">{isOwner?"Only the request owner can process this request.":"Signed Admin access and a current request revision are required to process this request."}</p>}
 </article>;
}
function CompletedRow({request:r,actionEnabled,deleteEnabled,receiptLink,selectedIds,onSelectionChange}:{request:FuelTrackLightFuelsModel["recent"][number];actionEnabled:boolean;deleteEnabled?:boolean;receiptLink:FuelTrackReceiptLink|null;selectedIds:string[];onSelectionChange?:(requestId:string,checked:boolean)=>void}){
 const ready=receiptLink?.requestId===r.id&&receiptLink.expiresAt>Date.now()&&typeof receiptLink.href==="string"&&/^https:\/\//.test(receiptLink.href);
 return <tr className="ft3-light-history-row">
  {deleteEnabled?<td data-label="Select"><input type="checkbox" data-ft3-delete-select="" data-id={r.id} checked={selectedIds.includes(r.id)} onChange={event=>onSelectionChange?.(r.id,event.currentTarget.checked)} data-ft3-react-delete-select="" aria-label={"Select completed request from "+r.requestor}/></td>:null}<td data-label="Requestor"><div className="ft3-light-history-person"><span className="ft3-light-history-avatar" aria-hidden="true"><FuelTrackIcon name="circle-check" /></span><div><strong>{r.requestor}</strong><small>Fuel transaction</small></div></div></td>
  <td data-label="Vehicle / Container"><span className="ft3-light-history-reference">{r.reference}</span></td>
  <td data-label="Completed"><time dateTime={r.completedAt}>{displayDate(r.completedAt)}</time></td>
  <td data-label="Receipt"><div className="ft3-light-history-actions">{actionEnabled&&r.actionable!==false?<><Button variant="outline" size="sm" type="button" className="ft3-light-history-action" data-action="ft3-attach-receipt" data-id={r.id}>Attach receipt if missing</Button>{ready?<a className="ft3-light-history-action is-primary" href={receiptLink.href} target="_blank" rel="noopener noreferrer" aria-label={"Open private receipt for "+r.requestor}>Open receipt</a>:<Button variant="outline" size="sm" type="button" className="ft3-light-history-action is-primary" data-action="ft3-view-receipt" data-id={r.id}>Get receipt link</Button>}<Button variant="outline" size="sm" type="button" className="ft3-light-history-action" data-action="ft3-verify-receipt" data-id={r.id}>Verify file</Button>{deleteEnabled?<Button variant="outline" size="sm" type="button" className="ft3-light-history-action" data-action="ft3-delete-one" data-id={r.id}><FuelTrackIcon name="remove" /> Delete</Button>:null}</>:<span className="ft3-light-history-unavailable">Only the request owner or Admin can access this receipt</span>}</div></td>
 </tr>;
}
function RefuelingDialog({model,dialog,busy}:{model:FuelTrackLightFuelsModel|null;dialog:FuelTrackRefuelingDialog|null;busy:boolean}){
 if(!model||!dialog||!["confirm","details"].includes(dialog.stage))return null;
 const request=model.queue.find(item=>item.id===dialog.id),step=dialog.stage==="confirm"?1:2;
 if(!request||request.actionable===false||!Number.isSafeInteger(request.revision)||(request.revision??0)<1||(step===1&&request.status!=="Awaiting Refueling")||(step===2&&request.status!=="Refueling Done"))return null;
 const receipt=step===2;
 const registered=dialog.receiptRegistered===true;
 const photoRequired=dialog.receiptRequired!==false&&!registered;
 const draft=dialog.draft;
 const selected=!registered&&!!draft?.receiptFile;
 return <div className="ft3-refuel-overlay" data-ft3-refuel-overlay=""><section className="ft3-refuel-dialog" role="dialog" aria-modal="true" aria-labelledby="ft3-refuel-title" aria-describedby="ft3-refuel-subtitle" tabIndex={-1}>
  <header className="ft3-refuel-dialog-header"><div><span className="ft3-refuel-kicker">FUELTRACK+ · LIGHTFUELS</span><h2 id="ft3-refuel-title">{receipt?"Enter Refueling & Receipt Details":"Mark as Refueling Done"}</h2><p id="ft3-refuel-subtitle">Step {step} of 2 — {receipt?"record final transaction details":"confirm the physical refueling"}</p></div><button type="button" className="ft3-refuel-close" data-action="ft3-refuel-cancel" aria-label="Close refueling dialog" disabled={busy}><FuelTrackIcon name="x" /></button></header>
  <div className="ft3-refuel-dialog-body">
   <div className="ft3-refuel-person"><span className="ft3-refuel-person-icon" aria-hidden="true"><FuelTrackIcon name={request.type==="vehicle"?"fuel":"package-search"} /></span><div><strong>{request.requestor}</strong><small>{request.reference} · {request.type==="vehicle"?"Vehicle":"Container"}</small></div></div>
   {request.purpose?<div className="ft3-light-purpose"><span>Request purpose</span><p>{request.purpose}</p></div>:null}
   <div className="ft3-refuel-progress" aria-label="Refueling workflow progress"><span className="is-complete">Pending</span><span className="is-complete">Awaiting Refueling</span><span className={receipt?"is-complete":"is-current"}>Refueling Done</span><span className={receipt?"is-current":""}>Processed</span></div>
   {receipt?<><div className="ft3-refuel-confirmation is-done" role="status">✓ Refueling completed — enter the final transaction details.</div>
    <form id="ft3-refuel-details-form" className="ft3-light-receipt-form" data-ft3-receipt={request.id}>
     <div className="ft3-refuel-field"><label htmlFor="ft3-refuel-amount">Actual Amount <span className="ft3-refuel-required" aria-label="required">*</span></label><div className="ft3-refuel-input-wrap"><span className="ft3-refuel-unit" aria-hidden="true">₱</span><Input id="ft3-refuel-amount" name="amount" type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="0.00" defaultValue={draft?.amount??""} required/></div><small>Enter the actual cost of this refueling.</small></div>
     <div className="ft3-refuel-quick" aria-label="Suggested amounts">{[500,1000,1500,2000,2500,3000].map(n=><button key={n} type="button" data-action="ft3-refuel-amount" data-value={n}>₱{n.toLocaleString("en-PH")}</button>)}</div>
     <div className="ft3-refuel-field"><label htmlFor="ft3-refuel-receipt-number">Invoice / Receipt Number <span className="ft3-refuel-optional">Optional</span></label><Input id="ft3-refuel-receipt-number" name="receiptNumber" type="text" maxLength={120} placeholder="e.g. INV-2026-001" autoComplete="off" defaultValue={draft?.receiptNumber??""}/></div>
     <div className="ft3-refuel-field"><label htmlFor="ft3-refuel-liters">Fuel Quantity <span className="ft3-refuel-required" aria-label="required">*</span></label><div className="ft3-refuel-input-wrap"><Input id="ft3-refuel-liters" name="liters" type="number" min="0.001" step="0.001" inputMode="decimal" placeholder="0.000" defaultValue={draft?.liters??""} required/><span className="ft3-refuel-unit" aria-hidden="true">L</span></div><small>Actual fuel dispensed, in liters.</small></div>
     <div className="ft3-refuel-quick" aria-label="Suggested quantities">{[5,10,15,20,25,50].map(n=><button key={n} type="button" data-action="ft3-refuel-liters" data-value={n}>{n}L</button>)}</div>
     <div className="ft3-refuel-field ft3-refuel-upload"><label htmlFor="ft3-refuel-photo">Receipt / Photo {photoRequired?<span className="ft3-refuel-required" aria-label="required">*</span>:<span className="ft3-refuel-optional">{registered?"Already attached · Private":"Optional · Private"}</span>}</label><div className="ft3-refuel-upload-surface"><span className="ft3-refuel-upload-icon" aria-hidden="true"><FuelTrackIcon name="receipt" /></span><div className="ft3-refuel-upload-copy"><strong>{registered?"Existing receipt retained":selected?"Selected image retained for retry":"Attach receipt image"}</strong><small>{photoRequired?"Required to complete · ":""}JPG, PNG or WebP · up to 5 MB</small></div><Input id="ft3-refuel-photo" name="receiptPhoto" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Choose a private receipt image" required={photoRequired&&!selected}/></div></div>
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
export function FuelTrackLightFuels({model,actionEnabled,deleteEnabled=false,receiptLink,dialog,busy,approvals=null,approvalActionEnabled=false,selectedIds=[],deleteConfirm=null,cleanupPendingCount=0,onSelectionChange}:Props){
 const isOwner=model?.role==="User";
 const [query,setQuery]=useState("");
 const [kind,setKind]=useState<"all"|"vehicle"|"container">("all");
 const [historyOpen,setHistoryOpen]=useState(false);
 const needle=query.trim().toLocaleLowerCase();
 const queue=useMemo(()=>{
  const rows=model?.queue??[];
  return rows.filter(r=>(kind==="all"||r.type===kind)&&
   (!needle||[r.requestor,r.reference,r.status,r.purpose??""].join(" ").toLocaleLowerCase().includes(needle)));
 },[model,kind,needle]);
 const filtered=!!model&&queue.length!==model.queue.length;
 return <>
  <section className="ft3-light ft3-react-section" aria-labelledby="ft3-light-heading">
   <header className="ft3-light-head"><div><h2 id="ft3-light-heading">LightFuels</h2><p>{model?model.activeCount+" in queue · "+model.processedCount+" processed":"Queue and processing data unavailable"}</p></div><div className="ft3-light-head-actions">{deleteEnabled?<><Button variant="outline" size="sm" type="button" data-action="ft3-delete-select-all">Select All</Button><Button variant="outline" size="sm" type="button" data-action="ft3-delete-clear" disabled={!selectedIds.length}>Clear</Button><Button variant="destructive" size="sm" type="button" data-action="ft3-delete-selected" disabled={!selectedIds.length||busy}><FuelTrackIcon name="remove" /> Delete Selected ({selectedIds.length})</Button></>:null}<Button variant="outline" size="sm" type="button" data-action="refresh-board"><FuelTrackIcon name="refresh-cw" /> Refresh</Button>{deleteEnabled&&cleanupPendingCount>0?<Button variant="destructive" size="sm" type="button" data-action="ft3-delete-cleanup-retry" disabled={busy}>Retry receipt cleanup ({cleanupPendingCount})</Button>:null}</div></header>
   <aside className="ft3-light-reminder"><strong><FuelTrackIcon name="info" /> {isOwner?"Your refueling reminder":"Fuel attendant reminder"}</strong><p>{isOwner?"After approval, mark your own request Refueling Done, record the actual amount and fuel quantity, and attach your receipt.":"Mark a request as Refueling Done only after physical refueling. Then record required receipt and refueling details."}</p></aside>
   {model&&model.overdueCount!==null&&model.overdueCount>0?<p className="ft3-light-warning">{model.overdueCount} overdue requests require attention</p>:null}
   <div className="ft3-light-metrics"><Metric label="Active Queue" icon="activity" tone="queue" value={model?model.activeCount:"—"}/><Metric label="Session Done" icon="circle-check" tone="done" value={model?(model.completedToday??"—"):"—"}/><Metric label="Total Processed" icon="chart-no-axes-column" tone="processed" value={model?model.processedCount:"—"}/></div>
   {!model?<p className="ft3-light-unavailable" role="status">The signed LightFuels queue and refueling workflow are not connected. No request or completion totals are inferred from Board items, and no refueling operation was attempted.</p>:model.activeCount===0?<div className="ft3-light-empty"><h3>{"Queue clear"}</h3><p>{"No requests awaiting refueling."}</p></div>:<>
    <div className="ft3-light-queue-head"><div><span>ACTIVE REQUESTS</span><h3>Refueling queue</h3></div><strong>{model.activeCount} awaiting processing</strong></div>
    <div className="ft3-light-queue-tools" role="search">
     <label className="ft3-light-search" htmlFor="ft3-light-search"><FuelTrackIcon name="search" /><Input id="ft3-light-search" type="search" maxLength={120} value={query} placeholder="Search queue…" aria-label="Search the refueling queue" onChange={event=>setQuery(event.currentTarget.value)}/></label>
     <div className="ft3-light-kinds" role="group" aria-label="Filter the queue by request type">
      {([["all","All"],["vehicle","Vehicle"],["container","Container"]] as const).map(([key,label])=>
       <button key={key} type="button" className={cn("ft3-light-kind",kind===key&&"is-active")} aria-pressed={kind===key} onClick={()=>setKind(key)}>{label}</button>)}
     </div>
    </div>
    {queue.length?<div className="ft3-light-queue">{queue.map(r=><QueueCard key={r.id} request={r} actionEnabled={actionEnabled} deleteEnabled={deleteEnabled} isOwner={isOwner} selectedIds={selectedIds} onSelectionChange={onSelectionChange}/>)}</div>:
     <div className="ft3-light-empty"><h3>No matching requests</h3><p>No request in the refueling queue matches this search or type filter.</p></div>}
    {filtered?<p className="ft3-light-filter-note" role="status">Showing {queue.length} of {model.queue.length} loaded queue records.</p>:null}
    {model.activeCount>model.queue.length?<p className="ft3-light-filter-note">More queue records require a signed paginated response.</p>:null}
   </>}
   <PendingApprovals approvals={approvals} actionEnabled={approvalActionEnabled} busy={busy}/>
   <section className="ft3-light-completed" aria-labelledby="ft3-light-history-title"><header className="ft3-light-history-head"><div><span className="ft3-light-history-eyebrow">TRANSACTION HISTORY</span><h3 id="ft3-light-history-title">Recently Completed</h3><p>Latest verified fuel transactions</p></div><div className="ft3-light-history-head-actions">{model?<span className="ft3-light-history-count">{model.processedCount} processed</span>:null}{model&&model.recent.length?<Button variant="outline" size="sm" type="button" aria-expanded={historyOpen} onClick={()=>setHistoryOpen(open=>!open)}><FuelTrackIcon name={historyOpen?"chevron-left":"chevron-right"} /> {historyOpen?"Hide history":"Load history"}</Button>:null}</div></header>
    {model&&model.recent.length&&!historyOpen?<p className="ft3-light-history-hint">Choose “Load history” to review the latest {model.recent.length} completed fuel transactions.</p>:null}
    {model&&model.recent.length&&historyOpen?<div className="ft3-light-table-scroll"><table className="ft3-light-history-table"><thead><tr>{deleteEnabled?<th scope="col">Select</th>:null}<th scope="col">Requestor</th><th scope="col">Vehicle / Container</th><th scope="col">Completed</th><th scope="col">Receipt</th></tr></thead><tbody>{model.recent.map(r=><CompletedRow key={r.id} request={r} actionEnabled={actionEnabled} deleteEnabled={deleteEnabled} receiptLink={receiptLink} selectedIds={selectedIds} onSelectionChange={onSelectionChange}/>)}</tbody></table></div>:model&&model.recent.length?null:<div className="ft3-light-completed-empty"><FuelTrackIcon name="circle-check" /><p>{model?"No completed transactions in the verified response.":"Completed records unavailable without a signed service."}</p></div>}
   </section>
   <details className="ft3-light-guide"><summary>Refueling workflow requirements</summary><div className="ft3-light-guide-steps"><section><h3>1. Mark as Refueling Done</h3><p>{isOwner?"After approval, mark only your own request as Refueling Done.":"Confirm physical refueling is complete. This transition requires an authorized, audited server operation."}</p></section><section><h3>2. Enter Refueling &amp; Receipt Details</h3><p>Record the actual amount and fuel quantity. The invoice or receipt number and receipt photo remain optional.</p><p>{isOwner?"Attach the receipt to your own request in LightFuels.":"Complete the signed form inside the Refueling Done request card. Private receipt uploads are attached to the verified Board request."}</p></section></div></details>
  </section>
  {deleteConfirm?<div className="ft3-refuel-overlay" role="presentation"><section className="ft3-refuel-dialog" role="alertdialog" aria-modal="true" aria-labelledby="ft3-delete-title"><header className="ft3-refuel-dialog-header"><div><span className="ft3-refuel-kicker">FUELTRACK+ · ADMIN</span><h2 id="ft3-delete-title">Permanently delete {deleteConfirm.ids.length===1?"this request":"selected requests"}?</h2><p>This action cannot be undone. Associated Board records and receipt files will also be deleted.</p></div></header><div className="ft3-refuel-dialog-footer"><Button variant="outline" type="button" data-action="ft3-delete-cancel" disabled={busy}>Cancel</Button><Button variant="destructive" type="button" data-action="ft3-delete-confirm" disabled={busy}>{busy?"Deleting…":"Permanently Delete"}</Button></div></section></div>:null}
  <RefuelingDialog model={model} dialog={dialog} busy={busy}/>
 </>;
}
