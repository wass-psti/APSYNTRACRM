/** CP-FT3-01 — FuelTrack+ v3 application shell and signed-board dashboard.
 * Read-only until a dedicated fuel operations contract is activated.
 * Never substitute the Monday.com reference screenshot's 271 transactions.
 */
import {renderFuelTrackNewRequest} from './fueltrack-v3-new-request.js?v=cp-ft-new-request-redesign-01-20261126-cp-ft-user-own-refueling-01a3-20261219';
import {WORK_MANAGEMENT_BOARD_IDS} from './workspace-application-ownership.js';
import {FUELTRACK_TABS,fuelTrackHref,normalizeFuelTrackSection} from './fueltrack-v3-application-route.js';
export {FUELTRACK_TABS,FUELTRACK_V3_APPLICATION_ROUTE,fuelTrackHref,normalizeFuelTrackSection} from './fueltrack-v3-application-route.js';
import {renderFuelTrackApprovals,fuelTrackApprovalModel} from './fueltrack-v3-approvals.js?v=cp-ft-ops-01a-m3-01-20261210-cp-ft-monday-parity-02-20261223';
import {renderFuelTrackLightFuels,renderFuelTrackRefuelingDialog,fuelTrackLightFuelsModel} from './fueltrack-v3-lightfuels.js?v=cp-ft-delete-01a-20261217-cp-ft-vis-04-2-5-1-20261219-cp-ft-user-own-refueling-01a3-20261219-cp-ft-required-receipt-01a-cp-ft-monday-parity-02-20261223';
import {renderFuelTrackActivity,fuelTrackActivityModel} from './fueltrack-v3-activity.js?v=cp-ft-activity-ui-01-20261127-cp-ft-vis-04-2-5-1-20261219-cp-ft-user-own-refueling-01a3-20261219-cp-ft-monday-parity-02-20261223';
import {renderFuelTrackSignedDashboardRich,renderFuelTrackSignedRequestsRich,renderFuelTrackSignedAnalyticsRich,fuelTrackSignedAnalyticsModel,modelFuelTrackSignedRequests} from './fueltrack-v3-signed-views.js?v=cp-ft-all-requests-redesign-02-20261126-cp-crm-unified-visibility-vis01-20261213-cp-ft-vis-04-2-5-1-20261219-cp-ft-user-own-refueling-01a3-20261219-cp-ft-monday-parity-02-20261223';
import {fuelTrackAnalyticsModel} from './fueltrack-v3-analytics.js';
import {verifyFuelTrackBackendSnapshot,projectFuelTrackApprovals,projectFuelTrackLightFuels,renderFuelTrackSignedDashboard,renderFuelTrackSignedRequests,renderFuelTrackSignedAnalytics} from './fueltrack-v3-backend-projections.js?v=cp-crm-unified-visibility-vis01-20261213-cp-ft-vis-04-2-5-1-20261219-cp-ft-user-own-refueling-01a3-20261219-cp-ft-monday-parity-02-20261223';
export const FUELTRACK_V3_ID=WORK_MANAGEMENT_BOARD_IDS.fueltrack;
const MARKER='[APSYNTRA:MODULE:fueltrack:v1]';
const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
const fmt=new Intl.NumberFormat('en-PH',{maximumFractionDigits:2});
const escapeName=v=>h(String(v||'').trim().slice(0,240));
export function isFuelTrackV3ApplicationBoard(board){
 return board?.id===FUELTRACK_V3_ID&&board?.name==='FuelTrack+ v3'&&
  typeof board?.workspace_id==='string'&&
  String(board.description||'').startsWith(MARKER)&&board.status==='active';
}
export function findFuelTrackV3Board(boards){
 return Array.isArray(boards)?boards.find(board=>board?.id===FUELTRACK_V3_ID&&
  board?.name==='FuelTrack+ v3'&&board.status!=='trashed')||null:null;
}
function numericValue(value){
 const raw=value&&typeof value==='object'&&!Array.isArray(value)?
  value.value??value.number??value.text??null:value;
 if(typeof raw==='number')return Number.isFinite(raw)&&raw>=0?raw:null;
 if(typeof raw!=='string'||!raw.trim()||!/^\d+(?:\.\d+)?$/.test(raw.trim()))return null;
 const n=Number(raw);
 return Number.isFinite(n)?n:null;
}
function extractDate(value){
 const raw=value&&typeof value==='object'&&!Array.isArray(value)?
  value.value??value.date??value.text:value;
 if(typeof raw!=='string'||!/^\d{4}-\d{2}-\d{2}/.test(raw))return null;
 const d=new Date(raw);
 return Number.isFinite(d.getTime())?d:null;
}
const DATE_FORMAT=new Intl.DateTimeFormat('en-PH',{month:'short',day:'numeric',year:'numeric'});
function countStatus(status){
 const s=String(status||'').toLowerCase().replace(/[\s_-]+/g,' ').trim();
 if(['done','completed'].includes(s))return 'done';
 if(s==='approved')return 'approved';
 if(['pending','waiting','working','in progress','todo','planned'].includes(s))return 'pending';
 if(s==='rejected')return 'rejected';
 return 'other';
}
export function fuelTrackDashboardModel(detail){
 if(!isFuelTrackV3ApplicationBoard(detail?.board))return null;
 const boardId=detail.board.id;
 const items=Array.isArray(detail.items)?
  detail.items.filter(item=>item?.board_id===boardId&&!item.archived_at&&item.id):[];
 const liveIds=new Set(items.map(item=>item.id));
 const columns=Array.isArray(detail.columns)?detail.columns:[];
 const quantities=columns.filter(c=>c?.name==='Quantity Liters'&&
  c.system_key==null&&c.visible!==false&&c.data_type==='number');
 const dates=columns.filter(c=>c?.name==='Event Date'&&c.data_type==='date'&&
  c.system_key==null&&c.visible!==false);
 const quantityId=quantities.length===1?quantities[0].id:null;
 const dateId=dates.length===1?dates[0].id:null;
 const values=new Map();
 for(const v of (Array.isArray(detail.values)?detail.values:[])){
  if(!liveIds.has(v?.item_id))continue;
  if(v.column_id!==quantityId&&v.column_id!==dateId)continue;
  values.set(v.item_id+':'+v.column_id,v.value);
 }
 let volume=0,measured=0;
 const status={done:0,approved:0,pending:0,rejected:0,other:0};
 const recent=[];
 for(const item of items){
  status[countStatus(item.status)]++;
  if(quantityId&&values.has(item.id+':'+quantityId)){
   const amount=numericValue(values.get(item.id+':'+quantityId));
   if(amount!==null){volume+=amount;measured++;}
  }
  const date=dateId?extractDate(values.get(item.id+':'+dateId)):null;
  const created=extractDate(item.created_at);
  recent.push({
   id:item.id,title:String(item.title||'Untitled request'),status:String(item.status||'Unspecified'),
   category:countStatus(item.status),
   date:date?DATE_FORMAT.format(date):'—',
   timestamp:date?.getTime()??created?.getTime()??0
  });
 }
 recent.sort((a,b)=>b.timestamp-a.timestamp||a.id.localeCompare(b.id));
 return Object.freeze({
  count:items.length,status,
  volume:quantityId&&(items.length===0||measured===items.length)?volume:null,
  volumeMeasured:measured,
  dateAvailable:!!dateId,
  recent:recent.slice(0,30),
  source:'Current authorized FuelTrack+ v3 Board items only'
 });
}
function statCard(title,value,caption,tone,icon){
 return '<article class="ft3-metric ft3-tone-'+tone+'"><div class="ft3-metric-label">'+
  '<span>'+h(title)+'</span><span aria-hidden="true" class="ft3-metric-icon">'+icon+'</span></div>'+
  '<strong>'+h(value)+'</strong><p>'+h(caption)+'</p></article>';
}
function panel(title,description,content,extra=''){
 return '<section class="ft3-panel"><header class="ft3-panel-head"><div><h3>'+
  h(title)+'</h3><p>'+h(description)+'</p></div>'+extra+'</header>'+content+'</section>';
}
function statusPanel(model){
 const order=[['done','Done'],['approved','Approved'],['pending','Pending'],
  ['rejected','Rejected'],['other','Other']];
 const nonzero=order.filter(([k])=>model.status[k]>0);
 const scale=model.count||1;
 let offset=0;
 const segments=nonzero.map(([k])=>{
  const width=1000*model.status[k]/scale,x=offset;
  offset+=width;
  return '<rect class="ft3-status-segment ft3-status-'+k+
   '" x="'+x.toFixed(3)+'" y="0" width="'+width.toFixed(3)+
   '" height="12"><title>'+h(k)+': '+model.status[k]+'</title></rect>';
 }).join('');
 return panel('Status Overview','Statuses from authorized board records',
  '<svg class="ft3-status-track" role="img" aria-label="Status distribution" '+
  'viewBox="0 0 1000 12" preserveAspectRatio="none">'+
  '<rect x="0" y="0" width="1000" height="12" rx="6" fill="#e1ecee"></rect>'+
  segments+'</svg><div class="ft3-status-list">'+order.map(([k,label])=>
  '<div class="ft3-status-row"><span class="ft3-dot ft3-dot-'+k+
   '"></span><span>'+label+'</span><strong>'+model.status[k]+
   '</strong><small>'+(model.count?Math.round(model.status[k]*100/model.count):0)+'%</small></div>').join('')+
  '</div>');
}
function recentPanel(model){
 return panel('Recent Transactions','Latest 30 records from this board — read-only',
  model.recent.length?
   '<div class="ft3-recent-scroll"><table class="ft3-recent-table"><thead><tr><th scope="col">Request</th>'+
   '<th scope="col">Status</th><th scope="col">Event date</th></tr></thead><tbody>'+
   model.recent.map(row=>'<tr><td><span class="ft3-request-title">'+escapeName(row.title)+
    '</span></td><td><span class="ft3-status-pill ft3-status-'+row.category+'">'+
    h(row.status)+'</span></td><td>'+h(row.date)+'</td></tr>').join('')+
   '</tbody></table></div>':
   '<div class="ft3-empty"><strong>No transactions on this board yet</strong>'+
   '<p>Authorized fuel requests will appear here after the backend is integrated and records exist.</p></div>',
  '<a class="ft3-text-link" href="'+fuelTrackHref('requests')+'">All requests</a>');
}
function dashboard(model){
 return '<div class="ft3-dashboard"><header class="ft3-dashboard-head"><div>'+
  '<span class="ft3-eyebrow">FUEL OPERATIONS / OVERVIEW</span>'+
  '<h2>Dashboard</h2><p>'+h(model.source)+'</p></div>'+
  '<div class="ft3-dashboard-actions"><a href="'+fuelTrackHref('requests')+
  '" class="ft3-soft-action">View requests</a><button type="button" class="ft3-soft-action" data-action="refresh-board">↻ Refresh</button></div></header>'+
  '<p class="ft3-info" role="note">Reference screenshots show another system with historical fuel data. '+
  'Only live authorized APSYNTRA CRM board records are counted here. Cost and vehicle rankings require separate verified domain data.</p>'+
  '<div class="ft3-metric-grid">'+
   statCard('Total spent','—','Financial ledger not connected','teal','₱')+
   statCard('Fuel volume',model.volume===null?'—':fmt.format(model.volume)+' L',
    model.volume===null?'Incomplete or unavailable quantity data':'Quantity Liters from board items','coral','◈')+
   statCard('Requests',fmt.format(model.count),'Current board records','blue','↗')+
   statCard('Avg / vehicle','—','Vehicle and cost data not connected','gold','▤')+
  '</div><div class="ft3-dashboard-grid">'+
   panel('Top Vehicles','Cost, volume and trips rankings',
    '<div class="ft3-empty"><strong>Vehicle rankings unavailable</strong>'+
    '<p>The current board has no verified vehicle-cost contract. No sample rankings are shown.</p></div>')+
   statusPanel(model)+'</div>'+recentPanel(model)+'</div>';
}
function placeholder(section){
 const labels={
  analytics:['Analytics','Trend and historical analyses need verified fuel records and domain aggregation.'],
  requests:['All Requests','Fuel request search, details and full history will be connected after the request domain contract is verified.'],
  'new-request':['New Fuel Request','Request submission is not enabled. No draft or record is created from this screen.'],
  approvals:['Approvals','Signed approval permissions and workflow decisions are not enabled in this frontend milestone.'],
  lightfuels:['LightFuels','LightFuels workflows require their authorized backend integration.'],
  activity:['Activity','The fuel-specific event timeline is not yet integrated.']
 };
 const [title,description]=labels[section]||labels.analytics;
 return '<section class="ft3-placeholder"><span class="ft3-eyebrow">NEXT FRONTEND MILESTONE</span>'+
  '<h2>'+h(title)+'</h2><p>'+h(description)+'</p>'+
  '<a href="'+fuelTrackHref('dashboard')+'" class="ft3-soft-action">Return to Dashboard</a></section>';
}
function renderFuelTrackV3ApplicationMarkup(screen){
 if(!screen.available)return screen.contentHtml;
 const navigation=screen.tabs.map(tab=>'<a class="ft3-app-tab'+
  (tab.active?' is-active':'')+'" href="'+h(tab.href)+'"'+
  (tab.active?' aria-current="page"':'')+'><span aria-hidden="true">'+tab.icon+'</span>'+
  h(tab.label)+'</a>').join('');
 const preflight=screen.preflightBusy?
  '<span role="status">Checking signed RPC access…</span>':
  screen.preflight?.status==='READ_ONLY_PREFLIGHT_PASS'?
   '<span role="status">Signed read checks passed · '+h(screen.preflight.role)+
   ' · '+h(Array.isArray(screen.preflight.checks)?screen.preflight.checks.join(', '):'')+'</span>':
  screen.preflight?.status==='PREFLIGHT_BLOCKED'?
   '<span role="alert">Signed read checks blocked: '+h(screen.preflight.message)+'</span>':'';
 return '<section class="ft3-app" aria-label="FuelTrack+ v3 application">'+
  '<header class="ft3-app-header"><div class="ft3-app-brand">'+
  '<span class="ft3-app-logo" aria-hidden="true">◈</span>'+
  '<div><strong>FuelTrack+</strong><small>Fuel Control · APSYNTRA CRM</small></div></div>'+
  '<div class="ft3-app-identity"><span>'+h(screen.actorName)+'</span>'+
  '<span class="ft3-app-mode" role="status">'+h(screen.modeLabel)+'</span></div></header>'+
  '<div class="ft3-preflight"><button type="button" data-action="ft3-signed-preflight"'+
  (screen.preflightBusy||screen.backendBusy?' disabled':'')+
  '>Verify signed FuelTrack access (read-only)</button>'+preflight+'</div>'+
  '<nav class="ft3-app-tabs" aria-label="FuelTrack application sections">'+navigation+'</nav>'+
  '<div class="ft3-app-body">'+screen.contentHtml+'</div></section>';
}

