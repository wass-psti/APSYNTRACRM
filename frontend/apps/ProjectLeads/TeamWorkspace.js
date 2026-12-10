import {createElement as h,useEffect,useState} from "react";

function leadLink(row,onOpenLead){
 const id=row.leadId??row.id;
 const label=row.leadNo+" · "+(row.leadName??row.name);
 return onOpenLead?h("button",{type:"button",className:"pl-lead-card-link",onClick:()=>onOpenLead(id)},label):label;
}
function taskList(tasks,onOpenLead){
 return h("ul",null,...tasks.map(task=>h("li",{key:task.id},task.title+" · "+task.status+(task.dueDate?" · "+task.dueDate:"")+" · ",leadLink(task,onOpenLead))));
}
function memberRows(items,workload,onOpenLead){
 return items.map(row=>h("tr",{key:row.id},
  h("td",null,row.name),h("td",null,row.role.name),h("td",null,row.jobTitle||"—"),h("td",null,row.disciplines.join(", ")||"—"),
  workload?h("td",null,h("strong",null,row.openLeadCount),row.leads.length?h("ul",null,...row.leads.map(lead=>h("li",{key:lead.id},leadLink(lead,onOpenLead)," · "+lead.stage))):null,row.openLeadCount>row.leads.length?h("small",null,"Showing first 25 leads"):null):null,
  workload?h("td",null,h("strong",null,row.outstandingTaskCount),row.tasks.length?taskList(row.tasks,onOpenLead):null,row.outstandingTaskCount>row.tasks.length?h("small",null,"Showing first 25 tasks"):null):null));
}
export function TeamWorkspace({repository,kind,onOpenLead}){
 const workload=kind==="team-workload";
 const [query,setQuery]=useState("");
 const [search,setSearch]=useState("");
 const [discipline,setDiscipline]=useState("");
 const [offset,setOffset]=useState(0);
 const [refresh,setRefresh]=useState(0);
 const [state,setState]=useState({loading:true,data:null,error:false});
 useEffect(()=>{
  let active=true;setState({loading:true,data:null,error:false});
  repository.team({limit:25,offset,query:search,discipline}).then(data=>{if(active)setState({loading:false,data,error:false});}).catch(()=>{if(active)setState({loading:false,data:null,error:true});});
  return()=>{active=false;};
 },[repository,offset,search,discipline,refresh]);
 const {data,loading,error}=state;
 const summary=data?.summary;
 const columns=["Name","Role","Job title","Disciplines",...(workload?["Open leads","Outstanding tasks"]:[])];
 return h("section",{"aria-label":workload?"Team workload workspace":"Team directory workspace"},
  h("form",{className:"pl-controls",onSubmit:e=>{e.preventDefault();setOffset(0);setSearch(query.trim());}},
   h("label",null,"Search team",h("input",{"aria-label":"Search team",value:query,maxLength:120,onChange:e=>setQuery(e.target.value)})),
   h("button",{type:"submit"},"Search"),
   h("label",null,"Discipline",h("select",{"aria-label":"Discipline",value:discipline,onChange:e=>{setOffset(0);setDiscipline(e.target.value);}},
    h("option",{value:""},"All disciplines"),...(data?.disciplines??(discipline?[discipline]:[])).map(tag=>h("option",{key:tag,value:tag},tag)))),
   h("button",{type:"button",disabled:loading,onClick:()=>setRefresh(v=>v+1)},"Refresh team")),
  loading?h("p",{role:"status"},"Loading team…"):null,error?h("p",{role:"alert"},"Team data unavailable. Refresh team to retry."):null,
  data?h("div",null,
   h("p",{role:"status"},data.count+" matching active team members"),
   workload?h("section",{"aria-label":"Team workload summary"},
    h("p",null,"Workspace totals (not restricted by search or discipline)"),
    h("p",null,"Active team members: "+summary.activeUsers+" · Open lead assignments: "+summary.openLeadAssignments+" · Assigned outstanding tasks: "+summary.assignedTasks),
    h("p",null,"Unassigned outstanding tasks: "+summary.unassignedTasks+" · Tasks assigned to unavailable members: "+summary.unavailableAssigneeTasks),
    data.unassigned.length?taskList(data.unassigned,onOpenLead):null,
    summary.unassignedTasks>data.unassigned.length?h("small",null,"Showing first 25 unassigned tasks"):null):null,
   h("div",{className:"pl-table-scroll",tabIndex:0,role:"region","aria-label":"Team members"},
    h("table",{className:"board-table"},h("thead",null,h("tr",null,...columns.map(label=>h("th",{key:label,scope:"col"},label)))),
     h("tbody",null,...memberRows(data.items,workload,onOpenLead)))),
   data.items.length===0?h("p",null,"No team members found."):null,
   h("div",{className:"pl-controls"},
    h("button",{type:"button",disabled:offset===0,onClick:()=>setOffset(v=>Math.max(0,v-25))},"Previous page"),
    h("button",{type:"button",disabled:offset+25>=data.count,onClick:()=>setOffset(v=>v+25)},"Next page"))):null);
}
