import {renderCreateTicketForm,renderStationLocation} from './create-ticket-view.js';
import {SOURCE_CREATE_STEPS} from './ticket-create16.js';
import {renderBoardLoading} from '../board/presentation/loading.js';
import {registeredRoleName} from '../registered-role-name.js';
import {select,verifiedUser,signOut,clearSession,insertTicket,listTickets,countTickets,readTicket,readCollection,updateTicket,readAllTicketsForSnapshot,countAllTicketsForSnapshot,updateFuelTransMembership,readTrustedTicketHistory,readFreshFuelTransMembership,findActiveTicketDuplicates,callRoleRpc,readNextTicketNumber} from './supabase-client.js';
import {normalizeRoster01,indexRoleMember01,matchesRoleMember01,renderRoleConfiguration01,renderShiftHandover01,renderHandoverRoleManager28,HANDOVER_ROLES28,HANDOVER_REMOVED_ROLE28,handoverManageable28,normalizeShiftAttendance47,shiftState01,roleLabel01,avatar01} from './roles01.js?v=cp-ft-ui-28-20261225';
import {canTransition,canClaim,canAcceptAssigned,canHandover,canArchive,canOperate,mayReadAdministration,buildChange} from './workflow-domain.js';
import {FUELTRANS_ROLES,MEMBER_STATUSES,validateMembershipChange,usesCentralMembershipAccess,membershipFormAccess,canDelegate,buildDelegation} from './membership-domain.js';
import {listEvidence,uploadEvidence,signedEvidenceUrl} from './storage-client.js';
import {collectReadOnlySnapshot,snapshotSha256} from './export-domain.js';
import {projectTicketTimers,formatDuration} from './timer-domain.js';
import {buildWorkflowQuery} from './queue-domain.js';
import {auditFieldChanges,auditActorLabel} from './history-domain.js';
import {collectReportRows,summarizeReports,canReadReports} from './analytics-domain.js';
import {liveTickets,executiveMetrics,analyticsMetrics,clientMetrics,downtimeMetrics,responseMetrics,parseTechnicianAnalytics,auditFeed,periodRange,inPeriod,renderAnalyticsPage,renderExecutive,renderAnalytics,renderLifecycle,renderClient,renderDowntime,renderTechnicians,renderAudit,renderExport} from './analytics-audit01.js';
import {buildLifecycleExportWorkbook} from './lifecycle-export.js';
import {buildClientSummaryPdfDefinition} from './report-pdf.js';
import {SYSTEM_TYPES,normalizeQueueFilters,buildQueueFiltersQuery} from './queue-filters15.js';
import {validateSourceTicketDraft,buildSourceTicketRecord} from './ticket-create16.js';
import {validateCreateEvidence,uploadCreatedTicketEvidence,creationEvidenceMessage} from './create-evidence18.js';
import {validateBatchStations,stationTicketTitle,runSequentialTicketBatch,batchOutcomeMessage} from './batch-create19.js';
import {reconcileUncertainTicket,validateUncertainReceipt} from './ticket-reconcile21.js';
import {TICKET_DELETION_ROLES,executeSoftDelete,executeRestore} from './ticket-delete23.js';
import {previewTicketId,manilaYear} from './ticket-id39.js?v=cp-ft-ui-27-20261224';
import {lucideMarkup} from '../lucide-icons.js?v=cp-ft-shell-46-20261217';
import {renderLogoFiles27,bindLogoFiles27} from './logo-files27.js?v=cp-ft-ui-27-20261224';
import {callTicketDeletionRpc,callStationRpc,callAnalyticsRpc,readRecentTicketEvents,startSession29,touchSession29} from './supabase-client.js';
import {isRegistryMissing,unavailableRegistry,parseStationRegistry,mergeStationIntoRegistry,missingStationFields,renderStationManager,renderStationList,validateStationHeader,validateAnyDesk,validateDocumentLink,validateDocumentFile,readVariablesForm,validateVariables,STATION_DOCUMENT_MAX_BYTES,WORD_TYPES,documentMime} from './station-manager01.js?v=cp-ft-ui-28-20261225';
import {bulkDelete,recoveryPage} from './ticket-bulk24.js';
import {projectRecovery25,permanentDelete25} from './recovery25.js';
import {REFRESH_OPTIONS25,DEFAULT_REFRESH25,normalizeRefresh25,canAutoRefresh25,refreshLabel25,AUTO_ROUTES25} from './refresh-policy25.js';
import {createDirtyControlTracker} from './refresh-guard.js';
import {canViewClaimed,defaultListFilters,buildListQuery,countQuery,buildActiveBadgeQuery,badgeTone,ticketViewModel,activityTimeline,groupDigits,relativeAge,longDateTime} from './queue-view26.js';
import {stationOptionsFor,findStationOption,stationSelectOptions,registryFallbackNote,stationLocationFor} from './station-select27.js';
import {defaultClaimScope,normalizeClaimScope,claimantDirectory,matchClaimants,claimScopeClause,assigneeSearchClause,applyClaimScope,claimScopeLabel} from './queue-claimed28.js';
import {administration,bindAdministration} from './administration39.js';
import {isActivityViewMissing,projectActivity,legacyAuditRow,activityCounts} from './activity-audit30.js';
import {markViewEnter} from './view-motion32.js';
import {newSessionId,summarizePresence,sessionState,ONLINE_WINDOW_MS,sinceLabel,HEARTBEAT_MS} from './presence29.js';
import {STATUS,CLIENTS,PRIORITIES,pageSize,escapeHTML as h,permitted,clientForMembership,canCreate,canChangeStatus,titleOf,statusOf,priorityOf,friendlyTime,validateTicketForm,createTicketRecord,buildTicketQuery,parseTotal,csvQuote} from './ticket-domain.js';
/** Mounted into the CRM board; all state and timers die with this view. */
export function mountFuelTrans(root,host){
 const nativeDocument=globalThis.document;
 const document=new Proxy(nativeDocument,{get(target,key){
  if(key==='getElementById')return id=>root.querySelector('#'+CSS.escape(id));
  if(key==='querySelector'||key==='querySelectorAll')return root[key].bind(root);
  if(key==='activeElement')return root.getRootNode().activeElement;
  if(key==='body')return root;
  const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value;
 }});
 let disposed=false;
 let routeHash=host.route||'dashboard';
 const location={get hash(){return '#'+routeHash;},set hash(value){
  routeHash=String(value).replace(/^#\/?/,'');
  history.pushState(null,'',host.base+'/'+routeHash);
  queueMicrotask(()=>{if(!disposed)routeChanged();});
 }};
 root.addEventListener('click',event=>{
  if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return;
  const link=event.target.closest('a[href^="#"]');
  if(!link)return;
  event.preventDefault();event.stopPropagation();
  if(link.getAttribute('href')==='#main-content'){document.getElementById('main-content')?.focus();return;}
  const href=link.getAttribute('href');
  location.hash=href.startsWith(host.base+'/')?href.slice(host.base.length+1):href;
 });
const HOST_EMBEDDED=true;
let viewRevision=0; // Ignore out-of-order results after navigation or workspace changes.
let pendingUncertainTicket=null; // Minimal identity-only receipt, never an automatic retry.
let postCreateNotice=null; // Bound to one confirmed ticket; never re-submit on navigation.
let recoveryPage24=0;let recoverySearch24='';
let autoRefreshHandle25=null;
let refreshMs25=(()=>{try{return normalizeRefresh25(localStorage.getItem('fueltrans-auto-refresh-ms-v1')??DEFAULT_REFRESH25)}catch{return DEFAULT_REFRESH25}})();
function scheduleAutoRefresh25(){
 if(autoRefreshHandle25!==null)clearTimeout(autoRefreshHandle25);autoRefreshHandle25=null;
 if(disposed||!state.active||!state.user||refreshMs25===0||!AUTO_REFRESH_ALLOWED25.has(state.route))return;
 autoRefreshHandle25=setTimeout(async()=>{
  autoRefreshHandle25=null;
  const editing=Boolean(document.activeElement?.matches?.('input,textarea,select,[contenteditable=true]')||document.querySelector('.bulk-ticket-id:checked,.recovery-select25:checked')||document.querySelector('#restore-ticket23 input')?.value.trim());
  if(canAutoRefresh25({interval:refreshMs25,route:state.route,busy:state.busy,hidden:document.hidden,online:navigator.onLine,editing,scrolled:window.scrollY>80})){
   await go(state.route,{preserveNotice:true});
  }else scheduleAutoRefresh25();
 },refreshMs25);
}
const AUTO_REFRESH_ALLOWED25=new Set(AUTO_ROUTES25);
let visibleTimerTickets=new Map();
function trackedTime(ticket,field){const id=String(ticket.id);visibleTimerTickets.set(id,ticket);const timer=projectTicketTimers(ticket)[field];return `<span class="timer-value" data-ticket-timer="${h(id)}" data-timer-field="${field}">${h(formatDuration(timer.ms))}</span>`;}
function refreshVisibleTimers(){for(const el of document.querySelectorAll('[data-ticket-timer]')){const t=visibleTimerTickets.get(el.dataset.ticketTimer);if(t){const field=el.dataset.timerField;el.textContent=formatDuration(projectTicketTimers(t)[field]?.ms);}}}
// One display-only heartbeat; no network calls and no mutation of persisted clock values.
const heartbeat=setInterval(()=>{if(!document.hidden&&!disposed)refreshVisibleTimers();},30000);
const dirtyControlTracker=createDirtyControlTracker(root);
const refreshFromHost=()=>{
 if(disposed||!state.active||state.busy)return;
 const focused=root.getRootNode()?.activeElement;
 if(focused?.matches?.('input,textarea,select,[contenteditable="true"]')||
    dirtyControlTracker.hasDirtyControls())return;
 void go(state.route,{preserveNotice:true});
};
root.addEventListener('apsyntra:refresh',refreshFromHost);
let state={user:null,memberships:[],active:null,route:'dashboard',tickets:[],total:0,page:0,filter:'',status:'all',archived:false,clientFilter:'all',priorityFilter:'all',systemFilter:'all',queueFrom:'',queueTo:'',queueSort:'recent',detail:null,stats:null,busy:false,notice:'',workflowPage:0,viewPage:0,workflowScope:'all',issuePage:0,reportTab:'executive',reportWindow:{from:'',to:''},reportClient:'all',stationPage:0,stationClient:'all',stationIdSearch:'',lists:{queue:defaultListFilters(),claimed:defaultListFilters()},queueBadge:null,detailReturn:'tickets'};
const val=(x)=>h(x);const knownRoutes=new Set(['dashboard','tickets','create-ticket','reports','my-claimed','handover','station-history','notifications','admin','users','memberships','sessions','audit','logo-files','disaster-recovery']);
const escAttr=val;const role=()=>state.active?.role;
function say(message){state.notice=message;const alert=document.getElementById('feedback');if(alert){alert.textContent=message;alert.hidden=!message;}}
function pendingTicketReconciliationPanel(){
 if(!pendingUncertainTicket||pendingUncertainTicket.workspaceId!==state.active?.workspace_id||pendingUncertainTicket.userId!==state.user?.id)return '';
 return `<section class="panel" id="uncertain-ticket-recovery"><h2>Uncertain ticket submission</h2><p>One ticket INSERT returned without confirmation. Reconciliation is a read-only lookup using the original ticket ID. Do not resubmit, even if no ticket is visible.</p><button type="button" class="secondary" id="verify-uncertain-ticket">Check original ticket ID (read only)</button><p id="uncertain-ticket-result" role="status" aria-live="polite"></p></section>`;
}
function bindPendingTicketReconciliation(){
 const button=document.getElementById('verify-uncertain-ticket'),output=document.getElementById('uncertain-ticket-result');
 if(!button||!output)return;
 button.onclick=async()=>{
  if(button.disabled||state.busy)return;
  const receipt=pendingUncertainTicket,ws=state.active?.workspace_id,uid=state.user?.id,revision=viewRevision;
  button.disabled=true;output.textContent='Checking the previously attempted ticket ID…';
  try{
   validateUncertainReceipt(receipt);
   const result=await reconcileUncertainTicket({receipt,workspaceId:ws,userId:uid,readMembership:readFreshFuelTransMembership,readTicket});
   if(revision!==viewRevision||ws!==state.active?.workspace_id||uid!==state.user?.id||!output.isConnected)return;
   output.textContent=result.message;
   if(result.status==='confirmed'){
    const link=document.createElement('a');link.href=`#ticket/${encodeURIComponent(result.ticketId)}`;link.textContent=`Open confirmed ticket ${result.displayNumber}`;output.append(' ',link);
    pendingUncertainTicket=null;
   }
  }catch(error){if(output.isConnected)output.textContent=`Read-only check unavailable: ${error.message} Do not resubmit.`;}
  finally{if(button.isConnected)button.disabled=!pendingUncertainTicket;}
 };
}
function pageHeader(title,subtitle=''){
 return `<div class="page-heading"><div><p class="eyebrow">SUPPORT OPERATIONS</p><h1>${h(title)}</h1>${subtitle?`<p class="muted">${h(subtitle)}</p>`:''}</div><button id="refresh" class="secondary" type="button" aria-label="Refresh current FuelTrans view">↻ Refresh</button></div>`;
}
function activeShift(){
 const hour=Number(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
 return hour>=6&&hour<18?'Shift A · 06:00–18:00':'Shift B · 18:00–06:00';
}
function greeting(){
 const hour=Number(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
 return hour<12?'Good morning':hour<18?'Good afternoon':'Good evening';
}
function statusBadge(s){return `<span class="status status-${String(s).toLowerCase().replace(/[^a-z0-9]/g,'-')}">${h(s)}</span>`;}
const navigation=[
 {label:'OVERVIEW',links:[['dashboard','Dashboard','▦']]},
 {label:'SUPPORT OPERATIONS',links:[
  ['create-ticket','Create Ticket','＋'],['tickets','Ticket Queue','▤'],
  ['handover','Shift Handover','⇄'],['station-history','Station Manager','▣']]},
 {label:'INSIGHTS',links:[['reports','Analytics & Audit','▥']]},
 {label:'SYSTEM',links:[['admin','Administration','⚙'],['users','Users & Roles','♙'],
  ['sessions','Sessions','◷'],['audit','Audit Logs','☰'],
  ['logo-files','Logo Files','▣'],
  ['disaster-recovery','Disaster Recovery','♙']]}
];
function allowRoute(r){if(['admin','users','memberships','sessions','audit','logo-files'].includes(r))return mayReadAdministration(state.active);if(r==='disaster-recovery')return mayReadAdministration(state.active)&&['asenagan@watchdogautomation.com.ph','lmsenagan@watchdogautomation.com.ph'].includes(String(state.user?.email||'').toLowerCase());if(r==='station-history')return STATION_ROLES01.includes(role());if(r==='create-ticket')return canCreate(state.active);if(r==='handover')return ['admin','global_l1_support','local_l2_support'].includes(role());if(r==='reports')return ['admin','fueltrans','watchdog_employee','global_l1_support','local_l2_support','call_center_specialist','viewer'].includes(role());return true;}
function currentHash(){let raw;try{raw=decodeURIComponent(location.hash.replace(/^#\/?/,'').trim());}catch{return 'dashboard';}if(raw.startsWith('ticket/'))return raw;return knownRoutes.has(raw)?raw:'dashboard';}
function loginView(){root.innerHTML='<main class="auth"><div class="auth-card"><h1>APSYNTRA CRM session required</h1><p>Access FuelTrans through the authenticated APSYNTRA CRM host.</p></div></main>';}

async function bootstrap(){++viewRevision;root.innerHTML=renderBoardLoading();try{const user=await verifiedUser();if(!user){loginView();return;}state.user=user;const q=new URLSearchParams({select:'workspace_id,user_id,role,client_code,enabled,status,display_name,email',workspace_id:`eq.${host.workspaceId}`,user_id:`eq.${user.id}`,enabled:'eq.true',status:'eq.active'});const memberships=(await select('fueltrans_memberships',q.toString())).filter(x=>permitted(x)&&x.user_id===user.id&&x.workspace_id===host.workspaceId);if(!memberships.length){root.innerHTML=`<main class="auth"><div class="auth-card"><h1>Access restricted</h1><p>Account has no active FuelTrans membership.</p>${HOST_EMBEDDED?'':'<button id="logout">Sign out</button>'}</div></main>`;if(!HOST_EMBEDDED)document.getElementById('logout').onclick=logout;return;}const id=state.active?.workspace_id;state.memberships=memberships;state.active=memberships.find(m=>m.workspace_id===id)||memberships[0];state.route=currentHash();if(!allowRoute(state.route))state.route='dashboard';presenceStart29=startPresence29(state.active.workspace_id,user.id);await go(state.route);}catch(error){root.innerHTML=`<main class="auth"><div class="auth-card"><h1>Could not open FuelTrans</h1><p id="feedback" role="alert">${h(error.message)}</p><div class="button-row"><button id="retry">Retry</button>${HOST_EMBEDDED?'':'<button id="logout" class="secondary">Sign out</button>'}</div></div></main>`;document.getElementById('retry').onclick=bootstrap;if(!HOST_EMBEDDED)document.getElementById('logout').onclick=logout;}}
async function logout(){try{await signOut();}catch{clearSession();}loginView();}
function publishSidebarNavigation(){
 if(disposed||!state.active||!host.onNavigation)return;
 const active=state.route.startsWith('ticket/')?
  (allowRoute(state.detailReturn)?state.detailReturn:'tickets'):state.route;
 host.onNavigation({
  selected:active,
  count:Number.isSafeInteger(state.queueBadge)&&state.queueBadge>=0?state.queueBadge:null,
  links:navigation.flatMap(group=>group.links).filter(([route])=>allowRoute(route))
   .map(([id,label])=>({id,label}))
 });
}
// CP-FT-LAYOUT-39: below the drawer breakpoint the sidebar collapses behind a
// burger button, as in the original. Bound once per shell element.
function setDrawer39(app,open){
 if(!app)return;
 app.toggleAttribute('data-nav-open',open);
 const toggle=app.querySelector('[data-ft-menu]');
 toggle?.setAttribute('aria-expanded',String(open));
 toggle?.setAttribute('aria-label',open?'Close navigation':'Open navigation');
}
// CP-FT-SHELL-46 / CP-FT-UI-27: the sidebar is shown by default on every load,
// whether the session is fresh or stale. It collapses only when the user presses
// "Collapse sidebar", and only for the current page session (never persisted).
// On a wide portal the burger then expands the sidebar back in place; below the
// drawer breakpoint (no room for a column) the burger still opens the drawer.
// Fullscreen shows the whole portal with the browser's Fullscreen API.
const COLLAPSE_KEY46='apsyntra.fueltrans.sidebarCollapsed';
let sidebarCollapsed27=false;
// Forget the collapse that earlier versions remembered across sessions.
try{globalThis.localStorage?.removeItem(COLLAPSE_KEY46);}catch{}
function readCollapsed46(){return sidebarCollapsed27;}
function writeCollapsed46(value){sidebarCollapsed27=value===true;}
/** True when the portal is wide enough to show the sidebar as a column (not a drawer). */
function wideLayout27(app){
 const width=app?.getBoundingClientRect?.().width||0;
 return width>960&&(globalThis.innerWidth||0)>700;
}
function setCollapsed46(app,collapsed){
 if(!app)return;
 app.toggleAttribute('data-nav-collapsed',collapsed);
 const b=app.querySelector('[data-ft-collapse]');
 if(b){
  b.setAttribute('aria-pressed',String(collapsed));
  b.querySelector('span').textContent=collapsed?'Expand sidebar':'Collapse sidebar';
  b.querySelector('svg').innerHTML=lucideMarkup(collapsed?'panel-left-open':'panel-left-close');
 } const menu=app.querySelector('[data-ft-menu]');
 if(menu&&!app.hasAttribute('data-nav-open'))menu.setAttribute('aria-label',collapsed&&wideLayout27(app)?'Expand sidebar':'Open navigation');
}
function fullscreenTarget46(app){return app?.getRootNode?.().host||app;}
function syncFullscreen46(app){
 const b=app?.querySelector('[data-ft-fullscreen]');if(!b)return;
 const doc=app.ownerDocument,on=!!doc.fullscreenElement&&doc.fullscreenElement===fullscreenTarget46(app);
 app.toggleAttribute('data-fullscreen',on);
 b.setAttribute('aria-pressed',String(on));
 b.querySelector('span').textContent=on?'Exit fullscreen':'Fullscreen';
 b.querySelector('svg').innerHTML=lucideMarkup(on?'minimize':'maximize');
 b.hidden=!doc.fullscreenEnabled;
}
function bindDrawer39(app){
 if(!app)return;
 // Re-applied on every layout, since the shell keeps its element across views.
 setCollapsed46(app,readCollapsed46());
 syncFullscreen46(app);
 if(app.dataset.drawer39)return;
 app.dataset.drawer39='1';
 const doc=app.ownerDocument,onFullscreen=()=>syncFullscreen46(app);
 doc.addEventListener('fullscreenchange',onFullscreen);
 app.addEventListener('click',event=>{
  if(event.target.closest('[data-ft-fullscreen]')){
   const target=fullscreenTarget46(app);
   const request=doc.fullscreenElement?doc.exitFullscreen():target.requestFullscreen?.();
   Promise.resolve(request).catch(()=>{}).finally(()=>syncFullscreen46(app));
   return;
  }
  if(event.target.closest('[data-ft-collapse]')){
   const next=!app.hasAttribute('data-nav-collapsed');
   writeCollapsed46(next);setDrawer39(app,false);setCollapsed46(app,next);
   if(next)app.querySelector('[data-ft-menu]')?.focus();
   return;
  }
  const open=app.hasAttribute('data-nav-open');
  if(event.target.closest('[data-ft-menu]')){
   if(app.hasAttribute('data-nav-collapsed')&&wideLayout27(app)){
    writeCollapsed46(false);setDrawer39(app,false);setCollapsed46(app,false);
    app.querySelector('[data-ft-collapse]')?.focus({preventScroll:true});
    return;
   }
   setDrawer39(app,!open);
   if(!open)app.querySelector('.ft-sidebar a[aria-current="page"],.ft-sidebar a')?.focus({preventScroll:true});
   return;
  }
  if(!open)return;
  if(event.target.closest('.ft-sidebar a[href]')){setDrawer39(app,false);return;}
  if(!event.target.closest('.ft-sidebar')){event.preventDefault();event.stopPropagation();setDrawer39(app,false);}
 },true);
 app.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&app.hasAttribute('data-nav-open')){
   setDrawer39(app,false);app.querySelector('[data-ft-menu]')?.focus();
  }
 });
}
function layout(content){
 if(disposed)return;
 const memberName=state.active?.display_name||state.user?.email||'Support engineer';
 const initials=memberName.trim().split(/\s+/).slice(0,2).map(part=>part[0]||'').join('').toUpperCase();
 const nav=navigation.map(group=>`<div class="ft-nav-group"><span class="ft-nav-label">${h(group.label)}</span>${group.links.filter(x=>allowRoute(x[0])).map(([r,label,icon])=>{
  const active=state.route===r||(state.route.startsWith('ticket/')&&r===(allowRoute(state.detailReturn)?state.detailReturn:'tickets'));
  const badge=r==='tickets'?queueBadgeMarkup():'';
  return `<a href="${host.base}/${r}" class="${active?'active':''}" ${active?'aria-current="page"':''}><span class="ft-nav-icon" aria-hidden="true">${h(icon)}</span><span class="ft-nav-text">${h(label)}</span>${badge}</a>`;
 }).join('')}</div>`).join('');
 rememberViewMarkup01(content);
 const markup=`<section class="ft-application" part="fueltrans-layout">
  <a class="skip-to-content" href="#main-content">Skip to FuelTrans content</a>
  <aside class="ft-sidebar" id="ft-sidebar" part="fueltrans-sidebar" aria-label="FuelTrans application sidebar">
   <div class="ft-brand"><img class="ft-brand-logo" src="${FT_LOGO01}" alt="" width="34" height="34" decoding="async"><span><strong>Fueltrans Support</strong><small>OPERATIONS PORTAL</small></span></div>
   <nav class="ft-navigation" aria-label="FuelTrans views">${nav}</nav>
   <button type="button" class="ft-collapse-toggle" data-ft-collapse aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${lucideMarkup('panel-left-close')}</svg><span>Collapse sidebar</span></button>
   <div class="ft-sidebar-footer">${ownAvatar01(initials,'ft-avatar')}<span><strong>${h(memberName)}</strong><small>${h(role().replaceAll('_',' '))}</small></span></div>
  </aside>
  <div class="ft-main">
   <header class="ft-toolbar">
    <div class="ft-toolbar-identity"><button type="button" class="ft-menu-toggle" data-ft-menu aria-label="Open navigation" aria-controls="ft-sidebar" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${lucideMarkup('menu')}</svg></button><img class="ft-toolbar-logo" src="${WASS_LOGO01}" alt="Watchdog Automation" width="30" height="30" decoding="async"><span><small>Watchdog Automation</small><strong class="ft-toolbar-title">${h(pageLabel01(state.route))}</strong></span></div>
    <div class="ft-toolbar-actions"><button type="button" class="ft-fullscreen-toggle" data-ft-fullscreen aria-pressed="false" title="View the portal in fullscreen"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${lucideMarkup('maximize')}</svg><span>Fullscreen</span></button><span class="ft-shift-indicator"><span class="ft-live-dot" aria-hidden="true"></span>${h(activeShift())}</span>
     <label class="refresh-setting25">Auto refresh<select id="auto-refresh25" aria-label="Automatic data refresh interval">${REFRESH_OPTIONS25.map(ms=>`<option value="${ms}" ${refreshMs25===ms?'selected':''}>${refreshLabel25(ms)}</option>`).join('')}</select></label>
     <span class="ft-toolbar-avatar" role="img" aria-label="${h(memberName)}">${ownAvatar01(initials,'')}</span>
    </div>
   </header>
   <main id="main-content" class="content" tabindex="-1">${content}<p id="feedback" role="status" aria-live="polite" ${state.notice?'':'hidden'}>${h(state.notice)}</p></main>
  </div>
 </section>`;
 const layoutScope=[state.user?.id||'',state.active?.workspace_id||'',
  state.active?.client_code||'',state.active?.role||''].join('|');
 const existing=root.querySelector('.ft-application');
 if(!existing){
  root.innerHTML=markup;
  // CP-FT-MOTION-32: play the first view in, as the original does on open.
  markViewEnter(root.querySelector('#main-content'),state.route);
 }else{
  const doc=root.ownerDocument||root;
  const template=doc.createElement('template');
  template.innerHTML=markup;
  const next=template.content.querySelector('.ft-application');
  const currentMain=existing.querySelector('#main-content');
  const nextMain=next?.querySelector('#main-content');
  const previousRoute=existing.dataset.ftRoute||'';
  const previousScope=existing.dataset.ftScope||'';
  const routeChanged=previousRoute!==state.route;
  const scopeChanged=previousScope!==layoutScope;
  const presentationChanged=routeChanged||scopeChanged;
  const active=root.activeElement||doc.activeElement;
  const editing=!presentationChanged&&currentMain?.contains(active)&&
   active?.matches?.('input,textarea,select,[contenteditable="true"]')&&
   !active?.closest?.('dialog:not([open])');
  const dirty=!presentationChanged&&dirtyControlTracker.hasDirtyControls();
  if(currentMain&&nextMain&&!editing&&!dirty){
   const markupChanged=currentMain.innerHTML!==nextMain.innerHTML;
   const scrollTop=presentationChanged?0:currentMain.scrollTop;
   const scrollLeft=presentationChanged?0:currentMain.scrollLeft;
   const pageTop=presentationChanged?0:doc.defaultView?.scrollY;
   const focusKey=!presentationChanged&&active&&currentMain.contains(active)?{
    id:active.id||'',action:active.dataset?.action||'',dataId:active.dataset?.id||'',
    href:active.getAttribute?.('href')||'',name:active.getAttribute?.('name')||''
   }:null;
   if(markupChanged)currentMain.innerHTML=nextMain.innerHTML;
   // CP-FT-MOTION-32: only a navigation plays the entrance. The children are new
   // nodes, so the class starts the animation exactly once; an ordinary data
   // refresh rewrites them without it and therefore does not replay it.
   if(presentationChanged&&markupChanged)markViewEnter(currentMain,state.route);
   if(presentationChanged||markupChanged){
    currentMain.scrollTop=scrollTop;currentMain.scrollLeft=scrollLeft;
    if(Number.isFinite(pageTop)&&doc.defaultView?.scrollY!==pageTop)doc.defaultView?.scrollTo?.(0,pageTop);
   }
   if(focusKey&&markupChanged){
    const focusables=[...currentMain.querySelectorAll('button,a,input,select,textarea,[tabindex]')];
    const target=focusables.find(element=>focusKey.id&&element.id===focusKey.id)||
     focusables.find(element=>focusKey.action&&element.dataset.action===focusKey.action&&
      (!focusKey.dataId||element.dataset.id===focusKey.dataId))||
     focusables.find(element=>focusKey.href&&element.getAttribute('href')===focusKey.href)||
     focusables.find(element=>focusKey.name&&element.getAttribute('name')===focusKey.name);
    target?.focus?.({preventScroll:true});
   }
  }
  existing.dataset.ftRoute=state.route;
  const currentNav=existing.querySelector('.ft-navigation');
  const nextNav=next?.querySelector('.ft-navigation');
  if(currentNav&&nextNav){
   const currentLinks=[...currentNav.querySelectorAll('a[href]')];
   const nextLinks=[...nextNav.querySelectorAll('a[href]')];
   const sameLinks=currentLinks.length===nextLinks.length&&
    currentLinks.every((link,index)=>link.getAttribute('href')===nextLinks[index].getAttribute('href'));
   if(!sameLinks||scopeChanged)currentNav.innerHTML=nextNav.innerHTML;
   else for(let index=0;index<currentLinks.length;index++){
    const currentLink=currentLinks[index],nextLink=nextLinks[index];
    currentLink.className=nextLink.className;
    if(nextLink.hasAttribute('aria-current'))currentLink.setAttribute('aria-current',nextLink.getAttribute('aria-current'));
    else currentLink.removeAttribute('aria-current');
    const currentBadge=currentLink.querySelector('[data-queue-badge]');
    const nextBadge=nextLink.querySelector('[data-queue-badge]');
    if(currentBadge&&nextBadge){
     currentBadge.hidden=nextBadge.hidden;currentBadge.dataset.tone=nextBadge.dataset.tone||'idle';
     currentBadge.textContent=nextBadge.textContent;
     currentBadge.setAttribute('aria-label',nextBadge.getAttribute('aria-label')||'');
    }
   }
  }
  const title=existing.querySelector('.ft-toolbar-title');
  const nextTitle=next?.querySelector('.ft-toolbar-title');
  if(title&&nextTitle)title.textContent=nextTitle.textContent;
  const shift=existing.querySelector('.ft-shift-indicator');
  const nextShift=next?.querySelector('.ft-shift-indicator');
  const shiftText=shift&&[...shift.childNodes].find(node=>node.nodeType===3);
  const nextShiftText=nextShift&&[...nextShift.childNodes].find(node=>node.nodeType===3);
  if(shiftText&&nextShiftText)shiftText.textContent=nextShiftText.textContent;
  const footerName=existing.querySelector('.ft-sidebar-footer strong');
  const nextFooterName=next?.querySelector('.ft-sidebar-footer strong');
  const footerRole=existing.querySelector('.ft-sidebar-footer small');
  const nextFooterRole=next?.querySelector('.ft-sidebar-footer small');
  if(footerName&&nextFooterName)footerName.textContent=nextFooterName.textContent;
  if(footerRole&&nextFooterRole)footerRole.textContent=nextFooterRole.textContent;
  const currentFeedback=existing.querySelector('#feedback');
  const nextFeedback=next?.querySelector('#feedback');
  if(currentFeedback&&nextFeedback){
   currentFeedback.textContent=nextFeedback.textContent;
   currentFeedback.hidden=nextFeedback.hidden;
  }
 }
 const renderedApp=root.querySelector('.ft-application');
 if(renderedApp){renderedApp.dataset.ftRoute=state.route;renderedApp.dataset.ftScope=layoutScope;}
 bindDrawer39(renderedApp);
 const refreshSelect=root.querySelector('#auto-refresh25');
 if(refreshSelect){
  refreshSelect.value=String(refreshMs25);
  refreshSelect.onchange=event=>{
   refreshMs25=normalizeRefresh25(event.target.value);
   try{localStorage.setItem('fueltrans-auto-refresh-ms-v1',String(refreshMs25));}catch{}
   scheduleAutoRefresh25();
  };
 }
 const button=root.querySelector('#refresh');
 if(button)button.onclick=()=>go(state.route);
 publishSidebarNavigation();
 hydrateAvatars01();
 if(!ownRosterLoaded01&&state.active?.workspace_id){ownRosterLoaded01=true;const ws=state.active.workspace_id;
  readRoster01(ws).then(()=>{if(!disposed&&state.active?.workspace_id===ws&&ownMember01?.avatarPath&&!document.querySelector('.ft-sidebar-footer img[data-avatar-current]'))refreshOwnAvatar01();}).catch(()=>{});}
}
// CP-FT-NAV-01: navigation keeps the portal shell (sidebar, header) on screen.
// The destination is highlighted at once; a previously seen page is shown
// inert and dimmed until its fresh data arrives, otherwise a slim progress bar.
// The full splash is used only before the first page has rendered.
const viewCache01=new Map();
function viewCacheKey01(){
 return [state.user?.id||'',state.active?.workspace_id||'',state.active?.role||'',state.active?.client_code||'',state.route].join('|');
}
function rememberViewMarkup01(content){
 // Keep the prior masked station skeleton, never a transient revealed credential.
 if(state.active?.workspace_id&&state.route&&!state.route.startsWith('ticket/')&&
    !(state.route==='station-history'&&stationUi01.revealed))viewCache01.set(viewCacheKey01(),content);
 if(viewCache01.size>24)viewCache01.delete(viewCache01.keys().next().value);
}
// CP-FT-STATIONS-01: Station Manager controller. The registry is read once per
// visit (and on Sync or after a change); tabs, categories, search and edit
// modes redraw from memory without another request.
const FT_LOGO01=new URL('./assets/brand/fueltrans-logo.webp',import.meta.url).href;
const WASS_LOGO01=new URL('./assets/brand/watchdog-automation-logo.webp',import.meta.url).href;
const STATION_ROLES01=['admin','fueltrans','watchdog_employee','global_l1_support','local_l2_support','call_center_specialist'];
function pageLabel01(route){
 if(String(route).startsWith('ticket/'))return 'Ticket Details';
 for(const group of navigation)for(const [r,label] of group.links)if(r===route)return label;
 return 'FuelTrans Support Portal';
}
let stationRegistry01=null,stationBusy01=false,revealTimer01=null,stationRevealRun01=0;
const stationUi01={view:'list',id:null,tab:'anydesk',category:null,editing:null,network:'all',search:'',draft:null,deploymentDraft:null,variablesDraft:null,revealed:null,error:''};
function clearStationReveal01(){
 ++stationRevealRun01;
 clearTimeout(revealTimer01);revealTimer01=null;
 stationUi01.revealed=null;
}
function resetStationUi01(){clearStationReveal01();Object.assign(stationUi01,{view:'list',id:null,tab:'anydesk',category:null,editing:null,draft:null,deploymentDraft:null,variablesDraft:null,revealed:null,error:''});}
async function loadStations01(){
 const ws=state.active.workspace_id;
 const result=await callStationRpc('fueltrans_station_list_v1',{p_workspace_id:ws});
 if(state.active?.workspace_id!==ws)return false;
 stationRegistry01=parseStationRegistry(result,ws);return true;
}
async function stationManager01(revision){
 const ws=state.active.workspace_id;
 let registry;
 try{registry=parseStationRegistry(await callStationRpc('fueltrans_station_list_v1',{p_workspace_id:ws}),ws);}
 catch(error){
  // CP-FT-STATIONS-02: before the registry migration is applied, open the view with a notice instead of failing.
  if(!isRegistryMissing(error))throw error;
  registry=unavailableRegistry();
  if(stationUi01.view==='detail'||stationUi01.editing)resetStationUi01();
 }
 if(revision!==viewRevision||state.active?.workspace_id!==ws)return;
 stationRegistry01=registry;clearStationReveal01();
 drawStations01();
}
function stationOf01(id){return stationRegistry01?.stations.find(s=>s.id===id)||null;}
function drawStations01(){
 if(!stationRegistry01||state.route!=='station-history'||disposed)return;
 const focused=root.getRootNode().activeElement?.id||'';
 layout(renderStationManager(stationRegistry01,stationUi01,{h}));
 bindStations01();
 const again=focused&&root.querySelector('#'+CSS.escape(focused));
 if(again){again.focus({preventScroll:true});if(again.id==='sm-search'){const n=again.value.length;again.setSelectionRange(n,n);}}
}
// A completed or cancelled station edit is an intentional view change.
// Leave the shared background-refresh guard intact for all other drafts.
function finishStationEdit01(form){
 if(!form||!root.contains(form))return;
 const active=root.getRootNode().activeElement;
 if(form.contains(active))active.blur();
 dirtyControlTracker.clearWithin(form);
}
function stationFail01(error){
 stationUi01.error=error?.message||String(error);
 const form=root.querySelector('.sm-page [data-sm-form]');
 if(!form)return drawStations01();
 let alert=form.querySelector('.sm-error');
 if(!alert){
  alert=form.ownerDocument.createElement('p');
  alert.className='sm-error';alert.setAttribute('role','alert');
  form.prepend(alert);
 }
 alert.textContent=stationUi01.error;
}
async function stationMutate01(work,{after,apply}={}){
 if(stationBusy01)return;stationBusy01=true;
 const form=root.querySelector('.sm-page [data-sm-form]');
 const controls=[...root.querySelectorAll('.sm-page button, .sm-page [data-sm-form] input, .sm-page [data-sm-form] select, .sm-page [data-sm-form] textarea')].filter(el=>!el.disabled);
 const labels=[...root.querySelectorAll('.sm-page button[type="submit"]')].map(b=>[b,b.textContent]);
 for(const el of controls)el.disabled=true;
 let keepDraft=false;
 // Immediate feedback while the authorized write is in flight.
 for(const b of root.querySelectorAll('.sm-page button[type="submit"]')){b.setAttribute('aria-busy','true');b.textContent='Saving…';}
 try{
  const result=await work();
  // CP-FT-STATION-SAVE-37: a save returns the authoritative record, so apply it
  // directly; only fall back to a full reload when it cannot be applied.
  let applied=false;
  if(apply){try{applied=apply(result);}catch{applied=false;}}
  if(!applied)await loadStations01();
  after?.(result);stationUi01.error='';
  finishStationEdit01(form);
 }
 catch(error){
  keepDraft=Boolean(form&&root.contains(form));
  if(keepDraft)stationFail01(error);
  else{stationUi01.error=error?.message||String(error);say(stationUi01.error);}
 }
 finally{
  stationBusy01=false;
  for(const el of controls)el.disabled=false;
  for(const [button,label] of labels){button.removeAttribute('aria-busy');button.textContent=label;}
  if(!keepDraft)drawStations01();
 }
}
function applySavedStation01(saved){
 const ws=state.active?.workspace_id;
 if(!stationRegistry01||!ws)return false;
 stationRegistry01=mergeStationIntoRegistry(stationRegistry01,saved,ws);
 return true;
}
function saveStation01(patch,revision){
 return callStationRpc('fueltrans_station_save_v1',{p_workspace_id:state.active.workspace_id,p_station:patch,p_expected_revision:revision});
}
function formValues01(form){return Object.fromEntries([...new FormData(form).entries()].map(([k,v])=>[k,typeof v==='string'?v:'']));}
function captureDeployment01(){
 const form=root.querySelector('[data-sm-form="deployment"]');if(!form||!stationUi01.deploymentDraft)return;
 for(const el of form.querySelectorAll('.sm-fields input[name],.sm-fields textarea[name]'))stationUi01.deploymentDraft[el.name]=el.value;
}
function captureVariables01(){
 const form=root.querySelector('[data-sm-form="variables"]');
 if(form&&stationUi01.variablesDraft)stationUi01.variablesDraft=readVariablesForm(form,stationUi01.variablesDraft);
}
async function copyText01(text){try{await navigator.clipboard.writeText(text);say('Copied to clipboard.');}catch{say('Clipboard unavailable in this browser.');}}
async function readSecret01(id){
 const result=await callStationRpc('fueltrans_station_secret_v1',{p_workspace_id:state.active.workspace_id,p_station_id:id});
 if(result.stationId!==id)throw Error('The registry returned a different station.');
 return typeof result.password==='string'?result.password:'';
}
function fileAsBase6401(file){
 return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(Error('Could not read the file.'));reader.onload=()=>resolve(String(reader.result).split(',')[1]||'');reader.readAsDataURL(file);});
}
async function shrinkImage01(file){
 if(!file.type.startsWith('image/')||file.size<=STATION_DOCUMENT_MAX_BYTES)return file;
 const bitmap=await createImageBitmap(file);
 const scale=Math.min(1,2000/Math.max(bitmap.width,bitmap.height));
 const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
 canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close?.();
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',0.82));
 if(!blob)return file;
 return new File([blob],file.name.replace(/\.[a-z0-9]+$/i,'')+'.webp',{type:'image/webp'});
}
async function addDocument01(kind,documentPayload){
 const s=stationOf01(stationUi01.id);if(!s)return;
 await stationMutate01(()=>callStationRpc('fueltrans_station_document_add_v1',{p_workspace_id:state.active.workspace_id,p_station_id:s.id,p_document:{kind,...documentPayload}}));
}
async function openDocument01(id){
 const doc=await callStationRpc('fueltrans_station_document_get_v1',{p_workspace_id:state.active.workspace_id,p_document_id:id});
 if(doc.id!==id)throw Error('The registry returned a different document.');
 if(doc.link){if(validateDocumentLink(doc.link))throw Error('This document link is not a safe https:// link.');window.open(doc.link,'_blank','noopener,noreferrer');return;}
 if(![...['application/pdf','image/png','image/jpeg','image/webp'],...WORD_TYPES].includes(doc.mime)||typeof doc.contentBase64!=='string')throw Error('This document cannot be opened.');
 const bytes=Uint8Array.from(atob(doc.contentBase64),c=>c.charCodeAt(0));
 // Browsers cannot display Word files: download them instead of opening a blank tab.
 if(WORD_TYPES.includes(doc.mime)){browserDownload(doc.name,bytes,doc.mime);return;}
 const url=URL.createObjectURL(new Blob([bytes],{type:doc.mime}));
 const opened=window.open(url,'_blank','noopener');
 if(!opened)browserDownload(doc.name,bytes,doc.mime);
 setTimeout(()=>URL.revokeObjectURL(url),60000);
}
// CP-FT-STATION-MODAL-38: Add Station dialog behaviour. Escape and a click on
// the backdrop cancel; Tab stays inside the dialog; the Required line and the
// primary button follow the fields as they are typed.
function bindStationModal01(){
 const backdrop=root.querySelector('[data-sm-modal]');if(!backdrop)return;
 const dialog=backdrop.querySelector('.sm-modal'),form=backdrop.querySelector('form');
 const cancel=()=>backdrop.querySelector('[data-sm="cancel"]')?.click();
 backdrop.addEventListener('mousedown',e=>{if(e.target===backdrop)cancel();});
 dialog.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();cancel();return;}
  if(e.key!=='Tab')return;
  const f=[...dialog.querySelectorAll('button,input,select,textarea,a[href]')].filter(el=>!el.disabled&&el.offsetParent!==null);
  if(!f.length)return;
  const first=f[0],last=f[f.length-1],active=root.getRootNode().activeElement;
  if(e.shiftKey&&active===first){e.preventDefault();last.focus();}
  else if(!e.shiftKey&&active===last){e.preventDefault();first.focus();}
 });
 const missingLine=form?.querySelector('[data-sm-missing]'),submit=form?.querySelector('button[type="submit"]');
 const sync=()=>{
  const missing=missingStationFields(formValues01(form));
  if(missingLine){missingLine.hidden=!missing.length;missingLine.textContent=missing.length?'Required: '+missing.join(', '):'';}
  if(submit){if(missing.length)submit.setAttribute('aria-disabled','true');else submit.removeAttribute('aria-disabled');}
 };
 form?.addEventListener('input',sync);form?.addEventListener('change',sync);
}
function bindStations01(){
 const page=root.querySelector('.sm-page');if(!page)return;
 bindStationModal01();
 const search=root.querySelector('#sm-search');
 if(search)search.oninput=()=>{
  stationUi01.search=search.value;
  dirtyControlTracker.clearWithin(search);
  const fresh=document.createElement('template');fresh.innerHTML=renderStationList(stationRegistry01,stationUi01,{h});
  const next=fresh.content.querySelector('.sm-table-wrap'),current=root.querySelector('.sm-table-wrap');
  if(next&&current)current.replaceWith(next);
 };
 page.oninput=e=>{if(e.target.closest?.('[data-sm-form]')&&stationUi01.error){stationUi01.error='';root.querySelector('.sm-page .sm-error')?.remove();}};
 page.onkeydown=e=>{
  const row=e.target.closest?.('tr[data-sm="open"]');
  if(row&&e.target===row&&(e.key==='Enter'||e.key===' ')){e.preventDefault();row.click();}
 };
 page.onchange=async e=>{
  if(e.target===search){dirtyControlTracker.clearWithin(search);return;}
  const input=e.target.closest?.('[data-sm-upload]');if(!input)return;
  const kind=input.dataset.smUpload;let file=input.files?.[0];input.value='';if(!file)return;
  try{
   file=await shrinkImage01(file);
   const problem=validateDocumentFile(file,kind);if(problem)throw Error(problem);
   await addDocument01(kind,{name:file.name.slice(0,160),mime:documentMime(file,kind),contentBase64:await fileAsBase6401(file),sizeBytes:file.size});
  }catch(error){stationFail01(error);}
 };
 page.onsubmit=async e=>{
  const form=e.target.closest('[data-sm-form]');if(!form)return;e.preventDefault();
  if(stationBusy01)return;
  const kind=form.dataset.smForm,values=formValues01(form),s=stationOf01(stationUi01.id);
  if(kind==='new'){
   stationUi01.draft={...values,anydeskPassword:''};
   const errors=[...validateStationHeader(values),...validateAnyDesk(values)];
   if(errors.length)return stationFail01(errors[0]);
   const patch={siteId:values.siteId.trim(),network:values.network,name:values.name.trim(),anydeskPos:values.anydeskPos,anydeskBos:values.anydeskBos};
   if(values.anydeskPassword)patch.anydeskPassword=values.anydeskPassword;
   return stationMutate01(()=>saveStation01(patch,0),{after:saved=>Object.assign(stationUi01,{view:'detail',id:saved.id,tab:'anydesk',category:null,editing:null,draft:null}),apply:applySavedStation01});
  }
  if(kind==='variables'){
   captureVariables01();const vars=stationUi01.variablesDraft,problem=validateVariables(vars);
   if(problem)return stationFail01(problem);
   return stationMutate01(()=>callStationRpc('fueltrans_station_variables_save_v1',{p_workspace_id:state.active.workspace_id,p_variables:vars,p_expected_revision:stationRegistry01.variablesRevision}),
    {after:()=>Object.assign(stationUi01,{editing:null,variablesDraft:null})});
  }
  if(!s)return;
  const done=()=>Object.assign(stationUi01,{editing:null,deploymentDraft:null});
  if(kind==='header'){
   const errors=validateStationHeader(values);if(errors.length)return stationFail01(errors[0]);
   return stationMutate01(()=>saveStation01({id:s.id,siteId:values.siteId.trim(),network:values.network,name:values.name.trim()},s.revision),{after:done,apply:applySavedStation01});
  }
  if(kind==='anydesk'){
   const errors=validateAnyDesk(values);if(errors.length)return stationFail01(errors[0]);
   const patch={id:s.id,anydeskPos:values.anydeskPos,anydeskBos:values.anydeskBos};
   if(values.anydeskPassword)patch.anydeskPassword=values.anydeskPassword;else if(values.clearPassword)patch.anydeskPassword=null;
   return stationMutate01(()=>saveStation01(patch,s.revision),{after:()=>{done();stationUi01.revealed=null;},apply:applySavedStation01});
  }
  if(kind==='deployment'){
   captureDeployment01();
   const deployment=Object.fromEntries(Object.entries(stationUi01.deploymentDraft||{}).map(([k,v])=>[k,String(v)]).filter(([,v])=>v.trim()));
   return stationMutate01(()=>saveStation01({id:s.id,deployment},s.revision),{after:done,apply:applySavedStation01});
  }
  if(kind==='permit')return stationMutate01(()=>saveStation01({id:s.id,hasPtu:values.hasPtu==='on'},s.revision),{after:done,apply:applySavedStation01});
 };
 page.onclick=async e=>{
  if(e.target.closest('a[href]'))return;
  const el=e.target.closest('[data-sm]');if(!el||el.disabled||stationBusy01)return;
  const action=el.dataset.sm,s=stationOf01(stationUi01.id);
  try{
   if(action==='network'){stationUi01.network=el.dataset.network;return drawStations01();}
   if(action==='open'){clearStationReveal01();Object.assign(stationUi01,{view:'detail',id:el.dataset.id,tab:'anydesk',category:null,editing:null,error:'',revealed:null});drawStations01();root.querySelector('.sm-back')?.focus({preventScroll:true});return;}
   if(action==='list'){clearStationReveal01();Object.assign(stationUi01,{view:'list',editing:null,error:'',deploymentDraft:null,revealed:null});return drawStations01();}
   if(action==='new'){Object.assign(stationUi01,{editing:'new',draft:{},error:''});drawStations01();root.querySelector('[data-sm-modal]')?.classList.add('is-opening');root.querySelector('#sm-new-site')?.focus();return;}
   if(action==='variables'){Object.assign(stationUi01,{editing:'variables',error:'',variablesDraft:stationRegistry01.variables.map(c=>({key:c.key,label:c.label,fields:c.fields.map(f=>({...f}))}))});return drawStations01();}
   if(action==='cancel'){finishStationEdit01(page.querySelector('[data-sm-form]'));Object.assign(stationUi01,{editing:null,draft:null,deploymentDraft:null,variablesDraft:null,error:''});return drawStations01();}
   if(action==='tab'){stationUi01.tab=el.dataset.tab;stationUi01.error='';return drawStations01();}
   if(action==='category'){captureDeployment01();stationUi01.category=el.dataset.key;return drawStations01();}
   if(action==='edit'&&s){Object.assign(stationUi01,{editing:el.dataset.part,error:'',deploymentDraft:el.dataset.part==='deployment'?{...s.deployment}:null});return drawStations01();}
   if(action==='var-add'){captureVariables01();stationUi01.variablesDraft[Number(el.dataset.cat)].fields.push({key:'',label:'New detail',wide:false});return drawStations01();}
   if(action==='var-remove'){captureVariables01();stationUi01.variablesDraft[Number(el.dataset.cat)].fields.splice(Number(el.dataset.field),1);return drawStations01();}
   if(action==='copy')return copyText01(el.dataset.value);
   if(action==='reveal'){
    const id=el.dataset.id,wasShown=stationUi01.revealed?.id===id;
    const hadReveal=Boolean(stationUi01.revealed);
    clearStationReveal01();
    if(hadReveal)drawStations01();
    if(wasShown)return;
    const run=stationRevealRun01,revision=viewRevision,scope=viewCacheKey01();
    const password=await readSecret01(id);
    // The response belongs only to this active station view and signed scope.
    if(disposed||run!==stationRevealRun01||revision!==viewRevision||scope!==viewCacheKey01())return;
    stationUi01.revealed={id,password};drawStations01();
    revealTimer01=setTimeout(()=>{if(run===stationRevealRun01){clearStationReveal01();drawStations01();}},30000);
    return;
   }
   if(action==='copy-secret'){const id=el.dataset.id;return copyText01(stationUi01.revealed?.id===id?stationUi01.revealed.password:await readSecret01(id));}
   if(action==='doc-open')return await openDocument01(el.dataset.id);
   if(action==='doc-link'){
    const input=el.closest('.sm-uploader')?.querySelector('input[type="url"]');const link=String(input?.value||'').trim();
    const problem=validateDocumentLink(link);if(problem)return stationFail01(Error(problem));
    const name=decodeURIComponent(new URL(link).pathname.split('/').filter(Boolean).pop()||new URL(link).hostname).slice(0,160);
    return addDocument01(el.dataset.kind,{name,link});
   }
   if(action==='doc-remove'){
    if(!confirm('Remove this document from the station? This cannot be undone.'))return;
    return stationMutate01(()=>callStationRpc('fueltrans_station_document_delete_v1',{p_workspace_id:state.active.workspace_id,p_document_id:el.dataset.id}));
   }
   if(action==='remove-station'&&s){
    if(!confirm(`Remove ${s.network} ${s.name} (site ${s.siteId}) and all of its documents? This cannot be undone.`))return;
    return stationMutate01(()=>callStationRpc('fueltrans_station_delete_v1',{p_workspace_id:state.active.workspace_id,p_station_id:s.id,p_expected_revision:s.revision}),
     {after:()=>Object.assign(stationUi01,{view:'list',id:null,editing:null,revealed:null})});
   }
  }catch(error){say(error?.message||String(error));}
 };
}
function markActiveNav01(route){
 const title=root.querySelector('.ft-toolbar-title');if(title)title.textContent=pageLabel01(route);
 for(const link of root.querySelectorAll('.ft-navigation a[href]')){
  const target=link.getAttribute('href').slice(host.base.length+1);
  const active=target===route||(route.startsWith('ticket/')&&target===(allowRoute(state.detailReturn)?state.detailReturn:'tickets'));
  link.classList.toggle('active',active);
  if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
 }
 publishSidebarNavigation();
}
function skeleton(){
 const main=root.querySelector('.ft-application #main-content');
 if(!main){root.innerHTML=renderBoardLoading();return;}
 markActiveNav01(state.route);
 const cached=viewCache01.get(viewCacheKey01());
 main.setAttribute('aria-busy','true');
 main.innerHTML='<div class="ft-inline-loading01" role="status"><span class="ft-inline-loading01-bar" aria-hidden="true"></span><span class="ft-sr-only01">Loading…</span></div>'+
  (cached?'<div class="ft-stale-view01" inert>'+cached+'</div>':'');
}
// CP-FT-UI-28: a role changed by an admin (e.g. from Shift Handover) reaches this
// person's open portal on their next navigation or auto-refresh, not only on reload.
// The server already enforces the new role on every action.
let ownRoleCheck28=0;
async function syncOwnRole28(){
 const now=Date.now();if(disposed||!state.active||!state.user||now-ownRoleCheck28<20000)return;ownRoleCheck28=now;
 const ws=state.active.workspace_id,before=state.active.role;
 try{
  const fresh=await readFreshFuelTransMembership(ws,state.user.id);
  if(disposed||state.active?.workspace_id!==ws||!fresh||fresh.role===before)return;
  clearStationReveal01();viewCache01.clear();state.active={...state.active,...fresh};
  await go(allowRoute(state.route)?state.route:'dashboard',{preserveNotice:true});
  say(`Your FuelTrans role is now ${roleLabel01(fresh.role)}.`);
 }catch{/* membership errors are handled by the action that needs it */}
}
async function go(route,{preserveNotice=false}={}){if(disposed||!state.active)return;if(route==='notifications'){const bell=nativeDocument.querySelector('[data-aps-monday-notifications]');if(bell&&bell.getAttribute('aria-expanded')!=='true')bell.click();location.hash='dashboard';return;}if(route==='my-claimed'){state.lists.queue.claim={scope:'mine',engineerId:''};state.lists.queue.page=0;route='tickets';}if(autoRefreshHandle25!==null)clearTimeout(autoRefreshHandle25);autoRefreshHandle25=null;visibleTimerTickets.clear();if(route!=='reports')aaData01=null;const previousRoute=state.route;const revision=++viewRevision;if(!preserveNotice)state.notice='';if(route.startsWith('ticket/')&&previousRoute&&!previousRoute.startsWith('ticket/')&&knownRoutes.has(previousRoute))state.detailReturn=previousRoute;state.route=route;if(!allowRoute(route)){state.route='dashboard';route='dashboard';}if(previousRoute==='station-history'&&route!==previousRoute)clearStationReveal01();const retainCurrentView=previousRoute===route&&root.childElementCount>0;const showLoading=()=>{if(!retainCurrentView)skeleton();};try{if(route==='dashboard'){showLoading();await dashboard(revision);}else if(route==='tickets'){showLoading();await ticketList('queue',revision);}else if(route.startsWith('ticket/')){showLoading();await details(route.slice(7),revision);}else if(route==='create-ticket')createForm();else if(route==='station-history'){if(previousRoute!==route)resetStationUi01();showLoading();await stationManager01(revision);}else if(route==='logo-files')logoFiles();else if(route==='disaster-recovery')disasterRecovery();else if(route==='reports'){showLoading();await reports(revision);}else if(route==='handover'){showLoading();await shiftHandover01(route,revision);}else if(route==='users'){showLoading();await roleConfiguration01(revision);}else if(['admin','memberships','sessions','audit'].includes(route)){showLoading();await auxiliary(route,revision);}else{state.route='dashboard';await dashboard(revision);}}catch(e){if(revision!==viewRevision)return;layout(`<section class="error-panel"><h2>Unable to load this view</h2><p role="alert">${h(e.message)}</p><button id="try-again">Retry</button></section>`);document.getElementById('try-again').onclick=()=>go(route);}finally{if(revision===viewRevision){scheduleAutoRefresh25();void refreshQueueBadge();void syncOwnRole28();}}}
const ICONS={
 search:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
 clock:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
 timer:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/></svg>',
 check:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>',
 hourglass:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12M6 22h12M7 2c0 6 10 6 10 10S7 16 7 22M17 2c0 6-10 6-10 10s10 4 10 10"/></svg>',
 calendar:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
 filter:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18l-7 8v6l-4 2v-8z"/></svg>',
 headset:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/></svg>',
 inbox:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 13h5l1 3h6l1-3h5"/><path d="M5 5h14l2 8v6H3v-6z"/></svg>',
 back:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6"/></svg>',
 print:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9V3h12v6M6 18H4v-7h16v7h-2"/><rect x="6" y="14" width="12" height="7"/></svg>',
 refresh:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.7-4.4L4 8m0-5v5h5M4 13a8 8 0 0 0 14.7 4.4L20 16m0 5v-5h-5"/></svg>',
 flag:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V4h11l-2 4 2 4H5"/></svg>',
 user:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="8" r="4"/><path d="M3 21a7 7 0 0 1 14 0M17 11l2 2 4-4"/></svg>',
 transfer:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h14l-4-4M20 16H6l4 4"/></svg>',
 send:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/></svg>',
 trash:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/></svg>',
 monitor:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
 server:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/></svg>',
 key:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m11 12 9-9M17 6l3 3"/></svg>',
 copy:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>',
 image:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/></svg>',
 tag:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12V3h9l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg>',
 doc:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h6M9 17h6"/></svg>'
};
const icon=name=>`<span class="ft-icon ft-icon-${name}">${ICONS[name]}</span>`;
function queueBadgeMarkup(){
 const count=state.queueBadge;
 const shown=Number.isSafeInteger(count)&&count>=0;
 return `<span class="ft-nav-badge" data-queue-badge data-tone="${shown?badgeTone(count):'idle'}" ${shown?'':'hidden'} aria-label="${shown?`${count} active tickets in queue`:''}">${shown?h(count>99?'99+':count):''}</span>`;
}

