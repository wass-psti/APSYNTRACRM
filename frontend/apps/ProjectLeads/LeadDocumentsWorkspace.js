import {createElement as h,useState} from "react";
import {ClientDocumentLibrary} from "./ClientDocumentLibrary.js";
import {TenderWorkspace} from "./TenderWorkspace.js";
import {LeadQuotesWorkspace} from "./LeadQuotesWorkspace.js";

// One active child at a time. Reuse the qualified tender and quotation paths,
// including their signed scope, revision checks and original-byte retrieval.
export function LeadDocumentsWorkspace({repository,leadId,actor,onBusy,onSnapshot}){
 const [source,setSource]=useState(repository.leadDocuments?"library":"tender"),[busy,setBusy]=useState(false);
 function childBusy(value){setBusy(value);onBusy(value);}
 return h("section",{className:"pl-detail-panel","aria-label":"Lead documents workspace"},
  h("h3",null,"Documents"),
  h("p",null,"Documents available for this lead. Tender files retain their original versions; quotation drafts are generated from the saved quotation."),
  h("div",{className:"pl-collaboration-actions"},
   ...[["library","Lead files"],["tender","Tender files"],["quotes","Quotation files"]].map(([key,label])=>h("button",{key,type:"button",disabled:busy,"aria-pressed":source===key,onClick:()=>setSource(key)},label))),
  source==="library"?(repository.leadDocuments?h(ClientDocumentLibrary,{key:leadId+"-library",transport:repository.leadDocuments,clientId:leadId,actor,native:true,onBusy:childBusy}):h("p",null,"Lead document library is not activated.")):source==="tender"?h(TenderWorkspace,{key:leadId+"-tender",repository,leadId,actor,onBusy:childBusy,documentsOnly:true}):
   h(LeadQuotesWorkspace,{key:leadId+"-quotes",repository,leadId,actor,onBusy:childBusy,onSnapshot,documentsOnly:true}),
  h("p",null,"Native lead files are byte verified, not malware-scanned or content indexed. Other deferred document services remain unchanged."));
}
