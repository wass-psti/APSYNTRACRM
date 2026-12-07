import {filterOrderIntakeRows} from '../../order-intake-read-state.js';
import {orderTablePage,orderPageSize} from '../../order-intake-search.js';
import {projectSalesIntelligence} from '../../order-intake-analytics.js';

/** Presentation projection only; signed controller retains ownership of state. */
export function projectOrderIntakeRegistry({route,snapshot,tableState=null}){
 const rows=snapshot?.rows||[];
 const filtered=filterOrderIntakeRows(rows,route.filters);
 const partial=!snapshot||snapshot.hasMore||snapshot.busy||Boolean(snapshot.error);
 const isTable=['search','all-orders','archived'].includes(route.section);
 const page=isTable&&tableState?orderTablePage(filtered,tableState.page,orderPageSize(route.section)):null;
 const ready=!partial&&!tableState?.busy;
 const selected=tableState?.selected||null;
 return {rows,filtered,partial,isTable,page,ready,selected,
  visibleRows:route.section==='dashboard'?filtered.slice(0,10):page?page.rows:filtered,
  dashboard:route.section==='dashboard'?projectSalesIntelligence(filtered):null};
}