let badgeRequest=0;
async function refreshQueueBadge(){
 if(disposed||!state.active)return;
 const request=++badgeRequest,ws=state.active.workspace_id;
 try{
  const {rows,totalRange}=await listTickets(buildActiveBadgeQuery(state.active));
  if(disposed||request!==badgeRequest||state.active?.workspace_id!==ws)return;
  state.queueBadge=parseTotal(totalRange,rows.length);
 }catch{if(request===badgeRequest)state.queueBadge=null;}
 for(const badge of document.querySelectorAll('[data-queue-badge]')){
  const shown=Number.isSafeInteger(state.queueBadge);
  badge.hidden=!shown;badge.dataset.tone=shown?badgeTone(state.queueBadge):'idle';
  badge.textContent=shown?(state.queueBadge>99?'99+':String(state.queueBadge)):'';
  badge.setAttribute('aria-label',shown?`${state.queueBadge} active tickets in queue`:'');
 }
 publishSidebarNavigation();
}
const chip=(cls,label)=>`<span class="ft-chip ${cls}">${h(label)}</span>`;
function clientMark(client){
 return client.src?`<img class="ft-client-logo" src="${h(client.src)}" alt="${h(client.code)}" width="60" height="18" loading="lazy" decoding="async">`:`<strong>${h(client.code)}</strong>`;
}
function ticketCard(ticket,position){
 const v=ticketViewModel(ticket),href=`${host.base}/ticket/${encodeURIComponent(v.id)}`;
 const timerFact=(iconName,label,field,running,waiting)=>`<div class="ft-qcard-timer">${icon(iconName)}<div><small>${h(label)}</small><strong>${waiting?'<span class="ft-qcard-waiting">Waiting</span>':`<span class="ft-dot ${running?'is-running':'is-stopped'}" aria-hidden="true"></span>${trackedTime(ticket,field)}`}</strong></div></div>`;
 return `<article class="ft-qcard" role="listitem" data-ticket-card="${h(v.id)}">
  <div class="ft-qcard-head">
   <div class="ft-qcard-id"><span class="ft-qcard-index" aria-hidden="true">${position}</span><a class="ft-ticket-number" href="${href}">${h(v.number)}</a>${v.stationId?`<span class="ft-qcard-station-id">· ${h(v.stationId)}</span>`:''}</div>
   <div class="ft-qcard-chips">${chip(`ft-chip-priority ft-priority-${h(v.priorityClass)}`,v.priority)}${chip(`ft-chip-status status-${h(v.statusClass)}`,v.status)}${v.system!=='—'?chip('ft-chip-system',v.system):''}${v.handover?chip('ft-chip-handover','Handover'):''}${v.unassigned&&v.status!=='Resolved'?chip('ft-chip-unassigned','Unassigned'):''}<time class="ft-qcard-date" datetime="${h(ticket.created_at||'')}">${h(v.created)}</time></div>
  </div>
  <a class="ft-qcard-title" href="${href}">${h(v.title)}</a>
  <p class="ft-qcard-summary">${h(v.summary||'No issue description recorded.')}</p>
  <div class="ft-qcard-facts">
   <div class="ft-qcard-fact ft-qcard-client"><small>Client</small>${clientMark(v.client)}</div>
   <div class="ft-qcard-fact"><small>Station</small><strong>${h(v.station)}</strong></div>
   <div class="ft-qcard-fact"><small>Impact</small><strong>${h(v.impact)}</strong></div>
   <div class="ft-qcard-fact ft-qcard-fact-status"><small>Status</small><strong>${h(v.status)}</strong></div>
   ${timerFact('clock','Age','age',v.ageRunning,false)}
   ${timerFact('timer','Response','response',true,v.responseWaiting)}
   ${timerFact('check','Resolution','resolution',v.ageRunning,false)}
  </div>
 </article>`;
}
function ticketCardList(rows,offset=0,empty='No tickets in this view.'){
 if(!rows.length)return `<div class="ft-ticket-empty" role="status">${icon('inbox')}<p>${h(empty)}</p></div>`;
 return `<div class="ft-qcards" role="list">${rows.map((ticket,i)=>ticketCard(ticket,offset+i+1)).join('')}</div>`;
}
function bindTicketCards(){
 for(const card of document.querySelectorAll('[data-ticket-card]'))card.onclick=event=>{
  if(event.target.closest('a,button,input,select,label,textarea'))return;
  if(String(root.getRootNode().getSelection?.()||'').trim())return;
  location.hash=`ticket/${encodeURIComponent(card.dataset.ticketCard)}`;
 };
}
// CP-FT-QUEUE-CLAIMED-28: engineers who can hold a ticket, for the Ticket Queue
// claim filter and for matching a typed name to the tickets that person holds.
// Read from the same roster as Role Configuration; client roles cannot read it,
// and for them the control is simply not rendered.
let claimDirectory28=[],claimDirectoryFor28=null;
async function loadClaimDirectory28(ws){
 // One attempt per workspace per mounted view. A refusal (client roles cannot read
 // the roster) is remembered, so the queue does not retry it on every page.
 if(claimDirectoryFor28===ws)return claimDirectory28;
 const roster=await readRoster01(ws).catch(()=>null);
 claimDirectory28=roster?claimantDirectory(roster):[];
 claimDirectoryFor28=ws;
 return claimDirectory28;
}
function resetClaimDirectory28(){claimDirectory28=[];claimDirectoryFor28=null;}
function claimScopeValue(claim){return claim.scope==='engineer'?`engineer:${claim.engineerId}`:claim.scope;}
function readClaimScopeValue(raw){
 const value=String(raw||'all');
 if(value.startsWith('engineer:'))return {scope:'engineer',engineerId:value.slice(9)};
 return {scope:value,engineerId:''};
}
const LIST_TABS={queue:[['active','Active'],['resolved','Resolved']],claimed:[['active','Active Tickets'],['completed','Completed Tickets']]};
function listFilterControls(kind,f){
 const option=(value,current,label=value)=>`<option value="${h(value)}" ${value===current?'selected':''}>${h(label)}</option>`;
 const forced=clientForMembership(state.active);
 const priority=`<label class="ft-select"><span class="ft-visually-hidden">Priority</span><select name="priority">${option('all',f.priority,'All Priorities')}${PRIORITIES.map(p=>option(p,f.priority)).join('')}</select></label>`;
 const client=forced?'':`<label class="ft-select"><span class="ft-visually-hidden">Client</span><select name="client">${option('all',f.client,'All Clients')}${CLIENTS.map(c=>option(c,f.client)).join('')}</select></label>`;
 const system=`<label class="ft-select"><span class="ft-visually-hidden">System</span><select name="system">${option('all',f.system,'All Systems')}${SYSTEM_TYPES.map(t=>option(t,f.system)).join('')}</select></label>`;
 const dated=Boolean(f.from||f.to);
 const range=`<details class="ft-date-range${dated?' is-set':''}"><summary>${icon('calendar')}<span>${dated?h(`${f.from||'…'} → ${f.to||'…'}`):'Date Range'}</span></summary><div class="ft-date-range-panel"><label>Operational date from<input type="date" name="from" value="${h(f.from)}"></label><label>Through<input type="date" name="to" value="${h(f.to)}"></label>${kind==='queue'?`<label class="ft-check"><input type="checkbox" name="archived" ${f.archived?'checked':''}> Show archived tickets</label>`:''}<p class="muted">Uses each ticket's recorded operational date.</p><div class="ft-date-range-actions"><button type="button" class="secondary" data-list-clear-dates>Clear</button><button type="submit">Apply</button></div></div></details>`;
 const claim=f.claim||defaultClaimScope();
 const claimed=kind==='queue'&&claimDirectory28.length?`<label class="ft-select ft-select-claim"><span class="ft-visually-hidden">Claimed by</span><select name="claim">${option('all',claimScopeValue(claim),'All Tickets')}${option('claimed',claimScopeValue(claim),'Claimed — any engineer')}${option('unassigned',claimScopeValue(claim),'Unassigned')}${canViewClaimed(state.active)?option('mine',claimScopeValue(claim),'Claimed by me'):''}<optgroup label="Claimed by engineer">${claimDirectory28.map(e=>option(`engineer:${e.userId}`,claimScopeValue(claim),e.name)).join('')}</optgroup></select></label>`:'';
 const filtered=f.search||f.priority!=='all'||f.client!=='all'||f.system!=='all'||dated||f.archived||claim.scope!=='all';
 const reset=filtered?'<button type="button" class="ft-link-button" data-list-reset>Reset filters</button>':'';
 return kind==='queue'?`${claimed}${priority}${client}${system}${range}${reset}`:`<span class="ft-filter-label">${icon('filter')}Filters:</span>${client}${priority}${system}${range}${reset}`;
}
function listTabs(kind,f,counts){
 return `<div class="ft-tabs ft-tabs-${kind}" role="tablist" aria-label="${kind==='queue'?'Ticket queue status':'Claimed ticket status'}">${LIST_TABS[kind].map(([value,label])=>{
  const selected=f.tab===value;
  return `<button type="button" role="tab" class="ft-tab" data-list-tab="${value}" aria-selected="${selected}" tabindex="${selected?0:-1}">${kind==='claimed'?icon(value==='active'?'inbox':'check'):''}<span>${h(label)}</span>${kind==='queue'?`<span class="ft-tab-count">${h(counts[value]??'—')}</span>`:''}</button>`;
 }).join('')}</div>`;
}
function claimedRoleLabel(){
 return {admin:'Admin',global_l1_support:'L1 Engineer',local_l2_support:'L2 Engineer'}[role()]||role();
}
async function ticketList(kind,revision){
 if(kind==='claimed'&&!canViewClaimed(state.active))throw Error('My Claimed Tickets is available to L1/L2 engineers configured in Role Configuration.');
 const f=state.lists[kind],member=state.active,userId=state.user.id;
 if(kind==='queue')await loadClaimDirectory28(member.workspace_id);
 if(revision!==viewRevision)return;
 const tabs=LIST_TABS[kind].map(([value])=>value);
 const otherTab=tabs.find(value=>value!==f.tab);
 // CP-FT-QUEUE-CLAIMED-28: the chosen scope narrows the queue; a search term that
 // names an engineer also widens the text search to the tickets that person holds.
 const scopeFor=filters=>{
  if(kind!=='queue')return {};
  const claim=normalizeClaimScope(filters.claim||defaultClaimScope(),{userId});
  return {
   scopeClause:claimScopeClause(claim,userId),
   searchClause:assigneeSearchClause(matchClaimants(claimDirectory28,filters.search).map(e=>e.userId))
  };
 };
 const scopedQuery=(filters,limit)=>applyClaimScope(buildListQuery({kind,filters,member,userId,limit}),scopeFor(filters));
 const pageQuery=scopedQuery(f,pageSize);
 const countFor=filters=>listTickets(countQuery(scopedQuery({...filters,page:0},1)));
 const unfiltered={...defaultListFilters()};
 const [page,other,claimedActive,claimedDone]=await Promise.all([
  listTickets(pageQuery),countFor({...f,tab:otherTab}),
  kind==='claimed'?countFor({...unfiltered,tab:'active'}):null,
  kind==='claimed'?countFor({...unfiltered,tab:'completed'}):null
 ]);
 if(revision!==viewRevision)return;
 const total=parseTotal(page.totalRange,page.rows.length);
 const counts={[f.tab]:total,[otherTab]:parseTotal(other.totalRange,other.rows.length)};
 state.tickets=page.rows;state.total=total;
 const pageCount=Math.max(1,Math.ceil(total/pageSize));
 if(f.page>0&&f.page>=pageCount){f.page=pageCount-1;return go(state.route,{preserveNotice:true});}
 const search=`<form class="ft-list-search" id="list-search" role="search">${icon('search')}<label class="ft-visually-hidden" for="list-search-input">Search tickets</label><input id="list-search-input" type="search" name="search" maxlength="80" autocomplete="off" placeholder="Search by ticket ID, station name, or issue keywords..." value="${h(f.search)}"></form>`;
 const filters=`<form class="ft-list-filters" id="list-filters">${listFilterControls(kind,f)}</form>`;
 const pager=total>pageSize?`<div class="pager ft-list-pager"><button id="prev" type="button" class="secondary" ${f.page===0?'disabled':''}>← Previous</button><span>${Math.min(f.page*pageSize+1,total)}–${Math.min((f.page+1)*pageSize,total)} of ${total}</span><button id="next" type="button" class="secondary" ${(f.page+1)*pageSize>=total?'disabled':''}>Next →</button></div>`:'';
 const scopeLabel=kind==='queue'?claimScopeLabel(f.claim||defaultClaimScope(),claimDirectory28):'';
 const scoped=kind==='queue'&&(f.claim?.scope||'all')!=='all';
 const cards=ticketCardList(page.rows,f.page*pageSize,scoped?`No ${f.tab==='active'?'active':'resolved'} tickets match “${h(scopeLabel)}”.`:kind==='claimed'?(f.tab==='active'?'You have no active claimed tickets. Claim a ticket from the Ticket Queue to see it here.':'No resolved tickets claimed by you yet.'):(f.tab==='active'?'No active tickets match this view.':'No resolved tickets match this view.'));
 let body;
 if(kind==='queue'){
  const bulk=TICKET_DELETION_ROLES.includes(member.role)&&page.rows.length?`<details class="ft-bulk-panel"><summary>Bulk delete (recoverable)</summary><p class="muted">Select up to 25 tickets shown on this page. Each deletion is separately confirmed by the server; confirmed deletions will not be retried if a subsequent operation fails.</p><div id="bulk-ticket-selection">${page.rows.map(t=>`<label class="check"><input type="checkbox" class="bulk-ticket-id" value="${h(t.id)}">${h(t.ticket_number||t.id)} — ${h(titleOf(t))}</label>`).join('')}</div><button id="bulk-delete24" type="button">Delete selected tickets (recoverable)</button></details>`:'';
  body=`<div class="ft-list-page ft-queue-page">
   <h1 class="ft-list-title">Ticket Queue${scoped?` <span class="ft-role-chip">${h(scopeLabel)}</span>`:''}</h1>
   ${search}
   <div class="ft-list-bar">${listTabs(kind,f,counts)}${canCreate(member)?`<a class="ft-create-button" href="${host.base}/create-ticket"><span aria-hidden="true">＋</span> Create ticket</a>`:''}</div>
   ${filters}
   ${cards}${pager}${bulk}
  </div>`;
 }else{
  const activeCount=parseTotal(claimedActive.totalRange,claimedActive.rows.length);
  const doneCount=parseTotal(claimedDone.totalRange,claimedDone.rows.length);
  body=`<div class="ft-list-page ft-claimed-page">
   <header class="ft-claimed-head"><h1>My Claimed Tickets <span class="ft-role-chip">${h(claimedRoleLabel())}</span></h1>
    <div class="ft-claimed-stats" aria-label="Your claimed ticket totals"><span class="ft-stat-pill">${icon('inbox')}Active <strong>${activeCount}</strong></span><span class="ft-stat-pill ft-stat-pill-resolved">${icon('check')}Resolved by me <strong>${doneCount}</strong></span></div></header>
   ${search}
   ${filters}
   ${listTabs(kind,f,counts)}
   <h2 class="ft-list-heading">${icon('headset')}${f.tab==='active'?'Claimed Queue':'Completed by me'} <span>· ${total} ticket${total===1?'':'s'}</span></h2>
   ${cards}${pager}
  </div>`;
 }
 layout(body);
 bindTicketCards();
 const rerun=()=>{f.page=0;go(state.route);};
 document.getElementById('list-search').onsubmit=e=>{e.preventDefault();const value=String(new FormData(e.currentTarget).get('search')||'').trim();if(value.length>80){say('Search must be 80 characters or fewer.');return;}f.search=value;rerun();};
 document.getElementById('list-search-input').addEventListener('search',e=>{if(!e.target.value&&f.search){f.search='';rerun();}});
 const filterForm=document.getElementById('list-filters');
 const readFilters=()=>{const d=new FormData(filterForm);return {...f,claim:d.has('claim')?readClaimScopeValue(d.get('claim')):(f.claim||defaultClaimScope()),client:clientForMembership(member)?'all':String(d.get('client')||'all'),priority:String(d.get('priority')||'all'),system:String(d.get('system')||'all'),from:String(d.get('from')||''),to:String(d.get('to')||''),archived:kind==='queue'&&d.get('archived')==='on'};};
 const applyFilters=next=>{try{normalizeQueueFilters({client:next.client,priority:next.priority,system:next.system,from:next.from,to:next.to});normalizeClaimScope(next.claim||defaultClaimScope(),{userId});Object.assign(f,next,{page:0});go(state.route);}catch(err){say(err.message);}};
 for(const select of filterForm.querySelectorAll('select'))select.onchange=()=>applyFilters(readFilters());
 filterForm.onsubmit=e=>{e.preventDefault();applyFilters(readFilters());};
 filterForm.querySelector('[data-list-clear-dates]').onclick=()=>applyFilters({...readFilters(),from:'',to:'',archived:false});
 const reset=filterForm.querySelector('[data-list-reset]');if(reset)reset.onclick=()=>{Object.assign(f,defaultListFilters(),{tab:f.tab});go(state.route);};
 // Keep the search placeholder honest about matching engineer names.
 if(kind==='queue'&&claimDirectory28.length)document.getElementById('list-search-input').placeholder='Search by ticket ID, station, issue keywords, or engineer name...';
 for(const tab of document.querySelectorAll('[data-list-tab]')){
  tab.onclick=()=>{if(f.tab===tab.dataset.listTab)return;f.tab=tab.dataset.listTab;f.page=0;go(state.route);};
  tab.onkeydown=e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const all=[...document.querySelectorAll('[data-list-tab]')];all[(all.indexOf(tab)+1)%all.length].click();};
 }
 const prev=document.getElementById('prev'),next=document.getElementById('next');
 if(prev)prev.onclick=()=>{f.page=Math.max(0,f.page-1);go(state.route);};
 if(next)next.onclick=()=>{f.page++;go(state.route);};
 const bulkButton=document.getElementById('bulk-delete24');
 if(bulkButton)bulkButton.onclick=async()=>{if(state.busy)return;const ids=[...document.querySelectorAll('.bulk-ticket-id:checked')].map(x=>x.value);if(!ids.length||ids.length>25){say('Select 1 to 25 tickets from this page.');return;}if(!confirm(`Recoverably delete ${ids.length} selected ticket(s)? Existing records, history, and attachments are preserved.`))return;const ws=state.active.workspace_id,uid=state.user.id;state.busy=true;bulkButton.disabled=true;try{const result=await bulkDelete({rows:state.tickets,ids,workspaceId:ws,userId:uid,readMembership:readFreshFuelTransMembership,readTicket,invoke:args=>callTicketDeletionRpc('fueltrans_soft_delete_ticket_v1',args)});await go('tickets',{preserveNotice:true});say(`${result.confirmed.length} ticket(s) confirmed deleted.${result.failure?` Stopped on ${result.failure.id}: ${result.failure.message}. Do not automatically retry uncertain operations.`:''}`);}catch(err){say(err.message);}finally{state.busy=false;if(bulkButton.isConnected)bulkButton.disabled=false;}};
}
async function stats(){const ws=state.active.workspace_id;const keys=[null,...STATUS];const result=await Promise.all(keys.map(s=>countTickets(ws,s)));return Object.fromEntries(keys.map((s,i)=>[s||'total',result[i]]));}
async function dashboard(revision){
 const ws=state.active.workspace_id;
 const [counts,{rows}]=await Promise.all([stats(),listTickets(buildTicketQuery({workspaceId:ws,limit:6}))]);
 if(revision!==viewRevision)return;
 state.stats=counts;
 const total=Number(counts.total)||0;
 const open=Number(counts.Open)||0;
 const l1=Number(counts['Under L1 Review'])||0;
 const escalated=Number(counts['Escalated to L2'])||0;
 const l2=Number(counts['Under L2 Review'])||0;
 const resolved=Number(counts.Resolved)||0;
 const active=open+l1+escalated+l2;
 const firstName=String(state.active.display_name||'team').trim().split(/\s+/)[0];
 const metrics=[
  ['Active',active],['Open',open],['Under L1',l1],
  ['Escalated to L2',escalated],['Resolved',resolved],['Total records',total]
 ];
 const recent=rows.length?rows.map(t=>`<li><a href="${host.base}/ticket/${encodeURIComponent(t.id)}"><span class="ft-ticket-id">${h(t.ticket_number||t.id)}</span><span class="ft-dashboard-title">${h(titleOf(t))}</span>${statusBadge(statusOf(t))}<time datetime="${h(t.updated_at)}">${h(friendlyTime(t.updated_at))}</time></a></li>`).join(''):'<li class="ft-dashboard-empty">No tickets have been created in this workspace.</li>';
 const segments=`<span class="ft-open-fill" style="width:${total?Math.round(open/total*100):0}%"></span><span style="width:${total?Math.round(resolved/total*100):0}%"></span>`;
 const statusRows=[['Open',open],['Under L1 Review',l1],['Escalated to L2',escalated],['Under L2 Review',l2],['Resolved',resolved]];
 layout(`${pageHeader(greeting()+', '+firstName,'Current ticket activity in your FuelTrans workspace.')}
  <section class="stat-grid" aria-label="Ticket status summary">${metrics.map(([label,value])=>`<div class="stat-card"><small>${h(label)}</small><strong>${value}</strong></div>`).join('')}</section>
  <div class="ft-dashboard-grid">
   <section class="panel"><div class="panel-header"><h2>Recent Tickets</h2><a href="${host.base}/tickets">View all →</a></div><ul class="ft-dashboard-list">${recent}</ul></section>
   <section class="panel"><div class="panel-header"><h2>Status Distribution</h2></div><div class="ft-distribution-bar" aria-hidden="true">${segments}</div><ul class="ft-distribution">${statusRows.map(([label,value])=>`<li><span>${h(label)}</span><strong>${value}</strong></li>`).join('')}</ul></section>
  </div>`);
}
async function details(id,revision){
 const ticket=await readTicket(state.active.workspace_id,id);
 if(revision!==viewRevision)return;
 const back=knownRoutes.has(state.detailReturn)&&allowRoute(state.detailReturn)?state.detailReturn:'tickets';
 const backLink=`<a href="${host.base}/${back}" class="ft-back-link">${icon('back')}<span>Back to previous view</span></a>`;
 if(!ticket){
  layout(`<div class="ft-detail-page">${backLink}<div class="error-panel"><h2>Ticket unavailable</h2><p>The ticket does not exist or your membership cannot access it.</p></div></div>`);
  return;
 }
 state.detail=ticket;
 const p=ticket.payload||{},v=ticketViewModel(ticket);
 const when=value=>value?longDateTime(value):'—';
 const fact=(label,value,cls='')=>`<div class="${cls}"><dt>${h(label)}</dt><dd>${h(value===null||value===undefined||value===''?'—':value)}</dd></div>`;
 const downtime=p.downtimeMinutes===null||p.downtimeMinutes===undefined||p.downtimeMinutes===''?'—':`${p.downtimeMinutes} min`;
 const operational=p.operationalDate?new Date(p.operationalDate).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'—';
 const incident=[fact('Client',v.client.code),fact('Station',p.stationName),fact('Station ID',p.stationId),fact('System Type',p.systemType),
  fact('Impact Level',p.impactLevel),fact('Priority',v.priority),fact('Reporting Channel',p.reportingChannel),fact('Reporting Shift',p.reportingShift),
  fact('Downtime',downtime),fact('Handover Flag',v.handover?'Yes':'No'),fact('Operational Date',operational),
  p.escalationReason?fact('Escalation Reason',p.escalationReason,'ft-fact-wide'):'',
  p.resolutionDetails?fact('Resolution Details',p.resolutionDetails,'ft-fact-wide'):''].join('');
 const timerCard=(iconName,label,value,caption,running)=>`<div class="ft-timer-card${running?' is-running':''}"><span class="ft-timer-icon">${icon(iconName)}</span><div><small>${h(label)}${running?'<span class="ft-dot is-running" aria-hidden="true"></span>':''}</small><strong>${value}</strong><span>${h(caption)}</span></div></div>`;
 const timers=`<section class="ft-timer-row" aria-label="Ticket timers">
  ${timerCard('clock','Age',trackedTime(ticket,'age'),v.ageRunning?`Time in ${v.status} queue`:'Time from creation to closure',v.ageRunning)}
  ${timerCard('timer','Response Time',v.responseWaiting?'Waiting':trackedTime(ticket,'response'),v.responseLabel,false)}
  ${timerCard('hourglass','Resolution Time',trackedTime(ticket,'resolution'),'Total lifecycle',v.ageRunning)}
 </section>`;
 const remote=v.remoteAccess?`<section class="panel ft-card ft-remote-card"><header class="ft-card-head"><span class="ft-card-icon">${icon('monitor')}</span><div><h2>AnyDesk Remote Access <span class="ft-scope-chip">L1 / L2 / Call Center &amp; Admin</span></h2><p class="muted">${h(v.station)}${v.stationId?` · Site ${h(v.stationId)}`:''} · ${h(v.client.code)}</p></div><button type="button" class="secondary ft-small-button" data-copy-all>${icon('copy')}Copy all</button></header>
  <div class="ft-remote-grid">${[['POS AnyDesk ID','Terminal','monitor',v.remoteAccess.pos,false],['BOS AnyDesk ID','Server','server',v.remoteAccess.bos,false],['Password','','key',v.remoteAccess.password,true]].map(([label,tag,ic,value,secret])=>`<div class="ft-remote-field"><div class="ft-remote-label">${icon(ic)}<span>${h(label)}</span>${tag?`<em>${h(tag)}</em>`:''}${secret&&value?'<button type="button" class="ft-link-button" data-reveal-secret aria-pressed="false">Show</button>':''}</div><div class="ft-remote-value"><code ${secret?'data-secret-value':''} data-copy-value="${h(value)}">${value?(secret?'••••••••':h(groupDigits(value))):'—'}</code>${value?`<button type="button" class="ft-icon-button" data-copy="${h(value)}" aria-label="Copy ${h(label)}">${icon('copy')}</button>`:''}</div></div>`).join('')}</div></section>`:'';
 const description=`<section class="panel ft-card"><header class="ft-card-head ft-card-head-split"><h2>Issue Description</h2>${v.category?`<span class="ft-category-chip">${icon('tag')}${h(v.category)}</span>`:''}</header><p class="description">${h(v.description||'No issue details provided.')}</p></section>`;
 const timeline=activityTimeline(p);
 const timelineItems=timeline.length?timeline.map(item=>`<li class="ft-timeline-item">
   <span class="ft-timeline-icon" aria-hidden="true">${icon(item.type==='comment_added'?'send':item.type==='ticket_claimed'?'user':item.type==='handover_changed'?'flag':'doc')}</span>
   <div class="ft-timeline-body"><div class="ft-timeline-head"><strong>${h(item.title)}</strong>${item.origin?'<span class="ft-badge-origin">Origin</span>':''}${item.latest?'<span class="ft-badge-latest">Latest</span>':''}<time datetime="${h(item.timestamp||'')}">${h(when(item.timestamp))}<span>${item.timestamp?` (${h(relativeAge(item.timestamp))})`:''}</span></time></div>
   ${item.message?`<p class="ft-timeline-message">${h(item.message)}</p>`:''}<p class="ft-timeline-actor">Action by: <strong>${h(item.actor)}</strong></p></div></li>`).join(''):'<li class="ft-timeline-empty">No recorded activity.</li>';
 layout(`<div class="ft-detail-page">
  ${backLink}
  <header class="ft-detail-heading">
   <div>
    <div class="ft-detail-ticket-label"><span class="ft-ticket-number">${h(v.number)}</span>${chip(`ft-chip-priority ft-priority-${h(v.priorityClass)}`,v.priority)}${chip(`ft-chip-status status-${h(v.statusClass)}`,v.status)}</div>
    <h1>${h(v.title)}</h1>
    <p class="muted">${h(v.client.code)} · ${h(v.station)} · ${h(v.createdLong)}</p>
   </div>
   <div class="ft-detail-tools"><button id="ft-print" type="button" class="secondary">${icon('print')}Print</button><button id="refresh" type="button" class="secondary">${icon('refresh')}Refresh</button></div>
  </header>
  ${timers}
  <div class="ft-detail-columns">
   <div class="ft-detail-primary">
    <section class="panel ft-card"><h2>Incident Details</h2><dl class="ft-incident-grid">${incident}</dl></section>
    ${remote}
    ${description}
    ${evidencePanel(ticket)}
    <section class="panel ft-card"><h2>Assignment &amp; Timeline</h2>
     <dl class="ft-incident-grid ft-assignment-grid">${fact('Assigned L1',v.assignedL1||'Unassigned')}${fact('Assigned L2',v.assignedL2)}${fact('Created',v.created)}${fact('L1 Response',when(p.l1ResponseDate))}${fact('L2 Escalation',when(p.l2EscalationDate))}${fact('Closed',when(p.closureDate))}</dl>
     <div class="ft-subsection"><p class="ft-subsection-label">Reporter &amp; Personnel</p><dl class="ft-incident-grid ft-assignment-grid">${fact('Reported By',v.reportedBy)}${fact('Linked Personnel',Array.isArray(p.linkedPersonnel)&&p.linkedPersonnel.length?p.linkedPersonnel.map(x=>x?.name||x).join(', '):'')}</dl></div>
    </section>
    ${pendingTicketReconciliationPanel()}
    <section class="panel ft-card ft-timeline-card"><header class="ft-card-head ft-card-head-split"><div class="ft-card-title">${icon('refresh')}<div><h2>Activity Timeline</h2><p class="muted">Chronological audit — latest event on top, origin at bottom</p></div></div><span class="ft-count-chip">${timeline.length} event${timeline.length===1?'':'s'}</span></header><ol class="ft-timeline">${timelineItems}</ol>
     <details class="ft-history-details"><summary>Server-recorded ticket history</summary><div id="trusted-history"><p class="muted">Loading trusted event history…</p></div></details></section>
   </div>
   <aside class="ft-detail-secondary" aria-label="Ticket workbench">${ticketWorkbench(ticket)}</aside>
  </div>
 </div>`);
 document.getElementById('ft-print').onclick=()=>window.print();
 bindRemoteAccess();
 bindTicketActions(ticket);
 bindEvidence(ticket);
 bindPendingTicketReconciliation();
 void bindDelegation(ticket);
 const historyDetails=document.querySelector('.ft-history-details');
 let historyLoaded=false;
 historyDetails?.addEventListener('toggle',()=>{if(historyDetails.open&&!historyLoaded){historyLoaded=true;void loadTrustedHistory(ticket,revision);}});
}
function bindRemoteAccess(){
 const copy=async(text,button)=>{try{await navigator.clipboard.writeText(text);say('Copied to clipboard.');}catch{say('Clipboard unavailable in this browser.');}};
 for(const button of document.querySelectorAll('[data-copy]'))button.onclick=()=>copy(button.dataset.copy,button);
 const all=document.querySelector('[data-copy-all]');
 if(all)all.onclick=()=>copy([...document.querySelectorAll('.ft-remote-field')].map(field=>`${field.querySelector('.ft-remote-label span').textContent}: ${field.querySelector('[data-copy-value]').dataset.copyValue||'—'}`).join('\n'),all);
 const reveal=document.querySelector('[data-reveal-secret]'),secret=document.querySelector('[data-secret-value]');
 if(reveal&&secret)reveal.onclick=()=>{const show=reveal.getAttribute('aria-pressed')!=='true';reveal.setAttribute('aria-pressed',String(show));reveal.textContent=show?'Hide':'Show';secret.textContent=show?secret.dataset.copyValue:'••••••••';};
}
// Keep the field stable while the client or Station Manager response is pending.
// Client reporters cannot read the workspace registry.
function bindStationPicker27(form,member,currentClient){
 const select=form.querySelector('[data-station-select]');
 const nameField=form.querySelector('[data-station-name]');
 const note=form.querySelector('[data-station-note]');
 const panel=form.querySelector('[data-station-location]');
 if(!select||!nameField||!note)return {refresh(){}};
 const workspaceId=member.workspace_id;
 const showNote=text=>{note.textContent=text;note.hidden=!text;};
 const showPanel=location=>{
  if(!panel)return;
  panel.innerHTML=renderStationLocation(location);
  panel.hidden=!location;
 };
 // CP-FT-CREATE-33: stations come from Station Manager only. A role that cannot
 // read the registry can no longer type one in, so say so plainly and leave the
 // field empty rather than accepting a station that does not exist.
 // Client-organization reporters are deliberately barred from the station
 // registry -- it carries AnyDesk IDs and deployment data, and
 // cp-ft-ui07-real-browser asserts they never call the Station Manager RPC. They
 // keep the typed field; everyone who can read the registry gets the dropdown
 // and cannot type a station at all.
 // CP-FT-CREATE-33: the dropdown never offers "enter manually" -- when the
 // registry answers, only its stations can be chosen. The typed field survives
 // for the cases where there is no dropdown to offer at all: a client reporter,
 // who is deliberately barred from the registry (it carries AnyDesk IDs and
 // deployment data, and cp-ft-ui07 asserts they never call the RPC), and a
 // registry that cannot be read. Removing it there would mean no ticket can be
 // raised during an outage, which is a worse failure than a typed station.
 const manual=form.querySelector('[data-station-manual]');
 const nameRow=form.querySelector('[data-station-name-field]');
 function setManual(active,note){
  if(!manual)return;
  // CP-FT-CREATE-35: the name is typed only in manual mode; otherwise it comes
  // from the chosen station and the Station Location panel shows it.
  if(nameRow)nameRow.hidden=!active;
  select.hidden=active;select.disabled=active||select.disabled;select.required=!active;
  manual.hidden=!active;manual.disabled=!active;manual.required=active;
  nameField.readOnly=!active;
  if(active){nameField.placeholder='Enter station name';showPanel(null);}
  showNote(note);
 }
 if(!STATION_ROLES01.includes(member.role)){
  setManual(true,'Report the station by name; your role does not read the station registry.');
  return {refresh(){}};
 }
 let client=currentClient(),registry=null,failure='',loading=false,retried=false;
 note.setAttribute('aria-live','polite');
 function setName(value){
  nameField.value=value;
  nameField.dispatchEvent(new Event('input',{bubbles:true}));
 }
 function render(){
  if(!form.isConnected||state.active?.workspace_id!==workspaceId)return;
  const options=stationOptionsFor(registry,client);
  const chosen=select.value;
  select.innerHTML=stationSelectOptions(options,findStationOption(options,chosen)?chosen:'');
  select.disabled=!client||loading||!options.length;
  if(!client){
   select.options[0].textContent='Select a client first';
   showNote('');
  }else if(loading){
   select.options[0].textContent='Loading stations…';
   showNote('');
  }else if(failure){
   setManual(true,failure);
   return;
  }else if(!options.length){
   select.options[0].textContent='No stations listed';
   showNote('No '+client+' stations are recorded in Station Manager yet. Add one there first.');
  }else showNote('Stations come from Station Manager.');
  setManual(false,note.textContent);
  showPanel(stationLocationFor(registry,client,select.value));
 }
 select.addEventListener('change',()=>{
  const location=stationLocationFor(registry,client,select.value);
  setName(location?.name||'');
  showPanel(location);
 });
 async function load(){
  if(loading)return;
  loading=true;failure='';render();
  try{registry=parseStationRegistry(await callStationRpc('fueltrans_station_list_v1',{p_workspace_id:workspaceId}),workspaceId);failure='';}
  catch(error){registry=null;failure=registryFallbackNote(error);}
  loading=false;render();
  // One silent retry in place of the removed Retry button: a transient network
  // failure must not strand a form that no longer has a way to type a station.
  if(failure&&!retried){retried=true;setTimeout(()=>{if(form.isConnected&&!registry)void load();},1500);}
 }
 void load();
 return {refresh(){
  if(client===currentClient())return;
  client=currentClient();
  select.value='';
  render();setName('');
 }};
}

