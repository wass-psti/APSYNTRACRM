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
 for(const width of [1440,390]){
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
 await page.locator('[data-board-horizontal-rail]').evaluate(el=>el.scrollLeft=el.scrollWidth-el.clientWidth);
 await page.waitForFunction(()=>[...document.querySelectorAll('.board-group-scroll')].every(e=>e.scrollLeft>=Math.max(0,e.scrollWidth-e.clientWidth)-1));
 await page.evaluate(()=>location.hash='#/overview');
 await page.waitForFunction(()=>!document.head.querySelector('link[data-aps-board-team-theme],link[data-aps-board-essentials]'));
 assert.equal(await page.locator('link[data-aps-board-team-theme],link[data-aps-board-essentials]').count(),0);
 console.log('BOARD_TEAM_LAYOUT_MOUNT_PASS '+JSON.stringify({width,...actual,reads:reads.length}));
 }catch(e){console.log('FIXTURE_FAILURE',e.message,JSON.stringify(calls.slice(-25).map(x=>x.rpc)),errors);throw e}finally{await context.close();}
 }
}finally{await browser.close();}
