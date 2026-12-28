"use client";
import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import {INVENTORY_VIEWS} from "../../../frontend/inventory-route.js";
import {Activity,BookOpen,ChartNoAxesColumnIncreasing,ClipboardList,LayoutDashboard,MapPin,Package,ShoppingCart,Truck,type LucideIcon} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Dialog} from "@/components/ui/dialog";
import {Select} from "@/components/ui/select";
import {Card} from "@/components/ui/card";
import {csvCell} from "@/lib/inventory";
import {inventoryErrorMessage,referencePath,type CompanyFilter,type Item,type ReferenceKind,type ReferenceRecord,type Snapshot,type NativeInventoryRepository,type InventoryMetrics,type StockOverview,type ItemLabel,type PurchaseMetrics} from "@/lib/native-inventory";
import {mergeVisibleStock} from "@/lib/inventory-quiet-refresh";
import {IdentifierScanner} from "@/components/identifier-scanner";
import {ReplenishmentEditor} from "@/components/replenishment-editor";
import {OperationalDashboard} from "@/components/operational-dashboard";
import {NativeReports} from "@/components/native-reports";
import {NativePurchasing} from "@/components/native-purchasing";
import {NativeInventoryOperations,MovementHistory,type OperationState} from "@/components/native-inventory-operations";
import {ItemEditor,ReferenceEditor,referenceLabels} from "@/components/native-inventory-editors";
import {NativeInventoryRecordList,InventoryItemStatus,inventoryStockText,type InventoryListRow} from "@/components/native-inventory-record-list";
export type InventoryView=(typeof INVENTORY_VIEWS)[number]["id"];
type Page=(typeof INVENTORY_VIEWS)[number]["label"];
export type InventoryNavigation={
  initialView: InventoryView;
  onViewChange?: (view:InventoryView)=>void;
  register: (navigation:{select:(view:InventoryView)=>boolean;refreshQuiet:(canApply:()=>boolean)=>Promise<boolean>}|null)=>void;
};
type Editor={kind:"item";record?:Item}|{kind:ReferenceKind;record?:ReferenceRecord};
const currency=new Intl.NumberFormat("en-PH",{style:"currency",currency:"PHP",maximumFractionDigits:4});
const pageIcons:Record<Page,LucideIcon>={
  Dashboard:LayoutDashboard,
  Inventory:Package,
  Locations:MapPin,
  "Reference directories":BookOpen,
  "Stock Movements":Activity,
  Transfers:Truck,
  Requisitions:ClipboardList,
  Purchasing:ShoppingCart,
  Reports:ChartNoAxesColumnIncreasing,
};
function NavIcon({page}:{page:Page}) {
  const Icon=pageIcons[page];
  return <Icon aria-hidden="true" size={20} strokeWidth={1.8} className="shrink-0"/>;
}
function nameOf(rows:ReferenceRecord[],id:string|null){return rows.find(r=>r.id===id)?.name??(id?"Unavailable reference":"Not assigned");}
/** Match the existing CSS container and viewport breakpoints. The native host
 * can be narrower than its browser. Only the visible record layout is mounted. */
