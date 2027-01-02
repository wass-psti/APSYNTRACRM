import {useEffect,useMemo,useRef,useState,type ReactNode} from "react";
import {AtSign,Bell,BellOff,Bookmark,Check,ChevronDown,ChevronRight,Ellipsis,EyeOff,MessageSquareText,Search,Settings,Timer,Users,X} from "lucide-react";
import {BoardScheduleList,type ScheduleCallbacks} from "./BoardUpdateSchedule";
import {BoardUpdateRichContent} from "./BoardUpdateRichContent";
import type {SignedUpdateAttachment} from "./BoardUpdateAttachments";
import {BoardAttachmentPreviews} from "./BoardAttachmentPreview";
import {InlineImageControls,resolveSignedImage} from "./BoardInlineImageDisplay";
import {BoardUpdateSocial,type SocialCallbacks,type SocialSummary} from "./BoardUpdateSocial";
import {MentionLabels,type MentionPerson} from "./BoardUpdateMentions";
import {AvatarContext,BoardAvatar,type AvatarLoader} from "./BoardAvatar";
import {BoardDialog,BoardReminderMenu,Foldable,UpdateTime,useDismiss} from "./BoardUpdateChrome";
import {inlineImageKeys,mentionTargets} from "./board-update-document";
import {BoardUpdateManagement,type ManagementAction,type ManagementOptions,type ManagementReceipt} from "./BoardUpdateManagement";
import type {MentionSource} from "./BoardUpdateMentionInput";
import type {BoardUpdatesProps,UpdateEntry} from "./BoardUpdatesDrawer";
export type FeedFilter="all"|"subscribed"|"unread"|"mentioned"|"bookmarked";
export type FeedEntry={id:string;boardId:string;itemId:string;boardName:string;itemTitle:string;body:string;authorId:string;authorName:string;authorNames?:Record<string,string>;createdAt:string;updatedAt?:string;read:boolean;mentioned:boolean;bookmarked:boolean;canPost?:boolean;itemSubscription?:boolean;richContent?:UpdateEntry["richContent"];attachments?:SignedUpdateAttachment[];social?:SocialSummary;mentions?:MentionPerson[]};
type BoardPreference={id:string;name:string;subscribed:boolean;unreadCount:string};
type FeedPage={items:FeedEntry[];hasMore:boolean;interactive?:boolean;boards?:BoardPreference[];unreadCount?:string;filterUnreadCount?:string;cutoffAt?:string;cutoffId?:string};
type CardActions={social:SocialCallbacks;download:(file:SignedUpdateAttachment)=>Promise<void>;preview:(file:SignedUpdateAttachment)=>Promise<Blob>;pdfAssetBase?:string};
export type FeedProps={
 /** Opens the board itself, from the board name on a card. */
 openBoard?:(board:string)=>void;link:(board:string,item:string,id:string)=>string;
 /** Edit, delete and bookmark through the same signed call as the item panel. */
 manage:(row:FeedEntry,action:ManagementAction,options?:ManagementOptions)=>Promise<ManagementReceipt>;
 loadMentions?:(row:FeedEntry)=>Promise<MentionSource>;
 /** Signed profile pictures: storage paths by person, and the loader. */
 loadAvatar?:AvatarLoader;avatarPaths?:()=>Promise<Record<string,string|null>>;
 current:()=>boolean;close:()=>void;open:(board:string,item:string,id:string)=>void;
 load:(filter:FeedFilter,before?:FeedEntry,boardId?:string|null)=>Promise<FeedPage>;
 mark:(row:FeedEntry,read:boolean)=>Promise<boolean>;schedules:ScheduleCallbacks;
 actorId?:string;actions?:(row:FeedEntry)=>CardActions;loadRichEditor?:BoardUpdatesProps["loadRichEditor"];
 subscribe?:(boardId:string,desired:boolean)=>Promise<boolean>;
 subscribeItem?:(row:FeedEntry,desired:boolean)=>Promise<boolean>;
 markAll?:(filter:FeedFilter,boardId:string|null,snapshot:FeedPage)=>Promise<string>;
};
function compareTime(a:string,b:string){
 const millis=Date.parse(a)-Date.parse(b);
 if(millis!==0)return millis;
 // Date.parse truncates submillisecond precision from signed PostgreSQL timestamps.
 const fraction=(value:string)=>(value.match(/\.(\d+)(?:Z|[+-]\d{2}:?\d{2})$/)?.[1]??"").padEnd(6,"0").slice(0,6);
 return Number(fraction(a))-Number(fraction(b));
}
function newestFirst(a:FeedEntry,b:FeedEntry){return compareTime(b.createdAt,a.createdAt)||(BigInt(a.id)===BigInt(b.id)?0:BigInt(a.id)<BigInt(b.id)?1:-1);}
type FeedTab="updates"|"mentioned"|"bookmarked"|"account"|"scheduled";
type Show="unread"|"both";
const TABS:[FeedTab,string,ReactNode][]=[["updates","All updates",null],["mentioned","I was mentioned",<AtSign size={16} aria-hidden="true"/>],["bookmarked","Bookmarked",<Bookmark size={16} aria-hidden="true"/>],
 ["account","All account",<Users size={16} aria-hidden="true"/>],["scheduled","Scheduled",<Timer size={16} aria-hidden="true"/>]];