// CP-FT-AUDIT-01: Audit Logs over public.fueltrans_activity_v1, the union of the
// role/station audit table and the ticket event log. Where the view is not
// installed yet the page falls back to the audit table alone and says so, so
// merging the frontend before the migration degrades rather than breaks.
const ACTIVITY_FIELDS30='id,source,occurred_at,actor_user_id,event_type,action,subject,ticket_id';
async function auditPage30(ws,pg,limit,revision){
 let rows=[],unified=true;
 try{
  rows=await readCollection('fueltrans_activity_v1',ws,{selectFields:ACTIVITY_FIELDS30,page:pg,limit,extra:{order:'occurred_at.desc'}});
 }catch(error){
  if(!isActivityViewMissing(error))throw error;
  unified=false;
  const legacy=await readCollection('fueltrans_audit_events',ws,{selectFields:'id,actor_user_id,event_type,action,user_name,occurred_at',page:pg,limit,extra:{order:'occurred_at.desc'}});
  rows=legacy.map(r=>({...legacyAuditRow(r),workspace_id:ws}));
 }
 const directory=await loadClaimDirectory28(ws);
 if(revision!==viewRevision)return;
 const names=new Map(directory.map(p=>[p.userId.toLowerCase(),p.name]));
 const items=projectActivity(rows,{names});
 const counts=activityCounts(items);
 const sourceChip=r=>`<span class="ft-chip ft-chip-${r.source==='ticket'?'system':'handover'}">${r.source==='ticket'?'Ticket':'Admin'}</span>`;
 const row=r=>`<tr><td>${h(friendlyTime(r.occurredAt))}</td><td>${sourceChip(r)}</td><td>${h(r.actor)}${r.actorKnown?'':'<small class="muted">unresolved account</small>'}</td><td>${h(r.event)}</td><td>${h(r.action)}${r.subject?`<small class="muted">${h(r.subject)}</small>`:''}</td><td>${r.ticketId?`<a href="${host.base}/ticket/${encodeURIComponent(r.ticketId)}">${h(r.ticketId)}</a>`:'—'}</td></tr>`;
 layout(`${pageHeader('Audit Logs','Every recorded activity in FuelTrans Support, newest first. Server-scoped; access is controlled by Supabase RLS.')}
  ${unified?'':'<p class="notice">Showing administrative events only. The unified activity view is not installed in this workspace yet, so ticket history is not included here.</p>'}
  <section class="stat-grid"><div class="stat-card"><small>Events on this page</small><strong>${counts.total}</strong></div><div class="stat-card"><small>Ticket activity</small><strong>${counts.ticket}</strong></div><div class="stat-card"><small>Administrative</small><strong>${counts.audit}</strong></div></section>
  <div class="panel"><div class="table-wrap"><table><thead><tr><th>Time</th><th>Source</th><th>Actor</th><th>Event</th><th>Detail</th><th>Ticket</th></tr></thead><tbody>${items.map(row).join('')||`<tr><td colspan="6" class="empty">No accessible records.</td></tr>`}</tbody></table></div>
  <div class="pager"><button class="secondary" id="aux-prev" ${pg===0?'disabled':''}>← Previous</button><span>Page ${pg+1}</span><button class="secondary" id="aux-next" ${rows.length<limit?'disabled':''}>Next →</button></div></div>`);
 document.getElementById('aux-prev').onclick=()=>{state.viewPage=Math.max(0,state.viewPage-1);go('audit');};
 document.getElementById('aux-next').onclick=()=>{state.viewPage++;go('audit');};
}

