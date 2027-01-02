/**
 * CP-SHELL-02 browser acceptance:
 *  - Dashboard: the real overview()/boardCard() renderers from frontend/app.js with
 *    the real CSS bundle and shell-navigation.js; search order, app tiles (CP-DASH-APPS-01),
 *    live search across apps and every board, Enter/Escape and "/" shortcut.
 *  - Splash: the real #apsyntra-init markup from index.html and
 *    initialization-core.css; the one-line A animates, reduced motion is still.
 */
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {extname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {overviewIcon} from '../frontend/overview-visuals.js';
import {boardIcon} from '../frontend/board-icons.js';
import {renderWorkspaceSwitcher} from '../frontend/workspace-ui.js';
import {sidebarPilotGroups} from '../frontend/app-sidebar-pilot.js';
import {orderApplications} from '../frontend/shell-navigation.js';
import {buildContentView,readOpenFolders} from '../frontend/sidebar-content-tree.js';
import {renderContentSection,foldersForCurrent} from '../frontend/sidebar-content-ui.js';

const repo=fileURLToPath(new URL('..',import.meta.url));
const shots=process.env.CP_SHELL_SHOTS||'';
const app=readFileSync(join(repo,'frontend/app.js'),'utf8');
const slice=(from,to)=>app.slice(app.indexOf(from),app.indexOf(to,app.indexOf(from)));
const view=slice('function overviewBoardPreview(','function boardsPage(){');
const card=slice('function boardCard(board,index,catalog){','function empty(');
const boardResultsStart=app.indexOf('function dashboardBoardResults(');
const boardResultsEnd=app.indexOf('\nfunction ',boardResultsStart+1);
const boardResults=app.slice(boardResultsStart,boardResultsEnd);
const sidebarStart=app.indexOf('function sidebar(){');
const sidebarEnd=app.indexOf('// One permission-checked application list',sidebarStart);
const sidebarSource=app.slice(sidebarStart,sidebarEnd);
const workspaceDirectorySource=slice('function currentWorkspaceDirectory(){','let workspaceDirectoryReadGeneration=');
const glyph=d=>'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>';
const apps=['TimeTracker','Fund Tracker','FuelTrack+','TradeLink','Paseo de Lomboy','TalkBox','Tool Traceability','Order Intake','Employee Evaluation','Task Traceability']
 .map((label,i)=>({label,href:'#/'+label.toLowerCase().replace(/[^a-z]+/g,'-'),icon:['clock','fund','fuel','trade','map','chat','tool','order','eval','task'][i]}));
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const boards=['Foreign Exchange Rate (FOREX)','Employee Directory','Biometrics Time Log','Inventory Material Requests','System Validated Time Logs','TimeTracker',
 ...Array.from({length:60},(_,i)=>'Fuel request batch '+(i+1)),'Vendor onboarding','Señagan site visits']
 .map((name,i)=>({id:'b'+i,name,item_count:(i*37)%3000,updated_at:'2026-11-2'+(i%9)+'T08:00:00Z'}));
const starMarkup=(href,label,name='')=>'<button type="button" class="aps-star'+(name?' '+name:'')+'" data-favorite-href="'+href+'" aria-pressed="false" aria-label="Add '+label+' to favorites"><svg viewBox="0 0 24 24" aria-hidden="true"></svg></button>';
const renderCard=new Function('boardCardActionState','BOARD_CARD_LIFECYCLE_ENABLED',
 'e','iconColor','publicBoardDescription','displayDate','state','trashBoardSelection','boardIcon','favoriteButton',
 card+';return boardCard;')(
 ()=> 'VIEW',false,esc,i=>['','green','orange','pink','blue','violet'][i%6],
 board=>board.description||'Track your team’s work and updates.',()=> 'Nov 29, 2026',
 {showTrash:false,boardLifecycleBusy:false},new Set(),boardIcon,starMarkup);
const catalogueCards=boards.slice(0,8).map(renderCard).join('');
const boardResultsMarkup=new Function('boards','e','boardIcon','overviewIcon',boardResults+';return dashboardBoardResults(boards);')(boards,esc,boardIcon,overviewIcon);
const sidebarMarkup=new Function('state','showEngineeringDiagnostics','location','isStandaloneApplicationBoard',
 'currentSidebarNavigation','navigationApplications','sidebarNav','renderWorkspaceSwitcher',
 'workspaceRelationLabel','workspaceName','appOrderScope','e','sidebarIcon','boardIcon',
 'appSidebarPilotNavigation','orderApplications','buildContentView','readOpenFolders','renderContentSection','foldersForCurrent','favoriteSidebarMarkup','favoriteButton',
 workspaceDirectorySource+'\n'+sidebarSource+';return sidebar();')(
 {boards:boards.slice(0,8),boardCatalogError:false,appOrder:null,context:{workspace_id:'11111111-1111-4111-8111-111111111111',user_id:'22222222-2222-4222-8222-222222222222'},workspaceDirectory:null},
 ()=>false,{search:''},()=>false,()=>null,()=>[] ,()=>'',renderWorkspaceSwitcher,()=>'',()=> 'Fixture workspace',()=> 'fixture-workspace',esc,()=>'',boardIcon,()=>sidebarPilotGroups(),orderApplications,buildContentView,scope=>readOpenFolders(scope,null),renderContentSection,foldersForCurrent,()=>'',starMarkup);
const render=new Function('state','name','e','overviewIcon','boardCard','empty','signedCrmRoleLabel','signedCrmIdentityLabel','workspaceRelationLabel',
 'TRADELINK_BOARD_ID','isStandaloneApplicationBoard',
 'boardCardActionState','BOARD_CARD_LIFECYCLE_ENABLED','trashBoardSelection','iconColor','publicBoardDescription','displayDate','boardIcon',
 'dashboardApplications','sidebarIcon','oiIcon','favorites','favoriteRef','navigationApplications','contentBoards',
 card+view+'\nreturn overview();');
const dashboard=render({boards,roleVerified:true,context:{profile:{platform_role:'admin_general_manager'}}},()=> 'Lucky Ampalayohan',esc,overviewIcon,undefined,
 ()=>'<div>Empty</div>',()=> 'Workspace member',()=> 'member',()=> 'Workspace member','tl',()=>false,board=>board.id==='b0'?'MANAGE':'VIEW',true,new Set(),i=>['','green','orange','pink','blue','violet'][i%6],()=> 'Track your team’s work and updates.',()=> 'Nov 29, 2026',boardIcon,
 ()=>apps,()=>glyph('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12h8"/>'),()=>glyph('<path d="M8 4h8v4H8zM6 6H4v14h16V6h-2"/>'),
 {has:()=>false,list:()=>[]},href=>href,()=>[],()=>[]);
const index=readFileSync(join(repo,'index.html'),'utf8');
const splash=index.slice(index.indexOf('<div id="apsyntra-init"'),index.indexOf('<div id="app"></div>'));
const pages={
 '/':`<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head><body><div id="app"><div class="shell"><aside class="sidebar aps-sidebar" aria-label="Workspace sidebar"></aside><main class="main aps-overview-shell"><div class="main-content">${dashboard}</div></main></div></div>
<script type="module">import '/frontend/brand-fonts.js';import {mountDashboardSearch} from '/frontend/shell-navigation.js';import {startSearchExperience} from '/frontend/search-experience.js';mountDashboardSearch(document.getElementById('app'));startSearchExperience(document.body);</script></body></html>`,
 '/board-icons':`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head><body><div id="app"><div class="shell">${sidebarMarkup}<main class="main aps-overview-shell"><div class="main-content"><div class="aps-overview"><div class="card-grid overview-board-grid">${catalogueCards}</div>${boardResultsMarkup}</div></div></main></div><div class="main aps-boards-shell"><div class="main-content"><div class="aps-boards"><div class="card-grid boards-catalog-grid">${catalogueCards}</div></div></div></div></div><script>document.querySelectorAll('[data-dashboard-section="boards"],.dash-board-row').forEach(el=>el.removeAttribute('hidden'));</script></body></html>`,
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
 browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:process.env.CHROME_BIN||chromium.executablePath()});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/');
 const overviewMotion=await page.locator('.aps-overview').evaluate(overview=>({
 hero:overview.querySelector('.overview-hero-art')?getComputedStyle(overview.querySelector('.overview-hero-art')).animationName:'missing',
 sections:Array.from(overview.querySelectorAll('.overview-entrance')).map(el=>getComputedStyle(el).animationName)
}));
assert.notEqual(overviewMotion.hero,'missing','Overview hero artwork is present');
assert.equal(overviewMotion.hero,'none','Overview hero artwork does not replay an entrance animation on refresh');
assert.ok(overviewMotion.sections.every(name=>name==='none'),'Overview sections render in a stable frame without staggered entrance animations');
 const search=page.locator('#dashboard-search');
 const visibleApps=()=>page.$$eval('.dash-app',els=>els.filter(el=>el.offsetParent).map(el=>el.textContent.trim()));
 const visibleBoards=()=>page.$$eval('.dash-board-row',els=>els.filter(el=>el.offsetParent).map(el=>el.querySelector('.dash-board-name').textContent));
 // The left-aligned welcome stays personal and uses the CRM brand typeface.
 const welcome=page.locator('#overview-title');
 assert.equal(await welcome.innerText(),'Welcome to APSYNTRA CRM, Lucky!');
 assert.equal(await page.locator('.overview-wave').count(),0);
 assert.equal(await welcome.evaluate(el=>getComputedStyle(el).textAlign),'start');
 assert.match(await welcome.evaluate(el=>getComputedStyle(el).fontFamily),/^Poppins/);
 const wb=await welcome.boundingBox(),hb=await page.locator('.dash-hero').boundingBox();
 assert.ok(wb.x-hb.x>=16 && wb.x-hb.x<=55,'welcome aligns with the launch controls');
 assert.match(await page.locator('.dash-search input').evaluate(el=>getComputedStyle(el).fontFamily),/^Figtree/);
 // The dashboard search keeps its own single magnifier; the generic decorator stays out.
 await page.waitForTimeout(300);
 assert.equal(await page.locator('#dashboard-search[data-aps-search-native]').count(),1);
 assert.equal(await page.locator('.dash-search :is(.aps-search-field,.aps-search-mark)').count(),0,'no second search icon');
 assert.equal(await page.locator('main .aps-search-field').count(),0,'search decorator is active but skips the dashboard field');
 // Search lives in the header, and the desktop has distinct app and board panels.
 const panels=await page.locator('.overview-directory').evaluate(directory=>{
  const apps=directory.querySelector('.dash-apps').getBoundingClientRect();
  const boards=directory.querySelector('.overview-board-section').getBoundingClientRect();
  return {appTop:apps.top,boardTop:boards.top,appRight:apps.right,boardLeft:boards.left};
 });
 assert.ok(Math.abs(panels.appTop-panels.boardTop)<2 && panels.boardLeft>panels.appRight);
 assert.equal(await page.locator('.dash-hero .dash-search').count(),1);
 assert.deepEqual(await visibleApps(),apps.map(app=>app.label),'every permitted app, in sidebar order');
 assert.deepEqual(await visibleBoards(),[],'board rows only appear while searching');
 assert.equal(await page.getByLabel('Search apps and boards').count(),1);
 const firstBoard=page.locator('.overview-board-grid .board-card').first();
 // Inspect the existing management route without making a board mutation.
 await firstBoard.locator('summary').focus();
 await page.keyboard.press('Enter');
 assert.equal(await firstBoard.getByRole('button',{name:'Edit board',exact:true}).isVisible(),true);
 await page.keyboard.press('Enter');
 assert.equal(await firstBoard.getByRole('button',{name:'Edit board',exact:true}).isVisible(),false);

 if(shots)await page.screenshot({path:shots+'/dashboard.png',fullPage:true});
 const listButton=page.getByRole('button',{name:'List',exact:true});
 await listButton.focus();
 await page.keyboard.press('Space');
 assert.equal(await listButton.getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('.dash-app-grid').evaluate(grid=>getComputedStyle(grid).gridTemplateColumns.split(' ').length),1);
 assert.deepEqual(await visibleApps(),apps.map(app=>app.label));
 await search.focus();
 await search.blur();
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
 assert.deepEqual(await visibleApps(),[]);
 assert.equal(await page.locator('.dash-apps [data-dashboard-none]').isVisible(),true,'"No applications match." shows');
 assert.equal(await page.locator('[data-dashboard-section="boards"] [data-dashboard-none]').isVisible(),false);
 await search.fill('fuel');
 assert.deepEqual(await visibleApps(),['FuelTrack+']);
 assert.equal((await visibleBoards()).length,40,'board results are capped');
 assert.match(await page.locator('[data-dashboard-status]').innerText(),/60 boards match .* showing the first 40 boards/);
 await search.press('Escape');
 assert.equal(await search.inputValue(),'');
 assert.equal((await visibleApps()).length,apps.length,'Escape restores every app');
 assert.equal(await page.locator('.overview-board-section').isVisible(),true);
 await search.fill('trade');await search.press('Enter');
 assert.equal(await page.evaluate(()=>location.hash),'#/tradelink','Enter opens the first matching app');
 await search.fill('vendor');await search.press('Enter');
 assert.equal(await page.evaluate(()=>location.hash),'#/boards/b66');
 // A re-render keeps the board query and its matching board result.
 await page.evaluate(()=>{const host=document.querySelector('.main-content');host.innerHTML=host.innerHTML;});
 await page.waitForFunction(()=>document.querySelector('#dashboard-search')?.value==='vendor');
 assert.deepEqual(await visibleBoards(),['Vendor onboarding']);
 assert.equal(await listButton.getAttribute('aria-pressed'),'true','layout persists after catalog refresh');
 await page.getByRole('button',{name:'Grid',exact:true}).click();
 assert.equal(await listButton.getAttribute('aria-pressed'),'false');
 await page.setViewportSize({width:390,height:844});
 await search.fill('');
 for(const theme of ['light','dark']){
  await page.evaluate(value=>{document.documentElement.dataset.apsMondayTheme=value;},theme);
  assert.equal(await page.locator('#dashboard-search').isVisible(),true,theme+' theme keeps search visible');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,theme+' theme has no horizontal overflow');
 }
 for(const width of [320,390,768,1440])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:900});
  await page.evaluate(value=>{document.documentElement.dataset.apsMondayTheme=value;},theme);
  const layout=await page.locator('.aps-overview').evaluate(overview=>{
   const heroElement=overview.querySelector('.dash-hero');
   const hero=heroElement.getBoundingClientRect();
   const primary=getComputedStyle(heroElement.querySelector('.overview-create'));
   const heroPalette=getComputedStyle(heroElement).backgroundImage;
   const field=overview.querySelector('.dash-search-field').getBoundingClientRect();
   const copy=overview.querySelector('.overview-hero-copy > p').getBoundingClientRect();
   const apps=overview.querySelector('.dash-apps').getBoundingClientRect();
   const boards=overview.querySelector('.overview-board-section').getBoundingClientRect();
   const metrics=overview.querySelector('.overview-stat-grid').getBoundingClientRect();
   const cue=getComputedStyle(overview.querySelector('.dash-app-open'));
   const overlaps=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1
    &&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
   const coveredLabels=Array.from(overview.querySelectorAll('.dash-app:not([hidden])')).filter(card=>{
    const label=card.querySelector('.dash-app-name').getBoundingClientRect();
    const arrow=card.querySelector('.dash-app-open').getBoundingClientRect();
    return overlaps(label,arrow);
   }).length;
   const actions=Array.from(overview.querySelectorAll('.dash-hero .head-actions button'));
   // A translated ancestor can introduce Float32 subtraction noise in DOMRect.
   // Keep the 44px layout requirement and reject any rendered shrink beyond
   // 0.0001 CSS pixels (the observed translation error was 0.000015px).
   const actionGeometry=actions.map(button=>({
    layoutHeight:button.offsetHeight,renderedHeight:button.getBoundingClientRect().height
   }));
   const choices=Array.from(overview.querySelectorAll('.directory-layout button')).map(button=>button.getBoundingClientRect().width);
   return {
    space: field.top-copy.bottom,
    heroWidth: hero.width, fieldWidth: field.width,
    heroPalette,
    primaryColor: primary.backgroundColor,
    primaryText: primary.color,
    searchInside: field.top>=hero.top && field.bottom<hero.bottom && field.right<hero.right,
    panelColumns: boards.left>=apps.right,
    stackedPanels: boards.top>=apps.bottom,
    metricsBelow: metrics.top>=Math.max(apps.bottom,boards.bottom),
    cueVisible: cue.display!=='none'&&Number(cue.opacity)===1,
    coveredLabels,
    choicesFit: choices.length===2 && Math.abs(choices[0]-choices[1])<=1,
    actionGeometry,
    actionsFit: actionGeometry.length>0&&actionGeometry.every(({layoutHeight,renderedHeight})=>layoutHeight>=44&&renderedHeight>=44-0.0001),
    overflow: document.documentElement.scrollWidth-innerWidth
   };
  });
  const label=theme+' '+width+'px';
  assert.equal(await page.locator('.overview-essentials, .overview-essentials-heading').count(),0,label+' Foundation section is absent for a verified administrator');
  assert.ok(layout.space>=8 && layout.searchInside,label+' search is embedded with clear spacing '+JSON.stringify(layout));
  assert.equal(width>=1440 ? layout.panelColumns : layout.stackedPanels,true,label+' panels reflow at available width');
  assert.equal(layout.metricsBelow,true,label+' shows actions before workspace statistics');
  assert.match(layout.heroPalette,/rgb\(8, 22, 55\)/,label+' header uses the logo navy');
  assert.match(layout.heroPalette,/rgb\(52, 67, 153\)/,label+' header uses the blue-violet highlight');
  assert.equal(layout.primaryColor,'rgb(141, 196, 255)',label+' primary action uses the logo blue');
  assert.equal(layout.primaryText,'rgb(8, 22, 55)',label+' primary action text stays high contrast');
  assert.equal(layout.cueVisible,true,label+' app launch cue does not require hover');
  assert.equal(layout.coveredLabels,0,label+' app launch cues never cover app names');
  const cards=page.locator('.dash-app');
  await cards.first().focus();
  await page.keyboard.press('Tab'); // the app's star
  assert.equal(await page.evaluate(()=>document.activeElement.classList.contains('aps-star')),true,label+' the star follows its app');
  await page.keyboard.press('Tab');
  const focus=await cards.nth(1).evaluate(card=>({
   active: document.activeElement===card,
   visible: card.matches(':focus-visible'),
   width: parseFloat(getComputedStyle(card).outlineWidth),
   style: getComputedStyle(card).outlineStyle
  }));
  assert.equal(focus.active&&focus.visible,true,label+' keyboard focus moves to next app');
  assert.ok(focus.width>=2&&focus.style==='solid',label+' keyboard focus has a visible outline');
  console.log('DASHBOARD_LAYOUT',label,JSON.stringify({...layout,focus}));
  if(shots && width!==320)await page.screenshot({path:shots+'/overview-'+theme+'-'+width+'.png',fullPage:true});
  assert.equal(layout.choicesFit,true,label+' Grid and List use equal widths');
  assert.equal(layout.actionsFit,true,label+' welcome actions have 44px targets '+JSON.stringify(layout.actionGeometry));
  assert.ok(layout.overflow<=1,label+' overview has no horizontal page overflow');
  await search.fill('inventory');
  assert.deepEqual(await visibleBoards(),['Inventory Material Requests']);
  assert.equal(await page.locator('.overview-board-section').isVisible(),false, label+' suspends the board preview during search');
  const result=page.getByRole('link',{name:/Inventory Material Requests/});
  assert.equal(await result.count(),1);
  assert.equal(await result.getAttribute('href'),'#/boards/b3');
  await search.fill('');

 }
 await page.setViewportSize({width:390,height:844});
 await page.evaluate(()=>{document.documentElement.dataset.apsMondayTheme='light';});
 if(shots)await page.screenshot({path:shots+"/dashboard-mobile.png",fullPage:true});
 // Board identity uses the same Lucide registry in sidebar, Overview, catalogue and search results.
 await page.setViewportSize({width:1440,height:1000});
 await page.goto(origin+'/board-icons');
 assert.equal(await page.getByRole('button',{name:'Workspace: Fixture workspace. Choose a workspace',exact:true}).count(),1,'dashboard sidebar renders the real workspace switcher');
 assert.equal(await page.getByRole('button',{name:'Add workspace',exact:true}).count(),0,'no create affordance without a verified signed directory');
 const iconSelectors=[
  '.sidebar-board-icon .board-lucide-icon',
  '.overview-board-grid .board-symbol .board-lucide-icon',
  '.boards-catalog-grid .board-symbol .board-lucide-icon',
  '.dash-board-row .dash-board-icon .board-lucide-icon'
 ];
 for(const selector of iconSelectors){
  const icons=page.locator(selector);
  assert.ok(await icons.count()>0,selector+' renders board icons');
  const results=await icons.evaluateAll(elements=>elements.map(el=>({
   name:el.getAttribute('data-lucide-name'),
   width:el.getBoundingClientRect().width,
   height:el.getBoundingClientRect().height,
   paths:el.querySelectorAll('path,rect,circle,line,polyline').length,
   text:el.textContent.trim()
  })));
  const invalid=results.filter(icon=>!icon.name||icon.width<=0||icon.height<=0||icon.paths<=0||icon.text!=='');
  if(invalid.length)console.log('BOARD_ICON_BROWSER_DIAGNOSTIC',selector,JSON.stringify(invalid));
  assert.equal(invalid.length,0,selector+' has valid visible SVG icons');
 }
 assert.equal(await page.locator('.sidebar-board-icon .board-lucide-icon').count(),8,'sidebar Content boards use Lucide');
 assert.equal(await page.locator('.overview-board-grid .board-lucide-icon').count(),8,'Overview board cards use Lucide');
 assert.equal(await page.locator('.boards-catalog-grid .board-lucide-icon').count(),8,'Boards catalogue cards use Lucide');
 assert.equal(await page.locator('.dash-board-row .board-lucide-icon').count(),boards.length,'dashboard search results use Lucide');
 for(const width of [390,768,1440])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:900});
  await page.evaluate(value=>{document.documentElement.dataset.apsMondayTheme=value;},theme);
  const report=await page.evaluate(()=>({
   overflow:document.documentElement.scrollWidth-innerWidth,
   iconCount:document.querySelectorAll('.board-lucide-icon').length,
   missing:Array.from(document.querySelectorAll('.board-lucide-icon')).filter(el=>!el.getAttribute('data-lucide-name')||el.getBoundingClientRect().width===0).length
  }));
  assert.ok(report.overflow<=1,theme+' '+width+' board surfaces do not overflow');
  assert.equal(report.missing,0,theme+' '+width+' all board icons remain visible');
 }
 await page.evaluate(()=>{document.documentElement.dataset.apsMondayTheme='light';});
