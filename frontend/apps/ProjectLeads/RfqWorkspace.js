import {createElement as h,useEffect,useMemo,useRef,useState} from "react";
import {RfqReplyEditor,RfqReplyAction,RfqReplyHistory} from "./RfqReplyEditor.js";
import {RfqComparison} from "./RfqComparison.js";
import {RfqImportPreview} from "./RfqImportPreview.js";
import {RfqRequestDocument} from "./RfqRequestDocument.js";
import {ClientDocumentLibrary} from "./ClientDocumentLibrary.js";
export function RfqQuotationDocuments({transport,record,actor}){
 const scoped=useMemo(()=>transport?.forRfq(record.version),[transport,record.version]);
 return scoped?h(ClientDocumentLibrary,{key:record.id+":"+record.version,transport:scoped,clientId:record.id,actor,reload:record.version,rfq:true}):h("p",null,"Supplier quotation document integration pending.");
}

const button=(label,click,disabled=false)=>h("button",{type:"button",onClick:click,disabled},label);
const display=value=>value??"—";
const toggle=(ids,id,checked)=>checked?[...ids,id]:ids.filter(value=>value!==id);
function Table({name,columns,rows}){
 return h("div",{className:"pl-table-scroll",role:"region","aria-label":name,tabIndex:0},h("table",{className:"pl-registry-table"},
  h("thead",null,h("tr",null,...columns.map(label=>h("th",{key:label,scope:"col"},label)))),
  h("tbody",null,...rows.map(row=>h("tr",{key:row.id},...row.cells.map((cell,index)=>h("td",{key:index},display(cell))))))));
}
function Select({label,value,options,onChange,disabled=false}){
 return h("label",{className:"pl-detail-field"},label,h("select",{"aria-label":label,value,onChange:event=>onChange(event.target.value),disabled},
  h("option",{value:""},"Select"),...options.map(([id,name])=>h("option",{key:id,value:id},name))));
}
function Field({label,value,onChange,type="text",disabled=false}){
 const attrs={"aria-label":label,value,onChange:event=>onChange(event.target.value),disabled};
 return h("label",{className:"pl-detail-field"},label,type==="textarea"?h("textarea",{...attrs,rows:3,maxLength:10000}):h("input",{...attrs,type}));
}
function RfqEditor({repository,record,onSaved,onCancel}){
 const [leadId,setLeadId]=useState(record?.leadId??""),[leads,setLeads]=useState([]),[cursor,setCursor]=useState(null),[query,setQuery]=useState("");
 const [selectedLead,setSelectedLead]=useState(null);
 const [masters,setMasters]=useState(null),[page,setPage]=useState(null),[supplierIds,setSupplierIds]=useState(record?[record.supplierId]:[]);
 const [lineIds,setLineIds]=useState(record?.lines.map(line=>line.boqLineId).filter(Boolean)??[]);
 const [due,setDue]=useState(record?.replyDueDate??""),[currency,setCurrency]=useState(record?.currencyRequestedCode??""),[notes,setNotes]=useState(record?.notes??"");
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[uncertain,setUncertain]=useState(false);
 const mounted=useRef(false),locked=useRef(false),requestId=useRef(null);
 async function run(action,accept){
  if(locked.current)return;
  locked.current=true;setBusy(true);setError("");
  try{const result=await action();if(mounted.current)accept(result);}
  catch(e){if(mounted.current)setError(e.message||"RFQ request failed.");}
  finally{locked.current=false;if(mounted.current)setBusy(false);}
 }
 function leadPage(next=null){
  return run(()=>repository.registry({query:query.trim(),cursor:next}),result=>{
   setLeads(previous=>next?[...previous,...result.items.filter(row=>!previous.some(old=>old.id===row.id))]:result.items);setCursor(result.nextCursor);
  });
 }
 function loadBoq(id,offset=0,refresh=false){
  return run(()=>repository.boq(id,{offset,limit:25}),result=>{
   if(!refresh&&page&&page.version!==result.version){setPage(null);setLineIds([]);setError("BOQ changed. Reload source items before saving.");return;}
   setLeadId(id);setPage(result);
   if(refresh)setLineIds([]);
  });
 }
 useEffect(()=>{mounted.current=true;void run(async()=>{
  const catalog=await repository.catalog("suppliers");
  const initial=record?await repository.boq(record.leadId):await repository.registry({});
  return {catalog,initial};
 },({catalog,initial})=>{setMasters(catalog);if(record){
  setPage(initial);
  const draft=record.history.filter(event=>event.action==="rfq.draft.saved").sort((a,b)=>(b.diff?.rfqVersion??0)-(a.diff?.rfqVersion??0))[0];
  if(draft?.diff?.leadVersion!==initial.version){setLineIds([]);setError("The source BOQ changed since this draft. Review and reselect the current items.");}
 }else{setLeads(initial.items);setCursor(initial.nextCursor);}});
 return()=>{mounted.current=false;};},[repository,record]);
 const currentSupplier=record&&masters&&!masters.suppliers.some(row=>row.id===record.supplierId);
 const supplierValid=supplierIds.length>0&&supplierIds.length<=(record?1:100)&&supplierIds.every(id=>masters?.suppliers.some(row=>row.id===id));
 function save(){
  if(locked.current||!page||!supplierValid||!lineIds.length||lineIds.length>200||uncertain)return;
  // Retain the same request identity across a failed response. Reconcile before retrying.
  if(!record&&!requestId.current)requestId.current=crypto.randomUUID();
  void run(async()=>{
   try{return await repository.writeRfq(record?"update":"create",{leadId,leadVersion:page.version,id:record?.id??null,version:record?.version??null,supplierIds,lineIds,replyDueDate:due||null,currency:currency||null,notes:notes||null,requestId:record?null:requestId.current});}
   catch(e){
    // A rejected HTTP response is definitive except duplicate request or unknown transport/receipt failure.
    if(!["22023","22P02","22007","22008"].includes(e?.code)&&mounted.current)setUncertain(true);
    throw e;
   }
  },onSaved);
 }
 return h("form",{className:"pl-detail-panel pl-rfq-panel","aria-label":record?"Edit RFQ draft":"Create RFQ drafts",onSubmit:event=>{event.preventDefault();save();}},
  h("h3",null,record?"Edit RFQ draft":"Create RFQ drafts"),
  error?h("p",{role:"alert",className:"pl-detail-error"},error):null,
  uncertain?h("p",{role:"status"},"Save not confirmed. Close this editor and refresh the RFQ registry before attempting another change."):null,
  record?h("p",null,record.lead.name+" · "+record.rfqNo):h("div",null,
   h(Field,{label:"Find lead",value:query,onChange:setQuery,disabled:busy}),
   button("Search leads",()=>leadPage(),busy||uncertain),
   h(Select,{label:"RFQ lead",value:leadId,options:[...leads,...(selectedLead&&!leads.some(row=>row.id===selectedLead.id)?[selectedLead]:[])].map(row=>[row.id,row.name+" · "+row.leadNo]),disabled:busy||uncertain,onChange:id=>{setSelectedLead(leads.find(row=>row.id===id)??null);setPage(null);setLeadId(id);setLineIds([]);if(id)loadBoq(id,0,true);}}),
   cursor?button("More leads",()=>leadPage(cursor),busy||uncertain):null),
  masters?h("fieldset",{className:"pl-rfq-options",disabled:busy||uncertain},h("legend",null,record?"Supplier":"Suppliers"),
   currentSupplier?h("p",null,"The previous supplier is inactive. Choose an active supplier."):null,
   ...masters.suppliers.map(supplier=>h("label",{key:supplier.id},h("input",{type:record?"radio":"checkbox",name:record?"rfq-supplier":undefined,checked:supplierIds.includes(supplier.id),onChange:event=>setSupplierIds(record?[supplier.id]:toggle(supplierIds,supplier.id,event.target.checked))}),supplier.name)),
   masters.suppliers.length?null:h("p",null,"No active suppliers.")):null,
  leadId?button("Reload BOQ source",()=>loadBoq(leadId,0,true),busy||uncertain):null,
  page?h("fieldset",{className:"pl-rfq-options",disabled:busy||uncertain},h("legend",null,"BOQ items"),
   h("p",null,"Source revision "+page.version+" · "+lineIds.length+" selected"),
   ...page.lines.map(line=>h("label",{key:line.id},h("input",{type:"checkbox",checked:lineIds.includes(line.id),onChange:event=>setLineIds(toggle(lineIds,line.id,event.target.checked))}),line.description+" · "+line.quantity+" "+line.unit.code)),
   page.lineCount===0?h("p",null,"No BOQ items recorded."):null,
   h("div",{className:"pl-controls"},button("Previous BOQ items",()=>loadBoq(leadId,Math.max(0,page.offset-page.limit)),busy||page.offset===0),button("Next BOQ items",()=>loadBoq(leadId,page.offset+page.limit),busy||page.offset+page.limit>=page.lineCount))):null,
  h("div",{className:"pl-detail-grid"},h(Field,{label:"Reply due date",type:"date",value:due,onChange:setDue,disabled:busy||uncertain}),
   h(Select,{label:"Requested currency",value:currency,options:(masters?.currencies??[]).map(row=>[row.code,row.code]),onChange:setCurrency,disabled:busy||uncertain}),
   h(Field,{label:"RFQ notes",type:"textarea",value:notes,onChange:setNotes,disabled:busy||uncertain})),
  h("div",{className:"pl-controls"},h("button",{type:"submit",className:"pl-add-lead",disabled:busy||uncertain||!page||!supplierValid||!lineIds.length||lineIds.length>200},record?"Save RFQ draft":"Create RFQs"),button("Close RFQ editor",onCancel,busy)));
}

