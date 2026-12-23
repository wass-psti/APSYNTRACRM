import {createElement as h,useEffect,useRef,useState} from "react";
import {comparisonMatrix,offerSelection,selectOffer} from "./rfq-comparison.js";

const button=(label,onClick,disabled=false)=>h("button",{type:"button",onClick,disabled},label);
const money=(value,currency)=>value===null?"—":currency+" "+value;
const toggle=(items,id,checked)=>checked?[...items,id]:items.filter(item=>item!==id);
const eligible=row=>["REPLIED","APPLIED"].includes(row.status);

function ComparisonTable({result,rfqIds,available,selection,onSelect,busy}){
 const matrix=comparisonMatrix(result,rfqIds);
 return h("section",{"aria-label":"Quotation comparison results"},
  h("h4",null,"Comparison results"),
  h("p",null,"Comparison currency: "+result.currencyCode+" · FX date: "+result.calculationDate+" · BOQ revision: "+result.leadVersion),
  h("p",null,"Lowest prices use exact server values before display rounding. Complete totals include every selected BOQ item; no prices are applied to the BOQ."),
  h("div",{className:"pl-table-scroll",role:"region","aria-label":"Scrollable quotation comparison",tabIndex:0},
   h("table",{className:"pl-registry-table pl-rfq-comparison-table","aria-label":"Side-by-side supplier quotation comparison"},
    h("thead",null,h("tr",null,h("th",{scope:"col"},"BOQ item"),h("th",{scope:"col"},"Quantity"),
     ...matrix.quotations.map(quote=>h("th",{key:quote.rfqId,scope:"col"},quote.supplier,h("div",null,quote.rfqNo+" · Revision "+quote.rfqVersion))))),
    h("tbody",null,...matrix.rows.map(row=>h("tr",{key:row.id},
     h("th",{scope:"row"},row.description),h("td",null,row.quantity),
     ...row.offers.map((line,index)=>h("td",{key:matrix.quotations[index].rfqId},
      h("div",null,"Quoted unit: "+money(line.quotedPrice,line.quotedCurrencyCode)),
      h("div",null,"Normalized unit: "+money(line.normalizedUnitPrice,result.currencyCode)),
      h("div",null,"Extended: "+money(line.normalizedTotal,result.currencyCode)),
      h("div",null,"Lead time: "+(line.leadTimeDays===null?"—":line.leadTimeDays+" days")),
      h("div",null,line.stateLabel),
      line.rank?h("strong",null,line.rank):null,
      available&&line.state==="READY"?h("label",null,h("input",{type:"checkbox",disabled:busy,
       "aria-label":"Select offer "+matrix.quotations[index].rfqNo+" · "+row.id,
       checked:selection.some(item=>item.boqLineId===row.id&&item.quotationLineId===line.quotationLineId),
       onChange:e=>onSelect(offerSelection(matrix.quotations[index],line),e.target.checked)}),"Select offer"):null))))),
    h("tfoot",null,h("tr",null,h("th",{scope:"row",colSpan:2},"Complete-set total"),
     ...matrix.quotations.map(quote=>h("td",{key:quote.rfqId},
      h("strong",null,quote.completeTotal===null?"Not comparable":money(quote.completeTotal,result.currencyCode)),
      h("div",null,quote.comparableCount+" of "+result.lineIds.length+" comparable items"),
      quote.rank?h("strong",null,quote.rank):null)))))));
}

