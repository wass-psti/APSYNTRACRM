import {useEffect,useLayoutEffect,useMemo,useRef,useState,type ReactNode} from "react";
import {createPortal} from "react-dom";
import {Bell,BellRing,Check,Search,UserMinus,UserPlus,X} from "lucide-react";
import {BoardAvatar} from "./BoardAvatar";
import {exactTime} from "./BoardUpdateHover";
import {matchingPeople,type MentionSource} from "./BoardUpdateMentionInput";
import type {ScheduleCallbacks,ScheduleEntry} from "./BoardUpdateSchedule";
import {manilaScheduleInput,parseManilaSchedule} from "../board-update-scheduling.js";

export type ToastOptions={undo?:()=>void|Promise<void>;error?:boolean};
export type ToastHost=(message:string,options?:ToastOptions)=>void;

const full=new Intl.DateTimeFormat("en-PH",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Manila"});
const day=new Intl.DateTimeFormat("en-PH",{month:"short",day:"numeric",timeZone:"Asia/Manila"});
const dayYear=new Intl.DateTimeFormat("en-PH",{month:"short",day:"numeric",year:"numeric",timeZone:"Asia/Manila"});
/** "Just now", "5m", "3h", "2d", then the date. */
export function relativeTime(value:string,now=Date.now()){
 const at=Date.parse(value),seconds=Math.max(0,Math.floor((now-at)/1000));
 if(seconds<60)return "Just now";
 if(seconds<3600)return Math.floor(seconds/60)+"m";
 if(seconds<86400)return Math.floor(seconds/3600)+"h";
 if(seconds<7*86400)return Math.floor(seconds/86400)+"d";
 return (dayYear.format(at).slice(-4)===dayYear.format(now).slice(-4)?day:dayYear).format(at);
}
export function UpdateTime({value}:{value:string}){
 const [,tick]=useState(0);
 useEffect(()=>{const timer=setInterval(()=>tick(n=>n+1),60000);return()=>clearInterval(timer);},[]);
 return <time dateTime={value} title={exactTime(value)}>{relativeTime(value)}</time>;
}

/** Closes a small menu on an outside click or Escape and returns the focus. */
export function useDismiss(open:boolean,close:()=>void){
 const holder=useRef<HTMLDivElement>(null),latest=useRef(close);latest.current=close;
 useEffect(()=>{
  if(!open)return;
  const away=(event:PointerEvent)=>{if(!holder.current?.contains(event.target as Node))latest.current();};
  const keys=(event:KeyboardEvent)=>{if(event.key==="Escape"){event.preventDefault();event.stopPropagation();latest.current();holder.current?.querySelector<HTMLElement>("button")?.focus();}};
  document.addEventListener("pointerdown",away,true);document.addEventListener("keydown",keys,true);
  return()=>{document.removeEventListener("pointerdown",away,true);document.removeEventListener("keydown",keys,true);};
 },[open]);
 return holder;
}

/** A dialog above the panel. It stays inside the panel's focus loop. */
export function BoardDialog({title,children,close,role="dialog",wide}:{title:string;children:ReactNode;close:()=>void;role?:"dialog"|"alertdialog";wide?:boolean}){
 const box=useRef<HTMLDivElement>(null),latest=useRef(close);latest.current=close;
 const host=typeof document==="undefined"?null:document.querySelector(".board-updates-drawer");
 useEffect(()=>{
  const opener=document.activeElement as HTMLElement|null;
  (box.current?.querySelector<HTMLElement>("[data-autofocus]")??box.current?.querySelector<HTMLElement>("button"))?.focus({preventScroll:true});
  const keys=(event:KeyboardEvent)=>{
   if(event.key==="Escape"){event.preventDefault();event.stopPropagation();latest.current();return;}
   if(event.key!=="Tab"||!box.current)return;
   const list=[...box.current.querySelectorAll<HTMLElement>("button:not(:disabled),input:not(:disabled)")].filter(node=>node.getClientRects().length);
   if(!list.length)return;
   const index=list.indexOf(document.activeElement as HTMLElement);
   if(index<0||(event.shiftKey?index===0:index===list.length-1)){event.preventDefault();event.stopPropagation();(event.shiftKey?list[list.length-1]:list[0]).focus();}
  };
  document.addEventListener("keydown",keys,true);
  return()=>{document.removeEventListener("keydown",keys,true);if(opener?.isConnected)opener.focus({preventScroll:true});};
 },[]);
 const view=<div className="bu-dialog-layer" onPointerDown={event=>{if(event.target===event.currentTarget)close();}}>
  <div ref={box} className={"bu-dialog"+(wide?" bu-dialog-wide":"")} role={role} aria-modal="true" aria-label={title} data-aps-dark-skip="">
   <button type="button" className="bu-icon bu-dialog-close" aria-label="Close" onClick={close}><X size={18} aria-hidden="true"/></button>
   <h3>{title}</h3>{children}
  </div></div>;
 return host?createPortal(view,host):view;
}

export function ItemMembersDialog({source,canEdit,change,close}:{
 source:MentionSource;canEdit:boolean;change:(userId:string,member:boolean)=>Promise<void>;close:()=>void;
}){
 const [query,setQuery]=useState(""),[busy,setBusy]=useState<string|null>(null),[error,setError]=useState("");
 const members=useMemo(()=>source.people.filter(person=>source.itemMembers.includes(person.id)),[source]);
 const others=useMemo(()=>matchingPeople(source.people.filter(p=>!source.itemMembers.includes(p.id)).map(p=>({...p,self:false})),query,20),[source,query]);
 async function run(id:string,member:boolean){
  if(busy)return;setBusy(id);setError("");
  try{await change(id,member);}catch{setError("The change was not saved. Try again.");}finally{setBusy(null);}
 }
 const allowed=(self?:boolean)=>canEdit||!!self;
 return <BoardDialog title="Item members" close={close} wide>
  <p className="bu-dialog-note">Members are notified about new updates on this item. Only people with access to this board can be added.</p>
  <label className="bu-member-search"><Search size={16} aria-hidden="true"/><input data-autofocus="" type="search" placeholder="Search by name or job title" aria-label="Search people" value={query} maxLength={100} onChange={event=>setQuery(event.target.value)}/></label>
  {error&&<p role="alert" className="bu-dialog-error">{error}</p>}
  {query.trim()?<ul className="bu-member-list" aria-label="People to add">{others.length?others.map(person=><li key={person.id}><BoardAvatar id={person.id} name={person.label} path={person.avatarPath}/>
    <span className="bu-member-name"><strong>{person.label}</strong>{person.title&&<small>{person.title}</small>}</span>
    <button type="button" className="bu-icon" aria-label={"Add "+person.label} disabled={!allowed(source.people.find(p=>p.id===person.id)?.self)||!!busy} onClick={()=>void run(person.id,true)}><UserPlus size={17} aria-hidden="true"/></button></li>)
    :<li className="bu-member-empty">No one else with access to this board matches.</li>}</ul>
  :<ul className="bu-member-list" aria-label="Item members">{members.length?members.map(person=><li key={person.id}><BoardAvatar id={person.id} name={person.label} path={person.avatarPath}/>
    <span className="bu-member-name"><strong>{person.label}{person.self?" (you)":""}</strong>{person.title&&<small>{person.title}</small>}</span>
    <button type="button" className="bu-icon" aria-label={"Remove "+person.label} disabled={!allowed(person.self)||!!busy} onClick={()=>void run(person.id,false)}><UserMinus size={17} aria-hidden="true"/></button></li>)
    :<li className="bu-member-empty">No members yet. Search to add people.</li>}</ul>}
 </BoardDialog>;
}

const minutes=(n:number)=>()=>new Date(Date.now()+n*60000);
/** Nine in the morning, Manila time, a number of days from today. */
function manilaMorning(days:number){
 const local=new Date(Date.now()+8*3600000);
 return new Date(Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()+days,1,0,0));
}
const nextMonday=()=>{const weekday=new Date(Date.now()+8*3600000).getUTCDay();return manilaMorning(((8-weekday)%7)||7);};
const REMINDERS:[string,()=>Date][]=[["In 20 minutes",minutes(20)],["In 1 hour",minutes(60)],["In 3 hours",minutes(180)],["Tomorrow",()=>manilaMorning(1)],["Next week",nextMonday]];

