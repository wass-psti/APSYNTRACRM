import {createElement as h,useEffect,useState} from "react";
import {manilaDay} from "./lead-progress.js";
export function QuoteConfiguration({repository,leadId,onBusy,onChanged,disabled=false}){
 const [data,setData]=useState(null),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 const [tax,setTax]=useState({currencyCode:"PHP",clientId:"",name:"",ratePct:"",effectiveFrom:manilaDay(new Date())});
 const [policy,setPolicy]=useState({approvalThreshold:"",marginFloorPct:"20",followUpDays:"3,7,14"});
 function receive(result){setData(result);setPolicy({approvalThreshold:result.policy.approvalThreshold??"",marginFloorPct:result.policy.marginFloorPct,followUpDays:result.policy.followUpDays.join(",")});}
 useEffect(()=>{let active=true;repository.quoteConfiguration(leadId).then(result=>{if(active)receive(result);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[repository,leadId]);
 const field=(label,value,onChange,type="text")=>h("label",{className:"pl-detail-field"},h("span",null,label),h("input",{"aria-label":label,value,type,onChange:e=>onChange(e.target.value)}));
 const select=(label,value,onChange,options)=>h("label",{className:"pl-detail-field"},h("span",null,label),h("select",{"aria-label":label,value,onChange:e=>onChange(e.target.value)},...options.map(x=>h("option",{key:x.id,value:x.id},x.name))));
 async function save(op,fields){if(busy||disabled)return;setBusy(true);onBusy(true);setError("");setNotice("");try{receive(await repository.quoteConfiguration(leadId,op,fields));setNotice("Quotation configuration saved.");onChanged();}catch(e){setError(e.message);}finally{setBusy(false);onBusy(false);}}
 return h("details",{className:"pl-collaboration-card"},h("summary",null,"Quotation configuration"),
 error?h("p",{role:"alert"},error):null,notice?h("p",{role:"status"},notice):null,data?h("div",{className:"pl-collaboration-list"},
 h("form",{className:"pl-collaboration-card",onSubmit:e=>{e.preventDefault();void save("tax",{...tax,clientId:tax.clientId||null});}},h("h4",null,"Effective tax rule"),
 h("fieldset",{disabled:disabled||busy,className:"pl-collaboration-fields"},
 select("Tax currency",tax.currencyCode,v=>setTax(t=>({...t,currencyCode:v})),data.currencies.map(x=>({id:x.code,name:x.code+" — "+x.name}))),
 select("Tax scope",tax.clientId,v=>setTax(t=>({...t,clientId:v})),[{id:"",name:"Default currency rule"},...(data.clientId?[{id:data.clientId,name:"Current client"}]:[])]),
 field("Tax name",tax.name,v=>setTax(t=>({...t,name:v}))),field("Tax rate (%)",tax.ratePct,v=>setTax(t=>({...t,ratePct:v}))),field("Tax effective date",tax.effectiveFrom,v=>setTax(t=>({...t,effectiveFrom:v})),"date")),
 h("button",{type:"submit",disabled:disabled||busy},"Save tax rule")),
 h("form",{className:"pl-collaboration-card",onSubmit:e=>{e.preventDefault();const values=policy.followUpDays.trim()?policy.followUpDays.split(",").map(x=>x.trim()):[];if(values.some(x=>!/^\d{1,3}$/.test(x))){setError("Enter comma-separated whole follow-up days.");return;}void save("policy",{approvalThreshold:policy.approvalThreshold||null,marginFloorPct:policy.marginFloorPct,followUpDays:values.map(Number)});}},
 h("h4",null,"Quotation policy"),h("fieldset",{disabled:disabled||busy,className:"pl-collaboration-fields"},
 field("Approval threshold (base currency)",policy.approvalThreshold,v=>setPolicy(p=>({...p,approvalThreshold:v}))),field("Margin warning floor (%)",policy.marginFloorPct,v=>setPolicy(p=>({...p,marginFloorPct:v}))),field("Follow-up days",policy.followUpDays,v=>setPolicy(p=>({...p,followUpDays:v})))),
 h("button",{type:"submit",disabled:disabled||busy},"Save quotation policy")),
 h("h4",null,"Recorded tax rules"),...data.taxRules.map(x=>h("p",{key:x.id},x.currencyCode+" · "+x.name+" · "+x.ratePct+"% · "+x.effectiveFrom))):h("p",null,"Loading quotation configuration…"));
}
