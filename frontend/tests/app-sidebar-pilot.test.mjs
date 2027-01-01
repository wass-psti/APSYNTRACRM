import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sidebarPilotGroups,renderSidebarPilotGroup,sidebarGroupForApplication } from '../app-sidebar-pilot.js';
import { ORDER_INTAKE_SECTIONS,parseOrderIntakeRoute } from '../order-intake-route.js';
import { TIME_TRACKER_NAV,parseTimeTrackerSectionRoute,timeTrackerNavigationSections,timeTrackerSectionHref } from '../apps/TimeTracker/time-tracker-section-navigation.js';

import { FUND_TRACKER_NAV,fundTrackerApplicationHref,parseFundTrackerApplicationRoute } from '../fund-tracker-application.js';
import { sidebarIcon } from '../sidebar-visuals.js';

const id='00000000-0000-4000-8000-000000000001';
test('Order Intake sidebar destinations preserve filters without inheriting a record ID',()=>{
 const oi=sidebarPilotGroups({orderRoute:'#/order-intake/all-orders/record/'+id+'?year=2026&status=Closed'})['order-intake'];
 assert.equal(oi.selected,'all-orders');
 assert.deepEqual(oi.items.map(i=>i.id),ORDER_INTAKE_SECTIONS);
 for (const item of oi.items) {
  const route=parseOrderIntakeRoute(item.href);
  assert.equal(route.section,item.id);
  assert.equal(route.filters.year,'2026');
  assert.equal(route.filters.status,'Closed');
  assert.equal(route.recordId,null);
 }
 assert.equal(sidebarPilotGroups()['order-intake'].items[0].href,'#/order-intake/dashboard');
});

test('TimeTracker requires signed eligibility and does not promote hidden or busy controls',()=>{
 assert.equal(sidebarPilotGroups()['time-tracker'],undefined);
 const regular=sidebarPilotGroups({timeTracker:{selected:'clock',leave:true}})['time-tracker'];
 assert.deepEqual(regular.items.map(i=>i.id),['overview','clock','log','ot','leave','reports','calendar','hours','monitor']);
 const staff=sidebarPilotGroups({timeTracker:{selected:'log',gps:true,employees:true,leave:true,busy:true}})['time-tracker'];
 assert.equal(staff.items.some(i=>i.id==='team'),false);
 assert.deepEqual(staff.items.filter(i=>!i.disabled).map(i=>i.id),['log']);
 assert.deepEqual(timeTrackerNavigationSections({team:true,gps:true,employees:true,leave:true}),TIME_TRACKER_NAV);
 assert.deepEqual(timeTrackerNavigationSections().map(([key])=>key),['overview','clock','log','ot','reports','calendar','hours','monitor']);
});

test('TimeTracker pilot namespaces view links and leaves old record and notification paths alone',()=>{
 for(const [id] of TIME_TRACKER_NAV)assert.equal(parseTimeTrackerSectionRoute(timeTrackerSectionHref(id)),id);
 for(const hash of ['#/time-tracker','#/time-tracker/ot','#/time-tracker/leave',
  '#/time-tracker/attendance/'+id,'#/time-tracker/overtime/'+id,'#/time-tracker/view/admin',
  '#/time-tracker/view/log/extra','#/time-tracker/view/log?record='+id])assert.equal(parseTimeTrackerSectionRoute(hash),null);
 assert.equal(timeTrackerSectionHref('admin'),'#/time-tracker');
});

test('Pilot renderer separates disclosure from navigation and marks only its active child',()=>{
 const parent='<a class="nav-link" href="#/order-intake" aria-current="page">Order Intake</a>';
 const group=sidebarPilotGroups({orderRoute:'#/order-intake/archived'})['order-intake'];
 const html=renderSidebarPilotGroup({key:'order-intake',label:'Order Intake',parent,group,active:true,escape:String,chevron:'<svg></svg>'});
 assert.equal([...html.matchAll(/aria-current="page"/g)].length,1);
 assert.match(html,/button[^>]+aria-expanded="true" aria-controls="aps-app-sections-order-intake"/);
 assert.match(html,/href="#\/order-intake\/archived"[^>]*aria-current="page"/);
 assert.doesNotMatch(html,/aria-selected|role="tablist"/);
 assert.match(renderSidebarPilotGroup({key:'order-intake',label:'Order Intake',parent:parent.replace(' aria-current="page"',''),group,active:false,escape:String,chevron:''}),/<ul[^>]+hidden>/);
});