export function BoardReminderMenu({callbacks,boardId,itemId,updateId,toast,changed}:{
 callbacks:ScheduleCallbacks;boardId:string;itemId:string;updateId:string;toast:ToastHost;changed:()=>void;
}){
 const [open,setOpen]=useState(false),[custom,setCustom]=useState(false),[time,setTime]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [saved,setSaved]=useState<ScheduleEntry|null>(null),requested=useRef<{id:string;dueAt:string}|null>(null);
 const holder=useDismiss(open,()=>setOpen(false));
 function toggle(){
  setOpen(value=>!value);setCustom(false);setError("");
  if(!open)void callbacks.list().then(page=>{if(callbacks.current())setSaved(page.items.find(row=>row.kind==="reminder"&&row.status==="pending"&&row.targetUpdateId===updateId)??null);}).catch(()=>{});
 }
 async function remind(due:Date){
  if(busy||!callbacks.current())return;
  setBusy(true);setError("");
  // An unconfirmed save is retried with the same request, never twice.
  if(!requested.current)requested.current={id:crypto.randomUUID(),dueAt:due.toISOString()};
  try{
   const result=await callbacks.change("create",{...requested.current,boardId,itemId,kind:"reminder",targetUpdateId:updateId,body:null,richContent:null,recipients:[]});
   if(!callbacks.current())return;
   requested.current=null;setSaved(result);setOpen(false);changed();toast("Reminder set for "+full.format(new Date(result.dueAt)));
  }catch(e){
   if(!callbacks.current())return;
   const status=(e as {status?:number}).status;
   if(status&&status>=400&&status<500&&status!==408)requested.current=null;
   setError(saved?"Cancel the current reminder before setting another.":"The reminder was not saved. Try again.");
  }finally{if(callbacks.current())setBusy(false);}
 }
 async function cancel(){
  if(!saved||busy)return;setBusy(true);setError("");
  try{await callbacks.change("cancel",saved);if(!callbacks.current())return;setSaved(null);setOpen(false);changed();toast("Reminder cancelled");}
  catch{if(callbacks.current())setError("The reminder could not be cancelled. Try again.");}
  finally{if(callbacks.current())setBusy(false);}
 }
 return <div className="bu-reminder" ref={holder}>
  <button type="button" className="bu-icon" aria-label={saved?"Reminder set":"Remind me"} title={saved?"Reminder set for "+full.format(new Date(saved.dueAt)):"Remind me"} aria-haspopup="menu" aria-expanded={open} aria-pressed={!!saved} onClick={toggle}>{saved?<BellRing size={17} aria-hidden="true"/>:<Bell size={17} aria-hidden="true"/>}</button>
  {open&&<div className="bu-menu" role={custom?"group":"menu"} aria-label="Remind me" data-aps-dark-skip="">
   {custom?<form onSubmit={event=>{event.preventDefault();event.stopPropagation();try{void remind(new Date(parseManilaSchedule(time)));}catch(e){setError(e instanceof Error?e.message:"Choose a future time.");}}}>
     <label>Date and time (Manila)<input type="datetime-local" value={time} required autoFocus disabled={busy} onChange={event=>setTime(event.target.value)}/></label>
     <div className="bu-link-actions"><button type="button" className="bu-secondary" onClick={()=>setCustom(false)}>Back</button><button type="submit" className="bu-primary" disabled={busy}>Set reminder</button></div></form>
   :<>{REMINDERS.map(([label,due])=><button type="button" role="menuitem" key={label} disabled={busy} onClick={()=>void remind(due())}>{label}</button>)}
     <button type="button" role="menuitem" disabled={busy} onClick={()=>{setTime(manilaScheduleInput(Date.now()+3600000));setCustom(true);}}>Custom time</button>
     {saved&&<button type="button" role="menuitem" className="bu-menu-divided" disabled={busy} onClick={()=>void cancel()}><Check size={15} aria-hidden="true"/>Cancel reminder</button>}</>}
   {error&&<p role="alert" className="bu-dialog-error">{error}</p>}
  </div>}
 </div>;
}

/** Long updates fold after a few lines, with "See more". */
export function Foldable({children,limit=250}:{children:ReactNode;limit?:number}){
 const box=useRef<HTMLDivElement>(null),[tall,setTall]=useState(false),[open,setOpen]=useState(false);
 useLayoutEffect(()=>{
  const node=box.current;if(!node)return;
  const measure=()=>setTall(node.scrollHeight>limit);measure();
  if(typeof ResizeObserver==="undefined")return;
  const observer=new ResizeObserver(measure);for(const child of node.children)observer.observe(child);
  return()=>observer.disconnect();
 },[]);
 return <><div ref={box} className={"bu-feed-body"+(tall&&!open?" is-folded":"")}
  onFocusCapture={event=>{if(tall&&!open&&event.target.matches(":focus-visible")&&event.target.getBoundingClientRect().bottom>box.current!.getBoundingClientRect().bottom)setOpen(true);}}>{children}</div>
  {tall&&<button type="button" className="bu-feed-more" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?"See less":"… See more"}</button>}</>;
}
