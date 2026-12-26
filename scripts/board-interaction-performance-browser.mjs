/** Populated Board interaction acceptance; synthetic data, actual production
 * entry/controller, React editor, and shared presentation modules. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {root,fixture,html} from './board-team-updates-browser.mjs';

const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined});
const percentile=(samples,p)=>[...samples].sort((a,b)=>a-b)[Math.floor((samples.length-1)*p)];
const styles='<link rel="stylesheet" href="/frontend/board/presentation/essential-columns.css"><link rel="stylesheet" href="/frontend/board/presentation/essential-monday.css">';
async function verifyMarkers(page){
 return page.evaluate(async()=>{
  const host=document.getElementById('app'),body=document.body,html=document.documentElement;
  const pairs=[
   [body,'data-aps-style-frt-detail','body:has(#app .frt-reference-detail)'],
   [body,'data-aps-style-fueltrans','body:has(#fueltrans-native-host)'],
   [html,'data-aps-style-tt-log','html:has(#app .tt-log[data-tt-log-reference])'],
   [body,'data-aps-style-board-reference','body:has(#app#app .aps-board-reference-design)'],
   [body,'data-aps-style-oi-editor','body:has(> .modal-backdrop[data-oi-editor])'],
   [body,'data-aps-style-board-activity','body:has(> .mb-activity-backdrop)'],
   [body,'data-aps-style-board-column-picker','body:has(>.mb101-backdrop)'],
   [body,'data-aps-style-board-row-menu','body:has(>.mb129-backdrop)'],
   [body,'data-aps-style-board-updates-side','body:has(> .board-updates-backdrop:not(.bu-expanded))']
  ];
  let checks=0;
  const verify=async()=>{await new Promise(r=>requestAnimationFrame(r));for(const [node,marker,selector] of pairs){if(node.hasAttribute(marker)!==node.matches(selector))throw Error('Presentation marker mismatch: '+marker);checks++;}};
  await verify();
  const appMarker=document.createElement('section');appMarker.innerHTML='<div class="frt-reference-detail"></div><div id="fueltrans-native-host"></div><div class="tt-log" data-tt-log-reference></div><div class="aps-board-reference-design"></div>';host.append(appMarker);await verify();
  appMarker.querySelector('.tt-log').removeAttribute('data-tt-log-reference');appMarker.querySelector('.aps-board-reference-design').className='';await verify();
  appMarker.remove();await verify();
  for(const className of ['modal-backdrop','mb-activity-backdrop','mb101-backdrop','mb129-backdrop','board-updates-backdrop']){
   const overlay=document.createElement('div');overlay.className=className;if(className==='modal-backdrop')overlay.setAttribute('data-oi-editor','');body.append(overlay);await verify();
   overlay.classList.add('bu-expanded');overlay.removeAttribute('data-oi-editor');await verify();
   overlay.remove();await verify();
  }
  return checks;
 });
}

try{
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:800}});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.route(root+'/**',async route=>{
   const path=new URL(route.request().url()).pathname;
   if(path==='/')return route.fulfill({contentType:'text/html',body:html.replace('</head>',styles+'</head>')});
   if(path==='/frontend/updates-fixture.js')return route.fulfill({contentType:'text/javascript',body:fixture});
   if(path==='/frontend/config.js')return route.fulfill({contentType:'text/javascript',body:'export const SUPABASE_URL='+JSON.stringify(root)+';export const SUPABASE_PUBLISHABLE_KEY="fixture";export const APP_NAME="APSYNTRA CRM";'});
   if(!path.startsWith('/frontend/')||path.includes('..'))return route.abort();
   const bytes=await readFile(path.slice(1)).catch(()=>null);
   return bytes?route.fulfill({contentType:path.endsWith('.css')?'text/css':path.endsWith('.js')?'text/javascript':'application/octet-stream',body:bytes}):route.fulfill({status:404});
  });
  await page.goto(root+'/');await page.waitForFunction(()=>window.fixture);
  await page.evaluate(async theme=>{document.documentElement.dataset.apsMondayTheme=theme;window.fixture.seedPerformance(50,8);await window.fixture.setupPerformance(250);},theme);
  const markers=await verifyMarkers(page);
  // Unrelated app DOM edits no longer rescan the catalog. Relevant sidebar
  // changes still mount correctly (covered by the existing navigation suite).
  const sidebarScans=await page.evaluate(async()=>{
   const nav=document.querySelector('.sidebar-recent-list'),query=nav.querySelectorAll.bind(nav);let calls=0;
   nav.querySelectorAll=selector=>{if(selector==='a.sidebar-recent-link')calls++;return query(selector);};
   const other=document.createElement('div');document.getElementById('app').append(other);
   for(let i=0;i<12;i++){other.textContent='Synthetic form edit '+i;await Promise.resolve();}
   await new Promise(r=>requestAnimationFrame(r));other.remove();await Promise.resolve();nav.querySelectorAll=query;return calls;
  });
  assert.equal(sidebarScans,0);
  await page.getByRole('button',{name:'Open Original item updates'}).click();
  const drawer=page.getByRole('dialog');await drawer.locator('.bu-card').first().waitFor();
  assert.equal(await drawer.locator('.bu-card').count(),50);
  assert.equal(await page.evaluate(()=>document.body.hasAttribute('data-aps-style-board-updates-side')),true);
  await drawer.getByRole('textbox',{name:'Write an update'}).click();
  const editor=drawer.getByRole('textbox',{name:'Write a formatted update'});await editor.waitFor();await editor.focus();
  await page.waitForTimeout(350);
  await page.evaluate(()=>{
   window.keySamples=[];window.historyEncodes=0;
   const encode=TextEncoder.prototype.encode;TextEncoder.prototype.encode=function(value){if(String(value).includes('Historical performance fixture'))window.historyEncodes++;return encode.call(this,value);};
   document.addEventListener('keydown',event=>{if(event.target.closest('.tiptap')){const start=performance.now();requestAnimationFrame(()=>requestAnimationFrame(()=>window.keySamples.push(performance.now()-start)));}},{capture:true});
  });
  const cdp=await page.context().newCDPSession(page);await cdp.send('Performance.enable');
  const before=(await cdp.send('Performance.getMetrics')).metrics;
  for(let i=0;i<24;i++){
   await page.keyboard.press('a');
   await page.evaluate(n=>new Promise(resolve=>{const check=()=>window.keySamples.length>=n?resolve():requestAnimationFrame(check);check();}),i+1);
  }
  const after=(await cdp.send('Performance.getMetrics')).metrics;
  const metric=name=>after.find(x=>x.name===name).value-before.find(x=>x.name===name).value;
  const result=await page.evaluate(()=>({samples:window.keySamples,historyEncodes:window.historyEncodes,typed:document.querySelector('.tiptap').textContent,counts:window.fixture.counts(),dom:document.querySelectorAll('*').length}));
  assert.equal(result.typed,'a'.repeat(24));assert.equal(result.historyEncodes,0,'Typing must not revalidate unchanged rich history cards.');
  assert.equal(result.counts.writes,0);assert.equal(await drawer.locator('.bu-card').count(),50);assert.deepEqual(errors,[]);
  const p95=percentile(result.samples,.95),styleMs=metric('RecalcStyleDuration')*1000;
  assert.ok(styleMs<250,'Six hundred thousand selector checks must not recur: '+styleMs+'ms style work for 24 keys');
  assert.ok(p95<100,'Populated Board input-to-paint p95 '+p95+'ms');
  console.log('BOARD_INTERACTION_PERFORMANCE_PASS '+JSON.stringify({width,theme,rows:250,history:50,sidebar:316,markers,sidebarScans,historyEncodes:result.historyEncodes,activationMs:await page.evaluate(()=>window.activationMs),p50:percentile(result.samples,.5),p95,styleMs,layoutMs:metric('LayoutDuration')*1000,dom:result.dom}));
  await drawer.getByRole('button',{name:'Close item updates'}).click();
  await page.waitForFunction(()=>!document.body.hasAttribute('data-aps-style-board-updates-side'));
  await page.close();
 }
}finally{await browser.close();}