function useInventoryCompactLayout(root:React.RefObject<HTMLDivElement|null>){
  const [compact,setCompact]=useState(true);
  useLayoutEffect(()=>{
    const node=root.current,win=node?.ownerDocument.defaultView;
    if(!node||!win)return;
    const media=win.matchMedia("(min-width: 48rem)");
    function update(width=node!.getBoundingClientRect().width){
      setCompact(!media.matches||width<=767);
    }
    update();
    const observer=new ResizeObserver(entries=>{const entry=entries.find(item=>item.target===node);if(entry)update(entry.contentRect.width);});
    observer.observe(node);
    const onMedia=()=>update();
    media.addEventListener("change",onMedia);
    return()=>{observer.disconnect();media.removeEventListener("change",onMedia);};
  },[root]);
  return compact;
}
function inventoryListRows(snapshot:Snapshot|null):InventoryListRow[]{
  if(!snapshot)return [];
  const categories=new Map<string, string>(),locations=new Map<string,string>(),units=new Map<string,string>();
  const lookup=(cache:Map<string,string>,id:string|null|undefined,get:()=>string)=>{
    const key=id??"";
    if(!cache.has(key))cache.set(key,get());
    return cache.get(key)!;
  };
  return snapshot.items.map(item=>{
    const category=lookup(categories,item.category_id,()=>referencePath(snapshot.categories,item.category_id));
    const location=lookup(locations,item.default_location_id,()=>referencePath(snapshot.locations,item.default_location_id));
    const unit=lookup(units,item.unit_id,()=>nameOf(snapshot.units,item.unit_id));
    return {item,category,location,unit,searchFields:[item.sku,item.name,item.company_code,category,...item.identifiers.map(x=>x.value)].map(value=>value.toLowerCase())};
  });
}
function exportItems(items:Item[],snapshot:Snapshot) {
  const rows=[["SKU","Item","Company","Category","Unit","Default location","Minimum","Unit cost (PHP)","Selling price (PHP)","Status"],
    ...items.map(i=>[i.sku,i.name,i.company_code,referencePath(snapshot.categories,i.category_id),nameOf(snapshot.units,i.unit_id),referencePath(snapshot.locations,i.default_location_id),i.minimum_quantity,i.unit_cost??"",i.selling_price??"",i.archived_at?"Archived":"Active"])];
  const url=URL.createObjectURL(new Blob([rows.map(row=>row.map(csvCell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
  const link=document.createElement("a");link.href=url;link.download="inventory-master-data.csv";link.click();URL.revokeObjectURL(url);
}
export function NativeInventoryApp({repository,hostTheme,navigation}:{repository:NativeInventoryRepository;hostTheme:"light"|"dark";navigation?:InventoryNavigation}) {
  const rootRef=useRef<HTMLDivElement>(null);
  const compact=useInventoryCompactLayout(rootRef);
  const [view,setView]=useState<InventoryView>(navigation?.initialView??"dashboard");
  const page=INVENTORY_VIEWS.find(item=>item.id===view)?.label??"Dashboard";
  const selectedView=useRef(view);
  const [company,setCompany]=useState<CompanyFilter>("ALL"),[search,setSearch]=useState("");
  const [listPage,setListPage]=useState(0);
  const [scannerOpen,setScannerOpen]=useState(false);
  const [includeArchived,setIncludeArchived]=useState(false),[snapshot,setSnapshot]=useState<Snapshot|null>(null);
  const [loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const [editor,setEditor]=useState<Editor|null>(null),[selected,setSelected]=useState<Item|null>(null),[confirmArchive,setConfirmArchive]=useState(false);
  const [busy,setBusy]=useState(false),[writeError,setWriteError]=useState("");
  const generation=useRef(0),writing=useRef(false);
  const [metrics,setMetrics]=useState<InventoryMetrics|null>(null),[metricsError,setMetricsError]=useState("");
  const [metricRevision,setMetricRevision]=useState(0),[operation,setOperation]=useState<OperationState>({pending:null,busy:false});
  const transactionPage=page==="Stock Movements"||page==="Transfers"||page==="Requisitions";
  const locked=busy||operation.busy||!!operation.pending;
  const editedForms=useRef(new Set<HTMLFormElement>());
  function canLeave(){
    if(writing.current||locked)return false;
    const edited=[...editedForms.current].some(form=>form.isConnected);
    return !edited||window.confirm("Leave this Inventory view and discard unsaved changes?");
  }
  function selectView(next:InventoryView,fromHost=false){
    if(!INVENTORY_VIEWS.some(item=>item.id===next))return false;
    if(selectedView.current===next)return true;
    if(!canLeave())return false;
    editedForms.current.clear();
    selectedView.current=next;
    setView(next);closeEditor();setScannerOpen(false);
    if(!fromHost)navigation?.onViewChange?.(next);
    return true;
  }
  useEffect(()=>{
    let active=true;setMetricsError("");
    if(!snapshot){setMetrics(null);return;}
    void repository.metrics(company).then(result=>{if(active)setMetrics(result);}).catch(e=>{
      if(!active)return;setMetrics(null);const code=(e as {code?:string;status?:number}|null);
      if(code?.code!=="PGRST202"&&code?.status!==404)setMetricsError(inventoryErrorMessage(e));
    });
    return()=>{active=false;};
  },[repository,company,snapshot,metricRevision]);
  const [purchaseMetrics,setPurchaseMetrics]=useState<PurchaseMetrics|null>(null);
  useEffect(()=>{
    let active=true;setPurchaseMetrics(null);
    if(metrics&&page==="Dashboard")void repository.purchaseMetrics(company).then(result=>{if(active)setPurchaseMetrics(result);}).catch(()=>{});
    return()=>{active=false;};
  },[repository,company,metrics,page,metricRevision]);
  const [historyLabels,setHistoryLabels]=useState<ItemLabel[]>([]);
  useEffect(()=>{
    let active=true;setHistoryLabels([]);
    if(!metrics||!snapshot||page!=="Dashboard")return;
    const ids=[...new Set(metrics.recent.map(m=>m.item_id))].filter(id=>!snapshot.items.some(i=>i.id===id));
    if(ids.length)void repository.itemLabels(ids).then(rows=>{if(active)setHistoryLabels(rows);}).catch(()=>{});
    return()=>{active=false;};
  },[repository,metrics,snapshot,page]);
  const [overview,setOverview]=useState<StockOverview[]>([]),[overviewError,setOverviewError]=useState("");
  const overviewLoading=useRef(false);
  useEffect(()=>{
    let active=true;overviewLoading.current=false;setOverview([]);setOverviewError("");
    if(!metrics||!snapshot||page!=="Inventory")return;
    overviewLoading.current=true;
    async function loadOverview(){
      const result:StockOverview[]=[];const items=snapshot!.items;
      for(let i=0;i<items.length;i+=100){result.push(...await repository.stockOverview(items.slice(i,i+100),company));if(!active)return;}
      if(active)setOverview(result);
    }
    void loadOverview().catch(e=>{if(active)setOverviewError(inventoryErrorMessage(e));}).finally(()=>{if(active)overviewLoading.current=false;});
    return()=>{active=false;overviewLoading.current=false;};
  },[repository,company,snapshot,page,metrics]);
  const stockById=useMemo(()=>{
    const index=new Map<string,StockOverview>();
    for(const row of overview)if(!index.has(row.item_id))index.set(row.item_id,row);
    return index;
  },[overview]);
  function stockText(id:string){return inventoryStockText(stockById.get(id),!!metrics);}
  function refreshMetrics(){editedForms.current.clear();setMetricRevision(v=>v+1);}
  async function load(more=false) {
    const request=++generation.current;
    setLoading(true);setError("");
    if(!more){setSnapshot(null);setListPage(0);}
    try {
      const result=await repository.snapshot(company,more?snapshot?.nextCursor??null:null,includeArchived);
      if(generation.current!==request)return;
      if(more&&snapshot){
        const existing=new Set(snapshot.items.map(i=>i.id));
        if(result.items.some(i=>existing.has(i.id)))throw Error("Duplicate page");
        setSnapshot({...result,items:[...snapshot.items,...result.items]});
      }else setSnapshot(result);
    }catch(e){if(generation.current===request)setError(inventoryErrorMessage(e));}
    finally{if(generation.current===request)setLoading(false);}
  }
  useEffect(()=>{void load();return()=>{generation.current++;};},[repository,company,includeArchived]);
  function closeEditor(){if(writing.current)return;setEditor(null);setSelected(null);setConfirmArchive(false);setWriteError("");}
  function openEditor(next:Editor){setWriteError("");setSelected(null);setEditor(next);}
  async function mutate(operation:()=>Promise<unknown>) {
    if(writing.current||loading)return;
    writing.current=true;setBusy(true);setWriteError("");setNotice("");
    const request=generation.current;
    try{
      await operation();
      if(generation.current!==request)return;
      setEditor(null);setSelected(null);setConfirmArchive(false);
      setNotice("Saved to the native Inventory database.");
      await load();
    }catch(e){if(generation.current===request)setWriteError(inventoryErrorMessage(e));}
    finally{writing.current=false;setBusy(false);}
  }
  const indexedRows=useMemo(()=>page==="Inventory"?inventoryListRows(snapshot):[],[snapshot,page]);
  const query=search.trim().toLowerCase();
  const filteredRows=useMemo(()=>query?indexedRows.filter(row=>row.searchFields.some(value=>value.includes(query))):indexedRows,[indexedRows,query]);
  const rows=useMemo(()=>filteredRows.map(row=>row.item),[filteredRows]);
  // The server still loads authorized batches and CSV still contains every
  // filtered loaded record. Only the current client page is mounted.
  const pageSize=50;
  const pageCount=Math.max(1,Math.ceil(filteredRows.length/pageSize));
  const currentPage=Math.min(listPage,pageCount-1);
  const pageRows=useMemo(()=>filteredRows.slice(currentPage*pageSize,(currentPage+1)*pageSize),[filteredRows,currentPage]);
  const quietBusy=useRef(false),quietRevision=useRef(0);
  useLayoutEffect(()=>{
    const revision=++quietRevision.current;
    function eligible(canApply:()=>boolean){
      const root=rootRef.current;
      const tree=root?.getRootNode();
      const focus=tree instanceof ShadowRoot?tree.activeElement:root?.ownerDocument.activeElement;
      return !!root?.isConnected&&root.ownerDocument.visibilityState!=="hidden"&&
        root.ownerDocument.defaultView?.navigator.onLine!==false&&canApply()&&
        quietRevision.current===revision&&selectedView.current===view&&page==="Inventory"&&
        !!snapshot&&!!metrics&&!loading&&!overviewLoading.current&&!error&&!locked&&!writing.current&&
        !editor&&!selected&&!scannerOpen&&!confirmArchive&&
        ![...editedForms.current].some(form=>form.isConnected)&&
        !(focus instanceof HTMLElement&&focus.matches("input,textarea,select,[contenteditable=true]"));
    }
    async function refreshQuiet(canApply:()=>boolean){
      if(quietBusy.current||!pageRows.length||!eligible(canApply))return false;
      const request=generation.current;
      quietBusy.current=true;
      try{
        const latest=await repository.stockOverview(pageRows.map(row=>row.item),company);
        if(generation.current!==request||!eligible(canApply))return false;
        const merged=mergeVisibleStock(overview,latest);
        if(merged===overview)return false;
        setOverview(merged);
        return true;
      }catch(e){
        if(generation.current!==request||!eligible(canApply))return false;
        const failure=e as {code?:string;status?:number}|null;
        if(failure?.status===401||failure?.status===403||failure?.code==="42501"||failure?.code==="28000"){
          generation.current++;
          setSnapshot(null);setMetrics(null);setOverview([]);setError(inventoryErrorMessage(e));
          return false;
        }
        throw e;
      }finally{quietBusy.current=false;}
    }
    navigation?.register({select:next=>selectView(next,true),refreshQuiet});
    return()=>{quietRevision.current++;navigation?.register(null);};
  });
  const openItemDetails=useCallback((item:Item)=>{setWriteError("");setSelected(item);},[]);
  function directory(kind:ReferenceKind,records:ReferenceRecord[]){
    return <Card key={kind} className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">{referenceLabels[kind]} directory</h2><Button disabled={busy||loading} onClick={()=>openEditor({kind})}>New {referenceLabels[kind].toLowerCase()}</Button></div>
      {records.length===0?<p className="py-3 text-sm text-muted-foreground">No records yet.</p>:records.map(r=><div key={r.id} className="flex items-center justify-between gap-2 border-b border-border py-3 last:border-0"><div className="min-w-0 break-words"><p className="font-medium">{kind==="location"?r.company_code+" · ":""}{kind==="category"||kind==="location"?referencePath(records,r.id):r.name}</p>{kind==="supplier"&&<p className="text-sm text-muted-foreground">{[r.contact_email,r.contact_phone].filter(Boolean).join(" · ")}</p>}</div><Button variant="outline" disabled={busy||loading} onClick={()=>openEditor({kind,record:r})}>Edit</Button></div>)}
    </Card>;
  }
  return <div ref={rootRef} data-theme={hostTheme} className="inventory-root min-h-screen bg-background text-foreground">
    <div className="inventory-layout mx-auto flex min-h-screen max-w-[1920px] flex-col md:flex-row">
      <aside className="inventory-sidebar inventory-local-nav border-b border-border bg-card p-4 md:w-64 md:shrink-0 md:border-r md:border-b-0 md:p-6">
        <div className="mb-5 flex items-center gap-3 md:mb-10"><div className="grid size-10 place-items-center rounded-xl bg-primary font-bold text-primary-foreground">W</div><div><p className="font-bold tracking-tight">WASS/PSTI</p><p className="text-xs tracking-[0.15em] text-muted-foreground">INVENTORY</p></div></div>
        <nav aria-label="Inventory navigation" className="flex flex-wrap gap-2 md:flex-col">{INVENTORY_VIEWS.map(({id,label})=><Button key={id} disabled={locked} variant="ghost" aria-current={view===id?"page":undefined} className="justify-start inventory-nav" onClick={()=>selectView(id)}><NavIcon page={label}/>{label}</Button>)}</nav>
        <div className="mt-8 hidden border-t border-border pt-4 text-xs leading-6 text-muted-foreground md:block">Native workspace<br/>Persistent master data</div>
      </aside>
      <main className="min-w-0 flex-1" onChangeCapture={event=>{
        if(event.target instanceof HTMLElement&&(transactionPage||page==="Purchasing"||event.target.closest("dialog"))){
          const form=event.target.closest("form");
          if(form)editedForms.current.add(form);
        }
      }}>
        <header className="inventory-header flex flex-wrap items-center gap-3 border-b border-border bg-card px-4 py-5 md:px-8">
          <div className="mr-auto"><p className="text-xs font-medium text-muted-foreground">Work Management / Inventory</p><h1 className="text-2xl font-bold tracking-tight">{page}</h1></div>
          <label className="text-sm"><span className="sr-only">Company</span><Select value={company} disabled={locked||loading} onChange={e=>{generation.current++;setSnapshot(null);setLoading(true);setCompany(e.target.value as CompanyFilter);setListPage(0);closeEditor();setNotice("");}}><option value="ALL">WASS + PSTI</option>{(snapshot?.companies??[]).map(c=><option key={c.id} value={c.code}>{c.code} — {c.name}</option>)}</Select></label>
          <Button variant="outline" disabled={locked||loading} onClick={()=>{closeEditor();setNotice("");void load();}}>Refresh</Button>
        </header>
        <div className="inventory-content space-y-6 p-4 md:p-8">
          <div role="note" className="rounded-xl border border-border bg-muted px-4 py-3 text-sm"><strong>Native Inventory · persistent master data.</strong> {metrics?"Native stock transactions are available.":"Stock transactions and quantity-based metrics are not yet available."}</div>
          {metricsError&&<p role="alert" className="text-sm">{metricsError}</p>}
          {loading&&<p role="status" className="text-sm">Loading Inventory records…</p>}
          {error&&<div role="alert" className="rounded-lg border border-border p-3 text-sm"><p>{error}</p><Button className="mt-2" variant="outline" disabled={loading||busy} onClick={()=>void load()}>Retry read</Button></div>}
          {notice&&<p role="status" className="text-sm">{notice}</p>}
          {snapshot&&page==="Dashboard"&&<>
            <div className="inventory-kpis grid grid-cols-2 gap-3 xl:grid-cols-4">{[["Company SKUs",metrics?.activeItems??snapshot.activeItemCount],["In stock",metrics?.inStock??"Not yet available"],["Low / out of stock",metrics?metrics.lowStock+metrics.outOfStock:"Not yet available"],["Open transfers",metrics?.openTransfers??"Not yet available"]].map(([label,count])=><Card key={label}><p className="text-sm text-muted-foreground">{label}</p><p className="mt-2 text-xl font-bold tracking-tight sm:text-3xl">{count}</p></Card>)}</div>
            <div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]"><Card><h2 className="text-lg font-semibold">Inventory value by company</h2><p className="mt-3 text-sm text-muted-foreground">Financial valuation is not yet implemented. Physical stock quantities are tracked by the native transaction engine.</p></Card><Card><h2 className="text-lg font-semibold">Reorder alerts</h2><p className="mt-3 text-sm text-muted-foreground">{metrics?metrics.outOfStock+" out of stock · "+metrics.lowStock+" low stock · "+metrics.reservedItems+" reserved SKUs":"Not yet available until quantity balances are implemented."}</p></Card></div>
            <Card><h2 className="text-lg font-semibold">Purchasing and incoming stock</h2>{purchaseMetrics?<div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">{[["Open orders",purchaseMetrics.openOrders],["Awaiting confirmation",purchaseMetrics.awaitingConfirmation],["Incoming SKUs",purchaseMetrics.incomingItems],["Overdue orders",purchaseMetrics.overdueOrders]].map(([label,count])=><div key={label}><p className="text-muted-foreground">{label}</p><p className="font-semibold text-lg">{count}</p></div>)}</div>:<p className="text-sm text-muted-foreground">Native purchasing metrics are not yet available.</p>}<Button variant="outline" className="mt-3" onClick={()=>selectView("purchasing")}>Manage purchasing</Button></Card>
            <OperationalDashboard repository={repository} company={company} revision={metricRevision}/>
            <Card><h2 className="text-lg font-semibold">Reference directories</h2><p className="mt-3 text-sm">{snapshot.categories.length} categories · {snapshot.units.length} units · {snapshot.suppliers.length} suppliers · {snapshot.locations.length} locations</p><Button className="mt-3" variant="outline" onClick={()=>selectView("references")}>Manage references</Button></Card>
            <Card><h2 className="text-lg font-semibold">Recent stock movements</h2>{metrics?<MovementHistory movements={metrics.recent} items={[...snapshot.items,...historyLabels]} locations={snapshot.locations}/>:<p className="mt-3 text-sm text-muted-foreground">Not yet available.</p>}</Card>
          </>}
          {snapshot&&page==="Inventory"&&<Card className="space-y-4">
            {overviewError&&<p role="alert" className="text-sm">{overviewError}</p>}
            <div className="flex flex-wrap items-center gap-3"><label className="min-w-48 flex-1"><span className="sr-only">Search loaded items</span><input className="control" placeholder="Search loaded SKU, name, category or identifier" value={search} onChange={e=>{setSearch(e.target.value);setListPage(0);setSelected(null);}}/></label><Button variant="outline" disabled={busy||loading} onClick={()=>setScannerOpen(true)}>Scan barcode / QR</Button><Button variant="outline" disabled={busy||loading} onClick={()=>exportItems(rows,snapshot)}>Export loaded CSV</Button><Button disabled={busy||loading} onClick={()=>openEditor({kind:"item"})}>New item</Button></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeArchived} disabled={busy||loading} onChange={e=>{generation.current++;setSnapshot(null);setLoading(true);setIncludeArchived(e.target.checked);setListPage(0);closeEditor();}}/>Include archived items</label>
            <NativeInventoryRecordList rows={pageRows} compact={compact} stockById={stockById} hasMetrics={!!metrics} disabled={busy||loading} onOpen={openItemDetails}/>
            {pageCount>1&&<nav className="flex flex-wrap items-center justify-between gap-2" aria-label="Loaded inventory result pages">
              <Button variant="outline" disabled={busy||loading||currentPage===0} onClick={()=>setListPage(currentPage-1)}>Previous</Button>
              <span className="text-sm text-muted-foreground" role="status">Showing {currentPage*pageSize+1}–{currentPage*pageSize+pageRows.length} of {rows.length} · Page {currentPage+1} of {pageCount}</span>
              <Button variant="outline" disabled={busy||loading||currentPage===pageCount-1} onClick={()=>setListPage(currentPage+1)}>Next</Button>
            </nav>}
            <p className="text-xs text-muted-foreground">{rows.length} matching loaded records · {snapshot.items.length} loaded · {snapshot.activeItemCount} active items in selected company scope. Search and CSV apply to loaded records.</p>
            {snapshot.nextCursor&&<Button variant="outline" disabled={busy||loading} onClick={()=>void load(true)}>Load more</Button>}
          </Card>}
          {snapshot&&page==="Locations"&&directory("location",snapshot.locations)}
          {snapshot&&page==="Reference directories"&&<div className="space-y-5">{directory("category",snapshot.categories)}{directory("unit",snapshot.units)}{directory("supplier",snapshot.suppliers)}</div>}
          {snapshot&&metrics&&transactionPage&&<NativeInventoryOperations key={page+":"+company} repository={repository} page={page} company={company} operation={operation} onOperation={setOperation} onCommitted={refreshMetrics}/>}
          {snapshot&&metrics&&page==="Purchasing"&&<NativePurchasing key={company} repository={repository} company={company} operation={operation} onOperation={setOperation} onCommitted={refreshMetrics}/>}
          {snapshot&&page==="Reports"&&<NativeReports key={company} repository={repository} company={company}/>}
          {((transactionPage&&!metrics)||(page==="Purchasing"&&!metrics))&&<Card><h2 className="text-lg font-semibold">{page} — not yet available</h2><p className="mt-3 text-sm text-muted-foreground">This feature requires the native {page==="Purchasing"?"procurement":"Inventory transaction"} engine. No synthetic operational records or actions are used.</p></Card>}
          {snapshot&&selected&&!editor&&<Dialog title={selected.name} variant="sheet" onClose={()=>{if(!operation.busy&&!operation.pending)closeEditor();}}>
            <div className="space-y-3 text-sm"><p>{selected.company_code} · {selected.sku}</p><p>{selected.description}</p><p>Category: {referencePath(snapshot.categories,selected.category_id)}</p><p>Location: {referencePath(snapshot.locations,selected.default_location_id)}</p><p>Supplier: {nameOf(snapshot.suppliers,selected.supplier_id)}</p><p>Unit cost: {selected.unit_cost===null?"Not assigned":currency.format(selected.unit_cost)}</p><p>Selling price: {selected.selling_price===null?"Not assigned":currency.format(selected.selling_price)}</p>{selected.identifiers.map(i=><p key={i.kind} className="break-all">{i.kind}: {i.value}</p>)}<InventoryItemStatus item={selected}/></div>
            <ReplenishmentEditor key={selected.id} repository={repository} item={selected} operation={operation} onOperation={setOperation} onSaved={refreshMetrics}/>
            {!selected.archived_at&&<div className="mt-4 flex flex-wrap gap-2"><Button disabled={locked} onClick={()=>openEditor({kind:"item",record:selected})}>Edit item</Button><Button variant="outline" disabled={locked} onClick={()=>setConfirmArchive(true)}>Archive item</Button></div>}
            {confirmArchive&&<div className="mt-4 space-y-2"><p>Archive this item? Its identifiers and history will be preserved.</p><Button disabled={locked} onClick={()=>void mutate(()=>repository.archiveItem(selected.id,selected.version))}>{busy?"Archiving…":"Confirm archive"}</Button><Button variant="ghost" disabled={busy} onClick={()=>setConfirmArchive(false)}>Cancel</Button></div>}
            {writeError&&<p role="alert" className="mt-3 text-sm">{writeError}</p>}
          </Dialog>}
          {snapshot&&scannerOpen&&<IdentifierScanner open={scannerOpen} company={company} repository={repository} onClose={()=>setScannerOpen(false)} onSelect={item=>{setWriteError("");setSelected(item);setScannerOpen(false);}}/>}
          {snapshot&&editor?.kind==="item"&&<ItemEditor key={editor.record?.id??"new"} snapshot={snapshot} company={company} existing={editor.record} busy={busy} error={writeError} onClose={closeEditor} onSave={(id,version,record)=>void mutate(()=>repository.saveItem(id,version,record))}/>}
          {snapshot&&editor&&editor.kind!=="item"&&<ReferenceEditor key={editor.kind+":"+(editor.record?.id??"new")} kind={editor.kind} snapshot={snapshot} company={company} existing={editor.record} busy={busy} error={writeError} onClose={closeEditor} onSave={(id,version,record)=>void mutate(()=>repository.saveReference(editor.kind,id,version,record))}/>}
        </div>
      </main>
    </div>
  </div>;
}
