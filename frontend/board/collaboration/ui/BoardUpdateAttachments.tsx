import {useRef, useState} from "react";
import {Download, FileText, Paperclip, X} from "lucide-react";
export type SelectedUpdateFile = { id: string; file: File; fileName: string; mimeType: string; sizeBytes: number };
export type SignedUpdateAttachment = {id:string; storagePath:string; fileName:string; mimeType:string; sizeBytes:number; sha256:string};
function formattedSize(bytes:number) {
  if(bytes<1024)return bytes+" B";
  if(bytes<1024*1024)return (bytes/1024).toFixed(1)+" KB";
  return (bytes/(1024*1024)).toFixed(1)+" MB";
}
export function BoardUpdateAttachmentPicker({files,busy,progress,onChoose,onRemove,inputLabel="Choose update attachments",buttonLabel="Attach files"}:{
 files:SelectedUpdateFile[];busy:boolean;progress?:{done:number;total:number};
 onChoose(files:File[]):void;onRemove(id:string):void;inputLabel?:string;buttonLabel?:string;
}){
 const input=useRef<HTMLInputElement>(null);
 return <div className="bu-attachment-picker">
   <input ref={input} type="file" multiple className="bu-sr" aria-label={inputLabel} disabled={busy} tabIndex={-1}
     onChange={event=>{const selected=Array.from(event.target.files??[]);if(selected.length)onChoose(selected);event.target.value="";}}/>
   <button type="button" className="bu-secondary bu-attach-button" disabled={busy} onClick={()=>input.current?.click()}><Paperclip size={16} aria-hidden="true"/>{buttonLabel}</button>
   {!!files.length&&<ul className="bu-attachment-list" aria-label="Selected attachments">{files.map(file=><li key={file.id}>
     <FileText size={17} aria-hidden="true"/><div className="bu-attachment-meta"><strong title={file.fileName}>{file.fileName}</strong><small>{formattedSize(file.sizeBytes)}</small></div>
     <button type="button" className="bu-icon bu-attach-action" disabled={busy} onClick={()=>onRemove(file.id)} aria-label={"Remove "+file.fileName}><X size={17} aria-hidden="true"/></button>
   </li>)}</ul>}
   {progress&&<p className="bu-attachment-progress" role="status">Verified {progress.done} of {progress.total} files.</p>}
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
