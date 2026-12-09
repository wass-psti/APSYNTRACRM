import {createElement as h,useEffect,useRef,useState} from "react";

const price=(value,currency)=>value===null?"—":value+" "+currency;
function Totals({snapshot,commercial}){
 const {totals,currencyCode}=snapshot;
 return h("section",{className:"pl-detail-panel","aria-label":"BOQ totals"},
  h("h4",null,"Totals · "+currencyCode),
  h("p",null,"Selling total: "+price(totals.sellingTotal,currencyCode)),
  commercial?h("p",null,"Cost total: "+price(totals.costTotal,currencyCode)+" · Margin: "+price(totals.marginTotal,currencyCode)+" ("+totals.marginPct+"%)"):null,
  h("p",null,"Priced "+totals.priced+" · Pending price "+totals.pending+" · Missing FX "+totals.missingFx),
  h("p",null,totals.ready?"Pricing ready":"Pricing not ready"));
}
function Lines({snapshot,commercial}){
 const columns=["Section","Description","Model / part","Quantity","Unit","Note","Pricing state","Selling unit price","Selling total",
  ...(commercial?["Buying price","Cost total","Margin","Price age"]:[])];
 const values=line=>[line.section??"—",line.description,line.modelPartNo??"—",line.quantity,line.unit.label,line.note??"—",line.pricingState,
  price(line.sellingUnitPrice,snapshot.currencyCode),price(line.sellingTotal,snapshot.currencyCode),
  ...(commercial?[price(line.buyingPrice,line.buyingCurrencyCode??"—"),price(line.costTotal,snapshot.currencyCode),
   price(line.marginTotal,snapshot.currencyCode),line.buyingPrice===null?"—":line.stalePrice?"Stale or unknown":"Current"]:[])];
 return h("section",{className:"pl-detail-panel","aria-label":"BOQ lines"},
  h("h4",null,"BOQ lines · "+snapshot.lineCount),
  snapshot.lines.length?h("div",{className:"pl-table-scroll"},h("table",{className:"pl-registry-table"},
   h("thead",null,h("tr",null,...columns.map(label=>h("th",{key:label,scope:"col"},label)))),
   h("tbody",null,...snapshot.lines.map(line=>h("tr",{key:line.id},...values(line).map((value,i)=>h("td",{key:columns[i]},value))))))):
  h("p",null,snapshot.lineCount?"No lines on this page.":"No BOQ lines recorded."));
}
function PageControls({name,offset,limit,count,busy,load}){
 return h("div",{className:"pl-controls"},h("button",{type:"button",disabled:busy||offset===0,onClick:()=>load(Math.max(0,offset-limit))},"Previous "+name),
 h("button",{type:"button",disabled:busy||offset+limit>=count,onClick:()=>load(offset+limit)},"Next "+name));
}
export function BoqWorkspace({repository,leadId,actor,onSnapshot,onBusy}){
 const [current,setCurrent]=useState(null),[history,setHistory]=useState(null),[selected,setSelected]=useState(null);
 const [view,setView]=useState("current"),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const mounted=useRef(false),locked=useRef(false),callbacks=useRef({onSnapshot,onBusy});
 callbacks.current={onSnapshot,onBusy};
 const commercial=actor?.commercial===true||["admin","sales_estimator"].includes(actor?.role);
 async function run(action,accept){
  if(locked.current)return;
  locked.current=true;setBusy(true);setError("");callbacks.current.onBusy(true);
  try{const result=await action();if(mounted.current)accept(result);}
  catch(e){if(mounted.current)setError(e instanceof Error?e.message:"BOQ request failed.");}
  finally{locked.current=false;if(mounted.current){setBusy(false);callbacks.current.onBusy(false);}}
 }
 function loadCurrent(offset=0){return run(()=>repository.boq(leadId,{offset}),result=>{
  setCurrent(result);setView("current");setSelected(null);callbacks.current.onSnapshot(result.overview);
 });}
 function loadHistory(offset=0){return run(()=>repository.boqHistory(leadId,{offset}),result=>{
  setHistory(result);setSelected(null);setView("history");
 });}
 function loadRevision(id,offset=0){return run(()=>repository.boqHistory(leadId,{revisionId:id,offset}),result=>{
  setSelected(result.selected);setView("revision");
 });}
 useEffect(()=>{mounted.current=true;void loadCurrent();return ()=>{mounted.current=false;};},[repository,leadId]);
 const snapshot=view==="revision"?selected?.snapshot:current;
 return h("section",{className:"pl-detail-panel","aria-label":"BOQ workspace","aria-busy":busy},
  h("h3",null,"Bill of quantities"),
  h("p",{className:"pl-detail-muted"},"Native read-only workspace. Line editing, imports and pricing settings are pending subsequent integration."),
  h("div",{className:"pl-controls"},
   h("button",{type:"button",disabled:busy,onClick:()=>void loadCurrent()},"Refresh BOQ"),
   h("button",{type:"button",disabled:busy,onClick:()=>void loadHistory()},"Revision history")),
  error?h("p",{role:"alert",className:"pl-detail-error"},error):null,
  busy?h("p",{role:"status"},"Loading BOQ…"):null,
  view==="history"&&history?h("section",{className:"pl-detail-panel","aria-label":"BOQ revision history"},
   h("h4",null,"Revision history · "+history.count),
   history.items.length?h("ul",null,...history.items.map(item=>h("li",{key:item.id},
    h("button",{type:"button",disabled:busy,onClick:()=>void loadRevision(item.id)},"View BOQ revision "+item.snapshot.version),
    h("p",null,item.createdAt+" · "+(item.actor??"Unknown actor")+" · "+item.snapshot.lineCount+" lines · "+item.snapshot.currencyCode)))):h("p",null,history.count?"No revisions on this page.":"No BOQ revisions recorded."),
   h(PageControls,{name:"revisions",offset:history.offset,limit:history.limit,count:history.count,busy,load:loadHistory})):null,
  view!=="history"&&snapshot?h("div",null,
   view==="revision"?h("div",null,h("h4",null,"Stored BOQ revision "+snapshot.version),h("p",null,"Immutable snapshot · "+selected.createdAt),
    h("button",{type:"button",disabled:busy,onClick:()=>void loadHistory(history?.offset??0)},"Back to revision history")):
    h("div",null,h("p",null,"Current lead version "+snapshot.version+" · Calculated "+snapshot.calculatedAt),
     snapshot.locked?h("p",null,"Handover complete — BOQ locked."):null,
     snapshot.suggestedSections.length?h("p",null,"Suggested sections: "+snapshot.suggestedSections.join(", ")):null,
     h("p",null,"Issued quotations: "+snapshot.issuedQuotes)),
   h(Totals,{snapshot,commercial}),h(Lines,{snapshot,commercial}),
   h(PageControls,{name:"BOQ lines",offset:snapshot.offset,limit:snapshot.limit,count:snapshot.lineCount,busy,
    load:offset=>view==="revision"?loadRevision(selected.id,offset):loadCurrent(offset)})):null);
}
