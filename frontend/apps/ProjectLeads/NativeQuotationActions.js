import {createElement as h,useState} from "react";
const button=(label,onClick,disabled=false)=>h("button",{type:"button",onClick,disabled},label);
const emptyEvidence={method:"",deliveredAt:"",reference:"",confirmed:false};
function field(label,control){return h("label",{className:"pl-detail-field"},h("span",null,label),control);}
function downloadFile(blob,filename){
 const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=filename;document.body.append(a);
 try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
// Mounted only when an explicitly enabled native quotation adapter is supplied.
// All mutations and errors use the existing quotation workspace operation lock.
export function NativeQuotationActions({adapter,leadId,leadVersion,row,commercial,disabled,run,onDelivered}){
 const [loaded,setLoaded]=useState(false),[generation,setGeneration]=useState(null),[evidence,setEvidence]=useState(emptyEvidence);
 const [notice,setNotice]=useState("");
 const draft=row.status==="DRAFT"&&!row.sentAt;
 const eligible=draft||Boolean(row.sentAt);
 const current=generation&&(!draft||generation.quoteVersion===row.version);
 function change(key,value){setEvidence(old=>({...old,[key]:value}));}
 function refresh(){void run(async()=>{
  const result=await adapter.current(leadId,row.id);setGeneration(result);setLoaded(true);setNotice("");setEvidence(emptyEvidence);
 });}
 function generate(){void run(async()=>{
  const result=await adapter.generate(leadId,row.id,leadVersion,row.version);
  setGeneration(result);setLoaded(true);setEvidence(emptyEvidence);setNotice("Quotation originals generated. External delivery has not been recorded.");
 });}
 function download(format){void run(async()=>{
  const result=await adapter.download(leadId,row.id,generation,format);
  downloadFile(result.blob,result.filename);setNotice("Original "+format.toUpperCase()+" downloaded and verified.");
 });}
 function deliver(event){
  event.preventDefault();
  if(!current||!commercial||!draft||!evidence.confirmed)return;
  void run(async()=>{
   const result=await adapter.recordDelivery(leadId,row.id,leadVersion,row.version,generation.id,{...evidence,deliveredAt:new Date(evidence.deliveredAt).toISOString()});
   setEvidence(emptyEvidence);await onDelivered(result);
  });
 }
 const time=Date.parse(evidence.deliveredAt);
 const canRecord=Boolean(current&&evidence.method&&evidence.reference.trim()&&evidence.confirmed&&Number.isFinite(time)&&time>=Date.parse(generation.generatedAt)&&time<=Date.now());
 if(!eligible)return null;
 return h("section",{className:"pl-collaboration-card","aria-label":"Native quotation originals"},
  h("h4",null,"Native quotation originals"),
  h("p",null,"Generating originals does not record customer delivery. No email is sent by this system."),
  notice?h("p",{role:"status"},notice):null,
  h("div",{className:"pl-collaboration-actions"},button(loaded?"Refresh original documents":"Check original documents",refresh,disabled),
   commercial&&draft&&loaded&&!current?button("Generate original PDF and DOCX",generate,disabled):null),
  loaded&&!current?h("p",{role:"status"},draft?"No current originals found.":"No native originals found for this revision."):null,
  current?h("div",{className:"pl-collaboration-actions"},...generation.artifacts.map(file=>h("button",{key:file.fileId,type:"button",disabled,onClick:()=>download(file.format)},"Download original "+file.format.toUpperCase()))):null,
  current&&draft&&commercial?h("form",{onSubmit:deliver,"aria-label":"Record external quotation delivery"},
   h("fieldset",{className:"pl-collaboration-fields",disabled},
    field("Actual delivery method",h("select",{value:evidence.method,required:true,onChange:e=>change("method",e.target.value)},
     ...[["","Select a method"],["email","Email (outside APSYNTRA)"],["hand_delivery","Hand delivery"],["courier","Courier"],["other","Other external method"]].map(([value,label])=>h("option",{key:value,value},label)))),
    field("Actual delivery date and time (local device time)",h("input",{type:"datetime-local",step:"1",required:true,value:evidence.deliveredAt,onChange:e=>change("deliveredAt",e.target.value)})),
    field("External delivery evidence reference",h("textarea",{required:true,maxLength:500,value:evidence.reference,onChange:e=>change("reference",e.target.value)})),
    h("label",{className:"pl-collaboration-check"},h("input",{type:"checkbox",required:true,checked:evidence.confirmed,onChange:e=>change("confirmed",e.target.checked)}),"I confirm that these exact quotation originals were actually delivered outside APSYNTRA.")),
   h("button",{type:"submit",disabled:disabled||!canRecord},"Record external delivery")):null);
}