const EMPTY_TEXT:Record<Exclude<FeedTab,"scheduled">,[string,string]>={
 updates:["No unread updates","You are up to date. Updates from the boards and items you follow appear here."],
 mentioned:["No unread mentions","Updates that mention you appear here."],
 bookmarked:["No bookmarked updates","Bookmark an update from its menu to find it here."],
 account:["No unread updates","Updates from every board you can open appear here."]};
/** The signed server filter that covers a tab. "All updates" is what the person follows. */
function serverFilter(tab:FeedTab,show:Show):FeedFilter{
 if(tab==="mentioned"||tab==="bookmarked")return tab;
 return show==="unread"?"unread":tab==="account"?"all":"subscribed";
}
const total=(boards:BoardPreference[])=>boards.reduce((sum,board)=>sum+BigInt(board.unreadCount),0n).toString();

function FeedCard({row,props,busy,mark,summarize,follow,say,managed}:{managed:(row:FeedEntry,result:ManagementReceipt,action:ManagementAction)=>void;row:FeedEntry;props:FeedProps;busy:boolean;mark:(row:FeedEntry,read:boolean)=>void;follow:(row:FeedEntry,desired:boolean)=>void;summarize:(id:string,summary:SocialSummary,fields:"reaction"|"reply")=>void;say:(message:string)=>void}){
 // Stable callbacks preserve the rich reply editor when another card changes.
 const actions=useMemo(()=>props.actions?.(row),[props.actions,row.id,row.boardId,row.itemId,row.canPost]);
 // Only the writer changes or deletes an update here; the server checks the same again.
 const own=!!props.actorId&&row.authorId===props.actorId&&!!row.updatedAt,canPost=row.canPost===true;
 const entry={...row,management:{pinned:false,bookmarked:row.bookmarked,canEdit:own,canDelete:own,canPin:false}};
 const open=()=>props.open(row.boardId,row.itemId,row.id);
 return <li className={"bu-card bu-workspace-feed-card"+(row.read?" is-read":"")} data-feed-update={row.id}>
  <button type="button" className="bu-feed-check" aria-label={row.read?"Mark unread":"Mark read"} title={row.read?"Mark as unread":"Mark as read"} aria-pressed={row.read} disabled={busy} onClick={()=>mark(row,!row.read)}><Check size={14} strokeWidth={2.4} aria-hidden="true"/></button>
  <div className="bu-card-header"><BoardAvatar id={row.authorId} name={row.authorName}/><div className="bu-card-by"><strong>{row.authorName}</strong><UpdateTime value={row.createdAt}/></div>
  </div>
  <nav className="bu-feed-path" aria-label="Where this update is">
   <button type="button" title={row.boardName} onClick={()=>props.openBoard?props.openBoard(row.boardId):open()}><BoardGlyph/><span>{row.boardName}</span></button><ChevronRight size={14} aria-hidden="true"/>
   <button type="button" className="bu-feed-location" title={row.itemTitle} onClick={open}><MessageSquareText size={14} aria-hidden="true"/><span>{row.itemTitle}</span></button></nav>
  <BoardUpdateManagement entry={entry} callbacks={{manage:(_entry,action,options)=>props.manage(row,action,options),link:()=>props.link(row.boardId,row.itemId,row.id)}} current={props.current} canEdit={canPost} locked={busy} loadRichEditor={props.loadRichEditor!}
   resolveImage={key=>resolveSignedImage(row.attachments,key,actions?.preview)} loadMentions={props.loadMentions?()=>props.loadMentions!(row):undefined} toast={say} onReceipt={(result,action)=>managed(row,result,action)}
   extra={<BoardReminderMenu callbacks={props.schedules} boardId={row.boardId} itemId={row.itemId} updateId={row.id} toast={say} changed={()=>{}}/>}
   feed={closeMenu=><>
    <button type="button" role="menuitem" onClick={()=>{closeMenu();open();}}><MessageSquareText size={16} aria-hidden="true"/>Open update</button>
    {typeof row.itemSubscription==="boolean"&&props.subscribeItem&&<button type="button" role="menuitem" disabled={busy} onClick={()=>{closeMenu();follow(row,!row.itemSubscription);}}>{row.itemSubscription?<BellOff size={16} aria-hidden="true"/>:<Bell size={16} aria-hidden="true"/>}{row.itemSubscription?"Unfollow item":"Follow item"}</button>}
   </>}>
   <Foldable>{row.richContent?<InlineImageControls.Provider value={true}><BoardUpdateRichContent document={row.richContent.document} body={row.body} resolveImage={key=>resolveSignedImage(row.attachments,key,actions?.preview)}/></InlineImageControls.Provider>:<p className="bu-body">{row.body}</p>}
   {!mentionTargets(row.richContent?.document).length&&<MentionLabels people={row.mentions}/>}
   {!!row.attachments?.length&&actions&&<BoardAttachmentPreviews files={row.attachments} inlineKeys={inlineImageKeys(row.richContent?.document)} source={{load:actions.preview,download:actions.download,pdfAssetBase:actions.pdfAssetBase}}/>}</Foldable>
  </BoardUpdateManagement>
  {row.social&&actions&&props.actorId&&props.loadRichEditor&&<BoardUpdateSocial id={row.id} summary={row.social} callbacks={actions.social} scheduling={props.schedules} boardId={row.boardId} itemId={row.itemId} canPost={row.canPost===true} authorNames={{...row.authorNames,[row.authorId]:row.authorName}} actorId={props.actorId} current={props.current} onSummary={(summary,fields)=>summarize(row.id,summary,fields)} loadRichEditor={props.loadRichEditor} downloadAttachment={actions.download}/>}
 </li>;
}
const BoardGlyph=()=><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg>;

