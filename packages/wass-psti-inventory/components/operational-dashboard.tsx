"use client";
import {useEffect,useState} from "react";
import {Card} from "@/components/ui/card";
import type {CompanyFilter,NativeInventoryRepository} from "@/lib/native-inventory";
import type {OperationalSummary} from "@/lib/inventory-reports";
export function OperationalDashboard({repository,company,revision}:{repository:NativeInventoryRepository;company:CompanyFilter;revision:number}){
  const [summary,setSummary]=useState<OperationalSummary|null>(null),[loading,setLoading]=useState(true),[failed,setFailed]=useState(false);
  useEffect(()=>{
    let active=true;setSummary(null);setLoading(true);setFailed(false);
    void repository.operationalSummary(company).then(x=>{if(active)setSummary(x);}).catch(()=>{if(active)setFailed(true);}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[repository,company,revision]);
  if(loading)return <Card><p role="status">Loading operational intelligence…</p></Card>;
  if(failed||!summary)return <Card><p>Native operational intelligence is unavailable. Existing stock and purchase metrics remain available.</p></Card>;
  const max=Math.max(1,...summary.months.flatMap(m=>[m.received,m.issued,m.adjusted]));
  return <div className="space-y-4">
    <Card className="space-y-3">
      <h2 className="text-lg font-semibold">Six-month stock movement activity</h2>
      <p className="text-sm text-muted-foreground">Transaction event counts through {summary.asOf} (PHT); not mixed-unit quantities.</p>
      <svg viewBox="0 0 360 170" className="w-full max-w-xl" role="img" aria-label="Six month receipt, issue and adjustment event count chart">
        {summary.months.map((m,i)=><g key={m.month} transform={"translate("+(i*57+12)+",0)"}>
          {[m.received,m.issued,m.adjusted].map((n,j)=><rect key={j} x={j*14} y={132-n/max*110} width="11" height={n/max*110} fill={["#0d9488","#2563eb","#64748b"][j]}><title>{m.month+" "+["Receipt","Issue","Adjustment"][j]+": "+n}</title></rect>)}
          <text x="20" y="150" textAnchor="middle" fontSize="10" fill="currentColor">{m.month.slice(5)}</text>
        </g>)}
        <path d="M8 132H352" stroke="currentColor" strokeOpacity=".3"/>
      </svg>
      <div className="flex flex-wrap gap-3 text-xs"><span>Receipts (teal)</span><span>Issues (blue)</span><span>Adjustments (gray)</span></div>
      <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr>{["Month","Receipt events","Issue events","Adjustments"].map(x=><th key={x} scope="col" className="p-1 text-left">{x}</th>)}</tr></thead><tbody>{summary.months.map(m=><tr key={m.month}><td className="p-1">{m.month}</td><td>{m.received}</td><td>{m.issued}</td><td>{m.adjusted}</td></tr>)}</tbody></table></div>
    </Card>
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="space-y-3"><h2 className="text-lg font-semibold">Active SKU category distribution</h2>
        {!summary.categories.length&&<p className="text-sm">No active category records.</p>}
        {summary.categories.map(c=><div key={c.id}><div className="flex justify-between gap-2 text-sm"><span>{c.label}</span><strong>{c.count}</strong></div><progress className="w-full accent-teal-600" max={Math.max(1,summary.activeCount)} value={c.count} aria-label={c.label+" active SKUs"}/></div>)}
      </Card>
      <Card className="space-y-3"><h2 className="text-lg font-semibold">90-day issue frequency</h2>
        <p className="text-sm text-muted-foreground">Active item counts, excluding intercompany dispatch. Descriptive activity only, not a demand forecast.</p>
        <div className="grid grid-cols-3 gap-2 text-sm">{[["No issues",summary.frequency.none],["1–4 issues",summary.frequency.occasional],["5+ issues",summary.frequency.frequent]].map(([label,n])=><div key={label}><p>{label}</p><p className="font-semibold text-xl">{n}</p></div>)}</div>
      </Card>
    </div>
  </div>;
}
