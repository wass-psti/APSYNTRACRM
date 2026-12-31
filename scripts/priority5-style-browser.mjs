/** Isolated real Chromium CSS equivalence and request-count profiling; no user data. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,mkdtempSync,rmSync} from 'node:fs';
import {resolve,extname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
import {STYLE_SOURCES,STYLE_BUNDLE} from './priority5-style-manifest.mjs';
const root=resolve(import.meta.dirname,'..');
const selectors=['shell','sidebar','side-section','nav-list','nav-link','main-content',
 'aps-board-shell','page-head','tabs','board-table','board-group-panel',
 'aps-overview','aps-sidebar','aps-topbar','aps-sync','stat-value',
 'aps-settings','aps-security','aps-tradelink-app','aps-board-loading'];
const sample=`<div id="app"><div class="shell"><aside class="sidebar aps-sidebar">
<div class="brand">APSYNTRA</div><div class="side-section">Workspace</div>
<div class="nav-list"><a class="nav-link active" href="#">Boards</a></div></aside>
<main class="main aps-board-shell aps-overview-shell"><header class="topbar aps-topbar">
<span class="aps-sync">Synchronized</span></header><section class="main-content">
<div class="aps-overview"><p class="stat-value">12</p></div>
<div class="aps-settings">Account settings</div><div class="aps-security">Permissions</div>
<div class="aps-tradelink-app">TradeLink</div>
<div class="page-head"><h1>Boards</h1></div>
<nav class="tabs"><a class="tab active">Items</a></nav>
<div class="panel board-group-panel"><div class="table-scroll board-group-scroll">
<table class="board-table board-table-custom"><thead><tr><th>Item</th></tr></thead>
<tbody><tr><td>Example item</td></tr></tbody></table></div></div>
<div class="aps-board-loading">Loading</div></section></main></div></div>`;
const html=(variant)=>'<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
 (variant==='baseline'?STYLE_SOURCES.map(path=>'<link rel="stylesheet" href="/'+path+'">').join(''):
 '<link rel="stylesheet" href="/'+STYLE_BUNDLE+'">')+'</head><body>'+sample+'</body></html>';
const allow=new Set([...STYLE_SOURCES,STYLE_BUNDLE,
 'frontend/action-menu-experience.js','frontend/foreground-overlay.js',
 'frontend/board/presentation/group-menu.js','frontend/board/presentation/group-counts.js','frontend/board-icons.js',
 'frontend/dropdown-manager.js','frontend/dropdown-experience.js',
 'frontend/board/presentation/toolbar-popovers.js',
 'frontend/select-experience.js','frontend/lucide-icons.js']);
const menuHtml=`<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head><body>
<div id="app"><div class="shell">
<aside class="aps-sidebar" style="width:250px;position:relative">
 <div class="sidebar-nav-scroll" style="height:100vh;overflow:auto">
  <details class="board-nav-section-menu" style="position:fixed;left:8px;bottom:8px">
   <summary>Section actions</summary>
   <div class="board-nav-section-menu-items">
    <button type="button" data-board-nav-action="rename">Rename</button>
    <details class="board-nav-section-parent-menu">
     <summary>Move parent</summary>
     <div class="board-nav-move-options">
      <button type="button">Parent destination</button>
     </div>
    </details>
   </div>
  </details>
 </div>
</aside>
<main class="main aps-board-shell"><section class="main-content">
<header class="page-head"><div><h1>Board</h1></div>
 <div class="head-actions"><details class="board-actions-menu"><summary>Board options</summary>
  <div class="board-actions-popover">
   <button type="button" data-action="board-members">Members &amp; access</button>
   <button type="button" data-action="board-structure">Advanced board settings &amp; views</button>
   <button type="button" data-action="profile-rendering">Profile board rendering</button>
   <button type="button" data-action="board-layout-reset">Reset board layout</button>
  </div>
 </details></div>
</header>
<div class="board-customize-toolbar">
 <details class="board-tool-menu"><summary>Filter</summary>
  <div class="board-tool-menu-panel"><button type="button">Apply filter</button></div>
 </details>
 <details class="board-column-menu"><summary>Hide columns</summary>
  <div class="board-column-menu-content"><button type="button">Hide all</button></div>
 </details>
</div>
<div class="group-heading"><h3>Group</h3><details class="board-group-actions">
 <summary>Group options</summary><div class="board-group-actions-list">
  <button type="button" data-action="group-inline-edit">Edit</button>
  <button type="button" data-action="group-select-visible">Select items</button>
 </div></details></div>
<div class="panel board-group-panel"><table class="board-table"><tbody>
 <tr><td>Record 1</td></tr></tbody></table></div>
<div class="board-card"><details class="board-card-actions"><summary>Card options</summary>
 <div class="board-card-actions-list">
  <button type="button" data-action="board-card-edit">Edit card</button>
  <button type="button" data-action="board-card-trash">Trash card</button>
 </div></details></div>
<div class="board-customize-toolbar bottom-toolbar" style="position:fixed;bottom:10px;right:10px;z-index:3;display:flex;gap:8px">
 <details class="board-tool-menu"><summary>Bottom filter</summary>
  <div class="board-tool-menu-panel"><button type="button">Bottom action</button></div>
 </details>
</div>
</section></main></div></div>
<script type="module">
 import {startForegroundDropdownExperience} from '/frontend/dropdown-experience.js?v=cp-crm-dropdown-02a2-20261205';
 import {startActionMenuExperience} from '/frontend/action-menu-experience.js?v=cp-crm-dropdown-02a2-20261205';
 import {installBoardToolbarPopoverBehavior} from '/frontend/board/presentation/toolbar-popovers.js?v=cp-crm-dropdown-02a2-20261205';
 startForegroundDropdownExperience(document.body);
 startActionMenuExperience(document.body);
 installBoardToolbarPopoverBehavior(document.body);
 window.__menuReady=true;
</script></body></html>`;
const accountHtml=`<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head><body>
<div id="app"><div class="shell has-settings apsm-shell apsm-destination-route">
<nav class="aps-monday-rail" aria-label="Rail"></nav><aside class="sidebar aps-sidebar"><div class="brand">APSYNTRA CRM</div><nav class="nav-list"><a class="nav-link active" href="#">Settings</a></nav></aside>
<main class="main aps-settings-shell"><header class="topbar"><div class="breadcrumb">Workspace › Settings</div></header>
<div class="main-content"><div class="aps-settings"><div class="account-reference">
<header class="account-mobile-header"><strong>Settings</strong></header>
<section class="account-heading"><h1>Account</h1><p>Manage your profile and sign-in details.</p></section>
<div class="account-layout"><nav class="account-sections"><button>Profile</button><button>Photo</button><button>Security</button></nav>
<div class="account-cards"><section class="account-card account-profile"><div class="account-identity"><span class="account-avatar">EO</span><div class="account-identity-copy"><h2>Example Operator</h2></div></div>
<div class="account-row"><div class="account-row-copy"><span>Work email</span><strong>example@example.invalid</strong></div></div></section>
<div class="account-photo"><section class="settings-avatar-editor"><h4>Profile photo</h4></section></div>
<section class="account-card account-security"><h2>Security</h2></section></div></div>
</div></div></div></main></div></div></body></html>`;
const server=createServer((req,res)=>{
 const pathname=new URL(req.url,'http://127.0.0.1').pathname;
 if(pathname==='/account-fixture'){
  res.setHeader('Content-Type','text/html');res.setHeader('Cache-Control','no-store');
  res.end(accountHtml);return;
 }
 if(pathname==='/menu-fixture'){
  res.setHeader('Content-Type','text/html');res.setHeader('Cache-Control','no-store');
  res.end(menuHtml);return;
 }
 if(pathname==='/baseline'||pathname==='/optimized'){
  res.setHeader('Content-Type','text/html');res.setHeader('Cache-Control','no-store');
  res.end(html(pathname.slice(1)));return;
 }
 const asset=pathname.slice(1);
 if(!allow.has(asset)){res.statusCode=404;res.end('not found');return;}
 res.setHeader('Content-Type',extname(asset)==='.css'?'text/css':
  extname(asset)==='.js'?'text/javascript':'application/octet-stream');
 res.setHeader('Cache-Control','no-store');
 res.end(readFileSync(resolve(root,asset)));
});
function chromePath(){
 return [process.env.CHROME_BIN,'/Applications/Chromium.app/Contents/MacOS/Chromium',
 '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
 '/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser']
 .find(path=>path&&existsSync(path));
}
class Page{
 constructor(ws){this.ws=new WebSocket(ws);this.id=0;this.pending=new Map();
  this.ready=new Promise((resolveReady,reject)=>{
   this.ws.addEventListener('open',resolveReady);this.ws.addEventListener('error',reject)});
  this.ws.addEventListener('message',event=>{
   const data=JSON.parse(String(event.data));if(!data.id)return;
   const action=this.pending.get(data.id);if(!action)return;
   this.pending.delete(data.id);
   if(data.error)action.reject(Error(data.error.message));else action.resolve(data.result);
  });
 }
 async call(method,params={}){await this.ready;const id=++this.id;
  return new Promise((resolveCall,reject)=>{
   const timeout=setTimeout(()=>{this.pending.delete(id);reject(Error('CDP timeout '+method))},10000);
   this.pending.set(id,{resolve:v=>{clearTimeout(timeout);resolveCall(v)},
    reject:e=>{clearTimeout(timeout);reject(e)}});
   this.ws.send(JSON.stringify({id,method,params}));
  });
 }
 async evaluate(expression){const value=await this.call('Runtime.evaluate',
  {expression,awaitPromise:true,returnByValue:true});
  if(value.exceptionDetails)throw Error(value.exceptionDetails.text);
  return value.result?.value;
 }
 close(){this.ws.close();}
}
async function until(fn,n=250){for(let i=0;i<n;i++){
 try{if(await fn())return true}catch{}await sleep(100)}throw Error('Browser startup/paint timeout');}
async function run(){
 const bin=chromePath();if(!bin)throw Error('Chromium unavailable');
 const profile=mkdtempSync(join(tmpdir(),'apsyntra-css-profile-'));
 let browser,page;
 try{
  await new Promise(resolveListen=>server.listen(0,'127.0.0.1',resolveListen));
  const port=server.address().port;
  browser=spawn(bin,['--headless=new','--no-first-run','--disable-background-networking',
    '--disable-extensions','--disable-sync','--no-sandbox','--disable-dev-shm-usage',
    '--user-data-dir='+profile,'--remote-debugging-port=0','about:blank'],{stdio:'ignore'});
  const active=join(profile,'DevToolsActivePort');
  try{await until(()=>existsSync(active));}catch{
   throw Object.assign(new Error('Chromium launch failed'),{code:'CHROME_STARTUP_TIMEOUT'})}
  const debugPort=Number(readFileSync(active,'utf8').split('\n')[0]);
  const debug='http://127.0.0.1:'+debugPort;
  const target=await(await fetch(debug+'/json/new?'+encodeURIComponent('about:blank'),
   {method:'PUT',signal:AbortSignal.timeout(8000)})).json();
  page=new Page(target.webSocketDebuggerUrl);await page.ready;
  await page.call('Runtime.enable');await page.call('Page.enable');
  await page.call('Network.enable');await page.call('Network.setCacheDisabled',{cacheDisabled:true});
  const trials={baseline:[],optimized:[]};
  for(let sampleNum=0;sampleNum<3;sampleNum++)for(const variant of ['baseline','optimized']){
   await page.call('Page.navigate',{url:'http://127.0.0.1:'+port+'/'+variant+'?sample='+sampleNum});
   await until(()=>page.evaluate(`document.readyState==='complete'&&
    performance.getEntriesByType('resource').filter(r=>r.initiatorType==='link').length>=${variant==='baseline'?STYLE_SOURCES.length:1}`),120);
   const snapshot=await page.evaluate(`(async()=>{
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const entries=performance.getEntriesByType('resource').filter(r=>r.initiatorType==='link');
    const nav=performance.getEntriesByType('navigation')[0];
    const properties=['color','backgroundColor','fontFamily','fontSize','fontWeight',
     'lineHeight','display','position','padding','borderRadius','gap','opacity',
     'transform','width','height','overflowX','overflowY'];
    const snap={};
    const nodes=document.querySelectorAll('#app *');
    for(const node of nodes){
     const key=node.tagName+':'+node.className+':'+node.parentElement?.className;
     const style=getComputedStyle(node);
     snap[key]=Object.fromEntries(properties.map(p=>[p,style[p]]));
    }
    return {count:entries.length,bytes:entries.reduce((v,e)=>v+e.decodedBodySize,0),
      loadMs:Math.round(nav.loadEventEnd-nav.startTime),styles:snap};
   })()`);
   trials[variant].push(snapshot);
  }
  const base=trials.baseline,optimized=trials.optimized;
  assert.ok(base.every(x=>x.count===STYLE_SOURCES.length),'baseline stylesheet count must match manifest');
  assert.ok(optimized.every(x=>x.count===1),'bundled stylesheet count must be 1');
  for(let i=0;i<base.length;i++)assert.deepEqual(optimized[i].styles,base[i].styles,
   'Computed CSS must not change after bundling');
  const times=values=>values.map(x=>x.loadMs);
  console.log('CSS_PROFILE: '+JSON.stringify({baseline:{requests:STYLE_SOURCES.length,decodedBytes:base[0].bytes,
   loadMs:times(base)},bundled:{requests:1,decodedBytes:optimized[0].bytes,
   loadMs:times(optimized)},samples:base.length,representativeElements:Object.keys(base[0].styles).length}));
  console.log('CSS_CASCADE_PASS: identical computed style for representative elements across three isolated trials');
  // Account settings must reserve the exact sidebar width in the full
  // production cascade, including the late 280px shared shell rules.
  for(const width of [1920,1440,1280,1024,960,821,811,810,390,320]){
   await page.call('Emulation.setDeviceMetricsOverride',{
    width,height:900,deviceScaleFactor:1,mobile:false});
   await page.call('Page.navigate',{url:'http://127.0.0.1:'+port+'/account-fixture?width='+width});
   await until(()=>page.evaluate("document.readyState==='complete'&&!!document.querySelector('.account-heading')"),120);
   for(const theme of ['light','dark'])for(const collapsed of [false,true]){
    const report=await page.evaluate(`(()=>{
     document.documentElement.setAttribute('data-aps-monday-theme',${JSON.stringify(theme)});
     const shell=document.querySelector('.shell');
     shell.classList.toggle('sidebar-user-collapsed',${collapsed});
     const box=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {left:r.left,right:r.right,width:r.width}};
     return {sidebar:box('.aps-sidebar'),main:box('.aps-settings-shell'),header:box('.topbar'),
      heading:box('.account-heading'),nav:box('.account-sections'),card:box('.account-profile'),
      rail:box('.aps-monday-rail'),viewport:document.documentElement.clientWidth,
      scrollWidth:document.documentElement.scrollWidth};
    })()`);
    const label=width+'px '+theme+' '+(collapsed?'collapsed':'expanded');
    assert.ok(report.scrollWidth<=report.viewport+1,label+' must not create horizontal page overflow');
    if(width>810){
     assert.ok(report.sidebar.width>0,label+' sidebar must be visible');
     assert.ok(Math.abs(report.sidebar.right-report.main.left)<=1,label+' sidebar must end at main boundary: '+JSON.stringify(report));
     assert.ok(report.header.left>=report.sidebar.right-1,label+' topbar overlap');
     for(const item of [report.heading,report.nav,report.card]){
      assert.ok(item.left>=report.sidebar.right+16,label+' content must maintain sidebar gutter');
      assert.ok(item.right<=report.viewport+1,label+' content exceeds viewport');
     }
     assert.equal(report.rail.width,0,label+' hidden rail must not consume space');
    }else{
     assert.equal(report.sidebar.width,0,label+' mobile sidebar must stay hidden');
     assert.ok(report.heading.left>=12&&report.card.right<=report.viewport+1,label+' mobile card boundary');
    }
   }
  }
  console.log('ACCOUNT_SIDEBAR_BOUNDARY_PASS: desktop, compact and mobile widths in both themes');
  // Regression for a real bug exposed by Priority 5 bundling: previously
  // foreground-overlay.js searched only the removed standalone CSS link.
  // Check all three enhanced action menus at desktop/tablet/mobile sizes.
  for(const {width,height} of [{width:1280,height:840},{width:768,height:840},
   {width:390,height:844},{width:390,height:667}]){
   await page.call('Emulation.setDeviceMetricsOverride',{
    width,height,deviceScaleFactor:1,mobile:width<768});
   await page.call('Page.navigate',{url:'http://127.0.0.1:'+port+'/menu-fixture?width='+width});
   await until(()=>page.evaluate('window.__menuReady===true'),120);
   for(const kind of ['board-actions-menu','board-group-actions','board-card-actions']){
    await page.evaluate(`document.querySelector('.${kind}').open=true`);
    await until(()=>page.evaluate(`(()=>{
     const details=document.querySelector('.${kind}');
     const menu=details?.querySelector('[role="menu"]');
     return menu?.matches(':popover-open')&&
      !menu.classList.contains('aps-foreground-pending');
    })()`),120);
    const report=await page.evaluate(`(()=>{
     const details=document.querySelector('.${kind}');
     const menu=details.querySelector('[role="menu"]');
     const rect=menu.getBoundingClientRect();
     const trigger=details.querySelector('summary').getBoundingClientRect();
     const x=Math.min(window.innerWidth-15,Math.max(15,rect.left+Math.min(30,rect.width/2)));
     const y=Math.min(window.innerHeight-15,Math.max(15,rect.top+Math.min(30,rect.height/2)));
     const hit=document.elementFromPoint(x,y);
     return {popover:menu.matches(':popover-open'),
      pending:menu.classList.contains('aps-foreground-pending'),
      menuVisible:rect.width>120&&rect.height>35&&rect.left>=-1&&
      rect.right<=window.innerWidth+1&&rect.top>=-1&&rect.bottom<=window.innerHeight+1,
      atop:menu===hit||menu.contains(hit),triggerTop:trigger.top,
      rect:{left:Math.round(rect.left),top:Math.round(rect.top),right:Math.round(rect.right)}};
    })()`);
    await page.evaluate(`document.querySelector('.${kind}').open=false`);
    assert.equal(report.popover,true,kind+' must use browser top layer at '+width+'px');
    assert.equal(report.pending,false,kind+' placement must resolve at '+width+'px');
    assert.equal(report.menuVisible,true,kind+' must remain inside viewport at '+width+'px');
    assert.equal(report.atop,true,kind+' must paint above toolbars/panels at '+width+'px');
   }
  }
  // All dropdown families can coexist; placement is based on the available
  // viewport, and dismissal is scoped to the interaction target.
  for(const {width,height} of [{width:1280,height:840},{width:768,height:840},
   {width:390,height:844},{width:390,height:667}]){
   await page.call('Emulation.setDeviceMetricsOverride',{
    width,height,deviceScaleFactor:1,mobile:width<768});
   await page.call('Page.navigate',{url:'http://127.0.0.1:'+port+'/menu-fixture?multi='+width+'x'+height});
  await until(()=>page.evaluate('window.__menuReady===true'),120);
  await page.evaluate(`(()=>{
   const open=selector=>{
    const details=document.querySelector(selector);
    const trigger=details?.querySelector(':scope > summary');
    if(!trigger)throw Error('Missing dropdown trigger '+selector);
    trigger.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true}));
    trigger.click();
   };
   open('.board-actions-menu');
   open('.board-tool-menu');
   open('.board-column-menu');
   open('.board-group-actions');
   open('.board-card-actions');
   open('.board-nav-section-menu');
   open('.board-nav-section-parent-menu');
   open('.bottom-toolbar .board-tool-menu');
  })()`);
  await until(()=>page.evaluate(`(()=>{
   const menus=[...document.querySelectorAll(':popover-open')];
   return menus.length===8&&menus.every(menu=>
    !menu.classList.contains('aps-foreground-pending'));
  })()`),120);
  const concurrent=await page.evaluate(`(()=>{
   const menus=[...document.querySelectorAll(':popover-open')];
   const within=menus.every(menu=>{
    const r=menu.getBoundingClientRect();
    return r.width>100&&r.height>30&&r.left>=-1&&r.top>=-1&&
     r.right<=innerWidth+1&&r.bottom<=innerHeight+1;
   });
   const bottom=document.querySelector('.bottom-toolbar .board-tool-menu');
   const bottomTrigger=bottom.querySelector('summary').getBoundingClientRect();
   const bottomMenu=bottom.querySelector('.board-tool-menu-panel').getBoundingClientRect();
   const bottomHit=document.elementFromPoint(
    bottomMenu.left+Math.min(30,bottomMenu.width/2),
    bottomMenu.top+Math.min(25,bottomMenu.height/2));
   return {count:menus.length,within,
    bottomFlipped:bottomMenu.top<bottomTrigger.top,
    bottomShifted:bottomMenu.right<=innerWidth+1,
    bottomAtop:bottomHit===bottom.querySelector('.board-tool-menu-panel')||
     bottom.querySelector('.board-tool-menu-panel').contains(bottomHit)};
  })()`);
  assert.equal(concurrent.count,8,'all eight independent menus must remain open');
  assert.equal(concurrent.within,true,'every open menu must fit the viewport');
  assert.equal(concurrent.bottomFlipped,true,'bottom toolbar menu must flip upward');
  assert.equal(concurrent.bottomShifted,true,'bottom toolbar menu must shift inside right boundary');
  assert.equal(concurrent.bottomAtop,true,'top-layer menu must receive pointer hit-testing');

  await page.evaluate(`(()=>{
   const menu=document.querySelector('.board-actions-menu .board-actions-popover');
   menu.querySelector('button').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true}));
  })()`);
  assert.equal(await page.evaluate("document.querySelectorAll(':popover-open').length"),8,
   'interaction inside one menu must not dismiss other open menus');

  await page.evaluate(`(()=>{
   const menu=document.querySelector('.bottom-toolbar .board-tool-menu-panel');
   const button=menu.querySelector('button');
   button.focus();
   button.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
  })()`);
  await until(()=>page.evaluate("document.querySelectorAll(':popover-open').length===7"),120);
  assert.equal(await page.evaluate("document.querySelector('.board-actions-menu').open"),true,
   'Escape must close only the focused dropdown');

  await page.evaluate("document.querySelector('.board-nav-section-menu').open=false");
  await until(()=>page.evaluate(`(()=>{
   return !document.querySelector('.board-nav-section-menu').open&&
    !document.querySelector('.board-nav-section-parent-menu').open;
  })()`),120);
  assert.equal(await page.evaluate("document.querySelectorAll(':popover-open').length"),5,
   'closing a parent menu must close its nested child without affecting unrelated menus');

  await page.evaluate(`document.body.dispatchEvent(new PointerEvent('pointerdown',{
   bubbles:true,composed:true
  }))`);
  await until(()=>page.evaluate("document.querySelectorAll(':popover-open').length===0"),120);
  assert.equal(await page.evaluate("document.querySelectorAll('details[open]').length"),0,
   'outside interaction must close every independent open dropdown');

  await page.evaluate(`(()=>{
   const open=selector=>{
    const trigger=document.querySelector(selector+' > summary');
    trigger.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true}));
    trigger.click();
   };
   open('.board-actions-menu');
   open('.bottom-toolbar .board-tool-menu');
  })()`);
  await until(()=>page.evaluate("document.querySelectorAll(':popover-open').length===2"),120);
  assert.equal(await page.evaluate("document.querySelector('.board-actions-menu').open"),true,
   'opening another trigger must not close the first menu');
  await page.evaluate(`document.body.dispatchEvent(new PointerEvent('pointerdown',{
   bubbles:true,composed:true
  }))`);
  await until(()=>page.evaluate("document.querySelectorAll(':popover-open').length===0"),120);
  }
  console.log('DROPDOWN_MULTI_INSTANCE_PASS: eight menus coexist, flip/shift, nested dismissal, Escape and outside click at desktop/tablet/mobile viewports');

  // A second stacking context (modal/backdrop) must not obscure an open
  // action menu. This is a synthetic UI-only fixture, not a signed modal.
  await page.call('Emulation.setDeviceMetricsOverride',{
   width:768,height:840,deviceScaleFactor:1,mobile:false});
  await page.call('Page.navigate',{url:'http://127.0.0.1:'+port+'/menu-fixture?dialog'});
  await until(()=>page.evaluate('window.__menuReady===true'),120);
  await page.evaluate(`(()=>{
   const root=document.querySelector('#app');
   const modal=document.createElement('div');
   modal.className='modal-backdrop';
   modal.innerHTML='<div class="modal"><details class="board-group-actions">'+
    '<summary>Dialog actions</summary><div class="board-group-actions-list">'+
    '<button type="button" data-action="group-inline-edit">Edit</button>'+
    '<button type="button" data-action="group-delete">Delete</button></div></details></div>';
   root.append(modal);
   modal.querySelector('details').open=true;
  })()`);
  await until(()=>page.evaluate(`(()=>{
   const menu=document.querySelector('.modal-backdrop [role="menu"]');
   return menu?.matches(':popover-open')&&
    !menu.classList.contains('aps-foreground-pending');
  })()`),120);
  const dialog=await page.evaluate(`(()=>{
   const details=document.querySelector('.modal-backdrop details');
   const menu=details.querySelector('[role="menu"]'),box=menu.getBoundingClientRect();
   const point=document.elementFromPoint(box.left+Math.min(35,box.width/2),
    box.top+Math.min(30,box.height/2));
   return {open:menu.matches(':popover-open'),atop:menu===point||menu.contains(point),
    within:box.top>=0&&box.left>=0&&box.bottom<=window.innerHeight&&
     box.right<=window.innerWidth};
  })()`);
  await page.evaluate(`document.querySelector('.modal-backdrop').remove()`);
  assert.deepEqual(dialog,{open:true,atop:true,within:true},
   'dialog action menu must appear above modal backdrop without clipping');
  console.log('DROPDOWN_DIALOG_PASS: menu paints above modal backdrop and remains in viewport');
  console.log('DROPDOWN_TOP_LAYER_PASS: board, group, and card menus above surrounding UI at 1280/768/390px');
 }finally{
  page?.close();if(browser){const exited=new Promise(done=>browser.once('exit',done));
   browser.kill('SIGTERM');await Promise.race([exited,sleep(1500)]);}
  await new Promise(done=>server.close(done));
  try{rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100})}catch{}
 }
}
run().catch(error=>{console.error('CSS_PROFILE_FAILED:',error.message);
 process.exitCode=error.code==='CHROME_STARTUP_TIMEOUT'?75:1;});
