import {createElement as h,useState} from "react";
import {createProcurementDraft} from "./procurement-draft.js";
export function ProcurementPreview({procurement,commercial,disabled}){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const model=procurement.preview;
 async function download(format){
  if(busy||!model)return;setBusy(true);setError("");
  try{const file=await createProcurementDraft(model,commercial,format);const url=URL.createObjectURL(file.blob);const link=document.createElement("a");link.href=url;link.download=file.filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  catch(e){setError(e.message||"Procurement draft could not be generated.");}finally{setBusy(false);}
 }
 return h("article",{className:"pl-collaboration-card","aria-label":"Procurement preview"},h("h4",null,"Procurement preview"),
  ...procurement.blockers.map((item,i)=>h("p",{key:i},item)),
  model?h("div",null,h("p",null,model.reference+" · Reconciled scope and approved budget"),
   h("div",{className:"pl-table-scroll",role:"region","aria-label":"Reconciled procurement lines",tabIndex:0},h("table",{className:"pl-registry-table"},
    h("thead",null,h("tr",null,...["Description","Part number","Quantity","Unit","Note","Supplier",...(commercial?["Budget unit cost","Budget cost"]:[])].map(label=>h("th",{key:label,scope:"col"},label)))),
    h("tbody",null,...model.rows.map((row,i)=>h("tr",{key:i},...[row.description,row.partNo??"—",row.quantity,row.unit,row.note??"—",row.supplier??"Unassigned",...(commercial?[row.budgetUnitCost,row.budgetCost]:[])].map((value,j)=>h("td",{key:j},value)))))),
   commercial?h("p",null,"Approved budget total: "+model.currencyCode+" "+model.budgetTotal):null,
   h("div",{className:"pl-collaboration-actions"},...["pdf","xlsx"].map(format=>h("button",{key:format,type:"button",disabled:disabled||busy,onClick:()=>void download(format)},"Download draft "+format.toUpperCase()))),
   h("p",null,"Draft only. These exports do not record official procurement issuance or complete the handover checklist.")):null,
  error?h("p",{role:"alert"},error):null);
}
