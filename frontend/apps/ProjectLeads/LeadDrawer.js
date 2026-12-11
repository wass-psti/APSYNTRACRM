import {createElement as h,useEffect,useRef,useState} from "react";
import {AssigneeFields,LeadFields,SelectField,TextField,cleanLeadFields,definitions,initialLeadFields} from "./LeadFields.js";

import {EngineeringWorkspace} from "./EngineeringWorkspace.js";
import {BoqWorkspace} from "./BoqWorkspace.js";
import {LeadProgressWorkspace} from "./LeadProgressWorkspace.js";
import {LeadCollaborationWorkspace} from "./LeadCollaborationWorkspace.js";
import {LeadQuotesWorkspace} from "./LeadQuotesWorkspace.js";
import {TenderWorkspace} from "./TenderWorkspace.js";
import {LeadDocumentsWorkspace} from "./LeadDocumentsWorkspace.js";
import {HandoverWorkspace} from "./HandoverWorkspace.js";

const tabs=["Overview","Engineering","BOQ","Checklist","History","Quotes","Tenders","Activity","Tasks","Documents","Timeline","Handover"];
const assigneePayload=items=>items.map(({userId,roleOnLead})=>({userId,roleOnLead}));

function StageEditor({lead,config,disabled,onSave}){
 const [stageKey,setStage]=useState(lead.stage.key),[reason,setReason]=useState("");
 const [stuckReason,setStuckReason]=useState(""),[stuckOwnerId,setStuckOwner]=useState(""),[lostReasonId,setLostReason]=useState("");
 return h("form",{className:"pl-detail-panel",onSubmit:event=>{
  event.preventDefault();onSave({stageKey,reason:reason||null,stuckReason:stuckReason||null,stuckOwnerId:stuckOwnerId||null,lostReasonId:lostReasonId||null});
 }},
 h("h3",null,"Pipeline stage"),
 h(SelectField,{label:"Move to stage",value:stageKey,onChange:setStage,options:definitions(config.stages),required:true,disabled}),
 h(TextField,{label:"Change reason",value:reason,onChange:setReason,disabled}),
 stageKey==="stuck"?h("div",null,
  h(TextField,{label:"Stuck reason",type:"textarea",value:stuckReason,onChange:setStuckReason,required:true,disabled}),
  h(SelectField,{label:"Stuck owner",value:stuckOwnerId,onChange:setStuckOwner,options:definitions(config.assignees,"id"),required:true,disabled})):null,
 stageKey==="lost"?h(SelectField,{label:"Lost reason",value:lostReasonId,onChange:setLostReason,options:definitions(config.lostReasons,"id"),required:true,disabled}):null,
 lead.stage.key==="handed_over"?h("p",null,"Use Admin reopening in Handover before changing stage."):null,
 h("button",{type:"submit",disabled:disabled||stageKey===lead.stage.key||lead.stage.key==="handed_over"},"Update stage"));
}

