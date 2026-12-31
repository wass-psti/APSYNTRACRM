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
export const approvalStageOptions=[['pending_finance_approval','Pending Finance Approval'],['pending_gm_approval','Pending GM Approval'],['approved_for_release','Approved for Release'],['released','Released'],['closed','Closed'],['blocked','Blocked'],['rejected','Rejected'],['unknown','Approval stage unavailable']];
const stageLabels=new Map(approvalStageOptions);
export const registryStatusLabel=row=>row.approvalStage===undefined?friendlyStatus(row.status):stageLabels.get(row.approvalStage)||'Approval stage unavailable';
export const registryStatusTone=row=>row.approvalStage===undefined?statusTone(row.status):statusTone(({released:'DONE',closed:'CLOSED',blocked:'BLOCKED',rejected:'REJECTED',pending_finance_approval:'PENDING_APPROVAL',pending_gm_approval:'PENDING_APPROVAL'})[row.approvalStage]||'IN_PROGRESS');
// The register returns each amount. Before its database update is applied, finance
// roles still see the amount read from the generated "Category - COMPANY - 1,234.00" name.
const amountRoles=new Set(['GENERAL_MANAGER','FINANCE_MANAGER','FINANCE_APPROVER']);
export const frtFinanceRole=role=>amountRoles.has(role);
export const frtInitials=name=>String(name||'').split(/\s+/).filter(part=>/^\p{L}/u.test(part)).map(part=>part[0].toUpperCase()).filter((_,index,all)=>index===0||index===all.length-1).join('');
const titleAmount=/ - ₱?(\d{1,3}(?:,\d{3})*|\d{1,12})\.(\d{2})$/;
export function registryAmountCents(row,role){
 const signed=/^(\d{1,12})\.(\d{2})$/.exec(row?.amount||'');
 if(signed)return BigInt(signed[1])*100n+BigInt(signed[2]);
 if(!amountRoles.has(role))return null;
 const match=titleAmount.exec(String(row?.title||''));
 return match?BigInt(match[1].replaceAll(',',''))*100n+BigInt(match[2]):null;
}
export function registryAmountLabel(row,role){
 const cents=registryAmountCents(row,role);
 return cents===null?'—':'₱'+(cents/100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g,',')+'.'+(cents%100n).toString().padStart(2,'0');
}
const releasedRow=row=>row?.status==='DONE'||row?.approvalStage==='released';
export function registryLiquidationLabel(row){
 const status=String(row?.liquidationStatus||'').toUpperCase();
 if(status==='APPROVED')return 'Approved';
 if(status==='SUBMITTED')return 'Submitted';
 if(status==='UNDER_REVIEW')return 'In review';
 if(status==='RETURNED')return 'Returned';
 return status&&releasedRow(row)?'Pending':'—';
}
export const registryLiquidationTone=row=>({Approved:'completed',Submitted:'working','In review':'working',Returned:'blocked',Pending:'pending'})[registryLiquidationLabel(row)]||'';
/** Calendar label and age of a signed YYYY-MM-DD date, in the viewer's own day. */
export function registryDateLabel(value){
 const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value||''));
 return match?Number(match[2])+'/'+Number(match[3])+'/'+match[1]:'—';
}
export function registryAgeDays(value,now=new Date()){
 const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value||''));
 if(!match)return 0;
 const days=Math.round((Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())-
  Date.UTC(Number(match[1]),Number(match[2])-1,Number(match[3])))/86400000);
 return days>=7?days:0;
}
/** Signed outstanding includes approved partials and historical closed partials.
 * A recorded deadline still determines whether a row is actually overdue.
 * Older register/safe-list rows keep their original deadline behavior.
 */
export const needsDeadline=row=>typeof row?.liquidationOutstanding==='boolean'?
 row.liquidationOutstanding:
 releasedRow(row)&&!!row.liquidationStatus&&row.liquidationStatus!=='APPROVED';
