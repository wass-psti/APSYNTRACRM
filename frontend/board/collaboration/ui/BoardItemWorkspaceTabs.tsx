import {useEffect,useRef,useState} from "react";
import {RefreshCw,Search} from "lucide-react";
import type {FileCommentsCallbacks} from "./BoardFileComments";
import {BoardItemFiles,type ItemWorkspaceFile,type WorkspaceUpload,type FileAnnotationTarget} from "./BoardItemFiles";
import {BoardItemActivityLog,type ItemWorkspaceEvent} from "./BoardItemActivityLog";
import type {ActivityBoard} from "./board-item-activity-log";
import type {WorkspaceFileBytes} from "./board-item-file-archive";
export type {ItemWorkspaceFile,ItemWorkspaceEvent};
export type ItemWorkspaceSnapshot={files:ItemWorkspaceFile[];activity:ItemWorkspaceEvent[];canAttach?:boolean};
type Props={activityBoard?:ActivityBoard;target?:FileAnnotationTarget;tab:"files"|"activity";visible:boolean;load:()=>Promise<ItemWorkspaceSnapshot>;read:(files:ItemWorkspaceFile[])=>Promise<WorkspaceFileBytes[]>;upload?:WorkspaceUpload;comments?:FileCommentsCallbacks;current:()=>boolean;canEdit:()=>boolean;openUpdate?:(id:string)=>void;};

/** One lazy signed snapshot; both tabs share it. File drafts remain mounted. */
export function BoardItemWorkspaceTabs({tab,visible,load,read,upload,comments,current,canEdit,openUpdate,target,activityBoard}:Props){
 const lastVisible=useRef(visible);
 useEffect(()=>{if(visible&&!lastVisible.current)setAttempt(value=>value+1);lastVisible.current=visible;},[visible]);
 const [snapshot,setSnapshot]=useState<ItemWorkspaceSnapshot|null>(null);
 const [attempt,setAttempt]=useState(0),[error,setError]=useState(false),[loading,setLoading]=useState(true);
 const [fileQuery,setFileQuery]=useState("");
 useEffect(()=>{
  let active=true;setLoading(true);setError(false);
  void load().then(value=>{if(active&&current())setSnapshot(value);}).catch(()=>{if(active&&current()){setError(true);}})
   .finally(()=>{if(active&&current())setLoading(false);});
  return()=>{active=false;};
 },[attempt,load,current]);
 const isFiles=tab==="files";
 return <section aria-label={isFiles?"Item files":"Item activity log"} className={"bu-workspace-panel"+(isFiles?"":" bu-log-panel")} hidden={!visible}>
  {isFiles&&<><div className="bu-workspace-heading"><h3>Files</h3>
   <button type="button" className="bu-icon" aria-label="Refresh files" disabled={loading} onClick={()=>setAttempt(value=>value+1)}><RefreshCw size={17} aria-hidden="true"/></button></div>
  <label className="bu-workspace-search"><Search size={17} aria-hidden="true"/><input type="search" aria-label="Search files" placeholder="Search files" value={fileQuery} onChange={event=>setFileQuery(event.target.value)} maxLength={160}/></label></>}
  {loading&&(isFiles||!snapshot)&&<div className="bu-state" role="status">Loading {isFiles?"signed files":"signed activity"}…</div>}
  {error&&<div className="bu-state" role="status"><p>{isFiles?"Files":"Activity"} could not be loaded.</p><button type="button" className="bu-secondary" onClick={()=>setAttempt(value=>value+1)}>Retry</button></div>}
  {snapshot&&<><div hidden={error||!isFiles}><BoardItemFiles target={target} files={snapshot.files} query={fileQuery} canAttach={!error&&!loading&&snapshot.canAttach===true&&canEdit()} current={current} read={read} upload={upload} comments={comments} refresh={()=>setAttempt(value=>value+1)} openUpdate={openUpdate}/></div>
   <div hidden={error||isFiles}><BoardItemActivityLog events={snapshot.activity} board={activityBoard} loading={loading} refresh={()=>setAttempt(value=>value+1)} current={current}/></div></>}
 </section>;
}
