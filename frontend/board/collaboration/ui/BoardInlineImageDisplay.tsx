import {createContext,useContext,useEffect,useRef,useState} from "react";
import {Download,ImageOff} from "lucide-react";
import type {SelectedUpdateFile,SignedUpdateAttachment} from "./BoardUpdateAttachments";
export type InlineImageAttrs={fileKey:string;width:number;alt:string};
export type InlineImageResolver=(key:string)=>Blob|null|Promise<Blob|null>;
export const INLINE_IMAGE_TYPES=["image/png","image/jpeg","image/webp","image/gif"];
export function resolveSignedImage(files:SignedUpdateAttachment[]|undefined,key:string,download?:(file:SignedUpdateAttachment)=>Promise<Blob>):Promise<Blob|null>{
 const matches=(files??[]).filter(file=>file.storagePath.endsWith("-"+key)&&INLINE_IMAGE_TYPES.includes(file.mimeType));
 if(matches.length!==1||!download)return Promise.resolve(null);
 const file=matches[0];
 return download(file).then(blob=>new Blob([blob],{type:file.mimeType}));
}
export function inlineMediaDraft(files:SelectedUpdateFile[],key:string):Blob|null{
 const file=files.find(item=>item.id===key&&INLINE_IMAGE_TYPES.includes(item.mimeType));return file?.file??null;
}
export function useImageURL(key:string,resolver:InlineImageResolver|undefined,enabled:boolean){
 const [url,setURL]=useState<string|null>(null),[failed,setFailed]=useState(false);
 const resolverRef=useRef(resolver);resolverRef.current=resolver;
 useEffect(()=>{
  if(!enabled||!resolverRef.current)return;
  let active=true,created:string|null=null;
  setURL(null);setFailed(false);
  Promise.resolve().then(()=>resolverRef.current?.(key)).then(blob=>{
    if(!active)return;
    if(!blob||!INLINE_IMAGE_TYPES.includes(blob.type)){setFailed(true);return;}
    created=URL.createObjectURL(blob);setURL(created);
  }).catch(()=>{if(active)setFailed(true);});
  return()=>{active=false;if(created)URL.revokeObjectURL(created);};
 },[key,enabled]);
 return {url,failed,setFailed};
}
/** On where BoardAttachmentPreviews beside the text opens and downloads its pictures. */
export const InlineImageControls=createContext(false);
/** No network read until an already-authorized rendered message approaches view. */
export function BoardInlineImage({attrs,resolve}:{attrs:InlineImageAttrs;resolve?:InlineImageResolver}){
 const target=useRef<HTMLSpanElement>(null),[visible,setVisible]=useState(false),controls=useContext(InlineImageControls);
 useEffect(()=>{
  if(!target.current||!resolve)return;
  if(typeof IntersectionObserver==="undefined"){setVisible(true);return;}
  const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){setVisible(true);observer.disconnect();}},{rootMargin:"80px"});
  observer.observe(target.current);return()=>observer.disconnect();
 },[!!resolve,attrs.fileKey]);
 const {url,failed,setFailed}=useImageURL(attrs.fileKey,resolve,visible);
 return <span ref={target} className="bu-inline-image" data-inline-image={attrs.fileKey} style={{width:attrs.width+"%"}}>
  {url&&!failed?<><img src={url} alt={attrs.alt||"Inline image"} draggable={false} onError={()=>setFailed(true)}/>
   {controls&&<><button type="button" className="bu-inline-open" aria-label={"Preview "+(attrs.alt||"image")}/>
   <button type="button" className="bu-inline-save" title="Download"><Download size={16} aria-hidden="true"/><span className="bu-sr">Download {attrs.alt||"image"}</span></button></>}</>:<span className="bu-inline-image-placeholder"><ImageOff size={17}/>{failed?"Image unavailable":"Inline image"}{attrs.alt?" · "+attrs.alt:""}</span>}
 </span>;
}