export function sortRegistryRows(rows,key,direction,role){
 const factor=direction==='asc'?1:-1;
 const compare={
  name:(a,b)=>String(a.title).localeCompare(String(b.title),'en',{numeric:true}),
  status:(a,b)=>registryStatusLabel(a).localeCompare(registryStatusLabel(b)),
  date:(a,b)=>String(a.dateNeeded).localeCompare(String(b.dateNeeded)),
  amount:(a,b)=>{
   const left=registryAmountCents(a,role)??-1n,right=registryAmountCents(b,role)??-1n;
   return left<right?-1:left>right?1:0;
  }
 }[key];
 return compare?[...rows].sort((a,b)=>factor*compare(a,b)):rows;
}
const matchesStatusFilter=(row,filter)=>{
 if(stageLabels.has(filter))return row.approvalStage===filter;
 if(filter==='all')return true;
 if(['pending','in_progress','completed'].includes(filter))return statusGroup(row.status)===filter;
 return row.status===filter;
};
const validDateFilter=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
 !Number.isNaN(new Date(value+'T00:00:00.000Z').getTime())&&
 new Date(value+'T00:00:00.000Z').toISOString().slice(0,10)===value;

export function projectFundTrackerRegistry({
 result,statusFilter='all',filingStatus='all',dateFrom='',dateTo='',page=0,
 archived=false,registerCompany='',archive=null,requestorId='',perspective='global',overdueIds=[],updatedAt=0,archiveCount=null
}={}){
 const summary=result.summary||{};
 const unified=result.register!==undefined;
 const registerAvailable=['PASS','PARTIAL'].includes(result.register?.status);
 const registerComplete=unified?result.register?.status==='PASS':result.paginationStatus==='COMPLETE';
 const sourceRows=unified?(registerAvailable?result.register.requests:[]):
  (Array.isArray(result.requests)?result.requests:[]);
 const rows=sourceRows.map(row=>Object.hasOwn(result.attachmentCounts||{},row.requestId)?
  {...row,attachmentCount:result.attachmentCounts[row.requestId]}:row);
 const statuses=[...new Set(rows.map(r=>r.status))].sort();
 const allowedGroups=['pending','in_progress','completed'];
 const filter=statusFilter==='all'||allowedGroups.includes(statusFilter)||stageLabels.has(statusFilter)||
  (typeof statusFilter==='string'&&/^[A-Z][A-Z0-9_]{0,69}$/.test(statusFilter))?statusFilter:'all';
 const filingFilter=['all','FILED','NOT_FILED'].includes(filingStatus)?filingStatus:'all';
 const from=validDateFilter(dateFrom)?dateFrom:'';
 const to=validDateFilter(dateTo)?dateTo:'';
 // CP-FRT-REGISTER-43: the list's own company filter (All or one company),
 // independent of the requesting company used for new requests.
 const companyFilter=(result.companies||[]).some(c=>c.code===registerCompany)?registerCompany:'';
 const inCompany=row=>!companyFilter||(row.companyCode||result.companyCode)===companyFilter;
 // Most recent date first; equal dates keep the signed register order.
 const selectedPerspective=['lending','borrowing'].includes(perspective)?perspective:'global';
 const requestedOwner=typeof requestorId==='string'?requestorId:'';
 const exactFacets=result.register?.exactFacets===true&&registerAvailable&&!archived;
 const scopedCounts=companyFilter?[result.register?.companyCounts?.[companyFilter]]:
  Object.values(result.register?.companyCounts||{});
 const facetMap=new Map();
 if(exactFacets)for(const entry of scopedCounts)for(const option of entry?.requestors||[]){
  const prior=facetMap.get(option.id);
  facetMap.set(option.id,{id:option.id,name:prior?.name||option.name,count:(prior?.count||0)+option.count});
 }
 const requestorOptions=[...facetMap.values()].sort((a,b)=>(a.name||'').localeCompare(b.name||'')||a.id.localeCompare(b.id));
 if(requestedOwner&&!facetMap.has(requestedOwner))
  requestorOptions.push({id:requestedOwner,name:'Selected requestor (no matches)',count:0});
 const exactMatchCount=exactFacets&&scopedCounts.every(x=>Number.isSafeInteger(x?.totalCount))?
  scopedCounts.reduce((total,x)=>total+x.totalCount,0):null;
 // Do not show unfiltered rows as matches if a scoped signed facet read failed.
 const facetUnavailable=!archived&&!exactFacets&&(!!requestedOwner||selectedPerspective!=='global');
 const filteredRows=sortRegistryRows((facetUnavailable?[]:rows).filter(row=>
  inCompany(row)&&
  (exactFacets||((!requestedOwner||row.requestorId===requestedOwner)&&
  matchesStatusFilter(row,filter)&&
  (filingFilter==='all'||row.filingStatus===filingFilter)&&
  (!from||(validDateFilter(row.dateNeeded)&&row.dateNeeded>=from))&&
  (!to||(validDateFilter(row.dateNeeded)&&row.dateNeeded<=to))))),'date','desc',result.role);
 const filtersActive=filter!=='all'||filingFilter!=='all'||!!from||!!to||!!companyFilter||archived===true||!!requestedOwner||selectedPerspective!=='global';
 // Company rows are complete only while the signed page holds every request.
 const companyRows=Array.isArray(result.requests)?result.requests:[];
 const blocked=result.totals?result.totals.blockedCount:companyRows.filter(row=>row.status==='BLOCKED'||row.approvalStage==='blocked').length;
 const blockedPartial=!result.totals&&companyRows.length<Number(summary.total_requests||0);
 const updated=Number.isFinite(updatedAt)&&updatedAt>0?
  new Date(updatedAt).toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'}):'';
 const pageSize=25;
 const pageCount=Math.max(1,Math.ceil(filteredRows.length/pageSize));
 const currentPage=Number.isSafeInteger(page)&&page>=0?Math.min(page,pageCount-1):0;
 const shown=filteredRows.slice(currentPage*pageSize,(currentPage+1)*pageSize);
 const selectedCompany=result.companies.find(c=>c.code===result.companyCode);
 const statusOptions=[
  ['all','All statuses'],['pending','Pending approval'],['in_progress','In progress'],['completed','Completed'],
  ...(rows.some(row=>row.approvalStage!==undefined)?approvalStageOptions:[]),
  ...statuses.map(status=>[status,status]),
  ...(filter!=='all'&&!allowedGroups.includes(filter)&&!statuses.includes(filter)?[[filter,stageLabels.get(filter)||filter]]:[])
 ];
 const uniqueStatusOptions=[...new Map(statusOptions.map(option=>[option[0],option])).values()];
 const archiveRows=archived&&archive&&Array.isArray(archive.requests)?
  archive.requests.filter(row=>!companyFilter||row.companyCode===companyFilter):[];
 return {summary,unified,registerAvailable,registerComplete,rows,statuses,allowedGroups,filter,filingFilter,
  from,to,filteredRows,pageSize,pageCount,currentPage,shown,selectedCompany,uniqueStatusOptions,
  blocked,blockedPartial,filtersActive,updated,overdueIds:Array.isArray(overdueIds)?overdueIds:[],
  archiveCount:result.totals?result.totals.archivedCount:Number.isSafeInteger(archiveCount)&&archiveCount>=0?archiveCount:null,
  companyFilter,companies:result.companies||[],archived:archived===true,
  requestorId:requestedOwner,perspective:selectedPerspective,requestorOptions,exactMatchCount,exactFacets,facetUnavailable,
  matchingLabel:facetUnavailable?'Signed register filters unavailable — refresh to retry':Number.isSafeInteger(exactMatchCount)?String(exactMatchCount)+(exactMatchCount===1?' request found':' requests found'):
   (!registerComplete?String(filteredRows.length)+' loaded matches (total not verified)':null),
  archive:archived?{busy:archive?.busy===true,error:archive?.error||'',loaded:Array.isArray(archive?.requests),requests:archiveRows}:null};
}

