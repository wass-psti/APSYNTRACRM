import {useEffect,useRef,useState} from "react";
import {Download,Eye,FileText,Grid2X2,Image,LayoutList,Plus,Search,X} from "lucide-react";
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
type Props={target?:FileAnnotationTarget;files:ItemWorkspaceFile[];query:string;setQuery?:(value:string)=>void;canAttach:boolean;current:()=>boolean;
 read:(files:ItemWorkspaceFile[])=>Promise<WorkspaceFileBytes[]>;upload?:WorkspaceUpload;comments?:FileCommentsCallbacks;refresh:()=>void;openUpdate?:(id:string)=>void;};
const dateTime=new Intl.DateTimeFormat("en-PH",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Manila"});
const size=(bytes:number)=>bytes<1024?bytes+" B":bytes<1048576?(bytes/1024).toFixed(1)+" KB":(bytes/1048576).toFixed(1)+" MB";
const safeImages=new Set(["image/png","image/jpeg","image/gif","image/webp"]);
const safeVideos=new Set(["video/mp4","video/webm"]);
const isText=(file:ItemWorkspaceFile)=>file.mimeType==="text/plain"&&file.sizeBytes<=1024*1024;
const isPreviewable=(file:ItemWorkspaceFile)=>safeImages.has(file.mimeType)||safeVideos.has(file.mimeType)||file.mimeType==="application/pdf"||isText(file);
const fileMatches=(value:string,query:string)=>value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());

