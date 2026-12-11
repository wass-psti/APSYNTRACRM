import {createElement as h,useEffect,useRef,useState} from "react";
import {PurchaseOrderEditor} from "./PurchaseOrderEditor.js";
import {ProcurementPreview} from "./ProcurementPreview.js";
const button=(label,action,disabled=false)=>h("button",{type:"button",onClick:action,disabled},label);
export function HandoverWorkspace({repository,leadId,actor,onBusy,onSnapshot}){
 const [data,setData]=useState(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState(""),[manager,setManager]=useState("");
 const [reopenReason,setReopenReason]=useState("");
 const [suppliersConfirmed,setSuppliersConfirmed]=useState(false);
 const [notes,setNotes]=useState({}),[needsRefresh,setNeedsRefresh]=useState(false);
 const lock=useRef(false),alive=useRef(false);
 const snapshot=useRef(onSnapshot);snapshot.current=onSnapshot;
 function accept(value){setNeedsRefresh(false);setData(value);setManager(value?.handover?.managerId??"");setNotes({});setReopenReason("");setSuppliersConfirmed(false);if(value)snapshot.current(value.lead);}
 async function load(){
  setLoading(true);setError("");setNotice("");
  try{const value=await repository.handover(leadId);if(alive.current)accept(value);}
  catch(e){if(alive.current){setData(null);setError(e.message||"Handover could not be loaded.");}}
  finally{if(alive.current)setLoading(false);}
 }
 useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false;};},[repository,leadId]);
 async function write(operation,fields){
  if(lock.current||needsRefresh||!(operation==="reopen"?data?.canReopen:data?.editable))return;
  lock.current=true;setBusy(true);onBusy(true);setError("");setNotice("");
  try{const value=operation==="generate"?await repository.generateProcurement(leadId,data.lead.version):await repository.writeHandover(leadId,data.lead.version,operation,fields);if(alive.current){accept(value);setNotice(operation==="generate"?"Official procurement issued.":operation==="complete"?"Handover completed.":operation==="reopen"?"Handover reopened.":"Handover preparation saved.");}}
  catch(e){if(alive.current){setNeedsRefresh(true);setError((e.message||"Handover update failed.")+" Refresh before retrying.");}}
  finally{lock.current=false;if(alive.current){setBusy(false);onBusy(false);}}
 }
 const disabled=loading||busy||needsRefresh;
 return h("section",{className:"pl-detail-panel pl-collaboration pl-handover-workspace","aria-label":"Handover workspace"},
  h("h3",null,"Handover to execution"),button("Refresh handover",()=>void load(),loading||busy),
  loading?h("p",{role:"status"},"Loading handover…"):null,
  error?h("p",{role:"alert",className:"pl-detail-error"},error):null,
  notice?h("p",{role:"status"},notice):null,
  !loading&&!data&&!error?h("p",{role:"status"},"The signed handover preparation contract is not activated. No handover record has been created."):null,
  data?h("div",{className:"pl-collaboration-list"},
   h("article",{className:"pl-collaboration-card"},h("h4",null,"Readiness"),h("p",null,"Lead stage: "+data.lead.stage.label),
    data.locked?h("p",null,"Handover completed or locked."):h("p",null,data.editable?"Preparation available.":"Preparation opens at PO received for the existing commercial roles."),
    ...data.blockers.map((item,i)=>h("p",{key:i},item)),
    data.project?h("p",null,"Project "+data.project.code+" · "+data.project.status):null,
    data.canComplete?button("Complete handover",()=>void write("complete",{}),disabled):null,
    data.canReopen?h("form",{onSubmit:e=>{e.preventDefault();void write("reopen",{reason:reopenReason});}},h("label",{className:"pl-detail-field"},h("span",null,"Reason for reopening"),h("textarea",{required:true,maxLength:2000,value:reopenReason,disabled,onChange:e=>setReopenReason(e.target.value)})),h("button",{type:"submit",disabled:disabled||!reopenReason.trim()},"Reopen handover")):null),
   h("article",{className:"pl-collaboration-card"},h("h4",null,"Accepted quotations"),data.quotes.length?null:h("p",null,"No accepted quotations."),
    ...data.quotes.map(row=>h("p",{key:row.id},row.reference))),
   h(PurchaseOrderEditor,{key:"purchase-order:"+leadId+":"+data.lead.version,data,disabled,onSave:fields=>void write("order",fields)}),
   h("article",{className:"pl-collaboration-card"},h("h4",null,"Project manager"),h("p",null,data.handover?.managerName??"Not assigned"),
    data.editable?h("form",{onSubmit:e=>{e.preventDefault();void write("manager",{managerId:manager});}},
     h("label",{className:"pl-detail-field"},h("span",null,"Choose active project manager"),h("select",{value:manager,disabled,onChange:e=>setManager(e.target.value)},h("option",{value:""},"Select manager"),...data.managers.map(row=>h("option",{key:row.id,value:row.id},row.name)))),
     h("button",{type:"submit",disabled:disabled||!manager||manager===data.handover?.managerId},"Assign project manager")):null),
   h("article",{className:"pl-collaboration-card"},h("h4",null,"Handover checklist"),
    data.checklist.length?null:h("p",null,"No configured checklist definitions."),
    ...data.checklist.map(item=>h("div",{key:item.id,className:"pl-collaboration-card"},h("strong",null,item.label),h("p",null,(item.complete?"Completed":"Pending")+(item.required?" · Required":"")),
     item.completedByName?h("small",null,"Completed by "+item.completedByName):null,
     item.autoCheckRule?h("p",null,"Requires system-generated evidence."):data.editable?h("form",{onSubmit:e=>{e.preventDefault();void write("checklist",{definitionId:item.id,complete:!item.complete,notes:notes[item.id]??item.notes??""});}},
      h("label",{className:"pl-detail-field"},h("span",null,"Notes — "+item.label),h("input",{maxLength:4000,value:notes[item.id]??item.notes??"",disabled,onChange:e=>setNotes(old=>({...old,[item.id]:e.target.value}))})),
      h("button",{type:"submit",disabled},item.complete?"Reopen item":"Complete item")):null))),
   h(ProcurementPreview,{key:"procurement:"+leadId+":"+data.lead.version,procurement:data.procurement,commercial:actor.commercial,disabled,officialTransport:repository.procurement,leadId}),
   data.procurement.canGenerate&&repository.procurement?h("form",{onSubmit:e=>{e.preventDefault();if(suppliersConfirmed)void write("generate",{});}},h("label",null,h("input",{type:"checkbox",checked:suppliersConfirmed,disabled,onChange:e=>setSuppliersConfirmed(e.target.checked)}),"I confirm the current procurement suppliers and reviewed PO."),h("button",{type:"submit",disabled:disabled||!suppliersConfirmed},"Issue official procurement")):null,
   !data.procurement.generation?h("p",null,repository.procurement?"Official generation verifies original bytes and SHA-256; malware scanning is not performed. Drafts do not complete the checklist.":"Official procurement generation is not activated. Drafts do not complete the checklist."):null):null);
}