export function canEditFRTRequest(row,role){
 return typeof row?.requestId==='string'&&row.requestId.length>0&&
  (['FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER'].includes(role)||
   (role==='REQUESTOR'&&row.canEditOwn===true));
}

/** The database decides; the register only reports its answer (null means deletable). */
export const canDeleteFRTRequest=row=>row?.deleteBlock===null;
export const frtDeleteHint=row=>({DENIED:'Only Finance, an administrator or the person who submitted this can delete it',
 APPROVED:'Approved requests can only be deleted by Finance or an administrator',
 FUNDS_RELEASED:'Released or liquidated requests are kept. Archive this request instead'})[row?.deleteBlock]||
 (row?.deleteBlock===null?'Permanently delete this request':'Deleting requests needs the Fund Tracker database update');

// A single presentation model for the React registry and native fallback.
// Unconnected operations are visible but cannot dispatch a financial action.
export function frtReferenceActions(row,role,detailBusy=false){
 const hasId=typeof row.requestId==='string'&&row.requestId.length>0;
 const editable=canEditFRTRequest(row,role);
 const item=(label,icon,action='',props={})=>({label,icon,action,...props});
 const unavailable='Attachment metadata unavailable — refresh to retry';
 const knownCount=Number.isSafeInteger(row.attachmentCount)&&row.attachmentCount>=0;
 return {
  quick:[
   item('Discussion','message-square','frt-ui-dialog',{tone:'blue',section:'discussion',disabled:!hasId,ariaLabel:'Discussion for '+row.title}),
   item('Upload attachments','upload',knownCount?'frt-ui-dialog':'',{tone:'green',section:knownCount?'attachment-upload':undefined,disabled:!hasId||!knownCount,title:knownCount?'Upload supporting files':unavailable}),
   ...(knownCount&&row.attachmentCount>0?[item('View Attachments','paperclip','frt-ui-dialog',{tone:'blue',section:'attachments',disabled:!hasId,ariaLabel:'View '+row.attachmentCount+' attachments for '+row.title})]:[])
  ],
  menu:[
   item('View Details','eye','frt-finance-detail',{disabled:!hasId||detailBusy}),
   item('View Attachments','file-text',knownCount?'frt-ui-dialog':'',{section:knownCount?'attachments':undefined,disabled:!hasId||!knownCount,title:knownCount?'View registered attachments':'Attachment metadata unavailable'}),
   item('Download All Attachments','download',knownCount&&row.attachmentCount>0?'frt-ui-dialog':'',{tone:'green',section:knownCount&&row.attachmentCount>0?'attachment-download-all':undefined,disabled:!hasId||!knownCount||row.attachmentCount===0,title:'Download registered attachments as ZIP'}),
   item('Editable Disbursement Voucher','download','frt-voucher-open',{disabled:!hasId}),
   item('Repeat This Request','refresh-cw','frt-ui-dialog',{section:'repeat',disabled:!hasId||detailBusy,title:'Review a new request prefilled from this voucher'}),
   item('Edit Request','square-pen','frt-ui-dialog',{section:'edit',disabled:!editable||detailBusy,title:'Edit the selected request in the request wizard'}),
   item('Archive Request','archive','frt-archive-review',{tone:'orange',disabled:!hasId||detailBusy||!(row.canArchive===true||role==='GENERAL_MANAGER'),title:'Move to Archive Storage, where it can be recovered'}),
   item('Delete Request','trash-2','frt-request-delete',{tone:'red',disabled:!hasId||detailBusy||!canDeleteFRTRequest(row),title:frtDeleteHint(row)})
  ]
 };
}


/** Scope row actions to the owning company in the signed register, not the view selector. */
export function resolveFRTRequestActionScope(report,requestId){
 if(report?.status!=='PASS'||!requestId)return null;
 const register=['PASS','PARTIAL'].includes(report.register?.status)?report.register.requests:[];
 const own=report.requests||[];
 const row=register.find(item=>item.requestId===requestId)||
  own.find(item=>item.requestId===requestId);
 if(!row)return null;
 const companyCode=row.companyCode||report.companyCode;
 if(!report.companies?.some(company=>company.code===companyCode))return null;
 const requests=companyCode===report.companyCode?
  [...new Set([requestId,...own.map(item=>item.requestId)])]:
  register.filter(item=>item.companyCode===companyCode).map(item=>item.requestId);
 return {row,companyCode,listedRequestIds:requests,role:report.role,viewCompanyCode:report.companyCode};
}
