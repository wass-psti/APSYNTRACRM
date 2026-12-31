import {loadFRTLiquidationFollowup} from './frt-liquidation-followup.js';
/** CP-FRT-SEC12 / EXEC-02: signed FRT board projection. READ ONLY.
 * Uses existing Supabase RPCs and the existing FRT domain session/role guard.
 * Register rows carry the request amount and requestor name, which every Fund Tracker
 * member may see (product decision 2026-12-17). Banking data and raw rows stay excluded.
 */
import {projectFRTICSnapshot} from './frt-intercompany-client.js';
import {projectFRTControls,readFRTOpex,readFRTRegisterRows} from './frt-request-controls.js';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const roles=new Set(['GENERAL_MANAGER','FINANCE_MANAGER','FINANCE_APPROVER','REQUESTOR']);
const companyPattern=/^[A-Za-z0-9_-]{1,32}$/;
const maxName=120;
const approvalStages=new Set(['pending_finance_approval','pending_gm_approval','approved_for_release','released','closed','blocked','rejected','unknown']);
const approvalProjection=item=>item.approval_stage===undefined?{}:{approvalStage:approvalStages.has(item.approval_stage)?item.approval_stage:'unknown'};
const liquidationStates=new Set(['NOT_SUBMITTED','SUBMITTED','UNDER_REVIEW','APPROVED','RETURNED']);
const liquidationProjection=item=>liquidationStates.has(item.liquidation_status)?{liquidationStatus:item.liquidation_status}:{};
const validCount=n=>Number.isSafeInteger(n)&&n>=0;
export function projectFRTAging(raw,companyCode){
 const keys=['pending_total','awaiting_bank_execution','on_track','due_soon','overdue','completed'];
 if(!raw||raw.company_code!==companyCode||
  raw.source!=='STAFF_RECORDED_BANK_EVIDENCE'||raw.deadline_hours!==72||
  keys.some(k=>!validCount(raw[k]))||
  raw.awaiting_bank_execution+raw.on_track+raw.due_soon+raw.overdue!==raw.pending_total)
  return null;
 return Object.fromEntries(keys.map(k=>[k,raw[k]]));
}
const denied=(reason)=>({status:'BLOCKED',reason,companies:[],requests:[],
 summary:null,analytics:null,analyticsStatus:'UNAVAILABLE',aging:null,agingStatus:'UNAVAILABLE',icSnapshot:null,icStatus:'UNAVAILABLE',role:'UNVERIFIED',companyCode:null,writesAttempted:0});
const short=(value,length)=>typeof value==='string'&&value.length<=length?value:null;
const validDate=v=>v===null||(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v));
const validMoney=v=>typeof v==='string'&&/^\d{1,30}(?:\.\d{1,2})?$/.test(v);
function projectFinancialAnalytics(raw,companyCode){
 if(!raw||raw.company_code!==companyCode||!validMoney(raw.requested_total)||
    !validMoney(raw.spent_total)||!Array.isArray(raw.top_categories)||
    raw.top_categories.length>5||!Array.isArray(raw.monthly_trend)||
    raw.monthly_trend.length!==6)return null;
 const categories=[],seen=new Set();
 for(const item of raw.top_categories){
  if(!item||typeof item.category!=='string'||!item.category.trim()||
     item.category.length>180||!validMoney(item.requested_amount)||
     seen.has(item.category))return null;
  seen.add(item.category);
  categories.push({category:item.category,requestedAmount:item.requested_amount});
 }
 const monthlyTrend=[];let previousMonth=-1;
 for(const item of raw.monthly_trend){
  if(!item||typeof item.month!=='string'||!(/^\d{4}-(0[1-9]|1[0-2])$/).test(item.month)||
     !validMoney(item.requested_amount)||!validMoney(item.spent_amount))return null;
  const [year,month]=item.month.split('-').map(Number);
  const monthIndex=year*12+month-1;
  if(previousMonth!==-1&&monthIndex!==previousMonth+1)return null;
  previousMonth=monthIndex;
  monthlyTrend.push({month:item.month,requestedAmount:item.requested_amount,
   spentAmount:item.spent_amount});
 }
 return {companyCode,requestedTotal:raw.requested_total,spentTotal:raw.spent_total,
  topCategories:categories,monthlyTrend};
}

