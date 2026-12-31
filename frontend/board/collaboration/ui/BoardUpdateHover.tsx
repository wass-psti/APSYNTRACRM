import {useEffect,useId,useLayoutEffect,useRef,useState,type ReactNode} from "react";
import {createPortal} from "react-dom";
import {Eye,Monitor,Smartphone,Tablet} from "lucide-react";
import {BoardAvatar} from "./BoardAvatar";

export type SeenPerson={id:string;name:string;avatarPath:string|null;device:"desktop"|"mobile"|"tablet"|null;seenAt:string};
export type SeenBy={total:number;people:SeenPerson[]};
const zone="Asia/Manila",dayKey=new Intl.DateTimeFormat("en-CA",{timeZone:zone}),
 dayName=new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:zone}),
 clock=new Intl.DateTimeFormat("en-US",{hour:"2-digit",minute:"2-digit",hour12:true,timeZone:zone});
/** "Today at 09:05 AM", "Yesterday at 06:01 PM", "Dec 24, 2026 at 11:30 AM". */
export function exactTime(value:string,now=Date.now()){
 const at=new Date(value),day=dayKey.format(at);
 return (day===dayKey.format(now)?"Today":day===dayKey.format(now-86400000)?"Yesterday":dayName.format(at))+" at "+clock.format(at);
}

/** A small dark note over its trigger, on hover, keyboard focus or tap. */
export function HoverNote({label,className,note,children,onOpen}:{label:string;className:string;note:ReactNode;children:ReactNode;onOpen?:()=>void}){
 const [open,setOpen]=useState(false),[place,setPlace]=useState<{left:number;top:number;below:boolean;arrow:number}|null>(null);
 const trigger=useRef<HTMLButtonElement>(null),box=useRef<HTMLDivElement>(null),timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),id=useId();
 const show=()=>{clearTimeout(timer.current);if(!open){setOpen(true);onOpen?.();}};
 const hide=()=>{clearTimeout(timer.current);timer.current=setTimeout(()=>setOpen(false),140);};
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 useLayoutEffect(()=>{
  if(!open){setPlace(null);return;}
  const update=()=>{
   if(!trigger.current||!box.current)return;
   const at=trigger.current.getBoundingClientRect(),width=box.current.offsetWidth,height=box.current.offsetHeight,middle=at.left+at.width/2;
   const left=Math.max(8,Math.min(middle-width/2,window.innerWidth-width-8)),below=at.top-height-10<8;
   setPlace({left,top:below?at.bottom+10:at.top-height-10,below,arrow:Math.max(12,Math.min(middle-left,width-12))});
  };
  update();
  const observer=typeof ResizeObserver==="undefined"?null:new ResizeObserver(update);if(box.current)observer?.observe(box.current);
  const away=()=>setOpen(false),keys=(event:KeyboardEvent)=>{if(event.key==="Escape"){event.preventDefault();event.stopPropagation();setOpen(false);}};
  const scroll=(event:Event)=>{if(!box.current?.contains(event.target as Node))away();};
  document.addEventListener("scroll",scroll,true);window.addEventListener("resize",away);document.addEventListener("keydown",keys,true);
  return()=>{observer?.disconnect();document.removeEventListener("scroll",scroll,true);window.removeEventListener("resize",away);document.removeEventListener("keydown",keys,true);};
 },[open]);
 const host=typeof document==="undefined"?null:document.querySelector(".board-updates-backdrop")??document.body;
 return <><button ref={trigger} type="button" className={className} aria-label={label} aria-describedby={open?id:undefined} onPointerEnter={event=>{if(event.pointerType!=="touch")show();}} onPointerLeave={event=>{if(event.pointerType!=="touch")hide();}} onFocus={show} onBlur={hide} onClick={show}>{children}</button>
  {open&&host&&createPortal(<div ref={box} id={id} role="tooltip" className={"bu-note"+(place?.below?" is-below":"")} data-aps-dark-skip="" onPointerEnter={()=>clearTimeout(timer.current)} onPointerLeave={hide}
   style={{left:place?.left??0,top:place?.top??0,visibility:place?"visible":"hidden",["--bu-arrow" as string]:(place?.arrow??0)+"px"}}>{note}</div>,host)}</>;
}

const DEVICES={desktop:[Monitor,"on a computer"],mobile:[Smartphone,"on a phone"],tablet:[Tablet,"on a tablet"]} as const;
/** The eye: how many people saw an update and, on hover, who they are and on what. */
export function BoardSeenBy({count,load,current}:{count:number;load?:()=>Promise<SeenBy>;current:()=>boolean}){
 const [seen,setSeen]=useState<SeenBy|null>(null),[failed,setFailed]=useState(false),reading=useRef(false),loadedFor=useRef(-1);
 const label="Seen by "+count+(count===1?" person":" people");
 const inside=<><Eye size={16} aria-hidden="true"/> <span>{count}</span></>;
 if(!load)return <span className="bu-seen" title={label}>{inside}<span className="bu-sr"> people have seen this update</span></span>;
 function read(){
  if(!count||reading.current||loadedFor.current===count||!current())return;
  reading.current=true;setFailed(false);
  void load!().then(next=>{if(current()){setSeen(next);loadedFor.current=count;}}).catch(()=>{if(current())setFailed(true);}).finally(()=>{reading.current=false;});
 }
 return <HoverNote label={label} className="bu-seen" onOpen={read} note={!count?"No one has seen this yet":failed&&!seen?"The list could not be loaded. Try again.":!seen?"Loading…"
  :<ul className="bu-note-people">{seen.people.map(person=>{const [Icon,where]=person.device?DEVICES[person.device]:[null,""] as const;
   return <li key={person.id} title={exactTime(person.seenAt)+(where?" "+where:"")}><BoardAvatar id={person.id} name={person.name} path={person.avatarPath} size="small"/><span>{person.name}</span>{Icon&&<><Icon size={16} aria-hidden="true"/><span className="bu-sr">{where}</span></>}</li>;})}
   {seen.total>seen.people.length&&<li>and {seen.total-seen.people.length} more</li>}</ul>}>{inside}</HoverNote>;
}
export type EditedMark={at:string;name:string};
export function BoardEditedMark({edited}:{edited?:EditedMark|null}){
 if(!edited)return null;
 const text=exactTime(edited.at)+" by "+edited.name;
 return <HoverNote label={"Edited, "+text} className="bu-edited" note={<span className="bu-note-text">{text}</span>}>Edited</HoverNote>;
}
