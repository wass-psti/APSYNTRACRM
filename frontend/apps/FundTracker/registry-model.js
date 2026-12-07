/** Pure presentation projection of the existing signed FRT safe register.
 * No network calls, additional filtering authority or financial calculations.
 * Keep company metrics and the unified register distinct; preserve signed row order.
 */
export const statusTone=value=>{
 const v=String(value||'').toUpperCase();
 if(['CLOSED','DONE','COMPLETED','APPROVED'].includes(v))return 'completed';
 if(v.includes('PENDING'))return 'pending';
 if(['REJECTED','BLOCKED'].includes(v))return 'blocked';
 return 'working';
};
export const friendlyStatus=value=>String(value||'—').replaceAll('_',' ').toLowerCase().replace(/^./,c=>c.toUpperCase());
const statusGroup=value=>{
 const status=String(value||'').toUpperCase();
 if(status.includes('PENDING'))return 'pending';
 if(['CLOSED','DONE','COMPLETED','APPROVED'].includes(status))return 'completed';
 if(status.includes('PROGRESS')||status.includes('WORKING')||status==='PROCESSING')return 'in_progress';
 return 'other';
};
const matchesStatusFilter=(row,filter)=>{
 if(filter==='all')return true;
 if(['pending','in_progress','completed'].includes(filter))return statusGroup(row.status)===filter;
 return row.status===filter;
};
const validDateFilter=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
 !Number.isNaN(new Date(value+'T00:00:00.000Z').getTime())&&
 new Date(value+'T00:00:00.000Z').toISOString().slice(0,10)===value;

export function projectFundTrackerRegistry({
 result,statusFilter='all',filingStatus='all',dateFrom='',dateTo='',page=0
}={}){
 const summary=result.summary||{};
 const unified=result.register!==undefined;
 const registerAvailable=result.register?.status==='PASS';
 const rows=unified?(registerAvailable?result.register.requests:[]):
  (Array.isArray(result.requests)?result.requests:[]);
 const statuses=[...new Set(rows.map(r=>r.status))].sort();
 const allowedGroups=['pending','in_progress','completed'];
 const filter=statusFilter==='all'||allowedGroups.includes(statusFilter)||
  (typeof statusFilter==='string'&&/^[A-Z][A-Z0-9_]{0,69}$/.test(statusFilter))?statusFilter:'all';
 const filingFilter=['all','FILED','NOT_FILED'].includes(filingStatus)?filingStatus:'all';
 const from=validDateFilter(dateFrom)?dateFrom:'';
 const to=validDateFilter(dateTo)?dateTo:'';
 const filteredRows=rows.filter(row=>
  matchesStatusFilter(row,filter)&&
  (filingFilter==='all'||row.filingStatus===filingFilter)&&
  (!from||(validDateFilter(row.dateNeeded)&&row.dateNeeded>=from))&&
  (!to||(validDateFilter(row.dateNeeded)&&row.dateNeeded<=to)));
 const pageSize=25;
 const pageCount=Math.max(1,Math.ceil(filteredRows.length/pageSize));
 const currentPage=Number.isSafeInteger(page)&&page>=0?Math.min(page,pageCount-1):0;
 const shown=filteredRows.slice(currentPage*pageSize,(currentPage+1)*pageSize);
 const selectedCompany=result.companies.find(c=>c.code===result.companyCode);
 const statusOptions=[
  ['all','All statuses'],['pending','Pending approval'],['in_progress','In progress'],['completed','Completed'],
  ...statuses.map(status=>[status,status]),
  ...(filter!=='all'&&!allowedGroups.includes(filter)&&!statuses.includes(filter)?[[filter,filter]]:[])
 ];
 const uniqueStatusOptions=[...new Map(statusOptions.map(option=>[option[0],option])).values()];
 return {summary,unified,registerAvailable,rows,statuses,allowedGroups,filter,filingFilter,
  from,to,filteredRows,pageSize,pageCount,currentPage,shown,selectedCompany,uniqueStatusOptions};
}
