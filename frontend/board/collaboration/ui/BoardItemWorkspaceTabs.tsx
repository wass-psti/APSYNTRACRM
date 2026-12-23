import {useEffect,useRef,useState} from "react";
import {Activity,Download,FileText,RefreshCw,Search} from "lucide-react";
import type {SignedUpdateAttachment} from "./BoardUpdateAttachments";

export type ItemWorkspaceFile={id:string;storagePath:string;fileName:string;sizeBytes:number;mimeType:string;createdAt:string;authorName:string};
export type ItemWorkspaceEvent={id:string;eventType:string;message:string;actorName:string;createdAt:string};
export type ItemWorkspaceSnapshot={files:ItemWorkspaceFile[];activity:ItemWorkspaceEvent[]};
type Props={
 tab:"files"|"activity";
 load:()=>Promise<ItemWorkspaceSnapshot>;
 download:(file:ItemWorkspaceFile)=>Promise<void>;
 downloadAttachment:(file:SignedUpdateAttachment)=>Promise<void>;
 knownAttachments:SignedUpdateAttachment[];
 current:()=>boolean;
};
const dateTime=new Intl.DateTimeFormat("en-PH",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Manila"});
const size=(bytes:number)=>bytes<1024?bytes+" B":bytes<1048576?(bytes/1024).toFixed(1)+" KB":(bytes/1048576).toFixed(1)+" MB";
const matches=(value:string,query:string)=>value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());

/** A separate lazy read leaves the Updates composer and its pagination intact. */
export function BoardItemWorkspaceTabs({tab,load,download,downloadAttachment,knownAttachments,current}:Props){
 const [snapshot,setSnapshot]=useState<ItemWorkspaceSnapshot|null>(null);
 const [attempt,setAttempt]=useState(0),[error,setError]=useState(false),[loading,setLoading]=useState(true);
 const [query,setQuery]=useState(""),[pending,setPending]=useState<string|null>(null),[feedback,setFeedback]=useState("");
 const downloading=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{
  let active=true;setLoading(true);setError(false);setSnapshot(null);
  void load().then(value=>{if(active&&current())setSnapshot(value);}).catch(()=>{if(active&&current())setError(true);})
    .finally(()=>{if(active&&current())setLoading(false);});
  return()=>{active=false;};
 },[attempt,load,current]);
 useEffect(()=>{setQuery("");setFeedback("");},[tab]);
 async function getFile(file:ItemWorkspaceFile){
  if(!current()||downloading.current)return;
  downloading.current=true;setPending(file.id);setFeedback("");
  try{
   const attachment=knownAttachments.find(row=>row.id===file.id&&row.storagePath===file.storagePath&&row.sizeBytes===file.sizeBytes);
   if(attachment)await downloadAttachment(attachment);
   else await download(file);
  }catch{if(alive.current&&current())setFeedback("The signed file could not be downloaded. Retry after checking access.");}
  finally{downloading.current=false;if(alive.current&&current())setPending(null);}
 }
 const files=snapshot?.files.filter(file=>matches(file.fileName,query)||matches(file.authorName,query))??[];
 const events=snapshot?.activity.filter(event=>matches([event.eventType,event.message,event.actorName].join(" "),query))??[];
 const isFiles=tab==="files";
 return <section aria-label={isFiles?"Item files":"Item activity log"} className="bu-workspace-panel">
  <div className="bu-workspace-heading"><h3>{isFiles?"Files":"Activity log"}</h3>
   <button type="button" className="bu-icon" aria-label={isFiles?"Refresh files":"Refresh activity"} disabled={loading||pending!==null} onClick={()=>setAttempt(value=>value+1)}><RefreshCw size={17} aria-hidden="true"/></button></div>
  <label className="bu-workspace-search"><Search size={17} aria-hidden="true"/><input type="search" aria-label={isFiles?"Search files":"Search activity"} placeholder={isFiles?"Search files":"Search activity"} value={query} onChange={event=>setQuery(event.target.value)} maxLength={160}/></label>
  {loading?<div className="bu-state" role="status">Loading {isFiles?"signed files":"signed activity"}…</div>:error?<div className="bu-state" role="status"><p>{isFiles?"Files":"Activity"} could not be loaded.</p><button type="button" className="bu-secondary" onClick={()=>setAttempt(value=>value+1)}>Retry</button></div>:
   isFiles?files.length?<ul className="bu-workspace-list">{files.map(file=><li key={file.id}><FileText size={24} aria-hidden="true"/><div className="bu-workspace-meta"><strong>{file.fileName}</strong><small>{size(file.sizeBytes)} · {file.authorName}</small><small>{dateTime.format(new Date(file.createdAt))}</small></div><button className="bu-icon" type="button" disabled={pending!==null} aria-label={"Download "+file.fileName} onClick={()=>void getFile(file)}><Download size={18} aria-hidden="true"/></button></li>)}</ul>:
   <div className="bu-state bu-empty"><FileText size={32}/><h3>{query?"No matching files":"No files yet"}</h3><p>{query?"Try a different search.":"Files attached to this item appear here."}</p></div>:
   events.length?<ol className="bu-workspace-list bu-activity-list">{events.map(event=><li key={event.id}><Activity size={18} aria-hidden="true"/><div className="bu-workspace-meta"><strong>{event.actorName}</strong><p>{event.message||event.eventType}</p><small>{event.eventType} · {dateTime.format(new Date(event.createdAt))}</small></div></li>)}</ol>:
   <div className="bu-state bu-empty"><Activity size={32}/><h3>{query?"No matching activity":"No recorded item activity"}</h3><p>{query?"Try a different search.":"Signed item changes appear here."}</p></div>}
  {feedback&&<p className="bu-feedback" role="status">{feedback}</p>}
 </section>;
}