/** Read-only cross-company FRT search through the existing restricted safe-list RPC.
 * Uses only the restricted safe-list projection; never returns amounts, banking or requester data.
 */
export async function loadFRTCompanyRequests({api,workspaceId,companyCode,search='',pageSize=100}={}){
 if(!api||!uuid.test(workspaceId||'')||!companyPattern.test(companyCode||'')||
    !Number.isSafeInteger(pageSize)||pageSize<1||pageSize>100)
  throw new TypeError('Invalid FRT company page request');
 const query=typeof search==='string'?search.trim().slice(0,120):'';
 const rows=[],seen=new Set();let cursor=null,totalCount=null,pageCount=0,complete=true;
 while(true){
  pageCount++;
  let response;
  try{
   response=await api.rpc('frt_board_list_page_safe',{
    p_workspace_id:workspaceId,p_company:companyCode,p_search:query,
    p_after_created_at:cursor?.createdAt??null,p_after_id:cursor?.id??null,p_limit:pageSize
   });
  }catch(error){
   if(error?.code!=='PGRST202'&&error?.message!=='Unexpected RPC frt_board_list_page_safe')throw error;
   const legacy=await api.rpc('frt_board_list_safe',{
    p_workspace_id:workspaceId,p_company:companyCode,p_search:query
   });
   if(!Array.isArray(legacy)||legacy.length>100)throw new Error('FRT legacy safe-list response invalid');
   const legacyIds=new Set();
   for(const row of legacy){const id=String(row?.id||'').toLowerCase();if(!uuid.test(id)||legacyIds.has(id))throw new Error('FRT legacy safe-list contains an invalid or repeated request');legacyIds.add(id);}
   return {rows:legacy,totalCount:null,complete:false,pageCount:1,hasMore:legacy.length===100};
  }
  if(!response||!Array.isArray(response.rows)||response.rows.length>pageSize||
     !Number.isSafeInteger(response.totalCount)||response.totalCount<0||
     typeof response.hasMore!=='boolean')
   throw new Error('FRT cursor page response invalid');
  if(totalCount===null)totalCount=response.totalCount;
  else if(response.totalCount!==totalCount)throw new Error('FRT register changed while pages were loading; refresh to retry');
  if(response.hasMore&&response.rows.length!==pageSize)throw new Error('FRT cursor page is incomplete before its continuation');
  for(const row of response.rows){
   const id=String(row?.id||'').toLowerCase();
   if(!uuid.test(id)||seen.has(id))throw new Error('FRT cursor page contains an invalid or repeated request');
   seen.add(id);rows.push(row);
  }
  if(response.hasMore){
   const next=response.nextCursor;
   const lastRow=response.rows.at(-1);
   if(!next||!uuid.test(next.id||'')||typeof next.createdAt!=='string'||
      !Number.isFinite(Date.parse(next.createdAt))||!lastRow||
      String(lastRow.id).toLowerCase()!==next.id.toLowerCase()||
      !lastRow.created_at||new Date(lastRow.created_at).toISOString()!==new Date(next.createdAt).toISOString())
    throw new Error('FRT cursor continuation is invalid');
   if(cursor&&cursor.createdAt===next.createdAt&&cursor.id.toLowerCase()===next.id.toLowerCase())
    throw new Error('FRT cursor did not advance');
   cursor={createdAt:next.createdAt,id:next.id};
  }else{
   if(response.nextCursor!==null&&response.nextCursor!==undefined)
    throw new Error('FRT final page unexpectedly returned a cursor');
   break;
  }
 }
 if(rows.length!==totalCount)throw new Error('FRT paginated rows do not reconcile to the authoritative count');
 return {rows,totalCount,complete,pageCount,hasMore:false};
}


