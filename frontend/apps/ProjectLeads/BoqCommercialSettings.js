import {createElement as h,useState} from "react";

export function BoqCommercialSettings({snapshot,admin,busy,onSave,onCancel}){
 const today=new Date().toISOString().slice(0,10);
 const [currency,setCurrency]=useState(snapshot.currencyCode);
 const [fx,setFx]=useState({fromCurrencyCode:"",toCurrencyCode:"",rate:"",effectiveDate:today,source:""});
 const [setting,setSetting]=useState({key:"markup_pct",value:snapshot.markupPct??"",effectiveDate:today+"T00:00"});
 const currencies=snapshot.currencies??[],registry=snapshot.commercialRegistry;
 const select=(label,value,change,options)=>h("label",{className:"pl-detail-field"},label,h("select",{"aria-label":label,value,disabled:busy,required:true,onChange:e=>change(e.target.value)},h("option",{value:""},"Select…"),...options.map(x=>h("option",{key:x.code,value:x.code},x.code+" — "+x.name))));
 const input=(label,value,change,type="text",maxLength=40)=>h("label",{className:"pl-detail-field"},label,h("input",{"aria-label":label,type,value,disabled:busy,required:true,maxLength,onChange:e=>change(e.target.value)}));
 const updateFx=(key,value)=>setFx(old=>({...old,[key]:value}));
 const updateSetting=(key,value)=>setSetting(old=>({...old,[key]:value}));
 const form=(name,op,fields,controls,disabled=false)=>h("form",{className:"pl-detail-panel","aria-label":name,onSubmit:e=>{e.preventDefault();onSave(op,fields);}},h("h4",null,name),h("div",{className:"pl-detail-grid"},...controls),h("button",{type:"submit",disabled:busy||disabled},"Save "+name));
 return h("section",{className:"pl-detail-panel","aria-label":"BOQ commercial configuration"},
  h("h4",null,"Commercial configuration"),
  h("p",null,"Currency: "+snapshot.currencyCode+" · Markup: "+snapshot.markupPct+"% · Price validity: "+snapshot.staleDays+" days"),
  h("p",null,"Lead currency changes create a BOQ revision. Global entries apply from their effective date and do not rewrite existing revisions or issued quotations."),
  !snapshot.locked?form("BOQ currency","currency",{currencyCode:currency},[select("Quote currency",currency,setCurrency,currencies)],currency===snapshot.currencyCode):h("p",null,"Handover complete — lead currency locked."),
  admin?h("div",null,
   form("FX rate","fx",fx,[select("From currency",fx.fromCurrencyCode,v=>updateFx("fromCurrencyCode",v),currencies),select("To currency",fx.toCurrencyCode,v=>updateFx("toCurrencyCode",v),currencies),
    input("Exchange rate",fx.rate,v=>updateFx("rate",v)),input("FX effective date (UTC)",fx.effectiveDate,v=>updateFx("effectiveDate",v),"date"),input("Rate source",fx.source,v=>updateFx("source",v),"text",120)],fx.fromCurrencyCode===fx.toCurrencyCode),
   form("Pricing setting","configuration",{...setting,effectiveDate:setting.effectiveDate.length===16?setting.effectiveDate+":00Z":setting.effectiveDate+"Z"},[
    h("label",{className:"pl-detail-field"},"Setting",h("select",{"aria-label":"Pricing setting",value:setting.key,disabled:busy,onChange:e=>setSetting(old=>({...old,key:e.target.value,value:e.target.value==="markup_pct"?snapshot.markupPct:String(snapshot.staleDays)}))},h("option",{value:"markup_pct"},"Markup (%)"),h("option",{value:"boq_stale_price_days"},"Price validity (days)"))),
    input("Setting value",setting.value,v=>updateSetting("value",v)),input("Setting effective time (UTC)",setting.effectiveDate,v=>updateSetting("effectiveDate",v),"datetime-local")]),
   registry?h("div",null,h("p",null,"Base currency: "+registry.baseCurrency),
    h("h4",null,"Latest FX entries (up to 25)"),registry.rates.length?h("ul",null,...registry.rates.map(x=>h("li",{key:x.id},x.fromCurrencyCode+" / "+x.toCurrencyCode+" · "+x.rate+" · "+x.effectiveDate+" · "+(x.source??"")))):h("p",null,"No FX entries recorded."),
    h("h4",null,"Latest pricing settings (up to 25)"),registry.settings.length?h("ul",null,...registry.settings.map(x=>h("li",{key:x.id},x.key+" · "+x.value+" · "+x.effectiveFrom))):h("p",null,"No pricing settings recorded.")):null):null,
  h("button",{type:"button",disabled:busy,onClick:onCancel},"Close commercial configuration"));
}
