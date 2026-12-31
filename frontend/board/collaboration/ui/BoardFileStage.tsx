import {useEffect,useImperativeHandle,useLayoutEffect,useRef,useState,type MouseEvent,type ReactNode,type Ref} from "react";
import {FileText} from "lucide-react";
import {openPortablePdf,renderPortablePdfPage,type PortablePdf} from "../../../apps/Chatroom/ui/portable-pdf-preview";
import {PreviewSection,previewKind,readPreviewContent,type PreviewContent} from "./BoardAttachmentPreview";
import type {FilePoint} from "./BoardFileThreads";
import type {FileComment} from "./BoardFileComments";

/** CP-BOARD-FILE-VIEWER-15: shows one file: pictures, video, PDF, Word with its layout,
 * and Excel, CSV, PowerPoint and text. Everything is read in the browser. */
export type StageFile={id:string;path:string;name:string;size:number;mime:string};
export type DocxLoader=()=>Promise<{renderBoardDocx(blob:Blob,host:HTMLElement,signal:AbortSignal):Promise<HTMLElement[]>}>;
export type StageInfo={kind:string;pages:number;page:number;canPoint:boolean;canRotate:boolean;canZoom:boolean;sections:string[];textOnly:boolean};
export type StageHandle={goTo(page:number):void;print():Promise<void>};
export const EMPTY_STAGE:StageInfo={kind:"loading",pages:0,page:1,canPoint:false,canRotate:false,canZoom:false,sections:[],textOnly:false};
const POINT_IMAGES=new Set(["image/png","image/jpeg","image/gif","image/webp"]);
const attachment=(file:StageFile)=>({fileName:file.name,mimeType:file.mime,sizeBytes:file.size});
export const isWord=(file:StageFile)=>/\.docx$/i.test(file.name);
export const stageKind=(file:StageFile)=>previewKind(attachment(file));
type Shown=PreviewContent|{kind:"docx";blob:Blob}|{kind:"none"};

function PdfSheet({pdf,page,width,ratio,rotate,near,scroller,onRatio,children,onPoint,pointing,label}:{pdf:PortablePdf;page:number;width:number;ratio:number;rotate:number;near:boolean;scroller:HTMLElement|null;onRatio:(ratio:number)=>void;children?:ReactNode;onPoint:(event:MouseEvent<HTMLDivElement>)=>void;pointing:boolean;label:string}){
 const canvas=useRef<HTMLCanvasElement>(null),box=useRef<HTMLDivElement>(null),[close,setClose]=useState(near),[own,setOwn]=useState(0),[failed,setFailed]=useState(false);
 const detail=width>1100?220:150,shape=own||ratio;
 useEffect(()=>{
  if(!box.current)return;
  const observer=new IntersectionObserver(rows=>setClose(rows.at(-1)!.isIntersecting),{root:scroller,rootMargin:"1400px 0px"});
  observer.observe(box.current);return()=>observer.disconnect();
 },[scroller]);
 useEffect(()=>{
  if(!close||!canvas.current)return;
  const stop=new AbortController(),target=canvas.current;
  void renderPortablePdfPage(pdf,page,detail,target,stop.signal).then(()=>{if(stop.signal.aborted)return;const next=target.height/target.width;setOwn(next);if(page===1)onRatio(next);}).catch(()=>{if(!stop.signal.aborted)setFailed(true);});
  return()=>stop.abort();
 },[pdf,page,close,detail]);
 return <Sheet boxRef={box} width={width} ratio={shape} rotate={rotate} page={page} onPoint={onPoint} pointing={pointing}>
  {close&&<canvas ref={canvas} role="img" aria-label={label+", page "+page}/>}{failed&&<p className="fv-note">This page could not be drawn. Download the file to read it.</p>}{children}</Sheet>;
}
/** A page or picture. Turned sideways it keeps its width on screen. */
function Sheet({boxRef,width,ratio,rotate,page,children,onPoint,pointing}:{boxRef?:Ref<HTMLDivElement>;width:number;ratio:number;rotate:number;page?:number;children:ReactNode;onPoint:(event:MouseEvent<HTMLDivElement>)=>void;pointing:boolean}){
 const sideways=rotate%180!==0,inner=sideways?width/ratio:width,height=sideways?width/ratio:width*ratio;
 return <div ref={boxRef} className="fv-sheet" data-fv-page={page} style={{width,height}}>
  <div className={"fv-sheet-inner"+(pointing?" is-pointing":"")} data-fv-point="" onClick={onPoint} style={{width:inner,height:inner*ratio,transform:"translate(-50%,-50%) rotate("+rotate+"deg)"}}>{children}</div></div>;
}
function Pins({comments,page,active,draft,select}:{comments:FileComment[];page?:number;active:string|null;draft:FilePoint|null;select:(comment:FileComment)=>void}){
 return <>{comments.filter(row=>row.pin!==null&&(page===undefined||(row.pageNumber??1)===page)).map(row=><button key={row.id} type="button" className={"fv-pin"+(row.resolved?" is-resolved":"")} aria-label={"Comment "+row.pin+" by "+row.authorName} aria-pressed={active===row.id} style={{left:(row.x??0)*100+"%",top:(row.y??0)*100+"%"}} onClick={event=>{event.stopPropagation();select(row);}}>{row.pin}</button>)}
  {draft&&(page===undefined||draft.pageNumber===page)&&<span className="fv-pin is-draft" style={{left:draft.x*100+"%",top:draft.y*100+"%"}} aria-hidden="true">+</span>}</>;
}

