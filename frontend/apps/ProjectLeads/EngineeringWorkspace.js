import {createElement as h,useEffect,useRef,useState} from "react";
import {SelectField} from "./LeadFields.js";
import {EngineeringRecordEditor} from "./EngineeringRecordEditor.js";

const ioKeys=["di","do","ai","ao"];
function brief(lead){
 return {standards:lead.standards??"",siteConditions:lead.siteConditions?.notes??"",powerRatings:lead.powerRatings?.notes??"",environment:lead.environment?.notes??"",
  protocols:(lead.protocols??[]).join("\n"),...Object.fromEntries(ioKeys.map(key=>[key,String(lead.ioCounts?.[key]??0)]))};
}
function payload(fields){
 const ioCounts=Object.fromEntries(ioKeys.map(key=>[key,Number(fields[key])]));
 if(ioKeys.some(key=>!/^\d+$/.test(fields[key])||!Number.isInteger(ioCounts[key])||ioCounts[key]>1000000))throw Error("I/O counts must be integers from 0 to 1,000,000.");
 const protocols=fields.protocols.split("\n").map(value=>value.trim()).filter(Boolean);
 if(protocols.length>40||protocols.some(value=>value.length>120))throw Error("Use up to 40 protocols, each at most 120 characters.");
 return {standards:fields.standards,siteConditions:fields.siteConditions,powerRatings:fields.powerRatings,environment:fields.environment,ioCounts,protocols};
}
function Records({title,items,total,columns,edit,disabled,kind}){
 return h("section",{className:"pl-detail-panel"},h("h3",null,title+" · "+total),edit?h("button",{type:"button",disabled,onClick:()=>edit(kind,null)},"Add "+kind):null,
  items.length?h("div",{className:"pl-table-scroll"},h("table",{className:"pl-registry-table"},h("thead",null,h("tr",null,...columns.map(([label])=>h("th",{key:label},label)),edit?h("th",null,"Actions"):null)),
   h("tbody",null,...items.map(item=>h("tr",{key:item.id},...columns.map(([label,read])=>h("td",{key:label},read(item)??"—")),edit?h("td",null,h("button",{type:"button",disabled,onClick:()=>edit(kind,item)},"Edit "+kind+" "+(item.title??item.scheduledAt))):null))))):h("p",null,total?"No records on this page.":"No records recorded."),
  !edit?h("p",{className:"pl-detail-muted"},"Record editing will be connected in the next engineering slice."):null);
}
export function EngineeringWorkspace({repository,leadId,onSnapshot,onBusy,onDirty,config,actor}){
 const [state,setState]=useState(null),[fields,setFields]=useState(null),[template,setTemplate]=useState("");
 const [editor,setEditor]=useState(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const active=useRef(false),locked=useRef(false),callbacks=useRef({onSnapshot,onBusy,onDirty});callbacks.current={onSnapshot,onBusy,onDirty};
 function accept(result){
  setEditor(null);setState(result);setFields(brief(result.lead));setTemplate(result.lead.disciplineTemplateId??"");
  callbacks.current.onSnapshot(result.overview);callbacks.current.onDirty(false);
 }
 async function run(action,message=""){
  if(locked.current)return;
  locked.current=true;setBusy(true);callbacks.current.onBusy(true);setError("");setNotice("");
  try{const result=await action();if(active.current){accept(result);setNotice(message);}}
  catch(error){if(active.current)setError(error instanceof Error?error.message:"Engineering request failed.");}
  finally{locked.current=false;if(active.current){setBusy(false);callbacks.current.onBusy(false);}}
 }
 useEffect(()=>{
  active.current=true;void run(()=>repository.engineering(leadId));
  return ()=>{active.current=false;};
 },[repository,leadId]);
 const refresh=()=>void run(()=>repository.engineering(leadId));
 if(!state)return h("section",{className:"pl-detail-panel"},h("h3",null,"Engineering workspace"),error?h("p",{role:"alert"},error):h("p",{role:"status"},"Loading engineering workspace…"),error?h("button",{type:"button",disabled:busy,onClick:refresh},"Retry engineering"):null);
 const change=(key,value)=>{const next={...fields,[key]:value};setFields(next);callbacks.current.onDirty(JSON.stringify(next)!==JSON.stringify(brief(state.lead)));};
 const changed=JSON.stringify(fields)!==JSON.stringify(brief(state.lead));
 const lifecycle=config?.engineeringLifecycle===true;
 const edit=(kind,row)=>{setEditor({kind,row});callbacks.current.onDirty(true);};
 const blocked=busy||changed||!!editor;
 const saveRecord=build=>void run(()=>repository[{register:"writeEngineeringRegister",visit:"writeEngineeringVisit",deliverable:"writeEngineeringDeliverable"}[editor.kind]](leadId,editor.row?.id??null,editor.row?.version??null,build()),"Engineering record saved.");
 const selected=state.templates.find(item=>item.id===template)??(state.lead.disciplineTemplate?.id===template?state.lead.disciplineTemplate:null);
 const maxCount=Math.max(...Object.values(state.counts));
 return h("section",{className:"pl-detail-panel","aria-label":"Engineering workspace"},
  h("h3",null,"Engineering workspace"),error?h("p",{role:"alert",className:"pl-detail-error"},error):null,notice?h("p",{role:"status"},notice):null,
  h("p",null,"Requirements "+state.progress.requirementsComplete+"/9 · Outstanding items "+state.progress.outstandingItems+" · Approved deliverables "+state.progress.approvedDeliverables+"/"+state.progress.totalDeliverables+" · Completed visits "+state.progress.completedVisits),
  h("button",{type:"button",disabled:blocked,onClick:refresh},"Refresh engineering"),
  changed?h("button",{type:"button",disabled:busy,onClick:()=>{setFields(brief(state.lead));callbacks.current.onDirty(false);}},"Discard brief changes"):null,
  h("section",null,h("h4",null,"Intake requirements"),...["designObjectives","scopeIn","scopeOut"].map((key,i)=>h("p",{key},h("strong",null,["Design objectives","Scope in","Scope out"][i]+": "),state.lead[key]||"—"))),
  h("form",{className:"pl-detail-panel",onSubmit:event=>{event.preventDefault();void run(()=>repository.saveEngineeringBrief(leadId,state.lead.version,payload(fields)),"Engineering brief saved.");}},
   h("h4",null,"Structured engineering brief"),
   ...[["standards","Standards"],["siteConditions","Site conditions"],["powerRatings","Power ratings"],["environment","Environment"],["protocols","Protocols (one per line)"]].map(([key,label])=>h("label",{key,className:"pl-detail-field"},label,h("textarea",{"aria-label":label,rows:3,value:fields[key],onChange:event=>change(key,event.target.value),maxLength:key==="protocols"?4840:10000,disabled:busy||!!editor}))),
   ...ioKeys.map(key=>h("label",{key,className:"pl-detail-field"},key.toUpperCase()+" count",h("input",{"aria-label":key.toUpperCase()+" count",type:"number",min:0,max:1000000,step:1,required:true,value:fields[key],disabled:busy||!!editor,onChange:event=>change(key,event.target.value)}))),
   h("button",{type:"submit",disabled:busy||!!editor||!changed},"Save engineering brief")),
  h("form",{className:"pl-detail-panel",onSubmit:event=>{event.preventDefault();void run(()=>repository.applyEngineeringTemplate(leadId,state.lead.version,template),"Discipline template applied.");}},
   h("h4",null,"Discipline templates"),
   h(SelectField,{label:"Discipline template",value:template,onChange:setTemplate,options:[...(selected&&!state.templates.some(t=>t.id===selected.id)?[selected]:[]),...state.templates].map(t=>({value:t.id,label:t.label})),required:true,disabled:busy||changed}),
   selected?h("div",null,h("p",null,"Scope questions"),h("ul",null,...(selected.scopeQuestions??[]).map((q,i)=>h("li",{key:i},q))),
    h("p",null,"Suggested BOQ sections: "+(selected.defaultSections??[]).join(", "))):null,
   h("button",{type:"submit",disabled:busy||changed||!template},"Apply discipline template")),
  editor?h(EngineeringRecordEditor,{key:editor.kind+(editor.row?.id??"new"),kind:editor.kind,row:editor.row,config,busy,onSave:saveRecord,onCancel:()=>{setEditor(null);callbacks.current.onDirty(false);}}):null,
  h(Records,{kind:"register",edit:lifecycle?edit:null,disabled:blocked,title:"Engineering register",items:state.register,total:state.counts.register,columns:[["Kind",r=>r.kind],["Title",r=>r.title],["Status",r=>r.status],["Description",r=>r.description],["Owner",r=>r.owner?.name],["Due date",r=>r.dueDate],["Resolved",r=>r.resolvedAt]]}),
  h(Records,{kind:"visit",edit:lifecycle?edit:null,disabled:blocked,title:"Site visits",items:state.visits,total:state.counts.visits,columns:[["Scheduled",r=>r.scheduledAt],["Status",r=>r.status],["Completed",r=>r.completedAt],["Findings",r=>r.findings],["Checklist",r=>(Array.isArray(r.checklist)?r.checklist:r.checklist?.items??[]).map(item=>(item.done?"Done: ":"Open: ")+item.label).join("; ")],["Photo references",r=>(r.checklist?.photoUrls??[]).join("; ")]]}),
  h(Records,{kind:"deliverable",edit:lifecycle?edit:null,disabled:blocked,title:"Deliverables",items:state.deliverables,total:state.counts.deliverables,columns:[["Title",r=>r.title],["Kind",r=>r.kind],["Revision",r=>r.revision],["Status",r=>r.status],["Due date",r=>r.dueDate],["Reviewer",r=>r.reviewedBy?.name],["Reviewed",r=>r.reviewedAt],["Review notes",r=>r.reviewNotes]]}),
  h("p",null,"Technical review: "+(state.technicalReview.required?"Required":"Optional")+" · "+(state.technicalReview.signedOff?"Signed off":"Not signed off")+(lifecycle?"":". Policy editing is pending.")),
  lifecycle&&actor?.role==="admin"?h("button",{type:"button",disabled:blocked,onClick:()=>void run(()=>repository.saveEngineeringReviewPolicy(leadId,state.lead.version,!state.technicalReview.required),"Technical review policy saved.")},state.technicalReview.required?"Make technical review optional":"Require technical review"):null,
  h("div",{className:"pl-detail-tabs"},h("button",{type:"button",disabled:busy||changed||state.offset===0,onClick:()=>void run(()=>repository.engineering(leadId,{offset:Math.max(0,state.offset-state.limit)}))},"Previous engineering records"),
   h("button",{type:"button",disabled:busy||changed||state.offset+state.limit>=maxCount,onClick:()=>void run(()=>repository.engineering(leadId,{offset:state.offset+state.limit}))},"Next engineering records")));
}
