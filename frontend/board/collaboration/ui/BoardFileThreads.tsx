import {useCallback,useEffect,useRef,useState} from "react";
import {Check,Link2,MoreHorizontal,Pencil,Reply,ThumbsUp,Trash2} from "lucide-react";
import {BoardAvatar} from "./BoardAvatar";
import {BoardAttachmentPreviews} from "./BoardAttachmentPreview";
import type {FileComment,FileCommentsSnapshot,FileCommentsCallbacks} from "./BoardFileComments";
import {BoardFileComposer,type FileComposerTools,type FileDraft} from "./BoardFileComposer";
import type {MentionSource} from "./BoardUpdateMentionInput";
import {MentionLabels} from "./BoardUpdateMentions";
import {BoardUpdateRichContent} from "./BoardUpdateRichContent";
import type {SelectedUpdateFile,SignedUpdateAttachment} from "./BoardUpdateAttachments";
import {mentionTargets,type BoardUpdateNode} from "./board-update-document";
import {exactTime} from "./BoardUpdateHover";

export type FilePoint={x:number;y:number;pageNumber?:number};
type Action="post"|"reply"|"edit"|"delete"|"like"|"resolve";
type Command={type:Action;data:Record<string,unknown>;request:string;selected?:SelectedUpdateFile[];done?:()=>void};
export type FileThreadCallbacks=Pick<FileCommentsCallbacks,"load"|"mutate"|"cleanup"|"link">&{previewAttachment?:(file:SignedUpdateAttachment)=>Promise<Blob>;download:(file:SignedUpdateAttachment)=>Promise<void>};

/** Comments of the open version. A change that was not confirmed is sent again as the same request. */
export function useFileThreads(fileId:string,callbacks:FileThreadCallbacks|null,current:()=>boolean){
 const [snapshot,setSnapshot]=useState<FileCommentsSnapshot|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[retry,setRetry]=useState<Command|null>(null);
 const latest=useRef(callbacks);latest.current=callbacks;
 const alive=useRef(0),flight=useRef(false),live=useRef(current);live.current=current;
 const load=useCallback(async()=>{
  const ticket=alive.current;if(!latest.current)return;setError("");
  try{const next=await latest.current.load(fileId);if(alive.current===ticket&&live.current())setSnapshot(next);}
  catch{if(alive.current===ticket&&live.current())setError("Comments could not be loaded.");}
 },[fileId]);
 useEffect(()=>{alive.current++;setSnapshot(null);setRetry(null);setError("");flight.current=false;setBusy(false);if(callbacks)void load();return()=>{alive.current++;};},[fileId,!!callbacks]);
 async function run(command:Command){
  if(flight.current||!latest.current||!live.current())return;
  const ticket=alive.current;flight.current=true;setBusy(true);setError("");
  try{const next=await latest.current.mutate(fileId,command.request,command.type,command.data,true,command.selected);if(alive.current!==ticket)return;setSnapshot(next);setRetry(null);command.done?.();}
  catch{if(alive.current===ticket){setRetry(command);setError("This was not confirmed. Your text is kept; try again.");}}
  finally{if(alive.current===ticket){flight.current=false;setBusy(false);}}
 }
 const change=(type:Action,data:Record<string,unknown>,done?:()=>void,selected?:SelectedUpdateFile[])=>void run({type,data,request:crypto.randomUUID(),selected,done});
 const abandon=()=>{if(retry?.selected?.length)void latest.current?.cleanup?.(retry.request).catch(()=>{});setRetry(null);setError("");};
 const roots=(snapshot?.comments??[]).filter(row=>row.parentId===null);
 return {snapshot,roots,error,busy,retry,run,change,load,abandon};
}
export type FileThreads=ReturnType<typeof useFileThreads>;