test('The shell pilot reuses the old signed transition and leaves in-content mobile fallback',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 const css=readFileSync('frontend/sidebar-experience.css','utf8');
 assert.match(app,/async function selectTimeTrackerView\(next/);
 assert.match(app,/workspaceApplicationRouteAccess\(nextHash,state\.context\?\.workspace_id\)\.allowed/);
 assert.match(app,/selectTimeTrackerView\(sidebarView,\{hydrateCurrent:true\}\)/);
 assert.match(app,/state\.ttAttendance\?\.status==='VERIFIED_READ'/);
 assert.match(css,/@media \(min-width: 811px\)[\s\S]*?\.oi-tabs,[\s\S]*?\.tt-navigation,[\s\S]*?\.frt-ref-nav,[\s\S]*?\.ft3-app-tabs,[\s\S]*?\.tl-reference-portal-links,[\s\S]*?\[data-ee-tabs\],[\s\S]*?\.mrh-tracker-viewtabs[\s\S]*?\{/);
 assert.match(css,/\.shell:not\(\.sidebar-user-collapsed\)\[data-open-app=/);
});


test('Fund Tracker lists only its four canonical read views and preserves the signed company and filters',()=>{
 assert.equal(sidebarPilotGroups()['fund-tracker'],undefined);
 const hash=fundTrackerApplicationHref({view:'tracker',companyCode:'WASS',recordCompanyCode:'PSTI',
  recordId:id,action:'archive',section:'intercompany',page:3,filingStatus:'FILED',
  statusFilter:'pending',searchQuery:'test filter',dateFrom:'2026-12-01',dateTo:'2026-12-13'});
 const parsed=parseFundTrackerApplicationRoute(hash);
 const group=sidebarPilotGroups({fundTracker:parsed})['fund-tracker'];
 assert.deepEqual(group.items.map(({id,label})=>[id,label]),FUND_TRACKER_NAV.map(([id,label])=>[id,label]));
 for(const link of group.items){
  const route=parseFundTrackerApplicationRoute(link.href);
  assert.equal(route.view,link.id);
  for(const key of ['companyCode','filingStatus','statusFilter','searchQuery','dateFrom','dateTo'])
   assert.equal(route[key],parsed[key],key);
  assert.equal(route.page,0);
  assert.equal(route.record,null);
  assert.equal(route.action,'');
  assert.equal(route.section,'');
 }
 const activeSearch=sidebarPilotGroups({fundTracker:{...parsed,busy:true}})['fund-tracker'];
 assert.ok(activeSearch.items.every(item=>item.disabled));
 const widget=renderSidebarPilotGroup({key:'fund-tracker',label:'Fund Tracker',
  parent:'<a aria-current="page">Fund Tracker</a>',group:activeSearch,active:true,escape:String,chevron:sidebarIcon('chevron')});
 assert.match(widget,/data-lucide-icon="chevron-right"/);
 assert.doesNotMatch(widget,/data-lucide-icon="columns-3"/);
 assert.match(widget,/aria-disabled="true" aria-current="page"/);
 assert.equal([...widget.matchAll(/aria-current="page"/g)].length,1);
 const source=readFileSync('frontend/app.js','utf8');
 assert.match(source,/chevron:sidebarIcon\('chevron'\)/);
 assert.match(source,/state\.boardId===FRT_BOARD_ID&&state\.tab==='finance'/);
});


test('FuelTrack+ sidebar mirrors all seven existing sections without copying record actions',async()=>{
 const { FUELTRACK_TABS, fuelTrackHref, parseFuelTrackApplicationRoute }=await import('../fueltrack-v3-application-route.js');
 assert.equal(sidebarPilotGroups().fueltrack,undefined);
 const initial=sidebarPilotGroups({fuelTrack:{}}).fueltrack;
 assert.deepEqual(initial.items.map(item=>[item.id,item.label,item.href]),
  FUELTRACK_TABS.map(({key,label})=>[key,label,fuelTrackHref(key)]));
 const record=parseFuelTrackApplicationRoute(['fueltrack','requests','record',id]);
 assert.equal(record.recordId,id);
 const selected=sidebarPilotGroups({fuelTrack:{selected:record.section,recordId:record.recordId}}).fueltrack;
 assert.equal(selected.selected,'requests');
 assert.ok(selected.items.every(item=>!item.href.includes('/record/')&&!item.href.includes('?')));
 const analytics=sidebarPilotGroups({fuelTrack:{selected:'analytics',analyticsView:'efficiency',
  analyticsRange:'month',analyticsMetric:'spend'}}).fueltrack;
 assert.equal(analytics.items.find(item=>item.id==='analytics').href,'#/fueltrack/analytics/efficiency/month/spend');
 const sanitized=sidebarPilotGroups({fuelTrack:{selected:'analytics',analyticsView:'../../invalid',
  analyticsRange:'bogus',analyticsMetric:'unknown'}}).fueltrack;
 assert.equal(sanitized.items.find(item=>item.id==='analytics').href,'#/fueltrack/analytics/fuel-price/all/both');
 const markup=renderSidebarPilotGroup({key:'fueltrack',label:'FuelTrack+',group:analytics,
  active:true,parent:'<a aria-current="page">FuelTrack+</a>',escape:String,chevron:sidebarIcon('chevron')});
 assert.equal([...markup.matchAll(/aria-current="page"/g)].length,1);
 assert.doesNotMatch(markup,/data-action|role="tablist"/);
});


test('TradeLink mirrors signed Create New and retains the existing top-level route contracts',async()=>{
 const { TRADELINK_NAV,parseTradeLinkApplicationRoute }=await import('../tradelink-application-route.js');
 assert.equal(sidebarPilotGroups().tradelink,undefined);
 assert.equal(sidebarPilotGroups({tradeLink:{}}).tradelink.items.some(item=>item.id==='drafts'),false);
 const creator=sidebarPilotGroups({tradeLink:{selected:'drafts',canCreate:true}}).tradelink;
 assert.deepEqual(creator.items.map(({id,label})=>[id,label]),TRADELINK_NAV.map(({id,label})=>[id,label]));
 assert.equal(creator.items[0].href,'#/tradelink/drafts/quotation');
 assert.equal(creator.items[0].disabled,false);
 const viewer=sidebarPilotGroups({tradeLink:{selected:'documents',canCreate:false}}).tradelink;
 assert.deepEqual(viewer.items.filter(i=>i.disabled).map(i=>i.id),['drafts']);
 const markup=renderSidebarPilotGroup({key:'tradelink',label:'TradeLink',group:viewer,
  active:true,parent:'<a aria-current="page">TradeLink</a>',escape:String,chevron:sidebarIcon('chevron')});
 assert.match(markup,/<span[^>]+aria-disabled="true">Create New<\/span>/);
 assert.doesNotMatch(markup,/href="#\/tradelink\/drafts/);
 for(const link of creator.items){
  const route=parseTradeLinkApplicationRoute(link.href.slice(2).split('/'));
  assert.equal(route.section,link.id);
  assert.equal(route.recordId,null);
  assert.equal(route.editId,null);
 }
 const existing=parseTradeLinkApplicationRoute(['tradelink','documents','record',id]);
 assert.equal(existing.recordId,id);
 const draft=parseTradeLinkApplicationRoute(['tradelink','drafts','edit',id]);
 assert.equal(draft.editId,id);
});

test('TradeLink sidebar href uses the real hash handler and cancel preserves the dirty draft',()=>{
 const text=readFileSync('frontend/app.js','utf8');
 const start=text.indexOf("window.addEventListener('hashchange',()=>{");
 const end=text.indexOf("window.addEventListener('pagehide'",start);
 assert.ok(start>=0&&end>start);
 const closeStart=text.indexOf('function closeProfileSettings(');
 const closeEnd=text.indexOf('function profileSettingsSections(',closeStart);
 assert.ok(closeStart>=0&&closeEnd>closeStart);
 const run=new Function('href','allow','profileOpen',`
  const draftHash='#/tradelink/drafts/quotation';
  let approvedRouteHash=draftHash,rejectedRouteHash=null,pendingInvitation=null;
  let invitationAcceptanceStatus='',tradeLinkRecoveryEditor=null;
  let opened=0, asked=0,recovery=0,callback;
  const textBefore='fixture unsaved wording';
  const state={context:{},tradeLinkDraft:{unsavedChanges:true,notes:textBefore},avatarMutationBusy:!!profileOpen};
  // The real app defines this module-scoped lifecycle state before registering
  // its hash listener. Exercise the actual close function with a disposable host.
  const profileLifecycle=[];
  let profileSettingsSession=profileOpen?{
   hash:draftHash,
   events:{abort:()=>profileLifecycle.push('abort')},
   photoObserver:{disconnect:()=>profileLifecycle.push('disconnect')},
   avatarMounted:true,
   dialog:{open:true,close(){this.open=false;profileLifecycle.push('close')},remove:()=>profileLifecycle.push('remove')},
   host:{dispose:()=>profileLifecycle.push('dispose')}
  }:null;
  const stopAvatarPreview=()=>profileLifecycle.push('stop-preview');
  const profileSettingsStatus=()=>{throw Error('Route change must force-close the profile host')};
  const root={querySelector(){throw Error('Route change must not restore focus to the previous route')}};
  ${text.slice(closeStart,closeEnd)}
  const window={addEventListener:(_event,fn)=>{callback=fn}};
  const history={};
  const location={hash:href,replace(next){this.hash=next}};
  const closeBoardSharePreview=()=>{},closeBoardInviteDialog=()=>{},captureInvitationLink=()=>null;
  const tradeLinkDraftRoute=()=>true,tradeLinkDraftHasUnsavedChanges=draft=>draft.unsavedChanges;
  const confirm=()=>{asked++;return allow},unsavedTradeLinkWarning='fixture warning';
  const checkpointTradeLinkRecovery=()=>{recovery++},parseTimeTrackerSectionRoute=()=>null;
  const handleInventoryHash=()=>false,handleProjectLeadsHash=()=>false;
  const parseFuelTransApplicationRoute=()=>null,parseIntracomView=()=>null,parseEmployeeEvaluationView=()=>null,materialSourcingView=()=>null;
  const onRoute=async()=>{opened++},notice=error=>{throw error};
  ${text.slice(start,end)}
  callback();
  if(!allow)callback(); // Restoring the route dispatches a second hashchange.
  return {hash:location.hash,notes:state.tradeLinkDraft.notes,asked,opened,recovery,profileLifecycle,profileOpen:!!profileSettingsSession};
 `);
 const href=sidebarPilotGroups({tradeLink:{selected:'drafts',canCreate:true}}).tradelink.items
  .find(item=>item.id==='documents').href;
 const cancelled={hash:'#/tradelink/drafts/quotation',notes:'fixture unsaved wording',asked:1,opened:0,recovery:0};
 const allowed={hash:href,notes:'fixture unsaved wording',asked:1,opened:1,recovery:1};
 assert.deepEqual(run(href,false),{...cancelled,profileLifecycle:[],profileOpen:false});
 assert.deepEqual(run(href,true),{...allowed,profileLifecycle:[],profileOpen:false});
 const closed=['abort','disconnect','stop-preview','close','dispose','remove'];
 assert.deepEqual(run(href,false,true),{...cancelled,profileLifecycle:closed,profileOpen:false});
 assert.deepEqual(run(href,true,true),{...allowed,profileLifecycle:closed,profileOpen:false});
 const sameRoute=run(cancelled.hash,true,true);
 assert.deepEqual(sameRoute.profileLifecycle,[]);
 assert.equal(sameRoute.profileOpen,true);
});


test('FuelTrans keeps its own sidebar: no CRM submenu or chevron',()=>{
 assert.equal(sidebarPilotGroups().fueltrans,undefined);
 assert.equal(sidebarPilotGroups({fuelTrans:{selected:'tickets',count:120,
  links:[{id:'dashboard',label:'Dashboard'},{id:'tickets',label:'Ticket Queue'}]}}).fueltrans,undefined);
 assert.equal(sidebarGroupForApplication('fueltrans',undefined),null);
});


test('Employee Evaluation shows five bookmarkable views only after management verification',async()=>{
 const {EMPLOYEE_EVALUATION_NAV,employeeEvaluationHref,parseEmployeeEvaluationView}=await import('../employee-evaluation-route.js');
 for(const input of [{},{employeeEvaluation:{selected:'directory',management:false}}]){
  assert.equal(sidebarPilotGroups(input)['employee-evaluation'],undefined);
 }
 const group=sidebarPilotGroups({employeeEvaluation:{selected:'analytics',management:true}})['employee-evaluation'];
 assert.deepEqual(group.items.map(({id,label})=>[id,label]),EMPLOYEE_EVALUATION_NAV.map(([id,label])=>[id,label]));
 assert.equal(group.items[0].href,'#/employee-evaluation');
 for(const item of group.items)assert.equal(parseEmployeeEvaluationView(item.href),item.id);
 for(const href of ['#/employee-evaluation/fake','#/employee-evaluation/gm/id','#/other','employee-evaluation/analytics'])
  assert.equal(parseEmployeeEvaluationView(href),null);
 assert.equal(employeeEvaluationHref('unknown'),'#/employee-evaluation');
});


test('Material Sourcing links only its two existing views, keeps query, scope and busy state',async()=>{
 const {materialSourcingView,materialSourcingHref}=await import('../material-sourcing-route.js');
 assert.equal(sidebarPilotGroups()['material-sourcing'],undefined);
 const readonly=sidebarPilotGroups({materialSourcing:{selected:'list',canOpenAdd:false}})['material-sourcing'];
 assert.deepEqual(readonly.items.map(item=>item.label),['All items']);
 const ready=sidebarPilotGroups({materialSourcing:{selected:'add',canOpenAdd:true,busy:true,
  currentHash:'#/material-sourcing/add?q=test%20filter'}})['material-sourcing'];
 assert.deepEqual(ready.items.map(item=>[item.id,item.href,item.disabled]),[
  ['list','#/material-sourcing?q=test%20filter',true],['add','#/material-sourcing/add?q=test%20filter',true]
 ]);
 assert.equal(materialSourcingView(ready.items[1].href),'add');
 assert.equal(materialSourcingView('#/material-sourcing/record/fixture'),null);
 assert.equal(materialSourcingHref('list','#/another?q=never-copy'),'#/material-sourcing');
});

test('Material Sourcing view controller preserves permission and in-flight action checks',()=>{
 const text=readFileSync('frontend/app.js','utf8');
 const start=text.indexOf('function selectMaterialSourcingView(');
 const end=text.indexOf('let pendingMaterialRegistry=',start);
 assert.ok(start>=0&&end>start);
 const run=new Function('allowed','busy','ready','view',`
  let focused=0,renders=0;
  const state={mrhAddBusy:busy,mrhAddView:false};
  const materialSourcingNavigationReady=()=>ready;
  const materialSourcingFeatureProjection=()=>({canOpenAddMaterial:allowed});
  const render=()=>{renders++};
  const root={querySelector:()=>({focus:()=>{focused++}})};
  ${text.slice(start,end)}
  const accepted=selectMaterialSourcingView(view,{focusEditor:true});
  return {accepted,adding:state.mrhAddView,renders,focused};
 `);
 for(const [allowed,busy,ready] of [[false,false,true],[true,true,true],[true,false,false]])
  assert.deepEqual(run(allowed,busy,ready,'add'),{accepted:false,adding:false,renders:0,focused:0});
 assert.deepEqual(run(true,false,true,'add'),{accepted:true,adding:true,renders:1,focused:1});
 assert.deepEqual(run(false,false,true,'list'),{accepted:true,adding:false,renders:0,focused:0});
});

test('WorkTracer lists only the three existing top-level views and each route stays workspace-scoped',async()=>{
 const {parseWorkTracerView,workTracerHref}=await import('../worktracer-route.js');
 const {workspaceApplicationRouteAccess}=await import('../workspace-application-routing.js');
 const {WORK_MANAGEMENT_WORKSPACE_ID}=await import('../workspace-identity.js');
 const key='daily-department-activity';
 assert.equal(sidebarPilotGroups()[key],undefined);
 const group=sidebarPilotGroups({workTracer:{selected:'insights'}})[key];
 assert.deepEqual(group.items.map(item=>item.label),['Tasks','Team Insights','Employee Setup']);
 for(const item of group.items){
  assert.equal(parseWorkTracerView(item.href),item.id);
  assert.equal(workspaceApplicationRouteAccess(item.href,WORK_MANAGEMENT_WORKSPACE_ID).allowed,true);
  assert.equal(workspaceApplicationRouteAccess(item.href,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa').allowed,false);
 }
 assert.equal(workTracerHref('activities'),'#/daily-department-activity');
 assert.equal(parseWorkTracerView('#/daily-department-activity/personnel'),null);
 assert.equal(parseWorkTracerView('#/daily-department-activity/insights/record'),null);
});

test('IntraCom mirrors the existing signed menu, unread badge, and keeps notification targets separate',async()=>{
 const {INTRACOM_VIEWS,intracomHref,parseIntracomView}=await import('../intracom-route.js');
 assert.equal(sidebarPilotGroups().intracom,undefined);
 const standard=INTRACOM_VIEWS.filter(item=>item.id!=='reports');
 const result=sidebarPilotGroups({intracom:{selected:'notifications',sections:standard,unread:7}}).intracom;
 assert.deepEqual(result.items.map(({label})=>label),standard.map(({label})=>label));
 assert.equal(result.items.find(item=>item.id==='notifications').badge,'7');
 assert.ok(!result.items.some(({id})=>id==='new'||id==='reports'));
 for(const item of INTRACOM_VIEWS)assert.equal(parseIntracomView(intracomHref(item.id)),item.id);
 assert.equal(parseIntracomView('#/intracom?threadId=fixture&notificationId=fixture'),null);
 assert.equal(parseIntracomView('#/intracom/notifications/thread/fixture'),null);
});
