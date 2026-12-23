import {createElement as h,useEffect,useRef,useState} from "react";

const fields=[["quotedPrice","Quoted unit price"],["quotedCurrencyCode","Quotation currency"],["quotedLeadTimeDays","Supplier lead time (days)"],["supplierNote","Supplier note"]];
const button=(label,onClick,disabled=false)=>h("button",{type:"button",onClick,disabled},label);
const inputValue=value=>value==null?"":String(value);
const display=value=>value==null||value===""?"—":String(value);
function snapshot(record){
 return Object.fromEntries(record.lines.map(line=>[line.id,Object.fromEntries(fields.map(([key])=>[key,inputValue(line[key])]))]));
}
// Only changed fields are sent; a deliberately emptied field becomes null.
function replyPatches(record,values){
 const patches=[];
 for(const [index,line] of record.lines.entries()){
  const row=values[line.id],patch={id:line.id,version:line.version};
  for(const [key,label] of fields){
   if(row[key]===inputValue(line[key]))continue;
   const value=key==="supplierNote"?row[key]:row[key].trim();
   if(key==="quotedPrice"&&value&&!/^\d{1,14}(?:\.\d{1,4})?$/.test(value))throw Error("Item "+(index+1)+": enter a nonnegative price with up to 14 integer and 4 fractional digits.");
   if(key==="quotedLeadTimeDays"&&value&&(!/^\d+$/.test(value)||Number(value)>3650))throw Error("Item "+(index+1)+": lead time must be a whole number from 0 to 3650.");
   if(key==="quotedCurrencyCode"&&value&&!/^[A-Z]{3}$/.test(value))throw Error("Item "+(index+1)+": invalid quotation currency.");
   if(key==="supplierNote"&&Array.from(value).length>2000)throw Error("Item "+(index+1)+": supplier note exceeds 2000 characters.");
   patch[key]=value===""?null:key==="quotedLeadTimeDays"?Number(value):value;
  }
  if(Object.keys(patch).length>2){
   if(row.quotedPrice.trim()&&!row.quotedCurrencyCode.trim())throw Error("Item "+(index+1)+": select a currency for the quoted price.");
   patches.push(patch);
  }
 }
 return patches;
}
export function RfqReplyAction({record,repository,busy,onReply,onPreview}){
 const [state,setState]=useState("checking"),[attempt,setAttempt]=useState(0);
 useEffect(()=>{
  let current=true;setState("checking");
  if(typeof repository.rfqReplyAvailable!=="function"){setState("inactive");return;}
  repository.rfqReplyAvailable({leadId:record.leadId,id:record.id,version:record.version}).then(available=>{if(current)setState(available?"ready":"inactive");}).catch(()=>{if(current)setState("error");});
  return()=>{current=false;};
 },[repository,record.id,record.leadId,record.version,attempt]);
 if(state==="ready")return h("div",{className:"pl-controls"},button("Edit supplier reply",onReply,busy),onPreview?button("Preview quotation import",onPreview,busy):null);
 if(state==="error")return h("span",null,"Supplier reply availability could not be checked. ",button("Retry reply availability",()=>setAttempt(n=>n+1),busy));
 return h("span",{role:"status"},state==="checking"?"Checking supplier reply availability…":"Supplier reply integration pending.");
}
export function RfqReplyEditor({repository,record,onSaved,onCancel}){
 const [values,setValues]=useState(()=>snapshot(record)),[currencies,setCurrencies]=useState(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[recovery,setRecovery]=useState(""),[attempt,setAttempt]=useState(0);
 const locked=useRef(false),mounted=useRef(false);
 useEffect(()=>{
  mounted.current=true;let current=true;
  setCurrencies(null);setError("");
  repository.catalog("suppliers").then(result=>{if(current)setCurrencies(result.currencies.map(row=>row.code));}).catch(e=>{if(current)setError(e.message||"Could not load quotation currencies.");});
  return()=>{current=false;mounted.current=false;};
 },[repository,attempt]);
 function change(id,key,value){setValues(previous=>({...previous,[id]:{...previous[id],[key]:value}}));}
 const changed=record.lines.some(line=>fields.some(([key])=>values[line.id][key]!==inputValue(line[key])));
 async function save(event){
  event.preventDefault();
  if(locked.current||recovery||!currencies||!changed)return;
  setError("");
  let lines;
  try{lines=replyPatches(record,values);}
  catch(e){setError(e.message);return;}
  if(!lines.length)return;
  locked.current=true;setBusy(true);
  try{
   const result=await repository.saveRfqReply({leadId:record.leadId,id:record.id,version:record.version,lines});
   if(mounted.current)onSaved(result);
  }catch(e){
   if(mounted.current){
    setError(e.message||"Supplier reply could not be saved.");
    if(e.code==="PT409")setRecovery("The RFQ has changed. Reload its authoritative detail before editing again.");
    else if(!["22023","22P02","22003","23514"].includes(e.code))setRecovery("Save not confirmed. Reload the authoritative RFQ detail before editing again.");
   }
  }finally{locked.current=false;if(mounted.current)setBusy(false);}
 }
 return h("form",{className:"pl-detail-panel pl-rfq-panel","aria-label":"Edit supplier reply",onSubmit:save,noValidate:true},
  h("h3",null,"Edit supplier reply"),
  h("p",null,record.rfqNo+" · "+record.supplier.name+" · Revision "+record.version),
  h("p",null,"Edit only the fields you need. Clear an input to remove its existing value. Saving does not finalize the response."),
  error?h("p",{role:"alert",className:"pl-detail-error"},error):null,
  recovery?h("p",{role:"status"},recovery):null,
  !currencies?button("Reload quotation currencies",()=>setAttempt(n=>n+1),busy||!!recovery):null,
  ...record.lines.map((line,index)=>{
   const row=values[line.id],prefix="Item "+(index+1)+" — ";
   return h("fieldset",{key:line.id,className:"pl-rfq-reply-item",disabled:busy||!!recovery||!currencies},
    h("legend",null,"Item "+(index+1)+": "+line.description),
    h("p",null,line.quantity+" "+line.unit+" · Revision "+line.version),
    h("div",{className:"pl-detail-grid"},
     ...fields.map(([key,label])=>{
      const attrs={"aria-label":prefix+label,value:row[key],onChange:event=>change(line.id,key,event.target.value)};
      const options=key==="quotedCurrencyCode"?[...new Set([...(currencies??[]),...(row[key]?[row[key]]:[])])]:[];
      const control=key==="quotedCurrencyCode"?h("select",attrs,h("option",{value:""},"Select currency"),...options.map(code=>h("option",{key:code,value:code},code))):
       key==="supplierNote"?h("textarea",{...attrs,rows:3,maxLength:2000}):h("input",{...attrs,type:"text",inputMode:key==="quotedPrice"?"decimal":"numeric",autoComplete:"off"});
      return h("label",{key,className:"pl-detail-field"},label,control);
     })));
  }),
  h("div",{className:"pl-controls"},h("button",{type:"submit",className:"pl-add-lead",disabled:busy||!!recovery||!currencies||!changed},busy?"Saving supplier reply…":"Save supplier reply"),
   button(recovery?"Reload RFQ detail":"Close supplier reply editor",onCancel,busy)));
}
export function RfqReplyHistory({record}){
 const events=record.history.filter(event=>event.action==="rfq.reply.saved");
 if(!events.length)return null;
 return h("section",{"aria-label":"Supplier reply history"},h("h4",null,"Supplier reply history"),
  ...events.map(event=>h("details",{key:event.id,className:"pl-rfq-reply-audit"},h("summary",null,"Quotation revision "+display(event.diff?.rfqVersion)+" · "+display(event.createdAt)),
   ...(event.diff?.lines??[]).map(change=>{
    const line=record.lines.find(row=>row.id===change.id);
    return h("div",{key:change.id},h("strong",null,line?.description??change.id),
     ...fields.filter(([key])=>change.before?.[key]!==change.after?.[key]).map(([key,label])=>h("p",{key},label+": "+display(change.before?.[key])+" → "+display(change.after?.[key]))));
   }))));
}
