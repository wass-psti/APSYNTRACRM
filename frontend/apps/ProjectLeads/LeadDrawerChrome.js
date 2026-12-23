import {createElement as h} from "react";
import {lucideNodes} from "../../lucide-icons.js";

const icons=Object.freeze({
 Overview:"layout-dashboard",Engineering:"wrench",BOQ:"clipboard-list",Checklist:"list-checks",
 History:"archive",Quotes:"receipt",Tenders:"briefcase",Activity:"activity",Tasks:"square-check",
 Documents:"file-text",Timeline:"calendar",Handover:"arrow-right"
});

export function LeadDetailIcon({name}){
 return h("svg",{viewBox:"0 0 24 24",width:17,height:17,fill:"none",stroke:"currentColor",
  strokeWidth:1.8,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":true,focusable:"false"},
  ...lucideNodes(name).map(([tag,attributes],index)=>h(tag,{...attributes,key:index})));
}

export function LeadDrawerHeader({creating,busy,onClose}){
 return h("header",{className:"pl-drawer-header"},
  h("span",{className:"pl-drawer-mark"},h(LeadDetailIcon,{name:"clipboard-list"})),
  h("div",{className:"pl-drawer-title-stack"},
   h("p",null,"Project Leads / Pre-Design Engineering"),
   h("h2",{id:"pl-lead-drawer-title"},creating?"Add lead":"Lead detail")),
  h("button",{type:"button",className:"pl-drawer-close","aria-label":"Close lead drawer",disabled:busy,onClick:onClose},
   h(LeadDetailIcon,{name:"x"})));
}

export function LeadDrawerSummary({lead,readOnly}){
 const priority=lead.priority?lead.priority[0].toUpperCase()+lead.priority.slice(1):null;
 return h("div",{className:"pl-detail-summary"},
  h("div",{className:"pl-detail-identity"},
   h("span",{className:"pl-detail-reference"},lead.leadNo),
   h("span",{className:"pl-detail-type"},lead.type?.label??"Lead")),
  h("h3",null,lead.name),
  h("p",{className:"pl-detail-client-line"},h(LeadDetailIcon,{name:"building-2"}),
   h("span",null,(lead.client?.name??"No client")+" · "+(lead.source?.label??"No source"))),
  h("div",{className:"pl-detail-summary-foot"},
   h("span",{className:"pl-type-chip"},lead.stage.label),
   priority?h("span",{className:"pl-detail-chip","data-priority":lead.priority},priority+" priority"):null,
   readOnly?h("span",{className:"pl-detail-chip"},"Read-only overview"):null,
   h("small",null,"Version "+lead.version+" · Checklist "+lead.checklistDoneCount+"/"+lead.checklistCount)));
}

export function LeadDrawerSections({sections,current,disabled,onSelect,warning}){
 return h("div",{className:"pl-drawer-section-bar"},
  h("nav",{className:"pl-drawer-sections","aria-label":"Lead workspace sections"},
   ...sections.map(({name,available})=>available?
    h("button",{key:name,type:"button",disabled,"aria-current":name===current?"page":undefined,onClick:()=>onSelect(name)},
     h(LeadDetailIcon,{name:icons[name]}),h("span",null,name)):
    h("span",{key:name,className:"pl-drawer-section-unavailable","aria-disabled":"true",title:"Native integration pending"},
     h(LeadDetailIcon,{name:icons[name]}),h("span",null,name)))),
  h("label",{className:"pl-drawer-section-picker"},h("span",null,"Workspace section"),
   h("select",{"aria-label":"Lead detail section","data-aps-select-native":"",value:current,disabled,onChange:event=>{
    const target=event.currentTarget;
    if(!onSelect(target.value))target.value=current;
   }},
    ...sections.map(({name,available})=>h("option",{key:name,value:name,disabled:!available},
     name+(available?"":" (Unavailable)"))))),
  warning?h("p",{className:"pl-detail-warning pl-drawer-navigation-warning",role:"alert"},warning):null);
}
