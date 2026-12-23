import { createElement as h } from "react";

// Adapted from original lead-registry.tsx counts; scope is the visible bounded page.
export function summarizeLeads(items){
 return [
  ["Leads shown",items.length],
  ["Engineering or costing",items.filter(lead=>["engineering","costing"].includes(lead.stage?.key)).length],
  ["Quoted",items.filter(lead=>lead.stage?.key==="quoted").length],
  ["Without assignee",items.filter(lead=>!lead.assignees?.length).length],
  ["Stuck",items.filter(lead=>lead.stage?.key==="stuck").length]
 ];
}
export function RegistrySummary({items,loading,error}){
 return h("section",{className:"pl-kpi-section","aria-label":"Lead registry summary"},
  h("p",{className:"pl-kpi-scope"},"Current page · counts reflect the displayed leads"),
  h("div",{className:"pl-kpi-grid"},...summarizeLeads(items).map(([label,value])=>h("div",{key:label,className:"pl-kpi-card"},
   h("div",{className:"pl-kpi-label"},label),h("div",{className:"pl-kpi-value"},loading||error?"—":value)))));
}