function LeadEditor({repository,config,initialLead,actor,onChanged,onClose,setBusy,onOpenLead}){
 const creating=!initialLead,writable=actor?.role==="admin"||actor?.role==="sales_estimator";
 const [lead,setLead]=useState(initialLead),[fields,setFields]=useState(()=>initialLeadFields(initialLead));
 const [assignees,setAssignees]=useState(initialLead?.assignees??[]),[reason,setReason]=useState("");
 const [busy,setLocalBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[duplicates,setDuplicates]=useState([]);
 const locked=useRef(false),engineeringDirty=useRef(false),[section,setSection]=useState("Overview");
 const [progressEnabled,setProgressEnabled]=useState(false),[progressError,setProgressError]=useState(""),[probe,setProbe]=useState(0);
 useEffect(()=>{
  let current=true;setProgressEnabled(false);setProgressError("");
  if(initialLead)repository.leadProgressAvailable(initialLead.id).then(value=>{if(current)setProgressEnabled(value);}).catch(error=>{if(current)setProgressError(error.message);});
  return()=>{current=false;};
 },[repository,initialLead?.id,probe]);
 const progressTabs=["Checklist","History","Timeline"];
 const [collaborationEnabled,setCollaborationEnabled]=useState(false),[collaborationError,setCollaborationError]=useState("");
 useEffect(()=>{
  let current=true;setCollaborationEnabled(false);setCollaborationError("");
  if(initialLead)repository.leadCollaborationAvailable(initialLead.id).then(value=>{if(current)setCollaborationEnabled(value);}).catch(error=>{if(current)setCollaborationError(error.message);});
  return()=>{current=false;};
 },[repository,initialLead?.id,probe]);
 const collaborationTabs=actor.role==="viewer"?["Activity"]:["Activity","Tasks"];
 const [quotesEnabled,setQuotesEnabled]=useState(false),[quotesError,setQuotesError]=useState("");
 useEffect(()=>{let active=true;setQuotesEnabled(false);setQuotesError("");if(initialLead)repository.quotesAvailable(initialLead.id).then(v=>{if(active)setQuotesEnabled(v);}).catch(e=>{if(active)setQuotesError(e.message);});return()=>{active=false;};},[repository,initialLead?.id,probe]);
 const boqEnabled=config.boqWorkspace===true;
 const engineeringEnabled=config.engineeringWorkspace===true&&["admin","sales_estimator","engineer"].includes(actor?.role);
 function change(key,value){setFields(previous=>({...previous,[key]:value,...(key==="clientId"?{contactId:"",siteId:""}:{})}));setDuplicates([]);}
 function changeAssignees(value){setAssignees(value);setDuplicates([]);}
 async function run(action,message,resetOverview=false){
  if(locked.current)return;
  locked.current=true;setLocalBusy(true);setBusy(true);setError("");setNotice("");
  try{
   const result=await action();
   if(result){
    setLead(result.lead);if(resetOverview)setFields(initialLeadFields(result.lead));setNotice(message);
    onChanged(result.lead);
   }
  }catch(error){setError(error instanceof Error?error.message:"Operation could not be completed.");}
  finally{locked.current=false;setLocalBusy(false);setBusy(false);}
 }
 async function create(){return repository.createLead({...cleanLeadFields(fields),assignees:assigneePayload(assignees)});}
 function saveOverview(event){
  event.preventDefault();
  void run(async()=>{
   if(creating){
    if(!assignees.length)throw Error("Select at least one assignee.");
    const result=await repository.leadDuplicates(fields.clientId,fields.name);
    if(result.duplicates.length){setDuplicates(result.duplicates);return null;}
    return create();
   }
   return repository.updateLead(lead.id,lead.version,cleanLeadFields(fields));
  },creating?"Lead created.":"Lead saved.",true);
 }
 const disabled=busy||!writable;
 const overview=h("form",{className:"pl-detail-panel",onSubmit:saveOverview},
  h("h3",null,creating?"Lead intake":"Lead information"),
  h(LeadFields,{repository,config,fields,change,lead,disabled}),
  creating?h(AssigneeFields,{config,assignees,onChange:changeAssignees,disabled}):null,
  duplicates.length?h("div",{className:"pl-detail-warning",role:"status"},
   h("strong",null,"Potential duplicate leads found."),
   ...duplicates.map(item=>h("div",{key:item.id},h("p",null,item.leadNo+" · "+item.name+" · "+item.similarityPercent+"% match"),h("button",{type:"button",disabled,onClick:()=>onOpenLead(item.id)},"Open existing "+item.name))),
   h("button",{type:"button",disabled,onClick:()=>void run(create,"Lead created.",true)},"Create lead anyway")):null,
  writable?h("button",{type:"submit",disabled},creating?"Create lead":"Save lead"):null);
 const assignments=!creating?h("form",{className:"pl-detail-panel",onSubmit:event=>{
  event.preventDefault();void run(()=>repository.replaceLeadAssignees(lead.id,lead.version,assigneePayload(assignees),reason||null),"Assignees saved.");
 }},
 h(AssigneeFields,{config,assignees,onChange:changeAssignees,disabled}),
 h(TextField,{label:"Assignment reason",value:reason,onChange:setReason,disabled}),
 writable?h("button",{type:"submit",disabled:disabled||assignees.length===0},"Save assignees"):null):null;
 return h("div",{className:"pl-detail-body"},
  error?h("p",{role:"alert",className:"pl-detail-error"},error):null,
  notice?h("p",{role:"status"},notice):null,
  quotesError?h("div",null,h("p",{role:"alert"},quotesError),h("button",{type:"button",disabled:busy,onClick:()=>setProbe(v=>v+1)},"Retry quote availability")):null,
  collaborationError?h("div",null,h("p",{role:"alert"},collaborationError),h("button",{type:"button",disabled:busy,onClick:()=>setProbe(value=>value+1)},"Retry collaboration availability")):null,
  progressError?h("div",null,h("p",{role:"alert"},progressError),h("button",{type:"button",disabled:busy,onClick:()=>setProbe(value=>value+1)},"Retry progress availability")):null,
  !creating?h("div",{className:"pl-detail-summary"},h("small",null,lead.leadNo+" · "+(lead.type?.label??"Lead")),h("h3",null,lead.name),h("p",null,(lead.client?.name??"No client")+" · "+(lead.source?.label??"No source")),h("span",{className:"pl-type-chip"},lead.stage.label),h("small",null,"Version "+lead.version+" · Checklist "+lead.checklistDoneCount+"/"+lead.checklistCount)):null,
  !creating?h("nav",{className:"pl-detail-tabs","aria-label":"Lead workspace sections"},...tabs.map(tab=>tab==="Overview"||(tab==="Engineering"&&engineeringEnabled)||(tab==="BOQ"&&boqEnabled)||(progressEnabled&&progressTabs.includes(tab))||(collaborationEnabled&&collaborationTabs.includes(tab))||(quotesEnabled&&["Quotes","Tenders","Documents"].includes(tab))||(tab==="Handover"&&typeof repository.handover==="function")?h("button",{key:tab,type:"button",disabled:busy,"aria-current":section===tab?"page":undefined,onClick:()=>{if(section===tab)return;if(section==="Engineering"&&engineeringDirty.current){setError("Save or discard engineering brief changes before switching sections.");return;}if(section==="Overview"&&(JSON.stringify(fields)!==JSON.stringify(initialLeadFields(lead))||JSON.stringify(assignees)!==JSON.stringify(lead.assignees??[]))){setError("Save or reopen the lead before switching sections.");return;}setError("");setNotice("");setSection(tab);}},tab):h("span",{key:tab,"aria-disabled":"true",title:"Native integration pending"},tab))):null,
  section==="Documents"&&quotesEnabled&&!creating?h(LeadDocumentsWorkspace,{key:lead.id,repository,leadId:lead.id,actor,onBusy:value=>{setLocalBusy(value);setBusy(value);},onSnapshot:snapshot=>{if(snapshot.version!==lead.version){setLead(snapshot);setFields(initialLeadFields(snapshot));setAssignees(snapshot.assignees);onChanged(snapshot);}}}):section==="Handover"&&!creating?h(HandoverWorkspace,{key:lead.id,repository,leadId:lead.id,actor,onBusy:value=>{setLocalBusy(value);setBusy(value);},onSnapshot:snapshot=>{if(snapshot.version!==lead.version){setLead(snapshot);setFields(initialLeadFields(snapshot));setAssignees(snapshot.assignees);onChanged(snapshot);}}}):section==="Engineering"&&!creating?h(EngineeringWorkspace,{repository,leadId:lead.id,config,actor,onBusy:value=>{setLocalBusy(value);setBusy(value);},onDirty:value=>{engineeringDirty.current=value;},onSnapshot:snapshot=>{setLead(snapshot);setFields(initialLeadFields(snapshot));setAssignees(snapshot.assignees);if(snapshot.version!==lead.version)onChanged(snapshot);}}):section==="BOQ"&&!creating?h(BoqWorkspace,{key:lead.id,repository,leadId:lead.id,actor,editable:config.boqLineLifecycle===true,commercialConfiguration:config.boqCommercialConfiguration===true,bulkLifecycle:config.boqBulkLifecycle===true,catalogLifecycle:config.catalogLifecycle===true,onBusy:value=>{setLocalBusy(value);setBusy(value);},onSnapshot:snapshot=>{setLead(snapshot);setFields(initialLeadFields(snapshot));setAssignees(snapshot.assignees);if(snapshot.version!==lead.version)onChanged(snapshot);}}):quotesEnabled&&section==="Tenders"&&!creating?h(TenderWorkspace,{key:lead.id,repository,leadId:lead.id,actor,onBusy:value=>{setLocalBusy(value);setBusy(value);}}):quotesEnabled&&section==="Quotes"&&!creating?h(LeadQuotesWorkspace,{repository,leadId:lead.id,actor,onBusy:value=>{setLocalBusy(value);setBusy(value);},onSnapshot:snapshot=>{if(snapshot.version!==lead.version){setLead(snapshot);setFields(initialLeadFields(snapshot));setAssignees(snapshot.assignees);onChanged(snapshot);}}}):collaborationEnabled&&collaborationTabs.includes(section)&&!creating?h(LeadCollaborationWorkspace,{key:lead.id+section,repository,leadId:lead.id,section,actor,onBusy:value=>{setLocalBusy(value);setBusy(value);},onSnapshot:snapshot=>{
   if(snapshot.version!==lead.version||snapshot.checklistCount!==lead.checklistCount||snapshot.checklistDoneCount!==lead.checklistDoneCount){setLead(snapshot);setFields(initialLeadFields(snapshot));setAssignees(snapshot.assignees);onChanged(snapshot);}
  }}):progressEnabled&&progressTabs.includes(section)&&!creating?h(LeadProgressWorkspace,{key:lead.id+section,repository,leadId:lead.id,section,actor,onBusy:value=>{setLocalBusy(value);setBusy(value);},onSnapshot:snapshot=>{
   if(snapshot.version!==lead.version||snapshot.checklistCount!==lead.checklistCount||snapshot.checklistDoneCount!==lead.checklistDoneCount){setLead(snapshot);setFields(initialLeadFields(snapshot));setAssignees(snapshot.assignees);onChanged(snapshot);}
  }}):h("div",{className:"pl-detail-grid"},overview,
   !creating?h("div",{className:"pl-detail-side"},
    h(StageEditor,{key:lead.stage.key,lead,config,disabled,onSave:values=>void run(()=>repository.changeLeadStage(lead.id,lead.version,values),"Stage updated.")}),
    assignments):null),
  h("button",{type:"button",disabled:busy,onClick:onClose},"Close workspace"));
}

export function LeadDrawer({repository,leadId,actor,onClose,onChanged,onOpenLead}){
 const dialog=useRef(null),[busy,setBusy]=useState(false);
 const [state,setState]=useState({loading:true,error:"",config:null,lead:null});
 useEffect(()=>{
  const element=dialog.current;element.showModal();return ()=>{if(element.open)element.close();};
 },[]);
 useEffect(()=>{
  let current=true;
  Promise.all([repository.configuration(),leadId?repository.leadOverview(leadId):Promise.resolve(null)])
   .then(([config,result])=>{if(current)setState({loading:false,error:"",config,lead:result?.lead??null});})
   .catch(error=>{if(current)setState({loading:false,error:error.message,config:null,lead:null});});
  return ()=>{current=false;};
 },[repository,leadId]);
 function close(){if(!busy)onClose();}
 return h("dialog",{ref:dialog,className:"pl-lead-drawer","aria-labelledby":"pl-lead-drawer-title",onCancel:event=>{event.preventDefault();close();}},
  h("header",{className:"pl-drawer-header"},h("h2",{id:"pl-lead-drawer-title"},leadId?"Lead detail":"Add lead"),h("button",{type:"button","aria-label":"Close lead drawer",disabled:busy,onClick:close},"×")),
  state.loading?h("p",{role:"status"},"Loading lead workspace…"):state.error?h("p",{role:"alert"},state.error):
  h(LeadEditor,{repository,config:state.config,initialLead:state.lead,actor,onChanged:result=>{onChanged(result);if(!leadId)onOpenLead(result.id);},onOpenLead,onClose:close,setBusy}));
}
