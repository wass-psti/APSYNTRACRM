import {createElement as h,useEffect,useRef,useState} from "react";
import {parseBoqClipboard} from "./boq-clipboard.js";
import {replyImportFields,previewRfqClipboard,commitRfqClipboard} from "./rfq-import-preview.js";

const button=(label,onClick,disabled=false)=>h("button",{type:"button",onClick,disabled},label);
const display=value=>value===null||value===undefined?"—":String(value);
function Table({name,columns,rows}){
 return h("div",{className:"pl-table-scroll",role:"region","aria-label":name,tabIndex:0},h("table",{className:"pl-registry-table"},
  h("thead",null,h("tr",null,...columns.map(label=>h("th",{key:label,scope:"col"},label)))),
  h("tbody",null,...rows.map((row,index)=>h("tr",{key:index},...row.map((cell,i)=>h("td",{key:i},display(cell))))))));
}
export function RfqImportPreview({repository,record,onClose}){
 const [text,setText]=useState(""),[hasHeader,setHasHeader]=useState(true),[mapping,setMapping]=useState({id:0,quotedPrice:1,quotedCurrencyCode:2});
 const [result,setResult]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [confirmed,setConfirmed]=useState(false),[recovery,setRecovery]=useState(""),[saved,setSaved]=useState(null);
 const locked=useRef(false),mounted=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 let parsed=[],parseError="";
 try{parsed=parseBoqClipboard(text);}catch(e){parseError=e.message;}
 const columnCount=parsed.reduce((max,row)=>Math.max(max,row.length),0);
 function change(action){action();setResult(null);setError("");setConfirmed(false);}
 const frozen=busy||!!recovery||!!saved;
 function map(key,value){change(()=>setMapping(previous=>{const next={...previous};if(value==="")delete next[key];else next[key]=Number(value);return next;}));}
 async function preview(event){
  event.preventDefault();if(locked.current||frozen||parseError||!text.trim())return;
  locked.current=true;setBusy(true);setError("");setResult(null);setConfirmed(false);
  try{const next=await previewRfqClipboard(repository,record,{text,mapping,hasHeader});if(mounted.current)setResult(next);}
  catch(e){if(mounted.current)setError(e.message||"Quotation preview failed.");}
  finally{locked.current=false;if(mounted.current)setBusy(false);}
 }
 async function commit(){
  if(locked.current||frozen||!confirmed||!result||result.stale||result.validCount!==result.rows.length)return;
  locked.current=true;setBusy(true);setError("");setConfirmed(false);
  try{
   const receipt=await commitRfqClipboard(repository,record,{text,mapping,hasHeader},result);
   if(mounted.current)setSaved(receipt.record);
  }catch(e){
   if(mounted.current){
    setError(e.message||"Quotation import failed.");
    setResult(null);
    if(e.code==="PT409")setRecovery("The RFQ has changed. Reload its authoritative detail before importing again.");
    else if(!["IMPORT_INVALID","22023","22P02","22003","23514"].includes(e.code))setRecovery("Import not confirmed. Reload the authoritative RFQ detail before attempting another import.");
   }
  }finally{locked.current=false;if(mounted.current)setBusy(false);}
 }
 if(saved)return h("section",{className:"pl-detail-panel pl-rfq-panel","aria-label":"Quotation import receipt"},
  h("h3",null,"Quotation import saved"),h("p",{role:"status"},"Quotation import saved. Revision "+saved.version+"."),
  h("p",null,"All "+result.rows.length+" quotation rows saved together. The RFQ remains Sent."),
  button("View imported quotation",onClose));
 return h("form",{className:"pl-detail-panel pl-rfq-panel","aria-label":"Quotation import preview",onSubmit:preview},
  h("h3",null,"Quotation import preview"),
  h("p",null,record.rfqNo+" · "+record.supplier.name+" · Revision "+record.version),
  h("p",null,"Paste tab-separated spreadsheet rows. Match the exact RFQ line IDs below. Preview does not save a quotation. Confirm a fully valid batch to import it; importing does not finalize the RFQ."),
  h("details",null,h("summary",null,"RFQ line identities and revisions"),
   h(Table,{name:"RFQ import source lines",columns:["RFQ line ID","Description","Revision"],rows:record.lines.map(line=>[line.id,line.description,line.version])})),
  h("label",{className:"pl-detail-field"},"Quotation spreadsheet",h("textarea",{"aria-label":"Quotation spreadsheet",value:text,rows:7,maxLength:500000,disabled:frozen,onChange:e=>change(()=>setText(e.target.value))})),
  h("label",{className:"pl-detail-field"},h("input",{type:"checkbox",checked:hasHeader,disabled:frozen,onChange:e=>change(()=>setHasHeader(e.target.checked))}),"First row contains headings"),
  h("div",{className:"pl-detail-grid"},...replyImportFields.map(([key,label,required])=>h("label",{key,className:"pl-detail-field"},label+(required?" (required)":" (optional)"),
   h("select",{"aria-label":"Map "+label,value:mapping[key]??"",disabled:frozen,onChange:e=>map(key,e.target.value)},
    h("option",{value:""},"Not mapped"),...Array.from({length:columnCount},(_,i)=>h("option",{key:i,value:i},"Column "+(i+1)+(hasHeader&&parsed[0]?.[i]?" — "+parsed[0][i]:""))))))),
  parseError||error?h("p",{role:"alert",className:"pl-detail-error"},parseError||error):null,
  recovery?h("p",{role:"status"},recovery):null,
  h("div",{className:"pl-controls"},h("button",{type:"submit",className:"pl-add-lead",disabled:frozen||!!parseError||!text.trim()},"Validate quotation preview"),
   button(recovery?"Reload RFQ detail":"Close quotation preview",onClose,busy)),
  result?h("section",{"aria-label":"Quotation preview results"},
   h("p",{role:"status"},result.validCount+" of "+result.rows.length+" rows valid. No quotation saved."),
   result.stale?h("p",{role:"alert",className:"pl-detail-error"},"RFQ revision changed from "+result.version+" to "+result.currentVersion+". Close and reload RFQ detail before continuing."):null,
   !result.stale&&result.validCount===result.rows.length?h("div",{className:"pl-controls"},h("label",null,h("input",{type:"checkbox","aria-label":"Confirm quotation import",checked:confirmed,disabled:frozen,onChange:e=>setConfirmed(e.target.checked)}),"Confirm import of all "+result.rows.length+" validated quotation rows"),button("Import validated quotation",commit,frozen||!confirmed)):null,
   h(Table,{name:"Quotation preview rows",columns:["Spreadsheet row","RFQ item","Line revision","Quoted price","Currency","Lead time","Supplier note","Validation"],rows:result.rows.map(row=>[row.rowNumber,row.description||row.id,row.version,row.values.quotedPrice,row.values.quotedCurrencyCode,row.values.quotedLeadTimeDays,row.values.supplierNote,row.errors.join(" ")||"Valid"])})):null);
}