export function BoardFileStage({handle,file,blob,failed,zoom,fit,rotate,section,pointing,showPins,comments,active,draft,select,place,onInfo,pdfAssetBase,loadDocx}:{
 handle:Ref<StageHandle>;file:StageFile;blob:Blob|null;failed:boolean;zoom:number;fit:"width"|"page";rotate:number;section:number;pointing:boolean;showPins:boolean;comments:FileComment[];active:string|null;draft:FilePoint|null;
 select:(comment:FileComment)=>void;place:(point:FilePoint)=>void;onInfo:(info:Partial<StageInfo>)=>void;pdfAssetBase?:string;loadDocx?:DocxLoader;
}){
 const [shown,setShown]=useState<Shown|null>(null),[pdf,setPdf]=useState<PortablePdf|null>(null),[size,setSize]=useState({width:0,height:0}),[ratio,setRatio]=useState(1.294),[natural,setNatural]=useState<{width:number;height:number}|null>(null),[paper,setPaper]=useState(816);
 const scroll=useRef<HTMLDivElement>(null),word=useRef<HTMLDivElement>(null),wordPages=useRef<HTMLElement[]>([]),info=useRef(onInfo);info.current=onInfo;
 useLayoutEffect(()=>{
  const node=scroll.current;if(!node)return;
  const measure=()=>setSize({width:node.clientWidth,height:node.clientHeight});measure();
  const observer=new ResizeObserver(measure);observer.observe(node);return()=>observer.disconnect();
 },[]);
 // Read the bytes for what is inside them.
 useEffect(()=>{
  setShown(null);setPdf(null);setNatural(null);wordPages.current=[];scroll.current?.scrollTo(0,0);info.current(EMPTY_STAGE);
  if(failed||!stageKind(file)){setShown({kind:"none"});info.current({kind:"none"});return;}
  if(!blob)return;
  const stop=new AbortController();let made:PreviewContent|null=null;
  const show=(next:Shown,rest:Partial<StageInfo>)=>{if(stop.signal.aborted)return;setShown(next);info.current({kind:next.kind,...rest});};
  const other=()=>readPreviewContent(attachment(file),blob,stop.signal,pdfAssetBase).then(async next=>{
   made=next;if(stop.signal.aborted){if("url" in next)URL.revokeObjectURL(next.url);return;}
   if(next.kind==="pdf"){const opened=await openPortablePdf(next.blob,stop.signal,pdfAssetBase);if(stop.signal.aborted)return;setPdf(opened);show(next,{pages:opened.document.numPages,canPoint:file.mime==="application/pdf",canRotate:true,canZoom:true});}
   else if(next.kind==="image")show(next,{canPoint:POINT_IMAGES.has(file.mime),canRotate:true,canZoom:true});
   else if(next.kind==="video")show(next,{});
   else if(next.kind==="text")show(next,{canZoom:true});
   else show(next,{canZoom:true,sections:next.sections.map(row=>row.title),textOnly:/\.(?:docx?|pptx?|od[tp]|rtf)$/i.test(file.name)});
  });
  if(isWord(file)&&loadDocx)show({kind:"docx",blob},{canZoom:true});
  else void other().catch(()=>show({kind:"none"},{}));
  return()=>{stop.abort();if(made&&"url" in made)URL.revokeObjectURL(made.url);};
 },[file.id,file.path,blob,failed]);
 // Word pages are drawn by their own module, loaded for the first document.
 useEffect(()=>{
  if(shown?.kind!=="docx"||!word.current||!loadDocx)return;
  const stop=new AbortController();
  void loadDocx().then(module=>module.renderBoardDocx(shown.blob,word.current!,stop.signal)).then(pages=>{
   if(stop.signal.aborted)return;wordPages.current=pages;setPaper(Math.max(...pages.map(page=>page.offsetWidth),200));word.current?.setAttribute("data-ready","true");info.current({pages:pages.length});
  }).catch(()=>{if(stop.signal.aborted)return;
   // A document this module cannot draw still shows its text.
   void readPreviewContent(attachment(file),shown.blob,stop.signal,pdfAssetBase).then(next=>{if(stop.signal.aborted)return;setShown(next);info.current({kind:next.kind,sections:next.kind==="sections"?next.sections.map(row=>row.title):[],textOnly:true});}).catch(()=>{if(!stop.signal.aborted){setShown({kind:"none"});info.current({kind:"none"});}});
  });
  return()=>stop.abort();
 },[shown]);
 const room=Math.max(200,size.width-(size.width<700?16:112)),tall=Math.max(200,size.height-32);
 const sideways=rotate%180!==0;
 const pageWidth=(fit==="page"?Math.min(room,tall/(sideways?1/ratio:ratio)):Math.min(room,900))*zoom/100;
 const pictureBase=natural?Math.min(1,room/(sideways?natural.height:natural.width),tall/(sideways?natural.width:natural.height)):1;
 const wordScale=(fit==="page"?Math.min(room/paper,tall/(paper*1.294)):Math.min(1.15,room/paper))*zoom/100;
 const pageBoxes=()=>shown?.kind==="docx"?wordPages.current:[...(scroll.current?.querySelectorAll<HTMLElement>("[data-fv-page]")??[])];
 function track(){
  const node=scroll.current;if(!node||shown?.kind!=="pdf"&&shown?.kind!=="docx")return;
  const line=node.getBoundingClientRect().top+node.clientHeight*.4,boxes=pageBoxes();let page=1;
  boxes.forEach((box,index)=>{if(box.getBoundingClientRect().top<=line)page=index+1;});
  if(node.scrollTop+node.clientHeight>=node.scrollHeight-2&&boxes.length&&node.scrollTop>0)page=boxes.length;
  info.current({page});
 }
 useImperativeHandle(handle,()=>({
  goTo(page){const node=scroll.current,box=pageBoxes()[page-1];if(node&&box)node.scrollTo({top:node.scrollTop+box.getBoundingClientRect().top-node.getBoundingClientRect().top-12,behavior:"smooth"});},
  async print(){
   if(shown?.kind==="pdf"&&pdf){
    const images:string[]=[],stop=new AbortController(),total=Math.min(pdf.document.numPages,100);
    for(let page=1;page<=total;page++){const canvas=document.createElement("canvas");await renderPortablePdfPage(pdf,page,130,canvas,stop.signal);images.push(canvas.toDataURL("image/jpeg",.9));canvas.width=canvas.height=0;}
    return printPictures(images);
   }
   if(shown?.kind==="image")return printPictures([shown.url]);
   if(shown?.kind==="docx"&&word.current?.shadowRoot)return printNodes([...word.current.shadowRoot.childNodes].map(node=>node.cloneNode(true)));
   const content=scroll.current?.querySelector("[data-fv-print]");if(!content)throw Error("Nothing to print.");
   return printNodes([content.cloneNode(true)]);
  }
 }),[shown,pdf,file.id]);
 function point(event:MouseEvent<HTMLDivElement>,pageNumber?:number){
  if(!pointing)return;const box=event.currentTarget.getBoundingClientRect();if(!box.width||!box.height)return;
  const x=(event.clientX-box.left)/box.width,y=(event.clientY-box.top)/box.height;if(x<0||x>1||y<0||y>1)return;
  place({x,y,...(pageNumber?{pageNumber}:{})});
 }
 const pins=(page?:number)=>showPins&&rotate%360===0&&<Pins comments={comments} page={page} active={active} draft={draft} select={select}/>;
 return <div ref={scroll} className={"fv-scroll is-"+(shown?.kind??"loading")} tabIndex={0} aria-label="File content" onScroll={track}>
  {!shown||shown.kind==="pdf"&&!pdf?<p className="fv-message" role="status"><span className="fv-spinner" aria-hidden="true"/>Opening {file.name}</p>
   :shown.kind==="none"?<div className="fv-message"><FileText size={36} aria-hidden="true"/><p>{failed?"This file could not be read. Check your connection and open it again.":"This type of file can't be shown here. Download it to open it."}</p></div>
   :shown.kind==="pdf"&&pdf?<div className="fv-pages">{Array.from({length:pdf.document.numPages},(_,index)=><PdfSheet key={index} pdf={pdf} page={index+1} width={pageWidth} ratio={ratio} rotate={rotate} near={index<2} scroller={scroll.current} onRatio={setRatio} label={file.name} pointing={pointing} onPoint={event=>point(event,index+1)}>{pins(index+1)}</PdfSheet>)}</div>
   :shown.kind==="image"?<div className="fv-picture"><Sheet width={natural?(sideways?natural.height:natural.width)*pictureBase*zoom/100:room} ratio={natural?natural.height/natural.width:.6} rotate={rotate} pointing={pointing} onPoint={event=>point(event)}>
     <img src={shown.url} alt={file.name} draggable={false} data-ready={natural?"true":undefined} onLoad={event=>setNatural({width:event.currentTarget.naturalWidth||800,height:event.currentTarget.naturalHeight||600})} onError={()=>{setShown({kind:"none"});info.current(EMPTY_STAGE);info.current({kind:"none"});}}/>{pins()}</Sheet></div>
   :shown.kind==="video"?<div className="fv-picture"><video src={shown.url} controls playsInline preload="metadata" aria-label={file.name}/></div>
   :shown.kind==="docx"?<div className="fv-word" style={{zoom:wordScale}}><div ref={word}/></div>
   :shown.kind==="text"?<pre className="fv-paper bu-preview-plain" data-fv-print="" style={{zoom:zoom/100}}>{shown.text}</pre>
   :shown.kind==="sections"?<div className={"fv-paper"+(shown.sections[section]?.rows?" is-sheet":"")} data-fv-print="" style={{zoom:zoom/100}}><PreviewSection section={shown.sections[section]??shown.sections[0]} rows={2000} paragraphs={4000}/></div>:null}
 </div>;
}

