import { createElement as h,useEffect,useState } from "react";

const tabs=[["overview","Overview"],["contacts","Contacts"],["sites","Sites"],["leads","Leads"],["quotes","Quotes"],["purchase-orders","Purchase orders"]];
const display=value=>value===null||value===undefined||value===""?"—":String(value);
const columns={
 contacts:[["Name","name"],["Role","roleTitle"],["Email","email"],["Phone","phone"],["Language","preferredLanguage"],["Primary","isPrimary"]],
 sites:[["Site","name"],["Address","address"],["Latitude","latitude"],["Longitude","longitude"]],
 leads:[["Lead no.","leadNo"],["Lead","name"],["Stage","stage"],["Type","type"],["Updated","updatedAt"]],
 quotes:[["Quotation","name"],["Lead","leadName"],["Revision","revision"],["Status","status"],["Currency","currencyCode"]],
 "purchase-orders":[["Purchase order","name"],["Lead","leadName"],["PO date","poDate"],["Currency","currencyCode"]]
};
function Fields({fields}){return h("dl",{className:"pl-detail-fields"},...fields.map(([label,value])=>h("div",{key:label},h("dt",null,label),h("dd",null,display(value)))));}
function RecordsTable({tab,items,commercial}){
 const fields=[...columns[tab]];
 if(commercial&&tab==="quotes")fields.push(["Quoted total","grandTotal"]);
 if(commercial&&tab==="purchase-orders")fields.push(["Amount","amount"]);
 return h("div",{className:"pl-table-scroll",role:"region","aria-label":tab+" records",tabIndex:0},
  h("table",{className:"board-table"},h("thead",null,h("tr",null,...fields.map(([label])=>h("th",{key:label,scope:"col"},label)))),
   h("tbody",null,...items.map(item=>h("tr",{key:item.id},...fields.map(([label,key])=>h("td",{key:label},display(item[key]))))))),
  items.length===0?h("p",null,"No records found."):null);
}
export function ClientDetail({repository,clientId,onBack,onFilter}){
 const [detail,setDetail]=useState(null),[error,setError]=useState(""),[tab,setTab]=useState("overview");
 const [pages,setPages]=useState([null]),[records,setRecords]=useState(null),[reload,setReload]=useState(0);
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
 function choose(value){setTab(value);setPages([null]);setRecords(null);}
 const client=detail?.client,metrics=detail?.metrics,commercial=detail?.actor.commercial===true;
 return h("section",{"aria-label":"Client details"},
  h("div",{className:"pl-controls"},h("button",{type:"button",onClick:onBack},"Back to clients"),h("button",{type:"button",onClick:onFilter},"Filter linked leads"),h("button",{type:"button",onClick:()=>setReload(value=>value+1)},"Refresh client")),
  error?h("p",{role:"alert"},error):!client?h("p",{role:"status"},"Loading client…"):h("div",null,
   h("h3",null,client.name),h("nav",{className:"pl-controls","aria-label":"Client detail sections"},...tabs.map(([key,label])=>h("button",{key,type:"button","aria-pressed":tab===key,onClick:()=>choose(key)},label))),
   tab==="overview"?h("div",null,
    h(Fields,{fields:[["Industry",client.industry],["Address",client.address],["Preferred currency",client.preferredCurrencyCode],["Preferred language",client.preferredLanguage],["Notes",client.notes],["Leads",metrics.leadCount],["Quotes sent",metrics.quoteCount],["Accepted quotes",metrics.acceptedQuoteCount],["Quote win rate",metrics.quoteWinRateCount+"%"],["Last interaction",metrics.lastInteractionAt]]}),
    commercial?h("section",{"aria-label":"Quote value by currency"},h("h4",null,"Quote value by currency"),
     h(Fields,{fields:[["Quoted value",metrics.quotedValue??"By currency"],["Won value",metrics.wonValue??"By currency"],["Win rate by value",metrics.quoteWinRateValue===null?"By currency":metrics.quoteWinRateValue+"%"]]}),
     h("div",{className:"pl-table-scroll"},h("table",{className:"board-table"},h("thead",null,h("tr",null,...["Currency","Quotes","Accepted","Quoted","Won","Win rate"].map(label=>h("th",{key:label,scope:"col"},label)))),
      h("tbody",null,...(metrics.quoteValuesByCurrency??[]).map(row=>h("tr",{key:row.currencyCode},...["currencyCode","quoteCount","acceptedQuoteCount","quotedValue","wonValue","quoteWinRateValue"].map(key=>h("td",{key},display(row[key])+(key==="quoteWinRateValue"?"%":""))))))))):null):
    visible?.error?h("p",{role:"alert"},visible.error):!visible?h("p",{role:"status"},"Loading client records…"):h("div",null,
     h(RecordsTable,{tab,items:visible.result.items,commercial}),
     h("div",{className:"pl-controls"},
      h("button",{type:"button",disabled:pages.length===1,onClick:()=>setPages(previous=>previous.slice(0,-1))},"Previous client records"),
      h("button",{type:"button",disabled:!visible.result.nextCursor,onClick:()=>setPages(previous=>[...previous,visible.result.nextCursor])},"Next client records")))));
}