function BoardRow({board,name,count,selected,choose,disabled,actions}:{board?:BoardPreference;name:string;count:string;selected:boolean;choose:()=>void;disabled:boolean;actions?:{markRead:()=>void;hide?:()=>void}}){
 const [menu,setMenu]=useState(false),holder=useDismiss(menu,()=>setMenu(false));
 return <div className={"bu-feed-row"+(selected?" is-selected":"")+(menu?" is-open":"")} ref={holder}>
  <button type="button" className="bu-feed-row-name" aria-pressed={selected} disabled={disabled} title={name} onClick={choose}><span>{name}</span>
   <small className={count==="0"?"is-zero":undefined} aria-label={count+" unread updates"}>{BigInt(count).toLocaleString("en-US").replace(/,/g,"")}</small></button>
  {board&&actions&&<><button type="button" className="bu-feed-row-more" aria-label={"Board actions for "+board.name} aria-haspopup="menu" aria-expanded={menu} disabled={disabled} onClick={()=>setMenu(!menu)}><Ellipsis size={16} aria-hidden="true"/></button>
   {menu&&<div className="bu-menu" role="menu" aria-label={"Actions for "+board.name} data-aps-dark-skip="">
    <button type="button" role="menuitem" disabled={disabled||count==="0"} onClick={()=>{setMenu(false);actions.markRead();}}><Check size={16} aria-hidden="true"/>Mark all as read</button>
    {actions.hide&&<button type="button" role="menuitem" disabled={disabled} onClick={()=>{setMenu(false);actions.hide!();}}><EyeOff size={16} aria-hidden="true"/>Hide board from feed</button>}</div>}</>}
 </div>;
}

