import { createElement as h,useEffect,useState,useRef } from "react";
import {ClientMasterEditor,ClientChildEditor,ClientMergeEditor,canWriteClient} from "./ClientForms.js";
import {currencyAmount,clientSectionLabel,clientAssigneeLabel,clientCoordinates,clientDateLabel,clientCurrencyTotals} from "./ClientPresentation.js";
import {ClientDocumentMetadata} from "./ClientDocumentMetadata.js";
import {ClientDocumentLibrary} from "./ClientDocumentLibrary.js";

const tabs=[["overview","Overview"],["contacts","Contacts"],["sites","Sites"],["leads","Leads"],["quotes","Quotes"],["purchase-orders","Purchase orders"]];
const display=value=>value===null||value===undefined||value===""?"—":String(value);
const columns={
 contacts:[["Name","name"],["Role","roleTitle"],["Email","email"],["Phone","phone"],["Language","preferredLanguage"]],
 sites:[["Site","name"],["Address","address"],["Coordinates","coordinates"]],
 leads:[["Lead","name"],["Type","type"],["Stage","stage"],["Assignees","assignees"],["Updated","updatedAt"]],
 quotes:[["Quote","name"],["Lead","leadName"],["Revision","revision"],["Status","status"],["Total","grandTotal"]],
 "purchase-orders":[["PO number","name"],["Lead","leadName"],["PO date","poDate"],["Amount","amount"]]
};
function Fields({fields}){return h("dl",{className:"pl-detail-fields"},...fields.map(([label,value])=>h("div",{key:label},h("dt",null,label),h("dd",null,display(value)))));}
function recordValue(tab,key,item,onOpenLead){
 if(tab==="contacts"&&key==="name")return h("div",null,item.name,item.isPrimary?h("span",{className:"pl-client-primary"},"Primary"):null);
 if(tab==="leads"&&key==="name")return h("div",null,onOpenLead?h("button",{type:"button",className:"pl-client-link",onClick:()=>onOpenLead(item.id)},display(item.name)):display(item.name),h("small",{className:"pl-client-record-secondary"},display(item.leadNo)));
 if(key==="assignees")return clientAssigneeLabel(item);
 if(key==="coordinates")return clientCoordinates(item);
 if(key==="updatedAt"||key==="poDate")return clientDateLabel(item[key]);
 if(key==="grandTotal"||key==="amount")return currencyAmount(item[key],item.currencyCode);
 if(key==="revision"&&Number.isInteger(item[key]))return "R"+item[key];
 return display(item[key]);
}
const emptyMessages={contacts:"No contacts recorded. Add the primary client contact.",sites:"No sites recorded. Add a client site.",leads:"No leads linked to this client.",quotes:"No quotations recorded for this client.","purchase-orders":"No purchase orders recorded for this client."};
function RecordsTable({tab,items,editable,onEdit,onArchive,busy,onOpenLead}){
 const fields=columns[tab];
 return h("div",{className:"pl-table-scroll",role:"region","aria-label":tab+" records",tabIndex:0},
  h("table",{className:"board-table"},h("thead",null,h("tr",null,...fields.map(([label])=>h("th",{key:label,scope:"col"},label)),editable?h("th",{scope:"col"},"Actions"):null)),
   h("tbody",null,...items.map(item=>h("tr",{key:item.id},...fields.map(([label,key])=>h("td",{key:label},recordValue(tab,key,item,onOpenLead))),editable?h("td",null,h("button",{type:"button",disabled:busy,onClick:()=>onEdit(item),"aria-label":"Edit "+item.name},"Edit"),h("button",{type:"button",disabled:busy,onClick:()=>onArchive(item),"aria-label":"Archive "+item.name},"Archive")):null)))),
  items.length===0?h("p",{className:"pl-client-empty"},emptyMessages[tab]):null);
}
export function ClientDetail({repository,clientId,onBack,onFilter,onOpenClient,onOpenLead}){
 const [detail,setDetail]=useState(null),[error,setError]=useState(""),[tab,setTab]=useState("overview");
 const [pages,setPages]=useState([null]),[records,setRecords]=useState(null),[reload,setReload]=useState(0);
 const [editor,setEditor]=useState(null),[busy,setBusy]=useState(false),[mutationError,setMutationError]=useState("");
 const alive=useRef(true),lock=useRef(false);
 useEffect(()=>{alive.current=true;return ()=>{alive.current=false;};},[]);
 const cursor=pages[pages.length-1];
 useEffect(()=>{
  let active=true;setError("");
  repository.clientDetail(clientId).then(result=>{if(active)setDetail(result);}).catch(()=>{if(active){setDetail(null);setError("Client details unavailable. Retry or return to clients.");}});
  return ()=>{active=false;};
 },[repository,clientId,reload]);
 useEffect(()=>{
  if(tab==="overview")return;
  let active=true;setRecords(null);
  repository.clientRecords(clientId,tab,{cursor}).then(result=>{if(active)setRecords({tab,cursor,result});}).catch(()=>{if(active)setRecords({tab,cursor,error:"Client records unavailable. Retry."});});
  return ()=>{active=false;};
 },[repository,clientId,tab,cursor,reload]);
 const visible=records?.tab===tab&&records.cursor===cursor?records:null;
 function choose(value){setEditor(null);setTab(value);setPages([null]);setRecords(null);}
 function refreshed(){setEditor(null);setPages([null]);setRecords(null);setReload(v=>v+1);}
 async function archive(row=null){
  if(lock.current||!window.confirm("Archive "+(row?.name??detail.client.name)+"?"))return;
  lock.current=true;setBusy(true);setMutationError("");
  try{if(row){await repository.writeClientChild(clientId,tab==="contacts"?"contact":"site","archive",{id:row.id,version:row.version});if(alive.current)refreshed();}else{await repository.writeClient("archive",{id:clientId,version:detail.client.version});if(alive.current)onBack();}}catch{if(alive.current)setMutationError("Archive could not be verified. Refresh and review the record.");}finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 const client=detail?.client,metrics=detail?.metrics,editable=canWriteClient(detail?.actor),childKind=tab==="contacts"?"contact":tab==="sites"?"site":null;
 return h("section",{"aria-label":"Client details",className:"pl-client-detail"},
  h("div",{className:"pl-controls"},h("button",{type:"button",onClick:onBack},"Back to clients"),h("button",{type:"button",onClick:onFilter},"Filter linked leads"),h("button",{type:"button",onClick:()=>setReload(value=>value+1)},"Refresh client")),
  mutationError?h("p",{role:"alert"},mutationError):null,
  error?h("p",{role:"alert"},error):!client?h("p",{role:"status"},"Loading client…"):h("div",null,
   h("div",{className:"pl-client-heading"},h("div",null,h("small",null,"Client master"),h("h2",null,client.name),h("p",null,(client.industry||"Industry not set")+" · "+(client.address||"Address not set"))),h("span",{className:"pl-client-currency"},client.preferredCurrencyCode||"No preferred currency")),
   h("div",{className:"pl-kpi-grid"},...[["Leads",metrics.leadCount],["Quotes sent",metrics.quoteCount],["Quote win rate",metrics.quoteWinRateCount+"%"],["Win rate by value",metrics.quoteWinRateValue===null?"By currency":metrics.quoteWinRateValue+"%"]].map(([label,value])=>h("div",{className:"pl-kpi-card",key:label},h("div",{className:"pl-kpi-label"},label),h("div",{className:"pl-kpi-value"},value)))),
   h("nav",{className:"pl-controls","aria-label":"Client detail sections"},...tabs.map(([key,label])=>h("button",{key,type:"button","aria-pressed":tab===key,"aria-label":label,onClick:()=>choose(key)},clientSectionLabel(label,key,detail.sectionCounts)))),
   editor?.kind==="master"?h(ClientMasterEditor,{repository,client,onSaved:refreshed,onCancel:()=>setEditor(null),onOpenClient}):
   editor?.kind==="merge"?h(ClientMergeEditor,{repository,client,onMerged:onOpenClient,onCancel:()=>setEditor(null)}):
   editor?.kind==="child"?h(ClientChildEditor,{repository,clientId,kind:childKind,row:editor.row,onSaved:refreshed,onCancel:()=>setEditor(null)}):
   tab==="overview"?h("div",null,
    editable?h("div",{className:"pl-controls"},h("button",{type:"button",disabled:busy,onClick:()=>setEditor({kind:"master"})},"Edit client"),h("button",{type:"button",disabled:busy,onClick:()=>setEditor({kind:"merge"})},"Merge duplicate client"),h("button",{type:"button",disabled:busy,onClick:()=>void archive()},"Archive client")):null,
    h("h3",null,"Client information"),h(Fields,{fields:[["Industry",client.industry],["Address",client.address],["Preferred currency",client.preferredCurrencyName??client.preferredCurrencyCode],["Preferred language",client.preferredLanguage],["Notes",client.notes],["Leads",metrics.leadCount],["Quotes sent",metrics.quoteCount],["Accepted quotes",metrics.acceptedQuoteCount],["Quote win rate",metrics.quoteWinRateCount+"%"],["Last interaction",clientDateLabel(metrics.lastInteractionAt)]]}),
    h("section",{"aria-label":"Quote value by currency"},h("h4",null,"Quote value by currency"),
     h(Fields,{fields:[["Quoted value",clientCurrencyTotals(metrics.quoteValuesByCurrency,"quotedValue")],["Won value",clientCurrencyTotals(metrics.quoteValuesByCurrency,"wonValue")],["Win rate by value",metrics.quoteWinRateValue===null?"By currency":metrics.quoteWinRateValue+"%"]]}),
     h("div",{className:"pl-table-scroll"},h("table",{className:"board-table"},h("thead",null,h("tr",null,...["Currency","Quotes","Accepted","Quoted","Won","Win rate"].map(label=>h("th",{key:label,scope:"col"},label)))),
      h("tbody",null,...(metrics.quoteValuesByCurrency??[]).map(row=>h("tr",{key:row.currencyCode},...["currencyCode","quoteCount","acceptedQuoteCount","quotedValue","wonValue","quoteWinRateValue"].map(key=>h("td",{key},display(row[key])+(key==="quoteWinRateValue"?"%":"")))))))))):
    visible?.error?h("p",{role:"alert"},visible.error):!visible?h("p",{role:"status"},"Loading client records…"):h("div",null,
     h("div",{className:"pl-client-heading"},h("h3",null,tab==="leads"?"Linked leads":tabs.find(([key])=>key===tab)[1]),editable&&childKind?h("button",{type:"button",onClick:()=>setEditor({kind:"child",row:null})},"Add "+childKind):null),
     h(RecordsTable,{tab,items:visible.result.items,editable:editable&&!!childKind,onEdit:row=>setEditor({kind:"child",row}),onArchive:row=>void archive(row),busy,onOpenLead}),
     h("div",{className:"pl-controls"},
      h("button",{type:"button",disabled:pages.length===1,onClick:()=>setPages(previous=>previous.slice(0,-1))},"Previous client records"),
      h("button",{type:"button",disabled:!visible.result.nextCursor,onClick:()=>setPages(previous=>[...previous,visible.result.nextCursor])},"Next client records"))),
   repository.documents?h(ClientDocumentLibrary,{key:clientId,transport:repository.documents,clientId,actor:detail.actor,reload}):detail.documentLibraryMetadata===true?h(ClientDocumentMetadata,{key:clientId,repository,clientId,reload}):null));
}