export async function searchFRTRequestsReadOnly({auth,api,query,limit=20}={}){
 const q=typeof query==='string'?query.trim().slice(0,120):'';
 if(q.length<2)return [];
 if(!auth||!api||!Number.isSafeInteger(limit)||limit<1||limit>20)
  throw new TypeError('Invalid FRT native search request');
 const user=await auth.getVerifiedUser();
 const context=await api.context();
 if(!uuid.test(user?.id||'')||auth.userId!==user.id||
    context?.user_id!==user.id||!uuid.test(context?.workspace_id||'')||
    context?.profile?.status!=='active')throw new Error('FRT signed context unavailable');
 const bootstrap=await api.rpc('frt_bootstrap',{p_workspace_id:context.workspace_id});
 const membership=bootstrap?.membership;
 if(membership?.user_id!==user.id||membership?.workspace_id!==context.workspace_id||
    membership?.enabled!==true||membership?.status!=='active'||!roles.has(membership?.role)||
    !Array.isArray(bootstrap?.companies)||bootstrap.companies.length>100)
  throw new Error('FRT signed membership unavailable');
 const companies=[],seen=new Set();
 for(const company of bootstrap.companies){
  if(!companyPattern.test(company?.code||'')||!short(company?.name,maxName)||seen.has(company.code))
   throw new Error('FRT company contract invalid');
  seen.add(company.code);companies.push(company.code);
 }
 const pages=await Promise.all(companies.map(companyCode=>
  loadFRTCompanyRequests({api,workspaceId:context.workspace_id,companyCode,search:q})));
 if(pages.some(page=>!page.complete))throw new Error('FRT native search cannot certify a legacy-limited result');
 const rows=[];
 for(let i=0;i<pages.length;i++){
  for(const row of pages[i].rows){
   if(!uuid.test(row?.id||'')||row?.workspace_id!==context.workspace_id||
      row?.company_code!==companies[i]||!short(row?.title,250)||
      !short(row?.status,70)||!validDate(row?.date_needed)||
      !short(row?.voucher_no,100)&&row?.voucher_no!==null||
      !['NOT_FILED','FILED'].includes(row?.filing_status))
    throw new Error('FRT safe-list row invalid');
   rows.push({requestId:row.id,companyCode:companies[i],title:row.title,
    voucher:row.voucher_no||'—',status:row.status,dateNeeded:row.date_needed||'—'});
  }
 }
 const again=await auth.getVerifiedUser(),after=await api.context();
 if(again?.id!==user.id||auth.userId!==user.id||after?.user_id!==user.id||
    after?.workspace_id!==context.workspace_id||after?.profile?.status!=='active')
  throw new Error('FRT signed context changed');
 return rows.slice(0,limit);
}

