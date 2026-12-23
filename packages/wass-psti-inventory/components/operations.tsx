"use client";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { Tabs } from "@/components/ui/tabs";
import { Card } from "@/components/ui/card";
import { csvCell, stockCsv, type Company, type CompanyFilter, type Stock } from "@/lib/inventory";
import { available, type Action, type DemoState, type ItemInput } from "@/lib/demo-operations";

export type Dispatch = (action:Action)=>void;
const currencies=new Intl.NumberFormat("en-PH",{style:"currency",currency:"PHP",maximumFractionDigits:2});
export function locationLabel(state:DemoState,id:string) {
  const row=state.locations.find(x=>x.id===id);
  return row?row.company+" · "+row.name+" / "+row.storeroom+" / "+row.area+" / "+row.bin:id;
}
export function Field({label,children}:{label:string;children:ReactNode}) {
  return <label className="block min-w-0 space-y-1 text-sm"><span className="font-medium">{label}</span>{children}</label>;
}
export function Empty({children}:{children:ReactNode}) { return <p className="py-4 text-sm text-muted-foreground">{children}</p>; }
function submit(event:FormEvent<HTMLFormElement>,callback:(data:FormData)=>void) {event.preventDefault();callback(new FormData(event.currentTarget));}
const value=(data:FormData,key:string)=>String(data.get(key)??"");
const number=(data:FormData,key:string)=>Number(value(data,key));
function StockSelect({stock,name="stock",label="Stock record"}:{stock:Stock[];name?:string;label?:string}) {
  return <Field label={label}><Select name={name} className="control" required defaultValue=""><option value="">Select stock</option>{stock.map(row=><option key={row.id} value={row.id}>{row.company} · {row.sku} · {row.name}</option>)}</Select></Field>;
}
function Quantity({label="Quantity",max}:{label?:string;max?:number}) {return <Field label={label}><input name="quantity" type="number" min="1" max={max} step="1" required className="control"/></Field>;}
export function ItemEditor({state,company,existing,dispatch,onClose,error}:{state:DemoState;company:CompanyFilter;existing?:Stock;dispatch:Dispatch;onClose:()=>void;error:string}) {
  const [owner,setOwner]=useState<Company>(existing?.company??(company==="PSTI"?"PSTI":"WASS"));
  const [submitted,setSubmitted]=useState(false);
  const initialStock=useRef(state.stock);
  useEffect(()=>{if(submitted&&state.stock!==initialStock.current)onClose();},[state.stock,submitted,onClose]);
  return <Dialog title={existing?"Edit item":"New item"} onClose={onClose}><form className="space-y-4" onSubmit={event=>submit(event,data=>{
    const item:ItemInput={company:owner,location:existing?.location??value(data,"location"),sku:existing?.sku??value(data,"sku"),name:value(data,"name"),category:value(data,"category"),unit:existing?.unit??value(data,"unit"),min:number(data,"min"),unitCost:number(data,"cost")};
    setSubmitted(true);dispatch({type:"item",id:existing?.id,item});
  })}><p className="text-xs text-muted-foreground">Stock balances change through the movement ledger. New items start at zero.</p>
  <div className="grid gap-3 sm:grid-cols-2">
  <Field label="Item company"><Select className="control" value={owner} disabled={!!existing} onChange={e=>setOwner(e.target.value as Company)}><option>WASS</option><option>PSTI</option></Select></Field>
  <Field label="Warehouse / location"><Select name="location" key={owner} className="control" required disabled={!!existing} defaultValue={existing?.location??""}><option value="">Select location</option>{state.locations.filter(x=>x.company===owner).map(x=><option key={x.id} value={x.id}>{locationLabel(state,x.id)}</option>)}</Select></Field>
  <Field label="SKU"><input name="sku" defaultValue={existing?.sku} readOnly={!!existing} required className="control"/></Field>
  <Field label="Item name"><input name="name" defaultValue={existing?.name} required className="control"/></Field>
  <Field label="Category"><input name="category" list="inventory-categories" defaultValue={existing?.category} required className="control"/><datalist id="inventory-categories">{[...new Set(state.stock.map(x=>x.category))].map(x=><option key={x} value={x}/>)}</datalist></Field>
  <Field label="Unit"><input name="unit" defaultValue={existing?.unit} readOnly={!!existing} required className="control"/></Field>
  <Field label="Minimum stock"><input name="min" type="number" min="0" step="1" defaultValue={existing?.min??0} required className="control"/></Field>
  <Field label="Demo unit cost (PHP)"><input name="cost" type="number" min="0" step=".01" defaultValue={existing?.unitCost??0} required className="control"/></Field></div>
  {submitted&&error&&<p role="alert" className="text-sm font-semibold">{error}</p>}<Button type="submit">Save item</Button></form></Dialog>;
}
export function Locations({state,company,dispatch}:{state:DemoState;company:CompanyFilter;dispatch:Dispatch}) {
  return <div className="space-y-5"><Card><h2 className="mb-4 text-lg font-semibold">Register storage location</h2><form className="space-y-4" onSubmit={event=>submit(event,data=>dispatch({type:"location",location:{company:value(data,"company") as Company,name:value(data,"warehouse"),storeroom:value(data,"storeroom"),area:value(data,"area"),bin:value(data,"bin")}}))}><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"><Field label="Location company"><Select name="company" className="control" defaultValue={company==="PSTI"?"PSTI":"WASS"}><option>WASS</option><option>PSTI</option></Select></Field>{["Warehouse","Storeroom","Area","Bin"].map(x=><Field key={x} label={x}><input name={x.toLowerCase()} required className="control"/></Field>)}</div><Button type="submit">Add location</Button></form></Card><Card><h2 className="text-lg font-semibold">Storage directory</h2>{state.locations.filter(x=>company==="ALL"||x.company===company).map(x=><div key={x.id} className="border-b border-border py-3 last:border-0"><strong>{x.company} · {x.name}</strong><p className="text-sm text-muted-foreground">{x.storeroom} / {x.area} / {x.bin} · {state.stock.filter(s=>s.location===x.id).length} stock records</p></div>)}</Card></div>;
}
export function Movements({state,stock,company,dispatch}:{state:DemoState;stock:Stock[];company:CompanyFilter;dispatch:Dispatch}) {
  return <div className="space-y-5"><Card><h2 className="mb-4 text-lg font-semibold">Record stock movement</h2><form className="space-y-4" onSubmit={event=>submit(event,data=>{const kind=value(data,"kind");dispatch({type:"movement",stockId:value(data,"stock"),delta:number(data,"quantity")*(kind==="Stock out"||kind==="Negative adjustment"?-1:1),reason:kind+" · "+value(data,"reason")});})}><div className="grid gap-3 sm:grid-cols-2"><StockSelect stock={stock}/><Field label="Movement type"><Select className="control" name="kind">{["Stock in","Stock out","Positive adjustment","Negative adjustment"].map(x=><option key={x}>{x}</option>)}</Select></Field><Quantity/><Field label="Reason"><input className="control" name="reason" required/></Field></div><Button type="submit">Record movement</Button></form></Card><MovementHistory state={state} company={company}/></div>;
}
export function MovementHistory({state,company,limit}:{state:DemoState;company:CompanyFilter;limit?:number}) {
  const rows=state.movements.filter(x=>company==="ALL"||x.company===company).slice(0,limit);
  return <Card><h2 className="text-lg font-semibold">Movement history</h2>{rows.map(x=><div key={x.id} className="flex flex-wrap justify-between gap-2 border-b border-border py-3 last:border-0"><div><p className="font-semibold">{x.item} · {x.company}</p><p className="text-xs text-muted-foreground">{x.reason} · {x.reference} · {new Date(x.at).toLocaleString("en-PH",{timeZone:"Asia/Manila"})}</p></div><div className="text-right text-sm"><strong>{x.delta>0?"+":""}{x.delta} {x.unit}</strong><p className="text-xs text-muted-foreground">{x.before} → {x.after}</p></div></div>)}{!rows.length&&<Empty>No stock movements recorded.</Empty>}</Card>;
}
function StepForm({label,max,perform}:{label:string;max:number;perform:(qty:number)=>void}) {
  if(max<=0)return null;
  return <form className="flex flex-wrap items-end gap-2" onSubmit={event=>submit(event,data=>perform(number(data,"quantity")))}><div className="w-32"><Quantity label={label+" quantity"} max={max}/></div><Button type="submit">{label}</Button></form>;
}
export function Transfers({state,stock,company,dispatch}:{state:DemoState;stock:Stock[];company:CompanyFilter;dispatch:Dispatch}) {
  const [source,setSource]=useState("");const item=stock.find(x=>x.id===source);
  const rows=state.transfers.filter(x=>company==="ALL"||x.item.company===company||state.locations.find(l=>l.id===x.destination)?.company===company);
  return <div className="space-y-5"><Card><h2 className="mb-4 text-lg font-semibold">New transfer request</h2><form className="space-y-4" onSubmit={event=>{const draft=(event.nativeEvent as SubmitEvent).submitter?.getAttribute("value")==="draft";submit(event,data=>dispatch({type:"transfer",stockId:source,destination:value(data,"destination"),quantity:number(data,"quantity"),draft}));}}><div className="grid gap-3 lg:grid-cols-3"><Field label="Source / item"><Select required className="control" value={source} onChange={e=>setSource(e.target.value)}><option value="">Select stock</option>{stock.map(x=><option key={x.id} value={x.id}>{x.company} · {x.sku} · {x.name}</option>)}</Select></Field><Field label="Destination warehouse"><Select name="destination" key={source} required className="control" defaultValue=""><option value="">Select destination</option>{state.locations.filter(x=>item&&x.company!==item.company).map(x=><option key={x.id} value={x.id}>{locationLabel(state,x.id)}</option>)}</Select></Field><Quantity/></div>{item&&<p className="text-sm text-muted-foreground">Available in demo: {available(state,item.id)} {item.unit}</p>}<div className="flex flex-wrap gap-2"><Button type="submit" value="request">Submit demo request</Button><Button type="submit" value="draft" variant="outline">Save demo draft</Button></div></form></Card><Card><h2 className="text-lg font-semibold">Recent transfers</h2>{rows.map(x=><article key={x.id} className="space-y-3 border-b border-border py-4 last:border-0"><div className="flex flex-wrap justify-between gap-2"><div><p className="font-semibold">{x.id} · {x.item.name} × {x.quantity} {x.item.unit}</p><p className="text-xs text-muted-foreground">{locationLabel(state,x.item.location)} → {locationLabel(state,x.destination)} · Received {x.received}/{x.quantity}</p></div><span className="status status-neutral">{x.status}</span></div><div className="flex flex-wrap items-end gap-2">{x.status==="Draft"&&<Button onClick={()=>dispatch({type:"transfer-step",id:x.id,step:"submit"})}>Submit draft</Button>}{x.status==="Awaiting approval"&&<Button onClick={()=>dispatch({type:"transfer-step",id:x.id,step:"approve"})}>Approve demo</Button>}{x.status==="Approved"&&<Button onClick={()=>dispatch({type:"transfer-step",id:x.id,step:"dispatch"})}>Dispatch</Button>}{["In transit","Partially received"].includes(x.status)&&<StepForm label="Receive" max={x.quantity-x.received} perform={quantity=>dispatch({type:"transfer-step",id:x.id,step:"receive",quantity})}/>}
  {["Draft","Awaiting approval","Approved"].includes(x.status)&&<Button variant="outline" onClick={()=>dispatch({type:"transfer-step",id:x.id,step:"cancel"})}>Cancel transfer</Button>}</div></article>)}{!rows.length&&<Empty>No requests yet. Create a demo transfer above.</Empty>}</Card></div>;
}
export function Requisitions({state,stock,company,dispatch}:{state:DemoState;stock:Stock[];company:CompanyFilter;dispatch:Dispatch}) {
  const rows=state.requisitions.filter(x=>company==="ALL"||state.stock.find(s=>s.id===x.stockId)?.company===company);
  return <div className="space-y-5"><Card><h2 className="mb-4 text-lg font-semibold">Department request</h2><form className="space-y-4" onSubmit={event=>submit(event,data=>dispatch({type:"requisition",stockId:value(data,"stock"),quantity:number(data,"quantity"),department:value(data,"department"),purpose:value(data,"purpose")}))}><div className="grid gap-3 sm:grid-cols-2"><StockSelect stock={stock}/><Quantity/><Field label="Department"><input name="department" className="control" required/></Field><Field label="Purpose"><input name="purpose" className="control" required/></Field></div><Button type="submit">Submit requisition</Button></form></Card><Card><h2 className="text-lg font-semibold">Request queue</h2>{rows.map(x=><article key={x.id} className="space-y-2 border-b border-border py-4 last:border-0"><div className="flex flex-wrap justify-between gap-2"><div><strong>{x.id} · {state.stock.find(s=>s.id===x.stockId)?.name} · {x.department}</strong><p className="text-sm text-muted-foreground">{x.purpose} · Requested {x.quantity} · Issued {x.issued} · Returned {x.returned}</p></div><span className="status status-neutral">{x.status}</span></div><div className="flex flex-wrap items-end gap-2">{x.status==="Requested"&&<Button onClick={()=>dispatch({type:"requisition-step",id:x.id,step:"approve"})}>Approve request</Button>}{["Approved","Partially issued"].includes(x.status)&&<StepForm label="Issue" max={x.quantity-x.issued} perform={quantity=>dispatch({type:"requisition-step",id:x.id,step:"issue",quantity})}/>}
  {["Partially issued","Issued"].includes(x.status)&&<StepForm label="Return" max={x.issued-x.returned} perform={quantity=>dispatch({type:"requisition-step",id:x.id,step:"return",quantity})}/>}
  {["Requested","Approved"].includes(x.status)&&<Button variant="outline" onClick={()=>dispatch({type:"requisition-step",id:x.id,step:"cancel"})}>Cancel requisition</Button>}</div></article>)}{!rows.length&&<Empty>No department requests yet.</Empty>}</Card></div>;
}
export function Purchasing({state,company,dispatch,native=false}:{state:DemoState;company:CompanyFilter;dispatch:Dispatch;native?:boolean}) {
 const [tab,setTab]=useState("Purchase orders");
 const rows=state.purchases.filter(x=>company==="ALL"||state.stock.find(s=>s.id===x.stockId)?.company===company);
 return <Card><h2 className="text-lg font-semibold">Procurement handoff</h2><p className="mt-2 text-sm text-muted-foreground">Synthetic references represent the Material Sourcing procurement handoff. Supplier and purchase order creation remain in existing procurement; this preview does not call its APIs.</p>{native&&<a href="#/material-sourcing" className="mt-3 inline-block font-semibold text-primary underline">Open Material Sourcing</a>}<Tabs label="Purchasing views" items={["Purchase orders","Suppliers","Receiving"]} value={tab} onChange={setTab}>
 {tab==="Suppliers"&&<div>{[...new Set(rows.map(x=>x.supplier))].map(name=><div key={name} className="border-b border-border py-3"><strong>{name}</strong><p className="text-xs text-muted-foreground">Synthetic supplier reference · {rows.filter(x=>x.supplier===name).length} order(s)</p></div>)}</div>}
 {tab!=="Suppliers"&&rows.map(x=><article key={x.id} className="space-y-3 border-b border-border py-4 last:border-0"><div><strong>{x.id} · {x.supplier}</strong><p className="text-sm text-muted-foreground">{x.source} · {state.stock.find(s=>s.id===x.stockId)?.name} · Ordered {x.ordered} · Received {x.received} · Outstanding {x.ordered-x.received}</p></div><span className="status status-neutral">{x.received===x.ordered?"Received":x.received?"Partially received":"Awaiting delivery"}</span>{tab==="Receiving"&&<StepForm label="Receive purchase" max={x.ordered-x.received} perform={quantity=>dispatch({type:"purchase-receive",id:x.id,quantity})}/>}</article>)}
 {!rows.length&&<Empty>No purchase references for this company.</Empty>}
 </Tabs></Card>;
}
export function MovementChart({state,company}:{state:DemoState;company:CompanyFilter}) {
  const rows=state.movements.filter(x=>company==="ALL"||x.company===company);
  const groups=[...new Set(rows.map(x=>x.unit))].sort().map(unit=>({unit,in:rows.filter(x=>x.unit===unit&&x.delta>0).reduce((n,x)=>n+x.delta,0),out:rows.filter(x=>x.unit===unit&&x.delta<0).reduce((n,x)=>n-x.delta,0)}));
  return <Card><h2 className="text-lg font-semibold">Stock movement by unit</h2><p className="text-xs text-muted-foreground">Session movements only · units are never added together</p>{groups.map(x=><div key={x.unit} className="mt-3 space-y-1 text-sm"><strong>{x.unit}</strong><div className="flex items-center gap-2"><span className="w-16">In {x.in}</span><progress className="inventory-progress flex-1" value={x.in} max={Math.max(x.in,x.out,1)}/></div><div className="flex items-center gap-2"><span className="w-16">Out {x.out}</span><progress className="inventory-progress inventory-progress-out flex-1" value={x.out} max={Math.max(x.in,x.out,1)}/></div></div>)}{!groups.length&&<Empty>No movement data yet.</Empty>}</Card>;
}
export function Reports({state,stock,company}:{state:DemoState;stock:Stock[];company:CompanyFilter}) {
 const [tab,setTab]=useState("Stock on hand");
 const rows=state.movements.filter(x=>company==="ALL"||x.company===company);
 const consumption=rows.filter(x=>x.reason==="Department issue"||x.reason==="Department return"||x.reason.startsWith("Stock out"));
 function exportReport() {
  const lines:(string|number)[][]=tab==="Valuation"?[["Company","SKU","Location","Quantity","Unit","Demo unit cost PHP","Value PHP"],...stock.map(x=>[x.company,x.sku,x.location,x.quantity,x.unit,x.unitCost,x.quantity*x.unitCost])]:[["Company","SKU","Location","Quantity change","Unit","Reason","Reference","Timestamp"],...(tab==="Consumption"?consumption:rows).map(x=>[x.company,x.sku,x.location,x.delta,x.unit,x.reason,x.reference,x.at])];
  const csv=tab==="Stock on hand"?stockCsv(stock):lines.map(x=>x.map(csvCell).join(",")).join("\r\n");
  const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
  const link=document.createElement("a");link.href=url;link.download="inventory-"+tab.toLowerCase().replaceAll(" ","-")+"-demo.csv";link.click();URL.revokeObjectURL(url);
 }
 return <div className="space-y-5"><Card><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Inventory reports</h2><Button variant="outline" onClick={exportReport}>Export report CSV</Button></div><Tabs label="Report views" items={["Stock on hand","Valuation","Movements","Consumption"]} value={tab} onChange={setTab}>
 {tab==="Stock on hand"&&<div className="space-y-2">{stock.map(x=><div key={x.id} className="flex justify-between gap-2 border-b border-border py-2 text-sm"><span>{x.company} · {x.sku} · {x.name}</span><strong>{x.quantity} {x.unit}</strong></div>)}</div>}
 {tab==="Valuation"&&<div className="space-y-2">{stock.map(x=><div key={x.id} className="flex justify-between gap-2 border-b border-border py-2 text-sm"><span>{x.company} · {x.name}</span><strong>{currencies.format(x.quantity*x.unitCost)}</strong></div>)}<p className="font-semibold">Total: {currencies.format(stock.reduce((n,x)=>n+x.quantity*x.unitCost,0))}</p></div>}
 {tab==="Consumption"&&<div>{consumption.map(x=><p key={x.id} className="border-b border-border py-2 text-sm">{x.company} · {x.item} · {x.reason} · {x.delta} {x.unit}</p>)}{!consumption.length&&<Empty>No consumption recorded.</Empty>}</div>}
 {tab==="Movements"&&<MovementHistory state={state} company={company}/>}
 </Tabs></Card></div>;
}
