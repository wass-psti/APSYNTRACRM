import {createElement as h,useEffect,useRef,useState} from "react";
import {parseBoqClipboard} from "./boq-clipboard.js";
import {replyImportFields,previewRfqClipboard} from "./rfq-import-preview.js";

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
 const locked=useRef(false),mounted=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 let parsed=[],parseError="";
 try{parsed=parseBoqClipboard(text);}catch(e){parseError=e.message;}
 const columnCount=parsed.reduce((max,row)=>Math.max(max,row.length),0);
 function change(action){action();setResult(null);setError("");}
 function map(key,value){change(()=>setMapping(previous=>{const next={...previous};if(value==="")delete next[key];else next[key]=Number(value);return next;}));}
 async function preview(event){
  event.preventDefault();if(locked.current||parseError||!text.trim())return;
  locked.current=true;setBusy(true);setError("");setResult(null);
  try{const next=await previewRfqClipboard(repository,record,{text,mapping,hasHeader});if(mounted.current)setResult(next);}
  catch(e){if(mounted.current)setError(e.message||"Quotation preview failed.");}
  finally{locked.current=false;if(mounted.current)setBusy(false);}
 }
 return h("form",{className:"pl-detail-panel pl-rfq-panel","aria-label":"Quotation import preview",onSubmit:preview},
  h("h3",null,"Quotation import preview"),
  h("p",null,record.rfqNo+" · "+record.supplier.name+" · Revision "+record.version),
  h("p",null,"Paste tab-separated spreadsheet rows. Match the exact RFQ line IDs below. Preview does not save or finalize a quotation."),
  h("details",null,h("summary",null,"RFQ line identities and revisions"),
   h(Table,{name:"RFQ import source lines",columns:["RFQ line ID","Description","Revision"],rows:record.lines.map(line=>[line.id,line.description,line.version])})),
  h("label",{className:"pl-detail-field"},"Quotation spreadsheet",h("textarea",{"aria-label":"Quotation spreadsheet",value:text,rows:7,maxLength:500000,disabled:busy,onChange:e=>change(()=>setText(e.target.value))})),
  h("label",{className:"pl-detail-field"},h("input",{type:"checkbox",checked:hasHeader,disabled:busy,onChange:e=>change(()=>setHasHeader(e.target.checked))}),"First row contains headings"),
  h("div",{className:"pl-detail-grid"},...replyImportFields.map(([key,label,required])=>h("label",{key,className:"pl-detail-field"},label+(required?" (required)":" (optional)"),
   h("select",{"aria-label":"Map "+label,value:mapping[key]??"",disabled:busy,onChange:e=>map(key,e.target.value)},
    h("option",{value:""},"Not mapped"),...Array.from({length:columnCount},(_,i)=>h("option",{key:i,value:i},"Column "+(i+1)+(hasHeader&&parsed[0]?.[i]?" — "+parsed[0][i]:""))))))),
  parseError||error?h("p",{role:"alert",className:"pl-detail-error"},parseError||error):null,
  h("div",{className:"pl-controls"},h("button",{type:"submit",className:"pl-add-lead",disabled:busy||!!parseError||!text.trim()},busy?"Validating quotation…":"Validate quotation preview"),
   button("Close quotation preview",onClose,busy)),
  result?h("section",{"aria-label":"Quotation preview results"},
   h("p",{role:"status"},result.validCount+" of "+result.rows.length+" rows valid. No quotation saved."),
   result.stale?h("p",{role:"alert",className:"pl-detail-error"},"RFQ revision changed from "+result.version+" to "+result.currentVersion+". Close and reload RFQ detail before continuing."):null,
   h(Table,{name:"Quotation preview rows",columns:["Spreadsheet row","RFQ item","Line revision","Quoted price","Currency","Lead time","Supplier note","Validation"],rows:result.rows.map(row=>[row.rowNumber,row.description||row.id,row.version,row.values.quotedPrice,row.values.quotedCurrencyCode,row.values.quotedLeadTimeDays,row.values.supplierNote,row.errors.join(" ")||"Valid"])})):null);
}
