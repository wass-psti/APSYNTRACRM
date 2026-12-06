"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {Select} from "@/components/ui/select";
import {Field} from "@/components/native-inventory-editors";
import type {OperationState} from "@/components/native-inventory-operations";
import {inventoryErrorMessage,normalizeMovementQuantity,referencePath,type Company,type CompanyFilter,type Item,
  type NativeInventoryRepository,type PurchaseAction,type PurchaseInput,type PurchaseLineInput,type PurchaseRecord,
  type PurchaseReceiptInput,type PurchaseContextKind,type PurchaseContextChoice,type PurchaseCloseInput,type PurchaseSource,type PurchaseHistoryRecord,type ReferenceRecord} from "@/lib/native-inventory";

type Props={repository:NativeInventoryRepository;company:CompanyFilter;operation:OperationState;
  onOperation:(state:OperationState)=>void;onCommitted:()=>void};
type Pending=NonNullable<OperationState["pending"]>;
type DraftLine=PurchaseLineInput&{key:number};
const currencies=["PHP","USD","EUR","JPY","SGD","GBP","AUD","CNY"];
const value=(f:FormData,name:string)=>String(f.get(name)??"").trim();
const positive=(input:string)=>{const result=normalizeMovementQuantity(input);if(result.startsWith("-"))throw Error("Enter a positive quantity.");return result;};
function unitPrice(input:string){
  if(!/^\d{1,14}(?:\.\d{1,4})?$/.test(input))throw Error("Enter a non-negative unit price with at most four decimal places.");
  const [whole,fraction=""]=input.split(".");return whole+"."+fraction.padEnd(4,"0");
}
function blankLine(key:number):DraftLine{return {key,item_id:"",location_id:"",quantity:"",unit_price:""};}
function itemLabel(items:Item[],id:string){const i=items.find(x=>x.id===id);return i?i.company_code+" · "+i.sku+" — "+i.name:id;}
function errorMessage(e:unknown){return e instanceof Error&&e.message.startsWith("Enter ")?e.message:inventoryErrorMessage(e);}
function rejected(e:unknown){const x=e as {code?:string;status?:number}|null;
  return !!x&&(["22023","22P02","23503","23505","23514","22003","PT409","42501"].includes(x.code??"")||[400,401,403,409,422].includes(x.status??0));}