// CP-FT-PRESENCE-29: one session row per mounted tab, refreshed while visible.
// Nothing wrote to fueltrans_sessions before, so the Sessions page was always
// empty. Presence expires from last_activity rather than relying on a clean
// close, which a forced tab close or a lost connection never sends.
let presenceStart29=null,sessionId29=null,sessionTimer29=null,sessionWorkspace29=null;
async function startPresence29(workspaceId,userId){
 if(sessionId29)return;
 sessionId29=newSessionId();sessionWorkspace29=workspaceId;
 try{await startSession29({workspaceId,sessionId:sessionId29,userId});}
 catch{sessionId29=null;sessionWorkspace29=null;return;}
 sessionTimer29=setInterval(()=>{
  if(disposed||document.hidden||!sessionId29)return;
  void touchSession29({workspaceId,sessionId:sessionId29,userId}).catch(()=>{});
 },HEARTBEAT_MS);
}
function stopPresence29(userId){
 if(sessionTimer29!==null)clearInterval(sessionTimer29);
 sessionTimer29=null;
 if(!sessionId29||!sessionWorkspace29)return;
 const workspaceId=sessionWorkspace29,sessionId=sessionId29;
 sessionId29=null;sessionWorkspace29=null;
 void touchSession29({workspaceId,sessionId,userId,ended:true}).catch(()=>{});
}
// One account can have tabs in multiple batches. Use a stable order and a
// single cutoff across the entire refresh, then group before counting.
async function presencePage29(ws,revision){
 const now=Date.now();
 const cutoff=new Date(now-ONLINE_WINDOW_MS).toISOString();
 async function recentRows(){
  await presenceStart29;
  const rows=[],limit=100;
  for(let page=0;revision===viewRevision;page++){
   const batch=await readCollection('fueltrans_sessions',ws,{
    selectFields:'user_id,last_activity,terminated_at',page,limit,
    extra:{order:'session_id.asc',terminated_at:'is.null',last_activity:'gte.'+cutoff}
   });
   for(const row of batch)if(sessionState(row,now)==='online')rows.push(row);
   if(batch.length<limit)break;
  }
  return rows;
 }
 const [rows,directory]=await Promise.all([
  recentRows(),readRoster01(ws).then(roster=>{ownRosterLoaded01=true;return roster.members;}).catch(()=>[])
 ]);
 if(revision!==viewRevision)return;
 const {people}=summarizePresence(rows,{now,directory});
 const person=p=>`<tr><td>${h(p.name||p.userId)}${p.userId===state.user.id?' <span class="muted">(you)</span>':''}</td><td>${h(p.role?roleLabel01(p.role):'—')}</td><td>${h(sinceLabel(p.lastActivity,now))}</td></tr>`;
 layout(`${pageHeader('Sessions','Accounts active in FuelTrans Support within the last five minutes. Each account appears once.')}
  <section class="panel" data-online-accounts>
   <h2><span class="ft-presence is-on" aria-hidden="true"></span> Online now (${people.length})</h2>
   <div class="table-wrap"><table><thead><tr><th>Member</th><th>FuelTrans role</th><th>Last seen</th></tr></thead>
   <tbody>${people.map(person).join('')||'<tr><td colspan="3" class="empty">No accounts are online right now.</td></tr>'}</tbody></table></div>
  </section>`);
}

