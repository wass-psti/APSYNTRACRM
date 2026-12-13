/** Isolated Chromium acceptance for pilot navigation; no signed or production data. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {isAbsolute,join,relative,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';

const root=process.cwd();
const html=`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head>
<body><div id="app"><div class="shell"><main class="main"><div class="main-content">
<nav class="oi-tabs" aria-label="Order Intake views">Order Intake fallback</nav>
<nav class="tt-navigation" aria-label="TimeTracker sections">TimeTracker fallback</nav>
</div></main></div></div>
<script type="module">
import { sidebarPilotGroups, renderSidebarPilotGroup } from '/frontend/app-sidebar-pilot.js';
import { mountSidebarTools } from '/frontend/shell-navigation.js';
import { sidebarIcon } from '/frontend/sidebar-visuals.js';
import {parseTimeTrackerSectionRoute} from '/frontend/apps/TimeTracker/time-tracker-section-navigation.js';
import {parseFundTrackerApplicationRoute} from '/frontend/fund-tracker-application.js';
import {renderFRTFinanceReadOnly} from '/frontend/frt-finance-ui.js';
import {parseFuelTrackApplicationRoute} from '/frontend/fueltrack-v3-application-route.js';
import {FUELTRACK_V3_ID,renderFuelTrackV3Application} from '/frontend/fueltrack-v3-application.js';
import {parseTradeLinkApplicationRoute} from '/frontend/tradelink-application-route.js';
import {renderTradeLinkApplication} from '/frontend/tradelink-application.js';
import {TRADELINK_BOARD_ID} from '/frontend/tradelink-board-items.js';
import {FUELTRANS_BOARD_ID,parseFuelTransApplicationRoute} from '/frontend/fueltrans-application-route.js';
import {syncFuelTrans as syncNativeFuelTrans} from '/frontend/fueltrans-native.js';
import {mountEmployeeEvaluation} from '/frontend/apps/EmployeeEvaluation/pages/dashboard.js';
import {employeeEvaluationHref,parseEmployeeEvaluationView} from '/frontend/employee-evaluation-route.js';
import {materialSourcingView} from '/frontend/material-sourcing-route.js';
import {parseWorkTracerView,workTracerHref} from '/frontend/worktracer-route.js';
import {createDdaHostSync} from '/frontend/dda-native-host.js';
import {mountDailyDepartmentActivity} from '/frontend/apps/DailyDepartmentActivity/activity-screen.js';
import {renderNativeMaterialSourcing} from '/frontend/apps/MaterialSourcing/native-screen.js';
import {MATERIAL_SOURCING_BOARD_ID,MATERIAL_SOURCING_GROUP,MATERIAL_SOURCING_EXISTING} from '/frontend/material-sourcing-schema-plan.js';
const app=document.getElementById('app');
const shell=app.querySelector('.shell');
const names={'order-intake':'Order Intake','time-tracker':'TimeTracker','fund-tracker':'Fund Tracker','fueltrack':'FuelTrack+','tradelink':'TradeLink','fueltrans':'FuelTrans Support Portal','employee-evaluation':'Employee Evaluation','material-sourcing':'Material Sourcing','daily-department-activity':'WorkTracer Portal'};
let saved=[];
let fuelTrans=null,employeeEvaluation=null,evalController=null;
const portalFixture=new URLSearchParams(location.search).has('portal');
const portalWorkspace='00000000-0000-4000-8000-000000000001',portalUser='00000000-0000-4000-8000-000000000002';
const portalScope={workspaceId:portalWorkspace,userId:portalUser,boardId:FUELTRANS_BOARD_ID};
if(portalFixture){
 window.fetch=async(input,options)=>{
  const url=new URL(typeof input==='string'?input:input.url);
  if(options?.method!=='GET')throw Error('Fixture must not mutate data');
  const rows=url.pathname.endsWith('/fueltrans_memberships')?
   [{workspace_id:portalWorkspace,user_id:portalUser,role:'viewer',client_code:null,enabled:true,status:'active',display_name:'Fixture Viewer'}]:[];
  return new Response(JSON.stringify(rows),{headers:{'content-type':'application/json','content-range':'*/7'}});
 };
 const container=document.createElement('div');container.id='fueltrans-native-host';
 shell.querySelector('.main-content').append(container);
 window.fixtureFuelNavigate=opts=>syncNativeFuelTrans.navigate(opts);
 syncNativeFuelTrans({container,...portalScope,base:'#/fueltrans',
  route:parseFuelTransApplicationRoute(location.hash.slice(2).split('/'))?.route??'dashboard',
  auth:{userId:portalUser,token:async()=>'fixture',getVerifiedUser:async()=>({id:portalUser,email:'viewer@example.test'})},
  api:{allowed:async()=>true,context:async()=>({user_id:portalUser,workspace_id:portalWorkspace}),
   board:async()=>({board:{workspace_id:portalWorkspace,name:'FuelTrans Standalone'}}),rpc:async()=>true},
  onNavigation:next=>{if(JSON.stringify(next)!==JSON.stringify(fuelTrans)){fuelTrans=next;render();}}
 });
}
const tracerFixture=new URLSearchParams(location.search).has('worktracer');
let tracerView=tracerFixture?parseWorkTracerView(location.hash):null;
let tracerScope=null,tracerSync=null;
if(tracerFixture){
 const container=document.createElement('div');container.id='dda-native-host';
 shell.querySelector('.main-content').append(container);
 tracerScope={userId:portalUser,workspaceId:portalWorkspace};
 const directory={departments:[{id:'d',name:'Engineering'}],people:[{id:'p',name:'Fixture Employee',departmentId:'d'}]};
 const snapshot={workspaceId:portalWorkspace,revision:1,directory,categories:[],records:[]};
 const controller={load:async()=>snapshot,getRecords:()=>[],storeDraft(){},recoverDraft:()=>null,dispose(){}};
 window.tracerMounts=0;
 tracerSync=createDdaHostSync({load:async()=>({
  mountActivityRuntime(node,options){
   window.tracerMounts++;
   return mountDailyDepartmentActivity(node,controller,options);
  }
 })});
 void tracerSync({...tracerScope,container,view:tracerView,
  auth:{userId:portalUser,isSignedIn:true},api:{},onViewChange(next){
   tracerView=next;
   history.pushState(null,'',workTracerHref(next));
   render();
  }});
}
const materialFixture=new URLSearchParams(location.search).get('material');
const materialWorkspace='00000000-0000-4000-8000-000000000001';
const materialDetail={board:{id:MATERIAL_SOURCING_BOARD_ID,name:'Material Request Hub',status:'active',workspace_id:materialWorkspace},
 groups:[MATERIAL_SOURCING_GROUP],columns:MATERIAL_SOURCING_EXISTING.map((field,i)=>({
 id:'11111111-1111-4111-8111-'+String(i+1).padStart(12,'0'),name:field.name,data_type:field.type,visible:true
 })),items:[],values:[]};
