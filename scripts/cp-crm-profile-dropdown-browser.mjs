/** Tests the existing account renderer/controller with the shipped CSS in a disposable shell. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const repo=fileURLToPath(new URL('..',import.meta.url));
const html=`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head><body>
<div id="app"><div class="shell"><main class="main"><header class="topbar">
<div class="breadcrumb">Overview</div><div class="top-actions">
<a href="#/settings" class="avatar top-avatar" title="Account" aria-haspopup="menu" aria-expanded="false"
 data-account-menu-trigger data-account-name="Casey Example"
 data-account-email="casey.long.organization.email@example.test"
 data-account-workspace="Western Operations and Logistics Management"
 data-account-department="Finance and Ledger Reconciliation" data-account-teams="true">
<span data-avatar-initials aria-hidden="true">CE</span><img data-avatar-current alt="" hidden></a>
</div></header><div class="main-content"><button id="outside">Outside menu</button></div></main></div></div><script type="module" src="/fixture.js"></script></body></html>`;
const fixture=`
import {mountAccountMenu} from '/frontend/shell-navigation.js';
const host=document.querySelector('#app');
const theme=()=>document.documentElement.dataset.apsMondayTheme||'light';
const setTheme=value=>{document.documentElement.dataset.apsMondayTheme=value;};
mountAccountMenu(host,{getTheme:theme,setTheme});
host.addEventListener('click',event=>{
 const action=event.target.closest('[data-account-menu] [data-action]')?.dataset.action;
 if(action)document.body.dataset.testAction=action;
});
document.body.dataset.fixtureReady='yes';`;
const server=createServer(async(request,response)=>{
 const path=new URL(request.url,'http://127.0.0.1').pathname;
 if(path==='/'||path==='/fixture.js'){
  response.setHeader('Content-Type',path==='/'?'text/html':'text/javascript');
  response.end(path==='/'?html:fixture);return;
 }
 if(!path.startsWith('/frontend/')){response.writeHead(404).end();return;}
 try{
  const type={'.css':'text/css','.js':'text/javascript'};
  response.setHeader('Content-Type',type[extname(path)]||'application/octet-stream');
  response.end(await readFile(join(repo,path)));
 }catch{response.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:process.env.CHROME_BIN||chromium.executablePath()});
 const origin='http://127.0.0.1:'+server.address().port;
 for(const [width,height] of [[1440,900],[768,700],[390,740],[320,460]])for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<811});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin);
  await page.waitForFunction(()=>document.body.dataset.fixtureReady==='yes');
  await page.evaluate(value=>{document.documentElement.dataset.apsMondayTheme=value;},theme);
  const trigger=page.locator('[data-account-menu-trigger]');
  await trigger.focus();
  await page.keyboard.press('Enter');
  const menu=page.getByRole('menu',{name:'Account'});
  const profile=menu.getByRole('menuitem',{name:'My profile and settings'});
  const themeOption=menu.getByRole('menuitemradio',{name:theme==='dark'?'Dark':'Light'});
  await menu.waitFor();
  await page.waitForFunction(()=>document.activeElement?.textContent.trim()==='My profile and settings');
  assert.equal(await trigger.getAttribute('aria-expanded'),'true');
  assert.equal(await menu.evaluate(el=>el.matches(':popover-open')),true);
  assert.match(await menu.innerText(),/Casey Example[\s\S]*Western Operations[\s\S]*Finance and Ledger[\s\S]*Switch workspace[\s\S]*Log Out/);
  assert.equal(await themeOption.getAttribute('aria-checked'),'true');
  const layout=await menu.evaluate(el=>{
   const box=el.getBoundingClientRect();
   const head=el.querySelector('.aps-account-head');
   const meta=[...el.querySelectorAll('.aps-account-workspace')].map(item=>item.getBoundingClientRect());
   const rows=[...el.querySelectorAll('[data-account-item]')].map(item=>item.getBoundingClientRect().height);
   return {surface:getComputedStyle(el).backgroundColor,head:getComputedStyle(head).backgroundColor,
    avatarRadius:getComputedStyle(head.querySelector('.aps-account-avatar')).borderRadius,
    footerDivider:getComputedStyle(el.querySelector('.aps-account-footer')).borderTopWidth,
    fits:box.left>=0&&box.top>=0&&box.right<=innerWidth&&box.bottom<=innerHeight,
    contextColumns:meta.length===2&&Math.round(meta[0].top)===Math.round(meta[1].top)&&meta[0].right<=meta[1].left+1,
    rowHeight:Math.min(...rows),overflow:document.documentElement.scrollWidth>innerWidth};
  });
  assert.equal(layout.surface,theme==='light'?'rgb(255, 255, 255)':'rgb(32, 32, 32)');
  assert.notEqual(layout.surface,layout.head);
  assert.equal(layout.avatarRadius,'12px');
  assert.equal(layout.footerDivider,'1px');
  assert.equal(layout.fits&&layout.contextColumns&&!layout.overflow,true,JSON.stringify(layout));
  assert.ok(layout.rowHeight>=(width<811?44:40));
  await page.keyboard.press('ArrowDown');
  assert.equal(await menu.getByRole('menuitem',{name:'Teams'}).evaluate(el=>el===document.activeElement),true);
  await page.keyboard.press('End');
  const logout=menu.getByRole('menuitem',{name:'Log Out'});
  assert.equal(await logout.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true);
  await page.keyboard.press('Home');
  assert.equal(await profile.evaluate(el=>el===document.activeElement),true);
  await page.keyboard.press('Escape');
  assert.equal(await menu.count(),0);
  assert.equal(await trigger.evaluate(el=>el===document.activeElement),true);
  await trigger.click();
  const secondTheme=theme==='dark'?'Light':'Dark';
  await menu.getByRole('menuitemradio',{name:secondTheme}).click();
  assert.equal(await menu.getByRole('menuitemradio',{name:secondTheme}).getAttribute('aria-checked'),'true');
  await menu.getByRole('menuitem',{name:'Switch workspace'}).click();
  assert.equal(await page.locator('body').getAttribute('data-test-action'),'ws01-open');
  await menu.waitFor({state:'detached'});
  await trigger.click();
  await logout.click();
  assert.equal(await page.locator('body').getAttribute('data-test-action'),'logout');
  await menu.waitFor({state:'detached'});
  await trigger.click();
  await profile.click();
  assert.ok(page.url().endsWith('#/settings'));
  await menu.waitFor({state:'detached'});
  assert.deepEqual(errors,[]);
  console.log('CRM_PROFILE_LAYOUT',width,theme,JSON.stringify(layout));
  await page.close();
 }
 console.log('PASS: eight profile layouts, neutral palette, keyboard, theme, workspace, sign-out and settings');
}finally{
 try{await browser?.close();}finally{await new Promise(resolve=>server.close(resolve));}
}
