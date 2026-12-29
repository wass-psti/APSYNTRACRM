/**
 * CP-SHELL-01 browser acceptance: sidebar app+board search, app reordering
 * (admin-only drag, workspace-wide order via aps:app-order-change), uniform top-bar
 * controls, and the account menu (theme, Log Out, keyboard).
 * Loads the real CSS bundle and monday-inspired-ui.js against shell markup
 * that mirrors frontend/app.js sidebar()/topbar output.
 */
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const repo=fileURLToPath(new URL('..',import.meta.url));
const shots=process.env.CP_SHELL_SHOTS||'';
const types={'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.html':'text/html'};
const apps=[['#/time-tracker','TimeTracker'],['#/fund-tracker','Fund Tracker'],['#/fueltrack','FuelTrack+'],['#/tradelink','TradeLink'],['#/task-traceability','WorkTracer Portal']];
const link=(href,label,app)=>'<a class="nav-link" href="'+href+'" title="'+label+'" aria-label="'+label+'"'+(app?' data-global-search-application="true"':'')+'><span class="nav-ico"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"><circle cx="12" cy="12" r="8"/></svg></span><span class="nav-label">'+label+'</span></a>';
// CP-SHELL-04: the app order is shared by the workspace and only admins may change it.
// The host renders the saved order into data-app-order and the admin flag into
// data-app-order-editable; a drag dispatches aps:app-order-change for the host to save.
const sidebar=({editable=true,order=[]}={})=>`<aside class="sidebar aps-sidebar" aria-label="Workspace sidebar" data-app-order-scope="user-1:ws-1" data-app-order='${JSON.stringify(order)}' data-app-order-editable="${editable}">
 <div class="sidebar-brand-wrap"><a href="#/overview" class="brand"><span class="brand-text">APSYNTRA <span>CRM</span></span></a></div>
 <div class="workspace-switcher ws01-trigger-wrap"><button type="button" class="ws01-switcher-button" data-action="ws01-open" aria-label="Browse workspace: Work Management" aria-haspopup="dialog"><span class="workspace-icon" aria-hidden="true">W</span><span class="sidebar-workspace-copy"><span class="workspace-name">Work Management</span><span class="workspace-sub"><span class="sidebar-workspace-dot" aria-hidden="true"></span>Connected workspace</span></span><span class="ws01-chevron" aria-hidden="true">⌄</span></button></div><div class="ws01-context-relation" role="status">Member</div>
 <div class="sidebar-nav-scroll" id="sidebar-navigation-content">
  <div class="side-section sidebar-nav-section">Workspace</div>
  <nav class="nav-list" aria-label="Primary">${link('#/overview','Overview')}${link('#/boards','Boards')}
   <div class="side-section sidebar-nav-section">Application</div>${apps.map(([h,l])=>link(h,l,true)).join('')}
   <div class="side-section sidebar-nav-section">Account</div>${link('#/settings','Settings')}</nav>
  <div class="side-section sidebar-recent-heading">Boards <span class="sidebar-recent-count">2</span></div>
  <nav class="nav-list sidebar-recent-list" aria-label="Boards"><a class="nav-link sidebar-recent-link" href="#/boards/1"><span class="nav-label">Fuel requests 2026</span></a><a class="nav-link sidebar-recent-link" href="#/boards/2"><span class="nav-label">Vendor onboarding</span></a></nav>
 </div></aside>`;
