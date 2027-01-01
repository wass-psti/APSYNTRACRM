/** Full CRM entry, production-shaped synthetic Board and real browser layout. No live credentials or network. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
import {chromium} from 'playwright';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../frontend/workspace-identity.js';
const origin='http://localhost', root=process.cwd(), id=n=>'12345678-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(1),boardId=id(2),email='perf-fixture@example.invalid',stamp='2026-12-29T10:00:00Z';
const board={id:boardId,workspace_id:workspaceId,name:'Synthetic populated Board',status:'active',archived_at:null,trashed_at:null,updated_at:stamp,item_count:138};
const groups=[{id:id(3),board_id:boardId,title:'Synthetic group A',position:0},{id:id(4),board_id:boardId,title:'Synthetic group B',position:1}];
const columns=Array.from({length:12},(_,i)=>({id:id(10+i),board_id:boardId,name:'Field '+i,data_type:i<8?'text':'number',column_key:'custom:field-'+i,position:i,system_key:null,visible:true,config:{}}));
const items=Array.from({length:138},(_,i)=>({id:id(100+i),board_id:boardId,group_id:groups[i<130?0:1].id,title:'Synthetic item '+i,position:i+1,archived_at:null,created_at:stamp,updated_at:stamp,status:'not_started'}));
const values=items.flatMap((item,i)=>columns.filter((c,j)=>(i+j)%12<5).map((column,j)=>({item_id:item.id,column_id:column.id,value:column.data_type==='number'?i+j:'Fixture text '+i+'-'+j})));
const catalog=[board,...Array.from({length:260},(_,i)=>({...board,id:id(1000+i),name:'Synthetic board '+i,item_count:0}))];
const pageData={items,values,has_more:false,next_cursor:null,counts:{total_count:138,active_count:138,archived_count:0,groups:groups.map((g,i)=>({group_id:g.id,total_count:i===0?130:8,active_count:i===0?130:8,archived_count:0}))}};
const source=await readFile(process.env.PERF_APP_SOURCE||'frontend/app.js','utf8');
// Instrument only the full render and the signed preference completion in
// this isolated HTTP fixture; production sources are unchanged.
function instrument(s){
 const render='function render(){';
 const preferences='async function readBoardGroupPreferences(snapshot){';
 assert.ok(s.includes(render)&&s.includes(preferences));
 return s.replace(render,render+"if(state.view==='board'&&!state.loading&&state.board?.items?.length===138){globalThis.__mounts++;globalThis.__themeAtMount=[...document.head.querySelectorAll('link[data-aps-board-team-theme],link[data-aps-board-essentials]')].filter(link=>!!link.sheet).length;}return renderFixture();}\nfunction renderFixture(){")
  .replace(preferences,preferences+"try{return await readPreferencesFixture(snapshot)}finally{globalThis.__preferencesDone++}}\nasync function readPreferencesFixture(snapshot){");
}
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
try{
 for(const [width,selectionRegression] of [[1440,false],[390,false],[390,true]]){
 const context=await browser.newContext({viewport:{width,height:860},serviceWorkers:'block'});
 await context.addInitScript(({actor,email})=>{globalThis.__mounts=0;globalThis.__preferencesDone=0;globalThis.__themeAtMount=0;localStorage.setItem('apsyntra.crm.auth.v1',JSON.stringify({access_token:'disposable-signed-access',refresh_token:'disposable-signed-refresh',expires_at:Math.floor(Date.now()/1e3)+3600,user:{id:actor,email}}));},{actor,email});
 const calls=[],errors=[];let loaded=false;
 await context.route('**/*',async route=>{
  const req=route.request(), u=new URL(req.url());
  if(u.origin===origin){
   const path=resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!path.startsWith(root+sep))return route.abort();
   try{const bytes=await readFile(path);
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
   wm_board_subitem_counts_v1:{board_id:boardId,counts:{[items[0].id]:3,[items[130].id]:1}},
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
 
 await page.evaluate(b=>{window.__mounts=0;window.__preferencesDone=0;location.hash='#/boards/'+b;},boardId);
 await page.waitForFunction(()=>window.__preferencesDone>0&&document.querySelector('[data-board-horizontal-rail-slot].is-scrollable'),null,{timeout:25000});
 const actual=await page.evaluate(()=>({
  mounts:window.__mounts,themeAtMount:window.__themeAtMount,rows:document.querySelectorAll('table.board-table-custom tbody tr[aria-rowindex]').length,
  rail:document.querySelector('[data-board-horizontal-rail]')?.scrollWidth-document.querySelector('[data-board-horizontal-rail]')?.clientWidth,
  widest:Math.max(...[...document.querySelectorAll('.board-group-scroll')].map(e=>e.scrollWidth-e.clientWidth)),
  narrow:document.querySelector('table.board-table-custom')?.hasAttribute('data-mb-narrow-scroll')
 }));
 assert.equal(actual.mounts,1,'Matching signed group defaults must not remount the populated Board');
 assert.equal(actual.themeAtMount,4,'All Board-only styles must be ready at the first populated render');
 assert.equal(actual.rows,56);
 assert.ok(Math.abs(actual.rail-actual.widest)<=1,'Rail must still cover the widest table');
 assert.equal(actual.narrow,false); // the phone's name column is narrow enough to stay pinned
 const reads=calls.filter(x=>x.loaded).map(x=>x.rpc);
 for(const name of ['wm_get_board_shell','wm_get_board_items_page','wm_board_group_view_read'])assert.equal(reads.filter(r=>r===name).length,1,name);
 assert.ok(!reads.some(name=>/wm_board_group_view_set|wm_set_board_cell|wm_create|wm_delete|wm_board_group_cas/.test(name)),reads.join(','));
 assert.deepEqual(errors,[]);
 // Preserve the original rail-to-maximum test in its own original lifecycle.
 // The selection regression starts with a fresh mobile page and real keyboard rail gestures.
 if(!selectionRegression){
  await page.locator('[data-board-horizontal-rail]').evaluate(el=>el.scrollLeft=el.scrollWidth-el.clientWidth);
  await page.waitForFunction(()=>[...document.querySelectorAll('.board-group-scroll')].every(e=>e.scrollLeft>=Math.max(0,e.scrollWidth-e.clientWidth)-1));
 }
 // On a narrow Board, blurring an expanded Search/Options control must
 // not reflow the toolbar and retarget a real pointer click to another row.
 if(selectionRegression){
  const input=page.locator('#search-board-items'),selection=page.locator('[data-board-select-item="'+items[0].id+'"]');
  await page.waitForFunction(()=>{const b=document.querySelector('[data-r135-count]');return b?.textContent==='3'&&!b.hidden&&b.getAttribute('aria-label')==='3 subitems';});
  assert.equal(await input.inputValue(),'');
  await input.focus();
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement?.hasAttribute('data-mb71-options')),true,'Empty Clear is skipped in the tab order');
  const geometry=()=>selection.evaluate(checkbox=>{
   const host=document.querySelector('.mb71-search'),field=host.querySelector('.mb71-search-field'),toolbar=host.closest('.board-customize-toolbar');
   const rect=e=>e.getBoundingClientRect();
   return {checkboxY:rect(checkbox).y,rowY:rect(checkbox.closest('tr')).y,hostWidth:rect(host).width,hostRight:rect(host).right,fieldWidth:rect(field).width,toolbarHeight:rect(toolbar).height};
  });
  const before=await geometry();
  await selection.evaluate(el=>{window.__trustedSelectionChanges=0;el.addEventListener('change',event=>{if(event.isTrusted)window.__trustedSelectionChanges++;});});
  await selection.click();
  await page.waitForFunction(itemId=>{const el=document.querySelector('[data-board-select-item="'+itemId+'"]');return el?.checked&&el.closest('tr').classList.contains('board-row-selected');},items[0].id,{timeout:2000});
  assert.equal(await page.evaluate(()=>window.__trustedSelectionChanges),1,'One trusted change for the intended row');
  const after=await geometry();
  assert.ok(Math.abs(after.checkboxY-before.checkboxY)<=1,'Checkbox stays under the pointer');
  assert.ok(Math.abs(after.rowY-before.rowY)<=1,'Row stays in place');
  assert.equal(after.hostWidth,before.hostWidth,'Reserved mobile search footprint');
  assert.equal(after.toolbarHeight,before.toolbarHeight,'Toolbar height remains stable');
  assert.equal(after.fieldWidth,86,'Compact idle search appearance');
  assert.ok(after.hostRight<=width,'No horizontal viewport overflow');
  const rail=page.locator('[data-board-horizontal-rail]');
  const offsets=()=>page.evaluate(()=>[...document.querySelectorAll('[data-board-horizontal-rail],.board-group-scroll')].map(e=>({left:e.scrollLeft,max:e.scrollWidth-e.clientWidth})));
  const waitOffset=async expected=>{
   try{await page.waitForFunction(x=>[...document.querySelectorAll('[data-board-horizontal-rail],.board-group-scroll')].every(e=>e.scrollLeft===Math.min(x,e.scrollWidth-e.clientWidth)),expected,{timeout:4000});}
   catch(error){console.error('BOARD_RAIL_OFFSETS',JSON.stringify(await offsets()),'expected',expected);throw error;}
  };
  // Real keyboard presses: verify exact synchronization on each step and
  // reversal, including a second pair to catch queued scroll-event echoes.
  await waitOffset(0);
  for(const expected of [40,0,40,0]){
   await rail.press(expected?'ArrowRight':'ArrowLeft');
   await waitOffset(expected);
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   assert.ok((await offsets()).every(e=>e.left===Math.min(expected,e.max)),'Keyboard rail settles at the exact shared offset');
  }
  assert.equal(await selection.isChecked(),true,'Horizontal scrolling retains selection');
  await selection.press('Space');
  assert.equal(await selection.isChecked(),false,'Keyboard restores selection');
  const counts=await page.evaluate(itemIds=>itemIds.map(itemId=>{const b=document.querySelector('[data-r135-count="'+itemId+'"]');return b&&{text:b.textContent,hidden:b.hidden,label:b.getAttribute('aria-label')};}),[items[0].id,items[130].id,items[1].id]);
  assert.deepEqual(counts,[{text:'3',hidden:false,label:'3 subitems'},{text:'1',hidden:false,label:'1 subitem'},{text:'0',hidden:true,label:'0 subitems'}]);
  const gestureReads=calls.filter(x=>x.loaded).map(x=>x.rpc);
  for(const name of ['wm_get_board_shell','wm_get_board_items_page','wm_board_group_view_read'])assert.equal(gestureReads.filter(r=>r===name).length,1,name);
  assert.ok(!gestureReads.some(name=>/wm_board_group_view_set|wm_set_board_cell|wm_create|wm_delete|wm_board_group_cas/.test(name)),gestureReads.join(','));
  assert.deepEqual(errors,[]);
  console.log('BOARD_MOBILE_SEARCH_SELECTION_PASS '+JSON.stringify({before,after,coreReads:3,counts}));
 }
 await page.evaluate(()=>location.hash='#/overview');
 await page.waitForFunction(()=>!document.head.querySelector('link[data-aps-board-team-theme],link[data-aps-board-essentials]'));
 assert.equal(await page.locator('link[data-aps-board-team-theme],link[data-aps-board-essentials]').count(),0);
 console.log('BOARD_TEAM_LAYOUT_MOUNT_PASS '+JSON.stringify({width,...actual,reads:reads.length}));
 }catch(e){console.log('FIXTURE_FAILURE',e.message,JSON.stringify(calls.slice(-25).map(x=>x.rpc)),errors);throw e}finally{await context.close();}
 }
}finally{await browser.close();}
