import {createElement as h,useMemo,useState} from "react";
import {parseBoqClipboard} from "./boq-clipboard.js";

const fields=[["description","Description",true],["modelPartNo","Model / part"],["quantity","Quantity",true],["unit","Unit",true],["note","Note"],["section","Section"],["buyingPrice","Buying price"],["buyingCurrencyCode","Buying currency"]];
export function BoqBulkEditor({mode,snapshot,busy,onPreview,onCommit,onCancel}){
 const [text,setText]=useState(""),[header,setHeader]=useState(true),[mapping,setMapping]=useState({}),[preview,setPreview]=useState(null),[source,setSource]=useState(""),[includePrices,setIncludePrices]=useState(false);
 const {rows,parseError}=useMemo(()=>{try{return {rows:parseBoqClipboard(text),parseError:""};}catch(e){return {rows:[],parseError:e.message};}},[text]);
 const data=header?rows.slice(1):rows,columns=rows.reduce((max,row)=>Math.max(max,row.length),0);
 const valid=!parseError&&data.length>=1&&data.length<=200&&fields.filter(f=>f[2]).every(f=>Object.hasOwn(mapping,f[0]))&&new Set(Object.values(mapping)).size===Object.keys(mapping).length&&Object.values(mapping).every(i=>i<columns);
 function mapField(key,value){setMapping(old=>{const next={...old};if(value==="")delete next[key];else next[key]=Number(value);return next;});setPreview(null);}
 return h("section",{className:"pl-detail-panel","aria-label":mode==="import"?"BOQ import":"BOQ clone"},
  h("h4",null,mode==="import"?"Import BOQ lines":"Clone existing BOQ"),
  mode==="import"?h("div",null,
   h("p",null,"Paste Excel cells (1–200 data rows, up to 80 columns). Use decimal text without thousands separators. Prices require a buying currency."),
   h("label",{className:"pl-detail-field"},"Spreadsheet cells",h("textarea",{"aria-label":"Spreadsheet cells",rows:5,maxLength:500000,value:text,disabled:busy,onChange:e=>{setText(e.target.value);setPreview(null);}})),
   h("label",null,h("input",{type:"checkbox",checked:header,disabled:busy,onChange:e=>{setHeader(e.target.checked);setPreview(null);}}),"First row contains headings"),
   parseError?h("p",{role:"alert"},parseError):null,
   h("p",null,data.length+" data rows · "+columns+" columns"),
   h("div",{className:"pl-detail-grid"},...fields.map(([key,label,required])=>h("label",{key,className:"pl-detail-field"},label+(required?" (required)":""),h("select",{"aria-label":"Map "+label,value:mapping[key]??"",disabled:busy,onChange:e=>mapField(key,e.target.value)},h("option",{value:""},"Not mapped"),...Array.from({length:columns},(_,i)=>h("option",{key:i,value:i},"Column "+(i+1)+(header&&rows[0]?.[i]?" — "+rows[0][i].slice(0,80):""))))))),
   h("button",{type:"button",disabled:busy||!valid,onClick:()=>{setPreview(null);onPreview({text,mapping,hasHeader:header},setPreview);}},"Preview import"),
   preview?h("div",null,h("p",{role:"status"},preview.count+" validated rows"),
    h("div",{className:"pl-table-scroll"},h("table",{className:"pl-registry-table"},h("thead",null,h("tr",null,...fields.map(([key,label])=>h("th",{key,scope:"col"},label)))),h("tbody",null,...preview.rows.map((row,i)=>h("tr",{key:i},...fields.map(([key])=>h("td",{key},row[key]??"—"))))))),
    h("button",{type:"button",disabled:busy||preview.version!==snapshot.version,onClick:()=>onCommit({text,mapping,hasHeader:header})},"Import "+preview.count+" BOQ lines"),
    preview.version!==snapshot.version?h("p",{role:"alert"},"Lead changed. Refresh before importing."):null):null):
   h("div",null,h("label",{className:"pl-detail-field"},"Source lead",h("select",{"aria-label":"Source lead",value:source,disabled:busy,onChange:e=>setSource(e.target.value)},h("option",{value:""},"Choose a source lead"),...(snapshot.cloneSources??[]).map(x=>h("option",{key:x.id,value:x.id},x.leadNo+" — "+x.name)))),
    h("label",null,h("input",{type:"checkbox",checked:includePrices,disabled:busy,onChange:e=>setIncludePrices(e.target.checked)}),"Include buying prices"),
    h("p",null,includePrices?"Original price-recording timestamps are preserved.":"New lines will have pending prices."),
    h("button",{type:"button",disabled:busy||!source,onClick:()=>onCommit({sourceLeadId:source,includePrices})},"Clone BOQ lines")),
  h("button",{type:"button",disabled:busy,onClick:onCancel},"Cancel bulk BOQ"));
}
