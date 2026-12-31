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
 // Focused mobile-sized pointer retargeting / DOM identity diagnostic.
 const report={width,total:TOTAL,revision:process.env.REVISION,control:process.env.SELECTION_CONTROL||'immediate',stages:[]};
 const itemId=items[0].id,selection=page.locator('[data-board-select-item="'+itemId+'"]');
 await page.evaluate(id=>{
  const selector='[data-board-select-item="'+id+'"]',rowSelector='tr[data-bulk-row="'+id+'"]';
  const identities=new WeakMap();let next=1;const identity=n=>{if(!n)return null;if(!identities.has(n))identities.set(n,next++);return identities.get(n);};
  const info=n=>{if(!n)return null;const e=n.nodeType===1?n:null,r=e?.getBoundingClientRect?.();return {id:identity(n),tag:n.nodeName,connected:n.isConnected,classes:typeof e?.className==='string'?e.className.slice(0,100):null,checked:e?.checked??null,rect:r?{x:r.x,y:r.y,w:r.width,h:r.height}:null};};
  const current=()=>({checkbox:info(document.querySelector(selector)),row:info(document.querySelector(rowSelector)),active:info(document.activeElement),scrollY,scrollX});
  window.__selectionEvents=[];window.__selectionSnapshot=stage=>{const r={stage,t:performance.now(),...current()};window.__selectionEvents.push(r);return r;};
  const push=r=>{if(window.__selectionEvents.length<250)window.__selectionEvents.push(r);};
  for(const type of ['pointerdown','pointerup','click','change','input','focusout','focusin','scroll','keydown'])for(const capture of [true,false])document.addEventListener(type,e=>{
   const relevant=e.target===document||e.target?.closest?.('.aps-board-shell');if(!relevant)return;
   const target=e.target;push({type,capture,t:performance.now(),eventTs:e.timeStamp,phase:e.eventPhase,trusted:e.isTrusted,x:e.clientX??null,y:e.clientY??null,key:e.key??null,pointerType:e.pointerType??null,defaultPrevented:e.defaultPrevented,target:info(target),...current()});
   if(capture&&['pointerdown','pointerup','click','change'].includes(type))setTimeout(()=>push({type:type+'-post-dispatch',t:performance.now(),defaultPrevented:e.defaultPrevented,target:info(target),...current()}),0);
  },{capture,passive:true});
  const observer=new MutationObserver(records=>{for(const m of records){const find=(n,sel)=>n.nodeType===1?(n.matches(sel)?n:n.querySelector(sel)):null;
   const removed=[...m.removedNodes].map(n=>find(n,selector)).filter(Boolean),added=[...m.addedNodes].map(n=>find(n,selector)).filter(Boolean);
   if(removed.length||added.length)push({type:'checkbox-childlist-replacement',t:performance.now(),parent:info(m.target),removed:removed.map(info),added:added.map(info),...current()});
  }});observer.observe(document.querySelector('.aps-board-shell'),{childList:true,subtree:true});window.__selectionDisconnect=()=>observer.disconnect();
 },itemId);
 const stage=async(name)=>report.stages.push(await page.evaluate(name=>window.__selectionSnapshot(name),name));
 const countState=await page.evaluate(({first,second,zero})=>[first,second,zero].map(id=>{const b=document.querySelector('[data-r135-count="'+id+'"]');return b&&{text:b.textContent,hidden:b.hidden,label:b.getAttribute('aria-label')};}),{first:items[0].id,second:items[FIRST].id,zero:items[1].id});
 assert.deepEqual(countState,[{text:'3',hidden:false,label:'3 subitems'},{text:'1',hidden:false,label:'1 subitem'},{text:'0',hidden:true,label:'0 subitems'}]);report.counts=countState;
 try{
  await stage('before-pointer');
  if(report.control==='idle'){
   const box=await selection.boundingBox();assert.ok(box);await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.waitForTimeout(300);await stage('idle-no-selection-control');
  }
  try{await selection.click();await stage('after-pointer-click');
   await page.waitForFunction(id=>{const el=document.querySelector('[data-board-select-item="'+id+'"]');return el?.checked&&el.closest('tr').classList.contains('board-row-selected');},itemId,{timeout:1500});report.pointerSelected=true;
  }catch(e){report.pointerSelected=false;report.pointerError=e.message;}
  await stage('pointer-result');
  if(!await selection.isChecked())await selection.press('Space');
  try{await page.waitForFunction(id=>{const el=document.querySelector('[data-board-select-item="'+id+'"]');return el?.checked&&el.closest('tr').classList.contains('board-row-selected');},itemId,{timeout:1500});report.keyboardSelected=true;}catch(e){report.keyboardSelected=false;report.keyboardError=e.message;}
  await stage('keyboard-result');
  if(await selection.isChecked())await selection.press('Space');report.restored=!await selection.isChecked();await stage('restored');
 }finally{report.events=await page.evaluate(()=>{window.__selectionDisconnect();return window.__selectionEvents;});console.log('SELECTION_RETARGET_DIAGNOSTIC '+JSON.stringify(report));}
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
