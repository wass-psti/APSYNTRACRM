import {memo,useSyncExternalStore} from 'react';
import {Calculator,CalendarDays,Download,FileText,Paperclip,Plus,Receipt,Trash2} from 'lucide-react';
type Row={key:number;description:string;receiptDate:string;requestedAmount:string;amount:string;vendor:string;orInvoiceNo:string;vendorAddress:string;vendorTin:string};
type HistoryEntry={id:string;totalSpent:string;cumulativeSpentAmount?:string;remainingAmount?:string;notes?:string;submittedAt:string;reviewedAt?:string|null;items:Array<{description:string;amount:string}>;attachments?:Array<{name?:string;size?:number}>};
type SavedFile={id:string;name:string;available:boolean};
type Model={items:Row[];notes:string;files:File[];busy:boolean;attempted:boolean;completed:boolean;error:string;downloadId:string|null};
type Variance={label:string;amount:string}|null;
type Calculation={valid:boolean;reconciliation:{totalSpent:string;balanceLabel:string;balanceAmount:string}|null;allocation:{allocatedAmount:string;allocationLabel:string;allocationDifference:string;rows:Variance[]}|null};
type Session={snapshot:{requestedAmount:string;spentAmount:string;remainingAmount:string;submissionCount:number;reconciliationState?:string;submissions?:HistoryEntry[]};
 saved:SavedFile[];extended:boolean;fileLimit:number;read:()=>Model;subscribe:(listener:()=>void)=>()=>void;calculation:()=>Calculation;
 edit:(key:number,field:keyof Omit<Row,'key'>,value:string)=>void;add:()=>void;remove:(key:number)=>void;setNotes:(value:string)=>void;
 addFiles:(files:FileList|File[])=>void;removeFile:(index:number)=>void;commit:()=>Promise<void>;getFile:(id:string)=>Promise<void>;cancel:()=>void};
