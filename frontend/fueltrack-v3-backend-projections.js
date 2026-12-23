/** Converts only verified signed FuelTrack RPC rows to existing views.
 * No Board-status reconstruction, client-side authorization, or writes.
 */
const validCount=n=>Number.isSafeInteger(Number(n))&&Number(n)>=0;
const allowed=new Set(['submitted','approved','rejected','refueling_done','completed']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const validRow=r=>r&&uuid.test(r.id||'')&&allowed.has(r.state)&&
 ['vehicle','container'].includes(r.kind)&&Number.isSafeInteger(Number(r.revision))&&
 Number(r.revision)>0&&r.details&&typeof r.details==='object'&&!Array.isArray(r.details)&&
 typeof r.requestor_name==='string'&&r.requestor_name.length<=200&&
 typeof r.created_at==='string'&&Number.isFinite(Date.parse(r.created_at))&&
 (r.is_mine===undefined||typeof r.is_mine==='boolean')&&
 (r.summary_only===undefined||typeof r.summary_only==='boolean')&&
 (r.summary_only!==true||Object.keys(r.details).length===0);
const summaryKeys=['total','submitted','approved','rejected','refuelingDone','completed'];
const validSummary=s=>s&&typeof s==='object'&&
 summaryKeys.every(k=>validCount(s[k]));
const validSharedSummaryCounts=s=>s&&typeof s==='object'&&
 Object.keys(s).length===summaryKeys.length&&summaryKeys.every(k=>validCount(s[k]))&&
 Number(s.total)===Number(s.submitted)+Number(s.approved)+Number(s.rejected)+
 Number(s.refuelingDone)+Number(s.completed);
const uniqueRows=rows=>Array.isArray(rows)&&rows.length<=200&&rows.every(validRow)&&
 new Set(rows.map(r=>r.id)).size===rows.length;
const legacySharedRowKeys=['created_at','id','is_mine','kind','requestor_name','revision','state','updated_at'];
const sharedRowKeys=['completed_at','created_at','id','is_mine','kind','reference','requestor_name','revision','state','updated_at'];
// CP-FT-REQUESTOR-AVATAR-01: the same row plus the requestor's account id, used
// only to look up a profile picture. Older shapes stay valid.
const avatarSharedRowKeys=['completed_at','created_at','id','is_mine','kind','reference','refueled_at','refueler_id','refueler_name','requestor_id','requestor_name','revision','state','updated_at'];
const newestFirst=rows=>rows.every((row,index)=>{
 if(index===0)return true;
 const previous=rows[index-1];
 return previous.created_at>row.created_at||
  (previous.created_at===row.created_at&&previous.id.toLowerCase()>row.id.toLowerCase());
});
const validSharedRow=r=>{
 if(!r||typeof r!=='object')return false;
 const keys=Object.keys(r).sort().join('|');
 const legacy=keys===legacySharedRowKeys.join('|');
 const withId=keys===avatarSharedRowKeys.join('|');
 const current=withId||keys===sharedRowKeys.join('|');
 if(withId&&(
   (r.requestor_id!==null&&!uuid.test(String(r.requestor_id)))||
   (r.refueler_id!==null&&!uuid.test(String(r.refueler_id)))||
   (r.refueler_name!==null&&(typeof r.refueler_name!=='string'||!r.refueler_name||r.refueler_name.length>200||r.refueler_name.includes('@')))||
   (r.refueled_at!==null&&(typeof r.refueled_at!=='string'||!Number.isFinite(Date.parse(r.refueled_at))))
  ))return false;
 return (legacy||current)&&uuid.test(r.id||'')&&allowed.has(r.state)&&
  ['vehicle','container'].includes(r.kind)&&Number.isSafeInteger(Number(r.revision))&&
  Number(r.revision)>0&&typeof r.is_mine==='boolean'&&
  typeof r.requestor_name==='string'&&r.requestor_name.length>0&&
  r.requestor_name.length<=200&&!r.requestor_name.includes('@')&&
  typeof r.created_at==='string'&&Number.isFinite(Date.parse(r.created_at))&&
  typeof r.updated_at==='string'&&Number.isFinite(Date.parse(r.updated_at))&&
  (legacy||(
   (r.completed_at===null||(typeof r.completed_at==='string'&&Number.isFinite(Date.parse(r.completed_at))))&&
   typeof r.reference==='string'&&r.reference.length>0&&r.reference.length<=120
  ));
};
const reference=r=>typeof r.reference==='string'&&r.reference.trim()?r.reference.slice(0,120):
  r.summary_only?'Shared summary':r.kind==='vehicle'?
  String(r.details.plate||'').slice(0,100):
  'Container × '+String(Number(r.details.containerCount)||0);
/** The requestor's account id when the signed read supplied one, else null. */
export const requestorIdOf=r=>{
 const id=typeof r?.requestor_id==='string'?r.requestor_id:typeof r?.requested_by==='string'?r.requested_by:null;
 return id&&uuid.test(id)?id.toLowerCase():null;
};
export function verifyFuelTrackSharedSummary(snapshot,boardId,workspaceId){
 if(!snapshot||snapshot.status!=='VERIFIED_SHARED_SUMMARY_READ'||
   snapshot.boardId!==boardId||snapshot.workspaceId!==workspaceId||
   !['Admin','User'].includes(snapshot.role)||!Array.isArray(snapshot.rows)||
   !Array.isArray(snapshot.myRows)||!snapshot.summary||!snapshot.mySummary||
   !validSharedSummaryCounts(snapshot.summary)||!validSharedSummaryCounts(snapshot.mySummary)||
   !Number.isSafeInteger(snapshot.limit)||snapshot.limit<1||snapshot.limit>200||
   snapshot.rows.length!==Math.min(Number(snapshot.summary.total),snapshot.limit)||
   snapshot.myRows.length!==Math.min(Number(snapshot.mySummary.total),snapshot.limit)||
   !snapshot.rows.every(validSharedRow)||!snapshot.myRows.every(r=>validSharedRow(r)&&r.is_mine)||
   !newestFirst(snapshot.rows)||!newestFirst(snapshot.myRows)||
   typeof snapshot.hasMore!=='boolean'||typeof snapshot.hasMoreMine!=='boolean'||
   Number(snapshot.summary.total)<snapshot.rows.length||
   Number(snapshot.mySummary.total)<snapshot.myRows.length||
   Number(snapshot.mySummary.total)>Number(snapshot.summary.total)||
   summaryKeys.some(key=>Number(snapshot.mySummary[key])>Number(snapshot.summary[key]))||
   snapshot.hasMore!==(Number(snapshot.summary.total)>snapshot.limit)||
   snapshot.hasMoreMine!==(Number(snapshot.mySummary.total)>snapshot.limit))return null;
 const rowIds=snapshot.rows.map(r=>r.id);
 const myIds=snapshot.myRows.map(r=>r.id);
 return new Set(rowIds).size===rowIds.length&&new Set(myIds).size===myIds.length?snapshot:null;
}
export function verifyFuelTrackBackendSnapshot(snapshot,boardId,workspaceId){
 if(!snapshot||snapshot.status!=='VERIFIED_READ'||snapshot.boardId!==boardId||
   snapshot.workspaceId!==workspaceId||!['Admin','User'].includes(snapshot.role)||
   !uniqueRows(snapshot.rows)||!validSummary(snapshot.summary))return null;
 if(snapshot.myRows!==undefined&&
   (!uniqueRows(snapshot.myRows)||!snapshot.myRows.every(r=>r.is_mine===true)))return null;
 if(snapshot.mySummary!==undefined&&!validSummary(snapshot.mySummary))return null;
 if(snapshot.personalSummary!==undefined&&
   (!snapshot.personalSummary||typeof snapshot.personalSummary!=='object'))return null;
 if(snapshot.hasMore!==undefined&&typeof snapshot.hasMore!=='boolean')return null;
 if(snapshot.hasMoreMine!==undefined&&typeof snapshot.hasMoreMine!=='boolean')return null;
 return snapshot;
}
/** Merge the safe shared projection with only the details already returned by
 * the existing owner/Admin read. Missing full rows stay summary-only. */
export function mergeFuelTrackSharedSummary(personal,shared){
 if(!personal||personal.status!=='VERIFIED_READ'||
   !['Admin','User'].includes(personal.role)||!Array.isArray(personal.rows)||
   !verifyFuelTrackBackendSnapshot(personal,personal.boardId,personal.workspaceId))return null;
 const verified=verifyFuelTrackSharedSummary(shared,personal.boardId,personal.workspaceId);
 if(!verified||verified.role!==personal.role)return null;
 const fullById=new Map(personal.rows.map(row=>[row.id,row]));
 const mergeRow=summaryRow=>{
  const full=fullById.get(summaryRow.id);
  if(full&&(full.kind!==summaryRow.kind||full.state!==summaryRow.state||
    Number(full.revision)!==Number(summaryRow.revision)||full.created_at!==summaryRow.created_at||
    (full.is_mine!==undefined&&full.is_mine!==summaryRow.is_mine)))return null;
  if(full)return {...full,requestor_name:summaryRow.requestor_name,
   ...(summaryRow.requestor_id!==undefined?{requestor_id:summaryRow.requestor_id,
     refueler_id:summaryRow.refueler_id,refueler_name:summaryRow.refueler_name,
     refueled_at:full.refueled_at??summaryRow.refueled_at}:{}),
   is_mine:summaryRow.is_mine,reference:summaryRow.reference,
   completed_at:full.completed_at??summaryRow.completed_at,
   summary_only:false,updated_at:full.updated_at??summaryRow.updated_at};
  return {...summaryRow,details:{},summary_only:true};
 };
 const rows=verified.rows.map(mergeRow);
 const myRows=verified.myRows.map(mergeRow);
 if(rows.some(row=>!row)||myRows.some(row=>!row))return null;
 const summary={...verified.summary};
 if(personal.role==='Admin'&&personal.summary&&typeof personal.summary==='object'){
  for(const key of ['totalAmount','totalLiters','approvedToday','rejectedToday',
    'decisionsToday','pendingCount','activeQueue','completedToday','overdueCount']){
   if(Object.prototype.hasOwnProperty.call(personal.summary,key))
    summary[key]=personal.summary[key];
  }
 }
 return verifyFuelTrackBackendSnapshot({
  ...personal,
  status:'VERIFIED_READ',
  rows,
  myRows,
  summary,
  mySummary:verified.mySummary,
  personalSummary:personal.summary,
  hasMore:verified.hasMore,
  hasMoreMine:verified.hasMoreMine,
  sharedSummaryStatus:verified.status
 },personal.boardId,personal.workspaceId);
}
export function projectFuelTrackApprovals(snapshot){
 if(!snapshot||snapshot.role!=='Admin')return null;
 const summary=snapshot.summary;
 if(!['approvedToday','rejectedToday','decisionsToday','pendingCount']
     .every(k=>validCount(summary[k])))return null;
 const text=(value,max)=>typeof value==='string'&&value.length<=max?value:null;
 const number=(value,max)=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=max?value:null;
 const pending=snapshot.rows.filter(r=>!r.summary_only&&r.state==='submitted').map(r=>({
  id:r.id,title:(reference(r)+' — '+r.requestor_name).slice(0,240),
  createdAt:r.created_at,revision:Number(r.revision),
  requestorName:text(r.requestor_name,200)||'Unknown requester',
  requestorId:requestorIdOf(r),
  requestType:r.kind,reference:reference(r).slice(0,120),
  purpose:text(r.details.purpose,500),
  vehicleOwner:r.kind==='vehicle'?text(r.details.owner,150):null,
  origin:r.kind==='vehicle'?text(r.details.origin,240):null,
  destination:r.kind==='vehicle'?text(r.details.destination,240):null,
  odometer:r.kind==='vehicle'?number(r.details.odometer,1000000000):null,
  distance:r.kind==='vehicle'?number(r.details.distance,10000000):null,
  containerCount:r.kind==='container'&&Number.isSafeInteger(r.details.containerCount)&&r.details.containerCount>=1&&r.details.containerCount<=10000?r.details.containerCount:null,
  responsiblePerson:r.kind==='container'?text(r.details.responsiblePerson,150):null
 }));
 return {status:'VERIFIED_READ',boardId:snapshot.boardId,workspaceId:snapshot.workspaceId,
  approvedToday:Number(summary.approvedToday),rejectedToday:Number(summary.rejectedToday),
  decisionsToday:Number(summary.decisionsToday),pendingCount:Number(summary.pendingCount),pending};
}
export function projectFuelTrackLightFuels(snapshot){
 if(!snapshot||!['Admin','User'].includes(snapshot.role)||!Array.isArray(snapshot.rows))return null;
 if(snapshot.role==='User'&&snapshot.sharedSummaryStatus!=='VERIFIED_SHARED_SUMMARY_READ')return null;
 const isAdmin=snapshot.role==='Admin';
 const summary=snapshot.summary;
 if(!summary||!validCount(summary.approved)||!validCount(summary.refuelingDone)||!validCount(summary.completed))return null;
 if(isAdmin&&!['activeQueue','completedToday','overdueCount'].every(k=>validCount(summary[k])))return null;
 const visibleRows=isAdmin?snapshot.rows.filter(r=>!r.summary_only):snapshot.rows;
 const queue=visibleRows.filter(r=>['approved','refueling_done'].includes(r.state)).map(r=>({
   id:r.id,requestor:r.requestor_name.slice(0,120),requestorId:requestorIdOf(r),type:r.kind,revision:Number(r.revision),
   actionable:isAdmin||(!r.summary_only&&r.is_mine===true),
   status:r.state==='approved'?'Awaiting Refueling':'Refueling Done',
   reference:reference(r).slice(0,120),createdAt:r.created_at,
   ...(typeof r.details?.purpose==='string'&&r.details.purpose.trim()?{purpose:r.details.purpose.slice(0,500)}:{}),
   // CP-FT-MONDAY-PARITY-02: the route the reference card shows, from the
   // same authorized details; absent for shared-summary rows.
   ...(typeof r.details?.origin==='string'&&r.details.origin.trim()?{origin:r.details.origin.slice(0,240)}:{}),
   ...(typeof r.details?.destination==='string'&&r.details.destination.trim()?{destination:r.details.destination.slice(0,240)}:{}),
   ...(Number.isFinite(Number(r.details?.distance))&&r.details?.distance!==null&&r.details?.distance!==''?{distance:Number(r.details.distance)}:{}),
   ...(Number.isFinite(Number(r.details?.odometer))&&r.details?.odometer!==null&&r.details?.odometer!==''?{odometer:Number(r.details.odometer)}:{})
 }));
 const recent=visibleRows.filter(r=>r.state==='completed').slice(0,100).map(r=>({
   id:r.id,requestor:r.requestor_name.slice(0,120),requestorId:requestorIdOf(r),actionable:isAdmin||(!r.summary_only&&r.is_mine===true),
   reference:reference(r).slice(0,120),completedAt:r.completed_at||r.updated_at
 }));
 return {status:'VERIFIED_READ',boardId:snapshot.boardId,workspaceId:snapshot.workspaceId,
  role:snapshot.role,activeCount:isAdmin?Number(summary.activeQueue):Number(summary.approved)+Number(summary.refuelingDone),
  processedCount:Number(summary.completed),
  completedToday:isAdmin?Number(summary.completedToday):null,
  overdueCount:isAdmin?Number(summary.overdueCount):null,
  queue,recent};
}
const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const php=v=>Number.isFinite(Number(v))&&Number(v)>=0?
 new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(Number(v)):'—';
const metric=(label,value)=>'<article class="ft3-metric"><div class="ft3-metric-label"><span>'+
 h(label)+'</span></div><strong>'+h(value)+'</strong></article>';
const statusLabel={submitted:'Submitted',approved:'Approved',rejected:'Rejected',
 refueling_done:'Refueling Done',completed:'Completed'};
/** Uses the native card/table design and only authoritative transaction records. */
export function renderFuelTrackSignedDashboard(snapshot){
 if(!snapshot)return '<p class="ft3-approval-unavailable">Signed FuelTrack data unavailable.</p>';
 const s=snapshot.summary;
 const finance=snapshot.role==='Admin'?s:(snapshot.personalSummary||{});
 const spendLabel=snapshot.role==='Admin'?'Completed Spending':'My Completed Spending';
 const litersLabel=snapshot.role==='Admin'?'Completed Liters':'My Completed Liters';
 return '<section class="ft3-dashboard"><p class="ft3-new-boundary">Verified FuelTrack operations</p>'+
 '<div class="ft3-metrics">'+metric('Total Requests',s.total)+
 metric('Pending Approvals',s.submitted)+metric('Approved',s.approved)+
 metric('Completed',s.completed)+metric(litersLabel,finance.totalLiters??'—')+
 metric(spendLabel,php(finance.totalAmount))+'</div>'+
 renderFuelTrackSignedRequests(snapshot,true)+'</section>';
}
export function renderFuelTrackSignedRequests(snapshot,compact=false){
 if(!snapshot)return '<p class="ft3-approval-unavailable">Signed requests unavailable.</p>';
 const rows=snapshot.rows;
 return '<section class="ft3-panel ft3-signed-requests"><header class="ft3-panel-head"><div><h3>'+
 (compact?'Recent Fuel Requests':'All Requests')+'</h3><p>'+
 rows.length+' latest authorized records; '+snapshot.summary.total+
 ' total</p></div></header>'+
 (rows.length?'<div class="ft3-recent-scroll"><table class="ft3-recent-table"><thead><tr>'+
 '<th scope="col">Requestor</th><th scope="col">Vehicle / Container</th>'+
 '<th scope="col">Status</th><th scope="col">Submitted</th></tr></thead><tbody>'+
 rows.slice(0,compact?15:200).map(r=>'<tr><td>'+h(r.requestor_name)+'</td><td>'+
 h(reference(r))+'</td><td>'+h(statusLabel[r.state])+'</td><td>'+
 h(r.created_at)+'</td></tr>').join('')+'</tbody></table></div>':
 '<p class="ft3-approval-unavailable">No fuel requests in the authorized records.</p>')+
 (rows.length>=200&&!compact?'<p>Older records require an authorized server pagination cursor.</p>':'')+
 '</section>';
}
export function renderFuelTrackSignedAnalytics(snapshot){
 if(!snapshot||snapshot.status!=='VERIFIED_READ'||!Array.isArray(snapshot.daily))
 return '<p class="ft3-approval-unavailable">Signed analytics unavailable.</p>';
 const rows=snapshot.daily;
 if(rows.length>365||rows.some(r=>!r||typeof r.day!=='string'||
  !validCount(r.transactions)||!Number.isFinite(Number(r.amount))||
  !Number.isFinite(Number(r.liters))))
 return '<p class="ft3-approval-unavailable">Invalid signed analytics response.</p>';
 return '<section class="ft3-panel ft3-signed-analytics"><header class="ft3-panel-head">'+
 '<div><h3>Fuel Analytics</h3><p>Completed refueling transactions · Manila-local calendar</p></div></header>'+
 (rows.length?'<div class="ft3-recent-scroll"><table class="ft3-recent-table"><thead>'+
 '<tr><th scope="col">Date</th><th scope="col">Transactions</th>'+
 '<th scope="col">Liters</th><th scope="col">Amount</th></tr></thead><tbody>'+
 rows.map(r=>'<tr><td>'+h(r.day)+'</td><td>'+h(r.transactions)+'</td><td>'+
 h(r.liters)+'</td><td>'+h(php(r.amount))+'</td></tr>').join('')+
 '</tbody></table></div>':
 '<p class="ft3-approval-unavailable">No completed refueling transactions in this period.</p>')+'</section>';
}
