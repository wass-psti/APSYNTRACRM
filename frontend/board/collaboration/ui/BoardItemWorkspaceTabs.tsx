import {useEffect,useRef,useState} from "react";
import {RefreshCw,Search} from "lucide-react";
import type {FileCommentsCallbacks} from "./BoardFileComments";
import {BoardItemFiles,type ItemWorkspaceFile,type WorkspaceUpload,type FileAnnotationTarget} from "./BoardItemFiles";
import {BoardItemActivityLog,type ItemWorkspaceEvent} from "./BoardItemActivityLog";
import type {WorkspaceFileBytes} from "./board-item-file-archive";
export type {ItemWorkspaceFile,ItemWorkspaceEvent};
export type ItemWorkspaceSnapshot={files:ItemWorkspaceFile[];activity:ItemWorkspaceEvent[];canAttach?:boolean};
type Props={target?:FileAnnotationTarget;tab:"files"|"activity";visible:boolean;load:()=>Promise<ItemWorkspaceSnapshot>;read:(files:ItemWorkspaceFile[])=>Promise<WorkspaceFileBytes[]>;upload?:WorkspaceUpload;comments?:FileCommentsCallbacks;current:()=>boolean;canEdit:()=>boolean;openUpdate?:(id:string)=>void;};

/** One lazy signed snapshot; both tabs share it. File drafts remain mounted. */
export function BoardItemWorkspaceTabs({tab,visible,load,read,upload,comments,current,canEdit,openUpdate,target}:Props){
 const lastVisible=useRef(visible);
 useEffect(()=>{if(visible&&!lastVisible.current)setAttempt(value=>value+1);lastVisible.current=visible;},[visible]);
 const [snapshot,setSnapshot]=useState<ItemWorkspaceSnapshot|null>(null);
 const [attempt,setAttempt]=useState(0),[error,setError]=useState(false),[loading,setLoading]=useState(true);
 const [fileQuery,setFileQuery]=useState(""),[activityQuery,setActivityQuery]=useState("");
 useEffect(()=>{
  let active=true;setLoading(true);setError(false);
  void load().then(value=>{if(active&&current())setSnapshot(value);}).catch(()=>{if(active&&current()){setError(true);}})
   .finally(()=>{if(active&&current())setLoading(false);});
  return()=>{active=false;};
 },[attempt,load,current]);
 const isFiles=tab==="files",query=isFiles?fileQuery:activityQuery;
 return <section aria-label={isFiles?"Item files":"Item activity log"} className="bu-workspace-panel" hidden={!visible}>
  <div className="bu-workspace-heading"><h3>{isFiles?"Files":"Activity log"}</h3>
   <button type="button" className="bu-icon" aria-label={isFiles?"Refresh files":"Refresh activity"} disabled={loading} onClick={()=>setAttempt(value=>value+1)}><RefreshCw size={17} aria-hidden="true"/></button></div>
  <label className="bu-workspace-search"><Search size={17} aria-hidden="true"/><input type="search" aria-label={isFiles?"Search files":"Search activity"} placeholder={isFiles?"Search files":"Search activity"} value={query} onChange={event=>(isFiles?setFileQuery:setActivityQuery)(event.target.value)} maxLength={160}/></label>
  {loading&&<div className="bu-state" role="status">Loading {isFiles?"signed files":"signed activity"}…</div>}
  {error&&<div className="bu-state" role="status"><p>{isFiles?"Files":"Activity"} could not be loaded.</p><button type="button" className="bu-secondary" onClick={()=>setAttempt(value=>value+1)}>Retry</button></div>}
  {snapshot&&<><div hidden={error||!isFiles}><BoardItemFiles target={target} files={snapshot.files} query={fileQuery} canAttach={!error&&!loading&&snapshot.canAttach===true&&canEdit()} current={current} read={read} upload={upload} comments={comments} refresh={()=>setAttempt(value=>value+1)} openUpdate={openUpdate}/></div>
   <div hidden={error||isFiles}><BoardItemActivityLog events={snapshot.activity} query={activityQuery} current={current}/></div></>}
 </section>;
}
