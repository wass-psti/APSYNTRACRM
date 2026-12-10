import {createElement as h,useEffect,useState} from "react";
import {loadHomeSnapshot} from "./home-data.js";

export function HomeWorkspace({repository,onNavigate,onOpenLead,canCreateLead,onCreateLead}){
 const [state,setState]=useState({loading:true,data:null,error:false});
 const [refresh,setRefresh]=useState(0);
 useEffect(()=>{
  let current=true;
  setState({loading:true,data:null,error:false});
  loadHomeSnapshot(repository).then(data=>{if(current)setState({loading:false,data,error:false});})
   .catch(()=>{if(current)setState({loading:false,data:null,error:true});});
  return()=>{current=false;};
 },[repository,refresh]);
 const {data,loading,error}=state;
 return h("section",{"aria-label":"Project Leads home"},
  h("p",null,"Pre-design engineering workspace for lead intake, technical scoping and commercial preparation."),
  h("div",{className:"pl-controls"},
   h("button",{type:"button",onClick:()=>onNavigate("registry")},"Open lead registry"),
   h("button",{type:"button",onClick:()=>onNavigate("pipeline")},"Review pipeline"),
   h("button",{type:"button",onClick:()=>onNavigate("clients")},"Open client registry"),
   canCreateLead?h("button",{type:"button",onClick:onCreateLead},"Add lead"):null,
   h("button",{type:"button",disabled:loading,onClick:()=>setRefresh(v=>v+1)},"Refresh home")),
  loading?h("p",{role:"status"},"Loading workspace overview…"):null,
  error?h("p",{role:"alert"},"Workspace overview unavailable. Refresh home to retry."):null,
  data?h("section",{"aria-label":"Home workspace summary",className:"pl-kpi-section"},
   h("p",{className:"pl-kpi-scope"},"First page only · up to 25 leads and 25 clients; counts are not workspace totals."),
   data.leadsHaveMore||data.clientsHaveMore?h("p",null,"More records are available in the registries."):null,
   h("div",{className:"pl-kpi-grid"},...data.cards.map(card=>h("button",{type:"button",key:card.label,className:"pl-kpi-card",onClick:()=>onNavigate(card.view)},
    h("span",{className:"pl-kpi-label"},card.label),h("div",{className:"pl-kpi-value"},card.value))))):null,
  data?h("section",{"aria-label":"Recently updated leads"},
   h("h3",null,"Recently updated leads"),
   data.recent.length?h("div",{className:"pl-table-scroll",tabIndex:0,role:"region","aria-label":"Recent lead records"},
    h("table",{className:"board-table"},h("thead",null,h("tr",null,...["Lead","Client","Stage"].map(label=>h("th",{key:label,scope:"col"},label)))),
     h("tbody",null,...data.recent.map(row=>h("tr",{key:row.id},
      h("td",null,onOpenLead?h("button",{type:"button",className:"pl-lead-card-link",onClick:()=>onOpenLead(row.id)},row.name):row.name,h("small",null," "+(row.leadNo??""))),
      h("td",null,row.client?.name??"—"),h("td",null,row.stage?.label??"—"))))))):h("p",null,"No lead records yet.")):null);
}