/** Preview reads are explicit; switching presentation never fetches file bytes. */
export function BoardItemFiles({files,query,setQuery,canAttach,current,read,upload,comments,refresh,openUpdate,target}:Props){
 const [view,setView]=useState<"grid"|"list">("grid"),[selected,setSelected]=useState<Set<string>>(()=>new Set());
 const [pending,setPending]=useState("");const [feedback,setFeedback]=useState("");
 const [chosen,setChosen]=useState<SelectedUpdateFile[]>([]),[progress,setProgress]=useState<{done:number;total:number}|undefined>();
 const [uncertain,setUncertain]=useState(false),[stagedFailure,setStagedFailure]=useState(false);
 const openedTarget=useRef<number|null>(null);
 const fileInput=useRef<HTMLInputElement>(null),[dragging,setDragging]=useState(false);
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
 const busy=!!pending||uncertain||stagedFailure;
 const drop={onDragOver:(event:React.DragEvent)=>{if(canAttach&&upload){event.preventDefault();setDragging(true);}},onDragLeave:(event:React.DragEvent)=>{if(!event.currentTarget.contains(event.relatedTarget as Node))setDragging(false);},
  onDrop:(event:React.DragEvent)=>{event.preventDefault();setDragging(false);if(event.dataTransfer.files.length)choose(Array.from(event.dataTransfer.files));}};
 // CP-BOARD-POLISH-03: one toolbar as in the reference: Add file, search, the two
 // views and download. The same signed reads, uploads and checks as before.
 return <div className={"bu-files"+(dragging?" is-dragging":"")} {...drop}>
  <div className="bu-file-bar">
   {canAttach&&upload&&<BoardUpdateAttachmentPicker split list={false} inputLabel="Choose item files" buttonLabel="Add file" files={chosen} busy={busy} onChoose={choose} onRemove={()=>{}}/>}
   {setQuery&&<label className="bu-file-search"><Search size={16} aria-hidden="true"/><input type="search" aria-label="Search files" placeholder="Search for files" value={query} maxLength={160} onChange={event=>setQuery(event.target.value)}/></label>}
   <span className="bu-file-bar-space"/>
   <div className="bu-file-views" role="group" aria-label="File presentation"><button type="button" aria-label="Grid view" title="Grid view" aria-pressed={view==="grid"} onClick={()=>setView("grid")}><Grid2X2 size={17} aria-hidden="true"/></button><button type="button" aria-label="List view" title="List view" aria-pressed={view==="list"} onClick={()=>setView("list")}><LayoutList size={17} aria-hidden="true"/></button></div>
   <button type="button" className="bu-file-download" aria-label={selection.length?`Download selected (${selection.length})`:"Download all as ZIP"} title={selection.length?`Download ${selection.length} selected as ZIP`:"Download all as ZIP"} disabled={!batch.length||!!pending||batchBytes>workspaceArchiveLimit} onClick={()=>void performRead(batch,"archive")}><Download size={18} aria-hidden="true"/></button>
  </div>
  {canAttach&&upload&&<input ref={fileInput} type="file" multiple className="bu-sr" aria-label="Choose files to add" tabIndex={-1} disabled={busy} onChange={event=>{const picked=Array.from(event.target.files??[]);if(picked.length)choose(picked);event.target.value="";}}/>}
  {batchBytes>workspaceArchiveLimit&&<small className="bu-file-message">Select a smaller batch (up to 100 MB at a time).</small>}
  {!!chosen.length&&<div className="bu-file-pending">
   <ul aria-label="Files to upload">{chosen.map(file=><li key={file.id}><FileText size={16} aria-hidden="true"/><span title={file.fileName}>{file.fileName}</span><small>{size(file.sizeBytes)}</small>
    <button type="button" className="bu-attached-remove" disabled={!!pending||uncertain||mayHaveStaged.current} aria-label={"Remove "+file.fileName} onClick={()=>{const next=choiceRef.current.filter(item=>item.id!==file.id);choiceRef.current=next;setChosen(next);if(!next.length)requestId.current=null;}}><X size={14} aria-hidden="true"/></button></li>)}</ul>
   {progress&&<p className="bu-attachment-progress" role="status">Verified {progress.done} of {progress.total} files.</p>}
   <div className="bu-file-pending-actions"><button className="bu-primary" type="button" disabled={!!pending} onClick={()=>void uploadSelected()}>{pending==="upload"?"Uploading…":uncertain||stagedFailure?"Retry same upload":"Upload files"}</button><button className="bu-secondary" type="button" disabled={!!pending||uncertain} onClick={()=>void clearPending()}>Remove selected files</button></div>
  </div>}
  {!!files.length&&<div className="bu-file-count"><label><input type="checkbox" checked={all} disabled={!selectable||!!pending} onChange={toggleAll}/> Select all</label><span>{visible.length} of {files.length} files</span></div>}
  {visible.length?<ul className={"bu-workspace-list bu-file-"+view}>{visible.map(file=><li key={file.id}>
   <label className="bu-file-check"><input type="checkbox" checked={selected.has(file.id)} disabled={!!pending} onChange={()=>toggle(file.id)} aria-label={"Select "+file.fileName}/></label>
   <div className="bu-file-type">{safeImages.has(file.mimeType)?<Image size={30} aria-hidden="true"/>:<FileText size={30} aria-hidden="true"/>}</div>
   <div className="bu-workspace-meta"><strong>{file.fileName}</strong><small>{size(file.sizeBytes)} · {file.authorName}</small><small><time dateTime={file.createdAt}>{dateTime.format(new Date(file.createdAt))}</time></small></div>
   <div className="bu-file-actions">{isPreviewable(file)&&<button type="button" className="bu-icon" disabled={!!pending} aria-label={"Preview "+file.fileName} onClick={()=>void performRead([file],"preview")}><Eye size={18}/></button>}
    <button className="bu-icon" type="button" disabled={!!pending} aria-label={"Download "+file.fileName} onClick={()=>void performRead([file],"download")}><Download size={18}/></button>
    {file.updateId&&openUpdate&&<button className="bu-secondary" type="button" disabled={!!pending} onClick={()=>openUpdate(file.updateId!)}>Open update</button>}
   </div>
  </li>)}</ul>:query&&files.length?<div className="bu-state bu-empty"><h3>No matching files</h3><p>Try a different search.</p></div>
  :!chosen.length&&<div className="bu-files-empty"><FilesArt/>
   <h3>Drag &amp; drop or {canAttach&&upload?<button type="button" className="bu-files-link" disabled={busy} onClick={()=>fileInput.current?.click()}>add files here</button>:"add files here"}</h3>
   <p>Upload, comment and review all files in this item to easily collaborate in context</p>
   {canAttach&&upload&&<button type="button" className="bu-primary bu-files-add" disabled={busy} onClick={()=>fileInput.current?.click()}><Plus size={18} aria-hidden="true"/>Add file</button>}
  </div>}
  {preview&&comments?<BoardFileComments key={preview.file.id} file={preview.file} focusId={target?.fileId===preview.file.id?target.commentId:undefined} url={preview.url} text={preview.text} pdfBlob={preview.pdfBlob} current={current} close={closePreview} callbacks={{...comments,onChanged:()=>{comments.onChanged?.();refresh();}}} canEdit={canAttach}/>:preview&&<section className="bu-file-preview" aria-label="File preview"><header><strong>{preview.file.fileName}</strong><button className="bu-icon" type="button" aria-label="Close preview" onClick={closePreview}><X size={20}/></button></header>
   {preview.text!==undefined?<pre>{preview.text}</pre>:preview.file.mimeType==="application/pdf"?<iframe src={preview.url} title={preview.file.fileName} sandbox=""/>:safeVideos.has(preview.file.mimeType)?<video src={preview.url} controls playsInline preload="metadata"/>:<img src={preview.url} alt={preview.file.fileName}/>}</section>}
  {!!pending&&pending!=="upload"&&<p className="bu-feedback" role="status">{pending==="archive"?"Preparing ZIP…":pending==="cleanup"?"Removing pending files…":"Reading signed file…"}</p>}
  {feedback&&<p className="bu-feedback" role="status">{feedback}</p>}
 </div>;
}

/** An empty Files tab. Our own drawing: a page, a picture and a play tile. */
function FilesArt(){
 return <svg className="bu-files-art" data-aps-dark-skip="" width="150" height="110" viewBox="0 0 150 110" aria-hidden="true">
  <rect x="20" y="22" width="34" height="34" rx="6" fill="#fdcb3c"/><path d="M33 31v16l13-8z" fill="#fff"/>
  <rect x="10" y="52" width="52" height="40" rx="5" fill="#cfe3ff"/><path d="M14 88 30 68l10 12 7-8 12 16z" fill="#00c875"/><circle cx="22" cy="62" r="4" fill="#fff"/>
  <rect x="58" y="30" width="40" height="52" rx="5" fill="none" stroke="#323338" strokeWidth="1.6" strokeDasharray="4 4"/>
  <path d="M76 14h36l14 14v56a4 4 0 0 1-4 4H76a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4z" fill="#6161ff"/><path d="M112 14v14h14" fill="#a3a3ff"/>
  <path d="M86 40h26M86 50h26M86 60h18" stroke="#fff" strokeWidth="3" strokeLinecap="round"/>
  <path d="M120 8l4-6M128 14l6-2M126 4l2-3" stroke="#323338" strokeWidth="1.6" strokeLinecap="round"/>
 </svg>;
}
