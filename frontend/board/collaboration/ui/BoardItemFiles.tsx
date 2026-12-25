import {useEffect,useRef,useState} from "react";
import {Archive,Download,Eye,FileText,Grid2X2,Image,LayoutList,Paperclip,X} from "lucide-react";
import {BoardFileComments,type FileCommentsCallbacks} from "./BoardFileComments";
import {BoardUpdateAttachmentPicker,type SelectedUpdateFile} from "./BoardUpdateAttachments";
import {saveWorkspaceBlob,workspaceFileArchive,workspaceArchiveLimit,type WorkspaceFileBytes} from "./board-item-file-archive";
export type ItemWorkspaceFile={id:string;storagePath:string;fileName:string;sizeBytes:number;mimeType:string;createdAt:string;authorName:string;sha256?:string;updateId?:string;replyId?:string};
export type WorkspaceUpload = {
 select:(files:File[])=>SelectedUpdateFile[];
 upload:(request:string,files:SelectedUpdateFile[],progress:(done:number,total:number)=>void)=>Promise<unknown>;
 cleanup:(request:string)=>Promise<void>;
};
export type FileAnnotationTarget={fileId:string;commentId:string;serial:number};
type Props={target?:FileAnnotationTarget;files:ItemWorkspaceFile[];query:string;canAttach:boolean;current:()=>boolean;
 read:(files:ItemWorkspaceFile[])=>Promise<WorkspaceFileBytes[]>;upload?:WorkspaceUpload;comments?:FileCommentsCallbacks;refresh:()=>void;openUpdate?:(id:string)=>void;};
const dateTime=new Intl.DateTimeFormat("en-PH",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Manila"});
const size=(bytes:number)=>bytes<1024?bytes+" B":bytes<1048576?(bytes/1024).toFixed(1)+" KB":(bytes/1048576).toFixed(1)+" MB";
const safeImages=new Set(["image/png","image/jpeg","image/gif","image/webp"]);
const safeVideos=new Set(["video/mp4","video/webm"]);
const isText=(file:ItemWorkspaceFile)=>file.mimeType==="text/plain"&&file.sizeBytes<=1024*1024;
const isPreviewable=(file:ItemWorkspaceFile)=>safeImages.has(file.mimeType)||safeVideos.has(file.mimeType)||file.mimeType==="application/pdf"||isText(file);
const fileMatches=(value:string,query:string)=>value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());

