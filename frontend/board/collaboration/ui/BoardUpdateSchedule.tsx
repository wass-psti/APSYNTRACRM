import {useEffect,useRef,useState} from "react";
import {Bell,CalendarClock,Clock,RefreshCw,X} from "lucide-react";
import {manilaScheduleInput,parseManilaSchedule} from "../board-update-scheduling.js";

export type ScheduleKind="post"|"reminder";
export type ScheduleRequest={
 id:string;boardId:string;itemId:string;kind:ScheduleKind;targetUpdateId:string|null;
 dueAt:string;body:string|null;richContent:{version:1;document:unknown}|null;recipients:string[];revision?:string;
};
export type ScheduleEntry=ScheduleRequest&{
 workspaceId:string;actorId:string;revision:string;status:"pending"|"delivered"|"cancelled"|"failed";
 deliveredAt:string|null;postedUpdateId:string|null;readAt:string|null;failure:string|null;boardName:string;itemTitle:string;
};
export type ScheduleCallbacks={
 list:(before?:ScheduleEntry)=>Promise<{items:ScheduleEntry[];hasMore:boolean}>;
 change:(action:"create"|"edit"|"cancel",request:ScheduleRequest)=>Promise<ScheduleEntry>;
 current:()=>boolean;
};
const format=new Intl.DateTimeFormat("en-PH",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Manila"});
const dateLabel=(value:string)=>format.format(new Date(value))+" PHT";
const futureInput=()=>manilaScheduleInput(Date.now()+60*60*1000);
type CreateProps={kind:ScheduleKind;disabled?:boolean;build:(id:string,dueAt:string)=>ScheduleRequest;callbacks:ScheduleCallbacks;onReceipt?:(entry:ScheduleEntry)=>void;onLock?:(locked:boolean)=>void};
export function BoardScheduleCreate({kind,disabled,build,callbacks,onReceipt,onLock}:CreateProps){
 const [open,setOpen]=useState(false),[time,setTime]=useState(futureInput),[error,setError]=useState(""),[busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false);
 const request=useRef<ScheduleRequest|null>(null),inFlight=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const alive=()=>mounted.current&&callbacks.current();
 async function submit(){
  if(inFlight.current||!callbacks.current())return;
  setError("");
  if(!request.current){try{request.current=build(crypto.randomUUID(),parseManilaSchedule(time));}catch(e){setError(e instanceof Error?e.message:"Choose a future Manila time.");return;}}
  inFlight.current=true;setBusy(true);onLock?.(true);
  try{
   const result=await callbacks.change("create",request.current);
   if(!alive())return;
   request.current=null;setUncertain(false);onLock?.(false);setOpen(false);onReceipt?.(result);setError(kind==="post"?"Update scheduled.":"Reminder scheduled.");
  }catch(e){
   if(!alive())return;
   const status=(e as {status?:number}).status;
   if(status&&status>=400&&status<500&&status!==408){request.current=null;setUncertain(false);onLock?.(false);setError("Schedule not saved. Check access, the future date, or an existing reminder.");}
   else {setUncertain(true);setError("Schedule not confirmed. Retry the same request to avoid duplicates.");}
  }finally{inFlight.current=false;if(alive())setBusy(false);}
 }
 return <div className="bu-schedule-create">
  <button type="button" className="bu-secondary bu-social-action" aria-label={kind==="post"?"Schedule update":"Remind me"} aria-expanded={open} disabled={disabled||busy} onClick={()=>{setOpen(value=>!value);if(!open&&!uncertain){setTime(futureInput());setError("");}}}>{kind==="post"?<CalendarClock size={17}/>:<Bell size={17}/>} {kind==="post"?"Schedule":"Remind me"}</button>
  {open&&<div role="group" className="bu-schedule-form" aria-label={kind==="post"?"Schedule update":"Set update reminder"} onKeyDown={event=>{if(event.key==="Enter"&&event.target instanceof HTMLInputElement){event.preventDefault();event.stopPropagation();void submit();}}}>
   <label>Manila date and time (PHT)<input type="datetime-local" value={time} onChange={e=>setTime(e.target.value)} disabled={busy||uncertain} required/></label>
   <div className="bu-schedule-actions"><button type="button" className="bu-secondary" disabled={busy||uncertain} onClick={()=>{request.current=null;setOpen(false);setError("");}}>Cancel</button>
   <button type="button" className="bu-primary" disabled={busy} onClick={()=>void submit()}>{busy?"Saving…":uncertain?"Retry same schedule":kind==="post"?"Schedule update":"Set reminder"}</button></div>
  </div>}
  {error&&<p role="status" className="bu-feedback">{error}</p>}
 </div>;
}
export function BoardScheduleList({callbacks,openUpdate,refreshKey=0}:{callbacks:ScheduleCallbacks;openUpdate?:(boardId:string,itemId:string,id:string)=>void;refreshKey?:number}){
 const [items,setItems]=useState<ScheduleEntry[]>([]),[hasMore,setHasMore]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[attempt,setAttempt]=useState(0);
 const [editing,setEditing]=useState<ScheduleEntry|null>(null),[time,setTime]=useState(""),[body,setBody]=useState(""),[busy,setBusy]=useState(false);
 const operation=useRef(false),mounted=useRef(true),pending=useRef<{action:"edit"|"cancel";request:ScheduleRequest}|null>(null);
 const [uncertain,setUncertain]=useState(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{let live=true;setLoading(true);setError("");void callbacks.list().then(page=>{if(live&&callbacks.current()){setItems(page.items);setHasMore(page.hasMore);}}).catch(()=>{if(live&&callbacks.current())setError("Schedules could not be loaded. Retry.");}).finally(()=>{if(live&&callbacks.current())setLoading(false);});return()=>{live=false;};},[callbacks,attempt,refreshKey]);
 async function loadMore(){
  if(operation.current||!callbacks.current()||!hasMore||!items.length)return;
  operation.current=true;setBusy(true);setError("");
  try{const page=await callbacks.list(items.at(-1));if(!mounted.current||!callbacks.current())return;
   if(page.items.some(x=>items.some(row=>row.id===x.id)))throw Error("Overlapping page.");
   setItems(previous=>[...previous,...page.items]);setHasMore(page.hasMore);
  }catch{if(mounted.current&&callbacks.current())setError("Earlier schedules could not be loaded. Retry.");}
  finally{operation.current=false;if(mounted.current&&callbacks.current())setBusy(false);}
 }
 const begin=(entry:ScheduleEntry)=>{setEditing(entry);setTime(manilaScheduleInput(entry.dueAt));setBody(entry.body??"");setError("");pending.current=null;setUncertain(false);};
 async function change(action:"edit"|"cancel",entry:ScheduleEntry){
  if(operation.current||!callbacks.current())return;
  let request:ScheduleRequest=entry;
  if(pending.current){action=pending.current.action;request=pending.current.request;}
  else if(action==="edit"){
   try{const nextBody=entry.kind==="post"?body.trim():null;request={...entry,dueAt:parseManilaSchedule(time),body:nextBody,richContent:nextBody===entry.body?entry.richContent:null};
    if(entry.kind==="post"&&!nextBody)throw Error("Enter an update.");
   }catch(e){setError(e instanceof Error?e.message:"Invalid schedule.");return;}
  }
  pending.current={action,request};operation.current=true;setBusy(true);setError("");
  try{const receipt=await callbacks.change(action,request);if(!mounted.current||!callbacks.current())return;
   setItems(rows=>rows.map(row=>row.id===receipt.id?receipt:row));if(action==="edit")setAttempt(n=>n+1);setEditing(null);pending.current=null;setUncertain(false);setError(action==="edit"?"Schedule updated.":"Schedule cancelled.");
  }catch(e){if(mounted.current&&callbacks.current()){const status=(e as {status?:number}).status;
   if(status&&status>=400&&status<500&&status!==408){pending.current=null;setUncertain(false);setError("Schedule changed or access was denied. Refresh before retrying.");}
   else{setUncertain(true);setError("Action not confirmed. Retry the same request.");}
  }}finally{operation.current=false;if(mounted.current&&callbacks.current())setBusy(false);}
 }
 return <section className="bu-schedule-list" aria-label="Scheduled updates and reminders">
  <div className="bu-workspace-heading"><h3>Scheduled updates &amp; reminders</h3><button type="button" className="bu-icon" aria-label="Refresh schedules" disabled={busy||uncertain||loading} onClick={()=>setAttempt(n=>n+1)}><RefreshCw size={17}/></button></div>
  {loading?<p role="status">Loading signed schedules…</p>:!items.length?<p className="bu-view-only">No scheduled updates or reminders.</p>:<ul>
   {items.map(entry=><li key={entry.id}>
    <div className="bu-schedule-row"><span>{entry.kind==="post"?<CalendarClock size={18}/>:<Bell size={18}/>}</span><div><strong>{entry.kind==="post"?"Scheduled update":"Update reminder"}</strong><small>{entry.boardName} · {entry.itemTitle}</small><time>{dateLabel(entry.dueAt)}</time></div><span className="bu-schedule-status" data-status={entry.status}>{entry.status}</span></div>
    {entry.body&&<p>{entry.body}</p>}{entry.failure&&<p role="status">{entry.failure}</p>}
    {entry.status==="delivered"&&openUpdate&&(entry.postedUpdateId||entry.targetUpdateId)&&<button type="button" className="bu-secondary" onClick={()=>openUpdate(entry.boardId,entry.itemId,(entry.postedUpdateId||entry.targetUpdateId)!)}>Open update</button>}
    {(entry.status==="pending"||entry.status==="failed")&&editing?.id!==entry.id&&<div className="bu-schedule-actions"><button type="button" className="bu-secondary" disabled={busy||uncertain} onClick={()=>begin(entry)}>Edit schedule</button><button type="button" className="bu-secondary" disabled={busy||uncertain} onClick={()=>{begin(entry);void change("cancel",entry);}}>Cancel schedule</button></div>}
    {editing?.id===entry.id&&<form aria-label="Edit scheduled action" className="bu-schedule-form" onSubmit={e=>{e.preventDefault();void change("edit",entry);}}>
     <label>Manila date and time (PHT)<input type="datetime-local" value={time} onChange={e=>setTime(e.target.value)} disabled={busy||uncertain} required/></label>
     {entry.kind==="post"&&<><label>Scheduled update<textarea value={body} readOnly={busy||uncertain} onChange={e=>setBody(e.target.value)} maxLength={5000}/></label>{entry.richContent&&<p className="bu-view-only">Changing text removes formatting; changing only the time preserves it.</p>}</>}
     <div className="bu-schedule-actions"><button type="button" className="bu-secondary" disabled={busy||uncertain} onClick={()=>setEditing(null)}><X size={16}/> Close</button><button type="submit" className="bu-primary" disabled={busy}>{busy?"Saving…":uncertain?"Retry same action":"Save schedule"}</button></div>
    </form>}
   </li>)}
  </ul>}
  {hasMore&&<button type="button" className="bu-secondary" disabled={busy||uncertain||loading} onClick={()=>void loadMore()}>Load earlier schedules</button>}
  {error&&<p className="bu-feedback" role="status">{error}</p>}
 </section>;
}
