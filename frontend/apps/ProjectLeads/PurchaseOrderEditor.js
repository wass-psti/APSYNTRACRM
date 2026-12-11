import {createElement as h,useState} from "react";
export function PurchaseOrderEditor({data,disabled,onSave}){
 const order=data.orders[0];
 const [form,setForm]=useState(()=>({id:order?.id??null,version:order?.version??null,quoteId:order?.quoteId??data.quotes[0]?.id??"",poNo:order?.poNo??"",poDate:order?.poDate??"",amount:order?.amount??"",currencyCode:order?.currencyCode??data.quotes[0]?.currencyCode??"PHP",attachmentId:order?.attachmentId??"",note:order?.note??""}));
 const change=(key,value)=>setForm(previous=>({...previous,[key]:value}));
 const field=(label,key,props={})=>h("label",{className:"pl-detail-field"},h("span",null,label),h("input",{...props,value:form[key],disabled,onChange:e=>change(key,e.target.value)}));
 const select=(label,key,options)=>h("label",{className:"pl-detail-field"},h("span",null,label),h("select",{"aria-label":label,value:form[key],disabled,onChange:e=>change(key,e.target.value)},...options.map(([value,text])=>h("option",{key:value,value},text))));
 return h("article",{className:"pl-collaboration-card"},h("h4",null,"Purchase orders"),data.orders.length?null:h("p",null,"No purchase orders recorded."),
  ...data.orders.map(row=>h("div",{key:row.id},h("strong",null,row.poNo),h("p",null,row.poDate??"—"," · ",row.currencyCode," ",row.amount),h("p",null,"Variance in quotation currency: "+(row.varianceVsQuote??"—")),h("p",null,"Verified: "+(row.verifiedAt?"Yes":"No")+" · Quote reconciled: "+(row.reconciled?"Yes":"No")+" · Eligible document: "+(row.documentAssociated?"Yes":"No")))),
  data.editable&&data.orders.length<=1&&data.quotes.length?h("form",{className:"pl-collaboration-card","aria-label":"Purchase order editor",onSubmit:e=>{e.preventDefault();onSave({...form,attachmentId:form.attachmentId||null});}},
   select("Accepted quotation","quoteId",[["","Select accepted quotation"],...data.quotes.map(q=>[q.id,q.reference+" · "+q.currencyCode+" "+q.grandTotal])]),
   field("Purchase order number","poNo",{required:true,maxLength:100}),field("Purchase order date","poDate",{type:"date",required:true}),
   field("Purchase order amount","amount",{required:true,inputMode:"decimal",maxLength:19}),
   select("Purchase order currency","currencyCode",data.currencies.map(c=>[c.code,c.code+" — "+c.name])),
   select("Scanned PO document","attachmentId",[["","Not associated"],...data.attachments.map(a=>[a.id,a.filename+" · v"+a.fileVersion])]),
   !data.attachments.length?h("p",null,"No eligible scanned lead documents. Native byte-verified files cannot satisfy this existing scan prerequisite."):null,
   h("label",{className:"pl-detail-field"},h("span",null,"Variance note"),h("textarea",{maxLength:4000,value:form.note,disabled,onChange:e=>change("note",e.target.value)})),
   h("p",null,"Reconciliation uses the accepted quotation’s stored FX rates. Editing a PO resets its verification and affected checklist evidence."),
   h("button",{type:"submit",disabled:disabled||!form.quoteId||!form.poNo.trim()||!form.poDate||!form.amount||!form.currencyCode},order?"Save purchase order changes":"Record purchase order")):null);
}