/** Preview reads are explicit; switching presentation never fetches file bytes. */
export function BoardItemFiles({files,query,canAttach,current,read,upload,comments,refresh,openUpdate,target}:Props){
 const [view,setView]=useState<"grid"|"list">("grid"),[selected,setSelected]=useState<Set<string>>(()=>new Set());
 const [pending,setPending]=useState("");const [feedback,setFeedback]=useState("");
 const [chosen,setChosen]=useState<SelectedUpdateFile[]>([]),[progress,setProgress]=useState<{done:number;total:number}|undefined>();
 const [uncertain,setUncertain]=useState(false),[stagedFailure,setStagedFailure]=useState(false);
 const openedTarget=useRef<number|null>(null);
 const [preview,setPreview]=useState<{file:ItemWorkspaceFile;url?:string;text?:string;pdfBlob?:Blob}|null>(null);
 const active=useRef(true),inFlight=useRef(false),requestId=useRef<string|null>(null),mayHaveStaged=useRef(false),urlRef=useRef<string|null>(null);
 const uploadRef=useRef(upload);uploadRef.current=upload;
 const choiceRef=useRef(chosen);choiceRef.current=chosen;
 useEffect(()=>{active.current=true;return()=>{active.current=false;if(urlRef.current)URL.revokeObjectURL(urlRef.current);
  if(requestId.current&&mayHaveStaged.current&&!inFlight.current)void uploadRef.current?.cleanup(requestId.current).catch(()=>{});
 };},[]);
 const live=()=>active.current&&current();
 const visible=files.filter(file=>fileMatches(file.fileName,query)||fileMatches(file.authorName,query));
 const selection=visible.filter(file=>selected.has(file.id));
 const selectable=visible.length>0;
 const all=selectable&&visible.every(file=>selected.has(file.id));
 const batch=selection.length?selection:visible;
 const batchBytes=batch.reduce((sum,file)=>sum+file.sizeBytes,0);
 function toggle(id:string){setSelected(prior=>{const next=new Set(prior);if(next.has(id))next.delete(id);else next.add(id);return next;});}
 function toggleAll(){setSelected(prior=>{const next=new Set(prior);for(const file of visible){if(all)next.delete(file.id);else next.add(file.id);}return next;});}
 function closePreview(){if(urlRef.current)URL.revokeObjectURL(urlRef.current);urlRef.current=null;setPreview(null);}
 function choose(files:File[]){
  if(!canAttach||!upload||inFlight.current||uncertain||mayHaveStaged.current)return;
  try{const added=upload.select(files);const next=[...choiceRef.current,...added];if(next.length>20)throw Error("Choose up to 20 files per upload.");
   choiceRef.current=next;setChosen(next);setFeedback("");if(!requestId.current)requestId.current=crypto.randomUUID();
  }catch(error){setFeedback(error instanceof Error?error.message:"Files could not be selected.");}
 }
 async function clearPending(){
  if(inFlight.current||!upload||uncertain)return;
  inFlight.current=true;setPending("cleanup");setFeedback("");
  try{if(mayHaveStaged.current&&requestId.current)await upload.cleanup(requestId.current);
   if(live()){choiceRef.current=[];setChosen([]);setProgress(undefined);setStagedFailure(false);requestId.current=null;mayHaveStaged.current=false;}
  }catch{if(live())setFeedback("Pending files could not be removed. Retry cleanup.");}
  finally{inFlight.current=false;if(live())setPending("");}
 }
 async function uploadSelected(){
  if(inFlight.current||!live()||!canAttach||!upload||!requestId.current||!choiceRef.current.length)return;
  const key=requestId.current;inFlight.current=true;mayHaveStaged.current=true;setPending("upload");setFeedback("");setProgress({done:0,total:choiceRef.current.length});
  try{await upload.upload(key,[...choiceRef.current],(done,total)=>{if(live())setProgress({done,total});});
   requestId.current=null;mayHaveStaged.current=false;
   if(live()){choiceRef.current=[];setChosen([]);setProgress(undefined);setUncertain(false);setStagedFailure(false);setFeedback("Files uploaded and verified.");refresh();}
  }catch(error){if(live()){
   const stage=(error as {attachmentStage?:boolean})?.attachmentStage===true;setStagedFailure(stage);setUncertain(!stage);
   setFeedback(stage?"File staging was not confirmed. Retry the selected files or remove pending files.":"Registration was not confirmed. Retry the same upload; duplicate files will not be created.");
  }}finally{inFlight.current=false;if(live())setPending("");}
 }
 async function performRead(fileList:ItemWorkspaceFile[],purpose:"download"|"archive"|"preview"){
  if(inFlight.current||!live()||!fileList.length)return;
  inFlight.current=true;setPending(purpose);setFeedback("");
  try{
   const results=await read(fileList);
   if(!live())return;
   if(results.length!==fileList.length||results.some((result,index)=>result.fileName!==fileList[index].fileName||result.blob.size!==fileList[index].sizeBytes))throw Error("File receipt differs.");
   if(purpose==="archive"){
    const bytes=await workspaceFileArchive(results);if(live())saveWorkspaceBlob(new Blob([new Uint8Array(bytes)],{type:"application/zip"}),"board-item-files.zip");
   }else if(purpose==="download")saveWorkspaceBlob(results[0].blob,results[0].fileName);
   else{
    const file=fileList[0],blob=results[0].blob;closePreview();
    if(isText(file)){const text=await blob.text();if(live())setPreview({file,text});}
    else if(safeImages.has(file.mimeType)||safeVideos.has(file.mimeType)||file.mimeType==="application/pdf"){
     if(file.mimeType==="application/pdf"&&!new TextDecoder().decode(await blob.slice(0,5).arrayBuffer()).startsWith("%PDF-"))throw Error("Invalid PDF.");
     if(!live())return;
     const url=URL.createObjectURL(new Blob([blob],{type:file.mimeType}));urlRef.current=url;setPreview({file,url,...(file.mimeType==="application/pdf"?{pdfBlob:blob}:{})});
    }else throw Error("Preview unavailable.");
   }
  }catch{if(live())setFeedback("The signed file could not be read or verified. Check access and retry.");}
  finally{inFlight.current=false;if(live())setPending("");}
 }
 useEffect(()=>{if(!target||openedTarget.current===target.serial||!live())return;const file=files.find(f=>f.id===target.fileId);if(!file||!isPreviewable(file)){setFeedback('The linked file is unavailable.');return;}if(inFlight.current)return;openedTarget.current=target.serial;void performRead([file],"preview");},[target,files]);
 return <>
  <div className="bu-file-tools">
   <div role="group" aria-label="File presentation"><button type="button" className="bu-secondary" aria-label="Grid view" aria-pressed={view==="grid"} onClick={()=>setView("grid")}><Grid2X2 size={17}/><span>Grid</span></button><button type="button" className="bu-secondary" aria-label="List view" aria-pressed={view==="list"} onClick={()=>setView("list")}><LayoutList size={17}/><span>List</span></button></div>
   <button type="button" className="bu-secondary" disabled={!batch.length||!!pending||batchBytes>workspaceArchiveLimit} onClick={()=>void performRead(batch,"archive")}><Archive size={17}/> {selection.length?`Download selected (${selection.length})`:"Download all as ZIP"}</button>
  </div>
  {batchBytes>workspaceArchiveLimit&&<small className="bu-file-message">Select a smaller batch (up to 100 MB at a time).</small>}
  {canAttach&&upload&&<div className="bu-file-upload" onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();if(event.dataTransfer.files.length)choose(Array.from(event.dataTransfer.files));}}>
   <div className="bu-file-message"><Paperclip size={16}/> Drag &amp; drop or add files here</div>
   <BoardUpdateAttachmentPicker inputLabel="Choose item files" buttonLabel="Add file" files={chosen} busy={!!pending||uncertain||stagedFailure} progress={progress} onChoose={choose} onRemove={id=>{if(!mayHaveStaged.current&&!inFlight.current){const next=choiceRef.current.filter(file=>file.id!==id);choiceRef.current=next;setChosen(next);if(!next.length)requestId.current=null;}}}/>
   {!!chosen.length&&<div className="bu-file-tools"><button className="bu-primary" type="button" disabled={!!pending} onClick={()=>void uploadSelected()}>{pending==="upload"?"Uploading…":uncertain||stagedFailure?"Retry same upload":"Upload files"}</button><button className="bu-secondary" type="button" disabled={!!pending||uncertain} onClick={()=>void clearPending()}>Remove selected files</button></div>}
  </div>}
  <div className="bu-file-count"><label><input type="checkbox" checked={all} disabled={!selectable||!!pending} onChange={toggleAll}/> Select all</label><span>{visible.length} of {files.length} files</span></div>
  {visible.length?<ul className={"bu-workspace-list bu-file-"+view}>{visible.map(file=><li key={file.id}>
   <label className="bu-file-check"><input type="checkbox" checked={selected.has(file.id)} disabled={!!pending} onChange={()=>toggle(file.id)} aria-label={"Select "+file.fileName}/></label>
   <div className="bu-file-type">{safeImages.has(file.mimeType)?<Image size={30} aria-hidden="true"/>:<FileText size={30} aria-hidden="true"/>}</div>
   <div className="bu-workspace-meta"><strong>{file.fileName}</strong><small>{size(file.sizeBytes)} · {file.authorName}</small><small><time dateTime={file.createdAt}>{dateTime.format(new Date(file.createdAt))}</time></small></div>
   <div className="bu-file-actions">{isPreviewable(file)&&<button type="button" className="bu-icon" disabled={!!pending} aria-label={"Preview "+file.fileName} onClick={()=>void performRead([file],"preview")}><Eye size={18}/></button>}
    <button className="bu-icon" type="button" disabled={!!pending} aria-label={"Download "+file.fileName} onClick={()=>void performRead([file],"download")}><Download size={18}/></button>
    {file.updateId&&openUpdate&&<button className="bu-secondary" type="button" disabled={!!pending} onClick={()=>openUpdate(file.updateId!)}>Open update</button>}
   </div>
  </li>)}</ul>:<div className="bu-state bu-empty"><FileText size={32}/><h3>{query?"No matching files":"Drag & drop or add files here"}</h3><p>{query?"Try a different search.":"Upload, comment and review all files in this item to easily collaborate in context"}</p></div>}
  {preview&&comments?<BoardFileComments key={preview.file.id} file={preview.file} focusId={target?.fileId===preview.file.id?target.commentId:undefined} url={preview.url} text={preview.text} pdfBlob={preview.pdfBlob} current={current} close={closePreview} callbacks={{...comments,onChanged:()=>{comments.onChanged?.();refresh();}}} canEdit={canAttach}/>:preview&&<section className="bu-file-preview" aria-label="File preview"><header><strong>{preview.file.fileName}</strong><button className="bu-icon" type="button" aria-label="Close preview" onClick={closePreview}><X size={20}/></button></header>
   {preview.text!==undefined?<pre>{preview.text}</pre>:preview.file.mimeType==="application/pdf"?<iframe src={preview.url} title={preview.file.fileName} sandbox=""/>:safeVideos.has(preview.file.mimeType)?<video src={preview.url} controls playsInline preload="metadata"/>:<img src={preview.url} alt={preview.file.fileName}/>}</section>}
  {!!pending&&pending!=="upload"&&<p className="bu-feedback" role="status">{pending==="archive"?"Preparing ZIP…":pending==="cleanup"?"Removing pending files…":"Reading signed file…"}</p>}
  {feedback&&<p className="bu-feedback" role="status">{feedback}</p>}
 </>;
}
