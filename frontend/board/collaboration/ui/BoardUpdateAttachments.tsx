import {useRef, useState} from "react";
import {useEffect} from "react";
import {Box, ChevronDown, Cloud, Download, FileText, HardDrive, Monitor, Paperclip, X} from "lucide-react";
import {useMemo} from "react";
export type SelectedUpdateFile = { id: string; file: File; fileName: string; mimeType: string; sizeBytes: number };
export type SignedUpdateAttachment = {id:string; storagePath:string; fileName:string; mimeType:string; sizeBytes:number; sha256:string};
function formattedSize(bytes:number) {
  if(bytes<1024)return bytes+" B";
  if(bytes<1024*1024)return (bytes/1024).toFixed(1)+" KB";
  return (bytes/(1024*1024)).toFixed(1)+" MB";
}
/** Revision 148: the reference "Add file" menu. Only From Computer uploads today;
 * the cloud sources need their own connection first. */
const CLOUD_SOURCES:[string,typeof Box][]=[["From Google Drive",HardDrive],["From Dropbox",Box],["From Box",Box],["From OneDrive & SharePoint",Cloud]];
export function BoardUpdateAttachmentPicker({files,busy,progress,onChoose,onRemove,inputLabel="Choose update attachments",buttonLabel="Attach files",list=true,split=false}:{
 files:SelectedUpdateFile[];busy:boolean;progress?:{done:number;total:number};
 onChoose(files:File[]):void;onRemove(id:string):void;inputLabel?:string;buttonLabel?:string;
 /** False when the composer shows the chosen files itself, so the tools row never moves. */
 list?:boolean;
 /** "Add file" opens the computer at once, and its arrow opens the other sources. */
 split?:boolean;
}){
 const input=useRef<HTMLInputElement>(null);
 const holder=useRef<HTMLDivElement>(null);
 const [menu,setMenu]=useState(false);
 useEffect(()=>{
  if(!menu)return;
  const away=(event:PointerEvent)=>{if(!holder.current?.contains(event.target as Node))setMenu(false);};
  const keys=(event:KeyboardEvent)=>{if(event.key==="Escape"){event.stopPropagation();setMenu(false);}};
  document.addEventListener("pointerdown",away,true);document.addEventListener("keydown",keys,true);
  return()=>{document.removeEventListener("pointerdown",away,true);document.removeEventListener("keydown",keys,true);};
 },[menu]);
 return <div className="bu-attachment-picker" ref={holder}>
   <input ref={input} type="file" multiple className="bu-sr" aria-label={inputLabel} disabled={busy} tabIndex={-1}
     onChange={event=>{const selected=Array.from(event.target.files??[]);if(selected.length)onChoose(selected);event.target.value="";}}/>
   {split?<span className="bu-attach-split"><button type="button" className="bu-attach-main" disabled={busy} onClick={()=>input.current?.click()}>{buttonLabel}</button>
     <button type="button" className="bu-attach-caret" disabled={busy} aria-haspopup="menu" aria-expanded={menu} aria-label="More ways to add a file" onClick={()=>setMenu(open=>!open)}><ChevronDown size={16} aria-hidden="true"/></button></span>
   :<button type="button" className="bu-secondary bu-attach-button" disabled={busy} aria-haspopup="menu" aria-expanded={menu} title="Add file"
     onClick={()=>setMenu(open=>!open)}><Paperclip size={16} aria-hidden="true"/><span className="bu-tool-label">{buttonLabel}</span></button>}
   {menu&&<ul className="bu-attach-menu" data-aps-dark-skip="" role="menu" aria-label="Add file from">
     <li role="none"><button type="button" role="menuitem" onClick={()=>{setMenu(false);input.current?.click();}}><Monitor size={16} aria-hidden="true"/>From Computer</button></li>
     {CLOUD_SOURCES.map(([label,Icon])=><li role="none" key={label}><button type="button" role="menuitem" aria-disabled="true" title={label+" needs to be connected first"}
       onClick={event=>event.preventDefault()}><Icon size={16} aria-hidden="true"/>{label}</button></li>)}
   </ul>}
   {list&&!!files.length&&<ul className="bu-attachment-list" aria-label="Selected attachments">{files.map(file=><li key={file.id}>
     <FileText size={17} aria-hidden="true"/><div className="bu-attachment-meta"><strong title={file.fileName}>{file.fileName}</strong><small>{formattedSize(file.sizeBytes)}</small></div>
     <button type="button" className="bu-icon bu-attach-action" disabled={busy} onClick={()=>onRemove(file.id)} aria-label={"Remove "+file.fileName}><X size={17} aria-hidden="true"/></button>
   </li>)}</ul>}
   {list&&progress&&<p className="bu-attachment-progress" role="status">Verified {progress.done} of {progress.total} files.</p>}
 </div>;
}
export function BoardUpdateAttachmentList({files,onDownload}:{
 files:SignedUpdateAttachment[];onDownload(file:SignedUpdateAttachment):Promise<void>;
}){
 const [pending,setPending]=useState<string|null>(null);
 const pendingRef=useRef(false);
 const [feedback,setFeedback]=useState<{id:string;message:string}|null>(null);
 async function download(file:SignedUpdateAttachment){
  if(pendingRef.current)return;
  pendingRef.current=true;setPending(file.id);setFeedback(null);
  try{await onDownload(file);}
  catch{setFeedback({id:file.id,message:"The private attachment could not be downloaded and verified. Please try again."});}
  finally{pendingRef.current=false;setPending(null);}
 }
 if(!files.length)return null;
 return <ul className="bu-attachment-list" aria-label="Update attachments">{files.map(file=><li key={file.id}>
  <FileText size={17} aria-hidden="true"/><div className="bu-attachment-meta"><strong title={file.fileName}>{file.fileName}</strong><small>{formattedSize(file.sizeBytes)}</small>
   {feedback?.id===file.id&&<p role="status" className="bu-feedback">{feedback.message}</p>}</div>
  <button type="button" className="bu-icon bu-attach-action" disabled={pending!==null} aria-label={"Download "+file.fileName} onClick={()=>void download(file)}><Download size={17} aria-hidden="true"/></button>
 </li>)}</ul>;
}