export function fuelTrackV3ApplicationView({
 detail,section='dashboard',actorName='Member',analyticsRenderer=null,
 analyticsView='fuel-price',analyticsRange='all',analyticsMetric='both',
 requestsRenderer=null,requestsFilters=null,activity=null,backend=null,
 onDeleteSelectionChange=null
}={}){
 const model=fuelTrackDashboardModel(detail);
 const view=normalizeFuelTrackSection(section);
 if(!model){
  const contentHtml='<section class="ft3-unavailable" role="alert">'+
   'FuelTrack+ v3 dashboard is unavailable for this board or session.</section>';
  return Object.freeze({
   available:false,section:view,actorName:String(actorName||'Member'),
   modeLabel:'FuelTrack+ unavailable',backendBusy:false,
   preflightBusy:false,preflight:null,tabs:[],contentHtml,
   dashboardModel:null,signedSnapshot:null,boardAnalyticsModel:null,signedAnalyticsModel:null,
   analyticsView,analyticsRange,analyticsMetric,backendError:'',
   fallbackHtml:contentHtml
  });
 }
 const signed=verifyFuelTrackBackendSnapshot(backend?.snapshot,detail.board.id,detail.board.workspace_id);
 const approvals=signed?projectFuelTrackApprovals(signed):null;
 const light=signed?projectFuelTrackLightFuels(signed):null;
 const modeLabel=signed?'Verified signed FuelTrack operations · '+signed.role:
  backend?.busy?'Checking signed FuelTrack access…':
  backend?.error?'Signed FuelTrack service unavailable':
  'Board-only fallback · FuelTrack transaction access unverified';
 const pageHtml=(view==='dashboard'&&signed?renderFuelTrackSignedDashboardRich(signed):view==='dashboard'?dashboard(model):view==='analytics'&&signed?renderFuelTrackSignedAnalyticsRich(signed,backend?.analytics,{view:analyticsView,range:analyticsRange,metric:analyticsMetric}):view==='analytics'&&typeof analyticsRenderer==='function'?analyticsRenderer({detail,view:analyticsView,range:analyticsRange,metric:analyticsMetric}):view==='requests'&&signed?renderFuelTrackSignedRequestsRich(signed,requestsFilters):view==='requests'&&typeof requestsRenderer==='function'?requestsRenderer({detail,filters:requestsFilters}):view==='new-request'?renderFuelTrackNewRequest({enabled:!!signed,busy:backend?.busy===true,message:backend?.message||'',receiptHref:signed&&['Admin','User'].includes(signed.role)?fuelTrackHref('lightfuels'):null}):view==='approvals'?renderFuelTrackApprovals({snapshot:approvals,boardId:detail.board.id,workspaceId:detail.board.workspace_id,actionEnabled:!!approvals&&signed?.role==='Admin'&&!backend?.busy,busy:backend?.busy===true}):view==='lightfuels'?renderFuelTrackLightFuels({snapshot:light,boardId:detail.board.id,workspaceId:detail.board.workspace_id,actionEnabled:!!light&&signed&&['Admin','User'].includes(signed.role)&&!backend?.busy,receiptLink:backend?.receiptLink||null}):view==='activity'?renderFuelTrackActivity(activity||{}):placeholder(view))+
  (view==='lightfuels'&&signed&&['Admin','User'].includes(signed.role)?renderFuelTrackRefuelingDialog({snapshot:light,boardId:detail.board.id,workspaceId:detail.board.workspace_id,dialog:backend?.refuelingDialog,busy:backend?.busy===true}):'');
 const contentHtml=(backend?.error?'<p class="ft3-new-boundary" role="alert">'+h(backend.error)+'</p>':'')+pageHtml;
 const tabs=FUELTRACK_TABS.map(tab=>({
  ...tab,href:fuelTrackHref(tab.key),active:view===tab.key
 }));
 const boardAnalyticsModel=view==='analytics'&&!signed?
  fuelTrackAnalyticsModel(detail,{range:analyticsRange}):null;
 const signedAnalyticsModel=view==='analytics'&&signed?
  fuelTrackSignedAnalyticsModel(signed,backend?.analytics,{
   view:analyticsView,range:analyticsRange,metric:analyticsMetric
  }):null;
 const signedRequestsModel=view==='requests'&&signed?
  modelFuelTrackSignedRequests(signed,requestsFilters):null;
 const newRequestModel=view==='new-request'?{
  enabled:!!signed,busy:backend?.busy===true,message:backend?.message||'',
  receiptHref:signed&&['Admin','User'].includes(signed.role)?fuelTrackHref('lightfuels'):null
 }:null;
 const approvalsModel=view==='approvals'||view==='lightfuels'?fuelTrackApprovalModel({snapshot:approvals,boardId:detail.board.id,workspaceId:detail.board.workspace_id}):null;
 const lightFuelsModel=view==='lightfuels'?fuelTrackLightFuelsModel({snapshot:light,boardId:detail.board.id,workspaceId:detail.board.workspace_id}):null;
 const activityModel=view==='activity'?fuelTrackActivityModel({snapshot:activity?.snapshot,boardId:activity?.boardId,workspaceId:activity?.workspaceId,filters:activity?.filters}):null;
 const approvalActionsEnabled=!!approvalsModel&&signed?.role==='Admin'&&!backend?.busy;
 const lightFuelsActionsEnabled=!!lightFuelsModel&&signed&&['Admin','User'].includes(signed.role)&&!backend?.busy;
 const lightFuelsDeleteEnabled=!!lightFuelsModel&&signed?.role==='Admin'&&!backend?.busy;
 const screen={
  available:true,section:view,actorName:String(actorName||'Member'),modeLabel,
  backendBusy:backend?.busy===true,
  preflightBusy:backend?.preflightBusy===true,preflight:backend?.preflight||null,
  tabs,contentHtml,
  dashboardModel:model,signedSnapshot:signed,boardAnalyticsModel,signedAnalyticsModel,
  signedRequestsModel,newRequestModel,
  approvalsModel,approvalActionsEnabled,lightFuelsModel,lightFuelsActionsEnabled,lightFuelsDeleteEnabled,
  receiptLink:backend?.receiptLink||null,refuelingDialog:backend?.refuelingDialog||null,
  deleteSelectedIds:signed?.role==='Admin'&&Array.isArray(backend?.deleteSelectedIds)?backend.deleteSelectedIds:[],
  deleteConfirm:signed?.role==='Admin'?backend?.deleteConfirm||null:null,
  deleteCleanupPaths:signed?.role==='Admin'&&Array.isArray(backend?.deleteCleanupPaths)?backend.deleteCleanupPaths:[],
  onDeleteSelectionChange:typeof onDeleteSelectionChange==='function'?onDeleteSelectionChange:null,
  activityModel,activityBusy:activity?.busy===true,
  activityError:typeof activity?.error==='string'?activity.error:'',
  analyticsView,analyticsRange,analyticsMetric,
  backendError:typeof backend?.error==='string'?backend.error:''
 };
 return Object.freeze({...screen,fallbackHtml:renderFuelTrackV3ApplicationMarkup(screen)});
}

export function renderFuelTrackV3Application(options={}){
 return fuelTrackV3ApplicationView(options).fallbackHtml;
}