export function RfqComparison({repository,onClose}){
 const [query,setQuery]=useState(""),[leads,setLeads]=useState([]),[cursor,setCursor]=useState(null),[lead,setLead]=useState(null);
 const [rfqs,setRfqs]=useState(null),[boq,setBoq]=useState(null),[rfqIds,setRfqIds]=useState([]),[lineIds,setLineIds]=useState([]);
 const [result,setResult]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const [available,setAvailable]=useState(false),[selection,setSelection]=useState([]),[preview,setPreview]=useState(null);
 const [confirmed,setConfirmed]=useState(false),[receipt,setReceipt]=useState(null),[uncertain,setUncertain]=useState(null),[refreshError,setRefreshError]=useState("");
 const mounted=useRef(false),locked=useRef(false);
 function clearPreview(){setPreview(null);setConfirmed(false);}
 function resetApplication(){setAvailable(false);setSelection([]);clearPreview();}
 function chooseOffer(offer,checked){setSelection(old=>selectOffer(old,offer,checked));clearPreview();}
 function previewApplication(){
  clearPreview();
  void run(()=>repository.previewRfqApplication({leadId:result.leadId,leadVersion:result.leadVersion,selection}),setPreview);
 }
 function clearSources(){
  setRfqs(null);setBoq(null);setRfqIds([]);setLineIds([]);setResult(null);resetApplication();
 }
 async function readSources(id){
  const [quotes,items]=await Promise.all([repository.rfqs({leadId:id,limit:25}),repository.boq(id,{limit:25,offset:0})]);
  if(mounted.current){setRfqs(quotes);setBoq(items);}
 }
 async function refreshAfterCommit(id){
  try{await readSources(id);if(mounted.current)setRefreshError("");}
  catch(e){if(mounted.current)setRefreshError("Application succeeded, but the BOQ/RFQ refresh failed. Retry the read only: "+(e.message||"Refresh failed."));}
 }
 async function acceptCommit(committed,id){
  if(!mounted.current)return;
  setReceipt(committed);setUncertain(null);clearSources();
  await refreshAfterCommit(id);
 }
 function applyApplication(){
  if(locked.current||!confirmed||!preview||!result||!selection.length)return;
  const input={leadId:result.leadId,leadVersion:result.leadVersion,selection,preview};
  void run(async()=>{
   const committed=await repository.applyRfqPrices(input);
   await acceptCommit(committed,input.leadId);
  },()=>{},e=>{
   clearSources();setReceipt(null);setRefreshError("");
   if(e.code==="PT409"){setError("Application conflict. Reload comparison sources and review a new selection. "+e.message);return;}
   if(["22023","23514","23503","23505","42501","PT404","PGRST202"].includes(e.code)){
    setError("Application rejected. No application receipt was committed. "+e.message+" Reload comparison sources before retrying.");return;
   }
   setUncertain(input);setError("Application outcome is unconfirmed. Check application outcome before submitting again. "+(e.message||"Response unavailable."));
  });
 }
 function checkOutcome(){
  if(!uncertain)return;
  const input=uncertain;
  void run(async()=>{
   const recovered=await repository.reconcileRfqApplication(input);
   if(recovered)await acceptCommit(recovered,input.leadId);
   return recovered;
  },recovered=>{if(!recovered)setError("No matching committed revision was established. Outcome remains unconfirmed; review the current BOQ before a new submission.");},
   e=>setError("Application outcome remains unconfirmed. "+(e.message||"Readback failed.")));
 }
 async function run(action,accept,onError=null){
  if(locked.current)return;
  locked.current=true;setBusy(true);setError("");
  try{const data=await action();if(mounted.current)accept(data);}
  catch(e){if(mounted.current){if(onError)onError(e);else setError(e.message||"Comparison request failed.");}}
  finally{locked.current=false;if(mounted.current)setBusy(false);}
 }
 function search(next=null){
  return run(()=>repository.registry({query:query.trim(),cursor:next}),page=>{
   setLeads(old=>next?[...old,...page.items.filter(row=>!old.some(item=>item.id===row.id))]:page.items);
   setCursor(page.nextCursor);
  });
 }
 useEffect(()=>{mounted.current=true;void search();return()=>{mounted.current=false;};},[repository]);
 function chooseLead(id){
  const selected=leads.find(row=>row.id===id)??(lead?.id===id?lead:null);
  setLead(selected);clearSources();setReceipt(null);setUncertain(null);setRefreshError("");setError("");
  if(selected)void run(()=>readSources(id),()=>{});
 }
 function quotePage(offset){void run(()=>repository.rfqs({leadId:lead.id,limit:25,offset}),setRfqs);}
 function boqPage(offset){void run(()=>repository.boq(lead.id,{limit:25,offset}),page=>{
  if(page.version!==boq.version){setLineIds([]);setRfqIds([]);setResult(null);resetApplication();setError("BOQ changed. Review and reselect the current items and quotations.");}
  setBoq(page);
 });}
 function changeSelection(setter,id,checked){setter(old=>toggle(old,id,checked));setResult(null);resetApplication();}
 function compare(){
  setResult(null);resetApplication();
  void run(async()=>{
   const data=await repository.compareRfqs({leadId:lead.id,rfqIds,lineIds});
   try{return {data,installed:await repository.rfqApplyAvailable({leadId:lead.id})};}
   catch(error){return {data,installed:false,capabilityError:error.message||"Unable to check quotation application."};}
  },({data,installed,capabilityError})=>{setResult(data);setAvailable(installed);if(capabilityError)setError(capabilityError);});
 }
 const leadOptions=lead&&!leads.some(row=>row.id===lead.id)?[lead,...leads]:leads;
 return h("section",{className:"pl-detail-panel pl-rfq-panel","aria-label":"Supplier quotation comparison","aria-busy":busy},
  h("h3",null,"Side-by-side supplier quotation comparison"),
  h("p",null,"Select one lead, at least two finalized RFQs, and the same BOQ items for every quotation."),
  error?h("p",{role:"alert",className:"pl-detail-error"},error):null,
  h("div",{className:"pl-controls"},
   h("label",{className:"pl-detail-field"},"Find comparison lead",h("input",{value:query,disabled:busy,onChange:e=>setQuery(e.target.value),"aria-label":"Find comparison lead"})),
   button("Search comparison leads",()=>search(),busy),cursor?button("More comparison leads",()=>search(cursor),busy):null,
   button("Back to RFQs",onClose,busy)),
  h("label",{className:"pl-detail-field"},"Comparison lead",h("select",{value:lead?.id??"",disabled:busy,onChange:e=>chooseLead(e.target.value),"aria-label":"Comparison lead"},
   h("option",{value:""},"Select"),...leadOptions.map(row=>h("option",{key:row.id,value:row.id},row.name+" · "+row.leadNo)))),
  lead?button("Reload comparison sources",()=>chooseLead(lead.id),busy):null,
  uncertain?h("section",{"aria-label":"Unconfirmed quotation application"},
   h("p",{role:"status"},"The last application outcome is unconfirmed. Readback will not submit another transaction."),
   button("Check application outcome",checkOutcome,busy)):null,
  receipt?h("section",{"aria-label":"Quotation application receipt"},
   h("h4",null,receipt.recovered?"Application verified from revision history":"Quotation prices applied"),
   h("p",{role:"status"},receipt.updatedCount+" BOQ items applied · BOQ revision "+receipt.version),
   h("p",null,"Revision ID: "+receipt.revisionId),
   h("p",null,"BOQ buying total: "+money(receipt.totals.costTotal,receipt.currencyCode)),
   h("p",null,"BOQ selling total: "+money(receipt.totals.sellingTotal,receipt.currencyCode)),
   refreshError?h("div",null,h("p",{role:"alert"},refreshError),button("Retry BOQ and RFQ refresh",()=>void run(()=>refreshAfterCommit(lead.id),()=>{}),busy)):null):null,
  rfqs?h("div",null,
   h("fieldset",{className:"pl-rfq-options",disabled:busy},h("legend",null,"Finalized supplier RFQs ("+rfqIds.length+" selected)"),
    ...rfqs.items.filter(eligible).map(row=>h("label",{key:row.id},
     h("input",{type:"checkbox","aria-label":"Compare RFQ "+row.rfqNo,checked:rfqIds.includes(row.id),disabled:!rfqIds.includes(row.id)&&rfqIds.length>=50,onChange:e=>changeSelection(setRfqIds,row.id,e.target.checked)}),
     row.supplier.name+" · "+row.rfqNo+" · "+row.status+" · Revision "+row.version)),
    rfqs.items.some(eligible)?null:h("p",null,"No finalized quotations on this page.")),
   h("div",{className:"pl-controls"},button("Previous comparison RFQs",()=>quotePage(Math.max(0,rfqs.offset-rfqs.limit)),busy||rfqs.offset===0),
    button("Next comparison RFQs",()=>quotePage(rfqs.offset+rfqs.limit),busy||rfqs.offset+rfqs.limit>=rfqs.count))):null,
  boq?h("div",null,
   h("fieldset",{className:"pl-rfq-options",disabled:busy},h("legend",null,"Common BOQ items ("+lineIds.length+" selected)"),
    ...boq.lines.map(line=>h("label",{key:line.id},h("input",{type:"checkbox","aria-label":"Compare BOQ "+line.description+" · "+line.id,checked:lineIds.includes(line.id),disabled:!lineIds.includes(line.id)&&lineIds.length>=200,onChange:e=>changeSelection(setLineIds,line.id,e.target.checked)}),line.description+" · "+line.quantity+" "+line.unit.code)),
    boq.lines.length?null:h("p",null,"No BOQ items on this page.")),
   h("div",{className:"pl-controls"},button("Previous comparison BOQ items",()=>boqPage(Math.max(0,boq.offset-boq.limit)),busy||boq.offset===0),
    button("Next comparison BOQ items",()=>boqPage(boq.offset+boq.limit),busy||boq.offset+boq.limit>=boq.lineCount))):null,
  button("Run quotation comparison",compare,busy||!lead||!rfqs||!boq||rfqIds.length<2||!lineIds.length),
  busy?h("p",{role:"status"},"Loading comparison…"):null,
  result?h(ComparisonTable,{result,rfqIds,available,selection,onSelect:chooseOffer,busy}):null,
  result&&!available?h("p",{role:"status"},"Quotation price application is not available. Comparison remains read-only."):null,
  result&&available?h("section",{"aria-label":"Selected supplier offers"},
   h("h4",null,"Selected supplier offers"),
   h("p",null,selection.length+" selected BOQ items · "+new Set(selection.map(row=>row.rfqId)).size+" quotations"),
   h("div",{className:"pl-controls"},button("Clear selected offers",()=>{setSelection([]);clearPreview();},busy||!selection.length),
    button("Preview selected BOQ prices",previewApplication,busy||!selection.length)),
   preview?h("section",{"aria-label":"Quotation application preview"},
    h("h4",null,"Reviewed quotation application preview"),
    h("p",null,"BOQ revision "+preview.leadVersion+" · "+preview.currencyCode+" · FX date "+preview.calculationDate),
    h("ul",null,...preview.offers.map(offer=>h("li",{key:offer.boqLineId},
     h("strong",null,offer.description),h("div",null,offer.supplier+" · "+offer.rfqNo+" · Quantity: "+offer.quantity),
     h("div",null,"Current buying unit: "+money(offer.currentBuyingPrice,offer.currentBuyingCurrencyCode)),
     h("div",null,"Proposed buying unit: "+money(offer.quotedPrice,offer.quotedCurrencyCode)),
     h("div",null,"Normalized unit: "+money(offer.normalizedUnitPrice,preview.currencyCode)+" · Extended: "+money(offer.normalizedTotal,preview.currencyCode))))),
    h("p",null,"Preview only. No BOQ prices have been changed."),
    h("label",null,h("input",{type:"checkbox",checked:confirmed,disabled:busy,onChange:e=>setConfirmed(e.target.checked),"aria-label":"Confirm reviewed quotation prices"})," I have reviewed these quotation price changes."),
    button("Confirm and apply selected prices",applyApplication,busy||!confirmed)):null):null);
}
