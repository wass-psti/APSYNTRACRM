import {createElement as h,useEffect,useRef,useState} from "react";
import {calendarFile,eventDay,manilaDay} from "./lead-progress.js";

const pageSize=50;
const sectionNames={Checklist:"checklist",History:"history",Timeline:"timeline"};
const time=value=>value?new Date(value).toLocaleString("en-PH",{timeZone:"Asia/Manila",dateStyle:"medium",timeStyle:"short"}):"—";
const human=value=>String(value??"").replace(/_/g," ");
function Checklist({rows,writable,busy,onToggle}){
 return h("div",{className:"pl-progress-list"},...rows.map(row=>h("article",{key:row.id,className:"pl-progress-row"},
  h("label",null,h("input",{type:"checkbox","aria-label":"Complete "+row.title,checked:row.status==="DONE",disabled:!writable||busy,onChange:()=>onToggle(row)}),h("strong",null,row.title)),
  h("small",null,[human(row.status),row.assigneeName,row.dueDate&&"Due "+row.dueDate].filter(Boolean).join(" · ")),
  row.description?h("p",null,row.description):null,row.completedAt?h("small",null,"Completed "+time(row.completedAt)):null)));
}
function History({rows}){
 return h("div",{className:"pl-progress-list"},...rows.map(row=>h("article",{key:row.kind+row.id,className:"pl-progress-row"},
  h("strong",null,row.kind==="stage"?(row.fromStage??"Created")+" → "+row.toStage:human(row.action)+" · "+row.userName),
  h("small",null,time(row.changedAt)+" · "+(row.actorName??"Unknown actor")),row.reason?h("p",null,row.reason):null)));
}
function Timeline({events,tasks}){
 const [month,setMonth]=useState(()=>manilaDay(new Date()).slice(0,7));
 const first=new Date(month+"-01T00:00:00Z");
 const length=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
 const days=Array.from({length},(_,i)=>month+"-"+String(i+1).padStart(2,"0"));
 const planned=events.filter(row=>row.allDay&&row.type==="TASK");
 const start=planned.map(row=>row.start.slice(0,10)).sort()[0],end=planned.map(row=>(row.end??row.start).slice(0,10)).sort().at(-1);
 const span=start?Math.max(1,(Date.parse(end)-Date.parse(start))/86400000+1):1;
 const scheduledIds=new Set(planned.map(row=>row.id.slice(5)));
 return h("div",{className:"pl-progress-list"},
  h("h4",null,"Task schedule"),
  start?h("small",null,start+" — "+end):h("p",null,"No scheduled tasks."),
  ...planned.map(row=>{const from=(Date.parse(row.start.slice(0,10))-Date.parse(start))/86400000;
   const duration=Math.max(1,(Date.parse((row.end??row.start).slice(0,10))-Date.parse(row.start.slice(0,10)))/86400000+1);
   return h("article",{key:row.id,className:"pl-progress-row"},h("strong",null,row.title),h("small",null,row.start.slice(0,10)+" — "+(row.end??row.start).slice(0,10)),
    h("div",{className:"pl-progress-track"},h("div",{className:"pl-progress-bar",style:{marginLeft:(from/span*100)+"%",width:(duration/span*100)+"%"}})));}),
  ...tasks.filter(row=>!scheduledIds.has(row.id)).map(row=>h("p",{key:row.id},row.title+" · Unscheduled")),
  h("h4",null,"Calendar · Asia/Manila"),
  h("label",null,"Calendar month",h("input",{type:"month",value:month,onChange:e=>{if(/^\d{4}-\d{2}$/.test(e.target.value))setMonth(e.target.value);}})),
  h("div",{className:"pl-progress-calendar"},...["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d=>h("strong",{key:d},d)),...Array.from({length:first.getUTCDay()},(_,i)=>h("div",{key:"blank"+i})),
   ...days.map(d=>h("div",{key:d,className:"pl-progress-day"},h("small",null,Number(d.slice(-2))),...events.filter(e=>eventDay(e)<=d&&d<=(e.allDay?(e.end??e.start).slice(0,10):eventDay(e))).map(e=>h("div",{key:e.id,title:e.title},e.title))))),
  h("h4",null,"Scheduled events"),
  ...events.map(e=>h("article",{key:e.id,className:"pl-progress-row"},h("strong",null,e.title),h("small",null,human(e.type)+" · "+(e.allDay?eventDay(e):time(e.start))))));
}
async function readAll(repository,leadId,section){
 let offset=0,items=[],count=null;
 do{
  const result=await repository.leadProgress(leadId,section,offset,100);
  if(count!==null&&count!==result.count)throw Error("Schedule changed. Refresh to load the current records.");
  count=result.count;items.push(...result.items);offset+=result.items.length;
 }while(offset<count);
 if(new Set(items.map(row=>row.id)).size!==items.length)throw Error("Schedule changed. Refresh to load the current records.");
 return items;
}
export function LeadProgressWorkspace({repository,leadId,section,actor,onBusy,onSnapshot}){
 const [offset,setOffset]=useState(0),[data,setData]=useState(null),[tasks,setTasks]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 const locked=useRef(false),active=useRef(true),sequence=useRef(0),snapshot=useRef(onSnapshot);snapshot.current=onSnapshot;
 const kind=sectionNames[section],writable=["admin","sales_estimator","engineer"].includes(actor.role);
 async function load(){
  const request=++sequence.current;setLoading(true);setError("");
  try{
   const result=await repository.leadProgress(leadId,kind,offset,pageSize);
   const timeline=kind==="timeline"?await Promise.all([readAll(repository,leadId,"timeline"),readAll(repository,leadId,"checklist")]):null;
   if(!active.current||request!==sequence.current)return;
   setData(timeline?{...result,items:timeline[0]}:result);setTasks(timeline?.[1]??[]);snapshot.current(result.lead);
  }catch(e){if(active.current&&request===sequence.current){setData(null);setError(e.message);}}
  finally{if(active.current&&request===sequence.current)setLoading(false);}
 }
 useEffect(()=>{active.current=true;void load();return()=>{active.current=false;sequence.current++;};},[repository,leadId,kind,offset]);
 async function action(callback){
  if(locked.current)return;
  locked.current=true;setBusy(true);onBusy(true);setError("");setNotice("");
  try{await callback();}catch(e){setError(e.message||"Operation could not be completed.");}
  finally{locked.current=false;setBusy(false);onBusy(false);}
 }
 function toggle(row){
  void action(async()=>{
   let failure=null;
   try{const result=await repository.updateLeadChecklist(leadId,row.id,row.version,row.status==="DONE"?"OPEN":"DONE");snapshot.current(result.lead);setNotice("Checklist saved.");}
   catch(e){failure=e;}
   await load();if(failure)throw failure;
  });
 }
 function download(){
  void action(async()=>{
   const result=await repository.leadProgress(leadId,"calendar_export",0,100);
   const url=URL.createObjectURL(new Blob([calendarFile(result.items)],{type:"text/calendar;charset=utf-8"}));
   const link=document.createElement("a");link.href=url;link.download="lead-"+leadId+"-calendar.ics";document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
   setNotice("Calendar exported.");
  });
 }
 return h("section",{className:"pl-detail-panel pl-progress","aria-label":section+" workspace"},
  h("h3",null,section),h("button",{type:"button",disabled:busy||loading,onClick:()=>void load()},"Refresh "+section),
  kind==="timeline"&&["admin","sales_estimator"].includes(actor.role)?h("button",{type:"button",disabled:busy||loading||!data,onClick:download},"Download calendar (.ics)"):null,
  error?h("p",{role:"alert",className:"pl-detail-error"},error):null,notice?h("p",{role:"status"},notice):null,
  loading?h("p",{role:"status"},"Loading "+section.toLowerCase()+"…"):data?h("div",null,
   kind==="checklist"?h("p",null,data.lead.checklistDoneCount+"/"+data.lead.checklistCount+" completed"):null,
   data.items.length===0&&kind!=="timeline"?h("p",null,"No "+section.toLowerCase()+" records."):null,
   kind==="checklist"?h(Checklist,{rows:data.items,writable,busy,onToggle:toggle}):kind==="history"?h(History,{rows:data.items}):h(Timeline,{events:data.items,tasks}),
   kind!=="timeline"&&data.count>pageSize?h("div",null,h("button",{type:"button",disabled:busy||offset===0,onClick:()=>setOffset(Math.max(0,offset-pageSize))},"Previous"),h("span",null," "+(offset+1)+"–"+Math.min(offset+pageSize,data.count)+" of "+data.count+" "),h("button",{type:"button",disabled:busy||offset+pageSize>=data.count,onClick:()=>setOffset(offset+pageSize)},"Next")):null):null);
}
