import {useEffect,useRef,useState} from "react";
import {Bookmark,Check,Clock,MessageCircle,RefreshCw,X} from "lucide-react";
import {BoardScheduleList,type ScheduleCallbacks} from "./BoardUpdateSchedule";
export type FeedFilter="all"|"unread"|"mentioned"|"bookmarked";
export type FeedEntry={id:string;boardId:string;itemId:string;boardName:string;itemTitle:string;body:string;authorId:string;authorName:string;createdAt:string;read:boolean;mentioned:boolean;bookmarked:boolean};
export type FeedProps={
 current:()=>boolean;close:()=>void;open:(board:string,item:string,id:string)=>void;
 load:(filter:FeedFilter,before?:FeedEntry)=>Promise<{items:FeedEntry[];hasMore:boolean}>;
 mark:(row:FeedEntry,read:boolean)=>Promise<boolean>;schedules:ScheduleCallbacks;
};
const fmt=new Intl.DateTimeFormat("en-PH",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Manila"});
const choices:[FeedFilter|"scheduled",string][]=[["all","All updates"],["unread","Unread"],["mentioned","Mentioned"],["bookmarked","Bookmarked"],["scheduled","Scheduled & reminders"]];
export function BoardUpdateFeed(props:FeedProps){
 const [tab,setTab]=useState<FeedFilter|"scheduled">("all"),[rows,setRows]=useState<FeedEntry[]>([]),[hasMore,setHasMore]=useState(false);
 const [loading,setLoading]=useState(true),[error,setError]=useState(""),[attempt,setAttempt]=useState(0),[busy,setBusy]=useState(false);
 const [undo,setUndo]=useState<FeedEntry|null>(null);
 const generation=useRef(0),inFlight=useRef(false),mounted=useRef(true),close=useRef<HTMLButtonElement>(null);
 useEffect(()=>{mounted.current=true;close.current?.focus();return()=>{mounted.current=false;};},[]);
 useEffect(()=>{
  const serial=++generation.current;setRows([]);setHasMore(false);setError("");setUndo(null);
  if(tab==="scheduled"){setLoading(false);return;}
  setLoading(true);void props.load(tab).then(page=>{if(props.current()&&serial===generation.current){setRows(page.items);setHasMore(page.hasMore);}})
   .catch(()=>{if(props.current()&&serial===generation.current)setError("Update Feed could not be loaded.");})
   .finally(()=>{if(props.current()&&serial===generation.current)setLoading(false);});
 },[tab,attempt,props]);
 async function more(){
  if(tab==="scheduled"||!hasMore||inFlight.current||!rows.length)return;
  const serial=generation.current;inFlight.current=true;setBusy(true);setError("");
  try{const page=await props.load(tab,rows.at(-1));if(!props.current()||serial!==generation.current)return;
   if(page.items.some(row=>rows.some(existing=>existing.id===row.id)))throw Error("Overlapping page.");
   setRows(previous=>[...previous,...page.items]);setHasMore(page.hasMore);
  }catch{if(mounted.current&&props.current())setError("Earlier updates could not be loaded. Retry.");}
  finally{inFlight.current=false;if(mounted.current&&props.current())setBusy(false);}
 }
 async function mark(row:FeedEntry,read:boolean){
  if(inFlight.current||!props.current())return;
  const serial=generation.current;inFlight.current=true;setBusy(true);setError("");
  try{const confirmed=await props.mark(row,read);if(!props.current()||serial!==generation.current)return;
   if(tab==="unread"&&confirmed){setRows(previous=>previous.filter(x=>x.id!==row.id));setUndo(row);}
   else if(tab==="unread"&&!confirmed){setRows(previous=>[{...row,read:false},...previous.filter(x=>x.id!==row.id)].sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)|| (BigInt(a.id)<BigInt(b.id)?1:-1)));setUndo(null);}
   else{setRows(previous=>previous.map(x=>x.id===row.id?{...x,read:confirmed}:x));setUndo(confirmed?row:null);}
  }catch{if(mounted.current&&props.current())setError("Read status not confirmed. Retry.");}
  finally{inFlight.current=false;if(mounted.current&&props.current())setBusy(false);}
 }
 return <>
  <header className="bu-header"><button ref={close} type="button" className="bu-icon" aria-label="Close Update Feed" onClick={props.close}><X size={20}/></button><h2 id="board-update-feed-title">Update Feed</h2><button className="bu-icon" type="button" aria-label="Refresh Update Feed" disabled={busy} onClick={()=>setAttempt(n=>n+1)}><RefreshCw size={18}/></button></header>
  <nav className="bu-feed-tabs" aria-label="Update Feed filters">{choices.map(([id,label])=><button className="bu-secondary" type="button" key={id} aria-pressed={tab===id} disabled={busy} onClick={()=>setTab(id)}>{id==="scheduled"&&<Clock size={16}/>} {label}</button>)}</nav>
  <div className="bu-scroll">
   {tab==="scheduled"?<BoardScheduleList callbacks={props.schedules} openUpdate={props.open} refreshKey={attempt}/>:loading?<div className="bu-state" role="status">Loading signed Update Feed…</div>:<>
    {error&&<div role="status" className="bu-state">{error}<button type="button" className="bu-secondary" onClick={()=>setAttempt(n=>n+1)}>Retry</button></div>}
    {undo&&<div className="bu-feed-undo" role="status">Update marked as read. <button type="button" className="bu-secondary" disabled={busy} onClick={()=>void mark(undo,false)}>Undo</button></div>}
    {!rows.length&&!error?<div className="bu-state bu-empty"><MessageCircle size={32}/><h3>No {tab==="all"?"":tab+" "}updates</h3><p>Updates from Boards you can access appear here.</p></div>:<ol className="bu-feed">{rows.map(row=><li className="bu-card bu-workspace-feed-card" key={row.id}>
      <div className="bu-card-header"><span className="bu-avatar" aria-hidden="true">{row.authorName.split(/\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase()}</span><div><strong>{row.authorName}</strong><time>{fmt.format(new Date(row.createdAt))}</time></div>{row.bookmarked&&<Bookmark size={16} aria-label="Bookmarked"/>}</div>
      <button className="bu-feed-location" type="button" onClick={()=>props.open(row.boardId,row.itemId,row.id)}>{row.boardName} / {row.itemTitle}</button>
      <p className="bu-body">{row.body}</p>
      <div className="bu-feed-actions"><button className="bu-secondary" type="button" onClick={()=>props.open(row.boardId,row.itemId,row.id)}><MessageCircle size={16}/> Open update</button><button type="button" className="bu-secondary" disabled={busy} onClick={()=>void mark(row,!row.read)}><Check size={16}/> {row.read?"Mark unread":"Mark read"}</button></div>
    </li>)}</ol>}
    {hasMore&&<button className="bu-secondary" type="button" disabled={busy} onClick={()=>void more()}>{busy?"Loading…":"Load earlier updates"}</button>}
   </>}
  </div>
 </>;
}