// Splash (CP-CRM-SPLASH-01): the one-line A loops; name and phase stay accessible.
 await page.setViewportSize({width:1440,height:900});
 await page.goto(origin+'/splash');
 assert.match(await page.locator('#apsyntra-init').innerText(),/APSYNTRA CRM[\s\S]*Preparing frontend/);
 const animated=await page.evaluate(()=>document.getAnimations().map(a=>a.animationName));
 for(const name of ['aps-a-mint','aps-a-violet','aps-a-blue','aps-a-hop'])assert.ok(animated.includes(name),'missing animation '+name);
 assert.equal(await page.locator('.aps-init-status').evaluate(el=>getComputedStyle(el).opacity),'0','phase text waits for a long load');
 const backgrounds={};
 for(const theme of ['light','dark']){
  await page.evaluate(value=>{document.documentElement.dataset.apsMondayTheme=value;},theme);
  backgrounds[theme]=await page.locator('#apsyntra-init').evaluate(el=>getComputedStyle(el).backgroundColor);
  // Freeze on the completed A for a stable picture.
  await page.evaluate(()=>document.getAnimations().forEach(a=>{a.pause();a.currentTime=1600;}));
  if(shots)await page.screenshot({path:shots+'/splash-'+theme+'.png'});
 }
 assert.deepEqual(backgrounds,{light:'rgb(248, 249, 252)',dark:'rgb(16, 19, 28)'});
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:800});
  const box=await page.locator('.aps-init-mark').boundingBox();
  assert.ok(Math.abs(box.x+box.width/2-width/2)<=1&&Math.abs(box.y+box.height/2-400)<=1,width+' mark is centred');
 }
 const reduced=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 await reduced.goto(origin+'/splash');
 assert.deepEqual(await reduced.evaluate(()=>document.getAnimations().map(a=>a.animationName)),[]);
 assert.deepEqual(await reduced.locator('.aps-init-stroke i').evaluateAll(els=>els.map(el=>getComputedStyle(el).transform+getComputedStyle(el).opacity)),['none1','none1','none1'],'reduced motion shows the finished A');
 assert.equal(await reduced.locator('.aps-init-status').evaluate(el=>getComputedStyle(el).opacity),'1');
 await reduced.close();
 assert.deepEqual(errors,[]);
 console.log('PASS: left-aligned Poppins welcome, embedded single-icon search, responsive launchpad, app tiles in sidebar order, live app+board search (accent-insensitive, capped, Enter, Escape, "/", survives re-render), mobile light/dark fit; stable Overview first paint, logo splash animation and reduced motion');
}finally{
 try{await browser?.close();}finally{await new Promise(r=>server.close(r));}
}