const money=(value:string)=>'₱'+value;
function Metric({label,value,tone=''}:{label:string;value:string;tone?:string}){
 return <div className={'frt-inline-liquidation-metric '+tone}><span>{label}</span><strong>{value}</strong></div>;
}
const Expense=memo(function Expense({row,index,session,locked,canRemove,variance}:{row:Row;index:number;session:Session;locked:boolean;canRemove:boolean;variance:Variance}){
 const field=(key:keyof Omit<Row,'key'>,label:string,placeholder:string,maxLength:number,required=false,kind='text')=><label className="field">
  {label}{required&&<span aria-hidden="true"> *</span>}
  <input name={'receipt_'+index+'_'+key} data-frt-receipt={key} type={kind} value={row[key]} placeholder={placeholder} maxLength={maxLength}
   required={required} disabled={locked} inputMode={key==='amount'||key==='requestedAmount'?'decimal':undefined}
   onChange={event=>session.edit(row.key,key,event.target.value)}/>
 </label>;
 return <fieldset className="frt-inline-expense" disabled={locked}>
  <legend>Expense Item {index+1}</legend>
  <button type="button" className="secondary frt-inline-remove" aria-label={'Remove expense '+(index+1)} disabled={!canRemove||locked} onClick={()=>session.remove(row.key)}><Trash2 size={16}/></button>
  <label className="field">Expense Description <span aria-hidden="true">*</span>
   <textarea rows={3} name={'receipt_'+index+'_description'} data-frt-receipt="description" value={row.description}
    placeholder="Describe the expense item..." maxLength={500} required disabled={locked} onChange={event=>session.edit(row.key,'description',event.target.value)}/>
  </label>
  <div className="frt-inline-expense-amounts">
   {session.extended&&field('requestedAmount','Amount Requested (optional)','0.00',24)}
   {field('amount','Amount Spent','0.00',24,true)}
  </div>
  {session.extended&&<p className="muted frt-inline-expense-variance">{variance?'Allocation variance: '+variance.label+' — '+money(variance.amount):'Allocation variance: not allocated'}</p>}
  {field('receiptDate','Receipt Date','',10,true,'date')}
  <h4>Vendor Information</h4>
  {field('vendor','Vendor Name','Vendor/supplier name',250)}
  {field('orInvoiceNo','OR / Invoice Number','Official receipt or invoice number',150)}
  {session.extended&&<>{field('vendorAddress','Vendor Address','Complete vendor address',500)}{field('vendorTin','Vendor TIN Number','Tax Identification Number',100)}</>}
 </fieldset>;
});
export function FundTrackerInlineLiquidation({session}:{session:Session}){
 const model=useSyncExternalStore<Model>(session.subscribe,session.read,session.read);
 const {snapshot,saved,extended}=session;
 const calc=session.calculation();
 const balance=calc.reconciliation;
 const locked=model.busy||model.attempted||model.completed;
 const prior=String(snapshot.remainingAmount||'0.00'),priorLabel=prior.startsWith('-')?'Excess':prior==='0.00'?'Balanced':'To Return';
 return <form className="frt-inline-liquidation-workspace" data-frt-inline-liquidation-form onSubmit={event=>{event.preventDefault();void session.commit();}}>
  <header><Receipt size={21}/><div><h3>Submit Fund Liquidation</h3><p>Complete expense and receipt information for this request.</p></div></header>
  <div className="frt-inline-expense-list" data-frt-receipt-list>
   {model.items.map((row:Row,index:number)=><Expense key={row.key} row={row} index={index} session={session} locked={locked} canRemove={model.items.length>1} variance={calc.allocation?.rows[index]||null}/>)}
  </div>
  <button type="button" className="secondary frt-inline-add" disabled={locked||model.items.length>=100} onClick={()=>session.add()}><Plus size={18}/>Add Another Expense</button>
  {extended&&<section className="frt-inline-supporting-documents">
   <h4><Paperclip size={17}/>Supporting Documents (Receipts, Invoices, OR)</h4>
   <label className="field">Upload receipts and invoices that support your liquidation expenses
    <input type="file" multiple accept="image/*,application/pdf,.pdf" data-frt-liquidation-files disabled={locked||saved.length+model.files.length>=session.fileLimit}
     onChange={event=>{session.addFiles(event.target.files||[]);event.target.value='';}}/>
   </label>
   <p className="muted">{saved.length+model.files.length} of {session.fileLimit} documents · Images or PDFs up to 15 MiB each. Previously saved receipts remain available.</p>
   <ul className="frt-inline-files">
    {saved.map((file:SavedFile)=><li key={file.id}><FileText size={16}/><span>{file.name}</span><button type="button" className="secondary" disabled={!file.available||model.busy||!!model.downloadId} onClick={()=>void session.getFile(file.id)}><Download size={16}/>Download</button></li>)}
    {model.files.map((file:File,index:number)=><li key={index}><FileText size={16}/><span>{file.name}</span><button type="button" className="secondary" disabled={locked} aria-label={'Remove '+file.name} onClick={()=>session.removeFile(index)}><Trash2 size={16}/></button></li>)}
   </ul>
  </section>}
  <label className="field">Notes for this submission (optional)<textarea name="frtLiquidationNotes" maxLength={2000} rows={2} value={model.notes} disabled={locked} onChange={event=>session.setNotes(event.target.value)}/></label>
  <section className="frt-inline-liquidation-summary" aria-label="Signed liquidation totals">
   <h4><Calculator size={18}/>Liquidation Summary</h4>
   <div className="frt-inline-liquidation-metrics">
    <Metric label="Total Requested" value={money(snapshot.requestedAmount)}/>
    <Metric label="Cumulative submitted" value={money(snapshot.spentAmount)}/>
    <Metric label="Total Spent (this submission)" value={balance?money(balance.totalSpent):'Incomplete receipts'}/>
    <Metric label={balance?balance.balanceLabel:priorLabel} value={money(balance?balance.balanceAmount:prior.replace(/^-/,'') )} tone={balance?.balanceLabel==='Balanced'?'is-balanced':''}/>
    <Metric label="Submissions" value={String(snapshot.submissionCount)}/>
    <Metric label="Reconciliation" value={({NOT_SUBMITTED:'Not submitted',BALANCED:'Balanced',UNLIQUIDATED:'Unliquidated',OVERAGE_RECORDED:'Overage recorded'} as Record<string,string>)[snapshot.reconciliationState||'']||'Status unavailable'}/>
   </div>
   {calc.allocation&&<p className="muted">Expense allocations: {money(calc.allocation.allocatedAmount)} · {calc.allocation.allocationLabel} — {money(calc.allocation.allocationDifference)}. The signed original request amount is unchanged.</p>}
  </section>
  {!!snapshot.submissions?.length&&<section className="frt-inline-liquidation-history"><h4><CalendarDays size={17}/>Previous Submissions ({snapshot.submissionCount})</h4>
   {snapshot.submissions!.map((entry:HistoryEntry)=><article key={entry.id}><strong>{money(entry.totalSpent)} · {entry.reviewedAt?'Reviewed':'Awaiting review'}</strong><time dateTime={entry.submittedAt}>{new Date(entry.submittedAt).toLocaleString('en-PH')}</time>
    <div className="frt-inline-history-balances">
     {entry.cumulativeSpentAmount&&<span>Cumulative submitted <strong>{money(entry.cumulativeSpentAmount)}</strong></span>}
     {entry.remainingAmount&&<span>Remaining <strong>{money(entry.remainingAmount)}</strong></span>}
    </div>
    {entry.notes&&<p className="frt-inline-history-notes">{entry.notes}</p>}
    <ul>{entry.items.map((item,index:number)=><li key={index}>{item.description} · {money(item.amount)}</li>)}</ul>
    {!!entry.attachments?.length&&<ul>{entry.attachments.map((file,index)=><li key={index}><Paperclip size={14}/>{file.name||'Supporting document'}{file.size?' · '+file.size+' bytes':''}</li>)}</ul>}
   </article>)}
  </section>}
  {model.error&&<p role="alert" className="frt-inline-error">{model.error}</p>}
  {model.completed&&<p role="status">Liquidation saved and verified.</p>}
  <div className="frt-inline-liquidation-actions">
   <button type="button" className="secondary" disabled={model.busy} onClick={()=>session.cancel()}>Cancel</button>
   <button type="submit" className="primary frt-reference-primary" disabled={!calc.valid||model.busy||model.completed}>{model.busy?'Submitting…':model.attempted?'Retry Submission':'Submit Liquidation'}</button>
  </div>
 </form>;
}