export function BoardFileThreads({threads,tools,directory,canEdit,point,clearPoint,openKey,active,select,callbacks,avatarOf,pdfAssetBase,toast,onDirty}:{
 threads:FileThreads;tools:FileComposerTools;directory:MentionSource|null;canEdit:boolean;point:FilePoint|null;clearPoint:()=>void;openKey:number;active:string|null;select:(comment:FileComment)=>void;
 callbacks:FileThreadCallbacks;avatarOf:(id:string)=>string|null|undefined;pdfAssetBase?:string;toast:(message:string,error?:boolean)=>void;onDirty:(dirty:boolean)=>void;
}){
 const {snapshot,roots,error,busy,retry,run,change,load,abandon}=threads;
 const [round,setRound]=useState(0),[answered,setAnswered]=useState(0),[replyTo,setReplyTo]=useState<string|null>(null),[edit,setEdit]=useState<string|null>(null),[remove,setRemove]=useState<FileComment|null>(null),[menu,setMenu]=useState<string|null>(null);
 const holder=useRef<HTMLDivElement>(null),locked=busy||!!retry,may=canEdit&&snapshot?.canComment===true;
 useEffect(()=>{if(active)holder.current?.querySelector('[data-thread="'+active+'"]')?.scrollIntoView({block:"nearest",behavior:"smooth"});},[active]);
 useEffect(()=>{if(!menu)return;const away=(event:Event)=>{if(!(event.target as Element).closest?.(".fv-comment-menu"))setMenu(null);};document.addEventListener("pointerdown",away,true);return()=>document.removeEventListener("pointerdown",away,true);},[menu]);
 const latestKey=useRef(openKey);latestKey.current=openKey;
 // Unposted text in any of the boxes: a comment, a reply or an edit.
 const unsent=useRef(new Set<string>()),mark=(key:string)=>(value:boolean)=>{if(value)unsent.current.add(key);else unsent.current.delete(key);onDirty(unsent.current.size>0);};
 const pack=(draft:FileDraft)=>({body:draft.body,richContent:draft.richContent,mentions:draft.mentions});
 const post=(draft:FileDraft)=>change("post",{...pack(draft),x:point?.x??null,y:point?.y??null,...(point?.pageNumber?{pageNumber:point.pageNumber}:{})},()=>{setRound(n=>n+1);setAnswered(latestKey.current);clearPoint();},draft.selected);
 const plain=(row:FileComment):BoardUpdateNode=>row.richContent?.document??{type:"doc",content:row.body.split("\n").map(text=>({type:"paragraph",...(text?{content:[{type:"text",text}]}:{})}))};
 async function copy(row:FileComment){setMenu(null);try{await navigator.clipboard.writeText(callbacks.link!(row.updateId!));toast("Link copied");}catch{toast("The link could not be copied.",true);}}
 const entry=(row:FileComment,root:FileComment)=>{
  const mine=row.authorId===snapshot!.actorId,isRoot=row.parentId===null,options=(isRoot&&!!row.updateId&&!!callbacks.link)||mine&&may;
  return <div className={"fv-comment"+(isRoot?"":" is-reply")} key={row.id}>
   <header><span data-person-id={row.authorId} tabIndex={0} role="button" aria-label={"Contact card of "+row.authorName}><BoardAvatar id={row.authorId} name={row.authorName} path={avatarOf(row.authorId)} size="small"/></span><div><strong>{row.authorName}</strong><time dateTime={row.createdAt}>{exactTime(row.createdAt)}</time></div>
    {options&&<span className="fv-comment-menu"><button type="button" className="bu-icon" aria-label="Comment options" aria-haspopup="menu" aria-expanded={menu===row.id} onClick={()=>setMenu(menu===row.id?null:row.id)}><MoreHorizontal size={17} aria-hidden="true"/></button>
     {menu===row.id&&<div className="bu-menu" role="menu" data-aps-dark-skip="">
      {isRoot&&row.updateId&&callbacks.link&&<button type="button" role="menuitem" onClick={()=>void copy(row)}><Link2 size={16} aria-hidden="true"/>Copy link to comment</button>}
      {mine&&may&&<button type="button" role="menuitem" disabled={locked} onClick={()=>{setMenu(null);setEdit(row.id);}}><Pencil size={16} aria-hidden="true"/>Edit</button>}
      {mine&&may&&<button type="button" role="menuitem" className="bu-management-danger" disabled={locked} onClick={()=>{setMenu(null);setRemove(row);}}><Trash2 size={16} aria-hidden="true"/>Delete</button>}
     </div>}</span>}</header>
   {isRoot&&row.pin!==null&&<button type="button" className="fv-pin-link" onClick={()=>select(row)}><span className="fv-pin-number">{row.pin}</span>{row.pageNumber?"Page "+row.pageNumber:"Show on the picture"}</button>}
   {edit===row.id?<BoardFileComposer label="Edit comment" placeholder="" submitLabel="Save" initial={plain(row)} edit locked={locked} tools={tools} directory={directory} cancel={()=>setEdit(null)} onDirty={mark("edit")}
     submit={draft=>change("edit",{id:row.id,revision:row.revision,...(row.updatedAt?{updatedAt:row.updatedAt}:{}),body:draft.body,richContent:draft.richContent},()=>setEdit(null))}/>
    :<div className="fv-comment-body">{row.richContent?<BoardUpdateRichContent document={row.richContent.document} body={row.body}/>:<p>{row.body}</p>}{!mentionTargets(row.richContent?.document).length&&<MentionLabels people={row.mentions}/>}
     {!!row.attachments?.length&&<BoardAttachmentPreviews files={row.attachments} source={{load:callbacks.previewAttachment??(()=>Promise.reject(Error("Preview unavailable."))),download:callbacks.download,pdfAssetBase}}/>}</div>}
   {remove?.id===row.id?<div className="fv-confirm" role="alertdialog" aria-label="Delete comment"><p>{isRoot?"Delete this comment and its replies?":"Delete this reply?"}</p><button type="button" className="bu-secondary" onClick={()=>setRemove(null)}>Cancel</button><button type="button" className="fv-danger" disabled={locked} onClick={()=>change("delete",{id:row.id,revision:row.revision,...(row.updatedAt?{updatedAt:row.updatedAt}:{})},()=>setRemove(null))}>Delete</button></div>
    :<footer><button type="button" aria-pressed={row.liked} disabled={!may||locked} onClick={()=>change("like",{id:row.id,desired:!row.liked})}><ThumbsUp size={15} aria-hidden="true"/>{row.likes?row.likes:"Like"}</button>
     {isRoot&&<button type="button" disabled={!may||locked} onClick={()=>setReplyTo(root.id)}><Reply size={15} aria-hidden="true"/>Reply</button>}
     {isRoot&&<button type="button" aria-pressed={row.resolved} disabled={!may||locked} onClick={()=>change("resolve",{id:row.id,desired:!row.resolved})}><Check size={15} aria-hidden="true"/>{row.resolved?"Resolved":"Resolve"}</button>}</footer>}
  </div>;
 };
 return <div className="fv-threads" ref={holder}>
  {may&&<BoardFileComposer key={round} label="Comment" placeholder="Write an update and mention with @" submitLabel="Update" locked={locked} tools={tools} directory={directory} openKey={openKey-answered} submit={post} onDirty={mark("comment")}>
   {point&&<p className="fv-point-note"><span className="fv-pin-number">+</span>{point.pageNumber?"On page "+point.pageNumber:"On the picture"}<button type="button" disabled={locked} onClick={clearPoint}>Remove point</button></p>}</BoardFileComposer>}
  {error&&<p role="alert" className="bu-feedback">{error} {retry?<><button type="button" className="fv-text-button" disabled={busy} onClick={()=>void run(retry)}>Try again</button> <button type="button" className="fv-text-button" disabled={busy} onClick={abandon}>Discard</button></>:<button type="button" className="fv-text-button" onClick={()=>void load()}>Try again</button>}</p>}
  {!snapshot&&!error&&<p className="fv-note" role="status">Loading comments…</p>}
  {snapshot&&!roots.length&&<div className="fv-empty"><CommentsArt/><h4>No comments yet on this file</h4><p>{may?"Share progress, mention a teammate, or attach a file to get things moving.":"Comments from editors of this board appear here."}</p></div>}
  {roots.slice().reverse().map(root=>{const replies=snapshot!.comments.filter(row=>row.parentId===root.id);return <article key={root.id} data-thread={root.id} className={"fv-thread"+(active===root.id?" is-active":"")+(root.resolved?" is-resolved":"")}>{entry(root,root)}{replies.map(row=>entry(row,root))}
   {replyTo===root.id&&<BoardFileComposer label="Reply" placeholder="Write a reply" submitLabel="Reply" startOpen locked={locked} tools={tools} directory={directory} cancel={()=>setReplyTo(null)} onDirty={mark("reply")} submit={draft=>change("reply",{id:root.id,...pack(draft)},()=>setReplyTo(null),draft.selected)}/>}</article>;})}
 </div>;
}
function CommentsArt(){
 return <svg data-aps-dark-skip="" width="128" height="92" viewBox="0 0 128 92" aria-hidden="true"><rect x="34" y="8" width="84" height="46" rx="6" fill="#cfe3ff"/><path d="M46 22h30M46 32h22" stroke="#0073ea" strokeWidth="3" strokeLinecap="round"/><rect x="86" y="18" width="22" height="18" rx="3" fill="#fff"/><path d="m88 34 6-8 4 5 3-3 5 6z" fill="#00c875"/>
  <path d="M96 54h10v10z" fill="#cfe3ff"/><rect x="10" y="38" width="62" height="42" rx="6" fill="#6161ff"/><path d="M20 50h32M20 59h24" stroke="#fff" strokeWidth="3" strokeLinecap="round"/><circle cx="61" cy="70" r="6" fill="#fdab3d"/></svg>;
}
