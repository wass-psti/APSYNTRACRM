import {createElement as h,useEffect,useRef,useState} from "react";
import {documentCategories,supportsDocumentPreview} from "./document-transport.js";

export function ClientDocumentLibrary({transport,clientId,actor,reload,rfq=false,native=false,onBusy=()=>{}}){
 const [opened,setOpened]=useState(native),[query,setQuery]=useState(""),[search,setSearch]=useState("");
 const [pages,setPages]=useState([null]),[listing,setListing]=useState(null),[attempt,setAttempt]=useState(0);
 const [category,setCategory]=useState(rfq?"QUOTATION":"OTHER"),[replacement,setReplacement]=useState(null),[file,setFile]=useState(null);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[failure,setFailure]=useState(""),[link,setLink]=useState(null);
 const alive=useRef(false),lock=useRef(false),input=useRef(null);
 const cursor=pages.at(-1),writable=(rfq?["admin","sales_estimator"]:["admin","sales_estimator","engineer"]).includes(actor?.role);
 const [uncertain,setUncertain]=useState(false);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{
  if(!opened)return;
  let active=true;setListing(null);
  transport.search(clientId,{query:search,cursor}).then(result=>{if(active)setListing({cursor,search,result});}).catch(error=>{if(active)setListing({cursor,search,error:error.message});});
  return()=>{active=false;};
 },[transport,clientId,opened,search,cursor,reload,attempt]);
 const visible=listing?.cursor===cursor&&listing?.search===search?listing:null;
 function refresh(){setPages([null]);setListing(null);setAttempt(n=>n+1);setLink(null);}
 function resetUpload(){setReplacement(null);setFile(null);if(input.current)input.current.value="";}
 function chooseReplacement(row){setReplacement(row);setCategory(row.category);setFile(null);if(input.current){input.current.value="";input.current.focus();}}
 async function upload(event){
  event.preventDefault();if(lock.current||!writable||!file||uncertain)return;
  if(replacement&&file.name!==replacement.filename){setFailure("Choose a file with the same filename as the selected version.");return;}
  lock.current=true;setBusy(true);onBusy(true);setFailure("");setMessage("");setLink(null);
  try{
   const result=await transport.upload(clientId,{category,expectedVersion:replacement?.fileVersion??0,file});
   if(alive.current){setMessage(result.document.filename+" · version "+result.document.fileVersion+" uploaded.");resetUpload();setQuery("");setSearch("");refresh();}
  }catch(error){if(alive.current){setFailure(error.message);if(error.status===409){resetUpload();refresh();}else if((rfq||native)&&(!error.status||error.status===503)){setUncertain(true);resetUpload();refresh();}}}
  finally{lock.current=false;if(alive.current){setBusy(false);onBusy(false);}}
 }
 async function retrieve(row,preview){
  if(lock.current)return;lock.current=true;setBusy(true);onBusy(true);setFailure("");setLink(null);
  try{const receipt=await transport.download(clientId,row.id,preview);if(alive.current)setLink({...receipt,filename:row.filename,preview});}
  catch(error){if(alive.current)setFailure(error.message);}
  finally{lock.current=false;if(alive.current){setBusy(false);onBusy(false);}}
 }
 return h("section",{className:"pl-detail-panel pl-client-documents","aria-label":rfq?"Supplier quotation documents":native?"Lead document library":"Client document library"},
  h("h3",null,rfq?"Supplier quotation documents":"Document library"),
  h("button",{type:"button","aria-expanded":opened,disabled:busy,onClick:()=>{setOpened(v=>!v);refresh();resetUpload();}},opened?"Hide document library":"Load document library"),
  opened?h("div",null,
   h("form",{className:"pl-controls",onSubmit:event=>{event.preventDefault();setSearch(query.trim());refresh();}},
    h("label",null,"Search documents",h("input",{value:query,maxLength:120,onChange:e=>setQuery(e.target.value)})),
    h("button",{type:"submit",disabled:busy},"Search documents"),
    h("button",{type:"button",disabled:busy,onClick:()=>{setQuery("");setSearch("");refresh();}},"Refresh documents")),
   writable?h("form",{className:"pl-controls",onSubmit:upload},
    h("label",null,"Document category",h("select",{value:category,disabled:busy||!!replacement,onChange:e=>setCategory(e.target.value)},...(rfq?["QUOTATION"]:documentCategories).map(kind=>h("option",{key:kind,value:kind},kind)))),
    h("label",null,"Document file",h("input",{ref:input,type:"file",accept:".pdf,.docx,.xlsx,.png,.jpg,.jpeg",disabled:busy,onChange:e=>setFile(e.target.files?.[0]??null)})),
    replacement?h("span",null,"Replacing "+replacement.filename+" · version "+replacement.fileVersion):null,
    replacement?h("button",{type:"button",disabled:busy,onClick:resetUpload},"Cancel replacement"):null,
    h("button",{type:"submit",disabled:busy||!file||uncertain},replacement?"Upload new version":"Upload document")):null,
   message?h("p",{role:"status"},message):null,
   failure?h("p",{role:"alert"},failure):null,
   uncertain?h("div",null,h("p",{role:"status"},"Upload outcome uncertain. Review the refreshed document versions before another upload."),h("button",{type:"button",disabled:busy||!visible?.result,onClick:()=>setUncertain(false)},"Confirm document reconciliation")):null,
   link?h("p",null,h("a",{href:link.url,download:native&&!link.preview?link.filename:undefined,target:link.preview?"_blank":undefined,rel:"noopener noreferrer",referrerPolicy:"no-referrer"},(link.preview?"Open preview: ":"Download file: ")+link.filename),native?null:" · Link expires in 5 minutes"):null,
   !visible?h("p",{role:"status"},"Loading documents…"):visible.error?h("p",{role:"alert"},visible.error):h("div",null,
    h("div",{className:"pl-table-scroll",role:"region","aria-label":"Document versions",tabIndex:0},h("table",{className:"board-table"},
     h("thead",null,h("tr",null,...["File","Category","Version","Actions"].map(label=>h("th",{scope:"col",key:label},label)))),
     h("tbody",null,...visible.result.items.map(row=>h("tr",{key:row.id},
      h("td",null,row.filename,h("small",{className:"pl-client-record-secondary"},row.sizeBytes+" bytes · "+(row.scannedAt?"Scanned":"Byte verified; not malware-scanned")+" · "+(row.contentIndexed?"Text indexed":"Metadata only"))),
      h("td",null,row.category),h("td",null,row.fileVersion,rfq?h("small",{className:"pl-client-record-secondary"},"RFQ revision "+row.rfqVersion):null),
      h("td",null,(!native||row.nativeAvailable)?h("button",{type:"button",disabled:busy,onClick:()=>void retrieve(row,false),"aria-label":"Download "+row.filename+" version "+row.fileVersion},"Download"):h("span",null,"Legacy binary unavailable"),
       (!native||row.nativeAvailable)&&supportsDocumentPreview(row.mimeType)?h("button",{type:"button",disabled:busy,onClick:()=>void retrieve(row,true),"aria-label":"Preview "+row.filename+" version "+row.fileVersion},"Preview"):null,
       writable&&(!native||row.current)?h("button",{type:"button",disabled:busy,onClick:()=>chooseReplacement(row),"aria-label":"Replace "+row.filename+" version "+row.fileVersion},"Replace"):null)))))),
    visible.result.items.length===0?h("p",null,native?"No documents found.":"No scanned documents found."):null,
    h("div",{className:"pl-controls"},h("button",{type:"button",disabled:busy||pages.length===1,onClick:()=>setPages(p=>p.slice(0,-1))},"Previous documents"),h("button",{type:"button",disabled:busy||!visible.result.nextCursor,onClick:()=>setPages(p=>[...p,visible.result.nextCursor])},"Next documents")))):null);
}
