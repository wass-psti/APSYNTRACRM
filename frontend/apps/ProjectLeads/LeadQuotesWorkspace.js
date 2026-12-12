import {createElement as h,useEffect,useRef,useState} from "react";
import {customerQuote,quoteFields,quoteReference,createQuotePdf} from "./lead-quotes.js";
import {QuoteConfiguration} from "./QuoteConfiguration.js";
import {NativeQuotationActions} from "./NativeQuotationActions.js";
const button=(name,onClick,disabled=false)=>h("button",{type:"button",disabled,onClick},name);
const field=(label,value,change,props={})=>h("label",{className:"pl-detail-field"},h("span",null,label),h(props.multiline?"textarea":"input",{...props,multiline:undefined,"aria-label":label,value,onChange:e=>change(e.target.value)}));
function customerPanel(snapshot){
 if(!snapshot)return h("p",null,"Original customer quotation content unavailable.");
 const s=customerQuote(snapshot,true);
 return h("div",{className:"pl-collaboration-card",role:"region","aria-label":"Customer quotation content"},
  h("strong",null,s.letterheadName||"Quotation"),h("p",null,s.clientName+" · "+s.leadName),h("p",null,"Validity: "+s.validityDate+" · "+s.currencyCode),
  h("div",{className:"pl-table-scroll",role:"region","aria-label":"Quotation lines",tabIndex:0},h("table",{className:"pl-registry-table"},
   h("thead",null,h("tr",null,...["Description","Quantity","Unit","Unit price","Total"].map(x=>h("th",{key:x,scope:"col"},x)))),
   h("tbody",null,...s.lines.map(x=>h("tr",{key:x.boqLineId},h("td",null,x.description,x.note?h("p",null,x.note):null),h("td",null,x.quantity),h("td",null,x.unit),h("td",null,x.sellingUnitPrice??"Pending"),h("td",null,x.lineTotal??"Pending")))))),
  s.totals?h("p",null,"Subtotal "+s.currencyCode+" "+s.totals.subtotal+" · Tax "+s.totals.taxTotal+" · Total "+s.totals.grandTotal):h("p",null,"Pricing incomplete."));
}
function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download=name;document.body.append(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);}}
export function LeadQuotesWorkspace({repository,leadId,actor,onBusy,onSnapshot,documentsOnly=false}){
 const [data,setData]=useState(null),[offset,setOffset]=useState(0),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
 const [editing,setEditing]=useState(null),[mode,setMode]=useState("create"),[form,setForm]=useState(()=>quoteFields(null)),[preview,setPreview]=useState(null),[detail,setDetail]=useState(null),[followupNotes,setFollowupNotes]=useState({});
 const [issuedLinks,setIssuedLinks]=useState({});
 const mounted=useRef(true),lock=useRef(false),sequence=useRef(0),snapshot=useRef(onSnapshot);snapshot.current=onSnapshot;
 async function load(page=offset){
  const generation=++sequence.current;setLoading(true);
  try{const result=await repository.quotes({leadId,offset:page});if(mounted.current&&generation===sequence.current){setData(result);snapshot.current(result.lead);}}
  catch(e){if(mounted.current&&generation===sequence.current){setError(e.message);setData(null);}}
  finally{if(mounted.current&&generation===sequence.current)setLoading(false);}
 }
 useEffect(()=>{mounted.current=true;void load();return()=>{mounted.current=false;sequence.current++;};},[repository,leadId,offset]);
 function change(key,value){setForm(old=>({...old,[key]:value}));setPreview(null);}
 function choose(row,kind){setEditing(row);setMode(kind);setForm(quoteFields(row));setPreview(null);setDetail(null);}
 function reset(){setEditing(null);setMode("create");setForm(quoteFields(null));setPreview(null);}
 async function run(operation){
  if(lock.current||!data)return;lock.current=true;setBusy(true);onBusy(true);setError("");setNotice("");
  try{await operation();}catch(e){if(mounted.current)setError(e.message||"Quotation operation failed.");}
  finally{lock.current=false;if(mounted.current){setBusy(false);onBusy(false);}}
 }
 const disabled=busy||loading;
 const commercial=!documentsOnly&&actor.commercial===true;
 async function write(op,row,fields){
  const result=await repository.writeQuote(leadId,data.lead.version,op,row?.id??null,row?.version??null,fields);
  snapshot.current(result.lead);setNotice("Quotation saved.");setDetail(null);reset();await load();
 }
 function showPreview(){void run(async()=>{setPreview(await repository.previewQuote(leadId,data.lead.version,form));});}
 function save(event){event.preventDefault();void run(()=>write(mode,editing,form));}
 function retrieveIssued(row,format){void run(async()=>{
  const link=await repository.documents.issuedQuote(row.id,format);
  if(mounted.current)setIssuedLinks(old=>({...old,[row.id+":"+format]:link}));
 });}
 function issue(row){void run(async()=>{
  const result=await repository.documents.issueQuote(row.id,{leadId,leadVersion:data.lead.version,quoteVersion:row.version,contactId:data.lead.contact?.id});
  snapshot.current(result.lead);setNotice("Quotation captured by disposable mailbox.");reset();await load();
 });}
 function exportDraft(row,format){void run(async()=>{
  const record=await repository.quoteDraftDocument(leadId,row.id,row.version);
  const blob=format==="pdf"?await createQuotePdf(record):await (await import("./quote-docx.js")).createQuoteDocx(record);
  if(mounted.current){download(blob,quoteReference(record).replace(/[^A-Za-z0-9_-]/g,"-")+"."+format);setNotice("Draft "+format.toUpperCase()+" downloaded.");}
 });}
 return h("section",{className:"pl-detail-panel pl-collaboration","aria-label":documentsOnly?"Quotation documents":"Quotes workspace"},
  h("h3",null,documentsOnly?"Quotation documents":"Quotes"),button("Refresh quotations",()=>{setError("");setPreview(null);void load();},disabled),
  error?h("p",{role:"alert",className:"pl-detail-error"},error):null,notice?h("p",{role:"status"},notice):null,loading?h("p",{role:"status"},"Loading quotations…"):null,
  data&&!documentsOnly&&actor.role==="admin"?h(QuoteConfiguration,{repository,leadId,disabled,onBusy:value=>{setBusy(value);onBusy(value);},onChanged:()=>setPreview(null)}):null,
  data&&commercial?h("form",{className:"pl-collaboration-card","aria-label":"Quotation editor",onSubmit:save},
   h("h4",null,mode==="update"?"Edit draft":mode==="revise"?"Create revision":"New quotation draft"),
   h("fieldset",{disabled,className:"pl-collaboration-fields"},
    field("Letterhead name",form.letterheadName,v=>change("letterheadName",v),{maxLength:200}),field("Letterhead address",form.letterheadAddress,v=>change("letterheadAddress",v),{maxLength:1000}),
    field("Validity date (PHT)",form.validityDate,v=>change("validityDate",v),{type:"date"}),field("Payment terms",form.paymentTerms,v=>change("paymentTerms",v),{maxLength:4000,multiline:true}),
    field("Delivery terms",form.deliveryTerms,v=>change("deliveryTerms",v),{maxLength:4000,multiline:true}),field("Exclusions",form.exclusions,v=>change("exclusions",v),{maxLength:10000,multiline:true}),
    h("label",{className:"pl-collaboration-check"},h("input",{type:"checkbox",checked:form.showNotes,onChange:e=>change("showNotes",e.target.checked)}),"Show BOQ notes on customer quotation")),
   h("div",{className:"pl-collaboration-actions"},button("Preview quotation",showPreview,disabled),h("button",{type:"submit",disabled:disabled||!preview?.ready||preview.leadVersion!==data.lead.version},"Save draft"),editing?button("Cancel edit",reset,disabled):null),
   preview?h("div",{className:"pl-collaboration-list"},...preview.blockers.map((v,i)=>h("p",{key:i,role:"status"},v)),preview.ready?h("p",{role:"status"},"Quotation ready."):null,customerPanel(preview.customerSnapshot),
    h("p",null,"Internal cost "+preview.commercial.costTotal+" · Margin "+preview.commercial.marginPct+"% · Markup "+preview.commercial.markupPct+"%"),
    preview.commercial.marginWarning?h("p",null,"Margin is below the configured floor."):null,preview.commercial.approvalRequired?h("p",null,"Approval required before issue."):null,preview.commercial.approvalFxMissing?h("p",null,"Approval requires an effective base-currency FX rate."):null):null):null,
  data?h("div",{className:"pl-collaboration-list"},h("h4",null,"Quotation revisions"),data.items.length?null:h("p",null,"No quotations recorded."),
   ...data.items.map(row=>h("article",{key:row.id,className:"pl-collaboration-card"},h("strong",null,quoteReference(row)),h("p",null,row.status+" · "+row.currencyCode+" "+row.grandTotal),
    commercial?h("small",null,"Internal cost "+(row.costTotal??"—")+" · Margin "+(row.marginPct??"—")+"%"):null,
    h("div",{className:"pl-collaboration-actions"},button(detail===row.id?"Hide customer content":"View customer content",()=>setDetail(detail===row.id?null:row.id)),
     commercial&&row.status==="DRAFT"?button("Edit draft",()=>choose(row,"update"),disabled):null,
     !row.sentAt&&["DRAFT","PENDING_APPROVAL"].includes(row.status)&&row.customerSnapshot?button("Download draft PDF",()=>exportDraft(row,"pdf"),disabled):null,
     !row.sentAt&&["DRAFT","PENDING_APPROVAL"].includes(row.status)&&row.customerSnapshot?button("Download draft DOCX",()=>exportDraft(row,"docx"),disabled):null,
     row.sentAt&&repository.documents?.issuedQuote?button("Get original PDF",()=>retrieveIssued(row,"pdf"),disabled):null,
     row.sentAt&&repository.documents?.issuedQuote?button("Get original DOCX",()=>retrieveIssued(row,"docx"),disabled):null,
     commercial&&row.status==="DRAFT"&&repository.documents?.quoteDeliveryEnabled?button("Issue to disposable mailbox",()=>issue(row),disabled||!data.lead.contact?.id):null,
     commercial&&row.status==="DRAFT"?button("Request approval",()=>void run(()=>write("request_approval",row,{})),disabled):null,
     commercial&&row.status==="PENDING_APPROVAL"?button("Return to draft",()=>void run(()=>write("return_draft",row,{})),disabled):null,
     !documentsOnly&&actor.role==="admin"&&row.status==="PENDING_APPROVAL"?button("Approve quotation",()=>void run(()=>write("approve",row,{})),disabled):null,
     commercial&&row.sentAt?button("Create revision",()=>choose(row,"revise"),disabled):null,
     commercial&&row.status==="SENT"?button("Record accepted",()=>void run(()=>write("decide",row,{status:"ACCEPTED"})),disabled):null,
     commercial&&row.status==="SENT"?button("Record rejected",()=>void run(()=>write("decide",row,{status:"REJECTED"})),disabled):null),
    ...["pdf","docx"].map(format=>{const link=issuedLinks[row.id+":"+format];return link?h("a",{key:format,href:link.url,download:link.filename,rel:"noreferrer",referrerPolicy:"no-referrer"},"Download original "+link.filename):null;}),
    repository.nativeQuotation?h(NativeQuotationActions,{key:leadId+":"+data.lead.version+":"+row.id+":"+row.version,adapter:repository.nativeQuotation,leadId,leadVersion:data.lead.version,row,commercial,disabled,run,onDelivered:async result=>{if(!mounted.current)return;snapshot.current(result.lead);setNotice("External quotation delivery recorded.");reset();await load();}}):null,
    detail===row.id?customerPanel(row.customerSnapshot):null)),
   h("div",{className:"pl-controls"},button("Previous page",()=>setOffset(v=>Math.max(0,v-25)),disabled||offset===0),button("Next page",()=>setOffset(v=>v+25),disabled||offset+25>=data.count)),
   !documentsOnly?h("h4",null,"Quotation follow-ups"):null,...(documentsOnly?[]:data.followUps).map(f=>h("article",{key:f.id,className:"pl-collaboration-card"},h("p",null,f.status+" · "+new Date(f.scheduledAt).toLocaleString("en-PH",{timeZone:"Asia/Manila"})),h("p",null,f.notes??""),
    commercial&&f.status==="SCHEDULED"?h("div",null,field("Contact outcome",followupNotes[f.id]??"",v=>setFollowupNotes(old=>({...old,[f.id]:v})),{maxLength:4000,multiline:true}),button("Complete follow-up",()=>void run(()=>write("complete_followup",f,{notes:followupNotes[f.id]})),disabled||!(followupNotes[f.id]??"").trim())):null))):null,
  h("p",null,"Draft download does not issue or send a quotation. Live customer email delivery remains deferred."));
}
export function QuotationRegistry({repository,onOpenLead}){
 const [query,setQuery]=useState(""),[search,setSearch]=useState(""),[offset,setOffset]=useState(0),[refresh,setRefresh]=useState(0),[data,setData]=useState(null),[error,setError]=useState(""),[loading,setLoading]=useState(true);
 useEffect(()=>{let active=true;setLoading(true);setError("");repository.quotes({query:search,offset}).then(v=>{if(active)setData(v);}).catch(e=>{if(active){setError(e.message);setData(null);}}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[repository,search,offset,refresh]);
 return h("section",{"aria-label":"Quotation Registry"},h("form",{className:"pl-controls",onSubmit:e=>{e.preventDefault();setSearch(query.trim());setOffset(0);setRefresh(v=>v+1);}},field("Search quotations",query,setQuery,{maxLength:120,type:"search"}),h("button",{type:"submit"},"Search"),button("Refresh",()=>setRefresh(v=>v+1),loading)),
  error?h("p",{role:"alert"},error):null,loading?h("p",{role:"status"},"Loading quotations…"):null,data?h("div",null,h("p",{role:"status"},data.count+" matching quotation revisions"),h("div",{className:"pl-table-scroll",role:"region","aria-label":"Quotation register",tabIndex:0},h("table",{className:"pl-registry-table"},
  h("thead",null,h("tr",null,...["Quotation","Lead","Status","Currency","Grand total","Validity"].map(x=>h("th",{key:x,scope:"col"},x)))),
  h("tbody",null,...data.items.map(row=>h("tr",{key:row.id},h("td",null,quoteReference(row)),h("td",null,button(row.leadNo+" · "+row.leadName,()=>onOpenLead(row.leadId))),h("td",null,row.status),h("td",null,row.currencyCode),h("td",null,row.grandTotal),h("td",null,row.validityDate??"—")))))),
  h("div",{className:"pl-controls"},button("Previous page",()=>setOffset(v=>Math.max(0,v-25)),loading||offset===0),button("Next page",()=>setOffset(v=>v+25),loading||offset+25>=data.count))):null);
}
