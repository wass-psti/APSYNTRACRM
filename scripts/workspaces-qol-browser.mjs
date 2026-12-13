/** Credential-free Chromium acceptance for workspace navigation and invitation previews. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
const root=process.cwd();
const html='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head><body><div id="app"><button id="workspace-open">Open Workspaces</button></div><script type="module">'+
 `import {openWorkspaceSelector} from '/frontend/workspace-ui.js';
 import {startSearchExperience} from '/frontend/search-experience.js';
 window.stopSearchEnhancement=startSearchExperience(document.body);
 const current={id:'00000000-0000-4000-8000-000000000001',name:'Work Management'};
 const catalog={status:'SIGNED_MEMBER_DISCOVERY',rows:[
  {id:current.id,name:current.name,relation:'member',privacy:'closed',active:true,verifiedScope:'SIGNED_MEMBER_RPC'},
  {id:'00000000-0000-4000-8000-000000000002',name:'Main Workspace',relation:'owner',privacy:'closed',active:false,verifiedScope:'SIGNED_MEMBER_RPC'}]};
 window.calls={select:0,send:0,switched:0};
 window.openFixture=(enabled=false)=>openWorkspaceSelector(current,{
  signedUserId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  switchingEnabled:enabled,invitationEnabled:enabled,
  checkInvitationAvailability:async workspaceId=>({status:'SIGNED_INVITATION_READINESS',workspaceId,ready:true}),
  sendInvitation:async()=>{window.calls.send++;return {invitationId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab',state:'delivery-submitted'}},
  onWorkspaceSwitched:()=>{window.calls.switched++},
  lifecycle:{discover:async()=>catalog,select:async()=>{
   window.calls.select++;
   throw Object.assign(new Error('Fixture conflict'),{status:409});
  }}
 });
 document.querySelector('#workspace-open').addEventListener('click',()=>window.openFixture());
 `+'</script></body></html>';
const server=createServer((req,res)=>{
 if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}
 if(req.url==='/frontend/apsyntra-styles.bundle.css'){
  res.setHeader('Content-Type','text/css');res.end(readFileSync(root+'/frontend/apsyntra-styles.bundle.css'));return;
 }
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 if(path.startsWith('/frontend/')&&path.endsWith('.js')){
  const file=join(root,path.slice(1));
  if(file.startsWith(root+'/frontend/')&&existsSync(file)){
   res.setHeader('Content-Type','text/javascript');res.end(readFileSync(file));return;
  }
 }
 res.statusCode=404;res.end('not found');
});
const chrome=[process.env.CHROME_BIN,'/Applications/Chromium.app/Contents/MacOS/Chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(path=>path&&existsSync(path));
if(!chrome)throw Error('Chromium not installed');
const profile=mkdtempSync(join(tmpdir(),'aps-workspace-qol-'));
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
 await call('Runtime.enable');await call('Page.enable');
 const key=async(key,modifiers=0)=>{
  await call('Input.dispatchKeyEvent',{type:'rawKeyDown',key,modifiers,windowsVirtualKeyCode:{Tab:9,Escape:27,ArrowDown:40,ArrowUp:38}[key]});
  await call('Input.dispatchKeyEvent',{type:'keyUp',key,modifiers});
 };
 for(const theme of ['light','dark'])for(const width of [1440,768,390,320]){
  await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<768});
  await call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/'});
  await wait(()=>evaluate("document.readyState==='complete' && !!window.openFixture && !!window.stopSearchEnhancement"));
  await evaluate("document.documentElement.dataset.apsMondayTheme='"+theme+"';document.querySelector('#workspace-open').focus();window.openFixture();true");
  await wait(()=>evaluate("document.querySelector('.ws01-menu-card') && document.querySelectorAll('.ws01-entry').length===2"));
  const inspect=()=>evaluate(`(()=>{
   const layer=document.querySelector('.ws01-overlay');
   const card=layer?.firstElementChild;
   const items=[...layer.querySelectorAll('.ws01-entry')];
   const outside=items.some(entry=>{
    const badge=entry.querySelector('.ws01-entry-badge').getBoundingClientRect();
    const copy=entry.querySelector('.ws01-entry-copy').getBoundingClientRect();
    const outer=entry.getBoundingClientRect();
    return badge.left<outer.left-1||badge.right>outer.right+1||
     badge.top<copy.bottom-1;
   });
   const rect=card.getBoundingClientRect();
   return {type:card.className,viewport:innerWidth,
    pageOverflow:document.documentElement.scrollWidth>innerWidth+1,
    modalInside:rect.left>=-1&&rect.right<=innerWidth+1,
    modalHeight:Math.round(rect.height),modalInsideHeight:rect.top>=-1&&rect.bottom<=innerHeight+1,
    rows:items.length,badgeOverlap:outside,
    actionButtons:[...card.querySelectorAll('button:not([disabled])')].length};
  })()`);
  const quick=await inspect();
  assert.equal(quick.type,'ws01-menu-card');
  assert.equal(quick.pageOverflow,false);
  assert.equal(quick.modalInside,true);
  assert.equal(quick.modalInsideHeight,true);
  assert.equal(quick.rows,2);
  assert.equal(quick.badgeOverlap,false);
  assert.equal(await evaluate("document.activeElement.id"),'ws01-menu-search');
  assert.equal(await evaluate("getComputedStyle(document.querySelector('.ws01-menu-card')).backgroundColor"),
   theme==='dark'?'rgb(12, 28, 56)':'rgb(255, 255, 255)');
  await key('ArrowDown');
  assert.equal(await evaluate("document.activeElement.closest('.ws01-entry')?.dataset.current"),'true');
  await key('ArrowUp');
  assert.equal(await evaluate("document.activeElement.id"),'ws01-menu-search');
  await key('Tab',8);
  await key('Tab',8);
  assert.equal(await evaluate("document.activeElement.dataset.ws01Action"),'invite');
  await key('Tab');
  assert.equal(await evaluate("document.activeElement.hasAttribute('data-ws01-close')"),true);
  const iconPosition=await evaluate(`(()=>{
   const input=document.querySelector('#ws01-menu-search');
   const icon=document.querySelector('.ws01-menu-search-icon');
   const field=document.querySelector('.ws01-menu-search-field');
   const a=input.getBoundingClientRect(),b=icon.getBoundingClientRect(),c=field.getBoundingClientRect();
   return {centerDelta:Math.abs((a.top+a.height/2)-(b.top+b.height/2)),
    iconInside:b.left>=a.left&&b.right<a.right&&b.top>=a.top&&b.bottom<=a.bottom,
    wrapperInside:c.left>=a.left-1&&c.right<=a.right+1,
    inputPaddingLeft:parseFloat(getComputedStyle(input).paddingLeft),
    iconDecorative:icon.getAttribute('aria-hidden')==='true',
    singleSvg:field.querySelectorAll('svg').length===1,
    nativeOptOut:field.hasAttribute('data-aps-search-native'),
    enhancerMarkCount:field.querySelectorAll('.aps-search-mark').length,
    enhancerWrapperCount:field.querySelectorAll('.aps-search-field').length,
    svgCount:field.querySelectorAll('svg').length,
    inputAppearance:getComputedStyle(input).appearance,
    nativeSearchDecoration:getComputedStyle(input,'::-webkit-search-decoration').display};
  })()`);
  assert.ok(iconPosition.centerDelta<=1,'search icon must be vertically centered within input');
  assert.equal(iconPosition.iconInside,true);
  assert.equal(iconPosition.wrapperInside,true);
  assert.equal(iconPosition.iconDecorative,true);
  assert.equal(iconPosition.singleSvg,true);
  assert.equal(iconPosition.nativeOptOut,true);
  assert.equal(iconPosition.enhancerMarkCount,0);
  assert.equal(iconPosition.enhancerWrapperCount,0);
  assert.equal(iconPosition.svgCount,1);
  assert.equal(iconPosition.inputAppearance,'none');
  assert.ok(iconPosition.inputPaddingLeft>=40);
  const menuSearch=await evaluate(`(()=>{
   const input=document.querySelector('#ws01-menu-search');
   input.value='Main';input.dispatchEvent(new Event('input',{bubbles:true}));
   return document.querySelectorAll('.ws01-menu-card .ws01-entry').length;
  })()`);
  assert.equal(menuSearch,1,'quick workspace search must filter signed catalog');
  await evaluate("document.querySelector('[data-ws01-action=browse]').click();true");
  await wait(()=>evaluate("!!document.querySelector('.ws01-browser-card')"));
  const browse=await inspect();
  assert.equal(browse.type,'ws01-browser-card');
  assert.equal(browse.pageOverflow,false);
  assert.equal(browse.modalInside,true);
  assert.equal(browse.modalInsideHeight,true);
  assert.equal(browse.rows,2);
  assert.equal(browse.badgeOverlap,false);
  const browseSearchIcon=await evaluate(`(()=>{
   const input=document.querySelector('#ws01-browser-search');
   const field=document.querySelector('.ws01-browser-search-field');
   const icon=field.querySelector('.ws01-browser-search-icon');
   const a=input.getBoundingClientRect(),b=icon.getBoundingClientRect(),c=field.getBoundingClientRect();
   return {centerDelta:Math.abs(a.top+a.height/2-b.top-b.height/2),
     iconInside:b.left>=a.left&&b.right<=a.right&&b.top>=a.top&&b.bottom<=a.bottom,
     fieldInside:c.left>=a.left-1&&c.right<=a.right+1,
     svgCount:field.querySelectorAll('svg').length,
     enhancerMarks:field.querySelectorAll('.aps-search-mark').length,
     enhancerWrappers:field.querySelectorAll('.aps-search-field').length,
     nativeOptOut:field.hasAttribute('data-aps-search-native'),
     inputAppearance:getComputedStyle(input).appearance,
     leftPadding:parseFloat(getComputedStyle(input).paddingLeft),
     headerInside:(()=>{const h=document.querySelector('.ws01-browser-top').getBoundingClientRect();return h.left>=-1&&h.right<=innerWidth+1;})()};
  })()`);
  assert.ok(browseSearchIcon.centerDelta<=1);
  assert.equal(browseSearchIcon.iconInside,true);
  assert.equal(browseSearchIcon.fieldInside,true);
  assert.equal(browseSearchIcon.svgCount,1);
  assert.equal(browseSearchIcon.enhancerMarks,0);
  assert.equal(browseSearchIcon.enhancerWrappers,0);
  assert.equal(browseSearchIcon.nativeOptOut,true);
  assert.equal(browseSearchIcon.inputAppearance,'none');
  assert.ok(browseSearchIcon.leftPadding>=40);
  assert.equal(browseSearchIcon.headerInside,true);
  const browserFilter=await evaluate(`(()=>{
   document.querySelector('[data-ws01-filter="owner"]').click();
   const ownerCount=document.querySelectorAll('.ws01-browser-grid .ws01-entry').length;
   const pressed=document.querySelector('[data-ws01-filter="owner"]').getAttribute('aria-pressed');
   const input=document.querySelector('#ws01-browser-search');
   input.value='no matching workspace';
   input.dispatchEvent(new Event('input',{bubbles:true}));
   return {ownerCount,pressed,empty:!!document.querySelector('.ws01-empty'),
    shown:document.querySelector('[data-ws01-count]').textContent};
  })()`);
  assert.equal(browserFilter.ownerCount,1);
  assert.equal(browserFilter.pressed,'true');
  assert.equal(browserFilter.empty,true);
  assert.equal(browserFilter.shown,'0 shown');
  // Creation is disabled by product policy. Exercise the signed directory instead.
  assert.equal(await evaluate("!!document.querySelector('[data-ws01-action=create]')"),false);
  await evaluate("const search=document.querySelector('#ws01-browser-search');search.value='Main';search.dispatchEvent(new Event('input',{bubbles:true}));search.focus();true");
  await key('ArrowDown');
  assert.equal(await evaluate("document.activeElement.dataset.ws01Action"),'details');
  await evaluate("document.activeElement.click();true");
  const details=await inspect();
  assert.equal(details.type,'ws01-details-card');
  assert.equal(details.pageOverflow,false);
  assert.equal(details.modalInside,true);
  assert.equal(details.modalInsideHeight,true);
  assert.equal(await evaluate("document.activeElement.dataset.ws01Action"),'back');
  assert.equal(await evaluate("!!document.querySelector('[data-ws01-action=select]')"),false);
  await evaluate("document.activeElement.click();true");
  assert.equal(await evaluate("document.activeElement.dataset.ws01Action"),'details');
  assert.equal(await evaluate("document.querySelector('#ws01-browser-search').value"),'Main');
  assert.equal(await evaluate("document.querySelector('[data-ws01-filter=owner]').ariaPressed"),'true');
  await key('Escape');
  assert.equal(await evaluate("document.activeElement.id"),'workspace-open');
  await evaluate("window.openFixture();true");
  await wait(()=>evaluate("!!document.querySelector('.ws01-menu-card')"));
  await evaluate("document.querySelector('[data-ws01-action=invite]').click();true");
  await wait(()=>evaluate("!!document.querySelector('.ws02-invite-card')"));
  const invite=await inspect();
  assert.equal(invite.type,'ws02-invite-card');
  assert.equal(invite.pageOverflow,false);
  assert.equal(invite.modalInside,true);
  assert.equal(invite.modalInsideHeight,true);
  assert.equal(await evaluate("document.querySelector('.ws02-send').disabled"),true);
  await key('Escape');
  await evaluate("window.openFixture(true);true");
  await wait(()=>evaluate("document.querySelectorAll('.ws01-entry').length===2"));
  await evaluate("document.querySelector('[data-current=false] button').click();document.querySelector('[data-ws01-action=select]').click();true");
  await wait(()=>evaluate("document.querySelector('[data-ws01-switch-feedback]').textContent.includes('another session')"));
  assert.equal(await evaluate("document.querySelector('[data-ws01-action=select]').disabled"),true);
  assert.equal(await evaluate("document.activeElement.dataset.ws01Action"),'back');
  await evaluate("document.activeElement.click();true");
  await wait(()=>evaluate("document.querySelectorAll('.ws01-browser-grid .ws01-entry').length===2"));
  await key('Escape');
  await evaluate("window.openFixture(true);document.querySelector('[data-ws01-action=invite]').click();true");
  const invalid=await evaluate(`(()=>{
   const form=document.querySelector('#ws02-invite-preview');
   const input=form.querySelector('#ws02-invite-email');
   input.value='invalid';
   form.requestSubmit();
   const error=form.querySelector('.ws02-invite-feedback').textContent;
   input.value='member@example.invalid';
   input.dispatchEvent(new Event('input',{bubbles:true}));
   form.requestSubmit();
   form.requestSubmit();
   return error;
  })()`);
  assert.ok(invalid.length>0);
  await wait(()=>evaluate("document.querySelector('.ws02-invite-feedback').textContent.includes('accepted')"));
  assert.equal(await evaluate("document.querySelector('.ws02-send').disabled"),true);
  assert.deepEqual(await evaluate("window.calls"),{select:1,switched:0,send:1});
  console.log('WORKSPACE_QOL_BROWSER_PASS '+JSON.stringify({width,theme,quick,browse,details,invite}));

 }
}finally{
 ws?.close();child?.kill('SIGTERM');await new Promise(ok=>server.close(ok));await delay(350);try{rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200})}catch{}
}
