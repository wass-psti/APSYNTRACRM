/**
 * CP-CRM-LOAD-01D — Chromium acceptance for the production shell DOM helper.
 * Uses a disposable browser fixture and never connects to production data.
 */
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {chromium} from 'playwright';
import {existsSync} from 'node:fs';

const browserBin = [
 process.env.CHROME_BIN,
 '/usr/bin/google-chrome',
 '/usr/bin/chromium',
 '/usr/bin/chromium-browser',
 '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
 '/Applications/Chromium.app/Contents/MacOS/Chromium'
].find(path=>path&&existsSync(path));

assert.ok(browserBin,'Chromium unavailable');

const server = await createServer({
 configFile:'vite.config.js',
 logLevel:'error',
 server:{host:'127.0.0.1',port:0,strictPort:false}
});
server.middlewares.use((request,response,next)=>{
 if(request.url==='/frontend/__cp-crm-load-01d-navigation.html'){
  response.statusCode=200;
  response.setHeader('content-type','text/html; charset=utf-8');
  response.end('<!doctype html><html lang="en" data-aps-monday-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body></body></html>');
  return;
 }
 next();
});
let browser;

try {
 await server.listen();
 const address = server.httpServer.address();
 assert.ok(address&&typeof address==='object','Vite server did not bind a port');
 const origin = 'http://127.0.0.1:' + address.port;
 browser = await chromium.launch({
  executablePath:browserBin,
  headless:true,
  args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-extensions','--disable-sync']
 });
 const page = await browser.newPage({viewport:{width:1440,height:900}});
 const pageErrors = [];
 page.on('pageerror',error=>pageErrors.push(error.message));
 await page.goto(origin+'/frontend/__cp-crm-load-01d-navigation.html',{waitUntil:'domcontentloaded'});

 const result = await page.evaluate(async()=>{
  const [shellModule,loadingModule,routeModule] = await Promise.all([
   import('./application-shell-dom.js'),
   import('./application-loading.js'),
   import('./sidebar-active-route.js')
  ]);
  const {updateExistingApplicationShell} = shellModule;
  const {resolveApplicationLoadingState,isCurrentApplicationRouteRead} = loadingModule;
  const {sidebarActiveRoute} = routeModule;
  const ensure = (condition,message)=>{if(!condition)throw new Error(message);};
  document.documentElement.dataset.apsMondayTheme = 'light';
  const stylesheetResponse = await fetch('/frontend/apsyntra-styles.bundle.css');
  ensure(stylesheetResponse.ok,'production stylesheet fixture could not be loaded');
  const stylesheet = document.createElement('style');
  stylesheet.textContent = await stylesheetResponse.text();
  document.head.append(stylesheet);
  const fixtureStyles = document.createElement('style');
  fixtureStyles.textContent = `
   #app .aps-sidebar { width:280px !important; height:900px !important; display:flex !important; flex-direction:column !important; }
   #app .aps-sidebar .sidebar-nav-scroll { box-sizing:border-box !important; width:100% !important; height:72px !important; min-height:72px !important; max-height:72px !important; flex:0 0 72px !important; overflow:auto !important; }
   #app .aps-sidebar .nav-link { display:flex !important; height:24px !important; min-height:24px !important; padding:0 !important; }
  `;
  document.head.append(fixtureStyles);
  const ids = {
   tradelinkBoardId:'tl-board',
   fundTrackerBoardId:'frt-board',
   fueltrackBoardId:'fueltrack-board',
   timeTrackerBoardId:'tt-board',
   recentBoardIds:['ordinary-board']
  };
  const links = [
   {key:'overview',href:'#/overview',label:'Overview'},
   {key:'time-tracker',href:'#/time-tracker',label:'TimeTracker'},
   {key:'fund-tracker',href:'#/fund-tracker',label:'Fund Tracker'},
   {key:'fueltrack',href:'#/fueltrack',label:'FuelTrack+'},
   {key:'tradelink',href:'#/tradelink',label:'TradeLink'},
   {key:'talkbox',href:'#/talkbox',label:'TalkBox'},
   {key:'fm1',href:'#/fm1',label:'FM1 Ticketing'},
   {key:'paseo',href:'#/paseo',label:'Paseo de Lomboy'},
   {key:'order-intake',href:'#/order-intake',label:'Order Intake'},
   {key:'fueltrans',href:'#/fueltrans',label:'FuelTrans Support Portal'},
   {key:'tool-traceability',href:'#/tool-traceability',label:'Tool Traceability'},
   {key:'employee-evaluation',href:'#/employee-evaluation',label:'Employee Evaluation'},
   {key:'material-sourcing',href:'#/material-sourcing',label:'Material Sourcing'},
   {key:'daily-department-activity',href:'#/daily-department-activity',label:'Daily Department Activity'},
   {key:'user-role-management',href:'#/user-role-management',label:'Teams'},
   {key:'settings',href:'#/settings',label:'Settings'}
  ];
  const labels = Object.fromEntries(links.map(link=>[link.key,link.label]));
  const root = document.createElement('div');
  root.id = 'app';
  document.body.replaceChildren(root);
  let renderedIdentity = null;
  let renderedSidebarSignature = null;
  let selected = 'overview';

  function renderSidebar(){
   const markup = links.map(link=>{
    const active = selected===link.key;
    return '<a class="nav-link'+(active?' active':'')+'" href="'+link.href+'"'+
     (active?' aria-current="page"':'')+'>'+link.label+'</a>';
   }).join('');
   return '<aside class="aps-sidebar">'+
    '<div class="side-section sidebar-nav-section">WorkTracer Portal</div>'+
    '<div class="side-section sidebar-nav-section">Administration</div>'+
    '<div class="side-section sidebar-nav-section">Account</div>'+
    '<div class="sidebar-nav-scroll" style="box-sizing:border-box;width:100%;height:72px;min-height:72px;max-height:72px;flex:0 0 72px;overflow:auto">'+markup+'</div></aside>';
  }

  function renderRoute(hash,{identity='user-1|workspace-1',sidebarSignature='catalog-v1',body=null}={}){
   selected = sidebarActiveRoute(hash,ids);
   const label = labels[selected]||selected||'Overview';
   const content = body||'<section data-application="'+selected+'"><h1 data-route-label>'+label+
    '</h1><input data-draft value="route draft"></section>';
   const existing = root.querySelector(':scope > .shell');
   const reusable = !!existing&&renderedIdentity===identity;
   if(reusable){
    updateExistingApplicationShell({
     existing,
     renderedSidebarSignature,
     sidebarSignature,
     renderSidebar,
     selectedNavigation:selected,
     breadcrumb:label,
     avatarMarkup:'<span>QA</span><img alt="" hidden />',
     body:content
    });
   }else{
    root.innerHTML='<div class="shell">'+renderSidebar()+
     '<main class="main"><header class="topbar"><div class="breadcrumb"><strong>'+label+
     '</strong></div><div class="top-actions"><a class="top-avatar"><span>QA</span><img alt="" hidden /></a></div></header>'+
     '<div class="main-content">'+content+'</div></main></div>';
   }
   renderedIdentity=identity;
   renderedSidebarSignature=sidebarSignature;
   return {reusable,selected,label};
  }

  history.replaceState(null,'',location.pathname+location.search+'#/overview');
  renderRoute('#/overview');
  const documentMarker = {};
  const documentTimeOrigin = performance.timeOrigin;
  const documentNavigationEntries = performance.getEntriesByType('navigation').length;
  const shellBefore = root.querySelector('.shell');
  const sidebarBefore = root.querySelector('.aps-sidebar');
  const headerBefore = root.querySelector('.topbar');
  const mainContentBefore = root.querySelector('.main-content');
  const navScroll = root.querySelector('.sidebar-nav-scroll');
  ensure(navScroll.clientHeight===72&&navScroll.scrollHeight>navScroll.clientHeight,
   'desktop navigation fixture did not create the intended 72px scroll viewport');
  navScroll.scrollTop = 37;
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  ensure(navScroll.scrollTop===37,
   'desktop navigation fixture could not establish its initial scroll position');
  const portalHeading = root.querySelector('.aps-sidebar .side-section');
  ensure(portalHeading?.textContent.trim()==='WorkTracer Portal',
   'desktop sidebar does not display WorkTracer Portal');
  ensure(portalHeading.getBoundingClientRect().width>0,
   'desktop WorkTracer Portal heading is not visible');
  ensure(root.querySelectorAll('.aps-sidebar .side-section')[1]?.textContent.trim()==='Administration',
   'Administration section is missing');
  ensure(root.querySelectorAll('.aps-sidebar .side-section')[2]?.textContent.trim()==='Account',
   'Account section is missing');
  const lightPortalColor = getComputedStyle(portalHeading).color;
  const lightSidebarBackground = getComputedStyle(sidebarBefore).backgroundColor;
  document.documentElement.setAttribute('data-aps-monday-theme','dark');
  const darkPortalColor = getComputedStyle(portalHeading).color;
  const darkSidebarBackground = getComputedStyle(sidebarBefore).backgroundColor;
  ensure(lightPortalColor!==darkPortalColor,
   'desktop WorkTracer Portal label did not respond to dark appearance');
  ensure(lightSidebarBackground!==darkSidebarBackground,
   'desktop sidebar surface did not respond to dark appearance');
  document.documentElement.setAttribute('data-aps-monday-theme','light');
  ensure(document.documentElement.scrollWidth<=innerWidth+1,
   'desktop navigation fixture has horizontal overflow');

  window.addEventListener('hashchange',()=>renderRoute(location.hash));
  async function navigate(hash){
   if(location.hash===hash)return;
   const changed = new Promise(resolve=>window.addEventListener('hashchange',resolve,{once:true}));
   location.hash = hash;
   await changed;
  }
  async function traverse(method,expected){
   const changed = new Promise(resolve=>window.addEventListener('hashchange',resolve,{once:true}));
   history[method]();
   await changed;
   ensure(location.hash===expected,method+' should restore '+expected+' (actual '+location.hash+', history length '+history.length+')');
  }

  const routeCases = [
   ['#/time-tracker','time-tracker'],
   ['#/fund-tracker','fund-tracker'],
   ['#/fueltrack/requests','fueltrack'],
   ['#/tradelink/documents','tradelink'],
   ['#/talkbox','talkbox'],
   ['#/fm1','fm1'],
   ['#/paseo','paseo'],
   ['#/order-intake','order-intake'],
   ['#/fueltrans/ticket/123','fueltrans'],
   ['#/tool-traceability','tool-traceability'],
   ['#/employee-evaluation','employee-evaluation'],
   ['#/material-sourcing','material-sourcing'],
   ['#/daily-department-activity','daily-department-activity'],
   ['#/user-role-management','user-role-management'],
   ['#/settings','settings']
  ];
  const routeResults = [];
  for(const [hash,expected] of routeCases){
   await navigate(hash);
   const activeLinks = [...root.querySelectorAll('.aps-sidebar a.nav-link[aria-current="page"]')];
   ensure(selected===expected,hash+' should resolve to '+expected);
   ensure(activeLinks.length===1,hash+' should have exactly one active sidebar link');
   ensure(activeLinks[0].getAttribute('href')==='#/'+expected,hash+' should highlight the matching link');
   ensure(root.querySelector('.breadcrumb strong').textContent===labels[expected],hash+' should update the breadcrumb');
   ensure(root.querySelector('[data-route-label]')?.textContent===labels[expected],hash+' should update application content');
   ensure(root.querySelector('.shell')===shellBefore,hash+' replaced the CRM shell');
   ensure(root.querySelector('.aps-sidebar')===sidebarBefore,hash+' replaced the sidebar');
   ensure(root.querySelector('.topbar')===headerBefore,hash+' replaced the top navigation');
   ensure(root.querySelector('.main-content')===mainContentBefore,hash+' replaced the content host');
   ensure(root.querySelector('.sidebar-nav-scroll')===navScroll,
    hash+' replaced the sidebar scroll viewport');
   ensure(navScroll.clientHeight===72&&navScroll.scrollHeight>navScroll.clientHeight,
    hash+' changed the sidebar scroll viewport dimensions (height '+getComputedStyle(navScroll).height+
    ', scrollHeight '+navScroll.scrollHeight+', clientHeight '+navScroll.clientHeight+
    ', style '+navScroll.getAttribute('style')+')');
   ensure(navScroll.scrollTop===37,
    hash+' changed sidebar scroll position from 37 to '+navScroll.scrollTop+
    ' (scrollHeight '+navScroll.scrollHeight+', clientHeight '+navScroll.clientHeight+
    ', computed height '+getComputedStyle(navScroll).height+', flex '+getComputedStyle(navScroll).flex+')');
   routeResults.push({hash,selected,activeLinkCount:activeLinks.length});
  }

  await traverse('back','#/user-role-management');
  await traverse('back','#/daily-department-activity');
  await traverse('back','#/material-sourcing');
  await traverse('back','#/employee-evaluation');
  await traverse('back','#/tool-traceability');
  await traverse('forward','#/employee-evaluation');
  ensure(root.querySelector('.shell')===shellBefore,'history navigation replaced the shell');

  const draft = root.querySelector('[data-draft]');
  draft.value = 'unsaved local value';
  draft.focus();
  const pendingState = resolveApplicationLoadingState({
   pending:true,hasRenderedShell:true,isSignedIn:true,
   userId:'user-1',workspaceId:'workspace-1',
   renderedScope:'user-1|workspace-1'
  });
  ensure(pendingState==='retain-shell','same-scope pending read should retain the shell');
  ensure(root.querySelector('[data-draft]')===draft,'pending read replaced the active draft field');
  ensure(draft.value==='unsaved local value','pending read lost the draft value');
  ensure(document.activeElement===draft,'pending read lost input focus');

  const activeRead = {hash:'#/fund-tracker',userId:'user-1',workspaceId:'workspace-1'};
  const staleRead = {hash:'#/time-tracker',userId:'user-1',workspaceId:'workspace-1'};
  const activeContext = {currentHash:'#/fund-tracker',isSignedIn:true,userId:'user-1',workspaceId:'workspace-1'};
  ensure(isCurrentApplicationRouteRead(activeRead,activeRead,activeContext),'current route read was rejected');
  ensure(!isCurrentApplicationRouteRead(staleRead,activeRead,activeContext),'stale route response was accepted');
  ensure(!isCurrentApplicationRouteRead(activeRead,activeRead,{...activeContext,currentHash:'#/time-tracker'}),'stale hash was accepted');
  ensure(!isCurrentApplicationRouteRead(activeRead,activeRead,{...activeContext,workspaceId:'workspace-2'}),'stale workspace response was accepted');
  ensure(!isCurrentApplicationRouteRead(activeRead,activeRead,{...activeContext,userId:'user-2'}),'stale user response was accepted');

  const shellAfterHistory = root.querySelector('.shell');
  const headerAfterHistory = root.querySelector('.topbar');
  renderRoute(location.hash,{body:'<section role="alert" data-route-error><h2>Destination unavailable</h2></section>'});
  ensure(root.querySelector('.shell')===shellAfterHistory,'route error replaced the shell');
  ensure(root.querySelector('[data-route-error]'),'route error was not rendered inside the existing shell');

  const oldSidebar = root.querySelector('.aps-sidebar');
  root.querySelector('.sidebar-nav-scroll').scrollTop = 29;
  renderRoute(location.hash,{sidebarSignature:'catalog-v2'});
  ensure(root.querySelector('.shell')===shellAfterHistory,'sidebar refresh replaced the shell');
  ensure(root.querySelector('.topbar')===headerAfterHistory,'sidebar refresh replaced the header');
  ensure(root.querySelector('.aps-sidebar')!==oldSidebar,'changed sidebar catalog was not refreshed');
  ensure(root.querySelector('.sidebar-nav-scroll').scrollTop===29,'sidebar refresh lost scroll position');

  const oldScopedShell = root.querySelector('.shell');
  renderRoute('#/overview',{identity:'user-2|workspace-2'});
  ensure(root.querySelector('.shell')!==oldScopedShell,'identity/workspace transition reused the previous shell');
  ensure(!oldScopedShell.isConnected,'previous scope shell remained connected');

  ensure(performance.timeOrigin===documentTimeOrigin,'same-page route navigation changed document time origin');
  ensure(performance.getEntriesByType('navigation').length===documentNavigationEntries,'same-page route navigation created another document navigation');
  return {
   routeCases:routeResults.length,
   routeResults,
   backForward:'PASS',
   sameScopeShellRetained:true,
   sidebarCatalogRefreshPreservedScroll:true,
   scopeTransitionReplacedShell:true,
   pendingRead:'retain-shell',
   staleReadRejected:true,
   routeErrorStayedInShell:true,
   documentNavigationEntries,
   documentTimeOrigin
  };
 });

 assert.deepEqual(pageErrors,[],'Chromium reported page errors');
 assert.equal(result.routeCases,15);
 assert.equal(result.backForward,'PASS');
 assert.equal(result.sameScopeShellRetained,true);
 assert.equal(result.sidebarCatalogRefreshPreservedScroll,true);
 assert.equal(result.scopeTransitionReplacedShell,true);
 assert.equal(result.pendingRead,'retain-shell');
 assert.equal(result.staleReadRejected,true);
 assert.equal(result.routeErrorStayedInShell,true);
 console.log('CP_CRM_LOAD_01D_CHROMIUM_PASS ' + JSON.stringify({...result,pageErrors},null,2));
} finally {
 await browser?.close();
 await server.close();
}