const page0=`<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head><body><div id="app"><div class="shell">${sidebar()}<main class="main">
<header class="topbar"><div class="breadcrumb"><span>Workspace</span><span>›</span><strong>TimeTracker</strong></div>
<div class="top-search" data-aps-dark-skip><button type="button" class="aps-global-search-trigger" data-global-search-open aria-haspopup="dialog" aria-expanded="false" aria-label="Search APSYNTRA CRM"><span class="aps-global-search-trigger-icon" aria-hidden="true">⌕</span><span class="aps-global-search-trigger-label">Search for anything…</span><kbd data-global-search-key>⌘ K</kbd></button></div><div class="top-actions"><span class="top-pill"><span class="online-dot"></span> Secure session</span><button type="button" class="aps-sync" data-sync-state="synchronized"><span class="aps-sync-orbit" aria-hidden="true"></span><span class="aps-sync-caption">Live synced</span></button><a href="#/settings" class="avatar top-avatar" title="Account" aria-haspopup="menu" aria-expanded="false" data-account-menu-trigger data-account-name="Alex P. Señagan" data-account-email="alex@example.com" data-account-workspace="Work Management" data-account-teams="true"><span data-avatar-initials aria-hidden="true">AS</span><img data-avatar-current alt="" hidden /></a></div></header>
<div class="main-content"><p>Content</p><button type="button" class="overlap-probe">New board</button></div></main></div></div><style>.overlap-probe{position:fixed;top:120px;right:60px;z-index:999;width:260px;height:160px;background:#5145c8;color:#fff;border:0}</style>
<script>window.logouts=0;window.orderEvents=[];document.getElementById('app').addEventListener('aps:app-order-change',e=>window.orderEvents.push(e.detail.routes));document.getElementById('app').addEventListener('click',e=>{if(e.target.closest('[data-action="logout"]'))window.logouts++;});</script>
<script type="module" src="/frontend/monday-inspired-ui.js"></script></body></html>`;
const server=createServer(async(req,res)=>{const path=decodeURIComponent(req.url.split('?')[0]);
 if(path==='/'){res.setHeader('Content-Type','text/html');return res.end(page0);}
 try{res.setHeader('Content-Type',types[extname(path)]||'application/octet-stream');res.end(await readFile(join(repo,path)));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:process.env.CHROME_BIN || chromium.executablePath()});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/');
 await page.waitForSelector('#aps-sidebar-board-search');
 const order=()=>page.$$eval('.aps-sidebar nav[aria-label="Primary"] a[data-global-search-application]',links=>links.map(a=>a.getAttribute('href')));
 const visible=()=>page.$$eval('.aps-sidebar a.nav-link',links=>links.filter(a=>a.offsetParent!==null).map(a=>a.querySelector('.nav-label').textContent));

 // Top bar: one shape for every control; no Invite members / Sign out.
 const shapes=await page.$$eval('.topbar :is(.top-actions > .top-pill,.top-actions > .aps-sync)',els=>els.map(el=>{const cs=getComputedStyle(el);return Math.round(el.getBoundingClientRect().height)+'/'+cs.borderTopLeftRadius;}));
 assert.ok(shapes.length>=2,'top-bar controls present');
 // CP-CRM-TOPBAR-02: activity, Update Feed (inbox) and bell are plain symbols: no border or fill.
 const symbols=await page.$$eval('.topbar .aps-monday-top-icon:not([hidden])',els=>els.map(el=>{const cs=getComputedStyle(el);return {h:Math.round(el.getBoundingClientRect().height),border:cs.borderTopWidth,bg:cs.backgroundColor,label:el.getAttribute('aria-label')||el.title};}));
 assert.ok(symbols.length>=2,'top-bar symbols present');
 for(const sym of symbols){assert.equal(sym.h,36,sym.label);assert.equal(sym.border,'0px',sym.label);assert.equal(sym.bg,'rgba(0, 0, 0, 0)',sym.label);}
 assert.match(await page.locator('.topbar [data-aps-board-update-feed]').innerHTML(),/points="22 12 16 12 14 15 10 15 8 12 2 12"/,'Update Feed uses the inbox symbol');
 // Search sits between the breadcrumb and the actions without overlapping them, and is
 // centred in the top bar whenever the actions leave room (wide screens).
 const searchFit=()=>page.evaluate(()=>{const q=s=>document.querySelector(s).getBoundingClientRect();const bar=q('.topbar'),s=q('.topbar .top-search .aps-global-search-trigger'),crumb=q('.topbar .breadcrumb'),act=q('.topbar .top-actions');
  return {offCentre:Math.round(Math.abs((s.left+s.right)/2-(bar.left+bar.right)/2)),gapLeft:Math.round(s.left-crumb.right),gapRight:Math.round(act.left-s.right),width:Math.round(s.width)};});
 const fit1440=await searchFit();
 assert.ok(fit1440.gapLeft>=0&&fit1440.gapRight>=8&&fit1440.width>=220,'search fits at 1440: '+JSON.stringify(fit1440));
 await page.setViewportSize({width:1920,height:900});
 const fit1920=await searchFit();
 assert.ok(fit1920.offCentre<=2&&fit1920.width>=440,'search centred at 1920: '+JSON.stringify(fit1920));
 await page.setViewportSize({width:1440,height:900});
 // CP-SHELL-04: no Workspaces launcher, no visible search box and no theme button in the top bar.
 assert.equal(await page.locator('.topbar .ws01-topbar-launch').count(),0);
 assert.equal(await page.locator('.topbar .top-search .aps-global-search-trigger').isVisible(),true);
 assert.equal(await page.locator('.topbar [data-aps-monday-theme-toggle]').count(),0);
 assert.deepEqual([...new Set(shapes)],['36/10px'],'uniform top-bar controls: '+shapes.join(','));
 assert.equal(await page.locator('.topbar :text("Invite members"), .topbar .topbar-signout').count(),0);
 const bell=page.locator('[data-aps-monday-notifications]');
 await bell.click();
 const drawer=page.locator('#aps-monday-notifications');
 // CP-CRM-TOPBAR-02: the panel runs from under the top bar to the bottom, flush right.
 const panel=await drawer.evaluate(el=>{const r=el.getBoundingClientRect(),bar=document.querySelector('.topbar').getBoundingClientRect();return {top:Math.round(r.top-bar.bottom),bottom:Math.round(innerHeight-r.bottom),right:Math.round(document.documentElement.clientWidth-r.right)};});
 assert.deepEqual(panel,{top:0,bottom:0,right:0},'full-height notification panel: '+JSON.stringify(panel));
 if(shots)await page.screenshot({path:shots+'/shell-notifications.png'});
 const tabs=drawer.getByRole('tab');
 await tabs.first().focus();
 for(const [key,index] of [['ArrowLeft',2],['ArrowRight',0],['End',2],['Home',0],['ArrowRight',1]]){
  await page.keyboard.press(key);
  assert.equal(await tabs.nth(index).getAttribute('aria-selected'),'true');
  assert.ok(await tabs.nth(index).evaluate(tab=>tab===document.activeElement));
 }
 await page.keyboard.press('Escape');
 assert.ok(await drawer.isHidden());
 assert.ok(await bell.evaluate(button=>button===document.activeElement));
 assert.equal(await page.locator('.aps-workspace-add-board').count(),0,'no + create button in the sidebar');
 if(shots)await page.screenshot({path:shots+'/shell-light.png'});

 // Sidebar search covers apps and boards.
 const search=page.getByLabel('Search apps and boards');
 await search.fill('time');
 assert.deepEqual(await visible(),['TimeTracker']);
 assert.equal(await page.locator('.aps-sidebar .side-section:has-text("Account")').isVisible(),false);
 await search.fill('fuel');
 assert.deepEqual(await visible(),['FuelTrack+','Fuel requests 2026']);
 await search.fill('zzz');
 assert.deepEqual(await visible(),[]);
 assert.match(await page.locator('[data-sidebar-search-empty]').innerText(),/No apps or boards match/);
 await search.fill('trade');await search.press('Enter');
 assert.equal(await page.evaluate(()=>location.hash),'#/tradelink');
 await search.press('Escape');
 assert.equal(await search.inputValue(),'');
 assert.equal((await visible()).length,10);

 // Reorder by dragging the apps themselves (CP-SHELL-03): no arrow button or panel.
 const defaults=await order();
 const appLink=href=>page.locator('.aps-sidebar a[data-global-search-application][href="'+href+'"]');
 assert.equal(await page.locator('[data-app-order-edit],[data-app-order-panel],[data-app-order-move]').count(),0,'no reorder button or arrows');
 assert.equal(await page.locator('[data-app-order-reset]').count(),0,'no Reset control');
 assert.equal(await appLink('#/time-tracker').getAttribute('aria-description'),'Drag to reorder, or press Alt+Up / Alt+Down.');
 const dragMouse=async(fromHref,toHref,{below=false}={})=>{
  const a=await appLink(fromHref).boundingBox(),b=await appLink(toHref).boundingBox();
  await page.mouse.move(a.x+a.width/2,a.y+a.height/2);
  await page.mouse.down();
  await page.mouse.move(a.x+a.width/2,a.y+a.height/2+8,{steps:3});
  const y=below?b.y+b.height*0.85:b.y+b.height*0.15;
  await page.mouse.move(b.x+b.width/2,y,{steps:12});
  if(shots&&fromHref==='#/task-traceability')await page.screenshot({path:shots+'/shell-dragging.png'});
  await page.mouse.up();
 };
 const hashBefore=await page.evaluate(()=>location.hash);
 await dragMouse('#/task-traceability','#/time-tracker');
 assert.deepEqual(await order(),['#/task-traceability','#/time-tracker','#/fund-tracker','#/fueltrack','#/tradelink']);
 assert.equal(await page.evaluate(()=>location.hash),hashBefore,'a drag never opens the app');
 await dragMouse('#/time-tracker','#/tradelink',{below:true});
 const saved=['#/task-traceability','#/fund-tracker','#/fueltrack','#/tradelink','#/time-tracker'];
 assert.deepEqual(await order(),saved);
 assert.deepEqual(await page.evaluate(()=>window.orderEvents.at(-1)),saved,'the new order is handed to the host to save for the workspace');
 assert.equal(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('aps.sidebar.appOrder'))),false,'nothing is kept per browser');
 assert.match(await page.locator('[data-app-order-live]').innerText(),/TimeTracker moved to position 5 of 5/);
 // A click without movement still opens the app.
 await appLink('#/fueltrack').click();
 assert.equal(await page.evaluate(()=>location.hash),'#/fueltrack');
 // Keyboard: Alt+Up / Alt+Down move the focused app and keep focus.
 await appLink('#/tradelink').focus();
 await page.keyboard.press('Alt+ArrowUp');
 await page.keyboard.press('Alt+ArrowUp');
 assert.deepEqual(await order(),['#/task-traceability','#/tradelink','#/fund-tracker','#/fueltrack','#/time-tracker']);
 assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('href')),'#/tradelink');
 // The host re-renders the sidebar with the saved workspace order; it is applied again.
 const keyboardOrder=await order();
 assert.deepEqual(await page.evaluate(()=>window.orderEvents.at(-1)),keyboardOrder);
 await page.evaluate(html=>{document.querySelector('.aps-sidebar').outerHTML=html;},sidebar({order:keyboardOrder}));
 await page.waitForFunction(()=>document.querySelector('.aps-sidebar nav[aria-label="Primary"] a[data-global-search-application]')?.getAttribute('href')==='#/task-traceability');
 assert.deepEqual(await order(),keyboardOrder);
 // Touch: press and hold, then drag (a plain swipe would scroll instead).
 const touchPage=await browser.newPage({viewport:{width:1024,height:900},hasTouch:true});
 await touchPage.goto('http://127.0.0.1:'+server.address().port+'/');
 await touchPage.waitForSelector('a[data-app-draggable]');
 const touchOrder=()=>touchPage.$$eval('.aps-sidebar nav[aria-label="Primary"] a[data-global-search-application]',links=>links.map(a=>a.getAttribute('href')));
 const tStart=await touchPage.locator('a[data-app-draggable][href="#/fund-tracker"]').boundingBox();
 const tEnd=await touchPage.locator('a[data-app-draggable][href="#/task-traceability"]').boundingBox();
 const cdp=await touchPage.context().newCDPSession(touchPage);
 const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
 await touch('touchStart',tStart.x+40,tStart.y+tStart.height/2);
 await touchPage.waitForTimeout(450);
 for(let k=1;k<=10;k++)await touch('touchMove',tStart.x+40,tStart.y+tStart.height/2+(tEnd.y-tStart.y)*k/10);
 await touch('touchEnd');
 assert.ok((await touchOrder()).indexOf('#/fund-tracker')>(await touchOrder()).indexOf('#/fueltrack'),'held touch drag moved Fund Tracker down: '+(await touchOrder()).join(','));
 await touchPage.close();
 // Searching disables dragging.
 await page.getByLabel('Search apps and boards').fill('trade');
 assert.equal(await page.locator('.aps-sidebar').evaluate(el=>el.classList.contains('aps-sidebar-searching')),true);
 await page.getByLabel('Search apps and boards').fill('');
 // A non-admin sees the workspace order but cannot drag or move apps.
 const eventsBefore=await page.evaluate(()=>window.orderEvents.length);
 await page.evaluate(html=>{document.querySelector('.aps-sidebar').outerHTML=html;},sidebar({editable:false,order:keyboardOrder}));
 await page.waitForFunction(()=>document.querySelector('.aps-sidebar a[href="#/task-traceability"]')&&!document.querySelector('a[data-app-draggable]'));
 assert.deepEqual(await order(),keyboardOrder,'non-admins see the shared order');
 assert.equal(await appLink('#/time-tracker').getAttribute('aria-description'),null);
 await appLink('#/tradelink').focus();
 await page.keyboard.press('Alt+ArrowDown');
 const ttBox=await appLink('#/time-tracker').boundingBox();
 await page.mouse.move(ttBox.x+40,ttBox.y+ttBox.height/2);await page.mouse.down();
 await page.mouse.move(ttBox.x+40,ttBox.y-200,{steps:10});await page.mouse.up();
 assert.deepEqual(await order(),keyboardOrder,'non-admin order is unchanged');
 assert.equal(await page.evaluate(()=>window.orderEvents.length),eventsBefore,'non-admins never save an order');
 await page.evaluate(()=>{location.hash='#/overview';});

 // Account menu.
 const avatar=page.locator('[data-account-menu-trigger]');
 await avatar.click();
 const menu=page.locator('[data-account-menu]');
 await menu.waitFor({state:'visible'});
 assert.equal(await menu.isVisible(),true);
 assert.equal(await avatar.getAttribute('aria-expanded'),'true');
 assert.match(await menu.innerText(),/Alex P\. Señagan[\s\S]*alex@example\.com[\s\S]*Work Management[\s\S]*My profile and settings[\s\S]*Teams[\s\S]*Light[\s\S]*Dark[\s\S]*Log Out/);
 assert.equal(await page.evaluate(()=>document.activeElement?.textContent.trim()),'My profile and settings');
 // The menu is in the top layer: page content with a high z-index never paints over it.
 assert.equal(await menu.evaluate(el=>el.matches(':popover-open')),true);
 const covered=await menu.evaluate(el=>[...el.querySelectorAll('[data-account-item]')].filter(item=>{const r=item.getBoundingClientRect();const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return !el.contains(hit);}).map(item=>item.textContent.trim()));
 assert.deepEqual(covered,[],'menu items covered by page content: '+covered.join(', '));
 const mb=await menu.boundingBox(),ab=await avatar.boundingBox();
 assert.ok(mb.y>=ab.y+ab.height&&mb.y-(ab.y+ab.height)<=24&&Math.abs((mb.x+mb.width)-(ab.x+ab.width))<=16,'menu sits under the avatar');
 await page.keyboard.press('ArrowDown');
 assert.equal(await page.evaluate(()=>document.activeElement?.textContent.trim()),'Teams');
 if(shots)await page.screenshot({path:shots+'/shell-menu-light.png'});
 await page.getByRole('menuitemradio',{name:'Dark'}).click();
 assert.equal(await page.evaluate(()=>document.documentElement.dataset.apsMondayTheme),'dark');
 assert.equal(await page.getByRole('menuitemradio',{name:'Dark'}).getAttribute('aria-checked'),'true');
 await page.waitForTimeout(800); // theme colours animate
 if(shots)await page.screenshot({path:shots+'/shell-menu-dark.png'});
 await page.keyboard.press('Escape');
 assert.equal(await menu.count(),0);
 assert.equal(await page.evaluate(()=>document.activeElement?.hasAttribute('data-account-menu-trigger')),true);
 assert.deepEqual([...new Set(await page.$$eval('.topbar :is(.top-actions > .top-pill,.top-actions > .aps-sync)',els=>els.map(el=>Math.round(el.getBoundingClientRect().height)+'/'+getComputedStyle(el).borderTopLeftRadius)))],['36/10px'],'dark top bar keeps one shape');
 await page.waitForTimeout(800); // theme colours animate
 if(shots)await page.screenshot({path:shots+'/shell-dark.png'});
 await avatar.click();
 await page.mouse.click(700,500);
 assert.equal(await menu.count(),0,'outside click closes');
 await avatar.click();
 await page.getByRole('menuitem',{name:'Log Out'}).click();
 assert.equal(await page.evaluate(()=>window.logouts),1,'Log Out reuses the existing logout action');
 await page.waitForFunction(()=>!document.querySelector('[data-account-menu]'));
 await page.evaluate(()=>{localStorage.removeItem('apsyntra.monday-ui-theme');document.documentElement.dataset.apsMondayTheme='light';});

 // Mobile: menu stays on screen, no horizontal overflow.
 await page.setViewportSize({width:390,height:844});
 await avatar.click();
 await menu.waitFor({state:'visible'});
 const box=await menu.boundingBox();
 assert.ok(box&&box.x>=0&&box.x+box.width<=390,'menu fits on a phone');
 assert.deepEqual(errors,[]);
 console.log('PASS: uniform top bar, no invite/sign-out/+ create, app+board search (Enter, Escape, empty state), drag-to-reorder (mouse, held touch, Alt+arrows; click still opens) saved for the workspace by admins only (non-admins read-only), account menu with theme, keyboard and Log Out, mobile fit');
}finally{
 try{await browser?.close();}finally{await new Promise(r=>server.close(r));}
}
