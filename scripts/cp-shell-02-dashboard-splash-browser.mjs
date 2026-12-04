/**
 * CP-SHELL-02 browser acceptance:
 *  - Dashboard: the real overview()/boardCard() renderers from frontend/app.js with
 *    the real CSS bundle and shell-navigation.js; search order, app tiles, live
 *    search across apps and every board, Enter/Escape and "/" shortcut.
 *  - Splash: the real #apsyntra-init markup from index.html and
 *    initialization-core.css; logo animates, reduced motion is still.
 */
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {extname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {overviewIcon} from '../frontend/overview-visuals.js';

const repo=fileURLToPath(new URL('..',import.meta.url));
const shots=process.env.CP_SHELL_SHOTS||'';
const app=readFileSync(join(repo,'frontend/app.js'),'utf8');
const slice=(from,to)=>app.slice(app.indexOf(from),app.indexOf(to,app.indexOf(from)));
const view=slice('function overviewBoardPreview(','function boardsPage(){');
const card=slice('function boardCard(board,index){','function empty(');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const glyph=d=>'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>';
const apps=['TimeTracker','Fund Tracker','FuelTrack+','TradeLink','Paseo de Lomboy','TalkBox','Tool Traceability','Order Intake','Employee Evaluation','Task Traceability']
 .map((label,i)=>({label,href:'#/'+label.toLowerCase().replace(/[^a-z]+/g,'-'),icon:['clock','fund','fuel','trade','map','chat','tool','order','eval','task'][i]}));
const boards=['Foreign Exchange Rate (FOREX)','Employee Directory','Biometrics Time Log','Inventory Material Requests','System Validated Time Logs','TimeTracker',
 ...Array.from({length:60},(_,i)=>'Fuel request batch '+(i+1)),'Vendor onboarding','Señagan site visits']
 .map((name,i)=>({id:'b'+i,name,item_count:(i*37)%3000,updated_at:'2026-11-2'+(i%9)+'T08:00:00Z'}));
const render=new Function('state','name','e','overviewIcon','boardCard','empty','signedCrmRoleLabel','signedCrmIdentityLabel','workspaceRelationLabel',
 'TRADELINK_BOARD_ID','isStandaloneApplicationBoard','dashboardApplications','sidebarIcon','oiIcon',
 'boardCardActionState','BOARD_CARD_LIFECYCLE_ENABLED','trashBoardSelection','iconColor','publicBoardDescription','displayDate',
 card+view+'\nreturn overview();');
const dashboard=render({boards,roleVerified:false,context:{profile:{platform_role:'employee'}}},()=> 'Lucky Ampalayohan',esc,overviewIcon,undefined,
 ()=>'<div>Empty</div>',()=> 'Workspace member',()=> 'member',()=> 'Workspace member','tl',()=>false,()=>apps,
 ()=>glyph('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12h8"/>'),()=>glyph('<path d="M8 4h8v4H8zM6 6H4v14h16V6h-2"/>'),
 ()=> 'VIEW',false,new Set(),i=>['','green','orange','pink','blue','violet'][i%6],()=> 'Track your team’s work and updates.',()=> 'Nov 29, 2026');
const index=readFileSync(join(repo,'index.html'),'utf8');
const splash=index.slice(index.indexOf('<div id="apsyntra-init"'),index.indexOf('<div id="app"></div>'));
const pages={
 '/':`<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head><body><div id="app"><div class="shell"><aside class="sidebar aps-sidebar" aria-label="Workspace sidebar"></aside><main class="main"><div class="main-content">${dashboard}</div></main></div></div>
<script type="module">import '/frontend/brand-fonts.js';import {mountDashboardSearch} from '/frontend/shell-navigation.js';import {startSearchExperience} from '/frontend/search-experience.js';mountDashboardSearch(document.getElementById('app'));startSearchExperience(document.body);</script></body></html>`,
 '/splash':`<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="/frontend/initialization-core.css"></head><body>${splash}<div id="app"></div></body></html>`
};
const types={'.js':'text/javascript','.css':'text/css','.webp':'image/webp'};
const server=createServer(async(req,res)=>{const path=decodeURIComponent(req.url.split('?')[0]);
 if(pages[path]){res.setHeader('Content-Type','text/html');return res.end(pages[path]);}
 try{res.setHeader('Content-Type',types[extname(path)]||'application/octet-stream');res.end(await readFile(join(repo,path)));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:chromium.executablePath()});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/');
 const search=page.locator('#dashboard-search');
 const visibleApps=()=>page.$$eval('.dash-app',els=>els.filter(el=>el.offsetParent).map(el=>el.textContent.trim()));
 const visibleBoards=()=>page.$$eval('.dash-board-row',els=>els.filter(el=>el.offsetParent).map(el=>el.querySelector('.dash-board-name').textContent));
 // CP-SHELL-04: centred Montserrat welcome with the first name and no wave.
 const welcome=page.locator('#overview-title');
 assert.equal(await welcome.innerText(),'Welcome to APSYNTRA CRM, Lucky!');
 assert.equal(await page.locator('.overview-wave').count(),0);
 assert.equal(await welcome.evaluate(el=>getComputedStyle(el).textAlign),'center');
 assert.match(await welcome.evaluate(el=>getComputedStyle(el).fontFamily),/^Montserrat/);
 const wb=await welcome.boundingBox(),hb=await page.locator('.dash-hero').boundingBox();
 assert.ok(Math.abs((wb.x+wb.width/2)-(hb.x+hb.width/2))<=2,'welcome is horizontally centred');
 assert.match(await page.locator('.dash-search input').evaluate(el=>getComputedStyle(el).fontFamily),/^Roboto/);
 // The dashboard search keeps its own single magnifier; the generic decorator stays out.
 await page.waitForTimeout(300);
 assert.equal(await page.locator('#dashboard-search[data-aps-search-native]').count(),1);
 assert.equal(await page.locator('.dash-search :is(.aps-search-field,.aps-search-mark)').count(),0,'no second search icon');
 assert.equal(await page.locator('main .aps-search-field').count(),0,'search decorator is active but skips the dashboard field');
 // Layout: search first, then apps, then stats, then the board preview.
 const tops=await page.$$eval('.dash-search,.dash-apps,.overview-stat-grid,.overview-board-section',els=>els.map(el=>Math.round(el.getBoundingClientRect().top)));
 assert.deepEqual(tops,[...tops].sort((a,b)=>a-b));
 assert.equal((await visibleApps()).length,10);
 assert.deepEqual(await visibleBoards(),[],'board rows only appear while searching');
 assert.equal(await page.getByLabel('Search apps and boards').count(),1);
 if(shots)await page.screenshot({path:shots+'/dashboard.png',fullPage:true});
 // "/" focuses search; typing filters apps and searches every board (not only the preview).
 await page.keyboard.press('/');
 assert.equal(await page.evaluate(()=>document.activeElement?.id),'dashboard-search');
 await page.keyboard.type('time');
 assert.deepEqual(await visibleApps(),['TimeTracker']);
 assert.deepEqual(await visibleBoards(),['Biometrics Time Log','System Validated Time Logs','TimeTracker']);
 assert.equal(await page.locator('.overview-stat-grid').isVisible(),false);
 assert.equal(await page.locator('.overview-board-section').isVisible(),false);
 assert.match(await page.locator('[data-dashboard-status]').innerText(),/1 app and 3 boards match “time”/);
 if(shots)await page.screenshot({path:shots+'/dashboard-search.png'});
 await search.fill('senagan');
 assert.deepEqual(await visibleBoards(),['Señagan site visits'],'accent-insensitive');
 assert.equal(await page.locator('.dash-apps [data-dashboard-none]').isVisible(),true);
 await search.fill('fuel');
 assert.deepEqual(await visibleApps(),['FuelTrack+']);
 assert.equal((await visibleBoards()).length,40,'board results are capped');
 assert.match(await page.locator('[data-dashboard-status]').innerText(),/60 boards match .* showing the first 40 boards/);
 await search.press('Escape');
 assert.equal(await search.inputValue(),'');
 assert.equal(await page.locator('.overview-board-section').isVisible(),true);
 await search.fill('trade');await search.press('Enter');
 assert.equal(await page.evaluate(()=>location.hash),'#/tradelink');
 // A re-render keeps the query.
 await page.evaluate(()=>{const host=document.querySelector('.main-content');host.innerHTML=host.innerHTML;});
 await page.waitForFunction(()=>document.querySelector('#dashboard-search')?.value==='trade');
 assert.deepEqual(await visibleApps(),['TradeLink']);
 await page.setViewportSize({width:390,height:844});
 await search.fill('');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no horizontal overflow on phones');
 if(shots)await page.screenshot({path:shots+'/dashboard-mobile.png',fullPage:true});
 // Splash: logo, wordmark and phase text; the logo animates; reduced motion is still.
 await page.setViewportSize({width:1440,height:900});
 await page.goto(origin+'/splash');
 await page.waitForFunction(()=>document.querySelector('.aps-init-logo')?.complete);
 assert.equal(await page.locator('.aps-init-logo').evaluate(img=>img.naturalWidth>0),true);
 assert.match(await page.locator('#apsyntra-init').innerText(),/APSYNTRA CRM[\s\S]*Preparing frontend/);
 const animated=await page.evaluate(()=>document.getAnimations().map(a=>a.animationName));
 for(const name of ['aps-logo-in','aps-ring-spin','aps-logo-shine'])assert.ok(animated.includes(name),'missing animation '+name);
 await page.waitForTimeout(900);
 if(shots)await page.screenshot({path:shots+'/splash.png'});
 const reduced=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 await reduced.goto(origin+'/splash');
 assert.deepEqual(await reduced.evaluate(()=>document.getAnimations().map(a=>a.animationName)),[]);
 await reduced.close();
 assert.deepEqual(errors,[]);
 console.log('PASS: centred Montserrat welcome (no wave), single-icon dashboard search, search-first layout, app tiles, live app+board search (accent-insensitive, capped, Enter, Escape, "/", survives re-render), mobile fit; logo splash animation and reduced motion');
}finally{
 try{await browser?.close();}finally{await new Promise(r=>server.close(r));}
}
