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
 archived=false,registerCompany='',archive=null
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
 const filteredRows=rows.filter(row=>
  inCompany(row)&&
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
  ...(rows.some(row=>row.approvalStage!==undefined)?approvalStageOptions:[]),
  ...statuses.map(status=>[status,status]),
  ...(filter!=='all'&&!allowedGroups.includes(filter)&&!statuses.includes(filter)?[[filter,stageLabels.get(filter)||filter]]:[])
 ];
 const uniqueStatusOptions=[...new Map(statusOptions.map(option=>[option[0],option])).values()];
 const archiveRows=archived&&archive&&Array.isArray(archive.requests)?
  archive.requests.filter(row=>!companyFilter||row.companyCode===companyFilter):[];
 return {summary,unified,registerAvailable,registerComplete,rows,statuses,allowedGroups,filter,filingFilter,
  from,to,filteredRows,pageSize,pageCount,currentPage,shown,selectedCompany,uniqueStatusOptions,
  companyFilter,companies:result.companies||[],archived:archived===true,
  archive:archived?{busy:archive?.busy===true,error:archive?.error||'',loaded:Array.isArray(archive?.requests),requests:archiveRows}:null};
}

export function canEditFRTRequest(row,role){
 return typeof row?.requestId==='string'&&row.requestId.length>0&&
  (['FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER'].includes(role)||
   (role==='REQUESTOR'&&row.canEditOwn===true));
}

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
   item('Archive Request','archive','frt-archive-review',{tone:'orange',disabled:!hasId||role!=='GENERAL_MANAGER'||detailBusy,title:'Review archive eligibility and confirm'}),
   item('Delete Request','trash-2','',{tone:'red',disabled:true,title:'Financial records cannot be deleted using an unverified contract'})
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
