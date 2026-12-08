import {createElement as h,useEffect,useState,useRef} from "react";
import {clientInitialValues,contactLanguage,duplicateClientDescription} from "./ClientPresentation.js";

export function canWriteClient(actor){return ["admin","sales_estimator"].includes(actor?.role);}
function useAction(){
 const alive=useRef(true),lock=useRef(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{alive.current=true;return ()=>{alive.current=false;};},[]);
 async function run(action){
  if(lock.current)return;
  lock.current=true;setBusy(true);setError("");
  try{await action(()=>alive.current);}catch{if(alive.current)setError("The operation could not be verified. Refresh the record before retrying.");}
  finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 return {busy,error,run};
}
function field(label,key,values,setValues,{type="text",required=false,maxLength=undefined}={}){
 return h("label",{key},label,h("input",{"aria-label":label,type,required,maxLength,...(type==="checkbox"?{checked:!!values[key],onChange:e=>setValues(p=>({...p,[key]:e.target.checked}))}:{value:values[key]??"",onChange:e=>setValues(p=>({...p,[key]:e.target.value}))})}));
}
function actions(state,onCancel,label){
 return h("div",{className:"pl-controls"},h("button",{type:"submit",disabled:state.busy},label),h("button",{type:"button",disabled:state.busy,onClick:onCancel},"Cancel"),state.error?h("p",{role:"alert"},state.error):null);
}
const masterFields=[["Client name","name",200],["Industry","industry",200],["Address","address",1000],["Preferred language","preferredLanguage",80]];
export function ClientMasterEditor({repository,client=null,onSaved,onCancel,onOpenClient}){
 const [values,setValues]=useState(()=>clientInitialValues(client));
 const [duplicates,setDuplicates]=useState(null),[currencies,setCurrencies]=useState([]);
 const state=useAction();
 const inputRevision=useRef(0);
 function changeValues(update){inputRevision.current+=1;setDuplicates(null);setValues(update);}
 useEffect(()=>{let active=true;repository.configuration().then(result=>{if(active)setCurrencies(result.currencies);}).catch(()=>{});return ()=>{active=false;};},[repository]);
 function save(force=false){return state.run(async active=>{
  if(!client&&!force){
   const revision=inputRevision.current;
   const result=await repository.clientDuplicates(values.name);
   if(!active()||revision!==inputRevision.current)return;
   if(result.duplicates.length){setDuplicates(result.duplicates);return;}
  }
  const result=await repository.writeClient(client?"update":"create",{id:client?.id??null,version:client?.version??null,fields:values});
  const verified=await repository.clientDetail(result.clientId);
  if(verified.client.version!==result.version)throw Error("Client revision changed.");
  if(active())onSaved(verified.client);
 });}
 return h("form",{className:"pl-client-form","aria-label":client?"Edit client form":"Add client form",onSubmit:e=>{e.preventDefault();void save();}},
  ...masterFields.map(([label,key,maxLength])=>field(label,key,values,changeValues,{required:key==="name",maxLength})),
  h("label",null,"Preferred currency",h("select",{"aria-label":"Preferred currency",value:values.preferredCurrencyCode,onChange:e=>changeValues(p=>({...p,preferredCurrencyCode:e.target.value}))},h("option",{value:""},"Not specified"),...Array.from(new Set([values.preferredCurrencyCode,...currencies.map(c=>c.code)].filter(Boolean))).map(code=>h("option",{key:code,value:code},code)))),
  h("label",null,"Notes",h("textarea",{"aria-label":"Notes",value:values.notes,maxLength:5000,onChange:e=>changeValues(p=>({...p,notes:e.target.value}))})),
  duplicates?h("div",{className:"pl-client-duplicates",role:"alert"},h("p",null,"Potential duplicate clients found."),...duplicates.map(row=>h("div",{key:row.id,className:"pl-client-duplicate"},h("button",{type:"button",onClick:()=>onOpenClient(row)},"Open existing "+row.name),h("small",null,duplicateClientDescription(row)))),h("button",{type:"button",disabled:state.busy,onClick:()=>void save(true)},"Create anyway")):null,
  actions(state,onCancel,client?"Save client":"Create client"));
}
export function ClientChildEditor({repository,clientId,kind,row=null,onSaved,onCancel}){
 const contact=kind==="contact";
 const fields=contact?[["Name","name"],["Role","roleTitle"],["Email","email"],["Phone","phone"],["Preferred language","preferredLanguage"],["Primary","isPrimary"]]:[["Site name","name"],["Address","address"],["Latitude","latitude"],["Longitude","longitude"]];
 const [values,setValues]=useState(()=>Object.fromEntries(fields.map(([,key])=>[key,key==="preferredLanguage"?contactLanguage(row):row?.[key]??(key==="isPrimary"?false:"")])));
 const state=useAction();
 return h("form",{className:"pl-client-form","aria-label":(row?"Edit ":"Add ")+kind+" form",onSubmit:e=>{e.preventDefault();void state.run(async active=>{
  const payload={...values};
  if(!contact)for(const key of ["latitude","longitude"])payload[key]=values[key]===""?null:Number(values[key]);
  await repository.writeClientChild(clientId,kind,row?"update":"create",{id:row?.id??null,version:row?.version??null,fields:payload});
  if(active())onSaved();
 });}},
  ...fields.map(([label,key])=>field(label,key,values,setValues,{required:key==="name"||(!contact&&key==="address"),type:key==="isPrimary"?"checkbox":key==="email"?"email":"text"})),
  actions(state,onCancel,"Save "+kind));
}
export function ClientMergeEditor({repository,client,onMerged,onCancel}){
 const [query,setQuery]=useState(""),[search,setSearch]=useState(""),[pages,setPages]=useState([null]),[result,setResult]=useState(null),[target,setTarget]=useState(null);
 const cursor=pages[pages.length-1],state=useAction();
 useEffect(()=>{let active=true;setResult(null);repository.clients({query:search,cursor}).then(value=>{if(active)setResult(value);}).catch(()=>{if(active)setResult({items:[],error:true});});return ()=>{active=false;};},[repository,search,cursor]);
 return h("section",{"aria-label":"Merge duplicate client form"},
  h("p",null,"Move leads, contacts and sites into another client. The current client will be archived."),
  h("form",{className:"pl-controls",onSubmit:e=>{e.preventDefault();setPages([null]);setSearch(query.trim());setTarget(null);}},h("label",null,"Search target client",h("input",{"aria-label":"Search target client",value:query,maxLength:120,onChange:e=>setQuery(e.target.value)})),h("button",{type:"submit"},"Search target")),
  result?.error?h("p",{role:"alert"},"Target clients unavailable."):!result?h("p",{role:"status"},"Loading targets…"):h("div",null,...result.items.filter(row=>row.id!==client.id).map(row=>h("button",{key:row.id,type:"button","aria-pressed":target?.id===row.id,onClick:()=>setTarget(row)},row.name)),h("div",{className:"pl-controls"},h("button",{type:"button",disabled:pages.length===1,onClick:()=>setPages(p=>p.slice(0,-1))},"Previous targets"),h("button",{type:"button",disabled:!result.nextCursor,onClick:()=>setPages(p=>[...p,result.nextCursor])},"Next targets"))),
  h("button",{type:"button",disabled:state.busy||!target,onClick:()=>{if(!window.confirm("Merge this client into "+target.name+"?"))return;void state.run(async active=>{await repository.mergeClients(client.id,target.id,client.version,target.version);const verified=await repository.clientDetail(target.id);if(active())onMerged(verified.client);});}},"Merge client"),
  h("button",{type:"button",disabled:state.busy,onClick:onCancel},"Cancel"),state.error?h("p",{role:"alert"},state.error):null);
}
