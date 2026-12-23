import { createElement as h,useState } from "react";

function dateKey(date){
 return date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");
}
function dateLabel(value){return value?String(value).slice(0,10):"Not scheduled";}
function LeadCard({lead,onLeadDetail}){
 const assignees=lead.assignees??[];
 return h("article",{className:"pl-lead-card", "data-stage":lead.stage?.key},
  h("div",{className:"pl-lead-card-head"},h("small",null,lead.leadNo),h("span",{className:"pl-type-chip"},lead.type?.label||"No type")),
  onLeadDetail?h("button",{type:"button",className:"pl-lead-card-link",onClick:()=>onLeadDetail(lead.id)},lead.name):h("strong",null,lead.name),h("span",{className:"pl-card-client"},lead.client?.name||"Missing client"),
  h("div",{className:"pl-lead-card-foot"},
   h("span",{className:"pl-avatar-stack",title:assignees.map(item=>item.name).join(", ")||"Unassigned"},
    ...assignees.slice(0,4).map(item=>h("span",{key:item.id,className:"pl-avatar","aria-hidden":true},String(item.name??"").split(/\s+/).filter(Boolean).slice(0,2).map(word=>word[0]).join("").toUpperCase())),
    h("small",null,assignees.length?assignees.map(item=>item.name).join(", "):"Unassigned")),
   h("small",null,lead.completeness?lead.completeness.percent+"% complete":"Completeness unavailable")));
}
function Kanban({items,stages,onLeadDetail}){
 const groups=new Map(stages.map(stage=>[stage.key,stage]));
 for(const lead of items)if(lead.stage&&!groups.has(lead.stage.key))groups.set(lead.stage.key,lead.stage);
 return h("div",{className:"pl-view-scroll",role:"region","aria-label":"Pipeline Kanban",tabIndex:0},
  h("div",{className:"pl-kanban"},...[...groups.values()].map(stage=>{
   const leads=items.filter(lead=>lead.stage?.key===stage.key);
   return h("section",{key:stage.key,className:"pl-kanban-column","aria-label":stage.label},
    h("h3",null,stage.label+" · "+leads.length),
    ...leads.map(lead=>h(LeadCard,{key:lead.id,lead,onLeadDetail})),
    leads.length===0?h("p",null,"No leads in this stage"):null);
  })));
}
function Calendar({items}){
 const [month,setMonth]=useState(()=>new Date(new Date().getFullYear(),new Date().getMonth(),1));
 const first=new Date(month.getFullYear(),month.getMonth(),1-month.getDay());
 const days=Array.from({length:42},(_,index)=>new Date(first.getFullYear(),first.getMonth(),first.getDate()+index));
 function move(offset){setMonth(previous=>new Date(previous.getFullYear(),previous.getMonth()+offset,1));}
 return h("section",{"aria-label":"Lead due-date calendar"},
  h("div",{className:"pl-controls"},h("h3",null,month.toLocaleDateString("en-PH",{month:"long",year:"numeric"})),
   h("button",{type:"button",onClick:()=>move(-1)},"Previous month"),h("button",{type:"button",onClick:()=>move(1)},"Next month")),
  h("div",{className:"pl-view-scroll",tabIndex:0,role:"region","aria-label":"Calendar dates"},
   h("div",{className:"pl-calendar"},
    ...["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(day=>h("strong",{key:day},day)),
    ...days.map(day=>h("div",{key:dateKey(day),className:"pl-calendar-day","aria-label":dateKey(day)},
     h("span",null,day.getDate()),
     ...items.filter(lead=>lead.dueDate?.slice(0,10)===dateKey(day)).map(lead=>h("div",{key:lead.id,className:"pl-calendar-lead"},lead.name)))))),
  h("p",null,items.filter(lead=>!lead.dueDate).length+" unscheduled on this page"));
}
function Timeline({items}){
 const values=items.flatMap(lead=>[lead.timelineStart,lead.timelineEnd]).filter(Boolean).map(value=>Date.parse(value)).filter(Number.isFinite);
 const minimum=values.length?Math.min(...values):0,maximum=values.length?Math.max(minimum+86400000,...values):1;
 return h("section",{"aria-label":"Lead timeline"},h("h3",null,"Lead timeline"),
  ...items.map(lead=>{
   const start=lead.timelineStart?Date.parse(lead.timelineStart):NaN;
   const end=lead.timelineEnd?Date.parse(lead.timelineEnd):start;
   const valid=Number.isFinite(start)&&Number.isFinite(end)&&end>=start;
   const left=valid?Math.max(0,Math.min(98,100*(start-minimum)/(maximum-minimum))):0;
   const width=valid?Math.max(2,Math.min(100-left,100*(end-start)/(maximum-minimum))):0;
   return h("div",{key:lead.id,className:"pl-timeline-row"},h("strong",null,lead.name),
    valid?h("div",{className:"pl-timeline-track"},h("span",{style:{left:left+"%",width:width+"%"}})):h("span",null,"Timeline dates not set"),
    h("small",null,dateLabel(lead.timelineStart)+" – "+dateLabel(lead.timelineEnd)));
  }));
}
export function RegistryViews({view,items,stages,onLeadDetail}){
 return h("div",null,h("p",null,"Showing the current bounded page · "+items.length+" leads"),
  items.length===0?h("p",null,"No records found."):null,
  view==="kanban"?h(Kanban,{items,stages,onLeadDetail}):view==="calendar"?h(Calendar,{items}):h(Timeline,{items}));
}
