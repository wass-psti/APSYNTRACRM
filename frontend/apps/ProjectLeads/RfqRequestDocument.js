import {createElement as h,useEffect,useRef,useState} from "react";
import {readRfqRequest,rfqResponseTemplate,rfqDocumentFilename,createRfqRequestPdf} from "./rfq-request-document.js";
const button=(label,onClick,disabled=false)=>h("button",{type:"button",onClick,disabled},label);
const display=value=>value||"Not specified";
function download(blob,filename){
 const url=URL.createObjectURL(blob),link=document.createElement("a");
 link.href=url;link.download=filename;document.body.appendChild(link);
 try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
export function RfqRequestDocument({repository,record,onClose}){
 const [request,setRequest]=useState(null),[busy,setBusy]=useState(true),[error,setError]=useState("");
 const mounted=useRef(false),locked=useRef(false);
 useEffect(()=>{
  mounted.current=true;let active=true;
  readRfqRequest(repository,record).then(data=>{if(active)setRequest(data);}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setBusy(false);});
  return()=>{active=false;mounted.current=false;};
 },[repository,record]);
 async function exportDocument(extension){
  if(locked.current||busy||!request)return;
  locked.current=true;setBusy(true);setError("");
  try{
   // Re-read before each download so stale previews cannot silently export a different revision.
   const fresh=await readRfqRequest(repository,record);
   if(JSON.stringify(fresh)!==JSON.stringify(request))throw Error("RFQ document content changed. Reload detail before downloading.");
   const blob=extension==="pdf"?await createRfqRequestPdf(fresh):new Blob([rfqResponseTemplate(fresh,extension==="tsv"?"\t":",")],{type:extension==="tsv"?"text/tab-separated-values;charset=utf-8":"text/csv;charset=utf-8"});
   if(mounted.current)download(blob,rfqDocumentFilename(fresh,extension));
  }catch(e){if(mounted.current)setError(e.message||"Document download failed.");}
  finally{locked.current=false;if(mounted.current)setBusy(false);}
 }
 return h("section",{className:"pl-detail-panel pl-rfq-panel","aria-label":"RFQ request document preview","aria-busy":busy},
  h("h3",null,"RFQ request document preview"),
  error?h("p",{role:"alert",className:"pl-detail-error"},error):null,
  request?h("article",{"aria-label":"Supplier request snapshot"},
   h("h4",null,"REQUEST FOR QUOTATION"),
   h("p",null,request.rfqNo+" · Revision "+request.revision+" · "+request.status),
   h("p",null,"Supplier: "+request.supplier),
   h("p",null,"Lead reference: "+[request.leadNo,request.lead].filter(Boolean).join(" · ")),
   h("p",null,"Requested currency: "+display(request.currency)+" · Reply due: "+display(request.dueDate)),
   h("p",null,"Request notes: "+display(request.notes)),
   h("div",{className:"pl-table-scroll",role:"region","aria-label":"RFQ document items",tabIndex:0},
    h("table",{className:"pl-registry-table"},
     h("thead",null,h("tr",null,...["RFQ line ID","Description","Quantity","Unit","Context note"].map(label=>h("th",{key:label,scope:"col"},label)))),
     h("tbody",null,...request.lines.map(line=>h("tr",{key:line.id},... [line.id,line.description,line.quantity,line.unit,line.note].map((value,index)=>h("td",{key:index},value))))))),
   h("p",null,"Return the completed response template with exact line IDs. The CSV opens in spreadsheet software; TSV also supports direct clipboard mapping."),
   h("div",{className:"pl-controls"},button("Download RFQ request PDF",()=>exportDocument("pdf"),busy),
    button("Download quotation response CSV",()=>exportDocument("csv"),busy),button("Download quotation response TSV",()=>exportDocument("tsv"),busy))):null,
  h("p",null,"Document generation does not issue, send or finalize this RFQ."),
  button("Close RFQ request document",onClose,busy));
}
