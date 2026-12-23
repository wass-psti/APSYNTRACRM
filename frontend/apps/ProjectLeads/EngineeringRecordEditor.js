import {createElement as h,useState} from "react";
import {SelectField,TextField} from "./LeadFields.js";

const kinds=["ASSUMPTION","RISK","OPEN_QUESTION"];
const registerStatuses=["OPEN","MONITORING","RESOLVED","CLOSED"];
const visitStatuses=["PLANNED","COMPLETED","CANCELLED"];
const deliverableStatuses=["DRAFT","IN_REVIEW","APPROVED","REJECTED"];
const choices=values=>values.map(value=>({value,label:value}));
const date=value=>value?.slice(0,10)??"";
function localTime(value){
 if(!value)return "";
 const time=new Date(value);
 return new Date(time.getTime()-time.getTimezoneOffset()*60000).toISOString().slice(0,23);
}
function initial(kind,row={}){
 if(kind==="register")return {kind:row.kind??"OPEN_QUESTION",title:row.title??"",description:row.description??"",ownerId:row.ownerId??"",status:row.status??"OPEN",dueDate:date(row.dueDate)};
 if(kind==="visit")return {scheduledAt:localTime(row.scheduledAt),status:row.status??"PLANNED",findings:row.findings??"",checklist:(Array.isArray(row.checklist)?row.checklist:row.checklist?.items??[]).map(item=>({label:item.label,done:item.done})),photoUrls:(row.checklist?.photoUrls??[]).join("\n")};
 return {kind:row.kind??"",title:row.title??"",revision:row.revision??"A",status:row.status??"DRAFT",dueDate:date(row.dueDate),reviewedById:row.reviewedById??"",reviewNotes:row.reviewNotes??""};
}
function fieldsFor(kind,draft,row){
 if(kind==="register")return {...draft,ownerId:draft.ownerId||null,dueDate:draft.dueDate||null};
 if(kind==="visit"){
  if(!draft.scheduledAt)throw Error("Select a visit date and time.");
  const scheduledAt=new Date(draft.scheduledAt).toISOString();
  const photoUrls=draft.photoUrls.split("\n").map(value=>value.trim()).filter(Boolean);
  if(photoUrls.length>20||photoUrls.some(value=>{try{return new URL(value).protocol!=="https:"||value.length>2000;}catch{return true;}}))throw Error("Use up to 20 valid HTTPS photo references.");
  return {...draft,scheduledAt,photoUrls};
 }
 const changed=row&&(row.kind.trim()!==draft.kind.trim()||row.revision.trim()!==draft.revision.trim());
 return {...draft,dueDate:draft.dueDate||null,reviewedById:changed||!["APPROVED","REJECTED"].includes(draft.status)?null:draft.reviewedById||null};
}
function personOptions(config,previous){
 const options=config.assignees.map(user=>({value:user.id,label:user.name}));
 if(previous?.id&&!options.some(o=>o.value===previous.id))options.unshift({value:previous.id,label:previous.name});
 return options;
}
const names={register:"register item",visit:"site visit",deliverable:"deliverable"};
export function EngineeringRecordEditor({kind,row,config,busy,onSave,onCancel}){
 const [draft,setDraft]=useState(()=>initial(kind,row??undefined));
 const change=(key,value)=>setDraft(previous=>({...previous,[key]:value}));
 const text=(key,label,type="text",maxLength=240,required=false)=>h(TextField,{label,value:draft[key],onChange:value=>change(key,value),type,maxLength,required,disabled:busy});
 const select=(key,label,options,required=true)=>h(SelectField,{label,value:draft[key],onChange:value=>change(key,value),options,required,disabled:busy});
 const updateCheck=(i,field,value)=>change("checklist",draft.checklist.map((item,index)=>i===index?{...item,[field]:value}:item));
 const title=(row?"Edit ":"Add ")+names[kind];
 return h("form",{className:"pl-detail-panel","aria-label":title,onSubmit:event=>{event.preventDefault();onSave(()=>fieldsFor(kind,draft,row));}},
  h("h4",null,title+(row?" · Version "+row.version:"")),
  kind==="register"?h("div",{className:"pl-detail-fields"},
   select("kind","Register kind",choices(kinds)),text("title","Register title","text",240,true),
   text("description","Register description","textarea",10000),select("ownerId","Register owner",personOptions(config,row?.owner),false),
   select("status","Register status",choices(registerStatuses)),text("dueDate","Register due date","date")):null,
  kind==="visit"?h("div",{className:"pl-detail-fields"},
   h("label",{className:"pl-detail-field"},"Scheduled visit",h("input",{"aria-label":"Scheduled visit",type:"datetime-local",step:0.001,required:true,value:draft.scheduledAt,disabled:busy,onChange:event=>change("scheduledAt",event.target.value)})),
   select("status","Visit status",choices(visitStatuses)),text("findings","Visit findings","textarea",10000),
   h("fieldset",{disabled:busy,className:"pl-detail-panel"},h("legend",null,"Visit checklist"),
    ...draft.checklist.map((item,i)=>h("div",{key:i,className:"pl-controls"},h("label",{className:"pl-detail-field"},"Checklist item "+(i+1),h("input",{"aria-label":"Checklist item "+(i+1),value:item.label,required:true,maxLength:240,onChange:event=>updateCheck(i,"label",event.target.value)})),
     h("label",null,h("input",{type:"checkbox",checked:item.done,"aria-label":"Checklist item "+(i+1)+" completed",onChange:event=>updateCheck(i,"done",event.target.checked)})," Completed"),
     h("button",{type:"button",onClick:()=>change("checklist",draft.checklist.filter((_,index)=>index!==i))},"Remove checklist item "+(i+1)))),
    h("button",{type:"button",disabled:draft.checklist.length>=60,onClick:()=>change("checklist",[...draft.checklist,{label:"",done:false}])},"Add checklist item")),
   text("photoUrls","HTTPS photo references (one per line)","textarea",40020),
   h("p",null,"References only. Native binary photo handling is not connected.")):null,
  kind==="deliverable"?h("div",{className:"pl-detail-fields"},
   text("kind","Deliverable type","text",80,true),text("title","Deliverable title","text",240,true),text("revision","Deliverable revision","text",20,true),
   select("status","Deliverable status",choices(deliverableStatuses)),text("dueDate","Deliverable due date","date"),
   select("reviewedById","Deliverable reviewer",personOptions(config,row?.reviewedBy),false),text("reviewNotes","Deliverable review notes","textarea",10000),
   h("p",null,"Changing the type or revision resets the review to Draft. Technical review approval requires an assigned lead engineer.")):null,
  h("div",{className:"pl-controls"},h("button",{type:"submit",disabled:busy},"Save "+names[kind]),
   h("button",{type:"button",disabled:busy,onClick:onCancel},"Cancel "+names[kind])));
}
