import {createElement as h,useState} from "react";

export function BoqLineEditor({line,commercial,units,currencies,sections,busy,onSave,onCancel}){
 const [fields,setFields]=useState(()=>({description:line?.description??"",section:line?.section??"",modelPartNo:line?.modelPartNo??"",quantity:line?.quantity??"1",unit:line?.unit.code??units[0]?.code??"",note:line?.note??"",...(commercial?{buyingPrice:line?.buyingPrice??"",buyingCurrencyCode:line?.buyingCurrencyCode??"",refreshPrice:false}:{})}));
 function field(name,label,maxLength,options=null){
  const change=e=>setFields(previous=>({...previous,[name]:e.target.value}));
  return h("label",{key:name,className:"pl-detail-field"},label,options?h("select",{"aria-label":label,value:fields[name],disabled:busy||!commercial,onChange:change},h("option",{value:""},"Select…"),...options.map(x=>h("option",{key:x.code,value:x.code},x.label??x.name??x.code))):
   h("input",{"aria-label":label,value:fields[name],maxLength,disabled:busy||(!commercial&&name!=="note"),list:name==="section"?"pl-boq-sections":undefined,onChange:change}));
 }
 return h("form",{className:"pl-detail-panel","aria-label":"BOQ line editor",onSubmit:e=>{e.preventDefault();onSave(fields);}},
  h("h4",null,line?"Edit BOQ line":"Add BOQ line"),
  h("div",{className:"pl-detail-grid"},field("description","Description",10000),field("section","Section",120),field("modelPartNo","Model / part",120),field("quantity","Quantity",40),field("unit","Unit",80,units),field("note","Note",2000),
   commercial?field("buyingPrice","Buying price",40):null,commercial?field("buyingCurrencyCode","Buying currency",3,currencies):null),
  h("datalist",{id:"pl-boq-sections"},...sections.map(s=>h("option",{key:s,value:s}))),
  commercial?h("label",{className:"pl-detail-field"},h("input",{type:"checkbox",checked:fields.refreshPrice,disabled:busy,onChange:e=>setFields(previous=>({...previous,refreshPrice:e.target.checked}))}),"Refresh recorded price"):null,
  h("div",{className:"pl-controls"},h("button",{type:"submit",disabled:busy},"Save BOQ line"),h("button",{type:"button",disabled:busy,onClick:onCancel},"Cancel BOQ edit")));
}