function RfqFinalizeAction({record,repository,busy,onFinalize}){
 const [capability,setCapability]=useState(null);
 useEffect(()=>{
  let active=true;setCapability(null);
  repository.rfqFinalizeAvailable(record).then(value=>{if(active)setCapability(value);}).catch(()=>{if(active)setCapability(false);});
  return()=>{active=false;};
 },[repository,record.id,record.version]);
 if(!capability)return null;
 const priced=record.lines.filter(line=>line.quotedPrice!==null&&line.quotedCurrencyCode).length;
 return h("div",{className:"pl-controls"},
  h("span",null,priced+" of "+record.lines.length+" quotation lines priced. Partial responses are allowed."),
  button("Finalize supplier response",()=>{if(window.confirm("Finalize this supplier response? Quotation lines will be retained; BOQ prices will not change."))onFinalize();},busy||priced===0));
}
function RfqDetail({record,repository,actor,busy,finalizationUncertain,onEdit,onReply,onPreview,onDocument,onWrite,onFinalize,onBack,onRefresh}){
 return h("section",{className:"pl-detail-panel pl-rfq-panel","aria-label":"RFQ detail"},
  h("h3",null,record.rfqNo),h("p",null,record.status+" · Revision "+record.version+(record.overdue?" · Overdue":"")),
  h("p",null,record.lead.name+" · "+record.supplier.name),h("p",null,"Reply due: "+display(record.replyDueDate)+" · Currency: "+display(record.currencyRequestedCode)),
  h("p",null,display(record.notes)),
  record.replyReceivedAt?h("p",null,"Reply received: "+record.replyReceivedAt):null,
  h(Table,{name:"RFQ source items",columns:["Description","Quantity","Unit","Note","Source revision"],rows:record.lines.map(line=>({id:line.id,cells:[line.description,line.quantity,line.unit,line.note,record.sourceVersions[line.boqLineId]]}))}),
  h("h4",null,"Supplier quotation"),
  h(Table,{name:"Supplier quotation lines",columns:["Description","Quoted unit price","Currency","Lead time (days)","Supplier note","Revision"],rows:record.lines.map(line=>({id:line.id,cells:[line.description,line.quotedPrice,line.quotedCurrencyCode,line.quotedLeadTimeDays,line.supplierNote,line.version]}))}),
  h(RfqReplyHistory,{record}),
  h(RfqQuotationDocuments,{transport:repository.documents,record,actor}),
  h("h4",null,"Lifecycle history"),
  h(Table,{name:"RFQ history",columns:["Event","Date"],rows:record.history.map(event=>({id:event.id,cells:[({"rfq.draft.saved":"Draft saved","rfq.sent.manual":"Manually issued","rfq.cancelled":"Cancelled","rfq.reply.saved":"Supplier reply saved","rfq.replied":"Supplier response finalized"})[event.action]??event.action,event.createdAt]}))}),
  h("div",{className:"pl-controls"},
   record.status==="DRAFT"?button("Edit RFQ draft",onEdit,busy):null,
   record.status==="SENT"?h(RfqReplyAction,{record,repository,busy,onReply,onPreview}):null,
   record.status==="SENT"?h(RfqFinalizeAction,{key:record.id+":"+record.version,record,repository,busy:busy||finalizationUncertain,onFinalize}):null,
   record.status==="DRAFT"?button("Mark manually issued",()=>onWrite("issue"),busy||!record.replyDueDate):null,
   ["DRAFT","SENT","REPLIED"].includes(record.status)?button("Cancel RFQ",()=>{if(window.confirm("Cancel this RFQ? Its history will be retained."))onWrite("cancel");},busy):null,
   button("Preview RFQ request document",onDocument,busy),
   button("Refresh RFQ detail",onRefresh,busy),button("Back to RFQs",onBack,busy)));
}
export function RfqWorkspace({repository}){
 const [data,setData]=useState(null),[record,setRecord]=useState(null),[editor,setEditor]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const mounted=useRef(false),locked=useRef(false);
 const [finalizationUncertain,setFinalizationUncertain]=useState(false);
 const [comparing,setComparing]=useState(false);
 async function run(action,accept){
  if(locked.current)return;
  locked.current=true;setBusy(true);setError("");
  try{const result=await action();if(mounted.current)accept(result);}
  catch(e){if(mounted.current)setError(e.message||"RFQ request failed.");}
  finally{locked.current=false;if(mounted.current)setBusy(false);}
 }
 function load(offset=0){return run(()=>repository.rfqs({offset}),result=>{setData(result);setRecord(null);setEditor(null);setFinalizationUncertain(false);});}
 function open(id){return run(()=>repository.rfqs({id}),result=>{setRecord(result.record);setEditor(null);setFinalizationUncertain(false);});}
 function lifecycle(operation){
  return run(()=>repository.writeRfq(operation,{id:record.id,leadId:record.leadId,version:record.version}),result=>{setRecord(result.records[0]);setNotice(operation==="issue"?"Manual issuance recorded. No email was sent.":"RFQ cancelled.");});
 }
 function finalize(){
  if(finalizationUncertain||locked.current)return;
  const snapshot=record;
  return run(async()=>{
   try{return await repository.finalizeRfq(snapshot);}
   catch(error){
    // Never retry a possibly committed finalization. Read signed current state instead.
    if(mounted.current)setFinalizationUncertain(true);
    const fresh=await repository.rfqs({id:snapshot.id,leadId:snapshot.leadId});
    return {...fresh,unconfirmed:true,reason:error.message};
   }
  },result=>{
   setRecord(result.record);setFinalizationUncertain(false);
   setNotice(result.unconfirmed?"Finalization response not confirmed. Current RFQ state: "+result.record.status+". "+result.reason:"Supplier response finalized.");
  });
 }
 useEffect(()=>{mounted.current=true;void load();return()=>{mounted.current=false;};},[repository]);
 function saved(result){
  setEditor(null);setRecord(result.records.length===1?result.records[0]:null);setNotice(result.records.length+" RFQ draft(s) saved.");
  if(result.records.length>1)void load();
 }
 return h("section",{className:"pl-rfq-panel","aria-label":"Supplier RFQ workspace","aria-busy":busy},
  error?h("p",{role:"alert",className:"pl-detail-error"},error):null,
  notice?h("p",{role:"status"},notice):null,
  finalizationUncertain?h("p",{role:"status"},"Finalization outcome uncertain. Refresh RFQ detail before retrying."):null,
  comparing?h(RfqComparison,{repository,onClose:()=>{setComparing(false);void load();}}):
  editor?.document?h(RfqRequestDocument,{key:editor.record.id+":"+editor.record.version,repository,record:editor.record,onClose:()=>open(record.id)}):
  editor?.preview?h(RfqImportPreview,{key:editor.record.id+":"+editor.record.version,repository,record:editor.record,onClose:()=>open(record.id)}):
  editor?.reply?h(RfqReplyEditor,{key:editor.record.id+":"+editor.record.version,repository,record:editor.record,onSaved:result=>{setEditor(null);setRecord(result.record);setNotice("Supplier reply saved.");},onCancel:()=>{setEditor(null);open(record.id);}}):
  editor?h(RfqEditor,{key:editor.record?.id??"new",repository,record:editor.record,onSaved:saved,onCancel:()=>{setEditor(null);if(record)open(record.id);else load();}}):
   record?h(RfqDetail,{record,repository,actor:data?.actor,busy,finalizationUncertain,onEdit:()=>setEditor({record}),onReply:()=>{setNotice("");setEditor({record,reply:true});},onPreview:()=>{setNotice("");setEditor({record,preview:true});},onDocument:()=>{setNotice("");setEditor({record,document:true});},onWrite:lifecycle,onFinalize:finalize,onBack:()=>load(),onRefresh:()=>open(record.id)}):
   h("div",null,h("div",{className:"pl-controls"},button("New RFQ",()=>{setNotice("");setEditor({record:null});},busy||!data),button("Refresh RFQs",()=>load(data?.offset??0),busy),button("Compare quotations",()=>{setNotice("");setComparing(true);},busy||!data)),
    busy?h("p",{role:"status"},"Loading RFQs…"):null,
    data?h("div",null,h("p",null,data.count+" RFQs"),h(Table,{name:"RFQ registry",columns:["RFQ","Lead","Supplier","Status","Reply due","Items"],rows:data.items.map(row=>({id:row.id,cells:[button(row.rfqNo,()=>open(row.id),busy),row.lead.name,row.supplier.name,row.status+(row.overdue?" · Overdue":""),row.replyDueDate,row.lineCount]}))}),
     data.items.length?null:h("p",null,"No RFQs found."),
     h("div",{className:"pl-controls"},button("Previous RFQs",()=>load(Math.max(0,data.offset-data.limit)),busy||data.offset===0),button("Next RFQs",()=>load(data.offset+data.limit),busy||data.offset+data.limit>=data.count))):null));
}