const evaluationFixture=new URLSearchParams(location.search).get('evaluation');
let acceptedEvaluationHash=location.hash;
if(evaluationFixture){
 const holder=document.createElement('div');holder.id='employee-evaluation-native-host';
 shell.querySelector('.main-content').append(holder);
 const read=()=>parseEmployeeEvaluationView(location.hash);
 const fixtureActor={id:'employee-fixture',name:'Fixture Account',department:'Engineering',role:'employee',active:true};
 const snapshot={scope:evaluationFixture,actor:fixtureActor,employees:[],evaluations:[],settings:null};
 evalController=mountEmployeeEvaluation(holder,{load:async()=>snapshot,isSnapshotCurrent:s=>s===snapshot},{
  readView:read,
  onNavigation:(next,mode)=>{
   const href=employeeEvaluationHref(next.selected);
   if(mode!=='none'){
    if(location.hash!==href)history[mode==='push'?'pushState':'replaceState'](null,'',href);
    acceptedEvaluationHash=href;
   }
   if(JSON.stringify(employeeEvaluation)!==JSON.stringify(next)){employeeEvaluation=next;render();}
  }
 });
 window.fixtureEvaluation=evalController;
}
function render(){
 const material=materialFixture?materialSourcingView(location.hash):null;
 shell.querySelector('.ms-native-sourcing')?.remove();
 if(material)shell.querySelector('.main-content').insertAdjacentHTML('beforeend',renderNativeMaterialSourcing(
  materialDetail,{},new Date(),{view:material,workspaceId:materialWorkspace,featureCapabilities:{role:'ADMIN',canViewMaterials:true,
  canOpenAddMaterial:materialFixture==='ready',canCreateMaterial:false,canImportMaterials:true,canBatchOperations:true,
  canViewSupplierReferences:true}}));
 const order=location.hash.startsWith('#/order-intake')?location.hash:null;
 const tt=parseTimeTrackerSectionRoute(location.hash);
 const fund=location.hash.startsWith('#/fund-tracker')?parseFundTrackerApplicationRoute(location.hash):null;
 const fuel=parseFuelTrackApplicationRoute(location.hash.slice(2).split('/'));
 shell.querySelector('.ft3-app')?.remove();
 if(fuel)shell.querySelector('.main-content').insertAdjacentHTML('beforeend',renderFuelTrackV3Application({section:fuel.section,detail:{
  board:{id:FUELTRACK_V3_ID,name:'FuelTrack+ v3',status:'active',
   workspace_id:'00000000-0000-4000-8000-000000000001',description:'[APSYNTRA:MODULE:fueltrack:v1] Fixture'},
  items:[],columns:[],values:[]
 }}));
 shell.querySelector('.frt-ref')?.remove();
 if(fund)shell.querySelector('.main-content').insertAdjacentHTML('beforeend',renderFRTFinanceReadOnly({view:fund.view}));
 const restricted=new URLSearchParams(location.search).has('restricted');
 const trade=parseTradeLinkApplicationRoute(location.hash.slice(2).split('/'));
 const tradeWorkspace='00000000-0000-4000-8000-000000000001';
 shell.querySelector('.tl-reference-portal')?.remove();
 if(trade)shell.querySelector('.main-content').insertAdjacentHTML('beforeend',renderTradeLinkApplication({
  workspaceId:tradeWorkspace,section:trade.section,canCreate:!restricted,
  detail:{board:{id:TRADELINK_BOARD_ID,name:'TradeLink',status:'active',
   description:'[APSYNTRA:MODULE:tradelink:v1]',workspace_id:tradeWorkspace},groups:[],items:[],columns:[]}
 }));
 const groups=sidebarPilotGroups({orderRoute:order,fundTracker:fund||{},
  tradeLink:trade?{selected:trade.section,canCreate:!restricted}:{},fuelTrans,employeeEvaluation,
  workTracer:tracerFixture?{selected:tracerView}:null,
  materialSourcing:material?{selected:material,canOpenAdd:materialFixture==='ready',currentHash:location.hash}:null,
  fuelTrack:fuel?{...(fuel.section==='analytics'?fuel:{}),selected:fuel.section}:{},timeTracker:{selected:tt,leave:!restricted,team:!restricted,gps:!restricted,employees:!restricted}});
 const lines=Object.keys(names).map(key=>{
  const name=names[key], active=key==='order-intake'?!!order:key==='time-tracker'?!!tt:key==='fund-tracker'?!!fund:key==='fueltrack'?!!fuel:key==='tradelink'?!!trade:key==='fueltrans'?portalFixture:key==='employee-evaluation'?!!evaluationFixture:key==='material-sourcing'?!!materialFixture:tracerFixture;
  const parent='<a class="nav-link '+(active?'active':'')+'" data-global-search-application="true" title="'+name+'" aria-label="'+name+'" href="#/'+key+'"'+(active?' aria-current="page"':'')+'><span class="nav-ico">'+sidebarIcon('clock')+'</span><span class="nav-label">'+name+'</span></a>';
  return groups[key]?renderSidebarPilotGroup({key,label:name,parent,group:groups[key],active,escape:String,chevron:sidebarIcon('chevron')}):parent;
 });
 const sidebar=document.createElement('aside');
 sidebar.className='sidebar aps-sidebar';
 sidebar.dataset.adminRail='';
 sidebar.dataset.appOrderScope='fixture:work';
 sidebar.dataset.appOrderEditable='true';
 sidebar.dataset.appOrder=JSON.stringify(saved);
 sidebar.innerHTML='<div class="sidebar-brand-wrap">APSYNTRA CRM</div><div class="sidebar-nav-scroll" id="sidebar-navigation-content"><nav class="nav-list" aria-label="Primary"><div class="side-section" data-app-heading>Application</div>'+lines.join('')+'</nav></div>';
 const previous=shell.querySelector('.aps-sidebar');
 if(previous)previous.replaceWith(sidebar);else shell.prepend(sidebar);
}
app.addEventListener('aps:app-order-change',event=>{saved=event.detail.routes;window.savedOrder=saved});
window.addEventListener('hashchange',()=>{
 if(portalFixture){
  const route=parseFuelTransApplicationRoute(location.hash.slice(2).split('/'))?.route;
  if(route)syncNativeFuelTrans.navigate({...portalScope,route});
 }else if(tracerSync){
  const next=parseWorkTracerView(location.hash)||'activities';
  if(tracerSync.select({...tracerScope,view:next})===false)history.replaceState(null,'',workTracerHref(tracerView));
  else{tracerView=next;render();}
 }else if(evalController){
  const view=parseEmployeeEvaluationView(location.hash);
  if(view&&evalController.selectView(view,{fromRoute:true})===false)
   history.replaceState(null,'',acceptedEvaluationHash);
 }else render();
});
render();
mountSidebarTools(app);
window.fixtureReady=true;
</script></body></html>`;
const server=createServer((req,res)=>{
 const pathname=new URL(req.url,'http://127.0.0.1').pathname;
 if(pathname==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);return;}
 const local=resolve(root,'.'+pathname), rel=relative(root,local);
 if(isAbsolute(rel)||!rel.startsWith('frontend/')||!existsSync(local)||!/[.](?:js|css|woff2)$/.test(local)){res.writeHead(404).end();return;}
 res.setHeader('Content-Type',local.endsWith('.css')?'text/css':local.endsWith('.woff2')?'font/woff2':'text/javascript');
 res.end(readFileSync(local));
});
const chrome=[process.env.CHROMIUM_BIN,'/usr/bin/google-chrome','/usr/bin/chromium',
 '/Applications/Chromium.app/Contents/MacOS/Chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
 .filter(Boolean).find(existsSync);
if(!chrome)throw Error('Set CHROMIUM_BIN to a Chromium installation');
const profile=mkdtempSync(join(tmpdir(),'aps-sidebar-qol-'));
const wait=async fn=>{for(let i=0;i<100;i++){try{const result=await fn();if(result)return result}catch{}await delay(100)}throw Error('Browser startup timeout')};
let child,ws;const pending=new Map();let id=0;
const call=(method,params={})=>new Promise((resolve,reject)=>{
 const key=++id;const timeout=setTimeout(()=>{pending.delete(key);reject(Error('CDP timeout '+method))},12000);
 pending.set(key,{resolve:v=>{clearTimeout(timeout);resolve(v)},reject:e=>{clearTimeout(timeout);reject(e)}});
 ws.send(JSON.stringify({id:key,method,params}));
});
const evaluate=async expression=>{
 const response=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
 if(response.exceptionDetails)throw Error(response.exceptionDetails.text);
 return response.result?.value;
};
try{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 child=spawn(chrome,['--headless=new','--no-first-run','--disable-background-networking','--disable-extensions','--disable-sync','--no-sandbox','--user-data-dir='+profile,'--remote-debugging-port=0','about:blank'],{stdio:'ignore'});
 const active=join(profile,'DevToolsActivePort');await wait(()=>existsSync(active));
 const port=+readFileSync(active,'utf8').split('\n')[0];
 const target=await(await fetch('http://127.0.0.1:'+port+'/json/new?about:blank',{method:'PUT'})).json();
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((ok,fail)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',fail,{once:true})});
 ws.addEventListener('message',event=>{
  const msg=JSON.parse(String(event.data));const entry=pending.get(msg.id);if(!entry)return;
  pending.delete(msg.id);if(msg.error)entry.reject(Error(msg.error.message));else entry.resolve(msg.result);
 });
 await call('Runtime.enable');await call('Page.enable');await call('Emulation.setFocusEmulationEnabled',{enabled:true});
 const url='http://127.0.0.1:'+server.address().port;
 for(const width of [1440,768,390,320]){
  await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<768});
  await call('Page.navigate',{url:url+'/#/time-tracker/view/clock'});
  await wait(()=>evaluate("window.fixtureReady===true"));
  const result=await evaluate(`(()=>{
   const app=document.getElementById('app'), shell=app.querySelector('.shell');
   if(innerWidth<=810)shell.classList.add('sidebar-mobile-open');
   const group=key=>app.querySelector('[data-sidebar-app-group="'+key+'"]');
   const children=key=>[...group(key).querySelectorAll('[data-sidebar-child]')];
   const tt=group('time-tracker'), order=group('order-intake');
   const selected=app.querySelectorAll('.aps-sidebar [aria-current="page"]');
   const current=selected[0]?.textContent;
   const initialHash=location.hash;
   const fallback=()=>getComputedStyle(app.querySelector('.tt-navigation')).display!=='none';
   const initialFallback=fallback(),toggle=tt.querySelector('button');
   const fold=app.querySelector('[data-app-disclosure]');
   fold.click();
   const foldedFallback=fallback() && !tt.getClientRects().length;
   fold.click();
   const restoredGroup=tt.getClientRects().length>0 && !tt.querySelector('ul').hidden && fallback()===initialFallback;
   const touchHeight=toggle.getBoundingClientRect().height;
   const activeHeight=selected[0]?.getBoundingClientRect().height;
   const disclosure=toggle.querySelector('svg')?.dataset.lucideIcon;
   const openRotation=getComputedStyle(toggle.querySelector('svg')).transform;
   toggle.click();
   const hides=tt.querySelector('ul').hidden, localFallback=fallback();
   toggle.click();
   const press=(node,key)=>node.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
   toggle.focus();
   press(toggle,'ArrowRight');
   const entered=document.activeElement===children('time-tracker')[0];
   press(document.activeElement,'ArrowDown');
   const moved=document.activeElement===children('time-tracker')[1];
   press(document.activeElement,'Escape');
   const restored=document.activeElement===toggle && tt.dataset.sidebarAppExpanded==='false' && tt.querySelector('ul').hidden;
   press(toggle,'ArrowRight');
   const expanded=tt.dataset.sidebarAppExpanded==='true' && !tt.querySelector('ul').hidden;
   const search=app.querySelector('#aps-sidebar-board-search');
   search.value='my hours'; search.dispatchEvent(new Event('input'));
   const childResult=children('time-tracker').filter(node=>!node.closest('[hidden]')).map(n=>n.textContent);
   const otherHidden=order.classList.contains('aps-search-hidden');
   search.focus();
   press(search,'ArrowDown');
   const firstResult=document.activeElement.textContent==='My Hours' && toggle.disabled;
   search.value=''; search.dispatchEvent(new Event('input'));
   const mover=tt.querySelector('a.nav-link');
   shell.classList.add('sidebar-user-collapsed');
   shell.classList.remove('sidebar-mobile-open');
   mover.focus();
   const tip=document.querySelector('.aps-rail-tooltip:popover-open');
   const anchored=tip?.textContent==='TimeTracker' && tip.getBoundingClientRect().left>=mover.getBoundingClientRect().right;
   press(mover,'Escape');
   const dismissed=!document.querySelector('.aps-rail-tooltip') && mover.title==='TimeTracker';
   shell.classList.remove('sidebar-user-collapsed');
   if(innerWidth<=810)shell.classList.add('sidebar-mobile-open');
   mover.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',altKey:true,bubbles:true,cancelable:true}));
   const groupOrder=[...app.querySelectorAll('[data-sidebar-app-group]')].map(g=>g.dataset.sidebarAppGroup);
   const href=children('time-tracker').find(n=>n.textContent==='Log').getAttribute('href');
   const beforeNavigation=location.hash===initialHash;
   const overflow=document.documentElement.scrollWidth>innerWidth+1;
   children('time-tracker').find(n=>n.textContent==='Log').click();
   return {foldedFallback,restoredGroup,entered,moved,restored,expanded,firstResult,anchored,dismissed,count:selected.length,current,hides,initialFallback,localFallback,childResult,otherHidden,groupOrder,href,beforeNavigation,overflow,touchHeight,activeHeight,disclosure,openRotation};
  })()`);
  for(const key of ['foldedFallback','restoredGroup','entered','moved','restored','expanded','firstResult','anchored','dismissed']) {
   assert.equal(result[key],true,key+' at '+width);
  }
  assert.equal(result.count,1);
  assert.equal(result.current,'Clock');
  assert.equal(result.hides,true);
  assert.equal(result.initialFallback,width<=810);
  assert.equal(result.localFallback,true);
  assert.deepEqual(result.childResult,['My Hours']);
  assert.equal(result.otherHidden,true);
  assert.deepEqual(result.groupOrder,['time-tracker','order-intake','fund-tracker','fueltrack','tradelink']);
  assert.equal(result.href,'#/time-tracker/view/log');
  assert.equal(result.beforeNavigation,true);
  assert.equal(result.overflow,false);
  assert.ok(result.touchHeight>=(width<=810?44:42));
  assert.ok(width<=810?result.activeHeight>=44:result.activeHeight<=34,'compact desktop, touch-safe mobile');
  assert.equal(result.disclosure,'chevron-right');
  assert.match(result.openRotation,/^matrix\(0, 1, -1, 0, /);
  await wait(()=>evaluate("document.querySelector('.aps-sidebar [aria-current=page]')?.textContent==='Log'"));
  await evaluate("history.back()");
  await wait(()=>evaluate("document.querySelector('.aps-sidebar [aria-current=page]')?.textContent==='Clock'"));
  await call('Page.navigate',{url:url+'/?restricted=1#/time-tracker/view/clock'});
  await wait(()=>evaluate("window.fixtureReady===true"));
  const restricted=await evaluate("[...document.querySelectorAll('[data-sidebar-app-group=time-tracker] [data-sidebar-child]')].map(e=>e.textContent)");
  for(const disabled of ['Employees','Team','GPS','Leave Manager'])assert.equal(restricted.includes(disabled),false);
  await call('Page.navigate',{url:url+'/#/fund-tracker?company=WASS&status=pending&filing=FILED&search=fixture&page=2'});
  await wait(()=>evaluate("window.fixtureReady===true && document.querySelector('[data-sidebar-app-group=fund-tracker].is-current-app')"));
  const fund=await evaluate(`(async()=>{
   const app=document.getElementById('app'),shell=app.querySelector('.shell');
   if(innerWidth<=810)shell.classList.add('sidebar-mobile-open');
   const group=app.querySelector('[data-sidebar-app-group=fund-tracker].is-current-app');
   const menu=group.querySelector('ul');
   const fallback=()=>getComputedStyle(app.querySelector('.frt-ref-nav')).display!=='none';
   const labels=[...menu.querySelectorAll('a')].map(a=>a.textContent);
   const initial=fallback();
   group.querySelector('button').click();
   const collapsed=fallback()&&menu.hidden;
   group.querySelector('button').click();
   document.documentElement.setAttribute('data-aps-monday-theme','dark');
   const current=menu.querySelector('[aria-current]');
   await Promise.all(current.getAnimations().map(animation=>animation.finished));
   const dark=getComputedStyle(current).color, surface=getComputedStyle(current).backgroundColor;
   const tokenSample=document.createElement('span');
   tokenSample.style.color='var(--shell-accent)';
   tokenSample.style.backgroundColor='var(--shell-selected)';
   shell.append(tokenSample);
   const expectedDark=getComputedStyle(tokenSample).color;
   const expectedSurface=getComputedStyle(tokenSample).backgroundColor;
   tokenSample.remove();
   document.documentElement.removeAttribute('data-aps-monday-theme');
   menu.querySelectorAll('a')[2].click();
   return {labels,initial,collapsed,dark,surface,expectedDark,expectedSurface};
  })()`);
  assert.deepEqual(fund.labels,['Fund Tracker','Executive Dashboard','OPEX Analytics','User Manual']);
  assert.equal(fund.initial,width<=810);
  assert.equal(fund.collapsed,true);
  assert.equal(fund.dark,fund.expectedDark);
  assert.equal(fund.surface,fund.expectedSurface);
  await wait(()=>evaluate("location.hash.includes('view=opex') && document.querySelector('.aps-sidebar [aria-current=page]')?.textContent==='OPEX Analytics'"));
  const fundQuery=new URLSearchParams((await evaluate('location.hash')).split('?')[1]);
  for(const [key,val] of [['company','WASS'],['status','pending'],['filing','FILED'],['search','fixture']])
   assert.equal(fundQuery.get(key),val);
  assert.equal(fundQuery.has('page'),false);
  await evaluate("history.back()");
  await wait(()=>evaluate("document.querySelector('.aps-sidebar [aria-current=page]')?.textContent==='Fund Tracker' && location.hash.includes('page=2')"));
  await call('Page.navigate',{url:url+'/#/fueltrack/analytics/efficiency/month/spend'});
  await wait(()=>evaluate("window.fixtureReady===true && document.querySelector('[data-sidebar-app-group=fueltrack].is-current-app')"));
  const fuel=await evaluate(`(()=>{
   const app=document.getElementById('app'),shell=app.querySelector('.shell');
   if(innerWidth<=810)shell.classList.add('sidebar-mobile-open');
   const group=app.querySelector('[data-sidebar-app-group=fueltrack]');
   const menu=group.querySelector('ul');
   const fallback=()=>getComputedStyle(app.querySelector('.ft3-app-tabs')).display!=='none';
   const labels=[...menu.querySelectorAll('a')].map(a=>a.textContent);
   const analytics=menu.querySelector('[aria-current=page]').getAttribute('href');
   const initial=fallback();
   group.querySelector('button').click();
   const collapsed=fallback()&&menu.hidden;
   group.querySelector('button').click();
   const request=menu.querySelector('a[href="#/fueltrack/new-request"]');
   request.click();
   return {labels,analytics,initial,collapsed};
  })()`);
  assert.deepEqual(fuel.labels,['Dashboard','Analytics','All Requests','New Fuel Request','Approvals','LightFuels','Activity']);
  assert.equal(fuel.analytics,'#/fueltrack/analytics/efficiency/month/spend');
  assert.equal(fuel.initial,width<=810);
  assert.equal(fuel.collapsed,true);
  await wait(()=>evaluate("location.hash==='#/fueltrack/new-request' && document.querySelector('.aps-sidebar [aria-current=page]')?.textContent==='New Fuel Request'"));
  await evaluate("history.back()");
  await wait(()=>evaluate("location.hash==='#/fueltrack/analytics/efficiency/month/spend' && document.querySelector('.aps-sidebar [aria-current=page]')?.textContent==='Analytics'"));
  await call('Page.navigate',{url:url+'/?restricted=1#/tradelink/documents'});
  await wait(()=>evaluate("window.fixtureReady===true && document.querySelector('[data-sidebar-app-group=tradelink].is-current-app')"));
  const trade=await evaluate(`(()=>{
   const app=document.getElementById('app'),shell=app.querySelector('.shell');
   if(innerWidth<=810)shell.classList.add('sidebar-mobile-open');
   const group=app.querySelector('[data-sidebar-app-group=tradelink]');
   const menu=group.querySelector('ul');
   const fallback=()=>getComputedStyle(app.querySelector('.tl-reference-portal-links')).display!=='none';
   const initial=fallback();
   const denied=menu.querySelector('[aria-disabled=true]')?.textContent;
   const labels=[...menu.querySelectorAll('a')].map(a=>a.textContent);
   group.querySelector('button').click();
   const collapsed=fallback()&&menu.hidden;
   group.querySelector('button').click();
   menu.querySelector('a[href="#/tradelink/analytics"]').click();
   return {denied,labels,initial,collapsed};
  })()`);
  assert.deepEqual(trade.labels,['All Documents','Activity','Analytics','User Manual']);
  assert.equal(trade.denied,'Create New');
  assert.equal(trade.initial,width<=810);
  assert.equal(trade.collapsed,true);
  await wait(()=>evaluate("location.hash==='#/tradelink/analytics' && document.querySelector('.aps-sidebar [aria-current=page]')?.textContent==='Analytics'"));
  await evaluate("history.back()");
  await wait(()=>evaluate("document.querySelector('.aps-sidebar [aria-current=page]')?.textContent==='All Documents'"));
  await call('Page.navigate',{url:url+'/#/tradelink/documents'});
  await wait(()=>evaluate("window.fixtureReady===true && document.querySelector('[data-sidebar-app-group=tradelink] a[href=\"#/tradelink/drafts/quotation\"]')"));
  await call('Page.navigate',{url:url+'/?portal=1#/fueltrans/tickets'});
  await wait(()=>evaluate(`document.querySelector('[data-sidebar-app-group=fueltrans] a[aria-label*="7 active tickets"]')`));
  const trans=await evaluate(`(()=>{
   const shell=document.querySelector('.shell');
   if(innerWidth<=810)shell.classList.add('sidebar-mobile-open');
   const group=document.querySelector('[data-sidebar-app-group=fueltrans]');
   const native=document.querySelector('#fueltrans-native-host > section');
   window.initialFuelPortal=native;
   const fallback=()=>getComputedStyle(native.shadowRoot.querySelector('.ft-sidebar')).display!=='none';
   const links=[...group.querySelectorAll('[data-sidebar-child]')].map(a=>a.getAttribute('href'));
   const initial=fallback();
   group.querySelector('button').click();
   const collapsed=fallback();
   group.querySelector('button').click();
   const disallowed=window.fixtureFuelNavigate({workspaceId:'00000000-0000-4000-8000-000000000001',
    userId:'00000000-0000-4000-8000-000000000002',boardId:'wrong-board',route:'users'});
   group.querySelector('a[data-sidebar-child][href="#/fueltrans"]').click();
   return {links,initial,collapsed,disallowed};
  })()`);
  assert.ok(trans.links.includes('#/fueltrans/tickets'));
  assert.ok(trans.links.includes('#/fueltrans/reports'));
  for(const excluded of ['admin','create-ticket','users','disaster-recovery'])
   assert.ok(!trans.links.includes('#/fueltrans/'+excluded));
  assert.equal(trans.initial,width<=810);
  assert.equal(trans.collapsed,true);
  assert.equal(trans.disallowed,false);
  await wait(()=>evaluate("location.hash==='#/fueltrans' && document.querySelector('[data-sidebar-app-group=fueltrans] [aria-current=page]')?.textContent==='Dashboard'"));
  await evaluate("history.back()");
  await wait(()=>evaluate("location.hash==='#/fueltrans/tickets' && document.querySelector('[data-sidebar-app-group=fueltrans] [aria-current=page]')?.getAttribute('href')==='#/fueltrans/tickets'"));
  assert.equal(await evaluate("document.querySelector('#fueltrans-native-host > section')===window.initialFuelPortal"),true);
  await call('Page.navigate',{url:url+'/?evaluation=management#/employee-evaluation/analytics'});
  await wait(()=>evaluate(`document.querySelector('[data-sidebar-app-group=employee-evaluation] [aria-current]')?.textContent==='HR Analytics'`));
  const evaluation=await evaluate(`(()=>{
   const shell=document.querySelector('.shell');
   if(innerWidth<=810)shell.classList.add('sidebar-mobile-open');
   const group=document.querySelector('[data-sidebar-app-group=employee-evaluation]');
   const native=document.querySelector('.ee-app');
   window.initialEvaluation=native;
   const fallback=()=>getComputedStyle(native.querySelector('[data-ee-tabs]')).display!=='none';
   const initial=fallback();
   group.querySelector('button').click();
   const collapsed=fallback();
   group.querySelector('button').click();
   const labels=[...group.querySelectorAll('[data-sidebar-child]')].map(a=>a.textContent);
   const editor=native.querySelector('[data-ee-editor]');
   editor.hidden=false;editor.showModal();
   const denied=window.fixtureEvaluation.selectView('directory',{fromRoute:true})===false;
   const kept=editor.open;
   editor.close();editor.hidden=true;
   group.querySelector('a[data-sidebar-child][href="#/employee-evaluation"]').click();
   return {initial,collapsed,labels,denied,kept};
  })()`);
  assert.equal(evaluation.initial,width<=810);
  assert.equal(evaluation.collapsed,true);
  assert.deepEqual(evaluation.labels,['Employee Directory','Configuration','HR Analytics','GM','Supervisor']);
  assert.equal(evaluation.denied,true);
  assert.equal(evaluation.kept,true);
  await wait(()=>evaluate("location.hash==='#/employee-evaluation' && document.querySelector('.ee-app').dataset.eeView==='directory'"));
  await evaluate("history.back()");
  await wait(()=>evaluate("location.hash==='#/employee-evaluation/analytics' && document.querySelector('.ee-app').dataset.eeView==='analytics'"));
  assert.equal(await evaluate("window.initialEvaluation===document.querySelector('.ee-app')"),true);
  await call('Page.navigate',{url:url+'/?evaluation=personal#/employee-evaluation/analytics'});
  await wait(()=>evaluate("window.fixtureReady && location.hash==='#/employee-evaluation' && document.querySelector('.ee-app').dataset.eeView==='personal'"));
  assert.equal(await evaluate("Boolean(document.querySelector('[data-sidebar-app-group=employee-evaluation]'))"),false);
  await call('Page.navigate',{url:url+'/?material=ready#/material-sourcing?q=fixture'});
  await wait(()=>evaluate(`document.querySelector('[data-sidebar-app-group=material-sourcing] [aria-current]')?.textContent==='All items'`));
  const material=await evaluate(`(()=>{
   const shell=document.querySelector('.shell');
   if(innerWidth<=810)shell.classList.add('sidebar-mobile-open');
   const group=document.querySelector('[data-sidebar-app-group=material-sourcing]');
   const native=document.querySelector('.ms-native-sourcing');
   const viewButton=native.querySelector('.mrh-tracker-viewtabs [data-action="mrh-add-view"]');
   const bulk=native.querySelector('[data-action="mrh-native-import"]');
   const visible=node=>getComputedStyle(node).display!=='none'&&node.getBoundingClientRect().height>0;
   const nativeInitially=visible(viewButton), bulkInitially=visible(bulk);
   group.querySelector('button').click();
   const nativeCollapsed=visible(viewButton);
   group.querySelector('button').click();
   const labels=[...group.querySelectorAll('[data-sidebar-child]')].map(a=>a.textContent);
   group.querySelector('a[href^="#/material-sourcing/add"]').click();
   return {labels,nativeInitially,nativeCollapsed,bulkInitially};
  })()`);
  assert.equal(material.nativeInitially,width<=810);
  assert.equal(material.nativeCollapsed,true);
  assert.equal(material.bulkInitially,true);
  assert.deepEqual(material.labels,['All items','Add Material']);
  await wait(()=>evaluate("location.hash==='#/material-sourcing/add?q=fixture' && document.querySelector('.ms-native-sourcing--add')"));
  await evaluate("history.back()");
  await wait(()=>evaluate("location.hash==='#/material-sourcing?q=fixture' && !document.querySelector('.ms-native-sourcing--add')"));
  await call('Page.navigate',{url:url+'/?worktracer=1#/daily-department-activity/insights'});
  await wait(()=>evaluate("document.querySelector('.dda-app')?.dataset.view==='insights' && document.querySelector('[data-sidebar-app-group=daily-department-activity] [aria-current]')?.textContent==='Team Insights'"));
  const tracer=await evaluate(`(()=>{
   const shell=document.querySelector('.shell');
   if(innerWidth<=810)shell.classList.add('sidebar-mobile-open');
   const group=shell.querySelector('[data-sidebar-app-group=daily-department-activity]');
   const native=shell.querySelector('.dda-view-nav');
   const fallback=()=>getComputedStyle(native).display!=='none';
   const initial=fallback();
   group.querySelector('button').click();
   const collapsed=fallback();
   group.querySelector('button').click();
   document.querySelector('[data-app-disclosure]').click();
   const folded=fallback();
   document.querySelector('[data-app-disclosure]').click();
   const labels=[...group.querySelectorAll('[data-sidebar-child]')].map(a=>a.textContent);
   group.querySelector('a[href="#/daily-department-activity"]').click();
   return {labels,initial,collapsed,folded};
  })()`);
  assert.deepEqual(tracer.labels,['Tasks','Team Insights','Employee Setup']);
  assert.equal(tracer.initial,width<=810);
  assert.equal(tracer.collapsed,true);
  assert.equal(tracer.folded,true);
  await wait(()=>evaluate("location.hash==='#/daily-department-activity' && document.querySelector('.dda-app').dataset.view==='activities'"));
  await evaluate("history.back()");
  await wait(()=>evaluate("location.hash==='#/daily-department-activity/insights' && document.querySelector('.dda-app').dataset.view==='insights'"));
  await evaluate("history.forward()");
  await wait(()=>evaluate("location.hash==='#/daily-department-activity' && document.querySelector('.dda-app').dataset.view==='activities'"));
  await evaluate(`(()=>{
   document.querySelector('[data-dda-form=new] button').click();
   const input=document.querySelector('dialog[data-dda-modal] [name=title]');
   input.value='Keep this draft';input.dispatchEvent(new Event('input',{bubbles:true}));
   location.hash='#/daily-department-activity/employee-setup';
  })()`);
  await wait(()=>evaluate("location.hash==='#/daily-department-activity' && document.querySelector('dialog[data-dda-modal] [name=title]')?.value==='Keep this draft'"));
  await evaluate("document.querySelector('[data-dda-action=close-editor]').click()");
  await evaluate(`document.querySelector('[data-sidebar-app-group=daily-department-activity] a[href="#/daily-department-activity/employee-setup"]').click()`);
  await wait(()=>evaluate("document.querySelector('.dda-app').dataset.view==='organization'&&document.querySelector('[data-sidebar-app-group=daily-department-activity] [aria-current]')?.textContent==='Employee Setup'"));
  assert.equal(await evaluate("window.tracerMounts"),1);
  assert.equal(await evaluate("document.querySelectorAll('[data-dda-action=organization-view]').length"),3);
  console.log('APP_SIDEBAR_PILOT_BROWSER_PASS '+width);
 }
}finally{
 ws?.close();child?.kill('SIGTERM');await new Promise(ok=>server.close(ok));await delay(350);
 try{rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200})}catch{}
}