function ContextPicker({repository,kind,company,sourceId,selected,onSelect}:{repository:NativeInventoryRepository;kind:PurchaseContextKind;company:Company;sourceId:string;selected:PurchaseContextChoice|null;onSelect:(value:PurchaseContextChoice|null)=>void}){
  const [query,setQuery]=useState(""),[rows,setRows]=useState<PurchaseContextChoice[]>([]),[message,setMessage]=useState(""),[loading,setLoading]=useState(false);
  const generation=useRef(0);
  const title=kind==="rfq"?"Selected RFQ quotation":kind==="client"?"Customer PO (context only)":"Fund request (context only)";
  async function lookup(){
    const request=++generation.current;setLoading(true);setMessage("");
    try{const result=await repository.purchaseContext(kind,company,sourceId||null,query);
      if(generation.current!==request)return;setRows(result.records);
      if(!result.sourceAvailable)setMessage("Source records unavailable under existing application access.");
      else if(!result.records.length)setMessage("No matching source records.");
    }catch(e){if(generation.current===request)setMessage(errorMessage(e));}
    finally{if(generation.current===request)setLoading(false);}
  }
  useEffect(()=>()=>{generation.current++;},[repository,kind,company,sourceId]);
  const key=(x:PurchaseContextChoice)=>x.id+":"+String(x.record_kind??x.revision??"");
  return <div className="space-y-2 rounded border border-border p-2"><strong className="text-sm">{title}</strong>
    {kind!=="rfq"&&<Field label={"Search "+title}><input className="control" value={query} onChange={e=>setQuery(e.target.value)} maxLength={120}/></Field>}
    <Button type="button" variant="outline" disabled={loading||(kind==="rfq"?!sourceId:query.trim().length<2)} onClick={()=>void lookup()}>Find {title}</Button>
    <Field label={title}><Select aria-label={title} value={selected?key(selected):""} onChange={e=>onSelect(rows.find(x=>key(x)===e.target.value)??null)}>
      <option value="">No reference</option>{selected&&!rows.some(x=>key(x)===key(selected))&&<option value={key(selected)}>{selected.title}</option>}
      {rows.map(x=><option key={key(x)} value={key(x)}>{x.title}</option>)}</Select></Field>
    {message&&<p className="text-xs" role="status">{message}</p>}
  </div>;
}
function PurchaseForm({repository,company,items,locations,suppliers,existing,disabled,onCancel,onSave}:{
  repository:NativeInventoryRepository;
  company:CompanyFilter;items:Item[];locations:ReferenceRecord[];suppliers:ReferenceRecord[];existing?:PurchaseRecord;
  disabled:boolean;onCancel:()=>void;onSave:(record:PurchaseInput)=>void}){
  const [rfq,setRfq]=useState<PurchaseContextChoice|null>(null),[client,setClient]=useState<PurchaseContextChoice|null>(null),[fund,setFund]=useState<PurchaseContextChoice|null>(null);
  const [supplierId,setSupplierId]=useState(existing?.supplier_id??""),[sourceId,setSourceId]=useState("");
  const [sources,setSources]=useState<PurchaseSource[]>([]),[sourceCursor,setSourceCursor]=useState<string|null>(null);
  const [sourceNotice,setSourceNotice]=useState(""),[sourceLoading,setSourceLoading]=useState(false),sourceGeneration=useRef(0);
  useEffect(()=>{
    const request=++sourceGeneration.current;setSourceId("");setRfq(null);setSources([]);setSourceCursor(null);setSourceNotice("");setSourceLoading(false);
    if(existing||!supplierId)return;
    setSourceLoading(true);
    void repository.purchaseSources(supplierId).then(result=>{
      if(sourceGeneration.current!==request)return;
      setSources(result.records);setSourceCursor(result.nextCursor);
      if(!result.sourceAvailable)setSourceNotice("Existing supplier PO records are unavailable under your current board access.");
    }).catch(e=>{if(sourceGeneration.current===request)setSourceNotice(errorMessage(e));})
      .finally(()=>{if(sourceGeneration.current===request)setSourceLoading(false);});
    return()=>{sourceGeneration.current++;};
  },[repository,supplierId,existing]);
  async function moreSources(){
    if(sourceLoading||!sourceCursor)return;const request=sourceGeneration.current;setSourceLoading(true);
    try{const result=await repository.purchaseSources(supplierId,sourceCursor);if(sourceGeneration.current===request){setSources(old=>[...old,...result.records]);setSourceCursor(result.nextCursor);}}
    catch(e){if(sourceGeneration.current===request)setSourceNotice(errorMessage(e));}
    finally{if(sourceGeneration.current===request)setSourceLoading(false);}
  }
  const [selectedCompany,setCompany]=useState<Company>(existing?.company_code??(company==="PSTI"?"PSTI":"WASS"));
  const [lines,setLines]=useState<DraftLine[]>(existing?existing.lines.map((l,i)=>({key:i+1,item_id:l.item_id,location_id:l.location_id,quantity:l.quantity,unit_price:l.unit_price})):[blankLine(1)]);
  const sequence=useRef(lines.length+1);
  const [error,setError]=useState("");
  function update(key:number,patch:Partial<PurchaseLineInput>){setLines(old=>old.map(l=>l.key===key?{...l,...patch}:l));}
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(disabled)return;const data=new FormData(e.currentTarget);setError("");
    try{
      const supplier=supplierId;
      if(!supplier||!lines.length)throw Error("Enter a supplier and at least one item line.");
      const record:PurchaseInput={company_code:selectedCompany,supplier_id:supplier,
        order_number:value(data,"order_number"),currency:value(data,"currency"),order_date:value(data,"order_date"),expected_date:value(data,"expected_date"),
        lines:lines.map(l=>({item_id:l.item_id,location_id:l.location_id,quantity:positive(l.quantity),unit_price:unitPrice(l.unit_price)}))};
      if(sourceId&&!existing)record.supplier_po_id=sourceId;
      if(!existing&&(rfq||client||fund))record.context={...(rfq?{rfq_id:rfq.id,rfq_revision:rfq.revision!}:{}),...(client?{client_po_id:client.id,client_po_kind:client.record_kind!}:{}),...(fund?{fund_request_id:fund.id}:{})};
      onSave(record);
    }catch(e){setError(errorMessage(e));}
  }
  return <Card className="space-y-3">
    <h2 className="text-lg font-semibold">{existing?"Edit purchase draft":"New purchase"}</h2>
    <form onSubmit={submit} className="space-y-3">
      <fieldset disabled={disabled} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Purchasing company"><Select aria-label="Purchasing company" value={selectedCompany} disabled={!!existing||company!=="ALL"} onChange={e=>{setCompany(e.target.value as Company);setFund(null);setLines([blankLine(sequence.current++)]);}}><option>WASS</option><option>PSTI</option></Select></Field>
          <Field label="Supplier"><Select aria-label="Supplier" name="supplier_id" value={supplierId} onChange={e=>setSupplierId(e.target.value)} required disabled={!!existing}><option value="">Select supplier</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
          <Field label="Purchase / fulfillment reference"><input className="control" name="order_number" defaultValue={existing?.order_number??""} required maxLength={120}/></Field>
          <Field label="Currency"><Select aria-label="Currency" name="currency" defaultValue={existing?.currency??"PHP"}>{currencies.map(c=><option key={c}>{c}</option>)}</Select></Field>
          <Field label="Order date"><input className="control" type="date" name="order_date" required defaultValue={existing?.order_date??""}/></Field>
          <Field label="Expected delivery"><input className="control" type="date" name="expected_date" required defaultValue={existing?.expected_date??""}/></Field>
          {!existing&&<div className="space-y-1"><Field label="Existing Supplier PO (optional)"><Select aria-label="Existing Supplier PO" value={sourceId} disabled={sourceLoading||!supplierId} onChange={e=>{setSourceId(e.target.value);setRfq(null);}}>
          <option value="">Independent replenishment purchase</option>{sources.map(s=><option key={s.id} value={s.id} disabled={s.linked}>{s.title} · {s.linked?"Already linked":s.approved?"Approved":"Not approved"}</option>)}</Select></Field>
          {sourceCursor&&<Button type="button" variant="outline" disabled={sourceLoading} onClick={()=>void moreSources()}>Load more supplier POs</Button>}
          {sourceNotice&&<p className="text-xs">{sourceNotice}</p>}</div>}
        </div>
        <p className="text-xs text-muted-foreground">{existing?.source_linked?"Linked supplier PO. Source identity remains unchanged.":"Use a supplier PO identity only for existing supplier-side procurement; never enter an Order Intake customer PO as receiving authority."}</p>
        {!existing&&<div className="grid gap-2 sm:grid-cols-2">
          {sourceId&&<ContextPicker key={"rfq:"+sourceId} repository={repository} kind="rfq" company={selectedCompany} sourceId={sourceId} selected={rfq} onSelect={setRfq}/>}
          <ContextPicker repository={repository} kind="client" company={selectedCompany} sourceId="" selected={client} onSelect={setClient}/>
          <ContextPicker key={"fund:"+selectedCompany} repository={repository} kind="fund" company={selectedCompany} sourceId="" selected={fund} onSelect={setFund}/>
        </div>}
        {lines.map((l,i)=><div key={l.key} className="rounded-lg border border-border p-3 space-y-2">
          <div className="flex items-center justify-between"><strong>Purchase line {i+1}</strong>{lines.length>1&&<Button type="button" variant="ghost" onClick={()=>setLines(old=>old.filter(x=>x.key!==l.key))}>Remove line {i+1}</Button>}</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={"Line "+(i+1)+" item"}><Select aria-label={"Line "+(i+1)+" item"} required value={l.item_id} onChange={e=>update(l.key,{item_id:e.target.value})}><option value="">Select item</option>{items.filter(x=>x.company_code===selectedCompany&&!x.archived_at).map(x=><option key={x.id} value={x.id}>{itemLabel(items,x.id)}</option>)}</Select></Field>
            <Field label={"Line "+(i+1)+" location"}><Select aria-label={"Line "+(i+1)+" location"} required value={l.location_id} onChange={e=>update(l.key,{location_id:e.target.value})}><option value="">Select location</option>{locations.filter(x=>x.company_code===selectedCompany).map(x=><option key={x.id} value={x.id}>{referencePath(locations,x.id)}</option>)}</Select></Field>
            <Field label={"Line "+(i+1)+" quantity"}><input className="control" inputMode="decimal" required value={l.quantity} onChange={e=>update(l.key,{quantity:e.target.value})}/></Field>
            <Field label={"Line "+(i+1)+" unit price"}><input className="control" inputMode="decimal" required value={l.unit_price} onChange={e=>update(l.key,{unit_price:e.target.value})}/></Field>
          </div>
        </div>)}
        <Button type="button" variant="outline" disabled={lines.length>=50} onClick={()=>setLines(old=>[...old,blankLine(sequence.current++)])}>Add purchase line</Button>
      </fieldset>
      {error&&<p role="alert" className="text-sm">{error}</p>}
      <div className="flex gap-2"><Button type="submit" disabled={disabled}>{existing?"Save purchase draft":"Create purchase"}</Button>{existing&&<Button type="button" variant="ghost" disabled={disabled} onClick={onCancel}>Cancel edit</Button>}</div>
    </form>
  </Card>;
}
function ReceivingForm({row,items,disabled,onReceive}:{row:PurchaseRecord;items:Item[];disabled:boolean;onReceive:(input:PurchaseReceiptInput)=>void}){
  const [error,setError]=useState("");
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(disabled)return;const f=new FormData(e.currentTarget);setError("");
    try{
      const lines=row.lines.flatMap(l=>{const raw=value(f,l.id);return raw?[{line_id:l.id,quantity:positive(raw)}]:[];});
      if(!lines.length)throw Error("Enter at least one received quantity.");
      onReceive({delivery_reference:value(f,"delivery_reference"),lines});
    }catch(e){setError(errorMessage(e));}
  }
  return <form onSubmit={submit} className="space-y-2 rounded-lg border border-border p-3">
    <h3 className="font-semibold">Receive delivery</h3>
    <fieldset disabled={disabled} className="space-y-2">
      <Field label="Delivery reference"><input className="control" required name="delivery_reference" maxLength={120}/></Field>
      {row.lines.filter(l=>l.quantity!==l.received).map(l=><Field key={l.id} label={"Receive line "+l.line_number+" · "+itemLabel(items,l.item_id)}>
        <input className="control" inputMode="decimal" name={l.id} placeholder="Leave blank if not delivered"/></Field>)}
    </fieldset>
    {error&&<p role="alert">{error}</p>}
    <Button type="submit" disabled={disabled}>Post receipt</Button>
  </form>;
}
function ReceiptHistory({repository,row,items}:{repository:NativeInventoryRepository;row:PurchaseRecord;items:Item[]}){
  const [shown,setShown]=useState(false),[records,setRecords]=useState<PurchaseHistoryRecord[]>([]),[cursor,setCursor]=useState<string|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(false);
  const generation=useRef(0);
  async function load(more=false){
    const request=++generation.current;setLoading(true);setError("");
    try{const result=await repository.purchaseHistory(row.id,more?cursor:null);if(generation.current===request){setRecords(old=>more?[...old,...result.records]:result.records);setCursor(result.nextCursor);}}
    catch(e){if(generation.current===request)setError(errorMessage(e));}
    finally{if(generation.current===request)setLoading(false);}
  }
  useEffect(()=>{if(shown)void load();return()=>{generation.current++;};},[repository,row.id,row.version,shown]);
  return <div className="space-y-2"><Button variant="outline" onClick={()=>setShown(x=>!x)}>{shown?"Hide receipt history":"View receipt history"}</Button>{shown&&<>
    {loading&&<p role="status">Loading receipt history…</p>}{error&&<p role="alert">{error}</p>}
    {records.map(r=><div key={r.command_id} className="rounded border border-border p-2 text-sm"><strong>{r.delivery_reference}</strong><p>{new Date(r.received_at).toLocaleString()}</p>
      {r.lines.map(l=><p key={l.line_id}>{itemLabel(items,row.lines.find(x=>x.id===l.line_id)?.item_id??l.line_id)} · {l.quantity}</p>)}</div>)}
    {cursor&&<Button variant="outline" disabled={loading} onClick={()=>void load(true)}>Load more receipts</Button>}</>}</div>;
}
function PurchaseContextView({repository,row}:{repository:NativeInventoryRepository;row:PurchaseRecord}){
  const [shown,setShown]=useState(false),[details,setDetails]=useState<string[]>([]),[loading,setLoading]=useState(false);
  useEffect(()=>{
    let active=true;if(!shown)return;setLoading(true);setDetails([]);
    const kinds:PurchaseContextKind[]=[];if(row.rfq_linked)kinds.push("rfq");if(row.client_linked)kinds.push("client");if(row.fund_linked)kinds.push("fund");
    void Promise.all(kinds.map(async kind=>{try{const x=await repository.purchaseContext(kind,row.company_code,null,"",row.id);return kind.toUpperCase()+": "+(x.records[0]?.title??"Reference retained; source unavailable.");}catch{return kind.toUpperCase()+": Reference could not be loaded.";}}))
      .then(x=>{if(active)setDetails(x);}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[repository,row.id,row.version,row.company_code,row.rfq_linked,row.client_linked,row.fund_linked,shown]);
  if(!row.rfq_linked&&!row.client_linked&&!row.fund_linked)return null;
  return <div><Button variant="outline" onClick={()=>setShown(x=>!x)}>{shown?"Hide source references":"View source references"}</Button>{shown&&(loading?<p role="status">Loading references…</p>:details.map(x=><p key={x} className="text-sm break-words">{x}</p>))}</div>;
}
function CloseRemainder({disabled,onClose}:{disabled:boolean;onClose:(input:PurchaseCloseInput)=>void}){
  const [shown,setShown]=useState(false);
  return <div>{!shown?<Button variant="outline" disabled={disabled} onClick={()=>setShown(true)}>Close undelivered remainder</Button>:
    <form className="space-y-2" onSubmit={e=>{e.preventDefault();if(!disabled)onClose({reason:value(new FormData(e.currentTarget),"reason")});}}>
      <p className="text-sm">Close only the outstanding quantities. Received stock and receipt history will not change.</p>
      <Field label="Closeout reason"><input name="reason" className="control" maxLength={500} required disabled={disabled}/></Field>
      <Button type="submit" disabled={disabled}>Confirm close remainder</Button> <Button type="button" variant="ghost" disabled={disabled} onClick={()=>setShown(false)}>Keep open</Button>
    </form>}</div>;
}
function remaining(line:PurchaseRecord["lines"][number]){
  const q=(s:string)=>BigInt(s.replace(".",""));const n=q(line.quantity)-q(line.received);
  return (n/1000n).toString()+"."+(n%1000n).toString().padStart(3,"0");
}
export function NativePurchasing({repository,company,operation,onOperation,onCommitted}:Props){
  const [items,setItems]=useState<Item[]>([]),[locations,setLocations]=useState<ReferenceRecord[]>([]),[suppliers,setSuppliers]=useState<ReferenceRecord[]>([]);
  const [orders,setOrders]=useState<PurchaseRecord[]>([]),[cursor,setCursor]=useState<string|null>(null),[editing,setEditing]=useState<PurchaseRecord|undefined>();
  const [loading,setLoading]=useState(true),[reading,setReading]=useState(false),[available,setAvailable]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const [revision,setRevision]=useState(0),[formKey,setFormKey]=useState(0),writing=useRef(false),generation=useRef(0);
  const blocked=loading||reading||operation.busy||!!operation.pending;
  useEffect(()=>{
    let active=true;setLoading(true);setAvailable(false);setError("");
    async function load(){
      const first=await repository.purchases(company);if(!active)return;
      const all:Item[]=[];let after:string|null=null;let refs:ReferenceRecord[]=[],sups:ReferenceRecord[]=[];
      do{const s=await repository.snapshot("ALL",after,true);if(!active)return;all.push(...s.items);after=s.nextCursor;refs=s.locations;sups=s.suppliers;}while(after);
      if(active){setOrders(first.records);setCursor(first.nextCursor);setItems(all);setLocations(refs);setSuppliers(sups);setAvailable(true);}
    }
    void load().catch(e=>{if(active)setError(errorMessage(e));}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[repository,company]);
  useEffect(()=>{
    if(!available||revision===0)return;
    const request=++generation.current;setReading(true);
    void repository.purchases(company).then(result=>{if(generation.current===request){setOrders(result.records);setCursor(result.nextCursor);}})
      .catch(e=>{if(generation.current===request)setError(errorMessage(e));}).finally(()=>{if(generation.current===request)setReading(false);});
    return()=>{generation.current++;};
  },[repository,company,revision,available]);
  async function more(){
    if(blocked||!cursor)return;setReading(true);const request=++generation.current;
    try{const result=await repository.purchases(company,cursor);if(generation.current===request){setOrders(old=>[...old,...result.records]);setCursor(result.nextCursor);}}
    catch(e){if(generation.current===request)setError(errorMessage(e));}
    finally{if(generation.current===request)setReading(false);}
  }
  async function execute(pending:Pending){
    if(writing.current||operation.busy)return;writing.current=true;onOperation({pending,busy:true});setError("");setNotice("");
    try{await pending.run();onOperation({pending:null,busy:false});setNotice("Purchase transaction saved.");setEditing(undefined);setFormKey(x=>x+1);setRevision(x=>x+1);onCommitted();}
    catch(e){if(rejected(e)){onOperation({pending:null,busy:false});setError(errorMessage(e));setRevision(x=>x+1);}
      else{onOperation({pending,busy:false});setError("Purchase transaction outcome is uncertain. Retry the original command.");}}
    finally{writing.current=false;}
  }
  function save(record:PurchaseInput){
    if(blocked)return;const command=crypto.randomUUID(),id=editing?.id??crypto.randomUUID(),version=editing?.version??null,action=editing?"edit":"create";
    void execute({label:"Save purchase",run:()=>repository.purchaseCommand(command,id,action,version,record)});
  }
  function action(row:PurchaseRecord,action:PurchaseAction,input:PurchaseReceiptInput|PurchaseCloseInput|Record<string,never>={}){
    if(blocked)return;const command=crypto.randomUUID();
    void execute({label:action+" purchase",run:()=>repository.purchaseCommand(command,row.id,action,row.version,input)});
  }
  if(loading)return <p role="status">Loading native purchasing…</p>;
  if(!available)return <Card><h2 className="text-lg font-semibold">Purchasing — service unavailable</h2><p role="alert">{error||"The native purchasing contract is not available."}</p><p>No synthetic purchasing records are used.</p></Card>;
  return <div className="space-y-4">
    {error&&<p role="alert" className="text-sm">{error}</p>}{notice&&<p role="status" className="text-sm">{notice}</p>}
    {operation.pending&&!operation.busy&&<Card><p>Unresolved purchase command: {operation.pending.label}</p><Button onClick={()=>void execute(operation.pending!)}>Retry original command</Button></Card>}
    <PurchaseForm key={editing?.id??formKey} repository={repository} company={company} items={items} locations={locations} suppliers={suppliers} existing={editing}
      disabled={blocked||!items.some(i=>!i.archived_at)||!suppliers.length} onCancel={()=>setEditing(undefined)} onSave={save}/>
    <Card className="space-y-3"><h2 className="text-lg font-semibold">Purchase register</h2>
      {!orders.length&&<p>No purchase records.</p>}
      {orders.map(row=><article key={row.id} className="space-y-3 rounded-lg border border-border p-3">
        <div className="flex flex-wrap justify-between gap-2"><strong>{row.order_number}</strong><span className="status status-neutral">{row.status.replaceAll("_"," ")}</span></div>
        <p className="text-sm">{row.company_code} · {row.supplier_name} · {row.currency} · Expected {row.expected_date}{row.source_linked?" · Linked supplier PO":""}</p>
        {row.lines.map(l=><div key={l.id} className="text-sm border-t border-border pt-2"><strong>{itemLabel(items,l.item_id)}</strong><p>{referencePath(locations,l.location_id)} · Ordered {l.quantity} · Received {l.received} · {row.status==="closed_partial"?"Closed remainder":row.status==="cancelled"?"Cancelled quantity":"Outstanding"} {remaining(l)} · Unit price {l.unit_price} {row.currency}</p></div>)}
        <div className="flex flex-wrap gap-2">
          {row.status==="draft"&&<><Button disabled={blocked} variant="outline" onClick={()=>setEditing(row)}>Edit draft</Button><Button disabled={blocked} onClick={()=>action(row,"submit")}>Submit purchase</Button></>}
          {row.status==="submitted"&&<Button disabled={blocked} onClick={()=>action(row,"confirm")}>Confirm purchase</Button>}
          {["draft","submitted","confirmed"].includes(row.status)&&<Button disabled={blocked} variant="outline" onClick={()=>action(row,"cancel")}>Cancel purchase</Button>}
        </div>
        <PurchaseContextView repository={repository} row={row}/>
        {row.status==="closed_partial"&&<p className="text-sm">Closeout reason: {row.close_reason}</p>}
        {row.status==="partially_received"&&<CloseRemainder disabled={blocked} onClose={input=>action(row,"close_remainder",input)}/>}
        {["received","partially_received","closed_partial"].includes(row.status)&&<ReceiptHistory repository={repository} row={row} items={items}/>}
        {["confirmed","partially_received"].includes(row.status)&&<ReceivingForm key={row.version} row={row} items={items} disabled={blocked} onReceive={input=>action(row,"receive",input)}/>}
      </article>)}
      {cursor&&<Button disabled={blocked} variant="outline" onClick={()=>void more()}>Load more purchases</Button>}
    </Card>
  </div>;
}
