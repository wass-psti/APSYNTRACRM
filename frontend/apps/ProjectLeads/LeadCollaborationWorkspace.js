import {createElement as h,useEffect,useRef,useState} from "react";
import {summarizeThread,threadDepth,taskFields} from "./lead-collaboration.js";
import {checklistStatuses,manilaDay} from "./lead-progress.js";

const stamp=value=>value?new Date(value).toLocaleString("en-PH",{timeZone:"Asia/Manila",dateStyle:"medium",timeStyle:"short"}):"—";
const human=value=>String(value??"").replaceAll("_"," ");
const emptyTask={title:"",description:"",status:"OPEN",assignedToId:"",startDate:"",dueDate:"",parentTaskId:"",dependsOnTaskId:""};
function actionButton(label,callback,disabled=false,extra={}){return h("button",{type:"button",disabled,onClick:callback,...extra},label);}
function textField(label,value,onChange,props={}){
 return h("label",{className:"pl-detail-field"},h("span",null,label),h("input",{"aria-label":label,value,onChange:event=>onChange(event.target.value),...props}));
}
function selectField(label,value,onChange,options,empty=true){
 return h("label",{className:"pl-detail-field"},h("span",null,label),h("select",{"aria-label":label,value,onChange:event=>onChange(event.target.value)},empty?h("option",{value:""},"None"):null,...options.map(option=>h("option",{key:option.id,value:option.id},option.name))));
}
function Activity({data,actor,busy,mutate,repository,leadId,query,setQuery,reportError}){
 const [body,setBody]=useState(""),[mentions,setMentions]=useState([]),[everyone,setEveryone]=useState(false),[target,setTarget]=useState(null),[mode,setMode]=useState("post"),[summary,setSummary]=useState(null);
 const writable=actor.role!=="viewer",rows=data.items;
 function clear(){setBody("");setMentions([]);setEveryone(false);setTarget(null);setMode("post");}
 async function submit(event){
  event.preventDefault();
  const fields={body,mentionIds:mentions,everyone,...(mode==="reply"?{parentPostId:target.id}:{})};
  if(await mutate(mode==="edit"?"edit":"post",mode==="edit"?target.id:null,mode==="edit"?target.version:null,fields,mode==="edit"?"Update edited.":mode==="reply"?"Reply posted.":"Update posted."))clear();
 }
 async function summarize(row){
  try{const full=await repository.leadCollaboration(leadId,"activity","");setSummary(summarizeThread(full.items,row.id));}
  catch(error){reportError(error.message);}
 }
 return h("div",{className:"pl-collaboration-list"},
  textField("Search activity",query,setQuery,{type:"search",maxLength:120}),
  writable?h("form",{className:"pl-collaboration-card","aria-label":"Activity editor",onSubmit:submit},
   h("h4",null,mode==="edit"?"Edit update":mode==="reply"?"Reply to "+target.authorName:"New update"),
   h("label",{className:"pl-detail-field"},h("span",null,"Update text"),h("textarea",{"aria-label":"Update text",required:true,maxLength:20000,rows:4,value:body,disabled:busy,onChange:e=>setBody(e.target.value)})),
   h("details",null,h("summary",null,"Mention team members ("+mentions.length+")"),
    h("label",{className:"pl-collaboration-check"},h("input",{type:"checkbox",checked:everyone,disabled:busy,onChange:e=>setEveryone(e.target.checked)}),"Everyone on this lead"),
    h("div",{className:"pl-rfq-options"},...data.people.map(person=>h("label",{key:person.id},h("input",{type:"checkbox",checked:mentions.includes(person.id),disabled:busy,onChange:()=>setMentions(ids=>ids.includes(person.id)?ids.filter(id=>id!==person.id):[...ids,person.id])}),person.name)))),
   h("div",{className:"pl-collaboration-actions"},h("button",{type:"submit",disabled:busy||!body.trim()},mode==="edit"?"Save edit":mode==="reply"?"Post reply":"Post update"),mode!=="post"?actionButton("Cancel",clear,busy):null)):null,
  summary?h("article",{className:"pl-collaboration-card"},h("h4",null,summary.label),h("strong",null,"Recent status excerpts"),...summary.status.map((v,i)=>h("p",{key:"s"+i},v)),h("strong",null,"Possible blockers"),...(summary.blockers.length?summary.blockers:["No blocker keywords found."]).map((v,i)=>h("p",{key:"b"+i},v)),actionButton("Close summary",()=>setSummary(null))):null,
  h("h4",null,"Discussion and system history"),rows.length===0?h("p",null,"No matching activity."):null,
  ...rows.map(row=>{
   const discussion=row.kind!=="SYSTEM";
   return h("article",{key:row.id,className:"pl-collaboration-card","aria-label":discussion?"Update by "+row.authorName:"System activity",style:{marginInlineStart:discussion?threadDepth(rows,row.id)*8:0}},
    h("strong",null,row.authorName+(row.pinned?" · Pinned":"")+(row.editedAt?" · Edited":"")),
    h("small",null,stamp(row.createdAt)+(row.parentPostId?" · Reply":"")),h("p",{className:"pl-collaboration-text"},row.body),
    discussion&&row.mentions.length?h("small",null,row.mentions.map(m=>"@"+m.name).join(", ")):null,
    discussion?h("div",{className:"pl-collaboration-actions"},
     ...["like","heart","check","eyes"].map(emoji=>{const active=row.reactions.some(r=>r.emoji===emoji&&r.userId===actor.id);return actionButton(emoji+" "+row.reactions.filter(r=>r.emoji===emoji).length,()=>void mutate("reaction",row.id,null,{emoji,active:!active},"Reaction updated."),busy||!writable,{"aria-pressed":active,key:emoji});}),
     writable?actionButton("Reply",()=>{clear();setMode("reply");setTarget(row);},busy):null,
     writable&&row.authorId===actor.id&&Date.now()-Date.parse(row.createdAt)<=900000?actionButton("Edit update",()=>{clear();setMode("edit");setTarget(row);setBody(row.body);setMentions(row.mentions.map(m=>m.id));},busy):null,
     writable?actionButton(row.pinned?"Unpin":"Pin",()=>void mutate("pin",row.id,row.version,{pinned:!row.pinned},"Pin updated."),busy):null,
     actionButton("Summarize thread",()=>void summarize(row),busy),
     writable?actionButton(row.converted?"Task created":"Convert to task",()=>void mutate("convert",row.id,null,{},"Task created from update."),busy||row.converted):null):null);
  }));
}
function Tasks({data,busy,mutate}){
 const [form,setForm]=useState(emptyTask),[editing,setEditing]=useState(null),[board,setBoard]=useState(false);
 const rows=data.items;
 function field(key,value){setForm(prev=>({...prev,[key]:value}));}
 function clear(){setEditing(null);setForm(emptyTask);}
 function edit(row){setEditing(row);setForm(Object.fromEntries(Object.keys(emptyTask).map(key=>[key,row[key]??""])));}
 async function save(event){event.preventDefault();if(await mutate(editing?"task_update":"task_create",editing?.id??null,editing?.version??null,taskFields(form),"Task saved."))clear();}
 const links=rows.filter(row=>row.id!==editing?.id).map(row=>({id:row.id,name:row.title}));
 const overdue=row=>row.dueDate&&row.dueDate<manilaDay(new Date())&&!["DONE","CANCELLED"].includes(row.status);
 function card(row){return h("article",{key:row.id,className:"pl-collaboration-card"},h("strong",null,row.title),
  h("small",null,[human(row.status),row.assigneeName??"Unassigned",row.startDate&&"Start "+row.startDate,row.dueDate&&"Due "+row.dueDate,overdue(row)&&"Overdue"].filter(Boolean).join(" · ")),
  row.description?h("p",{className:"pl-collaboration-text"},row.description):null,
  row.sourcePostId?h("small",null,"From activity post"):null,
  row.parentTaskId?h("small",null,"Parent: "+(rows.find(t=>t.id===row.parentTaskId)?.title??"Unavailable")):null,
  row.dependsOnTaskId?h("small",null,"Depends on: "+(rows.find(t=>t.id===row.dependsOnTaskId)?.title??"Unavailable")):null,
  actionButton("Edit task",()=>edit(row),busy));}
 return h("div",{className:"pl-collaboration-list"},
  h("form",{className:"pl-collaboration-card","aria-label":"Task editor",onSubmit:save},h("h4",null,editing?"Edit task":"New task"),
   h("fieldset",{disabled:busy,className:"pl-collaboration-fields"},
    textField("Task title",form.title,v=>field("title",v),{required:true,maxLength:240}),
    selectField("Task owner",form.assignedToId,v=>field("assignedToId",v),data.people),
    textField("Start date (PHT)",form.startDate,v=>field("startDate",v),{type:"date"}),
    textField("Due date (PHT)",form.dueDate,v=>field("dueDate",v),{type:"date"}),
    selectField("Task status",form.status,v=>field("status",v),checklistStatuses.map(id=>({id,name:human(id)})),false),
    selectField("Parent task",form.parentTaskId,v=>field("parentTaskId",v),links),
    selectField("Depends on task",form.dependsOnTaskId,v=>field("dependsOnTaskId",v),links),
    h("label",{className:"pl-detail-field"},h("span",null,"Task description"),h("textarea",{"aria-label":"Task description",value:form.description,maxLength:20000,onChange:e=>field("description",e.target.value)}))),
   h("div",{className:"pl-collaboration-actions"},h("button",{type:"submit",disabled:busy||!form.title.trim()},"Save task"),editing?actionButton("Cancel edit",clear,busy):null)),
  h("h4",null,"Task registry"),h("div",{className:"pl-collaboration-actions"},actionButton("List view",()=>setBoard(false),false,{"aria-pressed":!board}),actionButton("Board view",()=>setBoard(true),false,{"aria-pressed":board})),
  board?h("div",{className:"pl-task-board"},...checklistStatuses.map(status=>h("section",{key:status,className:"pl-collaboration-card"},h("h5",null,human(status)),...rows.filter(row=>row.status===status).map(card)))):h("div",{className:"pl-collaboration-list"},...rows.map(card)));
}
export function LeadCollaborationWorkspace({repository,leadId,section,actor,onBusy,onSnapshot}){
 const kind=section==="Activity"?"activity":"tasks";
 const [data,setData]=useState(null),[notifications,setNotifications]=useState([]),[query,setQuery]=useState(""),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const sequence=useRef(0),active=useRef(true),locked=useRef(false),snapshot=useRef(onSnapshot);snapshot.current=onSnapshot;
 async function load(){
  const generation=++sequence.current;setLoading(true);
  try{
   const [result,inbox]=await Promise.all([repository.leadCollaboration(leadId,kind,kind==="activity"?query:""),repository.leadCollaboration(leadId,"notifications","")]);
   if(!active.current||generation!==sequence.current)return;
   setData(result);setNotifications(inbox.items);snapshot.current(result.lead);
  }catch(e){if(active.current&&generation===sequence.current){setError(e.message);setData(null);}}
  finally{if(active.current&&generation===sequence.current)setLoading(false);}
 }
 useEffect(()=>{active.current=true;setError("");void load();return()=>{active.current=false;sequence.current++;};},[repository,leadId,kind,query]);
 async function mutate(op,id,version,fields,message){
  if(locked.current)return false;locked.current=true;setBusy(true);onBusy(true);setError("");setNotice("");
  try{const result=await repository.writeLeadCollaboration(leadId,op,id,version,fields);snapshot.current(result.lead);await load();setNotice(message);return true;}
  catch(e){setError(e.message);return false;}
  finally{locked.current=false;setBusy(false);onBusy(false);}
 }
 return h("section",{className:"pl-detail-panel pl-collaboration","aria-label":section+" workspace"},
  h("h3",null,section),actionButton("Refresh "+section,()=>{setError("");void load();},busy||loading),
  error?h("p",{role:"alert",className:"pl-detail-error"},error):null,notice?h("p",{role:"status"},notice):null,
  loading?h("p",{role:"status"},"Loading "+section.toLowerCase()+"…"):null,
  data?kind==="activity"?h(Activity,{data,actor,busy:busy||loading,mutate,repository,leadId,query,setQuery,reportError:setError}):h(Tasks,{data,busy:busy||loading,mutate}):null,
  data?h("details",{className:"pl-collaboration-card"},h("summary",null,"Lead notifications ("+notifications.filter(n=>!n.readAt).length+" unread)"),
   ...notifications.map(n=>h("article",{key:n.id,className:"pl-collaboration-card"},h("strong",null,human(n.type)),h("small",null,stamp(n.createdAt)),actionButton(n.readAt?"Mark unread":"Mark read",()=>void mutate("notification_read",n.id,null,{read:!n.readAt},"Notification updated."),busy)))):null);
}
