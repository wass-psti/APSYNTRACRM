/** Exercise the shipped notification drawer with disposable notification data. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
import {chromium} from 'playwright';

const root=resolve('.');
const pageHtml=`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css">
<div id="app"><div class="shell"><aside class="sidebar aps-sidebar"></aside><main class="main">
<header class="topbar"><div class="breadcrumb"><strong>Overview</strong></div>
<div class="top-actions"><a href="#/settings" class="avatar top-avatar" title="Account" aria-haspopup="menu"
 aria-expanded="false" data-account-menu-trigger data-account-name="Test Member"
 data-account-email="test@example.com" data-account-workspace="Quality workspace"><span aria-hidden="true">TM</span></a></div></header>
<div class="main-content"><p>Disposable workspace</p></div></main></div></div>
<script type="module" src="/frontend/monday-inspired-ui.js"></script></html>`;
const contentTypes={'.js':'text/javascript','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 if(url.pathname==='/')return res.writeHead(200,{'Content-Type':'text/html'}).end(pageHtml);
 const path=resolve(root,'.'+url.pathname);
 if(!path.startsWith(root+sep+'frontend'+sep))return res.writeHead(404).end();
 try {
  const body=await readFile(path);
  return res.writeHead(200,{'Content-Type':contentTypes[extname(path)]||'application/octet-stream'}).end(body);
 } catch {
  return res.writeHead(404).end();
 }
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try {
 browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:process.env.CHROME_BIN||chromium.executablePath()});
 for(const width of [320,390,768,1440])for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:820},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin);
  await page.evaluate(theme=>{
   document.documentElement.dataset.apsMondayTheme=theme;
   const createdAt=new Date().toISOString();
   const snapshot={unreadCount:1,pendingCount:1,failedSources:[],sources:[],items:[
    {id:'order-intake:qa',source:'order-intake',title:'Purchase order approved',message:'Disposable QA notification',createdAt,isUnread:true,requiresAction:false},
    {id:'timetracker:qa',source:'timetracker',title:'Overtime approval',message:'Approval needs your action',createdAt,isUnread:false,requiresAction:true},
    {id:'chatroom:qa',source:'chatroom',title:'Weekly update',message:'Read notification for comparison',createdAt,isUnread:false,requiresAction:false},
   ]};
   const publish=()=>window.dispatchEvent(new CustomEvent('apsyntra:notifications:update',{detail:snapshot}));
   window.addEventListener('apsyntra:notifications:refresh',publish);
   window.addEventListener('apsyntra:notifications:mark-read',event=>{
    window.marked=event.detail.id;
    snapshot.items.find(item=>item.id===event.detail.id).isUnread=false;
    snapshot.unreadCount=0;
    publish();
   });
   window.addEventListener('apsyntra:notifications:open',event=>{window.opened=event.detail.id;});
   publish();
  },theme);
  const bell=page.getByRole('button',{name:/Notifications, 1 unread/});
  const profile=page.locator('[data-account-menu-trigger]');
  const accountMenu=page.getByRole('menu',{name:'Account'});
  await profile.click();
  await accountMenu.waitFor({state:'visible'});
  await bell.click();
  await accountMenu.waitFor({state:'hidden'});
  const drawer=page.getByRole('dialog',{name:'Notifications'});
  const close=drawer.getByRole('button',{name:'Close notifications'});
  assert.equal(await close.evaluate(el=>el===document.activeElement),true);
  const geometry=await drawer.evaluate(el=>{
   const rect=el.getBoundingClientRect();
   const row=el.querySelector('li[data-unread=true]');
   const height=selector=>el.querySelector(selector).getBoundingClientRect().height;
   return {x:rect.left,y:rect.top,right:rect.right,bottom:rect.bottom,screen:innerWidth,
    overflow:el.scrollWidth>el.clientWidth+1,backdrop:getComputedStyle(el).backgroundColor,
    marker:getComputedStyle(row).backgroundColor,close:height('[data-aps-monday-close]'),
    search:height('[data-aps-notify-search]'),tabs:height('[role=tab]'),
    tabPeers:[...el.querySelectorAll('[role=tab]')].map(tab=>{
     const style=getComputedStyle(tab), box=tab.getBoundingClientRect();
     return {width:box.width,height:box.height,top:box.top,weight:style.fontWeight,padding:style.padding,
      clipped:tab.scrollWidth>tab.clientWidth+1||tab.scrollHeight>tab.clientHeight+1};
    }),
    toolbarBelowTabs:el.querySelector('.aps-notify-toolbar').getBoundingClientRect().top>
      el.querySelector('[role=tablist]').getBoundingClientRect().top};
  });
  assert.equal(geometry.backdrop,theme==='dark'?'rgb(32, 32, 32)':'rgb(255, 255, 255)');
  assert.ok(geometry.x>=0&&geometry.right<=width&&geometry.y>=0&&geometry.bottom<=820);
  assert.equal(geometry.overflow,false);
  assert.equal(geometry.toolbarBelowTabs,true);
  // CP-NOTIFY-02: unread rows are tinted rather than edge-marked.
  assert.notEqual(geometry.marker,geometry.backdrop);
  assert.notEqual(geometry.marker,'rgba(0, 0, 0, 0)');
  assert.ok([geometry.close,geometry.search,geometry.tabs].every(height=>height>=44));
  // CP-CRM-TOPBAR-02: full-height panel directly under the 54 px top bar (phones: full screen).
  assert.equal(geometry.y,width<=560?0:54);
  assert.equal(geometry.tabPeers.length,3);
  assert.ok(geometry.tabPeers.every(tab=>!tab.clipped),JSON.stringify(geometry.tabPeers));
  // CP-NOTIFY-02: underline tabs size to their label; height and baseline still match.
  for(const axis of ['height','top']){
   const values=geometry.tabPeers.map(tab=>tab[axis]);
   assert.ok(Math.max(...values)-Math.min(...values)<=1,axis+' matches across All, Mentioned and Assigned to me');
  }
  for(const style of ['weight','padding']){
   assert.equal(new Set(geometry.tabPeers.map(tab=>tab[style])).size,1,style+' is consistent across filter peers');
  }

  const all=drawer.getByRole('tab',{name:/^All/});
  await all.focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await drawer.getByRole('tab',{name:/^Mentioned/}).getAttribute('aria-selected'),'true');
  assert.equal(await drawer.getByRole('button',{name:/Overtime approval/}).count(),0);
  await page.keyboard.press('ArrowRight');
  assert.equal(await drawer.getByRole('tab',{name:/^Assigned to me/}).getAttribute('aria-selected'),'true');
  assert.equal(await drawer.getByRole('button',{name:/Overtime approval/}).count(),1);
  assert.equal(await drawer.getByRole('button',{name:/Mark read/}).count(),0);
  await all.click();
  const unreadOnly=drawer.getByRole('switch',{name:'Unread only'});
  await unreadOnly.check();
  assert.equal(await drawer.getByRole('button',{name:/Weekly update/}).count(),0);
  assert.equal(await drawer.getByRole('button',{name:/Overtime approval/}).count(),1);
  await unreadOnly.uncheck();
  await all.click();
  const search=drawer.getByRole('searchbox',{name:'Search notifications'});
  await search.fill('missing notification');
  await drawer.getByRole('button',{name:'Clear filters'}).click();
  assert.equal(await search.inputValue(),'');
  await drawer.getByLabel('More notification options').click();
  const source=drawer.getByRole('combobox',{name:'Filter by application'});
  await source.selectOption('timetracker');
  assert.equal(await drawer.getByRole('button',{name:/Purchase order approved/}).isVisible(),false);
  await source.selectOption('all');
  await drawer.getByLabel('More notification options').click();
  if(process.env.CP_TOPBAR_SHOTS&&[390,1440].includes(width)){
   await drawer.screenshot({path:`${process.env.CP_TOPBAR_SHOTS}/inbox-${width}-${theme}.png`});
  }
  await drawer.getByRole('button',{name:'Mark read, Purchase order approved'}).click();
  assert.equal(await page.evaluate(()=>window.marked),'order-intake:qa');
  assert.equal(await drawer.getByRole('button',{name:'Mark read, Purchase order approved'}).count(),0);
  await page.keyboard.press('Escape');
  assert.equal(await drawer.isHidden(),true);
  assert.equal(await page.locator('[data-aps-monday-notifications]').evaluate(el=>el===document.activeElement),true);
  await page.getByRole('button',{name:/Notifications/}).click();
  await drawer.getByRole('button',{name:/Overtime approval/}).click();
  assert.equal(await page.evaluate(()=>window.opened),'timetracker:qa');
  assert.equal(await drawer.isHidden(),true);
  assert.deepEqual(errors,[]);
  console.log('CRM_NOTIFICATION_DESIGN',width,theme,JSON.stringify(geometry));
  await page.close();
 }
 console.log('PASS: notification layout, search, Unread only, source filter, keyboard tabs, read and open across eight cases');
} finally {
 await browser?.close();
 await new Promise(resolve=>server.close(resolve));
}
