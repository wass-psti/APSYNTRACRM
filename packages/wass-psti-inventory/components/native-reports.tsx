"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {Button} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {Select} from "@/components/ui/select";
import {DataTable} from "@/components/ui/table";
import {inventoryErrorMessage,type CompanyFilter,type NativeInventoryRepository} from "@/lib/native-inventory";
import {reportDefinitions,reportCsv,type ReportKind,type ReportQuery,type ReportRow} from "@/lib/inventory-reports";
import {reportXlsx} from "@/lib/inventory-report-xlsx";
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Manila",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
function dateStart(){return today().slice(0,7)+"-01";}
export function NativeReports({repository,company}:{repository:NativeInventoryRepository;company:CompanyFilter}){
  const [kind,setKind]=useState<ReportKind>("stock"),[from,setFrom]=useState(dateStart),[through,setThrough]=useState(today);
  const [query,setQuery]=useState<ReportQuery|null>(null),[rows,setRows]=useState<ReportRow[]>([]),[cursor,setCursor]=useState<string|null>(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const generation=useRef(0),running=useRef(false);
  useEffect(()=>()=>{generation.current++;},[repository,company]);
  const definition=reportDefinitions[kind],displayed=query?reportDefinitions[query.kind]:null;
  function filters():ReportQuery{return {kind,company,from:definition.dates==="range"?from:null,through:definition.dates==="none"?null:through};}
  async function load(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(running.current)return;
    const selected=filters(),request=++generation.current;running.current=true;setBusy(true);setError("");setNotice("");setQuery(null);setRows([]);setCursor(null);
    try{const result=await repository.report(selected);if(generation.current===request){setQuery(selected);setRows(result.records);setCursor(result.nextCursor);}}
    catch(e){if(generation.current===request)setError(inventoryErrorMessage(e));}
    finally{running.current=false;if(generation.current===request)setBusy(false);}
  }
  async function more(){
    if(!query||!cursor||running.current)return;const request=generation.current;running.current=true;setBusy(true);setError("");
    try{const result=await repository.report(query,cursor);if(generation.current===request){setRows(old=>[...old,...result.records]);setCursor(result.nextCursor);}}
    catch(e){if(generation.current===request)setError(inventoryErrorMessage(e));}
    finally{running.current=false;if(generation.current===request)setBusy(false);}
  }
  async function readAllRows(selected:ReportQuery,request:number):Promise<ReportRow[]|null>{
    const all:ReportRow[]=[];let after:string|null=null;
    do{
      const result=await repository.report(selected,after);
      if(generation.current!==request)return null;
      all.push(...result.records);after=result.nextCursor;
      if(all.length>10000||(all.length===10000&&after))throw Error("Report exceeds the 10,000-row export limit. Narrow the date or company filter.");
    }while(after);
    return all;
  }
  async function exportAll(format:"csv"|"xlsx"){
    if(!query||running.current)return;const selected=query,request=generation.current;running.current=true;setBusy(true);setError("");setNotice("");
    try{
      const all=await readAllRows(selected,request);if(!all)return;
      const filename="inventory-"+selected.kind+"-"+selected.company.toLowerCase();
      let blob:Blob;
      if(format==="csv"){
        blob=new Blob(["\ufeff",reportCsv(selected.kind,all)],{type:"text/csv;charset=utf-8"});
      }else{
        const bytes=reportXlsx(selected,all);
        blob=new Blob([new Uint8Array(bytes).buffer as ArrayBuffer],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
      }
      const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=filename+"."+(format==="csv"?"csv":"xlsx");a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      setNotice("Exported "+all.length+" rows to "+(format==="csv"?"CSV":"Excel")+" using the displayed report filters.");
    }catch(e){if(generation.current===request)setError(e instanceof Error&&e.message.startsWith("Report exceeds")?e.message:inventoryErrorMessage(e));}
    finally{running.current=false;if(generation.current===request)setBusy(false);}
  }
  return <Card className="space-y-4">
    <h2 className="text-lg font-semibold">Native Inventory reports</h2>
    <form className="space-y-3" onSubmit={load}>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1"><span className="text-sm">Report type</span><Select aria-label="Report type" value={kind} disabled={busy} onChange={e=>setKind(e.target.value as ReportKind)}>
          {Object.entries(reportDefinitions).map(([id,d])=><option key={id} value={id}>{d.title}</option>)}</Select></label>
        {definition.dates==="range"&&<label className="space-y-1"><span className="text-sm">From date (PHT)</span><input className="control" type="date" required value={from} disabled={busy} onChange={e=>setFrom(e.target.value)}/></label>}
        {definition.dates!=="none"&&<label className="space-y-1"><span className="text-sm">Through date (PHT)</span><input className="control" type="date" required value={through} disabled={busy} onChange={e=>setThrough(e.target.value)}/></label>}
      </div>
      <p className="text-sm text-muted-foreground">{definition.note}</p>
      <Button type="submit" disabled={busy}>{busy?"Loading…":"Run report"}</Button>
    </form>
    {error&&<p role="alert" className="text-sm">{error}</p>}{notice&&<p role="status" className="text-sm">{notice}</p>}
    <style jsx global>{`@media print{@page{margin:12mm}body *{visibility:hidden!important}#inventory-report-print,#inventory-report-print *{visibility:visible!important}#inventory-report-print{position:absolute;left:0;top:0;width:100%;overflow:visible!important;color:#000!important;background:#fff!important}#inventory-report-print .overflow-x-auto{overflow:visible!important}#inventory-report-print table{width:100%;border-collapse:collapse;font-size:9pt}#inventory-report-print th,#inventory-report-print td{border:1px solid #555;padding:4px;color:#000!important;background:#fff!important;white-space:normal!important}.no-print{display:none!important}}`}</style>
    {query&&displayed&&<>
      <div className="no-print flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold">{displayed.title}</h3><p className="text-xs text-muted-foreground">{query.company} {query.from??""}{query.through?" through "+query.through:""} · {rows.length} loaded rows</p></div>
        <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={()=>window.print()}>Print report</Button><Button variant="outline" disabled={busy} onClick={()=>void exportAll("csv")}>Export report CSV</Button><Button variant="outline" disabled={busy} onClick={()=>void exportAll("xlsx")}>Export report XLSX</Button></div></div>
      <div id="inventory-report-print" className="space-y-2"><h3 className="text-lg font-semibold">{displayed.title}</h3><p className="text-xs">Company: {query.company} · {query.from??""}{query.through?" through "+query.through:""} · {rows.length} loaded rows</p>
      <p className="text-xs text-muted-foreground">Read-only live report; pages and exports may reflect intervening changes. Financial valuation is not included.</p>
      <div className="overflow-x-auto"><DataTable><thead><tr>{displayed.columns.map(c=><th key={c} scope="col" className="p-2 text-left text-xs whitespace-nowrap">{c}</th>)}</tr></thead>
      <tbody>{rows.map(r=><tr key={r.key} className="border-t border-border">{r.cells.map((v,i)=><td key={i} className="p-2 text-sm whitespace-nowrap">{v}</td>)}</tr>)}</tbody></DataTable></div>
      {!rows.length&&<p>No matching report records.</p>}</div>
      {cursor&&<Button variant="outline" disabled={busy} onClick={()=>void more()}>Load more report rows</Button>}
    </>}
  </Card>;
}