async function printFrame(fill:(doc:Document)=>void){
 const frame=document.createElement("iframe");frame.className="fv-print-frame";frame.title="Print";frame.setAttribute("aria-hidden","true");document.body.append(frame);
 const doc=frame.contentDocument!,style=doc.createElement("style");
 style.textContent="@page{margin:10mm}body{margin:0;font:12pt/1.45 Arial,sans-serif;color:#000}img{display:block;max-width:100%;max-height:270mm;margin:0 auto;break-after:page;break-inside:avoid}img:last-child{break-after:auto}table{border-collapse:collapse;font-size:9pt}td,th{border:1px solid #999;padding:3px 6px;text-align:left}pre{white-space:pre-wrap;overflow-wrap:anywhere}.apx-docx-wrapper{display:block!important}.apx-docx-wrapper>section.apx-docx{box-shadow:none!important;padding:0!important;width:auto!important;min-height:0!important;break-after:page}";
 doc.head.append(style);fill(doc);
 await Promise.all([...doc.images].map(image=>image.complete?null:new Promise(done=>{image.addEventListener("load",done,{once:true});image.addEventListener("error",done,{once:true});})));
 const view=frame.contentWindow!,remove=()=>setTimeout(()=>frame.remove(),500);
 view.addEventListener("afterprint",remove,{once:true});setTimeout(()=>frame.remove(),120000);
 view.focus();view.print();
}
const printPictures=(sources:string[])=>printFrame(doc=>{for(const source of sources){const image=doc.createElement("img");image.src=source;doc.body.append(image);}});
const printNodes=(nodes:Node[])=>printFrame(doc=>{doc.body.append(...nodes.map(node=>doc.importNode(node,true)));});