/** Chosen files as links in the composer, as in the reference. A click opens the
 * local copy; nothing is uploaded until the update is posted (CP-BOARD-POLISH-03). */
export function BoardSelectedFileLinks({files,busy,progress,onRemove}:{
 files:SelectedUpdateFile[];busy:boolean;progress?:{done:number;total:number};onRemove(id:string):void;
}){
 const urls=useMemo(()=>new Map(files.map(file=>[file.id,URL.createObjectURL(file.file)])),[files]);
 useEffect(()=>()=>{for(const url of urls.values())URL.revokeObjectURL(url);},[urls]);
 if(!files.length&&!progress)return null;
 return <div className="bu-attached-links">
  {!!files.length&&<ul aria-label="Attached files">{files.map(file=><li key={file.id}>
   {/^image\/(?:png|jpeg|webp|gif)$/.test(file.mimeType)&&<img className="bu-attached-picture" src={urls.get(file.id)} alt="" draggable={false}/>}
   <a href={urls.get(file.id)} target="_blank" rel="noopener noreferrer" title={file.fileName+" · "+formattedSize(file.sizeBytes)}>{file.fileName}</a>
   <button type="button" className="bu-attached-remove" disabled={busy} onClick={()=>onRemove(file.id)} aria-label={"Remove "+file.fileName} title="Remove"><X size={14} aria-hidden="true"/></button>
  </li>)}</ul>}
  {progress&&<p className="bu-attachment-progress" role="status">Verified {progress.done} of {progress.total} files.</p>}
 </div>;
}
