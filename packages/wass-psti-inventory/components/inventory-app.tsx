"use client";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { demoStock, filterStock, locations, stockCsv, stockStatus, summarize, validateTransfer, type CompanyFilter, type Stock, type Transfer } from "@/lib/inventory";

type Page = "Dashboard" | "Inventory" | "Transfers";
const pages: Page[] = ["Dashboard","Inventory","Transfers"];
function NavIcon({page}:{page:Page}) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{page==="Dashboard"?<><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>:page==="Inventory"?<><path d="m12 3 9 5v8l-9 5-9-5V8l9-5Z"/><path d="m3 8 9 5 9-5M12 13v8"/></>:<><path d="M3 8h17m-5-5 5 5-5 5M21 16H4m5-5-5 5 5 5"/></>}</svg>;
}
const pesos = new Intl.NumberFormat("en-PH",{style:"currency",currency:"PHP",maximumFractionDigits:0});
function Badge({ status }: {status:string}) {
  const tone = ["In stock","Received"].includes(status) ? "good" : status === "Out of stock" ? "bad" : ["Low stock","Awaiting approval"].includes(status) ? "warn" : "neutral";
  return <span className={"status status-"+tone}>{status}</span>;
}
function locationName(id: string) { const location = locations.find(row => row.id === id); return location ? location.company+" · "+location.name : id; }
export function InventoryApp() {
  const [page,setPage] = useState<Page>("Dashboard");
  const [company,setCompany] = useState<CompanyFilter>("ALL");
  const [search,setSearch] = useState("");
  const [status,setStatus] = useState("All items");
  const [theme,setTheme] = useState<"light"|"dark">("light");
  const [transfers,setTransfers] = useState<Transfer[]>([]);
  const [selected,setSelected] = useState<Stock|null>(null);
  const companyStock = filterStock(demoStock,company,"","All items");
  const rows = filterStock(demoStock,company,search,status);
  const metrics = summarize(companyStock);
  const visibleTransfers = transfers.filter(row => company === "ALL" || row.from === company || row.to === company);
  function exportRows() {
    const url = URL.createObjectURL(new Blob([stockCsv(rows)],{type:"text/csv;charset=utf-8"}));
    const link = document.createElement("a");
    link.href = url; link.download = "inventory-demo.csv"; link.click(); URL.revokeObjectURL(url);
  }
  return <div data-theme={theme} className="min-h-screen bg-background text-foreground">
    <div className="mx-auto flex min-h-screen max-w-[1920px] flex-col md:flex-row">
      <aside className="border-b border-border bg-card p-4 md:w-64 md:shrink-0 md:border-r md:border-b-0 md:p-6">
        <div className="mb-5 flex items-center gap-3 md:mb-10"><div className="grid size-10 place-items-center rounded-xl bg-primary font-bold text-primary-foreground">W</div><div><p className="font-bold tracking-tight">WASS/PSTI</p><p className="text-xs tracking-[0.15em] text-muted-foreground">INVENTORY</p></div></div>
        <nav aria-label="Inventory navigation" className="flex flex-wrap gap-2 md:flex-col">
          {pages.map(name => <Button key={name} variant="ghost" aria-current={page === name ? "page" : undefined} className="justify-start inventory-nav" onClick={()=>{setPage(name);setSelected(null);}}><NavIcon page={name}/>{name}</Button>)}
        </nav>
        <div className="mt-8 hidden border-t border-border pt-4 text-xs leading-6 text-muted-foreground md:block">Planned modules<br/>Stock movements · Requisitions<br/>Purchasing · Reports · Settings<br/>Not available in this preview</div>
      </aside>
      <main className="min-w-0 flex-1">
        <header className="flex flex-wrap items-center gap-3 border-b border-border bg-card px-4 py-5 md:px-8">
          <div className="mr-auto"><p className="text-xs font-medium text-muted-foreground">Work Management / Inventory</p><h1 className="text-2xl font-bold tracking-tight">{page}</h1></div>
          <label className="text-sm"><span className="sr-only">Company</span><select className="control" value={company} onChange={event=>{setCompany(event.target.value as CompanyFilter);setSelected(null);}}><option value="ALL">WASS + PSTI</option><option>WASS</option><option>PSTI</option></select></label>
          <Button variant="outline" onClick={()=>setTheme(theme==="light"?"dark":"light")}>{theme==="light"?"Dark mode":"Light mode"}</Button>
        </header>
        <div className="space-y-6 p-4 md:p-8">
          <div role="note" className="rounded-xl border border-border bg-muted px-4 py-3 text-sm"><strong>Frontend preview · synthetic data.</strong> No CRM records are read or changed. Demo transfer requests reset when this page reloads.</div>
          {page==="Dashboard" && <>
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[["Company SKUs",metrics.skus],["Stock value",pesos.format(metrics.value)],["Low / out of stock",metrics.low],["Storage locations",metrics.locations]].map(([label,value])=><Card key={label}><p className="text-sm text-muted-foreground">{label}</p><p className="mt-2 text-xl font-bold tracking-tight sm:text-3xl">{value}</p></Card>)}</div>
            <div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]">
              <Card><h2 className="text-lg font-semibold">Inventory value by company</h2><p className="mb-6 text-sm text-muted-foreground">Illustrative stock valuation · PHP</p>{(["WASS","PSTI"] as const).filter(name=>company==="ALL"||company===name).map(name=>{const value=summarize(companyStock.filter(row=>row.company===name)).value;return <div key={name} className="mb-5"><div className="mb-2 flex justify-between text-sm"><span>{name}</span><strong>{pesos.format(value)}</strong></div><div className="h-3 rounded-full bg-muted"><div className="h-3 rounded-full bg-primary" style={{width:(metrics.value?value/metrics.value*100:0)+"%"}}/></div></div>;})}</Card>
              <Card><h2 className="text-lg font-semibold">Reorder alerts</h2>{companyStock.filter(row=>stockStatus(row)!=="In stock").map(row=><div key={row.id} className="flex items-center justify-between gap-2 border-b border-border py-3 last:border-0"><div><p className="font-medium">{row.name}</p><p className="text-xs text-muted-foreground">{locationName(row.location)} · Min {row.min}</p></div><Badge status={stockStatus(row)}/></div>)}{!metrics.low&&<p className="mt-3 text-sm text-muted-foreground">No stock alerts.</p>}</Card>
            </div><Card><h2 className="text-lg font-semibold">Recent demo activity</h2>{visibleTransfers.length?visibleTransfers.map(row=><p key={row.id} className="border-b border-border py-3 text-sm last:border-0">{row.id} · {row.from} → {row.to} · {row.item} · {row.quantity} {row.unit} · {row.status}</p>):<p className="mt-3 text-sm text-muted-foreground">No transfer requests in this demo session.</p>}</Card>
          </>}
          {page==="Inventory" && <>
            <Card className="space-y-4"><div className="flex flex-wrap items-center gap-3"><label className="min-w-48 flex-1"><span className="sr-only">Search stock</span><input className="control" placeholder="Search SKU, name or category" value={search} onChange={event=>{setSearch(event.target.value);setSelected(null);}}/></label><Button variant="outline" onClick={exportRows}>Export CSV</Button></div><div className="flex flex-wrap gap-2">{["All items","Low stock","Out of stock","In stock"].map(name=><Button key={name} variant={status===name?"default":"outline"} aria-pressed={status===name} onClick={()=>{setStatus(name);setSelected(null);}}>{name}</Button>)}</div><div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[780px] text-left text-sm"><thead className="bg-muted text-xs uppercase text-muted-foreground"><tr>{["SKU / item","Company / location","Category","On hand","Minimum","Status","Details"].map(name=><th scope="col" className="p-3" key={name}>{name}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.id} className="border-b border-border"><td className="p-3"><p className="font-semibold">{row.name}</p><p className="text-xs text-muted-foreground">{row.sku}</p></td><td className="p-3">{locationName(row.location)}</td><td className="p-3">{row.category}</td><td className="p-3">{row.quantity} {row.unit}</td><td className="p-3">{row.min}</td><td className="p-3"><Badge status={stockStatus(row)}/></td><td className="p-3"><Button variant="ghost" onClick={()=>setSelected(row)}>View</Button></td></tr>)}</tbody></table>{!rows.length&&<p className="p-5 text-center text-muted-foreground">No matching stock records.</p>}</div><div className="space-y-3 md:hidden" aria-label="Mobile inventory records">{rows.map(row=><article key={row.id} className="rounded-xl border border-border p-3" data-mobile-stock={row.id}><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="text-xs text-muted-foreground">{row.sku}</p><h3 className="mt-1 font-semibold">{row.name}</h3></div><Badge status={stockStatus(row)}/></div><p className="mt-2 text-sm text-muted-foreground">{locationName(row.location)}</p><p className="text-xs text-muted-foreground">{row.category}</p><div className="mt-3 flex items-center justify-between gap-2"><div><p className="text-xs text-muted-foreground">On hand · Minimum {row.min}</p><p className="font-semibold">{row.quantity} {row.unit}</p></div><Button variant="outline" onClick={()=>setSelected(row)}>View</Button></div></article>)}{!rows.length&&<p className="p-5 text-center text-muted-foreground">No matching stock records.</p>}</div><p className="text-xs text-muted-foreground">{rows.length} demo stock records</p></Card>
            {selected&&<Card><div className="flex items-center justify-between"><h2 className="text-lg font-semibold">{selected.name}</h2><Button variant="outline" onClick={()=>setSelected(null)}>Close</Button></div><p className="mt-3 text-sm">{selected.sku} · {locationName(selected.location)} · {selected.quantity} {selected.unit}</p><p className="mt-2 text-sm">Illustrative unit cost: {pesos.format(selected.unitCost)}</p></Card>}
          </>}
          {page==="Transfers" && <><TransferForm key={company} stock={companyStock} transfers={transfers} onAdd={row=>setTransfers(previous=>[row,...previous])}/><Card><h2 className="text-lg font-semibold">Recent transfers</h2>{visibleTransfers.length?visibleTransfers.map(row=><div key={row.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-4 last:border-0"><div><p className="font-medium">{row.id} · {row.item} × {row.quantity} {row.unit}</p><p className="text-sm text-muted-foreground">{locationName(row.fromLocation)} → {locationName(row.toLocation)}</p></div><Badge status={row.status}/></div>):<p className="mt-3 text-sm text-muted-foreground">No requests yet. Create a demo transfer above.</p>}</Card></>}
        </div>
      </main>
    </div>
  </div>;
}
function TransferForm({stock,transfers,onAdd}:{stock:Stock[];transfers:Transfer[];onAdd:(row:Transfer)=>void}) {
  const [source,setSource]=useState("");
  const [destination,setDestination]=useState("");
  const [quantity,setQuantity]=useState("");
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const item=stock.find(row=>row.id===source);
  const reserved=transfers.filter(row=>row.sourceId===source&&row.status==="Awaiting approval").reduce((sum,row)=>sum+row.quantity,0);
  function save(event:FormEvent<HTMLFormElement>,draft:boolean) {
    event.preventDefault();setNotice("");
    const problem=validateTransfer(item,destination,quantity,reserved);
    const target=locations.find(row=>row.id===destination);
    if(problem||!item||!target){setError(problem??"Select valid locations.");return;}
    onAdd({id:"DEMO-"+String(transfers.length+1).padStart(3,"0"),sourceId:item.id,from:item.company,to:target.company,fromLocation:item.location,toLocation:target.id,item:item.name,quantity:Number(quantity),unit:item.unit,status:draft?"Draft":"Awaiting approval"});
    setError("");setQuantity("");setNotice(draft?"Demo draft created.":"Demo request submitted. No stock movement occurred.");
  }
  return <Card><h2 className="text-lg font-semibold">New transfer request</h2><p className="mt-1 text-sm text-muted-foreground">Select a company-specific stock record and the receiving warehouse.</p><form className="mt-5 space-y-4" onSubmit={event=>save(event,(event.nativeEvent as SubmitEvent).submitter?.getAttribute("value")==="draft")}>
    <div className="grid gap-4 lg:grid-cols-3"><label className="space-y-1 text-sm"><span>Source / item</span><select required className="control" value={source} onChange={event=>{setSource(event.target.value);setDestination("");setError("");}}><option value="">Select stock</option>{stock.map(row=><option key={row.id} value={row.id}>{row.company} · {row.sku} · {row.name}</option>)}</select></label><label className="space-y-1 text-sm"><span>Destination warehouse</span><select required className="control" value={destination} onChange={event=>setDestination(event.target.value)}><option value="">Select destination</option>{locations.filter(row=>item&&row.company!==item.company).map(row=><option key={row.id} value={row.id}>{row.company} · {row.name}</option>)}</select></label><label className="space-y-1 text-sm"><span>Quantity {item?"("+item.unit+")":""}</span><input required className="control" type="number" min="1" step="1" value={quantity} onChange={event=>setQuantity(event.target.value)}/></label></div>
    {item&&<p className="text-sm text-muted-foreground">Source: {locationName(item.location)} · Available in demo: {item.quantity-reserved} {item.unit}</p>}{error&&<p role="alert" className="text-sm font-semibold text-foreground">{error}</p>}{notice&&<p role="status" className="text-sm">{notice}</p>}
    <div className="flex flex-wrap gap-2"><Button type="submit" value="request">Submit demo request</Button><Button type="submit" value="draft" variant="outline">Save demo draft</Button></div>
  </form></Card>;
}