function createForm(){
 const m=state.active;if(!canCreate(m)){say('Not allowed to create tickets.');return;}
 const forced=clientForMembership(m);
 layout(`${pageHeader('Create New Ticket','Submit a support request for station technical issues.')}<section class="panel source-create-panel">${renderCreateTicketForm({forced})}${pendingTicketReconciliationPanel()}</section>`);
 bindPendingTicketReconciliation();
 const form=document.getElementById('ticket-form');let step=0;const stages=[...form.querySelectorAll('[data-create-stage]')];
 const clientSelect=form.elements.client;
 const syncClientCards=()=>{for(const button of form.querySelectorAll('[data-client-choice]')){
  button.setAttribute('aria-pressed',String(button.dataset.clientChoice===clientSelect.value));
 }};
 for(const button of form.querySelectorAll('[data-client-choice]'))button.onclick=()=>{
  if(forced)return;
  clientSelect.value=button.dataset.clientChoice;
  clientSelect.dispatchEvent(new Event('change',{bubbles:true}));
 };
 clientSelect.addEventListener('change',syncClientCards);
 syncClientCards();
 // CP-FT-TICKET-ID-39 / CP-FT-UI-27: the next CLIENT_TAG-YEAR-INDEX reference pops into
 // the Ticket ID box as soon as a client is chosen (Philippine-time year; first
 // ticket of a client in a year is -001). It comes from the database counter the
 // insert trigger uses, refreshes while the form is open, and the database still
 // assigns the real ID on insert, so a stale preview can never duplicate.
 const idInput=form.querySelector('[data-ticket-id-preview]'),idHelp=form.querySelector('[data-ticket-id-help]');
 const idWorkspace=m.workspace_id;
 let idRun=0,idTimer=null;
 const showTicketId=value=>{
  const changed=idInput.value!==value;
  idInput.value=value;
  idInput.classList.toggle('is-generated',/^[A-Z]{3}-\d{4}-\d{3,}$/.test(value));
  if(changed&&idInput.classList.contains('is-generated')){idInput.classList.remove('is-popped');void idInput.offsetWidth;idInput.classList.add('is-popped');}
 };
 const previewTicketId27=async()=>{
  const client=clientSelect.value,run=++idRun;
  if(!client){showTicketId('Auto-generated');idHelp.textContent='Format: UNI / ARA / REP / PET-'+manilaYear()+'-001. Appears as soon as a client is selected.';return;}
  if(!idInput.classList.contains('is-generated'))idHelp.textContent='Generating…';
  try{
   const {ticketNumber,exact}=await previewTicketId(c=>readNextTicketNumber(idWorkspace,c),select,client);
   if(run!==idRun||!form.isConnected)return;
   showTicketId(ticketNumber||'Auto-generated');
   idHelp.textContent=ticketNumber?(exact?'Next '+client+' ticket ID (Philippine time). Reserved when you submit.':'Estimated next '+client+' ticket ID. The database confirms it on submit.'):'Assigned automatically when the ticket is submitted.';
  }catch{if(run===idRun){showTicketId('Auto-generated');idHelp.textContent='Assigned automatically when the ticket is submitted.';}}
 };
 clientSelect.addEventListener('change',previewTicketId27);
 previewTicketId27();
 // Someone else may create a ticket while this form is open: keep the preview current.
 clearInterval(ticketIdTimer27);
 ticketIdTimer27=idTimer=setInterval(()=>{
  if(disposed||!form.isConnected){clearInterval(idTimer);return;}
  if(clientSelect.value&&!document.hidden)previewTicketId27();
 },30000);
 const stationPicker=bindStationPicker27(form,m,()=>clientSelect.value);
 clientSelect.addEventListener('change',()=>stationPicker.refresh());
 const critical=form.querySelector('#critical-create-fields');const criticalInputs=[...critical.querySelectorAll('input,textarea')];
 const showCritical=()=>{
  const enabled=form.elements.priority.value==='Critical';
  if(critical.hidden===enabled)critical.hidden=!enabled;
  for(const el of criticalInputs)if(el.required!==enabled)el.required=enabled;
 };
 const evidencePicker=form.querySelector('#create-evidence-files');
 const selectedEvidence=()=>validateCreateEvidence(evidencePicker.files);
 // Avoid repeating the same live announcement when unrelated fields change.
 function announce(id,message){
  const element=document.getElementById(id);
  if(element.textContent!==message)element.textContent=message;
 }
 evidencePicker.addEventListener('change',()=>{
  try{
   const files=selectedEvidence();
   evidencePicker.removeAttribute('aria-invalid');
   announce('create-evidence-status',files.length?
    String(files.length)+' file(s) selected, '+files.reduce((n,f)=>n+f.size,0)+' bytes. Not uploaded yet.':
    'No attachments selected.');
  }catch(error){
   evidencePicker.setAttribute('aria-invalid','true');
   announce('create-evidence-status','Invalid selection: '+error.message);
  }
 });
 const readInput=()=>{const f=Object.fromEntries(new FormData(form));if(forced)f.client=forced;f.handoverFlag=false;return f;};
 const syncStep=()=>{stages.forEach((stage,i)=>{const show=i===step;if(show&&stage.hidden){stage.classList.remove('is-entering');void stage.offsetWidth;stage.classList.add('is-entering');}stage.hidden=!show;});document.getElementById('source-step-progress').querySelectorAll('[data-stage-label]').forEach((label,i)=>{label.classList.toggle('current',i===step);label.querySelector('button').setAttribute('aria-current',i===step?'step':'false');});document.getElementById('create-back').disabled=step===0;document.getElementById('create-next').hidden=step===stages.length-1;document.getElementById('create-submit').hidden=step!==stages.length-1;document.getElementById('source-create-step-count').textContent=`Step ${step+1} of ${stages.length}`;};
 // Capture creator context independently of the removed private draft controls.
 const createWorkspace=m.workspace_id,createUser=state.user.id,createView=viewRevision;
 let submitted=false;
 const stillHere=()=>!submitted&&state.route==='create-ticket'&&state.active?.workspace_id===createWorkspace&&state.user?.id===createUser&&viewRevision===createView&&form.isConnected;
 const checkDuplicates=async(valid)=>{
  const rows=await findActiveTicketDuplicates({workspaceId:createWorkspace,client:valid.client,stationId:valid.stationId,systemType:valid.systemType});
  if(!stillHere())throw Error('Form context changed during duplicate lookup.');
  return rows;
 };
 const choices=form.querySelectorAll('[data-choice-field]');
 function syncChoices(){
  for(const button of choices){
   const pressed=String(form.elements[button.dataset.choiceField].value===button.dataset.choiceValue);
   if(button.getAttribute('aria-pressed')!==pressed)button.setAttribute('aria-pressed',pressed);
  }
 }
 for(const button of choices)button.onclick=()=>{
  const field=form.elements[button.dataset.choiceField];
  field.value=button.dataset.choiceValue;
  field.dispatchEvent(new Event('change',{bubbles:true}));
 };
 // CP-FT-CREATE-36: a step shows its check once every control in it that takes
 // part in validation is valid and every required one has a value -- and loses
 // it the moment one is cleared, as in the original.
 function stepComplete(stage){
  for(const el of stage.querySelectorAll('input,select,textarea')){
   if(!el.willValidate)continue;
   if(!el.validity.valid)return false;
   if(el.required&&!String(el.value||'').trim())return false;
  }
  return true;
 }
 function syncStepChecks(){
  const labels=document.getElementById('source-step-progress')?.querySelectorAll('[data-stage-label]')||[];
  stages.forEach((stage,i)=>{
   const done=stepComplete(stage);
   const label=labels[i];if(!label)return;
   if(label.classList.contains('completed')!==done)label.classList.toggle('completed',done);
   label.querySelector('button')?.setAttribute('aria-label',`Step ${i+1}: ${SOURCE_CREATE_STEPS[i]}${done?' (complete)':''}`);
  });
 }
 function syncSubmission(){
  showCritical();syncChoices();syncStepChecks();
  let message='All steps are complete. Ready to submit.',valid=false;
  try{
   const v=validateSourceTicketDraft(readInput(),state.active);
   const stations=validateBatchStations({stationId:v.stationId,stationName:v.stationName});
   for(const station of stations)stationTicketTitle(v.name,station);
   selectedEvidence();
   if([...form.elements].some(el=>el.willValidate&&!el.validity.valid))throw Error('Check the entered field values.');
   valid=true;
  }catch(error){message='Complete all steps to enable submission. '+error.message;}
  const pending=pendingUncertainTicket?.workspaceId===createWorkspace&&pendingUncertainTicket?.userId===createUser;
  const submit=document.getElementById('create-submit');
  const disabled=Boolean(!valid||state.busy||submitted||pending);
  if(submit.disabled!==disabled)submit.disabled=disabled;
  // Submit greens itself through #create-submit:not(:disabled); only the new
  // visible hint needs a state class.
  document.getElementById('create-submit-status')?.classList.toggle('is-ready',valid&&!pending&&!submitted);
  announce('create-submit-status',pending?'Verify the previous uncertain submission before creating another ticket.':
   submitted?'Ticket submission has been processed.':state.busy?'Verifying and submitting ticket…':message);
  announce('create-description-count',form.elements.description.value.length+' characters');
 }
 const navigate=(next)=>{step=Math.max(0,Math.min(stages.length-1,next));syncStep();syncSubmission();document.getElementById('create-heading-'+step).focus();};
 for(const button of document.querySelectorAll('[data-go-step]'))button.onclick=()=>navigate(Number(button.dataset.goStep));
 form.addEventListener('input',syncSubmission);
 form.addEventListener('change',syncSubmission);
 document.getElementById('create-back').onclick=()=>navigate(step-1);
 document.getElementById('create-next').onclick=()=>navigate(step+1);
 showCritical();syncStep();syncSubmission();
 form.onsubmit=async e=>{e.preventDefault();if(step!==stages.length-1||state.busy||submitted)return;syncSubmission();if(document.getElementById('create-submit').disabled)return;
 if(pendingUncertainTicket?.workspaceId===createWorkspace&&pendingUncertainTicket?.userId===createUser){say('A previous ticket submission is uncertain. Use the read-only verification control; do not create another ticket yet.');return;}
 showCritical();const submitInput=readInput(),pendingEvidence=selectedEvidence();const btn=document.getElementById('create-submit');state.busy=true;syncSubmission();say('Verifying active FuelTrans membership and saving ticket…');try{
  const member=await readFreshFuelTransMembership(state.active.workspace_id,state.user.id);
  if(!canCreate(member))throw Error('Ticket creation access was revoked.');
  const valid=validateSourceTicketDraft(submitInput,member);
  if(member.workspace_id!==createWorkspace||state.user.id!==createUser)throw Error('Ticket creator context changed.');
  const stations=validateBatchStations({stationId:valid.stationId,stationName:valid.stationName});
  for(const station of stations)stationTicketTitle(valid.name,station);
  const found=[];for(const station of stations)found.push(...await checkDuplicates({...valid,...station}));
  if(found.length&&!confirm(`${found.length} potentially duplicate active ticket(s) detected for the selected stations. Proceed with ticket creation?`)){say('Submission cancelled.');return;}
  const result=await runSequentialTicketBatch({stations,
   prepare:async(station)=>{
    if(!stillHere())throw Error('Creator workspace/identity or form context changed.');
    const current=await readFreshFuelTransMembership(createWorkspace,createUser);
    if(!stillHere())throw Error('Creator context changed during membership verification.');
    if(!canCreate(current))throw Error('FuelTrans creation access revoked during batch.');
    const entry=validateSourceTicketDraft({...submitInput,...station,title:stationTicketTitle(submitInput.title,station)},current);
    const id=crypto.randomUUID(),now=new Date().toISOString();
    return buildSourceTicketRecord(entry,current,state.user,{id,now});
   },insert:insertTicket,
   onProgress:()=>{submitted=true;},
   afterInsert:async(saved)=>{
    window.dispatchEvent(new Event('apsyntra:fueltrans:created'));
    const evidence=await uploadCreatedTicketEvidence({workspaceId:createWorkspace,ticketId:saved.id,files:pendingEvidence,upload:async(ws,id,file)=>{const live=await readFreshFuelTransMembership(ws,createUser);if(!canCreate(live))throw Error('FuelTrans creation rights revoked.');return uploadEvidence(ws,id,file);}});
    return evidence.failed>0?creationEvidenceMessage(evidence):null;
   }});
  if(result.failure?.stage==='insert_uncertain'){pendingUncertainTicket=validateUncertainReceipt(result.failure.receipt);}
  const message=batchOutcomeMessage(result);
  if(result.confirmed.length){
   const saved=result.confirmed[result.confirmed.length-1];postCreateNotice={ticketId:saved.ticketId,message};say(message);location.hash=`ticket/${encodeURIComponent(saved.ticketId)}`;
  }else{say(message);if(result.failure?.stage==='insert_uncertain'){submitted=true;btn.disabled=true;const wrapper=form.parentElement;wrapper.insertAdjacentHTML('beforeend',pendingTicketReconciliationPanel());bindPendingTicketReconciliation();}}

 }catch(err){say(err.message);}finally{state.busy=false;if(btn.isConnected)syncSubmission();}};
}

