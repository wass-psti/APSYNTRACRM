import { createElement as h,useEffect,useState } from "react";
import { ProjectLeadsRoleEditor,roleLabels } from "./RoleEditor.js";
import { ProjectLeadsShell } from "./ProjectLeadsShell.js";
import {CatalogWorkspace} from "./CatalogWorkspace.js";
import {RfqWorkspace} from "./RfqWorkspace.js";
import {QuotationRegistry} from "./LeadQuotesWorkspace.js";
import { TeamWorkspace } from "./TeamWorkspace.js";
import { HomeWorkspace } from "./HomeWorkspace.js";
import {AdditionalWorkspace} from "./AdditionalWorkspaces.js";
import {additionalViews} from "./additional-workspace-data.js";
import { RegistrySummary } from "./RegistrySummary.js";
import { LeadDrawer } from "./LeadDrawer.js";
import { RegistryViews } from "./RegistryViews.js";
import { ClientDetail } from "./ClientDetail.js";
import { ClientMasterEditor,canWriteClient } from "./ClientForms.js";
import { clientRegistryColumns,clientRegistryValue } from "./ClientPresentation.js";

const leadColumns=[
 ["Lead no.",row=>row.leadNo],["Lead",row=>row.name],["Client",row=>row.client?.name],
 ["Assignees",row=>row.assignees?.map(item=>item.name).join(", ")],["Stage",row=>row.stage?.label],["Priority",row=>row.priority],["Due date",row=>row.dueDate],
 ["Updated",row=>row.updatedAt],["Last activity",row=>row.lastActivityAt],
 ["Type",row=>row.type?.label],["Source",row=>row.source?.label],
 ["Completeness",row=>row.completeness?row.completeness.percent+"%":null]
];
const clientColumns=clientRegistryColumns.map(label=>[label,row=>clientRegistryValue(row,label)]);
const display=value=>value===null||value===undefined||value===""?"—":String(value);

function RegistryTable({directory,items,onClientFilter,onClientDetail,onLeadDetail}){
 const columns=directory==="registry"?leadColumns:clientColumns;
 return h("div",{className:"pl-table-scroll",tabIndex:0,role:"region","aria-label":directory==="registry"?"Lead registry table":"Client registry table"},
  h("table",{className:"board-table"},
   h("thead",null,h("tr",null,...columns.map(([label])=>h("th",{key:label,scope:"col"},label)))),
   h("tbody",null,...items.map(row=>h("tr",{key:row.id},...columns.map(([label,value])=>h("td",{key:label},directory==="clients"&&label==="Client"?h("div",{className:"pl-client-cell"},h("button",{className:"pl-client-link",type:"button",onClick:()=>onClientDetail(row),"aria-label":"View client "+row.name},row.name),h("small",null,row.address||"No address recorded"),h("button",{className:"pl-client-filter",type:"button",onClick:()=>onClientFilter(row),"aria-label":"Filter leads for "+row.name},"Filter leads")):directory==="registry"&&label==="Lead"&&onLeadDetail?h("button",{type:"button",className:"pl-lead-card-link",onClick:()=>onLeadDetail(row.id)},display(value(row))):display(value(row)))))))),
  items.length===0?h("p",null,"No records found."):null);
}

