import {createElement as h,useEffect,useState} from "react";
import {ClientDocumentLibrary} from "./ClientDocumentLibrary.js";
import {readProjectPage,dashboardSummary,configurationGroups} from "./additional-workspace-data.js";

const button=(label,onClick,disabled=false)=>h("button",{type:"button",disabled,onClick},label);
const show=value=>value===null||value===undefined||value===""?"—":String(value);
function usePage(repository,kind){
 const [query,setQuery]=useState(""),[search,setSearch]=useState(""),[stage,setStage]=useState("handed_over");
 const [pages,setPages]=useState([null]),[refresh,setRefresh]=useState(0),[state,setState]=useState({loading:true});
 const cursor=pages.at(-1);
 useEffect(()=>{
  let active=true;setState({loading:true});
  const load=kind==="projects"?readProjectPage(repository,{query:search,stage,cursor}):repository.registry({query:search,cursor,limit:25});
  load.then(data=>{if(active)setState({data});}).catch(()=>{if(active)setState({error:true});});
  return()=>{active=false;};
 },[repository,kind,search,stage,cursor,refresh]);
 function reset(){setPages([null]);setRefresh(v=>v+1);}
 return {query,setQuery,stage,state,search,previous:pages.length>1,reset,
  submit(){setSearch(query.trim());reset();},
  chooseStage(value){setStage(value);reset();},
  back(){setPages(p=>p.slice(0,-1));},
  next(){if(state.data?.nextCursor)setPages(p=>[...p,state.data.nextCursor]);}};
}
function PageControls({page,kind,busy=false,onChange=()=>{}}){
 const disabled=busy||page.state.loading;
 return h("div",null,
  h("form",{className:"pl-controls",onSubmit:e=>{e.preventDefault();onChange();page.submit();}},
   h("label",null,"Search leads",h("input",{value:page.query,maxLength:120,disabled:busy,onChange:e=>page.setQuery(e.target.value)})),
   h("button",{type:"submit",disabled},"Search leads"),
   kind==="projects"?h("label",null,"Project stage",h("select",{value:page.stage,disabled:busy,onChange:e=>page.chooseStage(e.target.value)},h("option",{value:"handed_over"},"Handed over"),h("option",{value:"po_received"},"Reopened projects"))):null,
   button("Refresh",()=>{onChange();page.reset();},disabled)),
  h("div",{className:"pl-controls"},button("Previous page",()=>{onChange();page.back();},disabled||!page.previous),button("Next page",()=>{onChange();page.next();},disabled||!page.state.data?.nextCursor)));
}
function PageStatus({state,label}){
 return state.loading?h("p",{role:"status"},"Loading "+label+"…"):state.error?h("p",{role:"alert"},label+" unavailable. Refresh to retry."):null;
}
function DataTable({label,columns,rows}){
 return h("div",{className:"pl-table-scroll",tabIndex:0,role:"region","aria-label":label},
  h("table",{className:"board-table"},h("thead",null,h("tr",null,...columns.map(name=>h("th",{key:name,scope:"col"},name)))),
   h("tbody",null,...rows.map(({key,cells})=>h("tr",{key},...cells.map((cell,index)=>h("td",{key:columns[index]},cell)))))));
}
function KnowledgeWorkspace({repository,actor,onOpenLead}){
 const page=usePage(repository,"knowledge"),[selected,setSelected]=useState(null),[busy,setBusy]=useState(false);
 const lead=page.state.data?.items.find(row=>row.id===selected);
 return h("section",{"aria-label":"Knowledge base workspace"},
  h("p",null,"Browse and manage existing lead reference files. Select a lead to search its document library."),
  h(PageControls,{page,kind:"knowledge",busy,onChange:()=>setSelected(null)}),
  h(PageStatus,{state:page.state,label:"Lead references"}),
  page.state.data?h("div",null,
   h("label",null,"Reference lead",h("select",{value:lead?.id??"",disabled:busy,onChange:e=>setSelected(e.target.value||null)},h("option",{value:""},"Choose a lead"),...page.state.data.items.map(row=>h("option",{key:row.id,value:row.id},(row.leadNo??"")+" · "+row.name)))),
   !page.state.data.items.length?h("p",null,"No matching leads on this page."):null,
   lead?h("div",null,onOpenLead?button("Open selected lead",()=>onOpenLead(lead.id),busy):null,
    repository.leadDocuments?h(ClientDocumentLibrary,{key:lead.id,transport:repository.leadDocuments,clientId:lead.id,actor,native:true,onBusy:setBusy}):h("p",null,"Lead document library is not available in this session.")):null):null);
}
function ProjectsWorkspace({repository,onOpenLead}){
 const page=usePage(repository,"projects");
 const data=page.state.data;
 return h("section",{"aria-label":"Projects workspace"},
  h("p",null,"Projects created by the existing Handover workflow. Reopened projects retain their original project identity."),
  h(PageControls,{page,kind:"projects"}),
  h(PageStatus,{state:page.state,label:"Projects"}),
  data?h("div",null,h("p",null,"Projects found on this lead page: "+data.items.length),
   data.items.length?h(DataTable,{label:"Project records",columns:["Project code","Lead","Client","Manager","Status","Completed"],rows:data.items.map(({lead,project,manager,completedAt})=>({key:project.id,cells:[show(project.code),onOpenLead?button(lead.name,()=>onOpenLead(lead.id)):lead.name,show(lead.client?.name),show(manager),show(project.status),show(completedAt)]}))}):h("p",null,"No projects on this page. Use the stage filter or next page to check other leads.")):null);
}
function DashboardsWorkspace({repository,onOpenLead}){
 const page=usePage(repository,"dashboards"),data=page.state.data,summary=data?dashboardSummary(data.items):null;
 return h("section",{"aria-label":"Dashboards workspace"},
  h("p",null,"Pipeline performance · metrics reflect the current signed lead page (up to 25 leads), not all workspace records."),
  h(PageControls,{page,kind:"dashboards"}),h(PageStatus,{state:page.state,label:"Dashboard data"}),
  summary?h("div",null,
   h("div",{className:"pl-kpi-grid"},...[["Leads",summary.total],["Engineering / costing",summary.engineering],["Quoted",summary.quoted],["Handed over",summary.handedOver],["Unassigned",summary.unassigned]].map(([label,value])=>h("div",{className:"pl-kpi-card",key:label},h("div",{className:"pl-kpi-label"},label),h("div",{className:"pl-kpi-value"},value)))),
   h("h3",null,"Stage distribution"),
   summary.stages.length?h(DataTable,{label:"Stage distribution",columns:["Stage","Leads","Share"],rows:summary.stages.map(row=>({key:row.key,cells:[row.label,row.count,h("div",null,h("progress",{max:summary.total,value:row.count,"aria-label":row.label+" share"})," "+Math.round(row.count*100/summary.total)+"%")]}))}):h("p",null,"No leads on this page."),
   h("h3",null,"Lead records"),h(DataTable,{label:"Dashboard leads",columns:["Lead","Client","Stage","Due date"],rows:data.items.map(row=>({key:row.id,cells:[onOpenLead?button(row.name,()=>onOpenLead(row.id)):row.name,show(row.client?.name),show(row.stage?.label),show(row.dueDate)]}))})):null);
}
function SettingsWorkspace({repository,actor,canManageRoles,onNavigate}){
 const [state,setState]=useState({loading:true}),[refresh,setRefresh]=useState(0);
 useEffect(()=>{let active=true;setState({loading:true});repository.configuration().then(data=>{if(active)setState({data});}).catch(()=>{if(active)setState({error:true});});return()=>{active=false;};},[repository,refresh]);
 return h("section",{"aria-label":"Settings workspace"},
  h("p",null,"Current workspace configuration. Definitions are read from the existing signed configuration service; this screen does not change policy or permissions."),
  h("div",{className:"pl-controls"},button("Refresh settings",()=>setRefresh(v=>v+1),state.loading),canManageRoles?button("Open Role Configuration",()=>onNavigate("roles")):null),
  h(PageStatus,{state,label:"Configuration"}),
  state.data?h("div",null,h("p",null,"Current role: "+show(actor?.role)),...configurationGroups(state.data).map(([label,items])=>h("section",{className:"pl-detail-panel",key:label,"aria-label":label},
   h("h3",null,label+" · "+items.length),items.length?h(DataTable,{label:label+" definitions",columns:["Name","Key / code"],rows:items.map((row,i)=>({key:row.key??row.code??row.id??i,cells:[show(row.label??row.name??row.code??row.key),show(row.key??row.code)]}))}):h("p",null,"No definitions configured.")))):null);
}
export function AdditionalWorkspace({kind,...props}){
 if(kind==="knowledge")return h(KnowledgeWorkspace,props);
 if(kind==="projects")return h(ProjectsWorkspace,props);
 if(kind==="dashboards")return h(DashboardsWorkspace,props);
 if(kind==="settings")return h(SettingsWorkspace,props);
 return null;
}