// CP-FT-ROLES-01: Shift Handover roster and System Admin role configuration.
// Both read the Supabase roster (fueltrans_role_roster_v1); CRM profile pictures
// are hydrated by the host after each render.
let handoverTick01=null,ownMember01=null,ownRosterLoaded01=false;
// The signed-in member's CRM profile picture in the sidebar and toolbar (initials until loaded).
function ownAvatar01(initials,cls){
 const m=ownMember01;
 if(!m?.avatarPath)return cls?`<span class="${cls}" aria-hidden="true">${h(initials)}</span>`:h(initials);
 return `<span class="${cls||'ft-toolbar-photo'} ft-own-avatar">${avatar01({...m,name:m.name},'sm')}</span>`;
}
function refreshOwnAvatar01(){
 for(const slot of document.querySelectorAll('.ft-sidebar-footer .ft-avatar, .ft-toolbar-avatar')){
  const isFooter=slot.classList.contains('ft-avatar');
  const initials=slot.textContent.trim();
  if(isFooter)slot.outerHTML=ownAvatar01(initials,'ft-avatar');else slot.innerHTML=ownAvatar01(initials,'');
 }
 hydrateAvatars01();
}
const roleUi01={filter:'all',search:''};
async function readRoster01(ws){
 if(clientForMembership(state.active))return {canManage:false,members:[]};
 const roster=normalizeRoster01(await callRoleRpc('fueltrans_role_roster_v1',{p_workspace_id:ws}),ws);const own=roster.members.find(m=>m.userId===state.user?.id);if(own)ownMember01=own;return roster;}
function hydrateAvatars01(){try{const job=host.hydrateAvatars?.(root);if(job?.catch)job.catch(()=>{});}catch{/* initials stay */}}
async function shiftHandover01(r,revision){
 const ws=state.active.workspace_id;
 const q=buildWorkflowQuery({workspaceId:ws,route:r,page:state.workflowPage,limit:25});
 // CP-FT-SHIFT-ATTENDANCE-47: who is on shift comes from TimeTracker clock-ins.
 // CP-FT-UI-27: v2 adds approved leave and overtime-aware availability; v1 is the fallback.
 const missingFn=(error,name)=>new RegExp(name+'|PGRST202|42883|does not exist|Could not find the function','i').test(String(error?.message||error?.code||''));
 const readAttendance47=()=>callRoleRpc('fueltrans_shift_attendance_v2',{p_workspace_id:ws})
  .catch(error=>{if(missingFn(error,'fueltrans_shift_attendance_v2'))return callRoleRpc('fueltrans_shift_attendance_v1',{p_workspace_id:ws});throw error;})
  .then(data=>({attendance:normalizeShiftAttendance47(data,ws),attendanceError:''}))
  .catch(error=>{
   const missing=missingFn(error,'fueltrans_shift_attendance_v1');
   const detail=String(error?.message||'').slice(0,160);
   return {attendance:null,attendanceError:missing?'The TimeTracker attendance link is not installed yet.':`TimeTracker attendance could not be read${detail?` (${detail})`:''}.`};
  });
 const [{rows,totalRange},roster,{attendance,attendanceError}]=await Promise.all([listTickets(q),readRoster01(ws).catch(()=>({canManage:false,members:[]})),readAttendance47()]);
 if(revision!==viewRevision)return;
 const total=parseTotal(totalRange,rows.length);
 const pager=total>25?`<div class="pager"><button id="workflow-prev" class="secondary" ${state.workflowPage===0?'disabled':''}>← Previous</button><span>${state.workflowPage*25+1}–${Math.min((state.workflowPage+1)*25,total)} / ${total}</span><button id="workflow-next" class="secondary" ${(state.workflowPage+1)*25>=total?'disabled':''}>Next →</button></div>`:'';
 layout(renderShiftHandover01({roster,attendance,attendanceError,shift:shiftState01(),flaggedCount:total,flaggedHtml:`<div class="ft-list-page ft-workflow-panel">${ticketCardList(rows,state.workflowPage*25,'No tickets are flagged for handover.')}${pager}</div>`,queueHref:`${host.base}/tickets`,currentUserId:state.user.id})+renderHandoverRoleManager28(roster,state.user.id));
 bindTicketCards();
 bindHandoverRoles28(roster,r);
 const prev=document.getElementById('workflow-prev'),next=document.getElementById('workflow-next');
 if(prev)prev.onclick=()=>{state.workflowPage=Math.max(0,state.workflowPage-1);go(r);};
 if(next)next.onclick=()=>{state.workflowPage++;go(r);};
 clearInterval(handoverTick01);
 handoverTick01=setInterval(()=>{
  const el=document.querySelector('[data-handover-countdown]');
  if(disposed||!el){clearInterval(handoverTick01);handoverTick01=null;return;}
  el.textContent=shiftState01().countdown;
 },1000);
}
async function roleConfiguration01(revision){
 if(!mayReadAdministration(state.active))throw Error('Administrator access required.');
 const ws=state.active.workspace_id;
 const roster=await readRoster01(ws);if(revision!==viewRevision)return;
 // Keep the toolbar and editable rows mounted during local filtering.
 layout(`${pageHeader('Users & Roles','Assign FuelTrans Support roles to APSYNTRA CRM workspace members.')}${renderRoleConfiguration01(roster,state.user.id)}<p class="muted"><a href="${host.base}/memberships">Client &amp; membership status →</a></p>`);
 const members=new Map(roster.members.map(m=>[m.userId,indexRoleMember01(m)]));
 const rows=document.querySelectorAll('[data-role-member]');
 const empty=document.querySelector('[data-role-empty]');
 const filters=document.querySelectorAll('[data-role-filter]');
 const search=document.getElementById('ft-role-search');
 function filterRows(){
  const query=roleUi01.search.trim().toLowerCase();
  let count=0;
  for(const row of rows){
   const visible=matchesRoleMember01(members.get(row.dataset.roleMember),roleUi01.filter,query);
   if(visible)count++;
   if(row.hidden===visible)row.hidden=!visible;
  }
  if(empty.hidden!==(count>0))empty.hidden=count>0;
 }
 function setFilter(filter){
  roleUi01.filter=filter;
  for(const button of filters){
   const active=button.dataset.roleFilter===filter;
   button.classList.toggle('is-active',active);
   if(button.getAttribute('aria-pressed')!==String(active))button.setAttribute('aria-pressed',String(active));
  }
  filterRows();
 }
 for(const button of filters)button.onclick=()=>setFilter(button.dataset.roleFilter);
 search.value=roleUi01.search;
 search.oninput=()=>{roleUi01.search=search.value;filterRows();};
 setFilter(roleUi01.filter);
 for(const form of document.querySelectorAll('.ft-role-form')){
  const member=members.get(form.dataset.roleUser)?.member;if(!member)continue;
  const submit=form.querySelector('button');
  form.elements.role.onchange=()=>{submit.disabled=form.elements.role.value===(member.enabled?member.role:'');};
  form.onsubmit=async e=>{
   e.preventDefault();if(state.busy||!member)return;
   const next=form.elements.role.value||null;
   if(!confirm(next?`Set ${member.name} as ${roleLabel01(next)}?`:`Remove FuelTrans access for ${member.name}?`))return;
   state.busy=true;submit.disabled=true;
   try{
    if(state.active?.workspace_id!==ws)throw Error('Workspace changed.');
    await callRoleRpc('fueltrans_role_assign_v1',{p_workspace_id:ws,p_target_user_id:member.userId,p_role:next,p_expected_updated_at:member.updatedAt});
    state.busy=false;await go('users',{preserveNotice:true});
    say(next?`${member.name} is now ${roleLabel01(next)}.`:`FuelTrans access removed for ${member.name}.`);
   }catch(err){say(err.message);if(submit.isConnected)submit.disabled=false;}
   finally{state.busy=false;}
  };
 }
}

// CP-FT-UI-28: add / reassign / remove Shift Handover roles. Saves through the
// audited fueltrans_role_assign_v1 (optimistic concurrency) and re-renders the
// handover at once with a fresh roster and TimeTracker attendance.
function bindHandoverRoles28(roster,route){
 const dialog=document.getElementById('ft-handover-roles'),open=document.querySelector('[data-handover-manage]');
 if(!dialog||!open||!roster.canManage)return;
 const feedback=dialog.querySelector('[data-hrm-feedback]');
 const label=role=>(HANDOVER_ROLES28.find(x=>x[0]===role)||[])[1]||roleLabel01(role);
 open.onclick=()=>{dialog.showModal();dialog.querySelector('select[name="userId"]')?.focus();};
 dialog.querySelector('[data-hrm-close]').onclick=()=>dialog.close();
 dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
 const save=async(userId,role,control)=>{
  const member=roster.members.find(m=>m.userId===userId);
  if(!handoverManageable28(member,state.user.id)){feedback.textContent='This person cannot be changed here.';return;}
  if(state.busy)return;
  const ws=state.active.workspace_id;
  state.busy=true;for(const c of dialog.querySelectorAll('button,select'))c.disabled=true;feedback.textContent='Saving…';
  try{
   await callRoleRpc('fueltrans_role_assign_v1',{p_workspace_id:ws,p_target_user_id:member.userId,p_role:role,p_expected_updated_at:member.updatedAt});
   state.busy=false;if(dialog.open)dialog.close();
   await go(route,{preserveNotice:true});
   say(role===HANDOVER_REMOVED_ROLE28?`${member.name} was removed from Shift Handover (FuelTrans access kept).`:`${member.name} is now ${label(role)}.`);
  }catch(err){
   feedback.textContent=/PT409|changed since/i.test(String(err?.code||err?.message))?'Someone changed this role a moment ago. Close and reopen to see the latest roles.':err.message;
   for(const c of dialog.querySelectorAll('button,select'))c.disabled=false;control?.focus();
  }finally{state.busy=false;}
 };
 dialog.querySelector('[data-hrm-add]').onsubmit=e=>{
  e.preventDefault();const d=new FormData(e.currentTarget);
  const userId=String(d.get('userId')||''),role=String(d.get('role')||'');
  if(!userId||!HANDOVER_ROLES28.some(x=>x[0]===role)){feedback.textContent='Choose an employee and a role.';return;}
  void save(userId,role,e.currentTarget.querySelector('select'));
 };
 for(const sel of dialog.querySelectorAll('[data-hrm-reassign]'))sel.onchange=()=>void save(sel.dataset.hrmReassign,sel.value,sel);
 for(const b of dialog.querySelectorAll('[data-hrm-remove]'))b.onclick=()=>{
  const m=roster.members.find(x=>x.userId===b.dataset.hrmRemove);
  if(m&&confirm(`Remove ${m.name} from Shift Handover? They keep FuelTrans access and can be added back any time.`))void save(m.userId,HANDOVER_REMOVED_ROLE28,b);
 };
}

