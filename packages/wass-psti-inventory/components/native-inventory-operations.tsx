"use client";
import {useEffect,useRef,useState,type FormEvent,type ChangeEvent} from "react";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {Select} from "@/components/ui/select";
import {Field} from "@/components/native-inventory-editors";
import {inventoryErrorMessage,normalizeMovementQuantity,normalizeCount,referencePath,type Company,type CompanyFilter,type DocumentKind,
  type Item,type ItemLabel,type NativeInventoryRepository,type ReferenceRecord,type RequisitionAction,type RequisitionRecord,type RequisitionInput,type TransferInput,type BatchRecord,type BatchInput,
  type StockDetail,type StockMovement,type TransferAction,type TransferRecord} from "@/lib/native-inventory";

type OperationPage="Stock Movements"|"Transfers"|"Requisitions";
type DocumentRow=TransferRecord|RequisitionRecord;
type Pending={label:string;run:()=>Promise<unknown>};
export type OperationState={pending:Pending|null;busy:boolean};
type Props={repository:NativeInventoryRepository;page:OperationPage;company:CompanyFilter;operation:OperationState;
  onOperation:(next:OperationState)=>void;onCommitted:()=>void};
const field=(data:FormData,key:string)=>String(data.get(key)??"").trim();
function positive(value:string){const normalized=normalizeMovementQuantity(value);if(normalized.startsWith("-"))throw Error("Enter a positive quantity.");return normalized;}
function label(item:ItemLabel){return item.company_code+" · "+item.sku+" — "+item.name;}
function errorText(e:unknown){return e instanceof Error&&/^Enter /.test(e.message)?e.message:inventoryErrorMessage(e);}
function definiteRejection(e:unknown){const x=e as {code?:string;status?:number}|null;
  return !!x&&(["22023","22P02","23503","23505","23514","22003","PT409","42501"].includes(x.code??"")||[400,401,403,409,422].includes(x.status??0));}
