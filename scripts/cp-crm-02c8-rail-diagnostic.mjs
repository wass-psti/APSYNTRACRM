/** Full CRM entry, production-shaped synthetic Board and real browser layout. No live credentials or network. */
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {cpus} from 'node:os';
import {extname,resolve,sep} from 'node:path';
import {chromium} from 'playwright';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../frontend/workspace-identity.js';
const origin='http://localhost', root=process.cwd(), id=n=>'12345678-0000-4000-8000-'+String(n).padStart(12,'0');
const TOTAL=Number(process.env.TOTAL||138),FIRST=TOTAL-8,MOUNTED=Math.min(FIRST,48)+8;
const actor=id(1),boardId=id(2),email='perf-fixture@example.invalid',stamp='2026-12-29T10:00:00Z';
const board={id:boardId,workspace_id:workspaceId,name:'Synthetic populated Board',status:'active',archived_at:null,trashed_at:null,updated_at:stamp,item_count:TOTAL};
const groups=[{id:id(3),board_id:boardId,title:'Synthetic group A',position:0},{id:id(4),board_id:boardId,title:'Synthetic group B',position:1}];
const columns=Array.from({length:12},(_,i)=>({id:id(10+i),board_id:boardId,name:'Field '+i,data_type:i<8?'text':'number',column_key:'custom:field-'+i,position:i,system_key:null,visible:true,config:{}}));
const items=Array.from({length:TOTAL},(_,i)=>({id:id(100+i),board_id:boardId,group_id:groups[i<FIRST?0:1].id,title:'Synthetic item '+i,position:i+1,archived_at:null,created_at:stamp,updated_at:stamp,status:'not_started'}));
const values=items.flatMap((item,i)=>columns.filter((c,j)=>(i+j)%12<5).map((column,j)=>({item_id:item.id,column_id:column.id,value:column.data_type==='number'?i+j:'Fixture text '+i+'-'+j})));
const catalog=[board,...Array.from({length:260},(_,i)=>({...board,id:id(1000+i),name:'Synthetic board '+i,item_count:0}))];
const pageData={items,values,has_more:false,next_cursor:null,counts:{total_count:TOTAL,active_count:TOTAL,archived_count:0,groups:groups.map((g,i)=>({group_id:g.id,total_count:i===0?FIRST:8,active_count:i===0?FIRST:8,archived_count:0}))}};
const source=await readFile(process.env.PERF_APP_SOURCE||'frontend/app.js','utf8');
const assetMap=new Map();
async function preload(dir){for(const ent of await readdir(dir,{withFileTypes:true})){const p=resolve(dir,ent.name);if(ent.isDirectory()) await preload(p);else if(ent.isFile()) assetMap.set(p,await readFile(p));}}
await preload(resolve(root,'frontend'));await preload(resolve(root,'third_party'));assetMap.set(resolve(root,'index.html'),await readFile(resolve(root,'index.html')));
const cpuSnapshot=()=>cpus().map(c=>c.times); const cpuBefore=cpuSnapshot();
// Instrument only the full render and the signed preference completion in
// this isolated HTTP fixture; production sources are unchanged.
function instrument(s){
 const leaderMarker='let boardScrollLeader=null,boardScrollLeaderUntil=0;';
 assert.equal(s.split(leaderMarker).length,2);
 s=s.replace(leaderMarker,leaderMarker+"globalThis.__railDebug=()=>({leader:boardScrollLeader?.matches('[data-board-horizontal-rail]')?'rail':boardScrollLeader?.className||null,connected:boardScrollLeader?.isConnected||false,remainingMs:boardScrollLeaderUntil-performance.now(),syncing:boardGroupScrollSyncing});");
 const render='function render(){';
 const preferences='async function readBoardGroupPreferences(snapshot){';
 assert.ok(s.includes(render)&&s.includes(preferences));
 return s.replace(render,render+"if(state.view==='board'&&!state.loading&&state.board?.items?.length==="+TOTAL+"){globalThis.__mounts++;globalThis.__themeAtMount=[...document.head.querySelectorAll('link[data-aps-board-team-theme],link[data-aps-board-essentials]')].filter(link=>!!link.sheet).length;}return renderFixture();}\nfunction renderFixture(){")
  .replace(preferences,preferences+"try{return await readPreferencesFixture(snapshot)}finally{globalThis.__preferencesDone++}}\nasync function readPreferencesFixture(snapshot){");
}
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
try{
 for(const width of [Number(process.env.WIDTH||1440)]){
 const context=await browser.newContext({viewport:{width,height:860},serviceWorkers:'block'});
 await context.addInitScript(({actor,email})=>{globalThis.__mounts=0;globalThis.__preferencesDone=0;globalThis.__themeAtMount=0;localStorage.setItem('apsyntra.crm.auth.v1',JSON.stringify({access_token:'disposable-signed-access',refresh_token:'disposable-signed-refresh',expires_at:Math.floor(Date.now()/1e3)+3600,user:{id:actor,email}}));},{actor,email});
 const calls=[],errors=[];let loaded=false;
 await context.route('**/*',async route=>{
  const req=route.request(), u=new URL(req.url());
  if(u.origin===origin){
   const path=resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!path.startsWith(root+sep))return route.abort();
   try{let bytes=assetMap.get(path)??await readFile(path);
    if(process.env.KEY_GUARD==='1'&&path.endsWith('/frontend/board/presentation/group-color.js'))bytes=await readFile('/tmp/board-group-color-key-guard.js');
    if(process.env.LOCAL_QUERY==='1'&&path.endsWith('/frontend/board/presentation/toolbar-search-sort.js'))bytes=await readFile('/tmp/toolbar-board-local-query.js');
    if(process.env.LOCAL_QUERY==='1'&&path.endsWith('/frontend/board/presentation/monday-board.css'))bytes=await readFile('/tmp/monday-board-local-query.css');
    if(process.env.STAGED_BOARD==='1'&&path.endsWith('/frontend/board/presentation/window.js'))bytes=await readFile('/tmp/window-board-staged.js');
    if(process.env.STAGED_BOARD==='1'&&path.endsWith('/frontend/board/presentation/presentation.js'))bytes=await readFile('/tmp/presentation-board-staged.js');
    // Delay Board-only styles independently of signed reads to exercise the
    // bounded readiness gate, rather than relying on cached network timing.
    if(/\/(monday-board|essential-columns|essential-monday)\.css$/.test(path))
     await new Promise(r=>setTimeout(r,120));
    return route.fulfill({status:200,contentType:mime[extname(path)]||'application/octet-stream',body:path.endsWith('/frontend/app.js')?instrument(source):bytes});
   }catch{return route.fulfill({status:404,body:'Local fixture asset unavailable'});}
  }
  if(!u.hostname.endsWith('.supabase.co'))return route.abort();
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,x-client-info'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  const rpc=u.pathname.match(/^\/rest\/v1\/rpc\/(.+)$/)?.[1];
  let args={};try{args=req.postDataJSON()||{}}catch{}
  if(rpc)calls.push({rpc,args,loaded});
  const mapped={
   wm_auth_access_context:{user_id:actor,workspace_id:workspaceId,profile:{id:actor,status:'active',platform_role:'member',email,display_name:'Fixture tester'}},
   wm_list_boards:args.p_status==='active'?catalog:[],
   wm_get_board_shell:{board,groups,columns,members:[]},
   wm_get_board_items_page:pageData,
   work_board_access:true,
   wm_board_ui_read:{board_id:boardId,revision:0,primary_label:'Item',tabs:[],column_labels:{}},
   wm_board_group_view_read:{board_id:boardId,groups:groups.map(g=>({group_id:g.id,collapsed:false,revision:1}))},
   wm_board_subitem_counts_v1:{board_id:boardId,counts:{[items[0].id]:3,[items[FIRST].id]:1}},
   wm_board_item_update_counts_v1:{boardId,counts:(args.p_item_ids||[]).map(itemId=>({itemId,count:'0',latestCreatedAt:null}))}
  };
  if(rpc==='wm_board_group_view_read')await new Promise(r=>setTimeout(r,120));
  const value=u.pathname==='/auth/v1/user'?{id:actor,email}:mapped[rpc]??false;
  return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(value)});
 });
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 try{
 await page.goto(origin+'/#/overview',{waitUntil:'domcontentloaded'});
 await page.locator('.shell').waitFor({timeout:15000});
 await page.waitForFunction(()=>document.querySelector('.main-content')?.textContent.includes('Synthetic populated Board'),null,{timeout:15000});
 loaded=true;
 
 const entryStart=await page.evaluate(b=>{window.__mounts=0;window.__preferencesDone=0;const t=performance.now();location.hash='#/boards/'+b;return t;},boardId);
 await page.waitForFunction(()=>window.__preferencesDone>0&&document.querySelector('[data-board-horizontal-rail-slot].is-scrollable'),null,{timeout:25000});
 const entryEnd=await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(performance.now())))));
 const actual=await page.evaluate(()=>({
  mounts:window.__mounts,themeAtMount:window.__themeAtMount,rows:document.querySelectorAll('table.board-table-custom tbody tr[aria-rowindex]').length,
  rail:document.querySelector('[data-board-horizontal-rail]')?.scrollWidth-document.querySelector('[data-board-horizontal-rail]')?.clientWidth,
  widest:Math.max(...[...document.querySelectorAll('.board-group-scroll')].map(e=>e.scrollWidth-e.clientWidth)),
  narrow:document.querySelector('table.board-table-custom')?.hasAttribute('data-mb-narrow-scroll')
 }));
 assert.equal(actual.mounts,1,'Matching signed group defaults must not remount the populated Board');
 assert.equal(actual.themeAtMount,4,'All Board-only styles must be ready at the first populated render');
 assert.equal(actual.rows,MOUNTED);
 assert.ok(Math.abs(actual.rail-actual.widest)<=1,'Rail must still cover the widest table');
 assert.equal(actual.narrow,width===390);
 if(process.env.LOCAL_QUERY==='1')assert.equal(await page.locator('[data-mb71-clear]').isVisible(),false);
 const cdp=await context.newCDPSession(page),query='Synthetic item 13',MATCH=items.filter(i=>i.title.includes(query)).length;
 await page.waitForFunction(()=>{const b=document.querySelector('[data-r135-count]');return b?.textContent==='3'&&!b.hidden&&b.getAttribute('aria-label')==='3 subitems'},null,{timeout:15000});
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 await page.locator('#search-board-items').focus();
 const styles=()=>page.evaluate(()=>{
  const el=document.querySelector('.mb71-search'),field=el.querySelector('.mb71-search-field'),input=el.querySelector('#search-board-items'),clear=el.querySelector('[data-mb71-clear]');
  const f=getComputedStyle(field),i=getComputedStyle(input),c=getComputedStyle(clear);
  return {width:el.getBoundingClientRect().width,height:field.getBoundingClientRect().height,background:f.backgroundColor,border:f.borderColor,inputFont:i.fontFamily,inputSize:i.fontSize,clearDisplay:c.display};
 });
 const emptyStyles=await styles();
 await page.keyboard.press('Tab');
 assert.equal(await page.evaluate(()=>document.activeElement?.hasAttribute('data-mb71-options')),true,'empty Clear must be skipped in keyboard tab order');
 await page.locator('#search-board-items').focus();
 await page.evaluate(()=>{window.samples=[];window.__burstOriginal=document.querySelector('#search-board-items');document.addEventListener('keydown',event=>{
   if(!event.isTrusted||event.target.id!=='search-board-items'||event.key.length!==1)return;
   const record={key:event.key,inputQueue:performance.now()-event.timeStamp};window.samples.push(record);
   requestAnimationFrame(()=>requestAnimationFrame(()=>record.inputToPaint=performance.now()-event.timeStamp));},true);});
 const dispatch=[],started=Date.now();
 for(const [i,ch] of [...query].entries())dispatch.push(new Promise((done,reject)=>setTimeout(async()=>{
  try {const timestamp=Date.now()/1000;await cdp.send('Input.dispatchKeyEvent',{type:'keyDown',key:ch,text:ch,unmodifiedText:ch,timestamp});await cdp.send('Input.dispatchKeyEvent',{type:'keyUp',key:ch,timestamp:Date.now()/1000});done();}catch(error){reject(error);}
 },i*180)));
 await Promise.all(dispatch);const lastDispatch=Date.now();
 await page.waitForFunction(({query,match})=>document.querySelector('#search-board-items')?.value===query&&document.querySelectorAll('table.board-table-custom tbody tr[aria-rowindex]').length===match,{query,match:MATCH},{timeout:35000});
 const resultLatency=Date.now()-lastDispatch;
 if(process.env.LOCAL_QUERY==='1')assert.equal(await page.locator('[data-mb71-clear]').isVisible(),true);
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const samples=await page.evaluate(()=>window.samples);
 assert.equal(samples.map(e=>e.key).join(''),query);assert.equal(samples.length,17);assert.ok(samples.every(e=>Number.isFinite(e.inputToPaint)));
 const stats=await page.evaluate(()=>({noopHits:window.__noopHits||0,stagedHits:window.__stagedHits||0,mounts:window.__mounts,focus:document.activeElement?.id,originalInputConnected:window.__burstOriginal.isConnected}));
 assert.equal(stats.focus,'search-board-items');
 const matchedIds=await page.locator('table.board-table-custom tbody tr[data-bulk-row]').evaluateAll(rows=>rows.map(r=>r.dataset.bulkRow));
 assert.deepEqual(matchedIds,items.filter(i=>i.title.toLowerCase().includes(query.toLowerCase())).map(i=>i.id),'exact result IDs/order');
 if(process.env.STAGED_BOARD==='1'){
  assert.ok(stats.noopHits>0&&stats.stagedHits>0,'actual native stage must execute');assert.equal(stats.originalInputConnected,true);
  await page.evaluate(()=>window.__queryRows=[...document.querySelectorAll('table.board-table-custom tbody tr[data-bulk-row]')]);
 }

 const queryStyles=await styles();
 await page.keyboard.press('Tab');
 assert.equal(await page.evaluate(()=>document.activeElement?.hasAttribute('data-mb71-clear')),true,'nonempty Clear must be focusable');
 const clearStarted=Date.now();await page.locator('[data-mb71-clear]').click();
 await page.waitForFunction(mounted=>document.querySelectorAll('table.board-table-custom tbody tr[aria-rowindex]').length===mounted,MOUNTED,{timeout:35000});
 const clearLatency=Date.now()-clearStarted;
 const restoredIds=await page.locator('table.board-table-custom tbody tr[data-bulk-row]').evaluateAll(rows=>rows.map(r=>r.dataset.bulkRow));
 assert.deepEqual(restoredIds,[...items.slice(0,Math.min(FIRST,48)),...items.slice(FIRST)].map(i=>i.id),'exact restored window IDs/order');
 const totalLogical=await page.evaluate(()=>[...document.querySelectorAll('table.board-table-custom')].reduce((n,table)=>n+(table.hasAttribute('aria-rowcount')?Number(table.getAttribute('aria-rowcount'))-1:table.querySelectorAll('tbody tr[data-bulk-row]').length),0));
 assert.equal(totalLogical,TOTAL);
 const retainedAfterClear=process.env.STAGED_BOARD==='1'?await page.evaluate(()=>({input:window.__burstOriginal===document.querySelector('#search-board-items'),rows:window.__queryRows.filter(r=>r.isConnected).length,stagedHits:window.__stagedHits})):null;
 if(retainedAfterClear){assert.equal(retainedAfterClear.input,true);assert.equal(retainedAfterClear.rows,9,'unchanged matching row nodes retained through clear');assert.ok(retainedAfterClear.stagedHits>=2);}

 if(process.env.LOCAL_QUERY==='1')assert.equal(await page.locator('[data-mb71-clear]').isVisible(),false);
 assert.equal(await page.evaluate(()=>document.activeElement?.id),'search-board-items');
 const clearedStyles=await styles();
 assert.deepEqual(clearedStyles,emptyStyles,'Clear must reproduce empty focused native control styling');
 await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>document.activeElement?.hasAttribute('data-mb71-options')),true,'cleared search Tab skips Clear');
 const verticalScroll=[];
 for(const offset of (TOTAL===138?[110,90,50,0]:[20,15,5,0])){
  const begin=await page.evaluate(({offset,groupId})=>{const body=document.querySelector('table[data-group-id="'+groupId+'"] tbody'),top=body.getBoundingClientRect().top+window.scrollY;
   const t=performance.now();window.scrollTo(0,offset===0?0:top+offset*36);return t;},{offset,groupId:groups[0].id});
  await page.waitForFunction(({offset,groupId})=>!!document.querySelector('table[data-group-id="'+groupId+'"] tbody tr[aria-rowindex="'+(offset+2)+'"]'),{offset,groupId:groups[0].id},{timeout:20000});
  const reachedId=await page.locator('table[data-group-id="'+groups[0].id+'"] tbody tr[aria-rowindex="'+(offset+2)+'"]').getAttribute('data-bulk-row');assert.equal(reachedId,items[offset].id);
  const end=await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(performance.now())))));verticalScroll.push(end-begin);
 }
 const p95=values=>values.sort((a,b)=>a-b)[Math.ceil(values.length*0.95)-1];
 console.log('ACTUAL_BOARD_NOOP_SCREEN '+JSON.stringify({mode:process.env.KEY_GUARD==='1'?'key-guard':process.env.LOCAL_QUERY==='1'?'local-query':process.env.STAGED_BOARD==='1'?'staged':process.env.PERF_APP_SOURCE?'candidate':'baseline',width,total:TOTAL,revision:process.env.REVISION,run:process.env.RUN,cpuBefore,cpuAfter:cpuSnapshot(),queueP95:p95(samples.map(e=>e.inputQueue)),eventToTwoFramesP95:p95(samples.map(e=>e.inputToPaint)),elapsedMs:Date.now()-started,entryMs:entryEnd-entryStart,resultLatency,clearLatency,verticalScroll,totalLogical,retainedAfterClear,emptyStyles,queryStyles,clearedStyles,...stats,samples}));
 // Focused diagnostic: inspect real layout, trusted event delivery and ownership.
 const sequence=process.env.RAIL_SEQUENCE||'original';
 const report={sequence,width,total:TOTAL,revision:process.env.REVISION,snapshots:[],stages:[]};
 await page.evaluate(()=>{
  const selector='[data-board-horizontal-rail],.board-group-scroll,.board-collapsed-rollup-scroll';
  const identify=e=>{const n=e?.nodeType===1?e:null;if(!n)return {tag:e?.nodeName||null};const scroller=n.closest(selector);return {tag:n.tagName,classes:typeof n.className==='string'?n.className.slice(0,200):null,scroller:scroller?.matches('[data-board-horizontal-rail]')?'rail':scroller?.className||null,scrollerIndex:scroller?[...document.querySelectorAll(selector)].indexOf(scroller):-1};};
  window.__railEvents=[];
  window.__railIdentify=identify;
  for(const type of ['pointerdown','wheel','scroll','focusin']){
   document.addEventListener(type,e=>{
    if(window.__railEvents.length>=350)return;
    if(type==='scroll'&&!e.target?.matches?.(selector)&&e.target!==document)return;
    const r={type,ts:performance.now(),eventTs:e.timeStamp,trusted:e.isTrusted,target:identify(e.target),x:e.clientX??null,y:e.clientY??null,deltaX:e.deltaX??null,deltaY:e.deltaY??null,deltaMode:e.deltaMode??null,defaultPrevented:e.defaultPrevented,leaderBefore:window.__railDebug?.(),left:e.target?.scrollLeft??null};
    window.__railEvents.push(r);queueMicrotask(()=>{r.leaderAfter=window.__railDebug?.();r.defaultPreventedAfter=e.defaultPrevented;});
   },{capture:true,passive:true});
  }
 });
 const snapshot=async(stage,point=null)=>{
  const state=await page.evaluate(({stage,point})=>{
   const selector='[data-board-horizontal-rail],.board-group-scroll,.board-collapsed-rollup-scroll';
   const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom};};
   const inspect=e=>{const c=getComputedStyle(e);return {identity:window.__railIdentify(e),rect:rect(e),left:e.scrollLeft,clientWidth:e.clientWidth,scrollWidth:e.scrollWidth,max:Math.max(0,e.scrollWidth-e.clientWidth),display:c.display,position:c.position,visibility:c.visibility,pointerEvents:c.pointerEvents,overflowX:c.overflowX,overflowY:c.overflowY};};
   const nodes=[...document.querySelectorAll(selector)].map(inspect);
   const slot=document.querySelector('[data-board-horizontal-rail-slot]');
   const hit=point?document.elementFromPoint(point.x,point.y):null;
   return {stage,ts:performance.now(),leader:window.__railDebug?.(),viewport:{width:innerWidth,height:innerHeight,scrollX,scrollY},active:window.__railIdentify(document.activeElement),slot:slot?inspect(slot):null,nodes,point,hit:point?window.__railIdentify(hit):null,hitRect:hit?rect(hit):null,eventCount:window.__railEvents.length};
  },{stage,point});report.snapshots.push(state);return state;
 };
 const edge=async(end)=>page.evaluate(end=>[...document.querySelectorAll('[data-board-horizontal-rail],.board-group-scroll')].every(e=>Math.abs(e.scrollLeft-(end?Math.max(0,e.scrollWidth-e.clientWidth):0))<=1),end);
 const rail=page.locator('[data-board-horizontal-rail]');
 const countState=await page.evaluate(({first,second,zero})=>[first,second,zero].map(id=>{const b=document.querySelector('[data-r135-count="'+id+'"]');return b&&{text:b.textContent,hidden:b.hidden,label:b.getAttribute('aria-label')};}),{first:items[0].id,second:items[FIRST].id,zero:items[1].id});
 assert.deepEqual(countState,[{text:'3',hidden:false,label:'3 subitems'},{text:'1',hidden:false,label:'1 subitem'},{text:'0',hidden:true,label:'0 subitems'}]);report.counts=countState;
 try {
  await snapshot('before-selection');
  if(sequence==='selected'){
   const selection=page.locator('[data-board-select-item="'+items[0].id+'"]');await selection.check();assert.equal(await selection.isChecked(),true);assert.equal(await selection.evaluate(el=>el.closest('tr').classList.contains('board-row-selected')),true);await snapshot('checked');await selection.uncheck();assert.equal(await selection.isChecked(),false);assert.equal(await selection.evaluate(el=>el.closest('tr').classList.contains('board-row-selected')),false);report.selectionRestored=true;
  }
  await snapshot('before-rail');
  if(sequence==='original'){
   await rail.evaluate(el=>el.scrollLeft=el.scrollWidth-el.clientWidth);
   await snapshot('programmatic-end-dispatch');
   await page.waitForTimeout(100);await snapshot('programmatic-end-100ms');
   await page.waitForTimeout(500);await snapshot('programmatic-end-600ms');
   report.originalSynced=await edge(true);
  }else{
   const box=await rail.boundingBox();assert.ok(box&&box.width>0&&box.height>0);
   const point={x:box.x+Math.min(20,box.width/2),y:box.y+box.height/2};
   await snapshot('exact-hosted-gesture-point',point);
   await page.mouse.move(point.x,point.y);await page.mouse.wheel(-10000,0);
   // Exact former preflight order: a reset predicate can already be true.
   await page.waitForFunction(()=>[...document.querySelectorAll('[data-board-horizontal-rail],.board-group-scroll')].every(e=>Math.abs(e.scrollLeft)<=1),null,{timeout:3000}).catch(e=>{report.stages.push({stage:'reset-timeout',error:e.message});});
   await snapshot('exact-reset-predicate',point);
   await page.mouse.wheel(10000,0);await snapshot('exact-right-dispatch',point);
   for(const delay of [100,250,750,1900]){await page.waitForTimeout(delay);await snapshot('exact-right+'+delay+'ms',point);}
   report.exactTrustedSynced=await edge(true);
   const hits=await page.evaluate(()=>{
    const e=document.querySelector('[data-board-horizontal-rail]'),r=e.getBoundingClientRect(),out=[];
    const l=Math.max(0,r.left),t=Math.max(0,r.top),right=Math.min(innerWidth-1,r.right),bottom=Math.min(innerHeight-1,r.bottom);
    if(right<=l||bottom<=t)return out;
    for(const fx of [.15,.5,.85])for(const fy of [.15,.5,.85]){const x=l+(right-l)*fx,y=t+(bottom-t)*fy,n=document.elementFromPoint(x,y);out.push({x,y,hit:window.__railIdentify(n),railHit:!!n?.closest('[data-board-horizontal-rail]')});}
    return out;
   });report.hitCandidates=hits;
   const hit=hits.find(h=>h.railHit);
   if(hit){
    await page.mouse.move(hit.x,hit.y);await snapshot('verified-hit-before-wheel',hit);
    // Controlled independent gesture: observe delivered wheel and settle before advancing.
    const before=await page.evaluate(()=>window.__railEvents.length);
    await page.mouse.wheel(-10000,0);
    await page.waitForFunction(n=>window.__railEvents.slice(n).some(e=>e.type==='wheel'&&e.trusted&&e.target.scroller==='rail'&&e.deltaX<0),before,{timeout:3000}).catch(e=>{report.stages.push({stage:'verified-reset-wheel-not-observed',error:e.message});});
    await page.waitForTimeout(300);await snapshot('verified-reset-300ms',hit);
    report.verifiedResetSynced=await edge(false);
    const beforeRight=await page.evaluate(()=>window.__railEvents.length);
    await page.mouse.wheel(10000,0);
    await page.waitForFunction(n=>window.__railEvents.slice(n).some(e=>e.type==='wheel'&&e.trusted&&e.target.scroller==='rail'&&e.deltaX>0),beforeRight,{timeout:3000}).catch(e=>{report.stages.push({stage:'verified-right-wheel-not-observed',error:e.message});});
    for(const delay of [100,250,750,1900]){await page.waitForTimeout(delay);await snapshot('verified-right+'+delay+'ms',hit);}
    report.verifiedTrustedSynced=await edge(true);
   }
  }
 }catch(e){report.error=e.message;throw e;}finally{
  report.events=await page.evaluate(()=>window.__railEvents);console.log('RAIL_DIAGNOSTIC '+JSON.stringify(report));
 }
 const reads=calls.filter(x=>x.loaded).map(x=>x.rpc);
 for(const name of ['wm_get_board_shell','wm_get_board_items_page','wm_board_group_view_read'])assert.equal(reads.filter(r=>r===name).length,1,name);
 assert.ok(!reads.some(name=>/wm_board_group_view_set|wm_set_board_cell|wm_create|wm_delete|wm_board_group_cas/.test(name)),reads.join(','));
 assert.deepEqual(errors,[]);
 await page.evaluate(()=>location.hash='#/overview');
 await page.waitForFunction(()=>!document.head.querySelector('link[data-aps-board-team-theme],link[data-aps-board-essentials]'));
 assert.equal(await page.locator('link[data-aps-board-team-theme],link[data-aps-board-essentials]').count(),0);
 console.log('BOARD_TEAM_LAYOUT_MOUNT_PASS '+JSON.stringify({width,...actual,reads:reads.length,rpcCounts:Object.fromEntries([...new Set(reads)].sort().map(name=>[name,reads.filter(r=>r===name).length]))}));
 }catch(e){console.log('FIXTURE_FAILURE',e.message,JSON.stringify(calls.slice(-25).map(x=>x.rpc)),errors);throw e}finally{await context.close();}
 }
}finally{await browser.close();}
