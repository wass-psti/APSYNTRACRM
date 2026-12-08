import { createElement as h,useEffect,useState } from "react";
import { ProjectLeadsRoleEditor,roleLabels } from "./RoleEditor.js";

const leadColumns=[
 ["Lead no.",row=>row.leadNo],["Lead",row=>row.name],["Client",row=>row.client?.name],
 ["Stage",row=>row.stage?.label],["Priority",row=>row.priority],["Due date",row=>row.dueDate],
 ["Updated",row=>row.updatedAt],["Last activity",row=>row.lastActivityAt],
 ["Type",row=>row.type?.label],["Source",row=>row.source?.label],
 ["Completeness",row=>row.completeness?row.completeness.percent+"%":null]
];
const clientColumns=[
 ["Client",row=>row.name],["Industry",row=>row.industry],
 ["Preferred currency",row=>row.preferredCurrencyCode],["Preferred language",row=>row.preferredLanguage],
 ["Contacts",row=>row._count?.contacts],["Sites",row=>row._count?.sites],["Leads",row=>row._count?.leads]
];
const display=value=>value===null||value===undefined||value===""?"—":String(value);

function RegistryTable({directory,items}){
 const columns=directory==="registry"?leadColumns:clientColumns;
 return h("div",{className:"pl-table-scroll",tabIndex:0,role:"region","aria-label":directory==="registry"?"Lead registry table":"Client registry table"},
  h("table",{className:"board-table"},
   h("thead",null,h("tr",null,...columns.map(([label])=>h("th",{key:label,scope:"col"},label)))),
   h("tbody",null,...items.map(row=>h("tr",{key:row.id},...columns.map(([label,value])=>h("td",{key:label},display(value(row)))))))),
  items.length===0?h("p",null,"No records found."):null);
}

export function ProjectLeadsRegistry({repository,accessRepository,actorUserId,onReady}){
 const [state,setState]=useState({loading:true,items:[],error:"",cursor:null,actor:null});
 const [directory,setDirectory]=useState("registry");
 const [query,setQuery]=useState("");
 const [search,setSearch]=useState("");
 const [stage,setStage]=useState("");
 const [stages,setStages]=useState(null);
 const [stageError,setStageError]=useState("");
 const [stageRequest,setStageRequest]=useState(0);
 const [pages,setPages]=useState([null]);
 const [reload,setReload]=useState(0);
 const cursor=pages[pages.length-1];
 const roleView=directory==="roles";
 useEffect(()=>{
  if(roleView)return;
  let active=true;
  setState(previous=>({...previous,loading:true,items:[],error:"",cursor:null}));
  async function load(){
   try{
    const result=await repository[directory]({query:search,cursor,...(directory==="registry"?{stage:stage||null}:{})});
    if(active)setState({loading:false,items:result.items,cursor:result.nextCursor,actor:result.actor,error:""});
   }catch{if(active)setState({loading:false,items:[],cursor:null,actor:null,error:"Project Leads data unavailable. Reopen the application or retry."});}
   finally{if(active)onReady?.();}
  }
  void load();
  return ()=>{active=false;};
 },[repository,directory,search,cursor,stage,reload,onReady]);
 // Configuration is fetched only on an explicit filter request.
 useEffect(()=>{
  if(!stageRequest)return;
  let active=true;setStageError("");
  repository.configuration().then(result=>{
   if(active)setStages(result.stages);
  }).catch(()=>{if(active)setStageError("Stage filters unavailable. Retry or reopen the application.");});
  return ()=>{active=false;};
 },[repository,stageRequest]);
 function select(value){setDirectory(value);setPages([null]);setSearch("");setQuery("");setStage("");}
 return h("section",{"aria-label":"Project Leads registry",className:"project-leads-registry","data-pl-react-root":""},
  h("h2",null,"Project Leads Pre-Design Engineering"),
  h("p",null,state.actor?"Signed in · "+roleLabels[state.actor.role]:"Native registry"),
  h("nav",{className:"pl-controls","aria-label":"Registry views"},
   h("button",{type:"button","aria-pressed":directory==="registry",onClick:()=>select("registry")},"Leads"),
   h("button",{type:"button","aria-pressed":directory==="clients",onClick:()=>select("clients")},"Clients"),
   state.actor?.role==="admin"&&accessRepository?h("button",{type:"button",disabled:state.loading,"aria-pressed":roleView,onClick:()=>select("roles")},"Role Configuration"):null),
  roleView&&state.actor?.role==="admin"&&accessRepository?h(ProjectLeadsRoleEditor,{repository:accessRepository,actorUserId}):
   roleView?null:h("div",null,
    h("form",{className:"pl-controls",onSubmit:e=>{e.preventDefault();setPages([null]);setSearch(query.trim());setReload(value=>value+1);}},
     h("label",null,"Search",h("input",{value:query,maxLength:120,onChange:e=>setQuery(e.target.value)})),
     h("button",{type:"submit"},"Search"),
     directory==="registry"?(stages?h("label",null,"Stage",h("select",{"aria-label":"Stage",value:stage,onChange:e=>{setPages([null]);setStage(e.target.value);}},
       h("option",{value:""},"All stages"),...stages.map(item=>h("option",{key:item.key,value:item.key},item.label)))):
      h("button",{type:"button",onClick:()=>setStageRequest(value=>value+1)},"Load stage filters")):null),
    stageError?h("p",{role:"alert"},stageError):null,
    state.error?h("p",{role:"alert"},state.error):state.loading?h("p",{role:"status"},"Loading…"):h(RegistryTable,{directory,items:state.items}),
    h("div",{className:"pl-controls"},
     h("button",{type:"button",disabled:state.loading||pages.length===1,onClick:()=>setPages([null])},"First page"),
     h("button",{type:"button",disabled:state.loading||pages.length===1,onClick:()=>setPages(previous=>previous.slice(0,-1))},"Previous page"),
     h("button",{type:"button",disabled:state.loading||!state.cursor,onClick:()=>setPages(previous=>[...previous,state.cursor])},"Next page"),
     h("button",{type:"button",disabled:state.loading,onClick:()=>setReload(value=>value+1)},"Refresh"))));
}