function actionLabel(action:string){return action.charAt(0).toUpperCase()+action.slice(1);}
function itemName(items:ItemLabel[],id:string){const item=items.find(i=>i.id===id);return item?label(item):id;}
function TransferFields({items,locations,company}:{items:Item[];locations:ReferenceRecord[];company:CompanyFilter}){
  const [source,setSource]=useState(""),[destination,setDestination]=useState("");
  const src=items.find(i=>i.id===source),dst=items.find(i=>i.id===destination);
  return <>
    <Field label="Source item"><Select aria-label="Source item" value={source} onChange={e=>{setSource(e.target.value);setDestination("");}} required name="source_item"><option value="">Select source item</option>{items.filter(i=>company==="ALL"||i.company_code===company).map(i=><option key={i.id} value={i.id}>{label(i)}</option>)}</Select></Field>
    <Field label="Source location"><Select aria-label="Source location" key={source} required name="source_location"><option value="">Select location</option>{locations.filter(l=>l.company_code===src?.company_code).map(l=><option key={l.id} value={l.id}>{referencePath(locations,l.id)}</option>)}</Select></Field>
    <Field label="Destination item"><Select aria-label="Destination item" value={destination} onChange={e=>setDestination(e.target.value)} required name="destination_item"><option value="">Select destination item</option>{items.filter(i=>src&&i.unit_id===src.unit_id&&(i.company_code!==src.company_code||i.id===src.id)).map(i=><option key={i.id} value={i.id}>{label(i)}</option>)}</Select></Field>
    <Field label="Destination location"><Select aria-label="Destination location" key={destination} required name="destination_location"><option value="">Select location</option>{locations.filter(l=>l.company_code===dst?.company_code).map(l=><option key={l.id} value={l.id}>{referencePath(locations,l.id)}</option>)}</Select></Field>
  </>;
}
function MultiLineFields({kind,items,locations,company}:{kind:DocumentKind;items:Item[];locations:ReferenceRecord[];company:CompanyFilter}){
  const [sourceCompany,setSourceCompany]=useState<Company>(company==="PSTI"?"PSTI":"WASS");
  const [destinationCompany,setDestinationCompany]=useState<Company>(sourceCompany==="WASS"?"PSTI":"WASS");
  const [lines,setLines]=useState([1,2]),nextLine=useRef(3);
  return <div className="space-y-3 sm:col-span-2">
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Document source company"><Select aria-label="Document source company" name="batch_source_company" value={sourceCompany} disabled={company!=="ALL"} onChange={e=>setSourceCompany(e.target.value as Company)}><option value="WASS">WASS</option><option value="PSTI">PSTI</option></Select></Field>
      {kind==="transfer"?<Field label="Document destination company"><Select aria-label="Document destination company" name="batch_destination_company" value={destinationCompany} onChange={e=>setDestinationCompany(e.target.value as Company)}><option value="WASS">WASS</option><option value="PSTI">PSTI</option></Select></Field>:<>
        <Field label="Department"><input className="control" name="department" required maxLength={200}/></Field>
        <Field label="Purpose"><input className="control" name="purpose" required maxLength={500}/></Field>
      </>}
    </div>
    {lines.map((id,index)=><BatchLineFields key={id+":"+sourceCompany+":"+destinationCompany} id={id} index={index} kind={kind}
      items={items} locations={locations} sourceCompany={sourceCompany} destinationCompany={destinationCompany}
      canRemove={lines.length>2} onRemove={()=>setLines(old=>old.filter(x=>x!==id))}/>)}
    <Button type="button" variant="outline" disabled={lines.length>=50} onClick={()=>setLines(old=>[...old,nextLine.current++])}>Add document line</Button>
    <p className="text-xs text-muted-foreground">All approval, dispatch and cancellation actions apply atomically to the whole document. Receipt, issue and return quantities are entered per line.</p>
  </div>;
}
function BatchLineFields({id,index,kind,items,locations,sourceCompany,destinationCompany,canRemove,onRemove}:{id:number;index:number;kind:DocumentKind;items:Item[];locations:ReferenceRecord[];sourceCompany:Company;destinationCompany:Company;canRemove:boolean;onRemove:()=>void}){
  const [source,setSource]=useState(""),[destination,setDestination]=useState("");
  const selected=items.find(i=>i.id===source),prefix="line_"+id+"_",labelPrefix="Line "+(index+1)+" ";
  return <div className="space-y-2 rounded-lg border border-border p-3">
    <div className="flex items-center justify-between"><strong>Line {index+1}</strong>{canRemove&&<Button type="button" variant="ghost" onClick={onRemove}>Remove line {index+1}</Button>}</div>
    <input type="hidden" name="batch_line" value={id}/>
    <input type="hidden" name={prefix+"source_company"} value={sourceCompany}/>
    <input type="hidden" name={prefix+"destination_company"} value={destinationCompany}/>
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={labelPrefix+"source item"}><Select aria-label={labelPrefix+"source item"} name={prefix+"source_item"} value={source} onChange={e=>{setSource(e.target.value);setDestination("");}} required><option value="">Select item</option>{items.filter(i=>i.company_code===sourceCompany).map(i=><option key={i.id} value={i.id}>{label(i)}</option>)}</Select></Field>
      <Field label={labelPrefix+"source location"}><Select aria-label={labelPrefix+"source location"} name={prefix+"source_location"} required><option value="">Select location</option>{locations.filter(l=>l.company_code===sourceCompany).map(l=><option key={l.id} value={l.id}>{referencePath(locations,l.id)}</option>)}</Select></Field>
      {kind==="transfer"&&<>
        <Field label={labelPrefix+"destination item"}><Select aria-label={labelPrefix+"destination item"} name={prefix+"destination_item"} value={destination} onChange={e=>setDestination(e.target.value)} required><option value="">Select compatible item</option>{items.filter(i=>selected&&i.company_code===destinationCompany&&i.unit_id===selected.unit_id&&(sourceCompany!==destinationCompany||i.id===source)).map(i=><option key={i.id} value={i.id}>{label(i)}</option>)}</Select></Field>
        <Field label={labelPrefix+"destination location"}><Select aria-label={labelPrefix+"destination location"} name={prefix+"destination_location"} required><option value="">Select location</option>{locations.filter(l=>l.company_code===destinationCompany).map(l=><option key={l.id} value={l.id}>{referencePath(locations,l.id)}</option>)}</Select></Field>
      </>}
      <Field label={labelPrefix+"quantity"}><input className="control" name={prefix+"quantity"} inputMode="decimal" required placeholder="0.000"/></Field>
    </div>
  </div>;
}
function batchPayload(data:FormData,kind:DocumentKind):BatchInput{
  const ids=data.getAll("batch_line").map(String);
  if(ids.length<2||ids.length>50)throw Error("Enter 2 to 50 document lines.");
  if(kind==="transfer"){
    const lines:TransferInput[]=ids.map(id=>{const prefix="line_"+id+"_";
      return {source_company:field(data,prefix+"source_company") as Company,source_item:field(data,prefix+"source_item"),
        source_location:field(data,prefix+"source_location"),destination_company:field(data,prefix+"destination_company") as Company,
        destination_item:field(data,prefix+"destination_item"),destination_location:field(data,prefix+"destination_location"),quantity:positive(field(data,prefix+"quantity"))};});
    return {lines};
  }
  const lines:RequisitionInput[]=ids.map(id=>{const prefix="line_"+id+"_";return {company_code:field(data,prefix+"source_company") as Company,
    item_id:field(data,prefix+"source_item"),location_id:field(data,prefix+"source_location"),
    department:field(data,"department"),purpose:field(data,"purpose"),quantity:positive(field(data,prefix+"quantity"))};});
  return {lines};
}
export function MovementHistory({movements,items,locations}:{movements:StockMovement[];items:ItemLabel[];locations:ReferenceRecord[]}){
  return <div className="space-y-2">{movements.length===0?<p className="text-sm text-muted-foreground">No recorded movements.</p>:movements.map(m=><article key={m.id} className="rounded-lg border border-border p-3 text-sm">
    <div className="flex flex-wrap justify-between gap-2"><strong className="break-all">{itemName(items,m.item_id)}</strong><span className="font-semibold">{m.delta}</span></div>
    <p className="break-words">{referencePath(locations,m.location_id)} · {m.reason}</p><p className="text-xs text-muted-foreground">{m.before_quantity} → {m.after_quantity} · {new Date(m.created_at).toLocaleString()}</p>{m.reference&&<p className="break-all text-xs">Reference: {m.reference}</p>}
  </article>)}</div>;
}
export function NativeInventoryOperations({repository,page,company,operation,onOperation,onCommitted}:Props){
  const [items,setItems]=useState<Item[]>([]),[locations,setLocations]=useState<ReferenceRecord[]>([]);
  const [loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const [selected,setSelected]=useState(""),[detail,setDetail]=useState<StockDetail|null>(null),[documents,setDocuments]=useState<DocumentRow[]>([]),[cursor,setCursor]=useState<string|null>(null);
  const [countMode,setCountMode]=useState(false),[countLocation,setCountLocation]=useState("");
  const [revision,setRevision]=useState(0),[reading,setReading]=useState(false);
  const [multi,setMulti]=useState(false),[batches,setBatches]=useState<BatchRecord[]>([]),[batchCursor,setBatchCursor]=useState<string|null>(null);
  const generation=useRef(0),readingRef=useRef(false),writingRef=useRef(false);
  const kind:DocumentKind=page==="Transfers"?"transfer":"requisition";
  const item=items.find(i=>i.id===selected&&!i.archived_at);
  const activeItems=items.filter(i=>!i.archived_at);
  const scopedItems=activeItems.filter(i=>company==="ALL"||i.company_code===company);
  const busy=operation.busy,blocked=busy||!!operation.pending;
  useEffect(()=>{
    let active=true;setLoading(true);setError("");setItems([]);setLocations([]);setSelected("");
    async function load(){
      let cursor:string|null=null;const all:Item[]=[];let refs:ReferenceRecord[]=[];
      do{const s=await repository.snapshot("ALL",cursor,true);if(!active)return;
        all.push(...s.items);refs=s.locations;cursor=s.nextCursor;
      }while(cursor);
      if(active){setItems(all);setLocations(refs);setSelected(all.find(i=>!i.archived_at&&(company==="ALL"||i.company_code===company))?.id??"");}
    }
    void load().catch(e=>{if(active)setError(errorText(e));}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[repository,company]);
  useEffect(()=>{
    const request=++generation.current;setDetail(null);setDocuments([]);setCursor(null);setBatches([]);setBatchCursor(null);setReading(true);
    async function load(){
      if(page==="Stock Movements"){
        if(item){const result=await repository.stockDetail(item.company_code,item.id);if(generation.current===request)setDetail(result);}
      }else{
        const [result,grouped]=await Promise.all([repository.documents(kind,company),repository.batches(kind,company)]);
        if(generation.current===request){setDocuments(result.records);setCursor(result.nextCursor);setBatches(grouped.records);setBatchCursor(grouped.nextCursor);}
      }
    }
    if(!loading)void load().catch(e=>{if(generation.current===request)setError(errorText(e));}).finally(()=>{if(generation.current===request)setReading(false);});
    else setReading(false);
    return()=>{generation.current++;};
  },[repository,page,company,selected,loading,revision]);
  async function more(grouped=false){
    if(readingRef.current||reading||blocked)return;
    readingRef.current=true;setReading(true);setError("");const request=generation.current;
    try{
      if(page==="Stock Movements"&&item&&detail?.nextCursor){
        const next=await repository.stockDetail(item.company_code,item.id,detail.nextCursor);
        if(generation.current===request)setDetail({...next,movements:[...detail.movements,...next.movements]});
      }else if(grouped&&batchCursor){
        const next=await repository.batches(kind,company,batchCursor);
        if(generation.current===request){setBatches(old=>[...old,...next.records]);setBatchCursor(next.nextCursor);}
      }else if(cursor){
        const next=await repository.documents(kind,company,cursor);
        if(generation.current===request){setDocuments(old=>[...old,...next.records]);setCursor(next.nextCursor);}
      }
    }catch(e){if(generation.current===request)setError(errorText(e));}
    finally{readingRef.current=false;if(generation.current===request)setReading(false);}
  }
  async function execute(pending:Pending){
    if(writingRef.current||busy)return;
    writingRef.current=true;onOperation({pending,busy:true});setError("");setNotice("");
    try{
      await pending.run();onOperation({pending:null,busy:false});setNotice("Transaction saved to the native Inventory database.");
      setRevision(x=>x+1);onCommitted();
    }catch(e){
      if(definiteRejection(e)){onOperation({pending:null,busy:false});setError(errorText(e));setRevision(x=>x+1);}
      else{onOperation({pending,busy:false});setError("Transaction outcome is uncertain. Retry the same command to reconcile its receipt.");}
    }finally{writingRef.current=false;}
  }
  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(blocked||loading||reading)return;
    const data=new FormData(event.currentTarget),command=crypto.randomUUID();
    try{
      if(page!=="Stock Movements"&&multi){
        const id=crypto.randomUUID(),record=batchPayload(data,kind);
        void execute({label:"Create multi-item "+kind,run:()=>repository.batchCommand(command,id,kind,"create",null,record)});
      }else if(page==="Stock Movements"){
        if(!item)throw Error("Select an item.");
        if(countMode){
          if(!detail||!countLocation)throw Error("Select a location and load its balance before counting.");
          const balance=detail.balances.find(b=>b.location_id===countLocation);
          const input={company:item.company_code,itemId:item.id,locationId:countLocation,unitId:item.unit_id,expectedVersion:balance?.version??"0",counted:normalizeCount(field(data,"quantity")),reason:field(data,"reason")};
          void execute({label:"Physical count",run:()=>repository.stocktake(command,input)});return;
        }
        const kind=field(data,"kind") as "receive"|"issue"|"adjust";
        const raw=kind==="adjust"?normalizeMovementQuantity(field(data,"quantity")):positive(field(data,"quantity"));
        const input={company:item.company_code,itemId:item.id,locationId:field(data,"location_id"),kind,delta:kind==="issue"?"-"+raw:raw,reason:field(data,"reason"),reference:field(data,"reference")};
        void execute({label:"Stock movement",run:()=>repository.postMovement(command,input)});
      }else if(page==="Transfers"){
        const src=activeItems.find(i=>i.id===field(data,"source_item")),dst=activeItems.find(i=>i.id===field(data,"destination_item"));
        if(!src||!dst||src.unit_id!==dst.unit_id)throw Error("Select compatible items.");
        const id=crypto.randomUUID(),record={source_company:src.company_code,source_item:src.id,source_location:field(data,"source_location"),
          destination_company:dst.company_code,destination_item:dst.id,destination_location:field(data,"destination_location"),quantity:positive(field(data,"quantity"))};
        void execute({label:"Create transfer",run:()=>repository.transferCommand(command,id,"create",null,record)});
      }else{
        if(!item)throw Error("Select an item.");
        const id=crypto.randomUUID(),record={company_code:item.company_code,item_id:item.id,location_id:field(data,"location_id"),
          department:field(data,"department"),purpose:field(data,"purpose"),quantity:positive(field(data,"quantity"))};
        void execute({label:"Create requisition",run:()=>repository.requisitionCommand(command,id,"create",null,record)});
      }
    }catch(e){setError(e instanceof Error?e.message:errorText(e));}
  }
  function step(event:FormEvent<HTMLFormElement>,row:DocumentRow,action:TransferAction|RequisitionAction){
    event.preventDefault();if(blocked||reading)return;
    const data=new FormData(event.currentTarget);
    try{
      const record: {quantity:string}|Record<string,never>=["receive","issue","return"].includes(action)?{quantity:positive(field(data,"quantity"))}:{};
      const command=crypto.randomUUID();
      void execute({label:actionLabel(action),run:()=>"source_company" in row?
        repository.transferCommand(command,row.id,action as TransferAction,row.version,record):
        repository.requisitionCommand(command,row.id,action as RequisitionAction,row.version,record)});
    }catch(e){setError(e instanceof Error?e.message:errorText(e));}
  }
  function batchStep(event:FormEvent<HTMLFormElement>,row:BatchRecord,action:TransferAction|RequisitionAction,line?:DocumentRow){
    event.preventDefault();if(blocked||reading)return;
    try{
      const record:BatchInput=line?{line_id:line.id,quantity:positive(field(new FormData(event.currentTarget),"quantity"))}:{};
      const command=crypto.randomUUID();
      void execute({label:actionLabel(action)+" multi-item document",run:()=>repository.batchCommand(command,row.id,row.kind,action,row.version,record)});
    }catch(e){setError(e instanceof Error?e.message:errorText(e));}
  }
  const actions=(row:DocumentRow): (TransferAction|RequisitionAction)[]=>{
    if("source_company" in row){
      switch(row.status){case "draft":return ["submit","cancel"];case "requested":return ["approve","cancel"];case "approved":return ["dispatch","cancel"];case "in_transit":case "partially_received":return ["receive"];default:return [];}
    }
    switch(row.status){case "requested":return ["approve","cancel"];case "approved":return ["issue","cancel"];case "partially_issued":return ["issue",...(row.issued!==row.returned?["return" as const]:[])];case "issued":return ["return"];default:return [];}
  };
  return <div className="space-y-4">
    {error&&<p role="alert" className="rounded-lg border border-border p-3 text-sm">{error}</p>}
    {notice&&<p role="status" className="text-sm">{notice}</p>}
    {operation.pending&&!busy&&<Card><p role="alert">Unresolved command: {operation.pending.label}. Retry the same command before starting another transaction.</p><Button className="mt-2" onClick={()=>void execute(operation.pending!)}>Retry original command</Button></Card>}
    {loading?<p role="status">Loading operational master data…</p>:<Card className="space-y-3">
      <h2 className="text-lg font-semibold">{page==="Stock Movements"?"Record movement":page==="Transfers"?"New transfer":"New requisition"}</h2>
      <form onSubmit={submit} className="space-y-3">
        {page==="Stock Movements"&&<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={countMode} disabled={blocked||reading} onChange={e=>{setCountMode(e.target.checked);setCountLocation("");}}/>Physical stock count</label>}
        {page!=="Stock Movements"&&<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={multi} disabled={blocked||reading} onChange={e=>setMulti(e.target.checked)}/>Multi-item document</label>}
        <fieldset disabled={blocked||reading||!scopedItems.length} className="grid gap-3 sm:grid-cols-2">
          {page!=="Stock Movements"&&multi?<MultiLineFields kind={kind} items={activeItems} locations={locations} company={company}/>:<>{page==="Transfers"?<TransferFields items={activeItems} locations={locations} company={company}/>:<>
            <Field label="Stock item"><Select aria-label="Stock item" value={selected} onChange={e=>{setSelected(e.target.value);setCountLocation("");}} required name="item_id"><option value="">Select item</option>{scopedItems.map(i=><option key={i.id} value={i.id}>{label(i)}</option>)}</Select></Field>
            <Field label="Stock location"><Select aria-label="Stock location" key={selected+":"+countMode} required name="location_id" {...(countMode?{value:countLocation,onChange:(e:ChangeEvent<HTMLSelectElement>)=>setCountLocation(e.target.value)}:{})}><option value="">Select location</option>{locations.filter(l=>l.company_code===item?.company_code).map(l=><option key={l.id} value={l.id}>{referencePath(locations,l.id)}</option>)}</Select></Field>
          </>}
          {page==="Stock Movements"&&!countMode&&<Field label="Movement type"><Select aria-label="Movement type" name="kind"><option value="receive">Stock in</option><option value="issue">Stock out</option><option value="adjust">Adjustment (+/−)</option></Select></Field>}
          {page==="Stock Movements"&&countMode&&countLocation&&detail&&<p role="note" className="sm:col-span-2 text-sm">Observed on hand: {detail.balances.find(b=>b.location_id===countLocation)?.on_hand??"0.000"} · Reserved: {detail.balances.find(b=>b.location_id===countLocation)?.reserved??"0.000"}. Enter the actual physical total, not a difference.</p>}
          <Field label={page==="Stock Movements"&&countMode?"Counted quantity":"Quantity"}><input key={String(countMode)} className="control" name="quantity" inputMode="decimal" required placeholder="0.000"/></Field>
          {page==="Stock Movements"?<><Field label="Reason"><input className="control" name="reason" required maxLength={countMode?400:500}/></Field>{!countMode&&<Field label="Reference"><input className="control" name="reference" maxLength={200}/></Field>}</>:page==="Requisitions"?<><Field label="Department"><input className="control" name="department" required maxLength={200}/></Field><Field label="Purpose"><input className="control" name="purpose" required maxLength={500}/></Field></>:null}</>}
        </fieldset>
        {!scopedItems.length&&<p className="text-sm text-muted-foreground">Create active items and locations in master data first.</p>}
        <Button type="submit" disabled={blocked||reading||!scopedItems.length||(page==="Stock Movements"&&countMode&&(!detail||!countLocation))}>{busy?"Saving…":page==="Stock Movements"?(countMode?"Reconcile physical count":"Record movement"):page==="Transfers"?"Create transfer":"Create requisition"}</Button>
      </form>
    </Card>}
    {page==="Stock Movements"?<Card className="space-y-3"><h2 className="text-lg font-semibold">Location balances and movement history</h2>
      {reading?<p role="status">Loading stock…</p>:detail&&<><div className="grid gap-2 sm:grid-cols-2">{detail.balances.map(b=><article key={b.location_id} className="rounded-lg border border-border p-3 text-sm"><strong>{referencePath(locations,b.location_id)}</strong><p>On hand: {b.on_hand}</p><p>Reserved: {b.reserved}</p><p>Available: {b.available}</p></article>)}</div>{!detail.balances.length&&<p>No recorded balances.</p>}<MovementHistory movements={detail.movements} items={items} locations={locations}/>{detail.nextCursor&&<Button variant="outline" disabled={blocked||reading} onClick={()=>void more()}>Load more movements</Button>}</>}
    </Card>:<Card className="space-y-3"><h2 className="text-lg font-semibold">{page} register</h2>
      {reading&&<p role="status">Loading records…</p>}
      {!reading&&!documents.length&&!batches.length&&<p>No records yet.</p>}
      {documents.map(row=><article className="space-y-2 rounded-lg border border-border p-3" key={row.id}>
        <div className="flex flex-wrap justify-between gap-2"><strong className="break-all">{"source_company" in row?itemName(items,row.source_item):itemName(items,row.item_id)}</strong><span className="status status-neutral">{row.status.replaceAll("_"," ")}</span></div>
        {"source_company" in row?<p className="break-words text-sm">{row.source_company} · {referencePath(locations,row.source_location)} → {row.destination_company} · {itemName(items,row.destination_item)} · {referencePath(locations,row.destination_location)}. Requested: {row.quantity}; received: {row.received}</p>:<p className="break-words text-sm">{row.company_code} · {row.department} · {row.purpose}. Requested: {row.quantity}; issued: {row.issued}; returned: {row.returned}</p>}
        <p className="break-all text-xs text-muted-foreground">ID: {row.id} · Version {row.version}</p>
        <div className="flex flex-wrap gap-2">{actions(row).map(action=><form key={action} onSubmit={e=>step(e,row,action)} className="flex flex-wrap items-end gap-2">
          {["receive","issue","return"].includes(action)&&<Field label={actionLabel(action)+" quantity"}><input className="control" name="quantity" required inputMode="decimal" disabled={blocked||reading}/></Field>}
          <Button type="submit" variant="outline" disabled={blocked||reading}>{actionLabel(action)}</Button>
        </form>)}</div>
      </article>)}
      {batches.map(row=><article key={row.id} className="space-y-3 rounded-lg border border-border p-3">
        <div className="flex flex-wrap justify-between gap-2"><strong>{row.lines.length}-item {row.kind}</strong><span className="status status-neutral">{row.status.replaceAll("_"," ")}</span></div>
        <p className="text-sm">{row.source_company}{row.destination_company?" → "+row.destination_company:" · "+row.department+" · "+row.purpose}</p>
        <p className="break-all text-xs text-muted-foreground">ID: {row.id} · Version {row.version}</p>
        <div className="flex flex-wrap gap-2">{(row.status==="draft"?["submit","cancel"]:row.status==="requested"?["approve","cancel"]:row.status==="approved"?(row.kind==="transfer"?["dispatch","cancel"]:["cancel"]):[]).map(action=><form key={action} onSubmit={e=>batchStep(e,row,action as TransferAction|RequisitionAction)}><Button variant="outline" type="submit" disabled={blocked||reading}>{actionLabel(action)} document</Button></form>)}</div>
        {row.lines.map((line,index)=><div key={line.id} className="space-y-2 rounded-lg border border-border p-3 text-sm">
          <strong className="break-all">Line {index+1}: {"source_company" in line?itemName(items,line.source_item):itemName(items,line.item_id)}</strong>
          {"source_company" in line?<p className="break-words">{referencePath(locations,line.source_location)} → {itemName(items,line.destination_item)} · {referencePath(locations,line.destination_location)}. Requested: {line.quantity}; received: {line.received}</p>:<p>Requested: {line.quantity}; issued: {line.issued}; returned: {line.returned}</p>}
          <p className="text-xs text-muted-foreground">{line.status.replaceAll("_"," ")}</p>
          <div className="flex flex-wrap gap-2">{actions(line).filter(action=>["receive","issue","return"].includes(action)).map(action=><form key={action} onSubmit={e=>batchStep(e,row,action,line)} className="flex flex-wrap items-end gap-2">
            <Field label={"Line "+(index+1)+" "+actionLabel(action)+" quantity"}><input className="control" name="quantity" inputMode="decimal" required disabled={blocked||reading}/></Field>
            <Button type="submit" variant="outline" disabled={blocked||reading}>{actionLabel(action)} line {index+1}</Button>
          </form>)}</div>
        </div>)}
      </article>)}
      {batchCursor&&<Button variant="outline" disabled={blocked||reading} onClick={()=>void more(true)}>Load more multi-item documents</Button>}
      {cursor&&<Button variant="outline" disabled={blocked||reading} onClick={()=>void more()}>Load more documents</Button>}
    </Card>}
  </div>;
}