export function ProjectLeadsRegistry({repository,accessRepository,actorUserId,onReady,lifecycleEnabled=false,crmAdminVerified=false}){
 const [state,setState]=useState({loading:true,items:[],error:"",cursor:null,actor:null});
 const [drawer,setDrawer]=useState(null);
 const [directory,setDirectory]=useState("registry");
 const [view,setView]=useState("table");
 const [selectedClient,setSelectedClient]=useState(null);
 const [creatingClient,setCreatingClient]=useState(false);
 const [query,setQuery]=useState("");
 const [search,setSearch]=useState("");
 const [stage,setStage]=useState("");
 const [configuration,setConfiguration]=useState(null);
 const [filters,setFilters]=useState({});
 const [clientName,setClientName]=useState("");
 const [stageError,setStageError]=useState("");
 const [stageRequest,setStageRequest]=useState(0);
 const [pages,setPages]=useState([null]);
 const [reload,setReload]=useState(0);
 const cursor=pages[pages.length-1];
 const roleView=directory==="roles";
 const canManageRoles=state.actor?.role==="admin"&&!!accessRepository;
 const canManageAccess=!!state.actor&&!!accessRepository&&crmAdminVerified===true;
 const homeView=directory==="home";
 const additionalView=additionalViews.includes(directory);
 const teamView=["team-directory","team-workload"].includes(directory);
 const [teamEnabled,setTeamEnabled]=useState(false);
 useEffect(()=>{setTeamEnabled(false);if(!state.actor)return;let active=true;repository.teamAvailable().then(enabled=>{if(active)setTeamEnabled(enabled);}).catch(()=>{});return()=>{active=false;};},[repository,state.actor?.id]);
 const catalogView=["products","suppliers"].includes(directory);
 const [catalogEnabled,setCatalogEnabled]=useState(false);
 const [rfqEnabled,setRfqEnabled]=useState(false);
 const rfqView=directory==="rfqs";
 const quoteView=directory==="quotes";
 const [quotesEnabled,setQuotesEnabled]=useState(false);
 useEffect(()=>{let active=true;setQuotesEnabled(false);if(lifecycleEnabled&&state.actor)repository.quotesAvailable().then(v=>{if(active)setQuotesEnabled(v);}).catch(()=>{});return()=>{active=false;};},[repository,lifecycleEnabled,state.actor?.id]);
 useEffect(()=>{setRfqEnabled(false);if(!lifecycleEnabled||!state.actor?.commercial)return;let active=true;repository.rfqAvailable().then(enabled=>{if(active)setRfqEnabled(enabled);}).catch(()=>{if(active)setRfqEnabled(false);});return()=>{active=false;};},[repository,lifecycleEnabled,state.actor?.id,state.actor?.commercial]);
 useEffect(()=>{if(!lifecycleEnabled||!state.actor)return;let active=true;repository.configuration().then(c=>{if(active)setCatalogEnabled(c.catalogLifecycle===true);}).catch(()=>{});return()=>{active=false;};},[repository,lifecycleEnabled,state.actor?.id]);
 useEffect(()=>{
  if(roleView||catalogView||rfqView||homeView||teamView||quoteView||additionalView)return;
  let active=true;
  setState(previous=>({...previous,loading:true,items:[],error:"",cursor:null}));
  async function load(){
   try{
    const result=await repository[directory]({query:search,cursor,...(directory==="registry"?{stage:stage||null,filters}:{})});
    if(active)setState({loading:false,items:result.items,cursor:result.nextCursor,actor:result.actor,error:""});
   }catch{if(active)setState({loading:false,items:[],cursor:null,actor:null,error:"Project Leads data unavailable. Reopen the application or retry."});}
   finally{if(active)onReady?.();}
  }
  void load();
  return ()=>{active=false;};
 },[repository,directory,search,cursor,stage,filters,reload,onReady]);
 // Configuration is fetched only on an explicit filter request.
 useEffect(()=>{
  if(!stageRequest)return;
  let active=true;setStageError("");
  repository.configuration().then(result=>{
   if(active)setConfiguration(result);
  }).catch(()=>{if(active)setStageError("Stage filters unavailable. Retry or reopen the application.");});
  return ()=>{active=false;};
 },[repository,stageRequest]);
 function select(value){setDrawer(null);setCreatingClient(false);setSelectedClient(null);setView("table");setDirectory(value);setPages([null]);setSearch("");setQuery("");setStage("");setFilters({});setClientName("");}
 function navigate(value){
  if(value==="pipeline"){
   select("registry");setView("kanban");
   if(!configuration)setStageRequest(previous=>previous+1);
  }else select(value);
 }
 function changeFilter(key,value){setPages([null]);setFilters(previous=>({...previous,[key]:value}));}
 function filterClient(row){select("registry");setFilters({clientId:row.id});setClientName(row.name);}
 function selectFilter(label,key,options,optionValue="key"){
  return h("label",{key},label,h("select",{"aria-label":label,value:filters[key]||"",onChange:e=>changeFilter(key,e.target.value)},
   h("option",{value:""},"All"),...options.map(item=>h("option",{key:item[optionValue],value:item[optionValue]},item.label||item.name))));
 }
 return h("section",{"aria-label":"Project Leads registry",className:"project-leads-registry","data-pl-react-root":""},
  h(ProjectLeadsShell,{actor:state.actor?roleLabels[state.actor.role]:null,active:directory==="registry"&&view==="kanban"?"pipeline":directory,canManageRoles:canManageRoles||canManageAccess,catalogEnabled,rfqEnabled,teamEnabled,quotesEnabled,commercial:state.actor?.commercial===true,onNavigate:navigate},
  roleView&&(canManageRoles||canManageAccess)?h(ProjectLeadsRoleEditor,{repository:accessRepository,actorUserId,canManageRoles,canManageAccess}):
   roleView?null:additionalView?h(AdditionalWorkspace,{key:directory,kind:directory,repository,actor:state.actor,canManageRoles:canManageRoles||canManageAccess,onNavigate:navigate,onOpenLead:lifecycleEnabled?id=>setDrawer({id}):null}):teamView?(teamEnabled?h(TeamWorkspace,{key:directory+reload,repository,kind:directory,onOpenLead:lifecycleEnabled?id=>setDrawer({id}):null}):h("p",null,"Team workspace unavailable.")):homeView?h(HomeWorkspace,{key:reload,repository,onNavigate:navigate,onOpenLead:lifecycleEnabled?id=>setDrawer({id}):null,canCreateLead:lifecycleEnabled&&state.actor?.commercial===true,onCreateLead:()=>setDrawer({id:null})}):quoteView?(quotesEnabled?h(QuotationRegistry,{repository,onOpenLead:id=>setDrawer({id})}):h("p",null,"Quotation registry unavailable.")):rfqView?(rfqEnabled&&state.actor?.commercial?h(RfqWorkspace,{repository}):h("p",null,"Supplier RFQs unavailable.")):catalogView&&catalogEnabled?h(CatalogWorkspace,{key:directory,repository,kind:directory,actor:state.actor}):creatingClient?h(ClientMasterEditor,{repository,onSaved:row=>{setCreatingClient(false);setSelectedClient(row);},onCancel:()=>setCreatingClient(false),onOpenClient:row=>{setCreatingClient(false);setSelectedClient(row);}}):selectedClient?h(ClientDetail,{key:selectedClient.id,repository,clientId:selectedClient.id,onBack:()=>{setSelectedClient(null);setReload(v=>v+1);},onOpenClient:setSelectedClient,onFilter:()=>filterClient(selectedClient),onOpenLead:lifecycleEnabled?id=>setDrawer({id}):null}):h("div",null,
    lifecycleEnabled&&directory==="registry"&&state.actor?.commercial?h("button",{type:"button",className:"pl-add-lead",onClick:()=>setDrawer({id:null})},"Add lead"):null,
    directory==="registry"?h(RegistrySummary,{items:state.items,loading:state.loading,error:state.error}):null,
    directory==="clients"?h("div",{className:"pl-client-heading"},h("p",null,"Maintain client organizations, contacts, sites and linked opportunities."),canWriteClient(state.actor)?h("button",{className:"pl-add-lead",type:"button",onClick:()=>setCreatingClient(true)},"Add client"):null):null,
    h("form",{className:"pl-controls",onSubmit:e=>{e.preventDefault();setPages([null]);setSearch(query.trim());setReload(value=>value+1);}},
     h("label",null,"Search",h("input",{value:query,maxLength:120,placeholder:directory==="clients"?"Client name, industry or notes":undefined,onChange:e=>setQuery(e.target.value)})),
     h("button",{type:"submit"},"Search"),
     directory==="registry"?(configuration?h("div",{className:"pl-controls"},
      h("label",null,"Stage",h("select",{"aria-label":"Stage",value:stage,disabled:!!filters.stuck,onChange:e=>{setPages([null]);setStage(e.target.value);}},
       h("option",{value:""},"All stages"),...configuration.stages.map(item=>h("option",{key:item.key,value:item.key},item.label)))),
      selectFilter("Lead type","typeKey",configuration.types),
      selectFilter("Lead source","sourceKey",configuration.sources),
      selectFilter("Assignee","assigneeId",configuration.assignees,"id"),
      selectFilter("Stuck status","stuck",[{key:"true",label:"Stuck"},{key:"false",label:"Not stuck"}]),
      h("label",null,"Due from",h("input",{type:"date","aria-label":"Due from",value:filters.fromDate||"",onChange:e=>changeFilter("fromDate",e.target.value)})),
      h("label",null,"Due to",h("input",{type:"date","aria-label":"Due to",value:filters.toDate||"",onChange:e=>changeFilter("toDate",e.target.value)})),
      h("label",null,"Inactive days",h("input",{type:"number","aria-label":"Inactive days",min:1,step:1,value:filters.inactiveDays||"",onChange:e=>changeFilter("inactiveDays",e.target.value)})),
      h("button",{type:"button",onClick:()=>{setPages([null]);setStage("");setFilters({});setClientName("");}},"Clear filters")):
      h("button",{type:"button",onClick:()=>setStageRequest(value=>value+1)},"Load stage filters")):null),
    directory==="registry"&&clientName?h("p",null,"Client: "+clientName+" ",h("button",{type:"button",onClick:()=>{changeFilter("clientId","");setClientName("");}},"Remove client filter")):null,
    directory==="registry"?h("nav",{className:"pl-controls","aria-label":"Lead presentation"},
      ...[["table","Table"],["kanban","Kanban"],["calendar","Calendar"],["timeline","Timeline"]].map(([key,label])=>h("button",{key,type:"button","aria-pressed":view===key,onClick:()=>{setView(key);if(key==="kanban"&&!configuration)setStageRequest(value=>value+1);}},label))):null,
    stageError?h("p",{role:"alert"},stageError):null,
    state.error?h("p",{role:"alert"},state.error):state.loading?h("p",{role:"status"},"Loading…"):directory==="registry"&&view!=="table"?h(RegistryViews,{view,items:state.items,stages:configuration?.stages??[],onLeadDetail:lifecycleEnabled?id=>setDrawer({id}):null}):h(RegistryTable,{directory,items:state.items,onClientFilter:filterClient,onClientDetail:setSelectedClient,onLeadDetail:lifecycleEnabled?id=>setDrawer({id}):null}),
    h("div",{className:"pl-controls"},
     h("button",{type:"button",disabled:state.loading||pages.length===1,onClick:()=>setPages([null])},"First page"),
     h("button",{type:"button",disabled:state.loading||pages.length===1,onClick:()=>setPages(previous=>previous.slice(0,-1))},"Previous page"),
     h("button",{type:"button",disabled:state.loading||!state.cursor,onClick:()=>setPages(previous=>[...previous,state.cursor])},"Next page"),
     h("button",{type:"button",disabled:state.loading,onClick:()=>setReload(value=>value+1)},"Refresh")))),
  lifecycleEnabled&&drawer?h(LeadDrawer,{key:drawer.id??"new",repository,leadId:drawer.id,actor:state.actor,onClose:()=>setDrawer(null),onOpenLead:id=>setDrawer({id}),onChanged:()=>{setPages([null]);setReload(value=>value+1);}}):null);
}
