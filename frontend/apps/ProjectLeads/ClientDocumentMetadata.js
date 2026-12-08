import {createElement as h,useEffect,useState} from "react";
// Metadata is provided by the existing signed, bounded client records RPC.
// Binary upload/download/preview require an independently qualified private storage/scanner service.
export function ClientDocumentMetadata({repository,clientId,reload}){
 const [opened,setOpened]=useState(false),[pages,setPages]=useState([null]),[state,setState]=useState(null),[attempt,setAttempt]=useState(0);
 const cursor=pages[pages.length-1];
 useEffect(()=>{if(!opened)return;let active=true;setState(null);
  repository.clientRecords(clientId,"documents",{cursor}).then(result=>{if(active)setState({cursor,result});}).catch(()=>{if(active)setState({cursor,error:true});});
  return ()=>{active=false;};
 },[repository,clientId,opened,cursor,reload,attempt]);
 const visible=state?.cursor===cursor?state:null;
 return h("section",{className:"pl-detail-panel pl-client-documents","aria-label":"Client document library"},h("h3",null,"Document library"),
  h("p",null,"Scanned document metadata. Upload, download, preview and content search are not yet connected to the native file service."),
  h("button",{type:"button","aria-expanded":opened,onClick:()=>{setOpened(v=>!v);setPages([null]);setState(null);}},opened?"Hide document library":"Load document library"),
  !opened?null:!visible?h("p",{role:"status"},"Loading documents…"):visible.error?h("div",null,h("p",{role:"alert"},"Document metadata unavailable."),h("button",{type:"button",onClick:()=>setAttempt(v=>v+1)},"Retry documents")):h("div",null,
   h("div",{className:"pl-table-scroll",role:"region","aria-label":"Document versions",tabIndex:0},h("table",{className:"board-table"},h("thead",null,h("tr",null,...["File","Category","Version"].map(label=>h("th",{scope:"col",key:label},label)))),h("tbody",null,...visible.result.items.map(row=>h("tr",{key:row.id},h("td",null,row.name,h("small",{className:"pl-client-record-secondary"},row.sizeBytes+" bytes · scanned · "+(row.contentIndexed?"Text indexed":"Metadata only"))),h("td",null,row.category),h("td",null,row.fileVersion)))))),
   visible.result.items.length===0?h("p",null,"No scanned documents recorded."):null,
   h("div",{className:"pl-controls"},h("button",{type:"button",disabled:pages.length===1,onClick:()=>setPages(p=>p.slice(0,-1))},"Previous documents"),h("button",{type:"button",disabled:!visible.result.nextCursor,onClick:()=>setPages(p=>[...p,visible.result.nextCursor])},"Next documents"))));
}
