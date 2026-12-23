"use client";
import { useReducer, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { DataTable } from "@/components/ui/table";
import { Card } from "@/components/ui/card";
import { filterStock, stockCsv, stockStatus, summarize, type CompanyFilter, type Stock } from "@/lib/inventory";
import { initialDemo, applyDemo, type Action, type DemoState } from "@/lib/demo-operations";
import { ItemEditor, Locations, Movements, Transfers, Requisitions, Purchasing, Reports, MovementChart, MovementHistory, locationLabel } from "@/components/operations";

type Page = "Dashboard" | "Inventory" | "Locations" | "Stock Movements" | "Transfers" | "Requisitions" | "Purchasing" | "Reports";
const pages: Page[] = ["Dashboard","Inventory","Locations","Stock Movements","Transfers","Requisitions","Purchasing","Reports"];
function NavIcon({page}:{page:Page}) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{page==="Dashboard"?<><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>:page==="Inventory"?<><path d="m12 3 9 5v8l-9 5-9-5V8l9-5Z"/><path d="m3 8 9 5 9-5M12 13v8"/></>:<><path d="M3 8h17m-5-5 5 5-5 5M21 16H4m5-5-5 5 5 5"/></>}</svg>;
}
const pesos = new Intl.NumberFormat("en-PH",{style:"currency",currency:"PHP",maximumFractionDigits:0});
function Badge({ status }: {status:string}) {
  const tone = ["In stock","Received"].includes(status) ? "good" : status === "Out of stock" ? "bad" : ["Low stock","Awaiting approval"].includes(status) ? "warn" : "neutral";
  return <span className={"status status-"+tone}>{status}</span>;
}
type ViewState={model:DemoState;error:string;notice:string};
function reducer(state:ViewState,action:Action):ViewState {try{return {model:applyDemo(state.model,action),error:"",notice:"Demo operation recorded."};}catch(error){return {...state,error:error instanceof Error?error.message:"Demo operation failed.",notice:""};}}
export function InventoryApp({hostTheme}:{hostTheme?:"light"|"dark"}={}) {
  const [page,setPage] = useState<Page>("Dashboard");
  const [company,setCompany] = useState<CompanyFilter>("ALL");
  const [search,setSearch] = useState("");
  const [status,setStatus] = useState("All items");
  const [localTheme,setTheme] = useState<"light"|"dark">("light");
  const theme=hostTheme??localTheme;
  const [{model,error,notice},dispatch] = useReducer(reducer,undefined,()=>({model:initialDemo(),error:"",notice:""}));
  const [editor,setEditor] = useState<Stock|"new"|null>(null);
  const locationName=(id:string)=>locationLabel(model,id);
  const [selected,setSelected] = useState<Stock|null>(null);
  const companyStock = filterStock(model.stock,company,"","All items");
  const rows = filterStock(model.stock,company,search,status);
  const metrics = summarize(companyStock);
  function exportRows() {
    const url = URL.createObjectURL(new Blob([stockCsv(rows)],{type:"text/csv;charset=utf-8"}));
    const link = document.createElement("a");
    link.href = url; link.download = "inventory-demo.csv"; link.click(); URL.revokeObjectURL(url);
  }
  return <div data-theme={theme} className="inventory-root min-h-screen bg-background text-foreground">
    <div className="inventory-layout mx-auto flex min-h-screen max-w-[1920px] flex-col md:flex-row">
      <aside className="inventory-sidebar border-b border-border bg-card p-4 md:w-64 md:shrink-0 md:border-r md:border-b-0 md:p-6">
        <div className="mb-5 flex items-center gap-3 md:mb-10"><div className="grid size-10 place-items-center rounded-xl bg-primary font-bold text-primary-foreground">W</div><div><p className="font-bold tracking-tight">WASS/PSTI</p><p className="text-xs tracking-[0.15em] text-muted-foreground">INVENTORY</p></div></div>
        <nav aria-label="Inventory navigation" className="flex flex-wrap gap-2 md:flex-col">
          {pages.map(name => <Button key={name} variant="ghost" aria-current={page === name ? "page" : undefined} className="justify-start inventory-nav" onClick={()=>{setPage(name);setSelected(null);setEditor(null);}}><NavIcon page={name}/>{name}</Button>)}
        </nav>
        <div className="mt-8 hidden border-t border-border pt-4 text-xs leading-6 text-muted-foreground md:block">Synthetic workspace<br/>No production writes</div>
      </aside>
      <main className="min-w-0 flex-1">
        <header className="inventory-header flex flex-wrap items-center gap-3 border-b border-border bg-card px-4 py-5 md:px-8">
          <div className="mr-auto"><p className="text-xs font-medium text-muted-foreground">Work Management / Inventory</p><h1 className="text-2xl font-bold tracking-tight">{page}</h1></div>
          <label className="text-sm"><span className="sr-only">Company</span><Select value={company} onChange={event=>{setCompany(event.target.value as CompanyFilter);setSelected(null);setEditor(null);}}><option value="ALL">WASS + PSTI</option><option>WASS</option><option>PSTI</option></Select></label>
          {!hostTheme&&<Button variant="outline" onClick={()=>setTheme(theme==="light"?"dark":"light")}>{theme==="light"?"Dark mode":"Light mode"}</Button>}
        </header>
        <div className="inventory-content space-y-6 p-4 md:p-8">
          <div role="note" className="rounded-xl border border-border bg-muted px-4 py-3 text-sm"><strong>Frontend preview · synthetic data.</strong> No CRM records are read or changed. All demo operations reset when this page reloads.</div>
          {error&&!editor&&<p role="alert" className="rounded-lg border border-border p-3 text-sm font-semibold">{error}</p>}{notice&&<p role="status" className="text-sm">{notice}</p>}
          {page==="Dashboard" && <>
            <div className="inventory-kpis grid grid-cols-2 gap-3 xl:grid-cols-4">{[["Company SKUs",metrics.skus],["Stock value",pesos.format(metrics.value)],["Low / out of stock",metrics.low],["Pending purchase orders",model.purchases.filter(x=>x.received<x.ordered&&(company==="ALL"||model.stock.find(s=>s.id===x.stockId)?.company===company)).length]].map(([label,value])=><Card key={label}><p className="text-sm text-muted-foreground">{label}</p><p className="mt-2 text-xl font-bold tracking-tight sm:text-3xl">{value}</p></Card>)}</div>
            <div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]">
              <Card><h2 className="text-lg font-semibold">Inventory value by company</h2><p className="mb-6 text-sm text-muted-foreground">Illustrative stock valuation · PHP</p>{(["WASS","PSTI"] as const).filter(name=>company==="ALL"||company===name).map(name=>{const value=summarize(companyStock.filter(row=>row.company===name)).value;return <div key={name} className="mb-5"><div className="mb-2 flex justify-between text-sm"><span>{name}</span><strong>{pesos.format(value)}</strong></div><progress className="inventory-progress w-full" value={value} max={Math.max(metrics.value,1)}/></div>;})}</Card>
              <Card><h2 className="text-lg font-semibold">Reorder alerts</h2>{companyStock.filter(row=>stockStatus(row)!=="In stock").map(row=><div key={row.id} className="flex items-center justify-between gap-2 border-b border-border py-3 last:border-0"><div><p className="font-medium">{row.name}</p><p className="text-xs text-muted-foreground">{locationName(row.location)} · Min {row.min}</p></div><Badge status={stockStatus(row)}/></div>)}{!metrics.low&&<p className="mt-3 text-sm text-muted-foreground">No stock alerts.</p>}</Card>
            </div><MovementChart state={model} company={company}/><MovementHistory state={model} company={company} limit={5}/>
          </>}
          {page==="Inventory" && <>
            <Card className="space-y-4"><div className="flex flex-wrap items-center gap-3"><label className="min-w-48 flex-1"><span className="sr-only">Search stock</span><input className="control" placeholder="Search SKU, name or category" value={search} onChange={event=>{setSearch(event.target.value);setSelected(null);}}/></label><Button variant="outline" onClick={exportRows}>Export CSV</Button><Button onClick={()=>setEditor("new")}>New item</Button></div><div className="flex flex-wrap gap-2">{["All items","Low stock","Out of stock","In stock"].map(name=><Button key={name} variant={status===name?"default":"outline"} aria-pressed={status===name} onClick={()=>{setStatus(name);setSelected(null);}}>{name}</Button>)}</div><div className="inventory-table-layout hidden overflow-x-auto md:block"><DataTable className="min-w-[780px]"><thead className="bg-muted text-xs uppercase text-muted-foreground"><tr>{["SKU / item","Company / location","Category","On hand","Minimum","Status","Details"].map(name=><th scope="col" className="p-3" key={name}>{name}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.id} className="border-b border-border"><td className="p-3"><p className="font-semibold">{row.name}</p><p className="text-xs text-muted-foreground">{row.sku}</p></td><td className="p-3">{locationName(row.location)}</td><td className="p-3">{row.category}</td><td className="p-3">{row.quantity} {row.unit}</td><td className="p-3">{row.min}</td><td className="p-3"><Badge status={stockStatus(row)}/></td><td className="p-3"><Button variant="ghost" onClick={()=>setSelected(row)}>View</Button></td></tr>)}</tbody></DataTable>{!rows.length&&<p className="p-5 text-center text-muted-foreground">No matching stock records.</p>}</div><div className="inventory-mobile-layout space-y-3 md:hidden" aria-label="Mobile inventory records">{rows.map(row=><article key={row.id} className="rounded-xl border border-border p-3" data-mobile-stock={row.id}><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="text-xs text-muted-foreground">{row.sku}</p><h3 className="mt-1 font-semibold">{row.name}</h3></div><Badge status={stockStatus(row)}/></div><p className="mt-2 text-sm text-muted-foreground">{locationName(row.location)}</p><p className="text-xs text-muted-foreground">{row.category}</p><div className="mt-3 flex items-center justify-between gap-2"><div><p className="text-xs text-muted-foreground">On hand · Minimum {row.min}</p><p className="font-semibold">{row.quantity} {row.unit}</p></div><Button variant="outline" onClick={()=>setSelected(row)}>View</Button></div></article>)}{!rows.length&&<p className="p-5 text-center text-muted-foreground">No matching stock records.</p>}</div><p className="text-xs text-muted-foreground">{rows.length} demo stock records</p></Card>
            {selected&&!editor&&<Dialog title={selected.name} variant="sheet" onClose={()=>setSelected(null)}><p className="mt-3 text-sm">{selected.sku} · {locationName(selected.location)} · {selected.quantity} {selected.unit}</p><p className="mt-2 text-sm">Illustrative unit cost: {pesos.format(selected.unitCost)}</p><Button className="mt-4" onClick={()=>{setEditor(selected);setSelected(null);}}>Edit item</Button></Dialog>}
          </>}
          {page==="Locations"&&<Locations state={model} company={company} dispatch={dispatch}/>}
          {page==="Stock Movements"&&<Movements state={model} stock={companyStock} company={company} dispatch={dispatch}/>}
          {page==="Transfers"&&<Transfers state={model} stock={companyStock} company={company} dispatch={dispatch}/>}
          {page==="Requisitions"&&<Requisitions state={model} stock={companyStock} company={company} dispatch={dispatch}/>}
          {page==="Purchasing"&&<Purchasing state={model} company={company} dispatch={dispatch} native={!!hostTheme}/>}
          {page==="Reports"&&<Reports state={model} stock={companyStock} company={company}/>}
          {editor&&<ItemEditor state={model} company={company} existing={editor==="new"?undefined:editor} error={error} dispatch={dispatch} onClose={()=>{setEditor(null);setSelected(null);}}/>}

        </div>
      </main>
    </div>
  </div>;
}
