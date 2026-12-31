/** Exercise the actual sidebar chrome under the production CSP without a signed-data fixture. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';

const root=resolve('.');
const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
 '<link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"><div id="app"><div class="shell">'+
 '<aside data-admin-rail class="sidebar aps-sidebar" data-app-order-scope="fixture" data-app-order="[]" data-app-order-editable="false">'+
 '<div class="sidebar-brand-wrap"><a class="brand" href="#/overview"><span class="brand-mark" aria-hidden="true">A</span><span class="brand-text">APSYNTRA CRM</span></a><span class="sidebar-brand-subtitle" aria-hidden="true">Workspace operations</span></div><div class="sidebar-nav-scroll" id="sidebar-navigation-content"><nav class="nav-list" aria-label="Primary">'+
 '<div class="side-section sidebar-nav-section" data-app-heading>Applications</div><span id="fixture-insert"></span></nav></div></aside>'+
 '<main class="main"><header class="topbar"><div class="breadcrumb">Workspace</div></header><div class="main-content"><p>Content stays in its own track.</p></div></main></div></div>'+
 '<script type="module" src="/test-controls.js"></script>';
const fixture=`
 import {sidebarGroupForApplication,renderSidebarPilotGroup} from '/frontend/app-sidebar-pilot.js';
 import {sidebarIcon} from '/frontend/sidebar-visuals.js';
 import {mountSidebarTools} from '/frontend/shell-navigation.js';
 import {createSidebarResize} from '/frontend/sidebar-resize.js';
 import {renderWorkspaceSwitcher} from '/frontend/workspace-ui.js';
 import {startPageMarks,syncPageMarks} from '/frontend/page-marks.js';
 const host=document.querySelector('#app'),shell=host.querySelector('.shell');startPageMarks(host);
 const rail=shell.querySelector('.aps-sidebar'),sizing=createSidebarResize(host);
 rail.querySelector('.sidebar-brand-wrap').insertAdjacentHTML('afterend',renderWorkspaceSwitcher({id:'11111111-1111-4111-8111-111111111111',name:'Production Operations and Logistics'}));
 const keys=['order-intake','time-tracker','fund-tracker','fueltrack','tradelink','employee-evaluation','material-sourcing','daily-department-activity','intracom','inventory','project-leads'];
 const label=key=>key==='order-intake'?'Order Intake':key==='intracom'?'IntraCom Portal':key;
 function app(key,ready){
  const name=label(key),parent='<a data-global-search-application class="nav-link" href="#/'+key+'" title="'+name+'"><span class="nav-ico">'+sidebarIcon('clipboard-list')+'</span><span class="nav-label">'+name+'</span></a>';
  const group=sidebarGroupForApplication(key,ready?{selected:null,items:[{id:'first',label:'First section',href:'#/'+key+'/first'}]}:null);
  return group?renderSidebarPilotGroup({key,label:name,parent,group,active:key==='order-intake',escape:String,chevron:sidebarIcon('chevron')}):parent;
 }
 document.querySelector('#fixture-insert').insertAdjacentHTML('afterend',keys.map(key=>app(key,key==='order-intake')).join('')+app('plain-app'));
 document.querySelector('#fixture-insert').remove();
 const sync=()=>{sizing.sync(shell,window.actor||'fixture-one');host.dispatchEvent(new CustomEvent('aps:sidebar-layout'));};
 host.addEventListener('aps:sidebar-expand',()=>{
  if(innerWidth<=810)shell.classList.add('sidebar-mobile-open');
  else shell.classList.remove('sidebar-user-collapsed');
  sync();
 });
 addEventListener('resize',sync);
 mountSidebarTools(host);
 window.fixture={
  sync,
  markSettings:()=>{shell.querySelector('.main').classList.toggle('aps-settings-shell');syncPageMarks(host);sync();},
  compact:()=>{if(innerWidth>810)shell.classList.add('sidebar-user-collapsed');shell.classList.remove('sidebar-mobile-open');sync();},
  gate:(key)=>{rail.querySelector('[data-sidebar-app-group="'+key+'"]').outerHTML=app(key,true);},
  size:()=>({rail:Math.round(rail.getBoundingClientRect().width),main:Math.round(shell.querySelector('.main').getBoundingClientRect().left),
   edge:Math.round(rail.getBoundingClientRect().right),scroll:document.documentElement.scrollWidth})
 };
 sync();
 `;
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/'){res.setHeader('content-type','text/html');res.setHeader('content-security-policy',"default-src 'self'; style-src 'self'; style-src-attr 'none'");res.end(html);return;}
 if(path==='/test-controls.js'){res.setHeader('content-type','text/javascript');res.end(fixture);return;}
 try{
  const target=resolve(root,'.'+path);
  if(!target.startsWith(root+sep))throw Error('invalid path');
  res.setHeader('content-type',extname(path)==='.css'?'text/css':'text/javascript');res.end(await readFile(target));
 }catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));

let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 page.setDefaultTimeout(12000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&/Content Security Policy|style-src/i.test(m.text()))errors.push(m.text());});
 await page.goto('http://127.0.0.1:'+server.address().port);
 const byKey=(key)=>page.locator('[data-sidebar-app-toggle="'+key+'"]');
 const handle=page.getByRole('separator',{name:'Sidebar width'});
 const size=()=>page.evaluate(()=>window.fixture.size());
 const width=async value=>{
  await page.waitForFunction(n=>window.fixture.size().rail===n,value);
  const box=await size();
  assert.equal(box.edge,box.main,'The main track starts exactly at the sidebar edge.');
  const grip=await handle.boundingBox();
  assert.ok(grip&&Math.abs(grip.x+grip.width/2-box.edge)<=1,'The grip stays on the sidebar edge.');
  assert.equal(await handle.getAttribute('aria-valuenow'),String(value));
  assert.ok(box.scroll<=page.viewportSize().width,'No horizontal document overflow.');
 };
 async function chevrons(){
  const read=()=>page.locator('[data-sidebar-app-toggle]').evaluateAll(items=>items.map(el=>{
   const svg=el.querySelector('svg'),icon=getComputedStyle(svg),box=svg.getBoundingClientRect();
   const rail=el.closest('aside').getBoundingClientRect();
   return {key:el.dataset.sidebarAppToggle,width:box.width,left:box.left,right:box.right,railLeft:rail.left,railRight:rail.right,
    opacity:getComputedStyle(el).opacity,visibility:icon.visibility,display:icon.display};
  }));
  const visible=x=>x.width>=12&&x.left>=x.railLeft-1&&x.right<=x.railRight+1&&x.visibility==='visible'&&x.opacity==='1'&&x.display!=='none';
  let rows=await read();
  // Some browser builds settle desktop scrollbar geometry after the first paint.
  for(let count=0;count<15&&!(rows.length===11&&rows.every(visible));count++){
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)));
   rows=await read();
  }
  // FuelTrans keeps its own sidebar and has no CRM disclosure (CP-FT-LAYOUT-39).
  assert.equal(rows.length,11);
  assert.ok(rows.every(visible),JSON.stringify(rows.filter(x=>!visible(x))));
  assert.equal(await page.getByRole('link',{name:'plain-app',exact:true}).count(),1);
 }
 async function palette(width){
  for(const theme of ['light','dark']){
   await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   const workspace=page.getByRole('button',{name:'Workspace: Production Operations and Logistics. Choose a workspace',exact:true});
   assert.equal(await workspace.count(),1);
   assert.ok(await workspace.isVisible(),'workspace switcher remains visible');
   const searchToggle=page.getByRole('button',{name:'Search in workspace',exact:true});
   const searchInput=page.getByRole('searchbox',{name:'Search apps and boards'});
   assert.equal(await searchToggle.getAttribute('aria-expanded'),'false');
   assert.equal(await searchInput.isVisible(),false);
   await searchToggle.click();
   assert.equal(await searchToggle.getAttribute('aria-expanded'),'true');
   assert.ok(await searchInput.isVisible(),'workspace search expands from the header');
   const nav=await page.locator('.aps-sidebar').evaluate(rail=>{
    const style=el=>getComputedStyle(el);
    const workspace=rail.querySelector('.ws-m-trigger');
    const current=rail.querySelector('.aps-sidebar-app-group.is-current-app .aps-sidebar-app-row');
    return {
     background:style(rail).backgroundColor, pattern:style(rail).backgroundImage,
     workspace:style(workspace).backgroundColor, selectorHeight:workspace.getBoundingClientRect().height,
     selected:style(current).backgroundColor, chrome:style(rail.querySelector('.sidebar-brand-wrap')).backgroundColor,
     rowHeight:rail.querySelector('.nav-link').getBoundingClientRect().height,
     search:style(rail.querySelector('.aps-board-search-field')).backgroundColor,
     overflow:document.documentElement.scrollWidth>innerWidth,
    };
   });
   const surface=theme==='light'?'rgb(255, 255, 255)':'rgb(32, 32, 32)';
   assert.equal(nav.background,surface,'sidebar uses an achromatic surface');
   assert.equal(nav.pattern,'none','sidebar has no colored gradient');
   assert.equal(nav.workspace,'rgba(0, 0, 0, 0)','workspace button is transparent over the neutral sidebar surface');
   assert.equal(nav.search,theme==='light'?'rgb(244, 244, 244)':'rgb(44, 44, 44)','search has a neutral fill');
   assert.equal(nav.chrome,'rgba(0, 0, 0, 0)','header is visually part of the sidebar');
   const channels=nav.selected.match(/[0-9]+/g)||[];
   assert.ok(channels.length===3&&channels.every(channel=>channel===channels[0]),'selection has a grayscale fill');
   assert.ok(nav.rowHeight>=(width<=810?44:32),'navigation targets suit the input size');
   assert.ok(nav.selectorHeight>=(width<=810?44:32),'workspace selector remains easy to activate');
   assert.equal(nav.overflow,false);
   await searchToggle.click();
   assert.equal(await searchToggle.getAttribute('aria-expanded'),'false');
   assert.equal(await searchInput.isVisible(),false);
   console.log('CRM_SIDEBAR_PALETTE',width,theme,JSON.stringify(nav));
  }
  await page.evaluate(()=>delete document.documentElement.dataset.apsMondayTheme);
 }
 await handle.waitFor();
 await palette(1440);
 // The grip occupies an explicit grid cell even before a width is set.
 // Assert the original navigation and main pane remain in row one.
 const defaults=await size();
 assert.equal(defaults.rail,280);
 await width(280);
 const unchangedGeometry=await page.evaluate(()=>{
  const rail=document.querySelector('.aps-sidebar'),original=rail.getBoundingClientRect;let calls=0;
  rail.getBoundingClientRect=function(...args){calls++;return original.apply(this,args);};
  try{for(let i=0;i<20;i++)window.fixture.sync();return calls;}
  finally{rail.getBoundingClientRect=original;}
 });
 assert.equal(unchangedGeometry,0,'Unchanged sidebar sync must not repeatedly measure the rail');
 await chevrons();
 await byKey('order-intake').click();
 assert.equal(await byKey('order-intake').getAttribute('aria-expanded'),'false');
 await byKey('order-intake').click();
 assert.equal(await byKey('order-intake').getAttribute('aria-expanded'),'true');
 await byKey('intracom').click();
 await page.waitForURL(url=>url.hash==='#/intracom');
 assert.equal(await byKey('intracom').getAttribute('aria-expanded'),'false');
 await page.evaluate(()=>window.fixture.gate('intracom'));
 await byKey('intracom').click();
 assert.equal(await byKey('intracom').getAttribute('aria-expanded'),'true');
 const initial=await size();
 const grip=await handle.boundingBox();
 assert.ok(grip);
 await page.mouse.move(grip.x+grip.width/2,grip.y+grip.height/2);
 await page.mouse.down();
 await page.mouse.move(grip.x+grip.width/2+40,grip.y+grip.height/2,{steps:8});
 await width(Math.min(380,initial.rail+40));
 await page.mouse.up();
 await handle.press('Home');await width(220);
 await handle.press('End');await width(380);
 await handle.press('ArrowLeft');await width(372);
 await handle.press('Shift+ArrowLeft');await width(340);
 await page.reload();await width(340);
 await page.evaluate(()=>window.fixture.markSettings());await width(340);
 await handle.dblclick();await width(228);
 await handle.press('End');await width(380);
 for(let i=0;i<5;i++)await handle.press('ArrowLeft');
 await width(340);
 await page.setViewportSize({width:1024,height:830});await width(340);
 await handle.press('End');await width(348);
 await page.setViewportSize({width:820,height:830});await width(280);
 await chevrons();
 await page.setViewportSize({width:1440,height:900});await width(348);
 const normal=await handle.boundingBox();
 await page.mouse.move(normal.x+normal.width/2,normal.y+normal.height/2);await page.mouse.down();
 await page.mouse.move(normal.x+normal.width/2-60,normal.y+normal.height/2,{steps:7});
 await width(288);await handle.press('Escape');await page.mouse.up();await width(348);
 await page.evaluate(()=>window.fixture.compact());
 await handle.waitFor({state:'hidden'});
 await chevrons();
 await byKey('order-intake').click();
 await handle.waitFor();await width(348);
 assert.equal(await byKey('order-intake').getAttribute('aria-expanded'),'true');
 for(const w of [768,390]){
  await page.setViewportSize({width:w,height:830});
  await page.evaluate(()=>window.fixture.compact());
  await handle.waitFor({state:'hidden'});await chevrons();
  await byKey('order-intake').click();
  await page.waitForFunction(()=>document.querySelector('.shell').classList.contains('sidebar-mobile-open'));
  await chevrons();
  assert.equal(await byKey('order-intake').getAttribute('aria-expanded'),'true');
  await palette(w);
 }
 await page.setViewportSize({width:1440,height:900});await width(348);
 await page.evaluate(()=>document.documentElement.setAttribute('data-aps-monday-theme','dark'));await chevrons();
 await handle.dblclick();
 assert.equal(await page.evaluate(()=>localStorage.getItem('aps.crm.sidebar-width.v1:fixture-one')),null);
 await width(228);
 await page.evaluate(()=>window.fixture.markSettings());await width(280);
 await handle.press('End');await width(380);
 await page.evaluate(()=>{window.actor='fixture-two';window.fixture.sync();});
 assert.notEqual((await size()).rail,380,'A second signed account keeps its own preference.');
 assert.deepEqual(errors,[]);
 console.log('CRM_SIDEBAR_CONTROLS_PASS: 11 persistent disclosures; drag, cancellation, bounded keyboard sizing, reload, settings, account isolation, compact and mobile, light and dark');
}finally{await browser?.close();server.close();}