function FeedSettings({boards,busy,change,close}:{boards:BoardPreference[];busy:boolean;change:(board:BoardPreference)=>void;close:()=>void}){
 const [query,setQuery]=useState(""),words=query.trim().toLocaleLowerCase();
 const shown=boards.filter(board=>board.name.toLocaleLowerCase().includes(words));
 return <BoardDialog title="Feed settings" close={close} wide>
  <p className="bu-dialog-note">Choose the boards whose updates appear in your feed. This does not change anyone's access.</p>
  <label className="bu-member-search"><Search size={16} aria-hidden="true"/><input data-autofocus="" type="search" aria-label="Search boards" placeholder="Search boards" value={query} maxLength={100} onChange={event=>setQuery(event.target.value)}/></label>
  <div className="bu-feed-settings">{shown.map(board=><label key={board.id}><input type="checkbox" checked={board.subscribed} disabled={busy} onChange={()=>change(board)}/><span>{board.name}</span></label>)}
   {!shown.length&&<p className="bu-member-empty">No board matches.</p>}</div>
 </BoardDialog>;
}

export function BoardUpdateFeed(props:FeedProps){
 const [tab,setTab]=useState<FeedTab>("updates"),[show,setShow]=useState<Show>("unread"),[showMenu,setShowMenu]=useState(false);
 const [rows,setRows]=useState<FeedEntry[]>([]),[hasMore,setHasMore]=useState(false),[boardId,setBoardId]=useState<string|null>(null);
 const [snapshot,setSnapshot]=useState<FeedPage|null>(null),[settings,setSettings]=useState(false),[about,setAbout]=useState(false),[allBoards,setAllBoards]=useState(false),[boardsOpen,setBoardsOpen]=useState(false);
 const [loading,setLoading]=useState(true),[error,setError]=useState(""),[attempt,setAttempt]=useState(0),[busy,setBusy]=useState(false);
 const [toast,setToast]=useState<{message:string;undo?:FeedEntry}|null>(null),[paths,setPaths]=useState<Record<string,string|null>>({});
 const generation=useRef(0),inFlight=useRef(false),mounted=useRef(true),closeButton=useRef<HTMLButtonElement>(null);
 const pageCursor=useRef<FeedEntry|undefined>(undefined),filter=serverFilter(tab,show);
 const showHolder=useDismiss(showMenu,()=>setShowMenu(false));
 useEffect(()=>{mounted.current=true;closeButton.current?.focus();
  void props.avatarPaths?.().then(found=>{if(mounted.current&&props.current())setPaths(found);}).catch(()=>{/* Initials stay. */});
  return()=>{mounted.current=false;};},[]);
 useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(null),toast.undo?10000:4000);return()=>clearTimeout(timer);},[toast]);
 const say=(message:string)=>setToast({message});
 const boards=snapshot?.boards??[];
 /** The signed filters cover one condition; the tab may need a second one. */
 function belongs(row:FeedEntry,known:BoardPreference[]){
  if(show==="unread"&&row.read)return false;
  return tab!=="updates"||(row.itemSubscription??known.find(board=>board.id===row.boardId)?.subscribed??true);
 }
 useEffect(()=>{
  const serial=++generation.current;setRows([]);setHasMore(false);pageCursor.current=undefined;setError("");
  if(tab==="scheduled"){setLoading(false);return;}
  setLoading(true);
  void read(undefined,()=>serial===generation.current).then(page=>{if(page){setRows(page.items);setHasMore(page.hasMore);setSnapshot(page.first);}})
   .catch(()=>{if(props.current()&&serial===generation.current)setError("The update feed could not be loaded.");})
   .finally(()=>{if(props.current()&&serial===generation.current)setLoading(false);});
 },[tab,show,attempt,boardId,props]);
 /** One page as the person sees it. Skips ahead only while a page has nothing to show. */
 async function read(before:FeedEntry|undefined,live:()=>boolean){
  let cursor=before,first:FeedPage|null=null;
  for(let turn=0;turn<6;turn++){
   const page=await props.load(filter,cursor,boardId);
   if(!props.current()||!live())return null;
   first??=page;cursor=page.items.at(-1)??cursor;pageCursor.current=cursor;
   const items=page.items.filter(row=>belongs(row,page.boards??[]));
   if(items.length||!page.hasMore)return {items,hasMore:page.hasMore,first};
  }
  return {items:[],hasMore:true,first:first!};
 }
 function summarize(id:string,summary:SocialSummary,fields:"reaction"|"reply"){
  setRows(previous=>previous.map(row=>row.id===id&&row.social?{...row,social:fields==="reply"?{...row.social,replyCount:summary.replyCount,seenCount:summary.seenCount,seenByMe:summary.seenByMe}:{...row.social,reactions:summary.reactions,myReaction:summary.myReaction}}:row));
 }
 async function run(work:(serial:number)=>Promise<void>,failed:string){
  if(inFlight.current||!props.current())return;
  const serial=generation.current;inFlight.current=true;setBusy(true);setError("");
  try{await work(serial);}catch{if(mounted.current&&props.current())setError(failed);}
  finally{inFlight.current=false;if(mounted.current&&props.current())setBusy(false);}
 }
 const live=(serial:number)=>props.current()&&serial===generation.current;
 const more=()=>run(async serial=>{
  if(!hasMore||!pageCursor.current)return;
  const page=await read(pageCursor.current,()=>live(serial));if(!page)return;
  if(page.items.some(row=>rows.some(existing=>existing.id===row.id)))throw Error("Overlapping page.");
  setRows(previous=>[...previous,...page.items]);setHasMore(page.hasMore);setSnapshot(page.first);
 },"Earlier updates could not be loaded. Retry.");
 async function refreshCounts(serial:number){
  if(tab==="scheduled"||!snapshot?.interactive)return;
  try{const page=await props.load(filter,undefined,boardId);if(live(serial))setSnapshot(page);}
  catch{if(live(serial))setError("Saved, but the unread counts could not be refreshed.");}
 }
 const mark=(row:FeedEntry,read:boolean)=>run(async serial=>{
  const confirmed=await props.mark(row,read);if(!live(serial))return;
  if(confirmed)setRows(previous=>show==="unread"?previous.filter(x=>x.id!==row.id):previous.map(x=>x.id===row.id?{...x,read:true}:x));
  else setRows(previous=>previous.some(x=>x.id===row.id)?previous.map(x=>x.id===row.id?{...x,read:false}:x):[{...row,read:false},...previous].sort(newestFirst));
  setToast(confirmed?{message:"Update marked as read",undo:row}:null);
  await refreshCounts(serial);
 },"Read status not confirmed. Retry.");
 /** The server confirmed an edit, a bookmark or a delete made from a card's menu. */
 function managed(row:FeedEntry,result:ManagementReceipt,action:ManagementAction){
  const gone="deleted" in result||action==="bookmark"&&tab==="bookmarked"&&result.management?.bookmarked===false;
  // An undo offered for this update would bring back a card that no longer exists.
  if("deleted" in result)setToast(previous=>previous?.undo?.id===row.id?null:previous);
  setRows(previous=>gone?previous.filter(x=>x.id!==row.id):previous.map(x=>{
   if(x.id!==row.id||"deleted" in result)return x;
   return action==="bookmark"?{...x,bookmarked:result.management?.bookmarked===true}
    :{...x,body:result.body,richContent:result.richContent,updatedAt:result.updatedAt,mentions:result.mentions,attachments:result.attachments};
  }));
  if(gone)void refreshCounts(generation.current);
 }
 const markAll=(target?:BoardPreference)=>run(async serial=>{
  if(!snapshot?.interactive||!props.markAll)return;
  const scope:FeedFilter=target?(tab==="account"?"all":"subscribed"):tab==="updates"?"subscribed":tab==="account"?"all":filter;
  const marked=await props.markAll(scope,target?.id??boardId,snapshot);if(!live(serial))return;
  // Only rows within the snapshot are known to be read. A mounted reply draft stays.
  const max=BigInt(snapshot.cutoffId??"0");
  const covered=(row:FeedEntry)=>(!target||row.boardId===target.id)&&compareTime(row.createdAt,snapshot.cutoffAt??"")<=0&&BigInt(row.id)<=max;
  setRows(previous=>show==="unread"?previous.filter(row=>!covered(row)):previous.map(row=>covered(row)?{...row,read:true}:row));
  say(marked==="1"?"1 update marked as read":marked+" updates marked as read");await refreshCounts(serial);
 },"Mark all as read was not confirmed. Retry.");
 const subscribe=(board:BoardPreference)=>run(async()=>{
  if(!props.subscribe)return;
  const subscribed=await props.subscribe(board.id,!board.subscribed);if(!props.current())return;
  setSnapshot(previous=>previous?{...previous,boards:previous.boards?.map(row=>row.id===board.id?{...row,subscribed}:row)}:previous);
  if(!subscribed&&boardId===board.id)setBoardId(null);
  say(subscribed?board.name+" is in your feed":board.name+" is hidden from your feed");setAttempt(n=>n+1);
 },"The change was not confirmed. Retry.");
 const follow=(row:FeedEntry,desired:boolean)=>run(async serial=>{
  if(!props.subscribeItem)return;
  const confirmed=await props.subscribeItem(row,desired);if(!live(serial))return;
  setRows(previous=>previous.filter(entry=>tab!=="updates"||confirmed||entry.itemId!==row.itemId).map(entry=>entry.itemId===row.itemId?{...entry,itemSubscription:confirmed}:entry));
  await refreshCounts(serial);say(confirmed?"You follow this item":"You no longer follow this item");
 },"Item subscription not confirmed. Retry.");

 const interactive=snapshot?.interactive===true;
 const inFeed=useMemo(()=>boards.filter(board=>tab==="account"||board.subscribed),[snapshot,tab]);
 const listed=useMemo(()=>inFeed.filter(board=>allBoards||board.unreadCount!=="0"||board.id===boardId)
  .sort((a,b)=>{const x=BigInt(a.unreadCount),y=BigInt(b.unreadCount);return x===y?a.name.localeCompare(b.name):x>y?-1:1;}),[inFeed,allBoards,boardId]);
 const unread=boardId?inFeed.find(board=>board.id===boardId)?.unreadCount??"0":total(inFeed);
 const canMarkAll=interactive&&(tab==="mentioned"||tab==="bookmarked"?snapshot?.filterUnreadCount!=="0":unread!=="0"||rows.some(row=>!row.read));
 const chosen=boards.find(board=>board.id===boardId);
 const choose=(id:string|null)=>{setBoardId(id);setBoardsOpen(false);};
 const everything=tab==="account"?"All boards":"All boards in my feed";
 return <AvatarContext.Provider value={{load:props.loadAvatar,paths}}>
  <button ref={closeButton} type="button" className="bu-icon bu-feed-close" aria-label="Close Update Feed" title="Close" onClick={props.close}><X size={20} aria-hidden="true"/></button>
  <div className="bu-feed-layout">
   <aside className="bu-feed-side" aria-label="Boards in the feed">
    <h2 id="board-update-feed-title">Update feed</h2>
    <p className="bu-feed-about">What goes in my feed? <button type="button" aria-expanded={about} onClick={()=>setAbout(!about)}>{about?"See less":"See more"}</button></p>
    {about&&<p className="bu-feed-explain">Updates from boards you are a member of, items you created or are assigned to, and items you follow. Use Feed settings to choose boards, or the menu on an update to follow or unfollow its item.</p>}
    {interactive&&<><div className="bu-feed-side-head"><h3>Filter by Board</h3><button type="button" className="bu-feed-link" onClick={()=>setSettings(true)}><Settings size={16} aria-hidden="true"/>Feed settings</button></div>
     <button type="button" className="bu-feed-current" aria-expanded={boardsOpen} onClick={()=>setBoardsOpen(!boardsOpen)}><span>{chosen?.name??everything}</span><ChevronDown size={16} aria-hidden="true"/></button>
     <div className={"bu-feed-boards"+(boardsOpen?" is-open":"")} role="group" aria-label="Filter by Board">
      <BoardRow name={everything} count={total(inFeed)} selected={!boardId} disabled={busy} choose={()=>choose(null)}/>
      {listed.map(board=><BoardRow key={board.id} board={board} name={board.name} count={board.unreadCount} selected={boardId===board.id} disabled={busy} choose={()=>choose(board.id)}
       actions={{markRead:()=>void markAll(board),hide:board.subscribed&&props.subscribe?()=>void subscribe(board):undefined}}/>)}
      {(allBoards||listed.length<inFeed.length)&&<button type="button" className="bu-feed-all" onClick={()=>setAllBoards(!allBoards)}>{allBoards?"Show boards with unread updates":"Show all "+inFeed.length+" boards"}</button>}
     </div></>}
   </aside>
   <div className="bu-feed-main">
    <nav className="bu-feed-tabs" aria-label="Update feed views">{TABS.map(([key,label,icon])=><button type="button" key={key} aria-pressed={tab===key} disabled={busy} onClick={()=>setTab(key)}>{icon}{label}</button>)}</nav>
    <div className="bu-scroll">
     <div className="bu-feed-column">
     {tab==="scheduled"?<BoardScheduleList callbacks={props.schedules} openUpdate={props.open} refreshKey={attempt}/>:<>
      <div className="bu-feed-bar">
       <div className="bu-feed-show" ref={showHolder}><button type="button" aria-haspopup="menu" aria-expanded={showMenu} disabled={busy} onClick={()=>setShowMenu(!showMenu)}><b>Show</b> {show==="unread"?"Unread updates":"Read and Unread updates"}<ChevronDown size={16} aria-hidden="true"/></button>
        {showMenu&&<div className="bu-menu" role="menu" aria-label="Show" data-aps-dark-skip="">{([["both","Read and Unread updates"],["unread","Unread updates"]] as [Show,string][]).map(([key,label])=>
         <button type="button" role="menuitemradio" key={key} aria-checked={show===key} onClick={()=>{setShowMenu(false);setShow(key);}}>{label}</button>)}</div>}</div>
       <button type="button" className="bu-feed-link" disabled={busy||loading||!canMarkAll} onClick={()=>void markAll()}><Check size={16} aria-hidden="true"/>Mark all as read</button>
      </div>
      {error&&<div role="status" className="bu-state">{error} <button type="button" className="bu-secondary" onClick={()=>setAttempt(n=>n+1)}>Retry</button></div>}
      {loading?<div className="bu-loading" role="status" aria-live="polite"><span className="bu-sr">Loading updates</span>{[0,1].map(n=><div className="bu-skeleton-card" key={n} aria-hidden="true"><i/><b/><b/><b/></div>)}</div>
      :!rows.length&&!error&&!hasMore?<div className="bu-state bu-empty"><h3>{show==="both"?"No updates yet":EMPTY_TEXT[tab][0]}</h3><p>{EMPTY_TEXT[tab][1]}</p>{show==="unread"&&<button type="button" className="bu-secondary" onClick={()=>setShow("both")}>Show read updates</button>}</div>
      :<ol className="bu-feed">{rows.map(row=><FeedCard key={row.id} row={row} props={props} busy={busy} mark={(entry,read)=>void mark(entry,read)} summarize={summarize} follow={(entry,desired)=>void follow(entry,desired)} say={say} managed={managed}/>)}</ol>}
      {hasMore&&!loading&&<button className="bu-secondary bu-feed-earlier" type="button" disabled={busy} onClick={()=>void more()}>{busy?"Loading…":"Load earlier updates"}</button>}
     </>}
     </div>
    </div>
   </div>
  </div>
  {settings&&<FeedSettings boards={boards} busy={busy} change={board=>void subscribe(board)} close={()=>setSettings(false)}/>}
  {toast&&<div className="bu-feed-toast" role="status" data-aps-dark-skip="">{toast.message}{toast.undo&&<button type="button" aria-label="Undo last read" disabled={busy} onClick={()=>{const row=toast.undo!;setToast(null);void mark(row,false);}}>Undo</button>}</div>}
 </AvatarContext.Provider>;
}
