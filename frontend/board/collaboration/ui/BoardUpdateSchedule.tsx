import {BOARD_UPDATE_TEXT_LIMIT} from "../board-update-limits.js";
import {useEffect,useRef,useState} from "react";
import {Bell,CalendarClock,Clock,RefreshCw,X} from "lucide-react";
import type {SelectedUpdateFile,SignedUpdateAttachment} from "./BoardUpdateAttachments";
import {BoardUpdateAttachmentPicker,BoardUpdateAttachmentList} from "./BoardUpdateAttachments";
import {BoardUpdateRichContent} from "./BoardUpdateRichContent";
import {resolveSignedImage,inlineMediaDraft} from "./BoardInlineImageDisplay";
import {inlineImageKeys,normalizeBoardUpdateDocument,type BoardUpdateDocument} from "./board-update-document";
import type {BoardUpdateRichEditorProps} from "./BoardUpdateRichEditor";
import {manilaScheduleInput,parseManilaSchedule} from "../board-update-scheduling.js";

export type ScheduleKind="post"|"reminder"|"reply";
export type ScheduleRequest={
 id:string;boardId:string;itemId:string;kind:ScheduleKind;targetUpdateId:string|null;
 dueAt:string;body:string|null;richContent:{version:1;document:unknown}|null;recipients:string[];teamIds?:string[];revision?:string;attachments?:SignedUpdateAttachment[];selectedFiles?:SelectedUpdateFile[];
};
export type ScheduleEntry=ScheduleRequest&{
 workspaceId:string;actorId:string;revision:string;status:"pending"|"delivered"|"cancelled"|"failed";
 deliveredAt:string|null;postedUpdateId:string|null;postedReplyId?:string|null;readAt:string|null;failure:string|null;boardName:string;itemTitle:string;cleanupWarning?:boolean;
};
export type ScheduleCallbacks={
 list:(before?:ScheduleEntry)=>Promise<{items:ScheduleEntry[];hasMore:boolean}>;
 change:(action:"create"|"edit"|"cancel",request:ScheduleRequest)=>Promise<ScheduleEntry>;
 publish?:(request:ScheduleEntry)=>Promise<ScheduleEntry>;
 current:()=>boolean;
 mediaEnabled?:boolean;
 selectAttachments?:(files:File[])=>SelectedUpdateFile[];
 preview?:(entry:ScheduleEntry,file:SignedUpdateAttachment)=>Promise<Blob>;
 download?:(entry:ScheduleEntry,file:SignedUpdateAttachment)=>Promise<void>;
 cleanup?:(entry:ScheduleEntry)=>Promise<boolean>;
 loadRichEditor?:()=>Promise<{mountBoardUpdateRichEditor:(el:HTMLElement,options:BoardUpdateRichEditorProps)=>{setDisabled(v:boolean):void;dispose():void}}>;
 prepareRichStyle?:()=>void;
};
const format=new Intl.DateTimeFormat("en-PH",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Manila"});
const dateLabel=(value:string)=>format.format(new Date(value))+" PHT";
const futureInput=()=>manilaScheduleInput(Date.now()+60*60*1000);
const isMessage=(kind:ScheduleKind)=>kind!=="reminder";
const messageNoun=(kind:ScheduleKind)=>kind==="reply"?"reply":"update";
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
   request.current=null;setUncertain(false);onLock?.(false);setOpen(false);onReceipt?.(result);setError(kind==="reply"?"Reply scheduled.":kind==="post"?"Update scheduled.":"Reminder scheduled.");
  }catch(e){
   if(!alive())return;
   const status=(e as {status?:number}).status;
   if(status&&status>=400&&status<500&&status!==408){request.current=null;setUncertain(false);onLock?.(false);setError("Schedule not saved. Check access, the future date, or an existing reminder.");}
   else {setUncertain(true);setError("Schedule not confirmed. Retry the same request to avoid duplicates.");}
  }finally{inFlight.current=false;if(alive())setBusy(false);}
 }
 return <div className="bu-schedule-create">
  <button type="button" className="bu-secondary bu-social-action" aria-label={isMessage(kind)?"Schedule "+messageNoun(kind):"Remind me"} aria-expanded={open} disabled={disabled||busy} onClick={()=>{setOpen(value=>!value);if(!open&&!uncertain){setTime(futureInput());setError("");}}} title={isMessage(kind)?"Schedule "+messageNoun(kind):"Remind me"}>{isMessage(kind)?<CalendarClock size={17}/>:<Bell size={17}/>}<span className="bu-tool-label"> {isMessage(kind)?"Schedule":"Remind me"}</span></button>
  {open&&<div role="group" className="bu-schedule-form" aria-label={isMessage(kind)?"Schedule "+messageNoun(kind):"Set update reminder"} onKeyDown={event=>{if(event.key==="Enter"&&event.target instanceof HTMLInputElement){event.preventDefault();event.stopPropagation();void submit();}}}>
   <label>Manila date and time (PHT)<input type="datetime-local" value={time} onChange={e=>setTime(e.target.value)} disabled={busy||uncertain} required/></label>
   <div className="bu-schedule-actions"><button type="button" className="bu-secondary" disabled={busy||uncertain} onClick={()=>{request.current=null;setOpen(false);setError("");}}>Cancel</button>
   <button type="button" className="bu-primary" disabled={busy} onClick={()=>void submit()}>{busy?"Saving…":uncertain?"Retry same schedule":isMessage(kind)?"Schedule "+messageNoun(kind):"Set reminder"}</button></div>
  </div>}
  {error&&<p role="status" className="bu-feedback">{error}</p>}
 </div>;
}
export function BoardScheduleList({callbacks,openUpdate,refreshKey=0}:{callbacks:ScheduleCallbacks;openUpdate?:(boardId:string,itemId:string,id:string)=>void;refreshKey?:number}){
 const [items,setItems]=useState<ScheduleEntry[]>([]),[hasMore,setHasMore]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[attempt,setAttempt]=useState(0);
 const [editing,setEditing]=useState<ScheduleEntry|null>(null),[time,setTime]=useState(""),[body,setBody]=useState(""),[busy,setBusy]=useState(false);
 const operation=useRef(false),mounted=useRef(true),pending=useRef<{action:"edit"|"cancel";request:ScheduleRequest}|null>(null);
 const [uncertain,setUncertain]=useState(false);
 const [publishRetry,setPublishRetry]=useState<ScheduleEntry|null>(null);
 const [editRich,setEditRich]=useState(false),[rich,setRich]=useState<BoardUpdateDocument|null>(null),[richError,setRichError]=useState(""),[richLoading,setRichLoading]=useState(false);
 const [existing,setExisting]=useState<SignedUpdateAttachment[]>([]),[selected,setSelected]=useState<SelectedUpdateFile[]>([]);
 const retained=useRef(existing),chosen=useRef(selected),editorContainer=useRef<HTMLDivElement>(null);
 retained.current=existing;chosen.current=selected;
 const richHost=useRef<{setDisabled(v:boolean):void;dispose():void}|null>(null);
 function choose(files:File[]):SelectedUpdateFile[]{
  if(operation.current||uncertain||!callbacks.selectAttachments)return [];
  try{const added=callbacks.selectAttachments(files),next=[...chosen.current,...added];if(retained.current.length+next.length>20)throw Error("Choose up to 20 files.");
   chosen.current=next;setSelected(next);return added;
  }catch(e){setError(e instanceof Error?e.message:"File selection failed.");return [];}
 }
 useEffect(()=>{
  if(!editing||!editRich||!callbacks.loadRichEditor)return;
  let live=true;setRichLoading(true);callbacks.prepareRichStyle?.();
  const initial=rich?.document??editing.richContent?.document??{type:"doc",content:(body??"").split("\n").map(text=>({type:"paragraph",...(text?{content:[{type:"text",text}]}:{})}))};
  void callbacks.loadRichEditor().then(module=>{
   if(!live||!mounted.current||!callbacks.current()||!editorContainer.current)return;
   richHost.current=module.mountBoardUpdateRichEditor(editorContainer.current,{
    initialDocument:initial,disabled:operation.current,replyMode:editing.kind==="reply",
    resolveInlineImage:key=>inlineMediaDraft(chosen.current,key)??resolveSignedImage(retained.current,key,file=>callbacks.preview!(editing,file)),
    onInsertImages:callbacks.selectAttachments?files=>choose(files).map(file=>({fileKey:file.id,width:75,alt:file.fileName})):undefined,
    onChange:(value,error)=>{if(live&&mounted.current&&callbacks.current()){setRich(value);setRichError(error);}}
   });setRichLoading(false);
  }).catch(()=>{if(live){setRichLoading(false);setRichError("Formatting editor could not load. Original schedule retained.");}});
  return()=>{live=false;richHost.current?.dispose();richHost.current=null;};
 },[editing?.id,editRich,callbacks.loadRichEditor]);
 useEffect(()=>richHost.current?.setDisabled(busy||uncertain),[busy,uncertain]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{let live=true;setLoading(true);setError("");void callbacks.list().then(page=>{if(live&&callbacks.current()){setItems(page.items);setHasMore(page.hasMore);if(page.items.some(row=>row.attachments?.length))callbacks.prepareRichStyle?.();}}).catch(()=>{if(live&&callbacks.current())setError("Schedules could not be loaded. Retry.");}).finally(()=>{if(live&&callbacks.current())setLoading(false);});return()=>{live=false;};},[callbacks,attempt,refreshKey]);
 async function loadMore(){
  if(operation.current||!callbacks.current()||!hasMore||!items.length)return;
  operation.current=true;setBusy(true);setError("");
  try{const page=await callbacks.list(items.at(-1));if(!mounted.current||!callbacks.current())return;
   if(page.items.some(x=>items.some(row=>row.id===x.id)))throw Error("Overlapping page.");
   setItems(previous=>[...previous,...page.items]);setHasMore(page.hasMore);
  }catch{if(mounted.current&&callbacks.current())setError("Earlier schedules could not be loaded. Retry.");}
  finally{operation.current=false;if(mounted.current&&callbacks.current())setBusy(false);}
 }
 const begin=(entry:ScheduleEntry)=>{setEditing(entry);setTime(manilaScheduleInput(entry.dueAt));setBody(entry.body??"");setError("");pending.current=null;setUncertain(false);
  setEditRich(!!entry.richContent&&!!callbacks.loadRichEditor);setRich(entry.richContent?normalizeBoardUpdateDocument(entry.richContent.document):null);setRichError("");
  retained.current=entry.attachments??[];chosen.current=[];setExisting(retained.current);setSelected([]);
 };
 async function change(action:"edit"|"cancel",entry:ScheduleEntry){
  if(operation.current||!callbacks.current())return;
  let request:ScheduleRequest=entry;
  if(pending.current){action=pending.current.action;request=pending.current.request;}
  else if(action==="edit"){
   try{
    if(editRich&&(richError||richLoading))throw Error("Complete the rich editor before saving.");
    const total=existing.length+selected.length;
    const nextBody=isMessage(entry.kind)?(editRich?rich?.plainText??"":body.trim())|| (total?"Attached files ("+total+")":""):null;
    const richContent=editRich&&rich?{version:1 as const,document:rich.document}:nextBody===entry.body&&!editRich?entry.richContent:null;
    request={...entry,dueAt:parseManilaSchedule(time),body:nextBody,richContent,...(entry.attachments!==undefined||selected.length?{attachments:[...existing],selectedFiles:[...selected]}:{})};
    if(isMessage(entry.kind)&&!nextBody)throw Error("Enter an update or attach a file.");
    if(nextBody&&Array.from(nextBody).length>BOARD_UPDATE_TEXT_LIMIT)throw Error("Update must contain at most 46,000 characters.");
   }catch(e){setError(e instanceof Error?e.message:"Invalid schedule.");return;}
  }
  pending.current={action,request};operation.current=true;setBusy(true);setError("");
  try{const receipt=await callbacks.change(action,request);if(!mounted.current||!callbacks.current())return;
   setItems(rows=>rows.map(row=>row.id===receipt.id?receipt:row));if(action==="edit")setAttempt(n=>n+1);setEditing(null);pending.current=null;setUncertain(false);setError(receipt.cleanupWarning?"Schedule saved; unused private attachments could not be cleaned up.":action==="edit"?"Schedule updated.":"Schedule cancelled.");
  }catch(e){if(mounted.current&&callbacks.current()){const status=(e as {status?:number}).status;
   if(status&&status>=400&&status<500&&status!==408){pending.current=null;setUncertain(false);setError("Schedule changed or access was denied. Refresh before retrying.");}
   else{setUncertain(true);setError("Action not confirmed. Retry the same request.");}
  }}finally{operation.current=false;if(mounted.current&&callbacks.current())setBusy(false);}
 }
 async function postNow(entry:ScheduleEntry){
  if(operation.current||!callbacks.current()||!callbacks.publish)return;
  operation.current=true;setBusy(true);setError("");setPublishRetry(entry);
  try{
   const receipt=await callbacks.publish(entry);
   if(!mounted.current||!callbacks.current())return;
   setItems(rows=>rows.map(row=>row.id===receipt.id?receipt:row));setPublishRetry(null);setUncertain(false);
   setError(receipt.status==="delivered"?"Update posted.":receipt.status==="failed"?"Delivery failed. Edit the schedule before retrying.":"Delivery not completed. Schedule retained; retry or edit.");
  }catch(e){if(mounted.current&&callbacks.current()){
   const status=(e as {status?:number}).status;
   if(status&&status>=400&&status<500&&status!==408){setPublishRetry(null);setUncertain(false);setError("Schedule changed or is busy. Refresh before retrying.");}
   else {setUncertain(true);setError("Publication not confirmed. Retry the same request.");}
  }}finally{operation.current=false;if(mounted.current&&callbacks.current())setBusy(false);}
 }
 return <section className="bu-schedule-list" aria-label="Scheduled updates and reminders">
  <div className="bu-workspace-heading"><h3>Scheduled updates &amp; reminders</h3><button type="button" className="bu-icon" aria-label="Refresh schedules" disabled={busy||uncertain||loading} onClick={()=>setAttempt(n=>n+1)}><RefreshCw size={17}/></button></div>
  {loading?<p role="status">Loading signed schedules…</p>:!items.length?<p className="bu-view-only">No scheduled updates or reminders.</p>:<ul>
   {items.map(entry=><li key={entry.id}>
    <div className="bu-schedule-row"><span>{isMessage(entry.kind)?<CalendarClock size={18}/>:<Bell size={18}/>}</span><div><strong>{entry.kind==="reply"?"Scheduled reply":entry.kind==="post"?"Scheduled update":"Update reminder"}</strong><small>{entry.boardName} · {entry.itemTitle}</small><time>{dateLabel(entry.dueAt)}</time></div><span className="bu-schedule-status" data-status={entry.status}>{entry.status}</span></div>
    {entry.body&&(entry.richContent?<BoardUpdateRichContent body={entry.body} document={entry.richContent.document} resolveImage={key=>resolveSignedImage(entry.attachments,key,callbacks.preview?file=>callbacks.preview!(entry,file):undefined)}/>:<p>{entry.body}</p>)}
    {!!entry.attachments?.length&&callbacks.download&&entry.status!=="cancelled"&&<BoardUpdateAttachmentList files={entry.attachments} onDownload={file=>callbacks.download!(entry,file)}/>}{entry.failure&&<p role="status">{entry.failure}</p>}
    {entry.cleanupWarning&&callbacks.cleanup&&<button type="button" className="bu-secondary" disabled={busy||uncertain} onClick={()=>void callbacks.cleanup!(entry).then(ok=>{if(ok)setItems(rows=>rows.map(row=>row.id===entry.id?{...row,cleanupWarning:false}:row));else setError("Private cleanup still pending.");})}>Retry attachment cleanup</button>}{entry.status==="delivered"&&openUpdate&&(entry.postedUpdateId||entry.targetUpdateId)&&<button type="button" className="bu-secondary" onClick={()=>openUpdate(entry.boardId,entry.itemId,(entry.postedUpdateId||entry.targetUpdateId)!)}>{entry.kind==="reply"?"Open reply thread":"Open update"}</button>}
    {(entry.status==="pending"||entry.status==="failed")&&editing?.id!==entry.id&&<div className="bu-schedule-actions">{entry.kind==="post"&&entry.status==="pending"&&callbacks.publish&&<button type="button" className="bu-secondary" disabled={busy||uncertain&&publishRetry?.id!==entry.id} onClick={()=>void postNow(publishRetry??entry)}>{publishRetry?.id===entry.id&&uncertain?"Retry Post update":"Post update"}</button>}<button type="button" className="bu-secondary" disabled={busy||uncertain} onClick={()=>begin(entry)}>Edit schedule</button><button type="button" className="bu-secondary" disabled={busy||uncertain} onClick={()=>{begin(entry);void change("cancel",entry);}}>Cancel schedule</button></div>}
    {editing?.id===entry.id&&<form aria-label="Edit scheduled action" className="bu-schedule-form" onSubmit={e=>{e.preventDefault();void change("edit",entry);}}>
     <label>Manila date and time (PHT)<input type="datetime-local" value={time} onChange={e=>setTime(e.target.value)} disabled={busy||uncertain} required/></label>
     {isMessage(entry.kind)&&<>
      {editRich?<>{richLoading&&<p role="status">Loading formatting editor…</p>}<div ref={editorContainer}/>{richError&&<p role="alert">{richError}</p>}</>:<><label>{entry.kind==="reply"?"Scheduled reply":"Scheduled update"}<textarea value={body} readOnly={busy||uncertain} onChange={e=>setBody(e.target.value)} maxLength={BOARD_UPDATE_TEXT_LIMIT*2}/></label>
       {callbacks.loadRichEditor&&<button className="bu-secondary" type="button" disabled={busy||uncertain} onClick={()=>{setRich(body.trim()?normalizeBoardUpdateDocument({type:"doc",content:body.split("\n").map(text=>({type:"paragraph",...(text?{content:[{type:"text",text}]}:{})}))}):null);setEditRich(true);}}>{entry.kind==="reply"?"Format scheduled reply":"Format scheduled update"}</button>}</>}
      {!!existing.length&&<ul className="bu-attachment-list" aria-label="Existing scheduled attachments">{existing.map(file=><li key={file.id}><span>{file.fileName}</span><button type="button" className="bu-icon" aria-label={"Remove "+file.fileName} disabled={busy||uncertain} onClick={()=>{if(inlineImageKeys(rich?.document).includes(file.id)){setError("Remove the inline image from the editor first.");return;}setExisting(rows=>rows.filter(x=>x.id!==file.id));}}><X size={16}/></button></li>)}</ul>}
      {callbacks.mediaEnabled&&<BoardUpdateAttachmentPicker files={selected} busy={busy||uncertain} onChoose={choose} onRemove={id=>{if(inlineImageKeys(rich?.document).includes(id)){setError("Remove the inline image from the editor first.");return;}setSelected(rows=>rows.filter(x=>x.id!==id));}}/>}
     </>}
     <div className="bu-schedule-actions"><button type="button" className="bu-secondary" disabled={busy||uncertain} onClick={()=>setEditing(null)}><X size={16}/> Close</button><button type="submit" className="bu-primary" disabled={busy}>{busy?"Saving…":uncertain?"Retry same action":"Save schedule"}</button></div>
    </form>}
   </li>)}
  </ul>}
  {hasMore&&<button type="button" className="bu-secondary" disabled={busy||uncertain||loading} onClick={()=>void loadMore()}>Load earlier schedules</button>}
  {error&&<p className="bu-feedback" role="status">{error}</p>}
 </section>;
}
