import {useCallback,useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {ChevronLeft,ChevronRight,Download,FileText,X} from "lucide-react";
import {BoardUpdateAttachmentList,type SignedUpdateAttachment} from "./BoardUpdateAttachments";
import {attachmentPreviewFormat,isPdfDocument,parsePreviewCsv,readPreviewText} from "../../../apps/Chatroom/ui/preview-contract";
import {readOfficePreview,type OfficeSection} from "../../../apps/Chatroom/ui/office-preview";
import {openPortablePdf,renderPortablePdfPage,type PortablePdf} from "../../../apps/Chatroom/ui/portable-pdf-preview";

/** CP-BOARD-SHARING-13: files on an update show what is inside them, as in the
 * reference. The bytes come from the same signed, verified download as before;
 * documents are read in the browser and nothing is sent to another service. */
export type PreviewSource={load:(file:SignedUpdateAttachment)=>Promise<Blob>;download:(file:SignedUpdateAttachment)=>Promise<void>;pdfAssetBase?:string};
export type PreviewContent=Content;
type Content={kind:"image";url:string}|{kind:"video";url:string}|{kind:"pdf";blob:Blob}|{kind:"sections";sections:OfficeSection[]}|{kind:"text";text:string};
const IMAGES=new Set(["image/png","image/jpeg","image/webp","image/gif","image/avif","image/bmp"]),VIDEOS=new Set(["video/mp4","video/webm"]);
const LIMIT=20*1024*1024;
const size=(bytes:number)=>bytes<1024?bytes+" B":bytes<1048576?(bytes/1024).toFixed(1)+" KB":(bytes/1048576).toFixed(1)+" MB";

export function previewKind(file:Pick<SignedUpdateAttachment,"fileName"|"mimeType"|"sizeBytes">):"image"|"video"|"pdf"|"text"|"csv"|"office"|null{
 if(!file.sizeBytes||file.sizeBytes>LIMIT)return null;
 if(VIDEOS.has(file.mimeType))return "video";
 const format=attachmentPreviewFormat({name:file.fileName,contentType:file.mimeType,kind:"file"} as Parameters<typeof attachmentPreviewFormat>[0]);
 if(format.kind==="image")return IMAGES.has(format.mime)?"image":null;
 return format.kind==="unsupported"?null:format.kind;
}
export async function readPreviewContent(file:Pick<SignedUpdateAttachment,"fileName"|"mimeType"|"sizeBytes">,blob:Blob,signal:AbortSignal,pdfAssetBase?:string):Promise<Content>{
 const kind=previewKind(file);
 if(kind==="image"||kind==="video"){
  const format=attachmentPreviewFormat({name:file.fileName,contentType:file.mimeType,kind:"file"} as Parameters<typeof attachmentPreviewFormat>[0]);
  return {kind,url:URL.createObjectURL(new Blob([blob],{type:kind==="image"&&"mime" in format?format.mime:file.mimeType}))};
 }
 if(kind==="pdf"){if(!(await isPdfDocument(blob)))throw Error("Not a PDF.");return {kind,blob};}
 if(kind==="text")return {kind,text:(await readPreviewText(blob)).text};
 if(kind==="csv")return {kind:"sections",sections:[{title:file.fileName,paragraphs:[],rows:parsePreviewCsv((await readPreviewText(blob)).text).rows}]};
 if(kind==="office")return {kind:"sections",sections:await readOfficePreview(blob,file.fileName,signal,pdfAssetBase&&new URL("../",pdfAssetBase).href)};
 throw Error("Preview unavailable.");
}
/** Reads a file once it is near the visible area. */
function useContent(file:SignedUpdateAttachment,source:PreviewSource,wanted:boolean){
 const [content,setContent]=useState<Content|null>(null),[failed,setFailed]=useState(false);
 const load=useRef(source.load);load.current=source.load;
 useEffect(()=>{
  if(!wanted)return;
  const stop=new AbortController();let made:Content|null=null;
  setFailed(false);
  void load.current(file).then(blob=>readPreviewContent(file,blob,stop.signal,source.pdfAssetBase)).then(next=>{
   made=next;
   if(stop.signal.aborted){if("url" in next)URL.revokeObjectURL(next.url);return;}
   setContent(next);
  }).catch(()=>{if(!stop.signal.aborted)setFailed(true);});
  return()=>{stop.abort();if(made&&"url" in made)URL.revokeObjectURL(made.url);setContent(null);};
 },[file.id,file.storagePath,wanted]);
 return {content,failed,fail:()=>setFailed(true)};
}

function PdfPages({blob,pages,assetsBase,onFail,label}:{blob:Blob;pages:number;assetsBase?:string;onFail:()=>void;label:string}){
 const [pdf,setPdf]=useState<PortablePdf|null>(null),fail=useRef(onFail);fail.current=onFail;
 useEffect(()=>{
  const stop=new AbortController();
  void openPortablePdf(blob,stop.signal,assetsBase).then(next=>{if(!stop.signal.aborted)setPdf(next);}).catch(()=>{if(!stop.signal.aborted)fail.current();});
  return()=>{stop.abort();setPdf(null);};
 },[blob,assetsBase]);
 if(!pdf)return <div className="bu-preview-wait" role="status"><span className="bu-sr">Opening {label}</span></div>;
 const total=pdf.document.numPages;
 return <>{Array.from({length:Math.min(pages,total)},(_,index)=><PdfPage key={index} pdf={pdf} page={index+1} label={label} onFail={()=>{if(!index)fail.current();}}/>)}
  {pages>1&&total>pages&&<p className="bu-preview-note">Showing the first {pages} of {total} pages. Download the file to read the rest.</p>}</>;
}
function PdfPage({pdf,page,label,onFail}:{pdf:PortablePdf;page:number;label:string;onFail:()=>void}){
 const canvas=useRef<HTMLCanvasElement>(null),[near,setNear]=useState(page===1),fail=useRef(onFail);fail.current=onFail;
 useEffect(()=>{
  if(near||!canvas.current)return;
  const observer=new IntersectionObserver(rows=>{if(rows.some(row=>row.isIntersecting)){setNear(true);observer.disconnect();}},{rootMargin:"600px"});
  observer.observe(canvas.current);return()=>observer.disconnect();
 },[near]);
 useEffect(()=>{
  if(!near||!canvas.current)return;
  const stop=new AbortController();
  void renderPortablePdfPage(pdf,page,150,canvas.current,stop.signal).catch(()=>{if(!stop.signal.aborted)fail.current();});
  return()=>stop.abort();
 },[pdf,page,near]);
 return <canvas ref={canvas} className="bu-preview-page" role="img" aria-label={label+", page "+page}/>;
}
const columnName=(index:number)=>{let name="";for(let n=index+1;n>0;n=Math.floor((n-1)/26))name=String.fromCharCode(65+(n-1)%26)+name;return name;};
export function PreviewSection({section,rows,paragraphs}:{section:OfficeSection;rows:number;paragraphs:number}){
 if(section.rows){
  const shown=section.rows.slice(0,rows),columns=Math.min(Math.max(1,...shown.map(row=>row.length)),rows>40?100:12);
  if(!shown.length)return <p className="bu-preview-note">This sheet is empty.</p>;
  return <div className="bu-preview-sheet"><table><thead><tr><th aria-hidden="true"/>{Array.from({length:columns},(_,i)=><th key={i} scope="col">{columnName(i)}</th>)}</tr></thead>
   <tbody>{shown.map((row,r)=><tr key={r}><th scope="row">{r+1}</th>{Array.from({length:columns},(_,c)=><td key={c}>{row[c]??""}</td>)}</tr>)}</tbody></table></div>;
 }
 const text=section.paragraphs.filter((line,index,all)=>line.trim()||all[index-1]?.trim());
 return <div className="bu-preview-text">{text.length?text.slice(0,paragraphs).map((line,index)=><p key={index}>{line||"\u00a0"}</p>):<p className="bu-preview-note">No text on this page.</p>}</div>;
}
function Rendered({file,content,source,full,section=0,onFail}:{file:SignedUpdateAttachment;content:Content;source:PreviewSource;full:boolean;section?:number;onFail:()=>void}){
 if(content.kind==="image")return <img src={content.url} alt={file.fileName} draggable={false} onError={onFail}/>;
 if(content.kind==="video")return <video src={content.url} controls playsInline preload="metadata" aria-label={file.fileName} onError={onFail}/>;
 if(content.kind==="pdf")return <PdfPages blob={content.blob} pages={full?60:1} assetsBase={source.pdfAssetBase} onFail={onFail} label={file.fileName}/>;
 if(content.kind==="text")return <pre className="bu-preview-plain">{full?content.text:content.text.split("\n").slice(0,30).join("\n").slice(0,4000)}</pre>;
 return <PreviewSection section={content.sections[section]??content.sections[0]} rows={full?1000:12} paragraphs={full?1000:16}/>;
}

function Viewer({files,start,source,close}:{files:SignedUpdateAttachment[];start:number;source:PreviewSource;close:()=>void}){
 const [index,setIndex]=useState(start),[section,setSection]=useState(0),[saving,setSaving]=useState(false),[error,setError]=useState("");
 const file=files[index],{content,failed,fail}=useContent(file,source,true);
 const box=useRef<HTMLDivElement>(null),latest=useRef(close);latest.current=close;
 const move=useCallback((step:number)=>{setSection(0);setError("");setIndex(now=>Math.max(0,Math.min(files.length-1,now+step)));},[files.length]);
 useEffect(()=>{
  const opener=document.activeElement as HTMLElement|null;
  box.current?.querySelector<HTMLElement>("[data-viewer-close]")?.focus({preventScroll:true});
  const keys=(event:KeyboardEvent)=>{
   if(event.key==="Escape"){event.preventDefault();event.stopPropagation();latest.current();return;}
   if((event.key==="ArrowLeft"||event.key==="ArrowRight")&&!(event.target as Element).closest?.("video,.bu-preview-sheet")){event.preventDefault();event.stopPropagation();move(event.key==="ArrowLeft"?-1:1);return;}
   if(event.key!=="Tab"||!box.current)return;
   const list=[...box.current.querySelectorAll<HTMLElement>("button:not(:disabled),video,[tabindex='0']")].filter(node=>node.getClientRects().length);
   if(!list.length)return;
   const at=list.indexOf(document.activeElement as HTMLElement);
   if(at<0||(event.shiftKey?at===0:at===list.length-1)){event.preventDefault();event.stopPropagation();(event.shiftKey?list[list.length-1]:list[0]).focus();}
  };
  document.addEventListener("keydown",keys,true);
  return()=>{document.removeEventListener("keydown",keys,true);if(opener?.isConnected)opener.focus({preventScroll:true});};
 },[move]);
 async function save(){
  if(saving)return;setSaving(true);setError("");
  try{await source.download(file);}catch{setError("The file could not be downloaded. Try again.");}finally{setSaving(false);}
 }
 const sections=content?.kind==="sections"?content.sections:[];
 const host=document.querySelector(".board-updates-backdrop")??document.body;
 return createPortal(<div ref={box} className="bu-viewer" role="dialog" aria-modal="true" aria-label={file.fileName} data-aps-dark-skip="" onClick={event=>event.stopPropagation()}>
  <header><strong title={file.fileName}>{file.fileName}</strong><small>{size(file.sizeBytes)}{files.length>1?" · "+(index+1)+" of "+files.length:""}</small>
   <button type="button" disabled={saving} aria-label={"Download "+file.fileName} title="Download" onClick={()=>void save()}><Download size={18} aria-hidden="true"/></button>
   <button type="button" data-viewer-close="" aria-label="Close preview" title="Close" onClick={close}><X size={20} aria-hidden="true"/></button></header>
  {sections.length>1&&<nav aria-label="Pages in this file">{sections.map((row,at)=><button type="button" key={at} aria-pressed={at===section} onClick={()=>setSection(at)}>{row.title}</button>)}</nav>}
  <div className={"bu-viewer-body is-"+(content?.kind??"loading")} tabIndex={0} aria-label="File content" onClick={event=>{if(event.target===event.currentTarget)close();}}>
   {failed?<div className="bu-viewer-message"><FileText size={34} aria-hidden="true"/><p>This file can't be shown here. Download it to open it.</p></div>
    :content?<Rendered file={file} content={content} source={source} full section={section} onFail={fail}/>:<p className="bu-viewer-message" role="status">Opening…</p>}
  </div>
  {files.length>1&&<><button type="button" className="bu-viewer-step is-previous" disabled={!index} aria-label="Previous file" onClick={()=>move(-1)}><ChevronLeft size={24} aria-hidden="true"/></button>
   <button type="button" className="bu-viewer-step is-next" disabled={index===files.length-1} aria-label="Next file" onClick={()=>move(1)}><ChevronRight size={24} aria-hidden="true"/></button></>}
  {error&&<p className="bu-viewer-error" role="alert">{error}</p>}
 </div>,host);
}

function PreviewCard({file,source,open}:{file:SignedUpdateAttachment;source:PreviewSource;open:()=>void}){
 const kind=previewKind(file),holder=useRef<HTMLDivElement>(null),[near,setNear]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState("");
 const {content,failed,fail}=useContent(file,source,near&&!!kind);
 useEffect(()=>{
  if(!holder.current||!kind)return;
  if(typeof IntersectionObserver==="undefined"){setNear(true);return;}
  const observer=new IntersectionObserver(rows=>{if(rows.some(row=>row.isIntersecting)){setNear(true);observer.disconnect();}},{rootMargin:"200px"});
  observer.observe(holder.current);return()=>observer.disconnect();
 },[kind]);
 if(!kind||failed)return <BoardUpdateAttachmentList files={[file]} onDownload={source.download}/>;
 async function save(){
  if(saving)return;setSaving(true);setError("");
  try{await source.download(file);}catch{setError("The file could not be downloaded. Try again.");}finally{setSaving(false);}
 }
 return <div ref={holder} className={"bu-preview is-"+kind} data-file-preview={file.id}>
  {kind==="video"?<div className="bu-preview-media">{content&&<Rendered file={file} content={content} source={source} full={false} onFail={fail}/>}</div>
   :<button type="button" className="bu-preview-media" aria-label={"Preview "+file.fileName} disabled={!content} onClick={open}>{content?<Rendered file={file} content={content} source={source} full={false} onFail={fail}/>:<span className="bu-preview-wait"/>}</button>}
  <div className="bu-preview-caption"><FileText size={15} aria-hidden="true"/><strong title={file.fileName}>{file.fileName}</strong><small>{size(file.sizeBytes)}</small>
   <button type="button" className="bu-icon" disabled={saving} aria-label={"Download "+file.fileName} title="Download" onClick={()=>void save()}><Download size={16} aria-hidden="true"/></button></div>
  {error&&<p className="bu-feedback" role="status">{error}</p>}
 </div>;
}
/** Files under an update or reply. A file that cannot be shown keeps its plain row. A
 * picture that is already inside the text is not repeated; clicking it opens the same viewer,
 * and its own button downloads it. */
export function BoardAttachmentPreviews({files,source,inlineKeys=[]}:{files?:SignedUpdateAttachment[];source:PreviewSource;inlineKeys?:string[]}){
 const [open,setOpen]=useState<number|null>(null),holder=useRef<HTMLDivElement>(null);
 const all=files??[],inline=(file:SignedUpdateAttachment)=>inlineKeys.some(key=>file.storagePath.endsWith("-"+key));
 const shown=all.filter(file=>!inline(file));
 const viewable=[...all.filter(inline),...shown].filter(file=>{const kind=previewKind(file);return kind&&kind!=="video";});
 const latest=useRef(viewable);latest.current=viewable;
 const download=useRef(source.download);download.current=source.download;
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
  const scope=holder.current?.parentElement;
  if(!scope||!inlineKeys.length)return;
  const click=(event:Event)=>{
   const button=(event.target as Element).closest?.(".bu-inline-open,.bu-inline-save"),key=button?.closest<HTMLElement>("[data-inline-image]")?.dataset.inlineImage;
   const at=key?latest.current.findIndex(file=>file.storagePath.endsWith("-"+key)):-1;
   if(at<0)return;
   if(button!.classList.contains("bu-inline-open")){setOpen(at);return;}
   setFailed(false);void download.current(latest.current[at]).catch(()=>setFailed(true));
  };
  scope.addEventListener("click",click);return()=>scope.removeEventListener("click",click);
 },[inlineKeys.length]);
 if(!all.length)return null;
 return <><div ref={holder} className="bu-previews" hidden={!shown.length}>{shown.map(file=><PreviewCard key={file.id} file={file} source={source} open={()=>setOpen(viewable.findIndex(row=>row.id===file.id))}/>)}</div>
  {failed&&<p className="bu-feedback" role="status">The file could not be downloaded. Try again.</p>}
  {open!==null&&open>=0&&<Viewer files={viewable} start={open} source={source} close={()=>setOpen(null)}/>}</>;
}
