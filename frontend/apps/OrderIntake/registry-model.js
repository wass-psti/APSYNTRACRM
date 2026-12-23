import {filterOrderIntakeRows} from '../../order-intake-read-state.js';
import {orderTablePage,orderPageSize} from '../../order-intake-search.js';
import {projectSalesIntelligence} from '../../order-intake-analytics.js';

/** Presentation projection only; signed controller retains ownership of state. */
export function projectOrderIntakeRegistry({route,snapshot,tableState=null}){
 const rows=snapshot?.rows||[];
 const filtered=filterOrderIntakeRows(rows,route.filters);
 const partial=!snapshot||snapshot.hasMore||snapshot.busy||Boolean(snapshot.error);
 const isTable=['search','all-orders','archived'].includes(route.section);
 const page=isTable&&tableState?(snapshot?.pageData??orderTablePage(filtered,tableState.page,orderPageSize(route.section))):null;
 const ready=!partial&&!tableState?.busy;
 const selected=tableState?.selected||null;
 return {rows,filtered,partial,isTable,page,ready,selected,
  visibleRows:route.section==='dashboard'?filtered.slice(0,10):page?page.rows:filtered,
  dashboard:route.section==='dashboard'?projectSalesIntelligence(filtered):null};
}


const phaseDefinitions=[
 {label:'Intake',className:'intake',statuses:['Working on it','Processed']},
 {label:'Procurement',className:'procurement',statuses:['PO Issued to Supplier','PO Acknowledged']},
 {label:'Logistics',className:'logistics',statuses:['Waiting for Delivery','In Transit','Customs Clearance','Delayed']},
 {label:'Receiving & delivery',className:'receiving',statuses:['Arrived','Receiving Report','Delivered']},
 {label:'Completed',className:'completed',statuses:['Collected','Closed']},
 {label:'Cancelled',className:'cancelled',statuses:['Cancelled']}
];
export function projectOrderIntakePipeline(rows,statuses){
 const known=new Set(phaseDefinitions.flatMap(phase=>phase.statuses));
 const unknown=(statuses||[]).filter(item=>!known.has(item.label));
 const phases=phaseDefinitions.map(phase=>({
  ...phase,
  count:phase.statuses.reduce((sum,status)=>sum+((statuses||[]).find(item=>item.label===status)?.count||0),0),
  detail:phase.statuses.map(status=>status+' '+((statuses||[]).find(item=>item.label===status)?.count||0)).join(' · ')
 }));
 if(unknown.length)phases.push({label:'Other / unknown',className:'other',
  count:unknown.reduce((sum,item)=>sum+item.count,0),
  detail:unknown.map(item=>item.label+' '+item.count).join(' · ')});
 return {phases,total:(rows||[]).filter(row=>row.archived!==true).length};
}
