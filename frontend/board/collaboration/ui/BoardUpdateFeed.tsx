import {useEffect,useMemo,useRef,useState} from "react";
import {Bell,BellOff,Bookmark,Check,CheckCheck,Clock,MessageCircle,MoreHorizontal,RefreshCw,Settings2,Undo2,X} from "lucide-react";
import {BoardScheduleList,type ScheduleCallbacks} from "./BoardUpdateSchedule";
import {BoardUpdateRichContent} from "./BoardUpdateRichContent";
import {BoardUpdateAttachmentList,type SignedUpdateAttachment} from "./BoardUpdateAttachments";
import {resolveSignedImage} from "./BoardInlineImageDisplay";
import {BoardUpdateSocial,type SocialCallbacks,type SocialSummary} from "./BoardUpdateSocial";
import {MentionLabels,type MentionPerson} from "./BoardUpdateMentions";
import type {BoardUpdatesProps,UpdateEntry} from "./BoardUpdatesDrawer";
export type FeedFilter="all"|"subscribed"|"unread"|"mentioned"|"bookmarked";
export type FeedEntry={id:string;boardId:string;itemId:string;boardName:string;itemTitle:string;body:string;authorId:string;authorName:string;authorNames?:Record<string,string>;createdAt:string;read:boolean;mentioned:boolean;bookmarked:boolean;canPost?:boolean;itemSubscription?:boolean;richContent?:UpdateEntry["richContent"];attachments?:SignedUpdateAttachment[];social?:SocialSummary;mentions?:MentionPerson[]};
type BoardPreference={id:string;name:string;subscribed:boolean;unreadCount:string};
type FeedPage={items:FeedEntry[];hasMore:boolean;interactive?:boolean;boards?:BoardPreference[];unreadCount?:string;filterUnreadCount?:string;cutoffAt?:string;cutoffId?:string};
type CardActions={social:SocialCallbacks;download:(file:SignedUpdateAttachment)=>Promise<void>;preview:(file:SignedUpdateAttachment)=>Promise<Blob>};
export type FeedProps={
 current:()=>boolean;close:()=>void;open:(board:string,item:string,id:string)=>void;
 load:(filter:FeedFilter,before?:FeedEntry,boardId?:string|null)=>Promise<FeedPage>;
 mark:(row:FeedEntry,read:boolean)=>Promise<boolean>;schedules:ScheduleCallbacks;
 actorId?:string;actions?:(row:FeedEntry)=>CardActions;loadRichEditor?:BoardUpdatesProps["loadRichEditor"];
 subscribe?:(boardId:string,desired:boolean)=>Promise<boolean>;
 subscribeItem?:(row:FeedEntry,desired:boolean)=>Promise<boolean>;
 markAll?:(filter:FeedFilter,boardId:string|null,snapshot:FeedPage)=>Promise<string>;
};
const fmt=new Intl.DateTimeFormat("en-PH",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Manila"});
function compareTime(a:string,b:string){
 const millis=Date.parse(a)-Date.parse(b);
 if(millis!==0)return millis;
 // Date.parse truncates submillisecond precision from signed PostgreSQL timestamps.
 const fraction=(value:string)=>(value.match(/\.(\d+)(?:Z|[+-]\d{2}:?\d{2})$/)?.[1]??"").padEnd(6,"0").slice(0,6);
 return Number(fraction(a))-Number(fraction(b));
}
function newestFirst(a:FeedEntry,b:FeedEntry){return compareTime(b.createdAt,a.createdAt)||(BigInt(a.id)===BigInt(b.id)?0:BigInt(a.id)<BigInt(b.id)?1:-1);}
const choices:[FeedFilter|"scheduled",string][]=[["all","All updates"],["subscribed","Subscribed"],["unread","Unread"],["mentioned","Mentioned"],["bookmarked","Bookmarked"],["scheduled","Scheduled & reminders"]];
function FeedCard({row,props,busy,mark,summarize,follow}:{row:FeedEntry;props:FeedProps;busy:boolean;mark:(row:FeedEntry,read:boolean)=>void;follow:(row:FeedEntry,desired:boolean)=>void;summarize:(id:string,summary:SocialSummary,fields:"reaction"|"reply")=>void}){
 // Stable callbacks preserve the rich reply editor when another card changes.
 const actions=useMemo(()=>props.actions?.(row),[props.actions,row.id,row.boardId,row.itemId,row.canPost]);
 return <li className="bu-card bu-workspace-feed-card" data-feed-update={row.id}>
  <div className="bu-card-header"><span className="bu-avatar" aria-hidden="true">{row.authorName.split(/\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase()}</span><div><strong>{row.authorName}</strong><time>{fmt.format(new Date(row.createdAt))}</time></div>{row.bookmarked&&<Bookmark size={16} aria-label="Bookmarked"/>}</div>
  <button className="bu-feed-location" type="button" onClick={()=>props.open(row.boardId,row.itemId,row.id)}>{row.boardName} / {row.itemTitle}</button>
  {row.richContent?<BoardUpdateRichContent document={row.richContent.document} body={row.body} resolveImage={key=>resolveSignedImage(row.attachments,key,actions?.preview)}/>:<p className="bu-body">{row.body}</p>}
  <MentionLabels people={row.mentions}/>
  {!!row.attachments?.length&&actions&&<BoardUpdateAttachmentList files={row.attachments} onDownload={actions.download}/>}
  {row.social&&actions&&props.actorId&&props.loadRichEditor&&<BoardUpdateSocial id={row.id} summary={row.social} callbacks={actions.social} scheduling={props.schedules} boardId={row.boardId} itemId={row.itemId} canPost={row.canPost===true} authorNames={{...row.authorNames,[row.authorId]:row.authorName}} actorId={props.actorId} current={props.current} onSummary={(summary,fields)=>summarize(row.id,summary,fields)} loadRichEditor={props.loadRichEditor} downloadAttachment={actions.download}/>}
  <div className="bu-feed-actions"><button className="bu-secondary" type="button" onClick={()=>props.open(row.boardId,row.itemId,row.id)}><MessageCircle size={16}/> Open update</button>{typeof row.itemSubscription==="boolean"&&props.subscribeItem&&<button className="bu-secondary" type="button" aria-pressed={row.itemSubscription} disabled={busy} onClick={()=>follow(row,!row.itemSubscription)}>{row.itemSubscription?<BellOff size={16}/>:<Bell size={16}/>} {row.itemSubscription?"Unfollow item":"Follow item"}</button>}<button type="button" className="bu-secondary" disabled={busy} onClick={()=>mark(row,!row.read)}><Check size={16}/> {row.read?"Mark unread":"Mark read"}</button></div>
 </li>;
}
export function BoardUpdateFeed(props:FeedProps){
 const [tab,setTab]=useState<FeedFilter|"scheduled">("all"),[rows,setRows]=useState<FeedEntry[]>([]),[hasMore,setHasMore]=useState(false),[boardId,setBoardId]=useState<string|null>(null);
 const [snapshot,setSnapshot]=useState<FeedPage|null>(null),[settings,setSettings]=useState(false);
 const [loading,setLoading]=useState(true),[error,setError]=useState(""),[attempt,setAttempt]=useState(0),[busy,setBusy]=useState(false);
 const [undo,setUndo]=useState<FeedEntry|null>(null),[notice,setNotice]=useState("");
 const generation=useRef(0),inFlight=useRef(false),mounted=useRef(true),close=useRef<HTMLButtonElement>(null);
 const pageCursor=useRef<FeedEntry|undefined>(undefined);
 const [boardMenu,setBoardMenu]=useState<string|null>(null);
 useEffect(()=>{mounted.current=true;close.current?.focus();return()=>{mounted.current=false;};},[]);
 useEffect(()=>{
  const serial=++generation.current;setRows([]);setHasMore(false);pageCursor.current=undefined;setError("");setUndo(null);setNotice("");setBoardMenu(null);
  if(tab==="scheduled"){setLoading(false);return;}
  setLoading(true);void props.load(tab,undefined,boardId).then(page=>{if(props.current()&&serial===generation.current){setRows(page.items);pageCursor.current=page.items.at(-1);setHasMore(page.hasMore);setSnapshot(page);}})
   .catch(()=>{if(props.current()&&serial===generation.current)setError("Update Feed could not be loaded.");})
   .finally(()=>{if(props.current()&&serial===generation.current)setLoading(false);});
 },[tab,attempt,boardId,props]);
 function summarize(id:string,summary:SocialSummary,fields:"reaction"|"reply"){
  setRows(previous=>previous.map(row=>row.id===id&&row.social?{...row,social:fields==="reply"?{...row.social,replyCount:summary.replyCount,seenCount:summary.seenCount,seenByMe:summary.seenByMe}:{...row.social,reactions:summary.reactions,myReaction:summary.myReaction}}:row));
 }
 async function more(){
  if(tab==="scheduled"||!hasMore||inFlight.current||!pageCursor.current)return;
  const serial=generation.current;inFlight.current=true;setBusy(true);setError("");
  try{const page=await props.load(tab,pageCursor.current,boardId);if(!props.current()||serial!==generation.current)return;
   if(page.items.some(row=>rows.some(existing=>existing.id===row.id)))throw Error("Overlapping page.");
   setRows(previous=>[...previous,...page.items]);pageCursor.current=page.items.at(-1)??pageCursor.current;setHasMore(page.hasMore);setSnapshot(page);
  }catch{if(mounted.current&&props.current())setError("Earlier updates could not be loaded. Retry.");}
  finally{inFlight.current=false;if(mounted.current&&props.current())setBusy(false);}
 }
 async function refreshCounts(serial:number){
  if(tab==="scheduled"||!snapshot?.interactive)return;
  try{const page=await props.load(tab,undefined,boardId);if(props.current()&&serial===generation.current)setSnapshot(page);}
  catch{if(props.current()&&serial===generation.current){setSnapshot(previous=>previous?{...previous,unreadCount:undefined,filterUnreadCount:undefined}:null);setError("Read status saved; unread counts could not be refreshed.");}}
 }
 async function mark(row:FeedEntry,read:boolean){
  if(inFlight.current||!props.current())return;
  const serial=generation.current;inFlight.current=true;setBusy(true);setError("");
  try{const confirmed=await props.mark(row,read);if(!props.current()||serial!==generation.current)return;
   if(confirmed){setUndo(row);if(tab==="unread")setRows(previous=>previous.filter(x=>x.id!==row.id));else setRows(previous=>previous.map(x=>x.id===row.id?{...x,read:true}:x));}
   else{
    setRows(previous=>tab==="unread"&&!previous.some(x=>x.id===row.id)?[{...row,read:false},...previous].sort(newestFirst):previous.map(x=>x.id===row.id?{...x,read:false}:x));
    setUndo(previous=>previous?.id===row.id?null:previous);
   }
   await refreshCounts(serial);
  }catch{if(mounted.current&&props.current())setError("Read status not confirmed. Retry.");}
  finally{inFlight.current=false;if(mounted.current&&props.current())setBusy(false);}
 }
 async function markAll(targetBoard?:BoardPreference){
  if(tab==="scheduled"||!snapshot?.interactive||!props.markAll||inFlight.current||!props.current())return;
  const serial=generation.current;inFlight.current=true;setBusy(true);setError("");
  try{
   const marked=await props.markAll(targetBoard?"all":tab,targetBoard?.id??boardId,snapshot);if(!props.current()||serial!==generation.current)return;setNotice(marked+" updates marked as read.");
   // Do not discard a mounted reply draft. Only change confirmed read state for
   // rows within the snapshot cutoff; a fresh projection supplies exact counts.
   const max=BigInt(snapshot.cutoffId??"0");
   const older=(row:FeedEntry)=>(!targetBoard||row.boardId===targetBoard.id)&&compareTime(row.createdAt,snapshot.cutoffAt??"")<=0&&BigInt(row.id)<=max;
   setRows(previous=>tab==="unread"?previous.filter(row=>!older(row)):previous.map(row=>older(row)?{...row,read:true}:row));
   setUndo(null);setBoardMenu(null);await refreshCounts(serial);
  }catch{if(mounted.current&&props.current())setError("Mark all as read was not confirmed. Retry.");}
  finally{inFlight.current=false;if(mounted.current&&props.current())setBusy(false);}
 }
 async function subscribe(board:BoardPreference){
  if(!props.subscribe||inFlight.current||!props.current())return;
  inFlight.current=true;setBusy(true);setError("");
  try{await props.subscribe(board.id,!board.subscribed);if(props.current())setAttempt(n=>n+1);}
  catch{if(props.current())setError("Subscription change not confirmed. Retry.");}
  finally{inFlight.current=false;if(mounted.current&&props.current())setBusy(false);}
 }
 async function follow(row:FeedEntry,desired:boolean){
  if(!props.subscribeItem||inFlight.current||!props.current())return;
  const serial=generation.current;inFlight.current=true;setBusy(true);setError("");
  try{
   const confirmed=await props.subscribeItem(row,desired);if(!props.current()||serial!==generation.current)return;
   setRows(previous=>previous.filter(entry=>tab!=="subscribed"||confirmed||entry.itemId!==row.itemId).map(entry=>entry.itemId===row.itemId?{...entry,itemSubscription:confirmed}:entry));
   await refreshCounts(serial);setNotice(confirmed?"Item followed.":"Item unfollowed.");
  }catch{if(props.current())setError("Item subscription not confirmed. Retry.");}
  finally{inFlight.current=false;if(mounted.current&&props.current())setBusy(false);}
 }
 const interactive=snapshot?.interactive===true;
 return <>
  <header className="bu-header"><button ref={close} type="button" className="bu-icon" aria-label="Close Update Feed" onClick={props.close}><X size={20}/></button><h2 id="board-update-feed-title">Update Feed</h2>{interactive&&snapshot.unreadCount!==undefined&&<span className="bu-feed-badge" aria-live="polite" aria-label={snapshot.unreadCount+" unread updates"}>{snapshot.unreadCount}</span>}<button className="bu-icon" type="button" aria-label="Refresh Update Feed" disabled={busy} onClick={()=>setAttempt(n=>n+1)}><RefreshCw size={18}/></button></header>
  <nav className="bu-feed-tabs" aria-label="Update Feed filters">{choices.filter(([id])=>id!=="subscribed"||interactive).map(([id,label])=><button className="bu-secondary" type="button" key={id} aria-pressed={tab===id} disabled={busy} onClick={()=>setTab(id)}>{id==="scheduled"&&<Clock size={16}/>} {label}</button>)}</nav>
  {interactive&&tab!=="scheduled"&&<div className="bu-feed-controls"><label>Board <select aria-label="Filter by Board" value={boardId??""} disabled={busy||loading} onChange={event=>setBoardId(event.target.value||null)}><option value="">All accessible Boards</option>{snapshot.boards?.map(board=><option value={board.id} key={board.id}>{board.name} ({board.unreadCount})</option>)}</select></label><button type="button" className="bu-secondary" aria-expanded={settings} disabled={busy} onClick={()=>{setSettings(v=>!v);setBoardMenu(null);}}><Settings2 size={16}/> Feed settings</button><button type="button" className="bu-secondary" disabled={busy||loading||!snapshot.filterUnreadCount||snapshot.filterUnreadCount==="0"} onClick={()=>void markAll()}><CheckCheck size={16}/> Mark all as read</button></div>}
  {interactive&&settings&&tab!=="scheduled"&&<section className="bu-feed-settings" aria-label="Board subscriptions"><p>Follow Boards in your personal feed. Access stays unchanged.</p>{snapshot.boards?.map(board=><div className="bu-feed-board-row" key={board.id}><label><input type="checkbox" checked={board.subscribed} disabled={busy||loading} onChange={()=>void subscribe(board)}/><span>{board.name}</span></label><button type="button" className="bu-icon" aria-label={"Board actions for "+board.name} aria-expanded={boardMenu===board.id} disabled={busy||loading} onClick={()=>setBoardMenu(previous=>previous===board.id?null:board.id)}><MoreHorizontal size={18}/></button>{boardMenu===board.id&&<div className="bu-feed-board-actions"><button type="button" className="bu-secondary" disabled={busy||loading||!props.markAll||board.unreadCount==="0"||snapshot.unreadCount===undefined} onClick={()=>void markAll(board)}><CheckCheck size={16}/> Mark all as read<span className="bu-feed-sr-only"> for {board.name}</span></button></div>}</div>)}</section>}
  <div className="bu-scroll">
   {tab==="scheduled"?<BoardScheduleList callbacks={props.schedules} openUpdate={props.open} refreshKey={attempt}/>:loading?<div className="bu-state" role="status">Loading signed Update Feed…</div>:<>
    {error&&<div role="status" className="bu-state">{error}<button type="button" className="bu-secondary" onClick={()=>setAttempt(n=>n+1)}>Retry</button></div>}
    {notice&&<p role="status" className="bu-feedback">{notice}</p>}
    {undo&&<div className="bu-feed-undo" role="status">Update marked as read. <button type="button" className="bu-secondary" disabled={busy} aria-label="Undo last read" onClick={()=>void mark(undo,false)}><Undo2 size={16}/> Undo</button></div>}
    {!rows.length&&!error?<div className="bu-state bu-empty"><MessageCircle size={32}/><h3>No {tab==="all"?"":tab+" "}updates</h3><p>Updates from Boards you can access appear here.</p></div>:<ol className="bu-feed">{rows.map(row=><FeedCard key={row.id} row={row} props={props} busy={busy} mark={(entry,read)=>void mark(entry,read)} summarize={summarize} follow={(entry,desired)=>void follow(entry,desired)}/>)}</ol>}
    {hasMore&&<button className="bu-secondary" type="button" disabled={busy} onClick={()=>void more()}>{busy?"Loading…":"Load earlier updates"}</button>}
   </>}
  </div>
 </>;
}