/** A small picture of a file: the image itself, the first PDF page, or its type. */
export function FileThumb({file,read,pdfAssetBase,chip}:{file:StageFile;read:(file:StageFile)=>Promise<Blob>;pdfAssetBase?:string;chip:ReactNode}){
 const kind=stageKind(file),drawn=kind==="image"||kind==="pdf",holder=useRef<HTMLSpanElement>(null),canvas=useRef<HTMLCanvasElement>(null),[near,setNear]=useState(false),[url,setUrl]=useState(""),[ready,setReady]=useState(false),source=useRef(read);source.current=read;
 useEffect(()=>{if(!drawn||!holder.current)return;const observer=new IntersectionObserver(rows=>{if(rows.some(row=>row.isIntersecting)){setNear(true);observer.disconnect();}});observer.observe(holder.current);return()=>observer.disconnect();},[drawn]);
 useEffect(()=>{
  if(!near)return;const stop=new AbortController();let made="";
  void source.current(file).then(async blob=>{
   if(stop.signal.aborted)return;
   if(kind==="image"){const content=await readPreviewContent(attachment(file),blob,stop.signal);if(content.kind!=="image")return;if(stop.signal.aborted){URL.revokeObjectURL(content.url);return;}made=content.url;setUrl(made);return;}
   const pdf=await openPortablePdf(blob,stop.signal,pdfAssetBase);
   if(!stop.signal.aborted&&canvas.current)await renderPortablePdfPage(pdf,1,40,canvas.current,stop.signal);
   if(!stop.signal.aborted)setReady(true);pdf.close();
  }).catch(()=>{/* The type stays. */});
  return()=>{stop.abort();if(made)URL.revokeObjectURL(made);};
 },[near,file.id,file.path]);
 return <span ref={holder} className="fv-thumb" aria-hidden="true">{url?<img src={url} alt="" draggable={false} onError={()=>setUrl("")}/>:kind==="pdf"&&near?<canvas ref={canvas} hidden={!ready}/>:null}{!url&&!ready&&chip}</span>;
}