export async function loadFRTFinanceReadOnly({auth,api,companyCode=null,includeIntercompany=false,searchQuery='',includeAllCompanies=false,registerLimit=100,opexRange=null,includeOpex=false,registerFilters=null,scopeOnly=false}={}){
 const result=denied('UNVERIFIED_SIGNED_CONTEXT');
 const search=typeof searchQuery==='string'?searchQuery.trim().slice(0,120):'';
 if(!auth||!api)return denied('SIGNED_AUTH_AND_API_REQUIRED');
 try{
  const user=await auth.getVerifiedUser();
  const context=await api.context();
  if(!uuid.test(user?.id||'')||auth.userId!==user.id||
     context?.user_id!==user.id||!uuid.test(context?.workspace_id||'')||
     context?.profile?.status!=='active')
   return denied('SIGNED_CONTEXT_INVALID');

  // Paused OPEX still verifies signed membership and company scope, using
  // the same bootstrap and final identity checks as a complete financial read.
  const stillCurrent=async()=>{
   const second=await auth.getVerifiedUser();
   const after=await api.context();
   return second?.id===user.id&&auth.userId===user.id&&
    after?.user_id===user.id&&after?.workspace_id===context.workspace_id&&
    after?.profile?.status==='active';
  };
  const bootstrap=await api.rpc('frt_bootstrap',{p_workspace_id:context.workspace_id});
  const membership=bootstrap?.membership;
  if(membership?.user_id!==user.id||
     membership?.workspace_id!==context.workspace_id||
     membership?.enabled!==true||membership?.status!=='active'||
     !roles.has(membership?.role)||!Array.isArray(bootstrap?.companies)||
     bootstrap.companies.length>100)
   return denied('FRT_ROLE_OR_COMPANY_CONTRACT_INVALID');

  const companies=[];
  const seen=new Set();
  for(const c of bootstrap.companies){
   if(!companyPattern.test(c?.code||'')||!short(c?.name,maxName)||
      seen.has(c.code))return denied('FRT_COMPANIES_INVALID');
   seen.add(c.code);
   companies.push({code:c.code,name:c.name});
  }
  if(!companies.length){
   if(scopeOnly===true&&!await stillCurrent())return denied('SIGNED_CONTEXT_CHANGED');
   return {...result,status:'PASS',reason:null,
    role:membership.role,companies,summary:null,companyCode:null};
  }
  const selected=companyCode===null?companies[0].code:companyCode;
  if(!companyPattern.test(selected||'')||!seen.has(selected))
   return denied('UNAUTHORIZED_COMPANY_SELECTION');
  if(scopeOnly===true){
   if(!await stillCurrent())return denied('SIGNED_CONTEXT_CHANGED');
   return {...result,status:'PASS',reason:null,role:membership.role,companies,companyCode:selected};
  }

  const facets=includeAllCompanies&&registerFilters?{...registerFilters,perspectiveCompany:selected}:null;
  const readRows=code=>readFRTRegisterRows({filters:facets,api,workspaceId:context.workspace_id,companyCode:code,search,limit:registerLimit,loadCompany:loadFRTCompanyRequests});
  const [dashboard,ownPage,icRead,agingRead,opexRead,followupRead]=await Promise.all([
   api.rpc('frt_board_dashboard_safe',
    {p_workspace_id:context.workspace_id,p_company:selected}),
   readRows(selected),
   includeIntercompany?
    api.rpc('frt_ic_snapshot',{p_workspace_id:context.workspace_id})
     .then(raw=>({raw,available:true,skipped:false})).catch(()=>({raw:null,available:false,skipped:false})):
    Promise.resolve({raw:null,available:false,skipped:true}),
   api.rpc('frt_liquidation_aging_company',{
    p_workspace_id:context.workspace_id,p_company:selected
   }).then(raw=>({raw,available:true})).catch(()=>({raw:null,available:false})),
   includeOpex?readFRTOpex({api,workspaceId:context.workspace_id,companyCode:selected,role:membership.role,range:opexRange})
    .then(value=>({value,failed:false})).catch(()=>({value:null,failed:true})):Promise.resolve({value:null,failed:false}),
   includeOpex?loadFRTLiquidationFollowup({api,workspaceId:context.workspace_id,companyCode:selected,role:membership.role})
    .catch(()=>({status:'UNAVAILABLE',followup:null})):Promise.resolve({status:'NOT_REQUESTED',followup:null})
  ]);
  const items=ownPage.rows;
  const keys=['total_requests','pending','in_progress','completed','pending_liquidation_count'];
  if(!dashboard||keys.some(k=>!validCount(dashboard[k]))||
     !Array.isArray(items)||items.length>ownPage.limit)
   return denied('FRT_FINANCE_READ_CONTRACT_INVALID');
  // Aggregate fields are additive to the existing safe dashboard RPC.
  // Older deployed projections remain usable while aggregate fields are absent.
  // A failed range read must not leave all-time figures under a custom range.
  const analytics=opexRead.failed?null:opexRead.value?.analytics||projectFinancialAnalytics(dashboard,selected);
  const aging=agingRead.available?projectFRTAging(agingRead.raw,selected):null;
  const agingStatus=aging?'PASS':agingRead.available?'INVALID_CONTRACT':'UNAVAILABLE';
  const icSnapshot=icRead.available?
   projectFRTICSnapshot(icRead.raw,context.workspace_id,companies):null;
  const icStatus=icSnapshot?'PASS':icRead.skipped?'NOT_REQUESTED':icRead.available?'INVALID_CONTRACT':'UNAVAILABLE';
  const analyticsStatus=analytics?'PASS':
   (dashboard.company_code!==undefined||dashboard.requested_total!==undefined||
    dashboard.spent_total!==undefined||dashboard.top_categories!==undefined||
    dashboard.monthly_trend!==undefined)?'INVALID_CONTRACT':'UNAVAILABLE';
  const requests=[];
  for(const item of items){
   if(!uuid.test(item?.id||'')||
      !short(item?.voucher_no,100)&&item?.voucher_no!==null||
      !short(item?.title,250)||!short(item?.status,70)||
      !validDate(item?.date_needed)||!['NOT_FILED','FILED'].includes(item?.filing_status)||
      item?.company_code!==selected)
    return denied('FRT_REQUEST_ROW_CONTRACT_INVALID');
   requests.push({
    requestId:item.id,voucher:item.voucher_no||'—',title:item.title,status:item.status,...approvalProjection(item),...liquidationProjection(item),...projectFRTControls(item),
    dateNeeded:item.date_needed||'—',filingStatus:item.filing_status,
    ...(membership.role==='REQUESTOR'&&item.can_edit_own===true?{canEditOwn:true}:{})
   });
  }
  // The native register is additive: selected-company requests and analytics
  // remain the source for existing financial actions and dashboard consumers.
  let register=null;
  if(includeAllCompanies){
   try{
    const pages=await Promise.all(companies.map(c=>c.code===selected?ownPage:readRows(c.code)));
    const globalRequests=[],requestIds=new Set(),limitedCompanies=[];
    const exactFacets=pages.every(page=>Array.isArray(page.requestors));
    if(pages.some(page=>Array.isArray(page.requestors))&&!exactFacets)throw Error('Inconsistent register filter support');
    let matching=0;
    for(let i=0;i<companies.length;i++){
     const company=companies[i],{rows:page,limit}=pages[i];
     if(!Array.isArray(page)||page.length>limit)throw new Error('Invalid register page');
     matching=pages[i].matching===null||matching===null?null:matching+pages[i].matching;
     if(pages[i].matching===null||pages[i].matching>page.length)limitedCompanies.push(company.code);
     for(const item of page){
      if(!uuid.test(item?.id||'')||item.workspace_id!==context.workspace_id||
         item.company_code!==company.code||requestIds.has(item.id.toLowerCase())||
         (!short(item.voucher_no,100)&&item.voucher_no!==null)||
         !short(item.title,250)||!short(item.status,70)||!validDate(item.date_needed)||
         !['NOT_FILED','FILED'].includes(item.filing_status))
       throw new Error('Invalid register row');
      requestIds.add(item.id.toLowerCase());
      globalRequests.push({requestId:item.id,companyCode:company.code,
       companyName:company.name,voucher:item.voucher_no||'—',title:item.title,
       status:item.status,...approvalProjection(item),...liquidationProjection(item),...projectFRTControls(item),dateNeeded:item.date_needed||'—',filingStatus:item.filing_status,
       ...(membership.role==='REQUESTOR'&&item.can_edit_own===true?{canEditOwn:true}:{})});
     }
    }
    register={status:limitedCompanies.length?'PARTIAL':'PASS',requests:globalRequests,limitedCompanies,matching,
     totalCount:matching,companyCounts:Object.fromEntries(companies.map(({code},i)=>[code,{
      totalCount:pages[i].matching,complete:pages[i].matching===pages[i].rows.length,...(exactFacets?{requestors:pages[i].requestors}:{})}])),
     ...(exactFacets?{exactFacets:true}:{}), canLoadMore:matching!==null&&limitedCompanies.length>0&&ownPage.limit<2000,visibleLimitPerCompany:ownPage.limit};
   }catch{
    register={status:'UNAVAILABLE',requests:[],limitedCompanies:[],totalCount:null,companyCounts:{}};
   }
  }
  if(!await stillCurrent())return denied('SIGNED_CONTEXT_CHANGED');
  return {status:'PASS',reason:null,role:membership.role,companies,companyCode:selected,
   summary:Object.fromEntries(keys.map(k=>[k,dashboard[k]])),requests,
   analytics,analyticsStatus,aging,agingStatus,icSnapshot,icStatus,
   followup:followupRead.followup,followupStatus:followupRead.status,
   totals:ownPage.totals,opex:opexRead.value?{from:opexRead.value.from,to:opexRead.value.to,requestCount:opexRead.value.requestCount,departments:opexRead.value.departments}:null,
   selectedTotalCount:ownPage.matching,paginationStatus:ownPage.matching===items.length?'COMPLETE':ownPage.matching===null?'LEGACY_LIMITED':'PARTIAL',
   totalVisible:items.length,visibleLimit:ownPage.limit,writesAttempted:0,
   ...(includeAllCompanies?{register}:{})};
 }catch(err){
  return denied(err?.status===401?'SIGNED_SESSION_EXPIRED':
   err?.status===403?'FRT_ACCESS_DENIED':
   err?.code==='PGRST202'?'FRT_READONLY_RPC_MISSING':
   'FRT_READONLY_RPC_UNAVAILABLE');
 }
}
