import {createElement as h,useEffect,useRef,useState} from "react";

import {BoqLineEditor} from "./BoqLineEditor.js";
import {BoqCommercialSettings} from "./BoqCommercialSettings.js";
import {BoqBulkEditor} from "./BoqBulkEditor.js";
import {CatalogBoqPicker} from "./CatalogWorkspace.js";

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
function Lines({snapshot,commercial,editable,busy,onEdit,onArchive,onMove}){
 const columns=["Section","Description","Model / part","Quantity","Unit","Note","Pricing state","Selling unit price","Selling total",
  ...(commercial?["Buying price","Cost total","Margin","Price age"]:[]),...(editable?["Actions"]:[])];
 const values=line=>[line.section??"—",line.description,line.modelPartNo??"—",line.quantity,line.unit.label,line.note??"—",line.pricingState,
  price(line.sellingUnitPrice,snapshot.currencyCode),price(line.sellingTotal,snapshot.currencyCode),
  ...(commercial?[price(line.buyingPrice,line.buyingCurrencyCode??"—"),price(line.costTotal,snapshot.currencyCode),
   price(line.marginTotal,snapshot.currencyCode),line.buyingPrice===null?"—":line.stalePrice?"Stale or unknown":"Current"]:[])];
 const rows=[];
 // Group contiguous sections without changing the authoritative row order.
 for(const [index,line] of snapshot.lines.entries()){
  if(index===0||line.section!==snapshot.lines[index-1].section){
   rows.push(h("tr",{key:"section-"+line.id,className:"pl-boq-section"},h("th",{colSpan:columns.length},line.section?"Section: "+line.section:"Ungrouped")));
  }
  const action=editable?h("td",{key:"actions"},h("button",{type:"button",disabled:busy,onClick:()=>onEdit(line)},"Edit "+line.description),
   commercial?h("div",null,
    h("button",{type:"button",disabled:busy,onClick:()=>onArchive(line)},"Archive "+line.description),
    h("button",{type:"button",disabled:busy||snapshot.offset+index===0,onClick:()=>onMove(line,-1)},"Move up "+line.description),
    h("button",{type:"button",disabled:busy||snapshot.offset+index===snapshot.lineCount-1,onClick:()=>onMove(line,1)},"Move down "+line.description)):null):null;
  rows.push(h("tr",{key:line.id},...values(line).map((value,i)=>h("td",{key:columns[i]},value)),action));
 }
 return h("section",{className:"pl-detail-panel","aria-label":"BOQ lines"},
  h("h4",null,"BOQ lines · "+snapshot.lineCount),
  snapshot.lines.length?h("div",{className:"pl-table-scroll"},h("table",{className:"pl-registry-table"},
   h("thead",null,h("tr",null,...columns.map(label=>h("th",{key:label,scope:"col"},label)))),
   h("tbody",null,...rows))):
  h("p",null,snapshot.lineCount?"No lines on this page.":"No BOQ lines recorded."));
}
function PageControls({name,offset,limit,count,busy,load}){
 return h("div",{className:"pl-controls"},h("button",{type:"button",disabled:busy||offset===0,onClick:()=>load(Math.max(0,offset-limit))},"Previous "+name),
 h("button",{type:"button",disabled:busy||offset+limit>=count,onClick:()=>load(offset+limit)},"Next "+name));
}
export function BoqWorkspace({repository,leadId,actor,editable=false,commercialConfiguration=false,bulkLifecycle=false,catalogLifecycle=false,onSnapshot,onBusy}){
 const [current,setCurrent]=useState(null),[history,setHistory]=useState(null),[selected,setSelected]=useState(null);
 const [view,setView]=useState("current"),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [editor,setEditor]=useState(null),[archive,setArchive]=useState(null),[configOpen,setConfigOpen]=useState(false),[bulkMode,setBulkMode]=useState(null),[catalogOpen,setCatalogOpen]=useState(false);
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
 function acceptWrite(result){setCurrent(result);setView("current");setSelected(null);setEditor(null);setArchive(null);setBulkMode(null);setCatalogOpen(false);callbacks.current.onSnapshot(result.overview);}
 function saveLine(fields){const line=editor.line;return run(()=>repository.writeBoq(leadId,current.version,line?"update":"create",{lineId:line?.id??null,lineVersion:line?.version??null,fields}),acceptWrite);}
 function archiveLine(){return run(()=>repository.writeBoq(leadId,current.version,"archive",{lineId:archive.id,lineVersion:archive.version}),acceptWrite);}
 function moveLine(line,direction){return run(async()=>{
  if(current.lineCount>2000)throw Error("The original BOQ ordering contract supports up to 2,000 lines.");
  const ids=[];let offset=0;
  while(offset<current.lineCount){
   const page=await repository.boq(leadId,{offset,limit:100});
   if(page.version!==current.version||page.lineCount!==current.lineCount||!page.lines.length)throw Error("The BOQ changed. Refresh before ordering.");
   ids.push(...page.lines.map(x=>x.id));offset+=page.lines.length;
  }
  const index=ids.indexOf(line.id),target=index+direction;
  if(index<0||target<0||target>=ids.length)throw Error("Invalid BOQ order.");
  [ids[index],ids[target]]=[ids[target],ids[index]];
  return repository.writeBoq(leadId,current.version,"reorder",{lineIds:ids});
 },acceptWrite);}
 function loadHistory(offset=0){return run(()=>repository.boqHistory(leadId,{offset}),result=>{
  setHistory(result);setSelected(null);setView("history");
 });}
 function loadRevision(id,offset=0){return run(()=>repository.boqHistory(leadId,{revisionId:id,offset}),result=>{
  setSelected(result.selected);setView("revision");
 });}
 useEffect(()=>{mounted.current=true;void loadCurrent();return ()=>{mounted.current=false;};},[repository,leadId]);
 const snapshot=view==="revision"?selected?.snapshot:current;
 const canEdit=editable&&view==="current"&&!!current&&!current.locked&&(commercial||actor?.role==="engineer");
 const editing=!!editor||!!archive||configOpen||!!bulkMode||catalogOpen;
 const canBulk=bulkLifecycle&&canEdit&&commercial;
 const canConfigure=commercialConfiguration&&view==='current'&&!!current&&commercial&&(!current.locked||actor?.role==='admin');
 return h("section",{className:"pl-detail-panel","aria-label":"BOQ workspace","aria-busy":busy},
  h("h3",null,"Bill of quantities"),
  h("p",{className:"pl-detail-muted"},bulkLifecycle?"Native BOQ lines, Excel import, cloning, commercial configuration and immutable revision history.":commercialConfiguration?"Native BOQ lines, commercial configuration and immutable revision history. Imports remain pending.":editable?"Native BOQ lines and immutable revision history. Imports and pricing settings remain pending.":"Native read-only workspace. Line editing, imports and pricing settings are pending subsequent integration."),
  h("div",{className:"pl-controls"},
   h("button",{type:"button",disabled:busy,onClick:()=>{setEditor(null);setArchive(null);setConfigOpen(false);setBulkMode(null);setCatalogOpen(false);void loadCurrent();}},"Refresh BOQ"),
   h("button",{type:"button",disabled:busy||editing,onClick:()=>void loadHistory()},"Revision history")),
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
   canConfigure?h("button",{type:"button",disabled:busy||editing,onClick:()=>setConfigOpen(true)},"Commercial configuration"):null,
   canConfigure&&configOpen?h(BoqCommercialSettings,{key:current.version+"-"+current.calculatedAt,snapshot:current,admin:actor?.role==="admin",busy,onSave:(op,fields)=>run(()=>repository.writeBoqCommercial(leadId,op,fields,current.version),result=>{acceptWrite(result);setConfigOpen(true);}),onCancel:()=>setConfigOpen(false)}):null,
   canBulk?h("div",{className:"pl-controls"},h("button",{type:"button",disabled:busy||editing,onClick:()=>setBulkMode("import")},"Import BOQ"),h("button",{type:"button",disabled:busy||editing,onClick:()=>setBulkMode("clone")},"Clone BOQ")):null,
   canBulk&&bulkMode?h(BoqBulkEditor,{key:bulkMode,mode:bulkMode,snapshot:current,busy,onPreview:(fields,accept)=>run(()=>repository.previewBoqImport(leadId,fields),accept),onCommit:fields=>run(()=>repository.writeBoqBulk(leadId,current.version,bulkMode,fields),acceptWrite),onCancel:()=>setBulkMode(null)}):null,
   canEdit&&commercial&&catalogLifecycle?h("button",{type:"button",disabled:busy||editing,onClick:()=>setCatalogOpen(true)},"Add catalog product"):null,
   canEdit&&commercial&&catalogLifecycle&&catalogOpen?h(CatalogBoqPicker,{repository,busy,run,onSelect:(productId,includePrice)=>run(()=>repository.addCatalogBoq(leadId,current.version,productId,includePrice),acceptWrite),onCancel:()=>setCatalogOpen(false)}):null,
   canEdit&&commercial?h("button",{type:"button",disabled:busy||editing,onClick:()=>setEditor({line:null})},"Add BOQ line"):null,
   canEdit&&editor?h(BoqLineEditor,{key:editor.line?.id??"new",line:editor.line,commercial,units:current.units??[],currencies:current.currencies??[],sections:current.suggestedSections,busy,onSave:saveLine,onCancel:()=>setEditor(null)}):null,
   canEdit&&archive?h("section",{"aria-label":"Archive BOQ line"},h("p",null,"Archive "+archive.description+"?"),h("button",{type:"button",disabled:busy,onClick:archiveLine},"Confirm archive"),h("button",{type:"button",disabled:busy,onClick:()=>setArchive(null)},"Cancel archive")):null,
   h(Totals,{snapshot,commercial}),h(Lines,{snapshot,commercial,editable:canEdit,busy:busy||editing,onEdit:line=>setEditor({line}),onArchive:setArchive,onMove:moveLine}),
   h(PageControls,{name:"BOQ lines",offset:snapshot.offset,limit:snapshot.limit,count:snapshot.lineCount,busy:busy||editing,
    load:offset=>view==="revision"?loadRevision(selected.id,offset):loadCurrent(offset)})):null);
}
