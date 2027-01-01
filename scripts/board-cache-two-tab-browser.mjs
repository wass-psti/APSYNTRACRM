/** Real headless browser, two same-origin tabs; synthetic signed fixtures only.
 * Never connects to Supabase, production or user browser profiles.
 */
import {createServer} from 'node:http';
import {readFileSync,mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,extname} from 'node:path';
import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {boardGroupCountLabel} from '../frontend/board/presentation/group-counts.js';
import {renderBoardCollapsedRollup} from '../frontend/board/presentation/group-rollups.js';
import {boardTable} from '../frontend/board/presentation/presentation.js';
const root=resolve(import.meta.dirname,'..');
const BOARD='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
const USER='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const FOREIGN='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const WS='00000000-0000-4000-8000-000000000001';
const FOREIGN_WS='00000000-0000-4000-8000-000000000002';
const counts={boardReads:0,viewReads:0,writes:0};
let revision='2026-11-09T09:00:00Z',name='Original group',viewRevoked=false;
// Isolated ordinary-board geometry, using the real table and delivered styles.
function boardColumnParityFixture(){
 const key='col:geometry-fixture',columns=[{key:'record',title:'Item'},{key,title:'Text'}];
 const headerSort={sortable:columnKey=>columnKey===key};
 return '<!doctype html><html lang="en"><head><meta charset="utf-8">'+
  '<meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css">'+
  '<link rel="stylesheet" href="/frontend/board/presentation/monday-board.css">'+
  '<link rel="stylesheet" href="/frontend/board/presentation/essential-columns.css">'+
  '<link rel="stylesheet" href="/frontend/board/presentation/essential-monday.css"></head>'+
  '<body><div id="app"><main class="aps-board-shell mb-board-live"><div class="main-content">'+
  '<div class="tabs board-draggable-tabs"><a class="tab active">Board items</a></div>'+
  '<div class="group-heading"><h3>Geometry fixture</h3></div>'+
  boardTable({columns,rows:[{cells:{record:'Synthetic item'}}],teamDesign:true,virtualize:false,headerSort})+
  '</div></main></div></body></html>';
}
function boardDesignFixture(){
 const columns=[{key:'record',title:'Item'},...Array.from({length:6},
  (_,i)=>({key:'col:'+i,title:'Remarks '+(i+1)}))];
 const rows=[{itemId:'fixture-entry',cells:{record:'<button class="board-item-open" type="button" data-action="board-item-detail" aria-label="Open Test Item 1 details">▥</button> Test Item 1','col:0':'Sample value C'}}];
 return '<!doctype html><html lang="en"><head><meta charset="utf-8">'+
  '<meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head>'+
  '<body><div id="app"><main class="aps-board-shell aps-board-reference-design mb-board-live">'+
  '<div class="main-content"><div class="page-head"><h1>Board design test fixture</h1></div>'+
  '<div class="tabs board-draggable-tabs"><a class="tab active">Board items</a></div>'+
  '<div class="toolbar board-customize-toolbar"><button type="button" class="primary" data-action="new-item">New item</button>'+
  '<div class="search-wrap board-toolbar-search"><svg class="board-toolbar-search-icon" width="16" height="16" aria-hidden="true"></svg>'+
  '<input id="search-board-items" class="search-input" aria-label="Search board items" placeholder="Search"></div>'+
  ['Person','Filter','Sort','Hide','Group by'].map(label=>'<details class="board-tool-menu"><summary>'+label+
   '</summary><div class="board-tool-menu-panel">Options</div></details>').join('')+'</div>'+
  '<div class="group-heading" data-board-reference-tone="1" data-group-collapsed="false">'+
  '<button class="board-group-toggle" type="button" aria-label="Collapse group">▾</button>'+
  '<h3>Duplicate of Duplicate of Test Group 4</h3><small>1 Item</small>'+
  '<details class="board-group-actions"><summary aria-label="Group actions">⋮</summary>'+
  '<div class="board-group-actions-list"><button type="button" data-action="group-inline-edit">Edit name inline</button>'+
  '<button type="button" data-action="group-select-visible">Select visible records</button></div></details></div>'+
  boardTable({columns,rows,groupId:'design-fixture',selection:{enabled:true},virtualize:false})+
  '</div></main></div><script type="module">'+
  'import {startSearchExperience} from "/frontend/search-experience.js";'+
  'import {enhanceActionContextMenu,startActionMenuExperience} from "/frontend/action-menu-experience.js";'+
  'const root=document.getElementById("app");startSearchExperience(root);startActionMenuExperience(root);'+
  'root.addEventListener("click",({target})=>{const trigger=target.closest(".board-column-more");if(!trigger)return;'+
  'const menu=document.createElement("div");menu.className="board-header-context-menu";'+
  'menu.innerHTML=\'<button type="button" data-action="board-column-set-width">Set width…</button>'+
  '<button type="button" data-action="board-column-reset-width">Reset width</button>'+
  '<button type="button" data-action="board-column-delete-custom">Delete column here…</button>\';'+
  'root.append(menu);trigger.classList.add("board-column-anchor-open");root.classList.add("column-menu-open");'+
  'const stop=enhanceActionContextMenu(trigger,menu,{close:()=>{stop();menu.remove();'+
  'trigger.classList.remove("board-column-anchor-open");root.classList.remove("column-menu-open");trigger.setAttribute("aria-expanded","false");}});});'+
  '</script></body></html>';
}
function groupSummaryFixture(){
 const columns=[{key:'record',title:'Work Order'},{key:'status',title:'Status'},
  {key:'col:hours',title:'Verified labor hours for this group'}];
 const items=[{id:'sample',status:'done'}];
 const detail={columns:[{id:'hours',data_type:'number'}],values:[{item_id:'sample',column_id:'hours',value:7}]};
 const countLabel=boardGroupCountLabel({count:1,persistedCount:5,label:'Work Order'});
 const common={detail,items,columns,complete:true,itemCount:1};
 const titles={complete:'Long board group name with a very long reference identifier WORKORDERS2026121712345678901234567890',
  partial:'Partial group',managed:'Managed group'};
 const group=(id,options,actions=false)=>{
  const tone=id==='partial'?1:0;
  return '<section class="board-collapsed-group board-group-tone-'+tone+'" data-group-collapsed="true">'+
   renderBoardCollapsedRollup({...common,groupId:id,groupTitle:titles[id],...options})+
   (actions?'<details class="board-group-actions board-collapsed-group-menu">'+
    '<summary aria-label="Group actions">⋯</summary><div class="board-group-actions-list">'+
    '<button type="button">Expand group</button></div></details>':'')+'</section>';
 };
 return '<!doctype html><html lang="en"><head><meta charset="utf-8">'+
  '<meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head>'+
  '<body><div id="app"><main class="aps-board-shell aps-board-reference-design"><div class="main-content">'+
  group('complete',{countLabel,showColumnLabels:true},true)+
  group('partial',{countLabel,showColumnLabels:true,complete:false})+'</div></main>'+
  '<main class="aps-board-shell"><div class="main-content">'+group('managed',{itemCount:2})+
  '</div></main></div></body></html>';
}
const server=createServer(async(req,res)=>{
 const pathname=new URL(req.url,'http://127.0.0.1').pathname;
 if(pathname==='/fixture/board-column-parity'){
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(boardColumnParityFixture());return;
 }
 if(pathname==='/fixture/board-design'){
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(boardDesignFixture());return;
 }
 if(pathname==='/fixture/board-group-summary'){
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(groupSummaryFixture());return;
 }
 if(pathname==='/fixture/control/revoke-view'&&req.method==='POST'){
  viewRevoked=true;res.end('ok');return;
 }
 if(pathname==='/fixture/control/restore-view'&&req.method==='POST'){
  viewRevoked=false;res.end('ok');return;
 }
 if(pathname.startsWith('/fixture/rpc/')){
  const user=req.headers['x-synthetic-user'],workspace=req.headers['x-synthetic-workspace'];
  const allowed=user===USER&&workspace===WS;
  const action=pathname.split('/').at(-1);
  res.setHeader('Content-Type','application/json');
  if(action==='wm_get_board_shell')counts.boardReads++;
  if(action==='work_board_access')counts.viewReads++;
  if(action==='wm_board_group_cas')counts.writes++;
  if(!allowed||(viewRevoked&&['work_board_access','wm_get_board_shell','wm_get_board_items_page'].includes(action))){
   res.statusCode=403;res.end(JSON.stringify({error:'signed fixture authorization denied'}));return;
  }
  if(action==='wm_get_board_shell')res.end(JSON.stringify({
   board:{id:BOARD,workspace_id:WS,updated_at:revision,name},
   groups:[],members:[],columns:[]
  }));
  else if(action==='wm_get_board_items_page')res.end(JSON.stringify({
   items:[],values:[],has_more:false,next_cursor:null
  }));
  else if(action==='work_board_access')res.end('true');
  else if(action==='wm_board_group_cas'){
   revision='2026-11-09T09:01:00Z';name='Changed group';
   res.end(JSON.stringify({board:{id:BOARD,updated_at:revision},operation:'rename'}));
  }else {res.statusCode=404;res.end('{}');}
  return;
 }
 const allowStatic=new Set([
  '/frontend/tests/fixtures/board-cache-two-tab.html',
  '/frontend/data.js','/frontend/board/status-view-projection.js','/frontend/session.js','/frontend/config.js',
  '/frontend/auth/failure-classification.js',
  '/frontend/auth/password-policy.js',
  '/frontend/vendor/supabase-auth.js',
  '/frontend/native-application-access.js','/frontend/board/cache-channel.js',
  '/frontend/workspace-application-ownership.js','/frontend/workspace-identity.js','/frontend/dda-release.js',
  '/frontend/board/services/manifest.js',
  '/frontend/employee-evaluation-route.js',
  '/frontend/chatroom-route.js',
  '/frontend/apps/ProjectLeads/registration.js',
  '/frontend/tests/fixtures/board-virtual-browser.html',
  '/frontend/board/presentation/presentation.js','/frontend/board/presentation/toolbar-display-options.js','/frontend/board/presentation/column-description.js','/frontend/board/presentation/window.js','/frontend/board/presentation/layout-frame.js',
  '/frontend/board/presentation/column-sort.js','/frontend/board/presentation/essential-popup.js',
  '/frontend/search-experience.js','/frontend/action-menu-experience.js','/frontend/select-experience.js',
  '/frontend/board/presentation/group-menu.js','/frontend/board/presentation/group-counts.js','/frontend/board-icons.js',
  '/frontend/foreground-overlay.js','/frontend/dropdown-manager.js','/frontend/lucide-icons.js',
  '/frontend/styles.css','/frontend/apsyntra-styles.bundle.css',
  '/frontend/board/presentation/monday-board.css','/frontend/board/presentation/essential-columns.css','/frontend/board/presentation/essential-monday.css'
 ]);
 const file=resolve(root,'.'+pathname);
 if(!allowStatic.has(pathname)||!existsSync(file)){
  res.statusCode=404;res.end('not found');return;
 }
 res.setHeader('Content-Type',extname(file)==='.js'?'text/javascript; charset=utf-8':
  extname(file)==='.css'?'text/css; charset=utf-8':'text/html; charset=utf-8');
 res.end(readFileSync(file));
});
function chromePath(){
 const candidates=[process.env.CHROME_BIN,'/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'];
 return candidates.find(c=>c&&existsSync(c));
}
class Page {
 constructor(ws){this.ws=new WebSocket(ws);this.nextId=1;this.pending=new Map();
  this.ready=new Promise((resolveReady,reject)=>{
   this.ws.addEventListener('open',()=>resolveReady());
   this.ws.addEventListener('error',reject);
  });
  this.ws.addEventListener('message',event=>{
   const message=JSON.parse(String(event.data));
   if(!message.id){if(message.method==='Runtime.exceptionThrown')console.error('BROWSER_EXCEPTION',JSON.stringify(message.params?.exceptionDetails?.exception?.description||message.params?.exceptionDetails?.text));return;}
   const p=this.pending.get(message.id);if(!p)return;this.pending.delete(message.id);
   if(message.error)p.reject(Error(message.error.message));else p.resolve(message.result);
  });
 }
 async call(method,params={}){
  await this.ready;
  const id=this.nextId++;
  return new Promise((resolveCall,reject)=>{
   const deadline=setTimeout(()=>{this.pending.delete(id);reject(Error('CDP '+method+' timed out'));},5000);
   this.pending.set(id,{resolve:value=>{clearTimeout(deadline);resolveCall(value);},
    reject:error=>{clearTimeout(deadline);reject(error);}});
   this.ws.send(JSON.stringify({id,method,params}));
  });
 }
 async evaluate(expression){
  const response=await this.call('Runtime.evaluate',{
   expression,awaitPromise:true,returnByValue:true});
  if(response.exceptionDetails)throw Error(response.exceptionDetails.text||'browser exception');
  return response.result?.value;
 }
 close(){this.ws.close();}
}
async function until(fn,{attempts=60,delay=100}={}){
 for(let i=0;i<attempts;i++){
  let value=null;try{value=await fn();}catch{}
  if(value)return value;
  await sleep(delay);
 }
 throw Error('Timed out waiting for two-tab browser acceptance');
}
async function run(){
 const executable=chromePath();if(!executable)throw Error('BLOCKED: Chromium or Chrome not installed');
 const tmp=mkdtempSync(join(tmpdir(),'apsyntra-board-browser-'));
 let browser;let pages=[];
 try{
  await new Promise(resolveListen=>server.listen(0,'127.0.0.1',resolveListen));
  const port=server.address().port;
  browser=spawn(executable,[
   '--headless=new','--no-first-run','--no-default-browser-check',
   '--disable-extensions','--disable-background-networking','--disable-sync',
   '--no-sandbox','--disable-dev-shm-usage',
   '--user-data-dir='+tmp,'--remote-debugging-port=0','about:blank'
  ],{stdio:'ignore'});
  const active=join(tmp,'DevToolsActivePort');
  // Hosted Chromium cold-start can exceed six seconds under CI load.
  try{await until(()=>existsSync(active),{attempts:250,delay:100});}
  catch{throw Object.assign(new Error('Chromium launch did not open DevToolsActivePort; exit code '+String(browser.exitCode)),
   {code:'CHROME_STARTUP_TIMEOUT'});}
  const debugPort=Number(readFileSync(active,'utf8').split('\n')[0]);
  const base='http://127.0.0.1:'+debugPort;
  const fixture='http://127.0.0.1:'+port+'/frontend/tests/fixtures/board-cache-two-tab.html';
  async function openTab(href=fixture,ready='window.acceptance'){
   let response;
   try{
    response=await fetch(base+'/json/new?'+encodeURIComponent(href),{
     method:'PUT',signal:AbortSignal.timeout(15000)
    });
   }catch(error){
    throw Object.assign(new Error('Chromium DevTools tab creation timed out: '+error.message),
     {code:'CHROME_STARTUP_TIMEOUT'});
   }
   assert.equal(response.ok,true);
   const target=await response.json();
   const page=new Page(target.webSocketDebuggerUrl);
   await page.ready;
   await page.call('Runtime.enable');
   try{await until(()=>page.evaluate('Boolean('+ready+')'));}
   catch(error){console.error('PAGE_DEBUG',await page.evaluate('({url:location.href,ready:document.readyState,html:document.body.innerText})'));throw error;}
   pages.push(page);return page;
  }
  const [a,b]=await Promise.all([openTab(),openTab()]);
  await a.evaluate(`acceptance.setup('${USER}','${WS}')`);
  await b.evaluate(`acceptance.setup('${USER}','${WS}')`);
  // 5 direct reads, each server-side. A fresh auth view check always happens.
  for(let i=0;i<5;i++)await a.evaluate('acceptance.directRead()');
  const baseline=counts.boardReads;
  for(let i=0;i<5;i++)await a.evaluate('acceptance.navigate()');
  assert.equal(counts.boardReads-baseline,1,'five navigations must share one signed board read');
  assert.equal(counts.viewReads,5,'view authorization must never be cached');
  await b.evaluate('acceptance.navigate()');
  const before=counts.boardReads;
  await a.evaluate('acceptance.mutate()');
  await until(async()=>{
   const bStats=await b.evaluate('acceptance.stats()');
   return bStats?.data==='Changed group'&&bStats?.updates?.length>=1;
  });
  assert.equal(counts.boardReads,before+1,'other tab must perform fresh board read');
  assert.equal(counts.writes,1);
  assert.deepEqual(await b.evaluate('acceptance.stats().errors'),[]);
  // Cached board data never substitutes for a fresh signed view permission.
  assert.equal((await fetch('http://127.0.0.1:'+port+'/fixture/control/revoke-view',{method:'POST'})).ok,true);
  await assert.rejects(()=>b.evaluate('acceptance.navigate()'),/browser exception|Uncaught|denied/);
  assert.equal((await fetch('http://127.0.0.1:'+port+'/fixture/control/restore-view',{method:'POST'})).ok,true);
  // The same browser session but foreign workspace cannot reuse cached data.
  await b.evaluate(`acceptance.setup('${USER}','${FOREIGN_WS}')`);
  await assert.rejects(()=>b.evaluate('acceptance.navigate()'),/browser exception|Uncaught|denied/);
  await b.evaluate(`acceptance.setup('${USER}','${WS}')`);
  const scopeGeneration=await b.evaluate('acceptance.contextGeneration()');
  assert.equal(await b.evaluate('acceptance.startContext()'),1);
  await a.evaluate('acceptance.publishWideHint()');
  await until(async()=> (await b.evaluate('acceptance.stats().updates')).some(event=>event.boardId===null));
  assert.equal(await b.evaluate('acceptance.contextGeneration()'),scopeGeneration);
  assert.deepEqual(await b.evaluate('acceptance.finishContext()'),{ok:true,workspaceId:WS,reads:1});
  assert.equal(await b.evaluate('acceptance.startContext()'),1);
  await b.evaluate('acceptance.invalidateContext()');
  assert.deepEqual(await b.evaluate('acceptance.finishContext()'),{ok:true,workspaceId:WS,reads:2});
  console.log('WORKSPACE_CONTEXT_RECOVERY_PASS: explicit same-scope reset performs exactly one fresh signed read');
  await b.evaluate(`acceptance.setup('${USER}','${WS}')`);
  assert.equal(await b.evaluate('acceptance.startContext()'),1);
  await b.evaluate(`acceptance.transitionWorkspace('${FOREIGN_WS}')`);
  assert.deepEqual(await b.evaluate('acceptance.finishContext()'),{
   ok:false,code:'WORKSPACE_CONTEXT_CHANGED',message:'Signed workspace scope changed during request.',reads:1
  });
  console.log('BROWSER_WORKSPACE_TRANSITION_PASS: actual scope change is terminal with no retry');
  await b.evaluate(`acceptance.setup('${USER}','${WS}')`);
  assert.equal(await b.evaluate('acceptance.startContext()'),1);
  await b.evaluate(`acceptance.changeActor('${FOREIGN}')`);
  const actorChange=await b.evaluate('acceptance.finishContext()');
  assert.equal(actorChange.ok,false);
  assert.equal(actorChange.code,'SIGNED_CONTEXT_IDENTITY_CHANGED');
  assert.equal(actorChange.reads,1);
  console.log('BROWSER_ACTOR_CHANGE_PASS: changed actor is terminal with no retry');
  await b.evaluate(`acceptance.setup('${USER}','${WS}')`);
  assert.equal(await b.evaluate('acceptance.startContext()'),1);
  await b.evaluate(`acceptance.changeToken('changed-synthetic-token')`);
  const tokenChange=await b.evaluate('acceptance.finishContext()');
  assert.equal(tokenChange.ok,false);
  assert.equal(tokenChange.code,'SIGNED_CONTEXT_SESSION_CHANGED');
  assert.equal(tokenChange.reads,1);
  console.log('BROWSER_TOKEN_CHANGE_PASS: changed token is terminal with no retry');
  await b.evaluate(`acceptance.setup('${USER}','${WS}')`);
  assert.equal(await b.evaluate('acceptance.startContext()'),1);
  await b.evaluate('acceptance.signOut()');
  const signedOut=await b.evaluate('acceptance.finishContext()');
  assert.equal(signedOut.ok,false);
  assert.equal(signedOut.code,'SIGNED_CONTEXT_IDENTITY_CHANGED');
  assert.equal(signedOut.reads,1);
  console.log('BROWSER_SIGNOUT_PASS: signed-out context is terminal with no retry');
  await b.evaluate(`acceptance.setup('${USER}','${FOREIGN_WS}')`);
  const previousEvents=(await b.evaluate('acceptance.stats().updates')).length;
  await a.evaluate('acceptance.mutate()');
  await sleep(350);
  assert.equal((await b.evaluate('acceptance.stats().updates')).length,previousEvents);
  await b.evaluate('acceptance.signOut()');
  console.log('BROWSER_TWO_TAB_PASS: isolated Chromium actual cross-tab BroadcastChannel');
  console.log('BROWSER_PERMISSION_PASS: foreign workspace and revoked view denied; view permission rechecked per navigation');
  console.log('BROWSER_PERFORMANCE_PASS: direct_reads=5 cached_reads=1 reduction=80% (synthetic fixture, not production latency)');
  console.log('BROWSER_SYNC_PASS: second tab independently fetched updated board after mutation');
  const design=await openTab('http://127.0.0.1:'+port+'/fixture/board-design',
   "document.readyState==='complete'&&!!document.querySelector('.aps-search-field')");
  for(const width of [1440,950,390,320]){
   await design.call('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:false});
   for(const theme of ['light','dark']){
    const state=await design.evaluate(`(async()=>{
     document.documentElement.dataset.apsMondayTheme=${JSON.stringify(theme)};
     const main=document.querySelector('main'), content=main.querySelector('.main-content');
     const heading=main.querySelector('.group-heading h3'), panel=main.querySelector('.board-group-panel');
     const table=main.querySelector('table'), scroll=main.querySelector('.board-group-scroll');
     const filter=main.querySelectorAll('.board-tool-menu')[1], details=filter.querySelector('summary');
     const search=main.querySelector('#search-board-items'), add=main.querySelector('[data-action="new-item"]');
     const searchWrap=search.closest('.board-toolbar-search');
     const mark=searchWrap.querySelector('.aps-search-mark'), oldMark=searchWrap.querySelector('.board-toolbar-search-icon');
     const rect=el=>el.getBoundingClientRect();
     search.value='A long search value to check clear-button spacing';
     search.dispatchEvent(new Event('input',{bubbles:true}));
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
     const clear=searchWrap.querySelector('.aps-search-clear');
     const fitsClear=!clear.hidden&&rect(clear).right<=rect(search).right&&
      rect(search).right-parseFloat(getComputedStyle(search).paddingRight)<=rect(clear).left;
     clear.click();
     const clearsSearch=search.value==='';
     search.blur();
     const oneIcon=rect(mark).width>0&&getComputedStyle(oldMark).display==='none';
     const aligned=Math.abs(rect(add).height-rect(search).height)<1&&
      Math.abs(rect(details).height-rect(search).height)<1;
     const primaryEmphasis=getComputedStyle(add).backgroundColor!==
      getComputedStyle(search).backgroundColor&&getComputedStyle(add).backgroundColor!=='rgba(0, 0, 0, 0)';
     const lightness=color=>color.match(/\\d+/g).slice(0,3).reduce((sum,value,index)=>{
      const c=Number(value)/255;
      return sum+[0.2126,0.7152,0.0722][index]*(c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4);
     },0);
     const contrast=(a,b)=>{
      const values=[lightness(a)+0.05,lightness(b)+0.05];
      return Math.max(...values)/Math.min(...values);
     };
     const tab=main.querySelector('.tab.active');
     // Theme changes animate; measure the final colors, not a transition frame.
     await new Promise(resolve=>requestAnimationFrame(resolve));
     await Promise.allSettled([add,tab].flatMap(el=>el.getAnimations().map(animation=>animation.finished)));
     const readable=contrast(getComputedStyle(add).color,getComputedStyle(add).backgroundColor)>=4.5&&
      contrast(getComputedStyle(tab).color,getComputedStyle(content).backgroundColor)>=4.5;
     const sharesTopRow=innerWidth>600||Math.abs(rect(add).top-rect(search).top)<1;
     const groupActions=main.querySelector('.board-group-actions summary');
     const groupFits=rect(heading).right<=rect(groupActions).left&&rect(groupActions).right<=rect(panel).right;
     const mobileTargets=innerWidth>600||[add,search,groupActions,main.querySelector('.board-group-toggle'),
      ...main.querySelectorAll('.board-tool-menu > summary')].every(el=>rect(el).height>=44);
     const bg=getComputedStyle(content).backgroundColor;
     const geometry=[getComputedStyle(panel).borderInlineStartWidth,getComputedStyle(heading).fontSize,getComputedStyle(panel).borderTopLeftRadius];
     const scoped=getComputedStyle(panel).borderInlineStartWidth==='5px'&&
      getComputedStyle(heading).fontSize==='18px'&&getComputedStyle(panel).borderTopLeftRadius==='2px';
     const pad=parseInt(getComputedStyle(content).paddingLeft,10);
     details.click();
     const menuWorks=filter.open;
     details.click();
     scroll.scrollLeft=150;
     const moved=scroll.scrollLeft>0;
     const sameRow=Math.abs(table.tBodies[0].rows[0].getBoundingClientRect().height-36)<=1;
     const noPageOverflow=document.documentElement.scrollWidth<=innerWidth+1;
     main.classList.remove('aps-board-reference-design');
     const unscoped=getComputedStyle(heading).fontSize!=='18px';
     main.classList.add('aps-board-reference-design');
     return {geometry,bg,scoped,pad,menuWorks,moved,sameRow,noPageOverflow,unscoped,oneIcon,fitsClear,clearsSearch,aligned,primaryEmphasis,readable,sharesTopRow,groupFits,mobileTargets};
    })()`);
    const menus=await design.evaluate(`(async()=>{
     const main=document.querySelector('main'), app=document.querySelector('#app');
     const grid=main.querySelector('.board-group-scroll');
     grid.scrollLeft=0;
     const row=main.querySelector('.board-item-open');
     const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
     const contrast=(first,second)=>{
      const lightness=color=>color.match(/\\d+/g).slice(0,3).reduce((sum,value,index)=>{
       const c=Number(value)/255;
       return sum+[0.2126,0.7152,0.0722][index]*(c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4);
      },0);
      const a=lightness(first),b=lightness(second);
      return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
     };
     const geometry=menu=>{
      const rect=menu.getBoundingClientRect();
      return menu.matches(':popover-open')&&getComputedStyle(menu).visibility==='visible'&&
       rect.width>0&&rect.left>=0&&rect.right<=innerWidth&&rect.top>=0&&rect.bottom<=innerHeight;
     };
     const column=main.querySelector('.board-column-more');
     column.focus();column.click();await frame();
     const context=app.querySelector('.board-header-context-menu');
     const items=[...context.querySelectorAll('button')];
     const color=getComputedStyle(context).backgroundColor;
     const reference=current=>getComputedStyle(current).borderTopLeftRadius==='6px';
     const onScreen=geometry(context);
     const wasFocused=document.activeElement===items[0];
     items[0].dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));
     const movedFocus=document.activeElement===items[1];
     const contrastPass=items.every(item=>contrast(getComputedStyle(item).color,color)>=4.5);
     const targets=items.every(item=>item.getBoundingClientRect().height>=(innerWidth<=600?44:38));
     const actions=items.map(item=>item.dataset.action);
     const styled=reference(context);
     main.classList.remove('aps-board-reference-design');app.classList.remove('column-menu-open');
     const scoped=!reference(context);
     main.classList.add('aps-board-reference-design');
     items[1].dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
     const dismissed=!context.isConnected&&document.activeElement===column;
     const summary=main.querySelector('.board-group-actions summary');
     summary.click();await frame();
     const group=main.querySelector('.board-group-actions-list');
     const groupStyled=reference(group)&&geometry(group);
     const groupTarget=group.querySelector('button').getBoundingClientRect().height>=(innerWidth<=600?44:38);
     summary.click();await frame();
     return {onScreen,wasFocused,movedFocus,contrastPass,targets,actions,styled,scoped,dismissed,
      groupStyled,groupTarget,rowFits:row.getBoundingClientRect().height<=36,
      rowStyled:getComputedStyle(row).borderTopLeftRadius==='3px'};
    })()`);
    assert.deepEqual(menus,{onScreen:true,wasFocused:true,movedFocus:true,contrastPass:true,targets:true,
     actions:['board-column-set-width','board-column-reset-width','board-column-delete-custom'],
     styled:true,scoped:true,dismissed:true,groupStyled:true,groupTarget:true,rowFits:true,rowStyled:true},
    theme+' '+width+' reference board menus');
    assert.deepEqual(state,{geometry:['5px','18px','2px'],bg:theme==='dark'?'rgb(20, 24, 33)':'rgb(255, 255, 255)',
     scoped:true,pad:width>1024?40:width>600?20:12,menuWorks:true,moved:true,
     sameRow:true,noPageOverflow:true,unscoped:true,oneIcon:true,fitsClear:true,clearsSearch:true,
     aligned:true,primaryEmphasis:true,readable:true,sharesTopRow:true,groupFits:true,mobileTargets:true},theme+' '+width+' board reference design');
   }
  }
  console.log('BOARD_MENU_DESIGN_PASS: scoped column and group menus, keyboard focus, contrast, touch targets and unchanged row height');
  console.log('BOARD_REFERENCE_DESIGN_PASS: single search icon, aligned touch controls, mobile scroll and theme at 1440/950/390/320');
  const rollup=await openTab('http://127.0.0.1:'+port+'/fixture/board-group-summary',
   "document.readyState==='complete'");
  for(const width of [1440,950,390,320]){
   await rollup.call('Emulation.setDeviceMetricsOverride',{width,height:850,deviceScaleFactor:1,mobile:false});
   for(const theme of ['light','dark']){
    const summary=await rollup.evaluate(`(async()=>{
     document.documentElement.dataset.apsMondayTheme=${JSON.stringify(theme)};
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
     const find=id=>document.querySelector('[data-rollup-group='+id+']');
     const labels=id=>[...find(id).querySelectorAll('.board-rollup-column-label')];
     const scroller=find('complete'), group=scroller.closest('.board-collapsed-group');
     const title=scroller.querySelector('.board-collapsed-group-name strong');
     const menu=group.querySelector('details'), summary=menu.querySelector('summary');
     const rect=node=>node.getBoundingClientRect();
     const withinHeight=(child,parent)=>rect(child).top>=rect(parent).top&&rect(child).bottom<=rect(parent).bottom;
     const cell=title.closest('td'), leftBefore=rect(cell).left;
     const firstColumnInView=rect(cell).right<=rect(scroller).right+1;
     scroller.scrollLeft=0;
     const overflow=scroller.scrollWidth>scroller.clientWidth;
     if(overflow)scroller.scrollLeft=100;
     const scrollWorks=!overflow||(scroller.scrollLeft>0&&Math.abs(rect(cell).left-leftBefore)<=1);
     scroller.scrollLeft=0;
     summary.click();
     const panel=menu.querySelector('.board-group-actions-list');
     const menuFits=menu.open&&rect(panel).left>=0&&rect(panel).right<=innerWidth+1;
     summary.click();
     return {width:innerWidth,
      count:scroller.querySelector('.board-collapsed-group-name small').textContent,
      labels:labels('complete').map(node=>node.textContent),
      labelFits:labels('complete').every(node=>rect(node).height>0&&withinHeight(node,node.closest('td'))),
      total:scroller.querySelector('[data-rollup-column="col:hours"] .board-rollup-number')?.textContent,
      partialCount:find('partial').querySelector('.board-collapsed-group-name small').textContent,
      partialBlank:labels('partial').length===0&&!!find('partial').querySelector('.board-rollup-loading')&&
       !find('partial').querySelector('.board-rollup-number'),
      managedCount:find('managed').querySelector('.board-collapsed-group-name small').textContent,
      managedUnchanged:labels('managed').length===0&&
       getComputedStyle(find('managed').closest('section')).display!=='grid',
      longNameFits:title.scrollWidth<=title.clientWidth+1&&title.scrollHeight<=title.clientHeight+1&&withinHeight(title,cell)&&firstColumnInView,
      scrollWorks,phoneScrolls:innerWidth>600||overflow,
      separateMenu:rect(scroller).right<=rect(summary).left&&getComputedStyle(menu).opacity==='1',
      touchTarget:innerWidth>600||rect(summary).height>=44,
      menuFits,
      colorsMatch:getComputedStyle(group).borderInlineStartColor===getComputedStyle(title.parentElement,'::before').color&&
       getComputedStyle(group).borderInlineStartColor!==getComputedStyle(find('partial').closest('section')).borderInlineStartColor,
      noPageOverflow:document.documentElement.scrollWidth<=innerWidth+1
     };
    })()`);
    assert.deepEqual(summary,{width,count:'Showing 1 of 5 Work Orders',
     labels:['Status','Verified labor hours for this group'],labelFits:true,total:'Sum7',
     partialCount:'Showing 1 of 5 Work Orders',partialBlank:true,managedCount:'2 Tasks',
     managedUnchanged:true,longNameFits:true,scrollWorks:true,phoneScrolls:true,separateMenu:true,
     touchTarget:true,menuFits:true,colorsMatch:true,noPageOverflow:true},theme+' '+width+' collapsed group design');
   }
  }
  console.log('BOARD_GROUP_SUMMARY_PASS: scoped visual parity, long title and labels, sticky scroll, menu and unchanged totals in both themes at 1440/950/390/320');
  const parity=await openTab('http://127.0.0.1:'+port+'/fixture/board-column-parity',"document.readyState==='complete'&&!!document.querySelector('.aps-board-column-title')");
  await parity.call('Emulation.setDeviceMetricsOverride',{width:1100,height:850,deviceScaleFactor:1,mobile:false});
  for(const theme of ['light','dark']){
   const geometry=await parity.evaluate(`(async()=>{
    document.documentElement.dataset.apsMondayTheme=${JSON.stringify(theme)};
    const header=document.querySelector('th[data-column-key="col:geometry-fixture"]');
    header.querySelector('.board-column-more').focus();
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const rect=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
    return {header:rect(header),title:rect(header.querySelector('.aps-board-column-title')),
     sort:rect(header.querySelector('.mb148-sort-button')),menu:rect(header.querySelector('.board-column-more')),
     resize:rect(header.querySelector('.board-column-resize')),
     sortVisible:getComputedStyle(header.querySelector('.mb148-sort')).opacity==='1',
     emptyMarker:getComputedStyle(document.querySelector('tbody .board-empty-cell'),'::before').content};
   })()`);
   const {header,title,sort,menu,resize,sortVisible,emptyMarker}=geometry;
   const center=r=>r.x+r.width/2;
   assert.ok(Math.abs(center(title)-center(header))<=3,JSON.stringify(geometry));
   assert.ok(Math.abs(center(sort)-center(header))<=3,JSON.stringify(geometry));
   assert.ok(sort.y+sort.height<=title.y+2,JSON.stringify(geometry));
   assert.ok(title.x+title.width<=menu.x+1,JSON.stringify(geometry));
   assert.ok(menu.x+menu.width<=resize.x+2,JSON.stringify(geometry));
   assert.ok(sortVisible&&Math.abs(menu.width-24)<=1,JSON.stringify(geometry));
   assert.equal(emptyMarker,'none');
  }
  console.log('BOARD_COLUMN_PARITY_PASS: centered title and sort, independently aligned menu and resize, no empty-cell decoration in light and dark themes');
  const virtualUrl='http://127.0.0.1:'+port+'/frontend/tests/fixtures/board-virtual-browser.html';
  const v=await openTab(virtualUrl,'window.virtualAcceptance');
  const first=await v.evaluate('virtualAcceptance.stats()');
  assert.ok(first.count>0&&first.count<=64,'initial DOM window bounded');
  assert.equal(first.visibleTotal,600);
  // 600 fixed-height 36px rows now occupy ~21,600px, not legacy 52px geometry.
  assert.ok(first.tableHeight>=600*36,'spacers must preserve natural page scroll height');
  const keyboard=await v.evaluate('virtualAcceptance.keyboard(false)');
  assert.equal(keyboard.focusRow,50,'Tab from last rendered row must focus next virtual record');
  const reverse=await v.evaluate('virtualAcceptance.keyboard(true)');
  assert.ok(reverse.focusRow>1&&reverse.focusRow<keyboard.focusRow,
   'Shift+Tab from first rendered row must reach previous virtual record');
  const scrolled=await v.evaluate('virtualAcceptance.scroll(16000)');
  assert.ok(scrolled.count>0&&scrolled.count<=64,'scrolled DOM window bounded');
  assert.notEqual(scrolled.first,first.first,'scroll must recycle visible rows');
  assert.ok(scrolled.spacerHeight>0);
  const filtered=await v.evaluate('virtualAcceptance.filter("Record 0555")');
  assert.equal(filtered.visibleTotal,1,'search all loaded rows, not mounted DOM');
  assert.equal(filtered.count,1);
  assert.equal(filtered.queryFound,true);
  const empty=await v.evaluate('virtualAcceptance.filter("not-an-item")');
  assert.equal(empty.visibleTotal,0);
  assert.match(empty.empty,/No matching items/);
  const restored=await v.evaluate('virtualAcceptance.filter("")');
  assert.equal(restored.visibleTotal,600);
  const repeatFirst=await v.evaluate('virtualAcceptance.profileFilter("Record 0555")');
  const repeatSecond=await v.evaluate('virtualAcceptance.profileFilter("Record 0555")');
  assert.equal(repeatFirst.replacements,1,'a new filter must render the matching rows');
  assert.equal(repeatSecond.replacements,0,'repeated filter must remain a DOM no-op');
  assert.equal(repeatSecond.visibleTotal,1);
  const distinct=await v.evaluate('virtualAcceptance.profileFilter("Record 0100")');
  assert.equal(distinct.replacements,1,'a changed filter must still update the rendered table');
  assert.equal(distinct.visibleTotal,1);
  console.log('PROFILE_BOARD_FILTER: '+JSON.stringify({repeat:repeatSecond,changed:distinct})+' (synthetic 600 rows)');
  console.log('BROWSER_VIRTUAL_ROWS_PASS: 600 loaded items; bounded DOM, natural scroll, local search, empty state');
 }finally{
  for(const page of pages)page.close();
  if(browser){
   const exited=new Promise(resolveExit=>browser.once('exit',resolveExit));
   browser.kill('SIGTERM');
   await Promise.race([exited,sleep(1500)]);
  }
  await new Promise(resolveClose=>server.close(resolveClose));
  try{rmSync(tmp,{recursive:true,force:true,maxRetries:5,retryDelay:100});}catch{}
 }
}
run().catch(error=>{console.error('BROWSER_TWO_TAB_FAILED:',error.message);
 process.exitCode=error.code==='CHROME_STARTUP_TIMEOUT'?75:1;});