function delegationPanel(t){
 if(!canDelegate(state.active,t,'L1')&&!canDelegate(state.active,t,'L2'))return '';
 return `<section class="panel ft-card ft-side-card ft-delegation-panel" id="delegation-panel"><h2>${icon('transfer')}Transfer Responsibility</h2><p class="muted">Assign this ticket to an eligible L1 or L2 engineer. The engineer accepts it from the ticket; assignment alone does not start the response timer.</p><div id="delegation-body" role="status">Loading active, role-matched engineers…</div></section>`;
}
async function readEligibleDelegates(ws,level){
 const role=level==='L1'?'global_l1_support':'local_l2_support',out=[];
 for(let page=0;page<5;page++){
  const rows=await readCollection('fueltrans_memberships',ws,{selectFields:'workspace_id,user_id,role,client_code,enabled,status,display_name,email',page,limit:100,extra:{role:`eq.${role}`,enabled:'eq.true',status:'eq.active',order:'user_id.asc'}});
  out.push(...rows);if(rows.length<100)return out;
 }
 throw Error('Too many eligible operators to list safely; refine membership provisioning.');
}
async function bindDelegation(t){
 const target=document.getElementById('delegation-body');if(!target)return;
 const levels=['L1','L2'].filter(level=>canDelegate(state.active,t,level));
 try{
  const rosters=await Promise.all(levels.map(level=>readEligibleDelegates(t.workspace_id,level)));
  if(!target.isConnected||state.active?.workspace_id!==t.workspace_id||state.detail?.id!==t.id)return;
  target.innerHTML=levels.map((level,i)=>`<form class="delegation-form" data-delegate="${level}"><label><span class="ft-visually-hidden">${level} engineer</span><select name="userId" required><option value="">Select target ${level} engineer…</option>${rosters[i].map(m=>`<option value="${h(m.user_id)}">${h(m.display_name||m.email||m.user_id)}</option>`).join('')}</select></label><button type="submit" class="ft-wide-button" ${rosters[i].length?'':'disabled'}>${icon('transfer')}Assign ${level} engineer</button></form>`).join('');
  for(const form of target.querySelectorAll('[data-delegate]'))form.onsubmit=async e=>{
   e.preventDefault();if(state.busy)return;
   const level=form.dataset.delegate,assignee=rosters[levels.indexOf(level)].find(m=>m.user_id===form.elements.userId.value);
   const button=form.querySelector('button');button.disabled=true;state.busy=true;
   try{
    if(!assignee)throw Error('Choose a valid operator.');
    // Revalidate live membership and ticket state; optimistic write also rejects stale ticket timestamp.
    const latest=await readTicket(t.workspace_id,t.id);
    const validMembers=await readEligibleDelegates(t.workspace_id,level);
    const fresh=validMembers.find(m=>m.user_id===assignee.user_id);
    if(!fresh||!latest||state.active?.workspace_id!==t.workspace_id)throw Error('Assignment no longer available. Refresh.');
    if(latest.updated_at!==t.updated_at)throw Error('Ticket changed. Refresh before delegating.');
    const actingMembership=await readFreshFuelTransMembership(t.workspace_id,state.user.id);
    if(actingMembership.role!==state.active.role||actingMembership.workspace_id!==state.active.workspace_id)throw Error('Your FuelTrans permissions changed. Refresh and retry.');
    const next=buildDelegation(latest,actingMembership,state.user,fresh,level);
    await updateTicket({workspaceId:t.workspace_id,id:t.id,expectedUpdatedAt:t.updated_at,patch:{updated_at:next.updated_at,status:next.status,archived:next.archived,assigned_l1:next.assigned_l1,assigned_l2:next.assigned_l2,payload:next.payload}});
    await go(`ticket/${t.id}`);say(`${level} operator delegated. Awaiting acceptance.`);
   }catch(err){say(err.message);}finally{state.busy=false;if(button.isConnected)button.disabled=false;}
  };
 }catch(err){if(target.isConnected)target.textContent=err.message;}
}
function ticketWorkbench(t){
 const m=state.active,uid=state.user.id;
 const cards=[];
 const reasonDialog=`<dialog id="workflow-reason-dialog" class="ft-workflow-reason-dialog" aria-labelledby="workflow-reason-title" aria-describedby="workflow-reason-help"><form id="workflow-reason-form"><h2 id="workflow-reason-title">Ticket workflow details</h2><p id="workflow-reason-help" class="muted">Provide the information required to continue this ticket.</p><label id="workflow-reason-label"><span id="workflow-reason-label-text">Details</span><textarea id="workflow-reason-text" name="reason" required rows="5" maxlength="4000"></textarea></label><p id="workflow-reason-error" role="alert"></p><div class="button-row"><button type="button" class="secondary" id="workflow-reason-cancel">Cancel</button><button type="submit" id="workflow-reason-submit">Continue</button></div></form></dialog>`;
 const flagged=t.payload?.handoverFlag===true;
 if(canHandover(m,t)||flagged){
  cards.push(`<section class="panel ft-card ft-side-card ft-handover-card"><h2>${icon('flag')}Shift Handover</h2><p class="muted">${flagged?'This ticket is flagged for the incoming shift team.':'Flag this ticket for the incoming shift team.'}</p>${canHandover(m,t)?`<button type="button" class="ft-handover-button${flagged?' is-flagged':''}" data-ticket-action="handover">${icon('flag')}${flagged?'Clear handover flag':'Flag for handover'}</button>`:''}<p class="ft-side-note"><span class="ft-dot is-running" aria-hidden="true"></span>Current: <strong>${h(activeShift().split(' · ')[0])}</strong> (${h(activeShift().split(' · ')[1]||'')})</p></section>`);
 }
 const claims=[
  ...(canClaim(m,t,'L1')?[['claim-l1','Claim Ticket (Support Engineer)']]:[]),
  ...(canClaim(m,t,'L2')?[['claim-l2','Claim Ticket (L2 Engineer)']]:[]),
  ...(canAcceptAssigned(m,t,'L1',uid)?[['accept-l1','Accept my L1 assignment']]:[]),
  ...(canAcceptAssigned(m,t,'L2',uid)?[['accept-l2','Accept my L2 assignment']]:[])
 ];
 if(canOperate(m)){
  const v=ticketViewModel(t);
  const holder=t.assigned_l2?`Assigned to <strong>${h(v.assignedL2)}</strong> (L2).`:t.assigned_l1?`Assigned to <strong>${h(v.assignedL1)}</strong> (L1).`:'';
  const text=t.status==='Resolved'?'This ticket is resolved.':claims.length?(holder?`${holder} You can accept or claim the open level to take ownership and start the response timer.`:'This ticket is currently unassigned. Both L1 and L2 engineers can claim it to take ownership and start the response timer.'):(holder||'This ticket is currently unassigned. Only L1/L2 engineers configured in Role Configuration can claim it.');
  cards.push(`<section class="panel ft-card ft-side-card"><h2>${icon('user')}Claim Ticket</h2><p class="muted">${text}</p>${claims.map(([code,label])=>`<button type="button" class="ft-wide-button" data-ticket-action="${h(code)}">${icon('user')}${h(label)}</button>`).join('')}</section>`);
 }
 const transitions=STATUS.filter(s=>canTransition(m,t,s));
 const workflowButtons=[
  ...transitions.map(s=>[`status:${s}`,s==='Resolved'?'Resolve Ticket':s==='Escalated to L2'?'Escalate to L2':`Move to ${s}`,s==='Resolved'?'check':'transfer']),
  ...(canArchive(m,t)?[['archive','Archive resolved ticket','doc']]:[])
 ];
 if(canOperate(m))cards.push(`<section class="panel ft-card ft-side-card ft-ticket-actions"><h2>Workflow Action</h2>${workflowButtons.length?workflowButtons.map(([code,label,ic])=>`<button type="button" class="ft-wide-button${code==='status:Resolved'?'':' secondary'}" data-ticket-action="${h(code)}">${icon(ic)}${h(label)}</button>`).join(''):`<p class="muted">${t.status==='Resolved'?'No further workflow actions for this ticket.':'Claim or accept this ticket to escalate or resolve it.'}</p>`}</section>`);
 cards.push(delegationPanel(t));
 if(canOperate(m)&&!t.archived)cards.push(`<section class="panel ft-card ft-side-card"><h2>${icon('send')}Add Message</h2><form id="ticket-note" class="ft-message-form"><label class="ft-visually-hidden" for="ticket-note-text">Troubleshooting note or update</label><textarea id="ticket-note-text" name="note" required minlength="3" maxlength="2000" rows="4" placeholder="Enter a troubleshooting note or update..."></textarea><button type="submit" class="ft-wide-button">${icon('send')}Add message</button></form></section>`);
 if(permitted(m)&&TICKET_DELETION_ROLES.includes(m.role))cards.push(`<section class="panel ft-card ft-side-card ft-danger-card"><h2>${icon('trash')}Danger Zone</h2><p class="muted">Remove this ticket from active views. The ticket, its history and evidence are retained for administrator restoration.</p><button type="button" class="ft-danger-button" data-ticket-action="delete-recoverable">${icon('trash')}Delete ticket</button></section>`);
 return cards.join('')+(transitions.some(s=>s==='Resolved'||s==='Escalated to L2')?reasonDialog:'');
}
function openWorkflowReasonDialog(status){
 const dialog=document.getElementById('workflow-reason-dialog');
 const form=document.getElementById('workflow-reason-form');
 const textarea=document.getElementById('workflow-reason-text');
 const isResolution=status==='Resolved';
 if(!dialog||!form||!textarea)return;
 dialog.dataset.status=status;textarea.minLength=isResolution?15:3;textarea.maxLength=isResolution?4000:500;
 document.getElementById('workflow-reason-title').textContent=isResolution?'Resolve Ticket':'Escalate Ticket to L2';
 document.getElementById('workflow-reason-help').textContent=isResolution?'Document the root cause and corrective action. At least 15 characters are required.':'Explain why this ticket needs L2 support. Provide a reason of at least 3 characters.';
 document.getElementById('workflow-reason-label-text').textContent=isResolution?'Resolution Details *':'Escalation Reason *';
 document.getElementById('workflow-reason-submit').textContent=isResolution?'Resolve Ticket':'Escalate to L2';
 document.getElementById('workflow-reason-error').textContent='';
 dialog.showModal();textarea.focus();
}
function bindTicketActions(t){
 for(const btn of document.querySelectorAll('[data-ticket-action]'))btn.onclick=()=>{
  const action=btn.dataset.ticketAction;
  if(action==='status:Resolved'||action==='status:Escalated to L2')openWorkflowReasonDialog(action.slice(7));
  else submitTicketAction(t,action);
 };
 const dialog=document.getElementById('workflow-reason-dialog');
 const form=document.getElementById('workflow-reason-form');
 if(dialog&&form){
  dialog.oncancel=()=>{dirtyControlTracker.clearWithin(form);form.reset();};
  document.getElementById('workflow-reason-cancel').onclick=()=>{
   dialog.close();dirtyControlTracker.clearWithin(form);form.reset();
  };
  form.onsubmit=e=>{
   e.preventDefault();const status=dialog.dataset.status;
   const text=String(new FormData(form).get('reason')||'').trim();
   const minimum=status==='Resolved'?15:3,maximum=status==='Resolved'?4000:500;
   if(text.length<minimum||text.length>maximum){document.getElementById('workflow-reason-error').textContent=status==='Resolved'?'Resolution details must contain 15–4,000 characters.':'Escalation reason must contain 3–500 characters.';return;}
   dialog.close();submitTicketAction(t,'status:'+status,text,form);
  };
 }
 const f=document.getElementById('ticket-note');if(f)f.onsubmit=e=>{e.preventDefault();const text=String(new FormData(f).get('note')||'');submitTicketAction(t,'note',text,f);};
}
async function submitTicketAction(t,action,note='',sourceForm=null){
 if(state.busy)return;
 if(action==='archive'&&!confirm('Archive this resolved ticket?'))return;
 if(action==='delete-recoverable'&&!confirm('Remove this ticket from active views? The ticket, history and evidence will be retained for administrator restoration.'))return;
 state.busy=true;document.querySelectorAll('[data-ticket-action],#ticket-note button').forEach(b=>b.disabled=true);
 say('Submitting authorized operation…');
 try{
  // Revalidate signed-in identity, active membership, and latest ticket state before writing.
  const ws=t.workspace_id,uid=state.user.id;
  const [liveMember,liveTicket]=await Promise.all([readFreshFuelTransMembership(ws,uid),readTicket(ws,t.id)]);
  if(state.active?.workspace_id!==ws||state.user?.id!==uid||liveMember.role!==state.active.role)throw Error('Your workspace or role changed. Refresh before retrying.');
  if(!liveTicket||liveTicket.updated_at!==t.updated_at)throw Error('Ticket changed or was removed. Refresh before retrying.');
  if(action==='delete-recoverable'){
   await executeSoftDelete({member:liveMember,workspaceId:ws,ticketId:t.id,updatedAt:liveTicket.updated_at,userId:uid,invoke:args=>callTicketDeletionRpc('fueltrans_soft_delete_ticket_v1',args)});
   state.lists.queue.page=0;
   await go('tickets',{preserveNotice:true});
   say('Ticket removed from active views. Audit history and evidence retained; administrator may restore using the original ticket ID.');
   return;
  }
  const next=buildChange(liveTicket,liveMember,state.user,action,{note});
  await updateTicket({workspaceId:t.workspace_id,id:t.id,expectedUpdatedAt:t.updated_at,patch:{updated_at:next.updated_at,status:next.status,archived:next.archived,assigned_l1:next.assigned_l1,assigned_l2:next.assigned_l2,payload:next.payload}});
  dirtyControlTracker.clearWithin(sourceForm);sourceForm?.reset?.();
  await go(`ticket/${t.id}`,{preserveNotice:true});say('Ticket updated successfully.');
 }catch(e){say(e.message);}finally{state.busy=false;document.querySelectorAll('[data-ticket-action],#ticket-note button').forEach(b=>b.disabled=false);}
}
function evidencePanel(t){
 return `<section class="panel ft-card ft-evidence-panel"><header class="ft-card-head"><div class="ft-card-title">${icon('image')}<h2>Attached Images</h2></div></header><div id="evidence-list" class="ft-evidence-list">Loading authorized files…</div>${state.active.role!=='viewer'?`<form id="evidence-upload" class="evidence-upload ft-evidence-upload"><label>Attach image or document <input type="file" name="file" required accept="image/jpeg,image/png,image/webp,application/pdf,text/plain"></label><button type="submit" class="secondary">Upload</button><span class="muted">JPEG, PNG, WebP, PDF or text · max 10 MB · private to this ticket</span></form>`:''}<div id="evidence-feedback" role="status"></div></section>`;
}
const IMAGE_FILE=/\.(jpe?g|png|webp)$/i;
function bindEvidence(t){
 let page=0;
 const list=document.getElementById('evidence-list'),feedback=document.getElementById('evidence-feedback');
 async function load(){
  const currentTicket=t.id,currentWorkspace=t.workspace_id;list.textContent='Loading…';
  try{
   const files=await listEvidence(currentWorkspace,currentTicket,page*50);
   if(!list.isConnected||state.detail?.id!==currentTicket||state.active?.workspace_id!==currentWorkspace)return;
   const images=files.filter(f=>IMAGE_FILE.test(f.name)),others=files.filter(f=>!IMAGE_FILE.test(f.name));
   const display=name=>name.replace(/^[0-9a-f-]{36}-/i,'');
   list.innerHTML=!files.length&&page===0?`<div class="ft-evidence-empty">${icon('image')}<strong>No images attached</strong><span>Images uploaded during ticket creation will appear here.</span></div>`:
    `${images.length?`<div class="ft-evidence-grid">${images.map(f=>`<button type="button" class="ft-evidence-thumb" data-evidence="${h(f.name)}" aria-label="Open ${h(display(f.name))}"><img alt="" data-evidence-thumb="${h(f.name)}" hidden><span>${h(display(f.name))}</span></button>`).join('')}</div>`:''}
    ${others.length?`<ul class="evidence-items">${others.map(f=>`<li><span>${icon('doc')}${h(display(f.name))}</span><button type="button" class="secondary" data-evidence="${h(f.name)}">Open</button></li>`).join('')}</ul>`:''}
    ${page>0||files.length>=50?`<div class="pager"><button id="evidence-back" class="secondary" ${page===0?'disabled':''}>Previous</button><span>Page ${page+1}</span><button id="evidence-forward" class="secondary" ${files.length<50?'disabled':''}>Next</button></div>`:''}`;
   const backButton=document.getElementById('evidence-back'),forwardButton=document.getElementById('evidence-forward');
   if(backButton)backButton.onclick=()=>{page=Math.max(0,page-1);load();};
   if(forwardButton)forwardButton.onclick=()=>{page++;load();};
   for(const button of list.querySelectorAll('[data-evidence]'))button.onclick=async()=>{button.disabled=true;try{const signed=await signedEvidenceUrl(currentWorkspace,currentTicket,button.dataset.evidence);const a=document.createElement('a');a.href=signed;a.target='_blank';a.rel='noopener noreferrer';document.body.append(a);a.click();a.remove();}catch(e){feedback.textContent=e.message;}finally{button.disabled=false;}};
   // Short-lived signed URLs, one per visible thumbnail (first 12 only).
   for(const img of [...list.querySelectorAll('[data-evidence-thumb]')].slice(0,12))
    signedEvidenceUrl(currentWorkspace,currentTicket,img.dataset.evidenceThumb).then(url=>{if(img.isConnected){img.src=url;img.hidden=false;}}).catch(()=>{});
  }catch(e){if(list.isConnected)list.textContent=e.message;}
 }
 const upload=document.getElementById('evidence-upload');if(upload)upload.onsubmit=async e=>{e.preventDefault();const file=new FormData(upload).get('file');const button=upload.querySelector('button');button.disabled=true;feedback.textContent='Uploading…';try{await uploadEvidence(t.workspace_id,t.id,file);feedback.textContent='Evidence uploaded.';upload.reset();page=0;await load();}catch(err){feedback.textContent=err.message;}finally{button.disabled=false;}};
 void load();
}
async function auxiliary(route,revision){
 if(!mayReadAdministration(state.active))throw Error('Administrator access required.');
 const ws=state.active.workspace_id,pg=state.viewPage,limit=25;
 if(route==='admin'){
  const started=performance.now();
  async function memberList(){
   const result=[];
   for(let page=0;revision===viewRevision;page++){
    const batch=await readCollection('fueltrans_memberships',ws,{selectFields:'role,user_id,display_name,status,enabled,client_code',page,limit:100,extra:{order:'user_id.asc'}});
    result.push(...batch);
    if(batch.length<100)break;
   }
   return result;
  }
  const [members,records,events]=await Promise.all([
   memberList(),
   collectReportRows({workspaceId:ws,member:state.active,readPage:readAllTicketsForSnapshot,readCount:countAllTicketsForSnapshot}).catch(()=>null),
   readCollection('fueltrans_activity_v1',ws,{selectFields:ACTIVITY_FIELDS30,limit:10,extra:{order:'occurred_at.desc'}}).catch(()=>null)
  ]);
  if(disposed||revision!==viewRevision)return;
  const overview=administration({h,base:host.base,logo:FT_LOGO01,members,records,events,allowRoute,elapsed:Math.round(performance.now()-started)});
  layout(overview+`<section class="panel"><h2>Restore a deleted ticket</h2><p class="muted">Only an active FuelTrans administrator can restore a recoverably deleted ticket. Supply its original ticket ID. Audit events and evidence are retained.</p><form id="restore-ticket23"><label>Original ticket ID<input required name="ticket_id" maxlength="120" placeholder="Ticket ID" autocomplete="off"></label><button type="submit">Restore ticket</button></form></section>`);
  bindAdministration(root,()=>go('admin'));


  document.getElementById('restore-ticket23').onsubmit=async e=>{e.preventDefault();if(state.busy)return;const form=e.currentTarget,btn=form.querySelector('button'),id=String(new FormData(form).get('ticket_id')||'').trim();btn.disabled=true;state.busy=true;try{
   const uid=state.user.id;const member=await readFreshFuelTransMembership(ws,uid);
   if(state.active?.workspace_id!==ws||state.user?.id!==uid||member.role!=='admin')throw Error('Administrator authorization changed.');
   if(!confirm(`Restore deleted ticket ${id}?`))return;
   await executeRestore({member,workspaceId:ws,ticketId:id,userId:uid,invoke:args=>callTicketDeletionRpc('fueltrans_restore_deleted_ticket_v1',args)});
   await go('admin',{preserveNotice:true});say(`Ticket ${id} restored. Open Ticket Queue to inspect it.`);
  }catch(err){say(err.message);}finally{state.busy=false;if(btn.isConnected)btn.disabled=false;}};
  const list=document.createElement('section');list.className='panel';list.id='recovery-list24';list.innerHTML='<h2>Deleted tickets</h2><p role="status">Loading deleted tickets…</p>';document.querySelector('main')?.append(list);
  let recoveryRequest25=0;
  async function loadDeleted(){
   const request=++recoveryRequest25,userId=state.user.id,member=await readFreshFuelTransMembership(ws,userId);
   if(member.role!=='admin'||state.active?.workspace_id!==ws||state.user?.id!==userId)throw Error('Administrator access changed.');
   const page=projectRecovery25(await callTicketDeletionRpc('fueltrans_deleted_ticket_page_v1',{p_workspace_id:ws,p_offset:recoveryPage24*25,p_limit:25,p_search:recoverySearch24}),ws);
   if(request!==recoveryRequest25||!list.isConnected||viewRevision!==revision)return;
   list.innerHTML=`<h2>Deleted Ticket Recovery</h2><form id="recovery-search24" class="filter-bar"><label>Search ticket, station ID or station name<input name="search" maxlength="80" value="${h(recoverySearch24)}"></label><button>Search</button></form>
<p class="muted">${page.total} matching deleted ticket(s). Created and Deleted dates are separate. Page ${recoveryPage24+1}. Administrator-only permanent deletion cannot be undone; audit history and private evidence may remain retained under separate policies.</p>
<div class="table-wrap"><table><thead><tr><th><input type="checkbox" id="recovery-select-all25" aria-label="Select all tickets on this page"></th><th>Ticket ID</th><th>Subject / Station (Station ID and Station Name)</th><th>Created date</th><th>Deleted date</th><th>Actions</th></tr></thead><tbody>${page.items.map(t=>`<tr><td><input type="checkbox" class="recovery-select25" value="${h(t.id)}" aria-label="Select deleted ticket ${h(t.id)}"></td><td>${h(t.ticket_number||t.id)}<small>${h(t.id)}</small></td><td><strong>${h(t.station_id)}</strong><small>${h(t.station_name)}</small></td><td>${h(friendlyTime(t.created_at))}</td><td>${h(friendlyTime(t.deleted_at))}</td><td><div class="recovery-actions25"><button type="button" class="secondary" data-restore24="${h(t.id)}">Restore</button><button type="button" class="danger25" data-purge25="${h(t.id)}">Delete Permanently</button></div></td></tr>`).join('')||'<tr><td colspan="6">No matching deleted tickets.</td></tr>'}</tbody></table></div>
<div class="bulk-purge25"><button type="button" class="danger25" id="bulk-purge25" ${page.items.length?'':'disabled'}>Bulk Delete Permanently (selected)</button><span class="muted" id="purge-count25" role="status">0 tickets selected on this page</span></div>
<div class="pager"><button type="button" class="secondary" id="recovery-prev24" ${recoveryPage24===0?'disabled':''}>Previous</button><span>${page.total?recoveryPage24*25+1:0}–${Math.min((recoveryPage24+1)*25,page.total)} / ${page.total}</span><button type="button" class="secondary" id="recovery-next24" ${(recoveryPage24+1)*25>=page.total?'disabled':''}>Next</button></div>`;
   list.querySelector('#recovery-search24').onsubmit=e=>{e.preventDefault();recoverySearch24=String(new FormData(e.currentTarget).get('search')||'').trim();recoveryPage24=0;loadDeleted().catch(err=>say(err.message));};
   list.querySelector('#recovery-prev24').onclick=()=>{recoveryPage24=Math.max(0,recoveryPage24-1);loadDeleted().catch(err=>say(err.message));};
   list.querySelector('#recovery-next24').onclick=()=>{recoveryPage24++;loadDeleted().catch(err=>say(err.message));};
   const boxes=[...list.querySelectorAll('.recovery-select25')],counter=list.querySelector('#purge-count25');
   function recount(){counter.textContent=`${boxes.filter(b=>b.checked).length} ticket(s) selected on this page`;}
   list.querySelector('#recovery-select-all25').onchange=e=>{for(const b of boxes)b.checked=e.target.checked;recount();};
   for(const b of boxes)b.onchange=recount;
   for(const b of list.querySelectorAll('[data-restore24]'))b.onclick=()=>{const input=document.querySelector('#restore-ticket23 [name=ticket_id]');input.value=b.dataset.restore24;input.focus();document.getElementById('restore-ticket23').scrollIntoView({block:'center'});};
   async function purge(ids){
    if(state.busy||!ids.length)return;
    const typed=prompt(`PERMANENT DELETION: ${ids.length} ticket(s) will be removed from the recovery list and cannot be restored. Existing audit events and private evidence may be retained separately. Type DELETE ${ids.length} to proceed.`);
    if(typed!==`DELETE ${ids.length}`)return;
    state.busy=true;
    for(const b of list.querySelectorAll('button,input'))b.disabled=true;
    try{
     const result=await permanentDelete25({rows:page.items,ids,workspaceId:ws,userId,readMembership:readFreshFuelTransMembership,invoke:args=>callTicketDeletionRpc('fueltrans_permanently_delete_ticket_v1',args)});
     say(`${result.confirmed.length} ticket(s) permanently deleted and confirmed.${result.failure?` Stopped at ${result.failure.id}: ${result.failure.message}. Do not automatically retry.`:''}`);
     if(result.confirmed.length){if(page.items.length===result.confirmed.length&&recoveryPage24>0)recoveryPage24--;await loadDeleted();}
     else for(const b of list.querySelectorAll('button,input'))b.disabled=false;
    }catch(err){say(err.message);for(const b of list.querySelectorAll('button,input'))b.disabled=false;}
    finally{state.busy=false;}
   }
   list.querySelector('#bulk-purge25').onclick=()=>purge(boxes.filter(b=>b.checked).map(b=>b.value));
   for(const b of list.querySelectorAll('[data-purge25]'))b.onclick=()=>purge([b.dataset.purge25]);
  }
  loadDeleted().catch(e=>{if(list.isConnected)list.textContent=e.message;});
  return;
 }
 const mapping={memberships:['fueltrans_memberships','workspace_id,user_id,display_name,email,role,client_code,status,enabled,updated_at','Client & Membership Status'],audit:['fueltrans_audit_events','id,actor_user_id,event_type,action,occurred_at','Audit Logs']};
 if(route==='sessions'){await presencePage29(ws,revision);return;}
 if(route==='audit'){await auditPage30(ws,pg,limit,revision);return;}
 const [table,fields,title]=mapping[route];let extra={};
 if(route==='audit')extra.order='occurred_at.desc';

 if(route==='memberships')extra.order='updated_at.desc';
 const rows=await readCollection(table,ws,{selectFields:fields,page:pg,limit,extra});if(revision!==viewRevision)return;
 const registeredNames=route==='memberships'&&host.readRegisteredNames?await host.readRegisteredNames():new Map();if(revision!==viewRevision||disposed)return;
 const memberName=x=>registeredRoleName(registeredNames.get(x.user_id)||x.display_name);
 const rendered=rows.map(x=>{
  if(route==='memberships')return `<tr><td>${h(memberName(x))}${x.user_id===state.user.id?' (you)':''}</td><td>${h(x.email||'—')}</td><td colspan="3">${x.user_id===state.user.id?`<span class="muted">${h(x.role)} · Your own membership cannot be edited here.</span>`:`<form class="member-edit" data-user-id="${h(x.user_id)}"><label>Role<select name="role">${FUELTRANS_ROLES.map(r=>`<option value="${h(r)}" ${r===x.role?'selected':''}>${h(r)}</option>`).join('')}</select></label><label>Client<select name="client_code"><option value="">None</option>${CLIENTS.map(c=>`<option value="${h(c)}" ${c===x.client_code?'selected':''}>${h(c)}</option>`).join('')}</select></label><label data-domain-access-status>Status<select name="status">${MEMBER_STATUSES.map(v=>`<option value="${v}" ${v===x.status?'selected':''}>${v}</option>`).join('')}</select></label><label class="member-enabled" data-domain-access-enabled><input type="checkbox" name="enabled" ${x.enabled?'checked':''}> Enabled</label><span class="muted" data-central-access-note style="display:none">${x.enabled&&x.status==='active'?'Access granted':'No access'} · Managed in Native Application Access</span><button type="submit">Save</button></form>`}</td></tr>`;
  if(route==='audit')return `<tr><td>${h(x.actor_user_id||'—')}</td><td>${h(x.event_type||'—')}</td><td>${h(x.action||'—')}</td><td>${h(friendlyTime(x.occurred_at))}</td></tr>`;

 }).join('');
 const head={memberships:['Name','Email','FuelTrans Role','Client','Status'],audit:['Actor','Type','Action','Time']}[route];
 layout(`${pageHeader(title,'Server-scoped records; access is controlled by Supabase RLS.')}${route==='memberships'?clientInvitePanel01(rows,memberName):''}<div class="panel"><div class="table-wrap"><table><thead><tr>${head.map(x=>`<th>${h(x)}</th>`).join('')}</tr></thead><tbody>${rendered||`<tr><td colspan="${head.length}" class="empty">No accessible records.</td></tr>`}</tbody></table></div><div class="pager"><button class="secondary" id="aux-prev" ${pg===0?'disabled':''}>← Previous</button><span>Page ${pg+1}</span><button class="secondary" id="aux-next" ${rows.length<limit?'disabled':''}>Next →</button></div></div>`);
 document.getElementById('aux-prev').onclick=()=>{state.viewPage=Math.max(0,state.viewPage-1);go(route);};
 document.getElementById('aux-next').onclick=()=>{state.viewPage++;go(route);};
 if(route==='memberships')for(const form of document.querySelectorAll('.member-edit')){
  const target=rows.find(x=>x.user_id===form.dataset.userId);
  const readForm=()=>({role:form.elements.role.value,client_code:form.elements.client_code.value,
   status:form.elements.status.value,enabled:form.elements.enabled.checked});
  const syncAccess=()=>{
   const central=usesCentralMembershipAccess(target,readForm());
   form.querySelector('[data-domain-access-status]').style.display=central?'none':'';
   form.querySelector('[data-domain-access-enabled]').style.display=central?'none':'';
   form.querySelector('[data-central-access-note]').style.display=central?'':'none';
   form.elements.status.disabled=central;form.elements.enabled.disabled=central;
   if(central){form.elements.status.value=target.status;form.elements.enabled.checked=target.enabled;}
  };
  form.elements.role.addEventListener('change',syncAccess);
  form.elements.client_code.addEventListener('change',syncAccess);
  syncAccess();
  form.onsubmit=async e=>{
  e.preventDefault();if(state.busy)return;
  const submit=form.querySelector('button[type=submit]');submit.disabled=true;state.busy=true;
  try{
   if(state.active?.workspace_id!==ws)throw Error('Workspace changed.');
   const freshAdmin=await readFreshFuelTransMembership(ws,state.user.id);
   if(!mayReadAdministration(freshAdmin))throw Error('Administrator authorization is no longer active.');
   const changes=validateMembershipChange(freshAdmin,target,membershipFormAccess(target,readForm()),state.user.id);
   if(!confirm(`Update FuelTrans membership of ${memberName(target)+' ('+(target.email||'account email unavailable')+')'}?`))return;
   await updateFuelTransMembership({workspaceId:ws,userId:target.user_id,expectedUpdatedAt:target.updated_at,changes});
   await go('memberships');say('Membership change saved.');
  }catch(err){say(err.message);}finally{state.busy=false;if(submit.isConnected)submit.disabled=false;}
  };
 }

}
// CP-FT-ANALYTICS-01: client-company access (frontend only). External users from a
// client company will join through an invite link and stay members until a
// System Admin removes them here. Link creation waits for the invitation backend.
const CLIENT_ROLES01=new Set(['unioil','aramco','rephil','petron']);
function clientInvitePanel01(rows,memberName){
 const members=rows.filter(x=>CLIENT_ROLES01.has(String(x.role||'').toLowerCase()));
 return `<section class="panel ft-invite01" aria-labelledby="ft-invite01-title">
  <div class="ft-invite01-head"><div><h2 id="ft-invite01-title">Client company access</h2><p class="muted">Invite external users from a client company with a link. Invited users keep access permanently until a System Admin removes them from Users &amp; Roles.</p></div><span class="ft-invite01-badge">Coming soon</span></div>
  <form id="ft-client-invite01" class="ft-invite01-form">
   <label>Client company<select id="ft-invite01-client" name="client">${CLIENTS.map(c=>`<option value="${h(c)}">${h(c)}</option>`).join('')}</select></label>
   <label>Access<select id="ft-invite01-access" name="access" disabled><option>Permanent until removed</option></select></label>
   <button type="submit" disabled aria-describedby="ft-invite01-note">Create invite link</button>
  </form>
  <p id="ft-invite01-note" class="notice">Invite links are not active yet. The invitation backend (link issue, acceptance and revocation) will be added after review.</p>
  <h3>Client company members${members.length?` (${members.length} on this page)`:''}</h3>
  <div class="table-wrap"><table><thead><tr><th>Name</th><th>Company</th><th>Status</th></tr></thead><tbody>${members.map(x=>`<tr><td>${h(memberName(x))}</td><td>${h(String(x.client_code||x.role||'').toUpperCase())}</td><td>${h(x.enabled===false?'Removed':x.status||'—')}</td></tr>`).join('')||'<tr><td colspan="3" class="empty">No client-company members on this page.</td></tr>'}</tbody></table></div>
  <p class="muted">To remove a client user's access, change their status in the list below.</p>
 </section>`;
}
// CP-FT-ANALYTICS-01: Analytics & Audit (original portal layout, eight tabs).
// The ticket snapshot draws first; events, stations, technician analytics and
// cost rates load in parallel and redraw only the tab they feed.
const AA_INTERNAL01=['admin','fueltrans','watchdog_employee','global_l1_support','local_l2_support','call_center_specialist'];
const aaUi01={tab:'executive',client:'all',auditFilter:'all',lifecycleLimit:50,period:'all',from:'',to:'',lifecycleClient:'',summaryClient:'',editingRates:false};
let aaData01=null;
function aaDownload01(filename,blob){
 const url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download=filename;document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function aaBody01(){
 const d=aaData01,t=d.tickets;
 switch(aaUi01.tab){
  case 'analytics':return renderAnalytics(analyticsMetrics(t),{h});
  case 'lifecycle':return renderLifecycle(t,{h,limit:aaUi01.lifecycleLimit});
  case 'client':return renderClient(clientMetrics(t,aaUi01.client,d.stations),{h,client:aaUi01.client,stationsNote:d.stations.length?'':d.stationsNote});
  case 'downtime':return renderDowntime(downtimeMetrics(t,d.rates.rates),{h,rates:d.rates.rates,canEditRates:d.rates.canEdit,editing:aaUi01.editingRates,systemTypes:[...new Set(t.map(x=>x.systemType).filter(x=>x!=='Unspecified'))]});
  case 'technicians':return renderTechnicians(d.tech,{h,response:responseMetrics(t),error:d.techError});
  case 'audit':{
   if(d.eventsError)return `<p class="aa-empty">Audit events unavailable: ${h(d.eventsError)}</p>`;
   if(!d.events)return '<p class="aa-empty">Loading audit events…</p>';
   const people=new Map((d.tech?.people||[]).map(p=>[p.userId,p.name]));
   if(state.user?.id)people.set(state.user.id,'You');
   const tickets=new Map(t.map(x=>[x.id,x]));
   const all=auditFeed(d.events,{tickets,people});
   return renderAudit(auditFeed(d.events,{tickets,people,filter:aaUi01.auditFilter}),{h,filter:aaUi01.auditFilter,total:all.length,friendlyTime});
  }
  case 'export':return renderExport(aaUi01,{h,canExport:true});
  default:return renderExecutive(executiveMetrics(t,d.now),{h});
 }
}
function drawAnalytics01(){
 if(!aaData01||state.route!=='reports'||disposed||state.active?.workspace_id!==aaData01.workspaceId)return;
 layout(renderAnalyticsPage(aaUi01.tab,aaBody01(),{h}));
 bindAnalytics01();
}
async function reports(revision){
 if(!canReadReports(state.active))throw Error('Analytics require an active authorized FuelTrans membership.');
 const workspaceId=state.active.workspace_id;
 const records=await collectReportRows({workspaceId,member:state.active,readPage:readAllTicketsForSnapshot,readCount:countAllTicketsForSnapshot});
 if(revision!==viewRevision||state.active.workspace_id!==workspaceId)return;
 const now=Date.now();
 aaData01={workspaceId,rows:records,tickets:liveTickets(records,now),now,events:null,eventsError:'',stations:[],stationsNote:'',tech:null,techError:'',rates:{rates:{},revision:0,canEdit:false}};
 drawAnalytics01();
 const data=aaData01,internal=AA_INTERNAL01.includes(role());
 const after=tabs=>()=>{if(aaData01===data&&revision===viewRevision&&tabs.includes(aaUi01.tab)&&!(aaUi01.tab==='downtime'&&aaUi01.editingRates))drawAnalytics01();};
 readRecentTicketEvents(workspaceId,{limit:300}).then(v=>{data.events=Array.isArray(v)?v:[];},e=>{data.eventsError=e.message;}).then(after(['audit']));
 if(!internal){
  data.stationsNote='Station details are available to internal support roles.';
  data.techError='Technician analytics are available to internal support roles.';
  return;
 }
 callStationRpc('fueltrans_station_list_v1',{p_workspace_id:workspaceId}).then(r=>{data.stations=parseStationRegistry(r,workspaceId).stations;},e=>{data.stationsNote='Station registry unavailable: '+e.message;}).then(after(['client']));
 callAnalyticsRpc('fueltrans_technician_analytics_v1',{p_workspace_id:workspaceId}).then(r=>{data.tech=parseTechnicianAnalytics(r,workspaceId);},e=>{data.techError=e.message;}).then(after(['technicians','audit']));
 callAnalyticsRpc('fueltrans_downtime_rates_v1',{p_workspace_id:workspaceId}).then(r=>{
  if(r.contract!=='fueltrans-downtime-rates-v1'||r.workspaceId!==workspaceId)throw Error('Unexpected rates response.');
  data.rates={rates:r.rates&&typeof r.rates==='object'?r.rates:{},revision:Number(r.revision)||0,canEdit:r.canEdit===true};
 }).catch(()=>{}).then(after(['downtime']));
}
function bindAnalytics01(){
 const page=root.querySelector('.aa-page');if(!page)return;
 page.onclick=async e=>{
  const el=e.target.closest('button');if(!el||el.disabled)return;
  try{
   if(el.dataset.aaTab){aaUi01.tab=el.dataset.aaTab;aaUi01.editingRates=false;drawAnalytics01();root.querySelector(`[data-aa-tab="${aaUi01.tab}"]`)?.focus({preventScroll:true});return;}
   if(el.hasAttribute('data-aa-more')){aaUi01.lifecycleLimit+=50;drawAnalytics01();return;}
   if(el.dataset.aaPeriod){aaUi01.period=el.dataset.aaPeriod;drawAnalytics01();return;}
   if(el.hasAttribute('data-aa-rates-edit')){aaUi01.editingRates=true;drawAnalytics01();root.querySelector('.aa-rates input')?.focus();return;}
   if(el.hasAttribute('data-aa-rates-cancel')){aaUi01.editingRates=false;drawAnalytics01();return;}
   if(el.dataset.aaExport){
    const range=periodRange(aaUi01.period,{from:aaUi01.from,to:aaUi01.to});
    const rows=inPeriod(aaData01.rows,range),stamp=new Date().toISOString().slice(0,10);
    if(el.dataset.aaExport==='lifecycle'){
     const client=aaUi01.lifecycleClient;
     const workbook=buildLifecycleExportWorkbook(rows,{client,workspaceId:aaData01.workspaceId,now:Date.now()});
     aaDownload01(`fueltrans-${client.toLowerCase()}-lifecycle-${aaUi01.period}-${stamp}.xlsx`,workbook);
     say(`${client} lifecycle workbook exported (${range.label}).`);
    }else{
     const client=aaUi01.summaryClient;
     const clientRows=rows.filter(row=>String(row.client_code||'').toUpperCase()===client);
     const summary=summarizeReports(clientRows,{workspaceId:aaData01.workspaceId});
     const definition=buildClientSummaryPdfDefinition({client,summary,generatedAt:new Date().toISOString(),range:range.label});
     const {default:pdfMake}=await import('../vendor/frt-pdf-engine.js');
     pdfMake.createPdf(definition).download(`fueltrans-${client.toLowerCase()}-summary-${aaUi01.period}-${stamp}.pdf`);
     say(`${client} client summary exported (${range.label}).`);
    }
   }
  }catch(error){say(error?.message||String(error));}
 };
 page.onchange=e=>{
  const el=e.target;
  if(el.name==='client'&&el.closest('[data-aa-form="client"]')){aaUi01.client=el.value;drawAnalytics01();return;}
  if(el.name==='filter'&&el.closest('[data-aa-form="audit"]')){aaUi01.auditFilter=el.value;drawAnalytics01();return;}
  if(el.dataset.aaExportClient){aaUi01[el.dataset.aaExportClient==='lifecycle'?'lifecycleClient':'summaryClient']=el.value;drawAnalytics01();return;}
  if(el.name==='from'||el.name==='to'){
   const next={...aaUi01,[el.name]:el.value};
   try{periodRange('custom',{from:next.from,to:next.to});aaUi01[el.name]=el.value;drawAnalytics01();}catch(error){say(error.message);el.value=aaUi01[el.name];}
  }
 };
 page.onsubmit=async e=>{
  const form=e.target.closest('[data-aa-form]');if(!form)return;e.preventDefault();
  if(form.dataset.aaForm!=='rates')return;
  const rates={};
  for(const input of form.querySelectorAll('input[data-system]')){
   if(input.value==='')continue;
   const value=Number(input.value);
   if(!Number.isFinite(value)||value<0||value>10000000)return say(`Enter a rate between 0 and 10,000,000 for ${input.dataset.system}.`);
   rates[input.dataset.system]=value;
  }
  const data=aaData01;
  try{
   const saved=await callAnalyticsRpc('fueltrans_downtime_rates_save_v1',{p_workspace_id:data.workspaceId,p_rates:rates,p_expected_revision:data.rates.revision});
   data.rates={...data.rates,rates:saved.rates||{},revision:Number(saved.revision)||0};
   aaUi01.editingRates=false;say('Downtime cost rates saved.');drawAnalytics01();
  }catch(error){say(error?.message||String(error));}
 };
}

// CP-FT-UI-27: logos render as live previews from repository assets (hover → Preview, click → detail dialog).
const logoUi27={filter:'all',search:'',view:'grid'};
let ticketIdTimer27=null;
function logoFiles(){
 if(!mayReadAdministration(state.active))throw Error('Administrator access required.');
 const draw=()=>{layout(renderLogoFiles27(logoUi27));bindLogoFiles27(document,logoUi27,draw);};
 draw();
}
function browserDownload(filename,data,type='application/json'){
 const blob=new Blob([data],{type});const link=document.createElement('a'),url=URL.createObjectURL(blob);
 link.href=url;link.download=filename;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function disasterRecovery(){
 if(!allowRoute('disaster-recovery'))throw Error('Recovery console access denied.');
 layout(`${pageHeader('Disaster Recovery','Administrator-only read-only export.')}<section class="panel"><p role="status" class="notice">This is a client-downloaded read-only ticket snapshot, NOT continuous backup, server replication, or a tested recovery system. Restore is disabled. Export respects RLS and is limited to 10,000 records.</p><p class="muted">Treat downloaded JSON as sensitive workspace data. Store it in an encrypted, access-controlled location. A snapshot cannot guarantee consistency across concurrent content edits.</p><button type="button" id="snapshot-export">Export workspace ticket snapshot</button><p id="snapshot-progress" role="status"></p></section>`);
 document.getElementById('snapshot-export').onclick=async e=>{
  const button=e.currentTarget,notice=document.getElementById('snapshot-progress');button.disabled=true;notice.textContent='Reading authorized ticket records…';
  try{
   const ws=state.active.workspace_id;
   const snapshot=await collectReadOnlySnapshot({workspaceId:ws,readPage:readAllTicketsForSnapshot,readCount:countAllTicketsForSnapshot});
   const hash=await snapshotSha256(snapshot);
   if(state.active?.workspace_id!==ws||!allowRoute('disaster-recovery'))throw Error('Account/workspace changed; export cancelled.');
   const exportFile={snapshot,sha256:hash,hashOf:'JSON.stringify(snapshot) UTF-8 bytes'};
   browserDownload(`fueltrans-readonly-snapshot-${ws}-${new Date().toISOString().slice(0,10)}.json`,JSON.stringify(exportFile,null,2));
   notice.textContent=`Exported ${snapshot.recordCount} ticket records; SHA-256 ${hash}. No restore performed.`;
  }catch(err){notice.textContent=err.message;}finally{if(button.isConnected)button.disabled=!pendingUncertainTicket;}
 };
}

async function loadTrustedHistory(ticket,revision,page=0){
 const box=document.getElementById('trusted-history');if(!box)return;
 if(!Number.isSafeInteger(page)||page<0)return;
 box.setAttribute('aria-busy','true');
 try{
  const items=await readTrustedTicketHistory(ticket.workspace_id,ticket.id,{page});
  if(revision!==viewRevision||!box.isConnected||state.active?.workspace_id!==ticket.workspace_id||state.detail?.id!==ticket.id)return;
  const body=items.map(x=>{
   const changes=auditFieldChanges(x);
   return `<li><strong>${h(x.event_type||'ticket.updated')}</strong><span>${h(friendlyTime(x.recorded_at))}</span><p>Actor: ${h(auditActorLabel(x))}</p>${changes.length?`<dl class="audit-diff">${changes.map(c=>`<div><dt>${h(c.field)}</dt><dd>${h(c.before)} → ${h(c.after)}</dd></div>`).join('')}</dl>`:''}</li>`;
  }).join('')||'<li>No server-recorded events on this page.</li>';
  box.innerHTML=`<h2>Server-recorded ticket history</h2><p class="muted">PostgreSQL-triggered, read-only history. Events recorded since Checkpoint 10 deployment; older ticket actions are not retrospectively reconstructed.</p><ol class="activity-list">${body}</ol><div class="pager"><button type="button" class="secondary" id="audit-prev" ${page===0?'disabled':''}>← Newer events</button><span>Page ${page+1}</span><button type="button" class="secondary" id="audit-next" ${items.length<40?'disabled':''}>Older events →</button></div>`;
  document.getElementById('audit-prev').onclick=()=>loadTrustedHistory(ticket,revision,page-1);
  document.getElementById('audit-next').onclick=()=>loadTrustedHistory(ticket,revision,page+1);
 }catch(err){if(revision===viewRevision&&box.isConnected)box.innerHTML=`<h2>Server-recorded ticket history</h2><p role="alert">Unable to read server history: ${h(err.message)}</p><button id="audit-retry" type="button" class="secondary">Retry</button>`;
  const retry=box.querySelector('#audit-retry');if(retry)retry.onclick=()=>loadTrustedHistory(ticket,revision,page);
 }finally{if(revision===viewRevision&&box.isConnected)box.removeAttribute('aria-busy');}
}
function routeChanged(){if(state.active){let route=currentHash();if(!allowRoute(route)){location.hash='dashboard';return;}const notice=postCreateNotice;postCreateNotice=null;if(notice&&route===`ticket/${notice.ticketId}`){state.notice=notice.message;go(route,{preserveNotice:true});}else go(route);}}
bootstrap();
const dispose=()=>{stopPresence29(state.user?.id);disposed=true;clearStationReveal01();clearInterval(handoverTick01);viewCache01.clear();resetClaimDirectory28();root.removeEventListener('apsyntra:refresh',refreshFromHost);dirtyControlTracker.dispose();++viewRevision;state.active=null;clearInterval(heartbeat);clearTimeout(autoRefreshHandle25);root.replaceChildren();};
dispose.navigate=route=>{
 if(disposed||!state.active||typeof route!=='string'||
    !(knownRoutes.has(route)||route.startsWith('ticket/'))||!allowRoute(route))return false;
 if(route===routeHash&&route===state.route)return true;
 routeHash=route;
 queueMicrotask(()=>{if(!disposed&&routeHash===route)routeChanged();});
 return true;
};
return dispose;
}

