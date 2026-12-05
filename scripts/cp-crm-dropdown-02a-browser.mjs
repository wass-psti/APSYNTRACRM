/**
 * CP-CRM-DROPDOWN-02A — real Chromium acceptance for independent menu instances.
 * Uses the production CSS bundle and exact shared modules under style-src-attr none.
 * No authentication, backend, or production data is required.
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
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  chromium.executablePath()
].find(path => path && existsSync(path));

assert.ok(browserBin, 'Chromium executable is required');

const version = 'cp-crm-dropdown-02a2-20261205';
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; style-src-attr 'none'; img-src 'self' data:; connect-src 'self' ws://127.0.0.1:*; object-src 'none'; base-uri 'self'">
<link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css?v=${version}">
<style>
html,body{margin:0;min-height:100%;font:14px system-ui}
#app{position:relative;min-height:100vh;background:#f5f6f8}
#outside{position:fixed;left:310px;top:300px;width:30px;height:30px}
#first-trigger{position:fixed;right:12px;bottom:12px}
#second-trigger{position:fixed;left:12px;top:12px}
#parent-trigger{position:fixed;left:400px;top:320px}
#first-menu,#second-menu,#parent-menu,#child-menu{
 width:240px;height:160px;box-sizing:border-box;padding:12px;
 border:1px solid #aab4c5;border-radius:8px;background:#fff;color:#111;
}
#first-menu,#second-menu,#parent-menu,#child-menu{box-shadow:0 8px 24px #0002}
#child-trigger{display:block;margin-top:20px}
:root[data-theme="dark"] #app{background:#171717;color:#f5f5f5}
:root[data-theme="dark"] #first-menu,
:root[data-theme="dark"] #second-menu,
:root[data-theme="dark"] #parent-menu,
:root[data-theme="dark"] #child-menu{
 background:#242424;color:#f5f5f5;border-color:#555;
}
</style>
</head>
<body>
<div id="app">
  <div id="outside" aria-label="Outside interaction target"></div>
  <button id="first-trigger" type="button">First dropdown</button>
  <div id="first-menu" class="aps-action-popover">
    <button type="button">First option</button>
  </div>
  <button id="second-trigger" type="button">Second dropdown</button>
  <div id="second-menu" class="aps-action-popover">
    <button type="button">Second option</button>
  </div>
  <button id="parent-trigger" type="button">Parent dropdown</button>
  <div id="parent-menu" class="aps-action-popover">
    <button type="button">Parent action</button>
    <button id="child-trigger" type="button">Open child dropdown</button>
  </div>
  <div id="child-menu" class="aps-action-popover">
    <button type="button">Child option</button>
  </div>
</div>
<script type="module" src="/frontend/__cp-crm-dropdown-02a-browser.mjs"></script>
</body>
</html>`;

const moduleSource = String.raw`import {
  showForegroundPopover, isForegroundPositionValid
} from './foreground-overlay.js?v=cp-crm-dropdown-02a2-20261205';
import {getOpenDropdownCount} from './dropdown-manager.js?v=cp-crm-dropdown-02a2-20261205';

const frame = () => new Promise(resolve =>
  requestAnimationFrame(() => requestAnimationFrame(resolve))
);
const element = id => document.getElementById(id);
const rect = node => {
  const value = node.getBoundingClientRect();
  return {
    left:value.left,top:value.top,right:value.right,bottom:value.bottom,
    width:value.width,height:value.height
  };
};
const viewport = () => ({
  left:0,top:0,width:window.innerWidth,height:window.innerHeight
});
const open = (menuId,triggerId,name,dismissed) => {
  const stop = showForegroundPopover(element(menuId),element(triggerId),{
    kind:'action',
    maxHeight:300,
    onDismiss:reason => dismissed.push(name+':'+reason),
    onPlacementFailure:() => dismissed.push(name+':placement-failure')
  });
  if(typeof stop!=='function')throw new Error(name+' did not open through the shared manager');
  return stop;
};

window.__dropdownRunDesktop = async () => {
  const sheet = Array.from(document.styleSheets).find(item =>
    item.href && new URL(item.href).pathname.endsWith('/frontend/apsyntra-styles.bundle.css')
  );
  if(!sheet)throw new Error('Production CSS bundle is not loaded');
  const dismissed=[];
  const countPlacementRules=()=>Array.from(sheet.cssRules).filter(rule=>
    rule.cssText?.includes(':popover-open') &&
    ['first-menu','second-menu','parent-menu','child-menu'].some(id=>rule.cssText.includes(id))
  ).length;
  const firstStop=open('first-menu','first-trigger','first',dismissed);
  const secondStop=open('second-menu','second-trigger','second',dismissed);
  await frame();
  const firstRect=rect(element('first-menu'));
  const secondRect=rect(element('second-menu'));
  const firstAnchor=rect(element('first-trigger'));
  const secondAnchor=rect(element('second-trigger'));
  const firstValid=isForegroundPositionValid(firstAnchor,firstRect,viewport());
  const secondValid=isForegroundPositionValid(secondAnchor,secondRect,viewport());
  const opened={
    count:getOpenDropdownCount(document),
    first:element('first-menu').matches(':popover-open'),
    second:element('second-menu').matches(':popover-open'),
    firstValid,secondValid,firstRect,secondRect,
    dynamicRules:Array.from(sheet.cssRules).filter(rule =>
      (rule.cssText?.includes(':popover-open') && rule.cssText?.includes('first-menu')) ||
      (rule.cssText?.includes(':popover-open') && rule.cssText?.includes('second-menu'))
    ).length,
    inlineStyleAttributes:document.querySelectorAll('[style]').length
  };

  element('outside').dispatchEvent(new PointerEvent('pointerdown',{
    bubbles:true,composed:true
  }));
  await frame();
  const outside={
    count:getOpenDropdownCount(document),
    first:element('first-menu').matches(':popover-open'),
    second:element('second-menu').matches(':popover-open'),
    dismissed:dismissed.slice(),
    dynamicRulesAfterDismiss:countPlacementRules()
  };
  firstStop();secondStop();

  dismissed.length=0;
  const firstEscapeStop=open('first-menu','first-trigger','first',dismissed);
  const secondEscapeStop=open('second-menu','second-trigger','second',dismissed);
  await frame();
  element('second-menu').querySelector('button').focus();
  element('second-menu').querySelector('button').dispatchEvent(
    new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})
  );
  await frame();
  const escape={
    count:getOpenDropdownCount(document),
    first:element('first-menu').matches(':popover-open'),
    second:element('second-menu').matches(':popover-open'),
    activeElement:document.activeElement?.id || document.activeElement?.textContent,
    dismissed:dismissed.slice(),
    dynamicRulesAfterDismiss:countPlacementRules()
  };
  firstEscapeStop();secondEscapeStop();

  dismissed.length=0;
  const firstUnfocusedStop=open('first-menu','first-trigger','first-unfocused',dismissed);
  const secondUnfocusedStop=open('second-menu','second-trigger','second-unfocused',dismissed);
  await frame();
  document.activeElement?.blur();
  await frame();
  document.body.dispatchEvent(
    new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})
  );
  await frame();
  const unfocusedEscape={
    count:getOpenDropdownCount(document),
    first:element('first-menu').matches(':popover-open'),
    second:element('second-menu').matches(':popover-open'),
    activeElement:document.activeElement?.id || document.activeElement?.textContent,
    dismissed:dismissed.slice()
  };
  firstUnfocusedStop();secondUnfocusedStop();

  dismissed.length=0;
  const parentStop=showForegroundPopover(element('parent-menu'),element('parent-trigger'),{
    kind:'action',onDismiss:reason=>dismissed.push('parent:'+reason)
  });
  if(typeof parentStop!=='function')throw new Error('Parent dropdown did not open');
  await frame();
  const childStop=showForegroundPopover(element('child-menu'),element('child-trigger'),{
    kind:'action',onDismiss:reason=>dismissed.push('child:'+reason)
  });
  if(typeof childStop!=='function')throw new Error('Nested child dropdown did not open');
  await frame();
  element('parent-menu').querySelector('button').focus();
  element('parent-menu').querySelector('button').dispatchEvent(
    new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})
  );
  await frame();
  const nested={
    count:getOpenDropdownCount(document),
    parent:element('parent-menu').matches(':popover-open'),
    child:element('child-menu').matches(':popover-open'),
    dismissed:dismissed.slice(),
    dynamicRulesAfterDismiss:countPlacementRules()
  };
  parentStop();childStop();

  return {opened,outside,escape,unfocusedEscape,nested};
};

window.__dropdownRunMobile = async () => {
  const dismissed=[];
  const firstStop=open('first-menu','first-trigger','mobile-first',dismissed);
  const secondStop=open('second-menu','second-trigger','mobile-second',dismissed);
  await frame();
  const firstRect=rect(element('first-menu'));
  const secondRect=rect(element('second-menu'));
  const firstPositioned=isForegroundPositionValid(
    rect(element('first-trigger')),firstRect,viewport()
  );
  const secondPositioned=isForegroundPositionValid(
    rect(element('second-trigger')),secondRect,viewport()
  );
  const valid = [firstRect,secondRect].every(value =>
    value.left>=0 && value.top>=0 &&
    value.right<=window.innerWidth+1 &&
    value.bottom<=window.innerHeight+1
  ) && firstPositioned && secondPositioned;
  const sheet=Array.from(document.styleSheets).find(item=>
    item.href&&new URL(item.href).pathname.endsWith('/frontend/apsyntra-styles.bundle.css')
  );
  const countRules=()=>Array.from(sheet?.cssRules||[]).filter(rule=>
    rule.cssText?.includes(':popover-open')&&
    (rule.cssText.includes('first-menu')||rule.cssText.includes('second-menu'))
  ).length;
  const result={
    width:window.innerWidth,height:window.innerHeight,
    count:getOpenDropdownCount(document),valid,firstPositioned,secondPositioned,
    firstRect,secondRect,dynamicRules:countRules(),
    inlineStyleAttributes:document.querySelectorAll('[style]').length,
    menuBackground:getComputedStyle(element('first-menu')).backgroundColor
  };
  firstStop();secondStop();
  result.cleanup={
    count:getOpenDropdownCount(document),
    dynamicRules:countRules()
  };
  return result;
};

window.__dropdownReady=true;
`;

const fixtureMiddleware=(request,response,next)=>{
  if(request.url==='/frontend/__cp-crm-dropdown-02a-browser.html'){
    response.statusCode=200;
    response.setHeader('content-type','text/html; charset=utf-8');
    response.end(html);
    return;
  }
  if(request.url==='/frontend/__cp-crm-dropdown-02a-browser.mjs'){
    response.statusCode=200;
    response.setHeader('content-type','text/javascript; charset=utf-8');
    response.end(moduleSource);
    return;
  }
  next();
};
const server=await createServer({
  configFile:'vite.config.js',
  logLevel:'error',
  plugins:[{
    name:'cp-crm-dropdown-browser-fixture',
    enforce:'pre',
    configureServer(viteServer){
      // Install before Vite's SPA fallback so the isolated fixture is not
      // rewritten to the production index.html.
      viteServer.middlewares.use(fixtureMiddleware);
    }
  }],
  server:{host:'127.0.0.1',port:0,strictPort:false}
});

let browser;
try{
  await server.listen();
  const address=server.httpServer.address();
  assert.ok(address&&typeof address==='object','Vite server did not bind a port');
  browser=await chromium.launch({
    executablePath:browserBin,headless:true,
    args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--disable-extensions']
  });
  const page=await browser.newPage({viewport:{width:1100,height:820}});
  const pageErrors=[];
  const browserDiagnostics=[];
  page.on('pageerror',error=>pageErrors.push(error.message));
  page.on('console',message=>{
    if(message.type()==='error')browserDiagnostics.push('console: '+message.text());
  });
  page.on('requestfailed',request=>{
    browserDiagnostics.push('request failed: '+request.url()+' '+request.failure()?.errorText);
  });
  page.on('response',response=>{
    if(response.status()>=400)
      browserDiagnostics.push('HTTP '+response.status()+': '+response.url());
  });
  await page.goto('http://127.0.0.1:'+address.port+'/frontend/__cp-crm-dropdown-02a-browser.html',{
    waitUntil:'domcontentloaded'
  });
  try{
    await page.waitForFunction(()=>window.__dropdownReady===true,{timeout:10000});
  }catch(error){
    throw new Error('Dropdown browser fixture failed to initialize: '+error.message+
      '; pageErrors='+JSON.stringify(pageErrors)+
      '; diagnostics='+JSON.stringify(browserDiagnostics));
  }
  const desktop=await page.evaluate(()=>window.__dropdownRunDesktop());
  assert.equal(desktop.opened.count,2,'two independent dropdowns must coexist');
  assert.equal(desktop.opened.first,true);
  assert.equal(desktop.opened.second,true);
  assert.equal(desktop.opened.firstValid,true,'first menu must be positioned beside its trigger');
  assert.equal(desktop.opened.secondValid,true,'second menu must be positioned beside its trigger');
  assert.ok(desktop.opened.dynamicRules>=2,'each open menu must own a temporary positioning rule');
  assert.equal(desktop.opened.inlineStyleAttributes,0,'no inline style attributes may be introduced');
  assert.equal(desktop.outside.count,0,'outside pointer interaction closes every open menu');
  assert.equal(desktop.outside.first,false);
  assert.equal(desktop.outside.second,false);
  assert.equal(desktop.outside.dynamicRulesAfterDismiss,0,'outside dismissal removes every temporary positioning rule');
  assert.deepEqual(desktop.outside.dismissed,['second:outside','first:outside']);
  assert.equal(desktop.escape.count,1,'Escape closes only the menu containing focus');
  assert.equal(desktop.escape.first,true);
  assert.equal(desktop.escape.second,false);
  assert.equal(desktop.escape.dynamicRulesAfterDismiss,1,'only the surviving dropdown keeps a positioning rule');
  assert.deepEqual(desktop.escape.dismissed,['second:escape']);
  assert.equal(desktop.escape.activeElement,'second-trigger',
    'Escape restores focus to the dismissed dropdown trigger');
  assert.equal(desktop.unfocusedEscape.count,1,
    'Escape without menu focus closes only the most recently opened menu');
  assert.equal(desktop.unfocusedEscape.first,true);
  assert.equal(desktop.unfocusedEscape.second,false);
  assert.equal(desktop.unfocusedEscape.activeElement,'second-trigger');
  assert.deepEqual(desktop.unfocusedEscape.dismissed,['second-unfocused:escape']);
  assert.equal(desktop.nested.count,0,'closing a parent closes its nested child');
  assert.equal(desktop.nested.parent,false);
  assert.equal(desktop.nested.child,false);
  assert.equal(desktop.nested.dynamicRulesAfterDismiss,0,'nested dismissal removes both positioning rules');
  assert.deepEqual(desktop.nested.dismissed,['child:parent','parent:escape']);
  const viewportCases=[
    {name:'desktop-wide',width:1440,height:900},
    {name:'desktop',width:1280,height:800},
    {name:'desktop-short',width:1280,height:720},
    {name:'tablet',width:768,height:1024},
    {name:'tablet-short',width:768,height:840},
    {name:'mobile',width:390,height:844},
    {name:'mobile-short',width:390,height:667},
    {name:'landscape',width:844,height:390},
    {name:'small-mobile',width:320,height:568}
  ];
  const viewportResults=[];
  for(const theme of ['light','dark']){
    await page.evaluate(value=>{document.documentElement.dataset.theme=value;},theme);
    for(const viewport of viewportCases){
      await page.setViewportSize({width:viewport.width,height:viewport.height});
      const result=await page.evaluate(()=>window.__dropdownRunMobile());
      assert.equal(result.count,2,theme+' '+viewport.name+': two dropdowns must coexist');
      assert.equal(result.valid,true,theme+' '+viewport.name+': menus must remain inside the visible viewport');
      assert.ok(result.dynamicRules>=2,theme+' '+viewport.name+': each menu must own a temporary positioning rule');
      assert.equal(result.inlineStyleAttributes,0,theme+' '+viewport.name+': no inline style attributes may be introduced');
      assert.deepEqual(result.cleanup,{count:0,dynamicRules:0},theme+' '+viewport.name+': cleanup must release menus and CSSOM rules');
      assert.equal(result.menuBackground,theme==='dark'?'rgb(36, 36, 36)':'rgb(255, 255, 255)',
        theme+' '+viewport.name+': light/dark menu surface must remain legible');
      viewportResults.push({theme,...viewport,valid:result.valid,count:result.count,
        dynamicRules:result.dynamicRules,cleanup:result.cleanup});
    }
  }
  await page.evaluate(()=>document.documentElement.removeAttribute('data-theme'));
  assert.deepEqual(pageErrors,[],'browser must not report uncaught module errors');
  console.log('CP_CRM_DROPDOWN_02A_CHROMIUM_PASS '+JSON.stringify({desktop,viewports:viewportResults}));
}finally{
  await browser?.close();
  await server.close();
}
