import {createElement as h,useState} from "react";
import {createProcurementDraft} from "./procurement-draft.js";

function ProcurementTable({model,commercial}){
 const headers=["Description","Part number","Quantity","Unit","Note","Supplier"];
 if(commercial)headers.push("Budget unit cost","Budget cost");
 const rows=model.rows.map((row,i)=>{
  const cells=[row.description,row.partNo??"—",row.quantity,row.unit,row.note??"—",row.supplier??"Unassigned"];
  if(commercial)cells.push(row.budgetUnitCost,row.budgetCost);
  return h("tr",{key:i},...cells.map((value,j)=>h("td",{key:j},value)));
 });
 return h("div",{className:"pl-table-scroll",role:"region","aria-label":"Reconciled procurement lines",tabIndex:0},
  h("table",{className:"pl-registry-table"},
   h("thead",null,h("tr",null,...headers.map(label=>h("th",{key:label,scope:"col"},label)))),
   h("tbody",null,...rows)));
}

export function ProcurementPreview({procurement,commercial,disabled,officialTransport,leadId}){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const model=procurement.preview;
 async function download(format,official=null){
  if(busy||(!model&&!official))return;
  setBusy(true);setError("");
  try{
   const file=official?await officialTransport.download(leadId,format,official):await createProcurementDraft(model,commercial,format);
   const url=URL.createObjectURL(file.blob),link=document.createElement("a");
   link.href=url;link.download=file.filename;link.click();
   setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){setError(e.message||"Procurement draft could not be generated.");}
  finally{setBusy(false);}
 }
 const preview=model?h("div",null,
  h("p",null,model.reference+" · Reconciled scope and approved budget"),
  h(ProcurementTable,{model,commercial}),
  commercial?h("p",null,"Approved budget total: "+model.currencyCode+" "+model.budgetTotal):null,
  h("div",{className:"pl-collaboration-actions"},...["pdf","xlsx"].map(format=>
   h("button",{key:format,type:"button",disabled:disabled||busy,onClick:()=>void download(format)},"Download draft "+format.toUpperCase()))),
  h("p",null,"Draft only. These exports do not record official procurement issuance or complete the handover checklist.")):null;
 return h("article",{className:"pl-collaboration-card","aria-label":"Procurement preview"},
  h("h4",null,"Procurement preview"),...procurement.blockers.map((item,i)=>h("p",{key:i},item)),
  procurement.generation?h("div",null,h("p",null,procurement.generation.malwareScanPerformed===false?"Official byte-verified procurement evidence recorded. Malware scanning not performed.":"Official procurement evidence recorded."),...procurement.generation.documents.map(file=>h("div",{key:file.format},h("p",null,file.filename+" · SHA-256 "+file.checksum),officialTransport?h("button",{type:"button",disabled:disabled||busy,onClick:()=>void download(file.format,file)},"Download official "+file.format.toUpperCase()):null))):null,preview,
  error?h("p",{role:"alert"},error):null);
}
