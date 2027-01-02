/** Exercise the real CRM entry with disposable HTTP fixtures, never a live account. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
import {MATERIAL_SOURCING_BOARD_ID as boardId, MATERIAL_SOURCING_GROUP} from '../frontend/material-sourcing-schema-plan.js';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../frontend/workspace-identity.js';

const actor='11111111-1111-4111-8111-111111111111';
const email='material-tester@example.invalid';
const itemId='22222222-2222-4222-8222-222222222222';
const recordId='33333333-3333-4333-8333-333333333333';
const group={...MATERIAL_SOURCING_GROUP,board_id:boardId,position:0};
const board={id:boardId,workspace_id:workspaceId,name:'Material Request Hub',status:'active'};
const column={id:'915dea1d-1020-4145-b92b-2d3e6c9e8d9d',name:'Quantity',data_type:'number',column_key:'quantity',position:0,system_key:null,visible:true};
const row={id:itemId,board_id:boardId,group_id:group.id,title:'Disposable Material 01',position:1,
 archived_at:null,created_at:'2026-12-17T10:00:00Z',updated_at:'2026-12-17T10:00:00Z'};
const second={...row,id:'22222222-2222-4222-8222-222222222233',title:'Another disposable material',position:2};
const sourceColumn={...column,id:'df7cd0aa-b8cf-4270-bda3-74d8a77ee391',name:'Source Type',data_type:'dropdown',column_key:'custom:source',position:1};
const columns=[column,sourceColumn];
const itemPage={items:[row,second],values:[
 {item_id:itemId,column_id:column.id,value:7},{item_id:second.id,column_id:column.id,value:3},
 {item_id:itemId,column_id:sourceColumn.id,value:'Local'},{item_id:second.id,column_id:sourceColumn.id,value:'Import'},
],has_more:false,next_cursor:null};
const type={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml'};
const root=process.cwd();
const screenshots=process.env.MATERIAL_SCREENSHOTS;
if(screenshots)await mkdir(screenshots,{recursive:true});
function traceReplace(source,needle,replacement){
 assert.equal(source.split(needle).length,2,'Exact diagnostic hook must match once');
 return source.replace(needle,replacement);
}
function traceInsert(source,needle,insertion){
 assert.equal(source.split(needle).length,2,'Exact diagnostic hook must match once');
 return source.replace(needle,needle+insertion);
}
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  const file=resolve(root,'.'+(path==='/'?'/index.html':path));
  assert.ok(file.startsWith(root+sep));
  let bytes=await readFile(file);
  if(path==='/frontend/app.js'){
   const source=bytes.toString();
   const loader='async function loadBoard(boardId,tab,draftType=null,draftEditId=null,nativeContext=null){';
   assert.equal(source.split(loader).length,2);
   bytes=traceInsert(source,loader,'\n globalThis.materialTestLegacyCalls.push({boardId,tab});');
   bytes=traceInsert(bytes," mountedSourcingReads.set(host,generation);",
    "\n globalThis.materialTestRecord('operational-mount',host,{force,pricingOnly,previous:!!previous,generation:globalThis.materialTestIdentity(generation),caller:(new Error().stack||'').split('\\n').slice(2,8).map(frame=>frame.replace(/\\?[^)]*/g,''))});"); 
  }else if(path==='/frontend/apps/MaterialSourcing/native-screen.js'){
   bytes=traceInsert(bytes.toString(),'export async function loadOperationalCommercial(host,scope){',
    "\n const traceLoadId=globalThis.materialTestIdentity(scope); globalThis.materialTestRecord('commercial-load-start',host,{load:traceLoadId});");
   bytes=traceInsert(bytes,'    const itemIds=[...new Set(pending.map(row=>row.itemId.toLowerCase()))];',
    "\n globalThis.materialTestRecord('commercial-batch-auth-start',host,{load:traceLoadId,count:itemIds.length});");
   bytes=traceReplace(bytes,'readProtectedSourcingItems({...scope,itemIds})','readProtectedSourcingItems({...scope,itemIds,diagnosticLoadId:traceLoadId})');
  }else if(path==='/frontend/material-sourcing-application.js'){
   bytes=traceReplace(bytes.toString(),'export async function readProtectedSourcingItems({api,auth,boardId,workspaceId,itemIds}){','export async function readProtectedSourcingItems({api,auth,boardId,workspaceId,itemIds,diagnosticLoadId}){');
   bytes=traceInsert(bytes,' const actor=await authorizeMaterialSourcingViewer(input);\n const signedToken=auth.accessToken;',
    "\n globalThis.materialTestRecord('commercial-auth-complete',null,{load:diagnosticLoadId,count:ids.length});");
  }
  res.writeHead(200,{'Content-Type':type[extname(file)]||'application/octet-stream'}).end(bytes);
 }catch{res.writeHead(404).end();}
});
let browser;
try{
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true});
 const results=[];
 const layouts=['requestor','board-authorized'].flatMap(mode=>['react','fallback'].map(renderer=>[mode,'#/material-sourcing',renderer]));
 for(const [mode,hash,layout] of [
  ['requestor','#/material-sourcing'],
  ['requestor','#/material-sourcing/add'],
  ['requestor','#/boards/'+boardId+'/sourcing'],
  ['requestor','#/boards/'+boardId+'/native/materials/'+recordId],
  ['board-authorized','#/material-sourcing'],
  ['denied','#/material-sourcing'],
  ...layouts,
 ]){
  const context=await browser.newContext({serviceWorkers:'block',hasTouch:!!layout});
  await context.addInitScript(({actor,email})=>{
   globalThis.materialTestLegacyCalls=[];
   const trace=[],identities=new WeakMap();let nextIdentity=0;
   globalThis.materialTestIdentity=value=>{
    if(!identities.has(value))identities.set(value,++nextIdentity);
    return identities.get(value);
   };
   globalThis.materialTestTrace=trace;
   globalThis.materialTestRecord=(type,host,details={})=>{
    trace.push({type,at:performance.timeOrigin+performance.now(),
     host:host?globalThis.materialTestIdentity(host):null,...details});
   };
   for(const type of ['pointerdown','keydown','click','change','touchstart']){
    document.addEventListener(type,event=>{
     const target=event.target?.closest?.('.ms-native-table-mode,[data-action="mrh-native-sort"]');
     if(!target)return;
     globalThis.materialTestRecord('interaction-'+type,target.closest('.ms-native-sourcing'),{
      control:target.matches('[data-action="mrh-native-sort"]')?'sort':'display-toggle'});
    },{capture:true,passive:true});
   }
   localStorage.setItem('apsyntra.crm.auth.v1',JSON.stringify({access_token:'disposable-signed-access',
    refresh_token:'disposable-signed-refresh',expires_at:Math.floor(Date.now()/1e3)+3600,user:{id:actor,email}}));
  },{actor,email});
  const calls=[],errors=[],networkTrace=[],routeTrace=[],windows=[];
  await context.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin===origin){
    if(layout==='fallback'&&url.pathname.endsWith('/material-registry-react-host.js')&&url.pathname.includes('/generated/'))return route.abort();
    return route.continue();
   }
   if(!url.hostname.endsWith('.supabase.co'))return route.abort();
   const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers':'apikey,authorization,content-type,x-client-info'};
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   const rpc=url.pathname.match(/^\/rest\/v1\/rpc\/(.+)$/)?.[1];
   if(rpc){calls.push(rpc);routeTrace.push({rpc,index:calls.length-1,at:Date.now(),method:req.method()});}
   if(rpc==='mrh_native_ordinary_page')assert.equal(req.headers().authorization,'Bearer disposable-signed-access');
   const privileged=mode==='board-authorized', role=privileged?'ADMIN':'REQUESTOR';
   const values={
    wm_auth_access_context:{user_id:actor,workspace_id:workspaceId,profile:{id:actor,status:'active',platform_role:'member',email}},
    wm_list_boards:[board],
    mrh_native_ordinary_page:{...itemPage,contract:'mrh-native-ordinary-v1',userId:actor,workspaceId,role,boardView:privileged,
     board,groups:[group],columns,counts:{total_count:2,active_count:2,archived_count:0}},
    material_request_hub_bootstrap:{workspaceId,role,registerCreate:!privileged,capabilities:['view','create','edit','comment','attach']},
    material_request_hub_get_request:{id:recordId,title:'Disposable request detail'},
    wm_get_board_shell:{board,groups:[group],columns,members:[]},
    wm_get_board_items_page:itemPage,
    work_board_access:privileged,
    wm_board_ui_read:{board_id:boardId,revision:0,primary_label:'Part number',tabs:[],column_labels:{}},
   };
   const denied=mode==='denied'&&rpc==='mrh_native_ordinary_page';
   const value=denied?{message:'Fixture access denied',code:'42501'}:
    url.pathname==='/auth/v1/user'?{id:actor,email}:values[rpc]??false;
   return route.fulfill({status:denied?403:200,headers,contentType:'application/json',body:JSON.stringify(value)});
  });
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  // Chromium gives actual request initiation, not the later route-intercept timestamp.
  const cdp=await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Debugger.enable');
  await cdp.send('Debugger.setAsyncCallStackDepth',{maxDepth:8});
  cdp.on('Network.requestWillBeSent',event=>{
   const rpc=new URL(event.request.url).pathname.match(/^\/rest\/v1\/rpc\/(.+)$/)?.[1];
   if(!rpc||!(/^(mrh_|material_request_hub_|wm_get_board_|wm_auth_access_context|work_board_access)/.test(rpc)))return;
   const chain=[];let stack=event.initiator.stack;
   while(stack&&chain.length<8){
    chain.push({description:stack.description||'',frames:stack.callFrames.slice(0,12).map(frame=>({
     functionName:frame.functionName,source:frame.url.split('?')[0],line:frame.lineNumber+1,column:frame.columnNumber+1}))});
    stack=stack.parent;
   }
   networkTrace.push({rpc,at:event.wallTime*1000,monotonic:event.timestamp,method:event.request.method,
    initiator:event.initiator.type,stack:chain});
  });
  try{
   await page.goto(origin+'/'+hash,{waitUntil:'domcontentloaded'});
   const marker=mode==='denied'?page.getByText('Access denied by your workspace permissions.',{exact:true}):
    hash.endsWith(recordId)?page.getByRole('heading',{name:'Disposable request detail'}):
    hash.endsWith('/add')?page.locator('#mrh-add-material-form'):
    page.getByText('Disposable Material 01',{exact:true}).first();
   await marker.waitFor({timeout:12000});
   assert.deepEqual(await page.evaluate(()=>globalThis.materialTestLegacyCalls),[]);
   assert.ok(calls.includes('mrh_native_ordinary_page'));
   assert.equal(calls.includes('wm_get_board_shell'),mode==='board-authorized');
   if(hash.endsWith(recordId))assert.ok(calls.includes('material_request_hub_get_request'));
   if(layout){
    await page.locator('.ms-native-table-scroll').waitFor();
    await page.waitForFunction(()=>[...document.styleSheets].some(sheet=>sheet.href?.includes('/native-screen.css')));
    const table=page.locator('.ms-native-table');
    const rows=table.locator('tr[data-ms-item]');
    const renderer=layout==='react';
    if(renderer)await page.locator('[data-ms-react-table]').waitFor();
    assert.equal(await table.evaluate(el=>el.hasAttribute('data-ms-react-table')),renderer);
    // Sample one mounted register across consecutive animation frames. The fallback
    // renderer may replace it as authorized scope/pricing reads finish. Keep the
    // original assertions on a stable snapshot rather than stale locator handles.
    const sampleGeometry=async({width,theme})=>{
     function sample(){
      if(innerWidth!==width||document.documentElement.dataset.apsMondayTheme!==theme)return null;
      const startup=document.getElementById('apsyntra-init');
      if(startup&&startup.getAttribute('aria-hidden')!=='true')return null;
      const tables=document.querySelectorAll('.ms-native-table');
      if(tables.length!==1)return null;
      const el=tables[0],scroll=el.parentElement,region=el.closest('.ms-native-sourcing');
      if(!el.isConnected||!scroll?.matches('.ms-native-table-scroll')||!region)return null;
      const rect=node=>{const r=node.getBoundingClientRect();return [r.left,r.top,r.width,r.height];};
      const visible=node=>node?.isConnected&&node.getClientRects().length&&getComputedStyle(node).visibility!=='hidden'&&node.getBoundingClientRect().width>0&&node.getBoundingClientRect().height>0;
      const rows=[...el.querySelectorAll('tbody tr[data-ms-item]')];
      const headings=[...el.querySelectorAll('thead th')];
      const shown=headings.filter(th=>th.getClientRects().length);
      if(!visible(el)||!visible(scroll)||!rows.length||!rows.every(visible)||!shown.length||!shown.every(visible))return null;
      const bounds=scroll.getBoundingClientRect();
      const contained=shown.filter(th=>{
       const r=th.getBoundingClientRect();return r.left>=bounds.left-1&&r.right<=bounds.right+1;
      }).map(th=>th.dataset.msCol);
      const actionElements=[...rows[0].querySelectorAll(':is(.mrh-part-link,.ms-native-read)')];
      const actions=actionElements.map(action=>({
       height:visible(action)?action.getBoundingClientRect().height:null,
       scrollWidth:action.scrollWidth,width:action.clientWidth
      }));
      const edges=[...region.querySelectorAll('.ms-native-table-caption,.ms-native-archived > summary')];
      const nodes=[el,scroll,...rows,...headings,...actionElements,...edges];
      const geometry={visible:shown.length,total:headings.length,contained,scrollWidth:scroll.scrollWidth,width:scroll.clientWidth,
       doc:document.documentElement.scrollWidth,viewport:innerWidth,rows:rows.length,actions};
      return {nodes,geometry,signature:JSON.stringify([geometry,nodes.map(rect)])};
     }
     await new Promise(requestAnimationFrame);
     const first=sample();
     if(!first)return null;
     await new Promise(requestAnimationFrame);
     const second=sample();
     if(!second||first.signature!==second.signature||first.nodes.length!==second.nodes.length||
      first.nodes.some((node,i)=>node!==second.nodes[i]||!node.isConnected))return null;
     return second.geometry;
    };
    const readGeometry=async(width,theme)=> {
     const deadline=performance.now()+12000;
     // Await the actual evaluation result on the host. waitForFunction treats a
     // pending async predicate as truthy; its JSON value can be false.
     while(performance.now()<deadline){
      let timer;
      const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Material register geometry did not settle within 12000ms.')),Math.max(0,deadline-performance.now()));});
      let geometry;
      try{
       geometry=await Promise.race([page.evaluate(sampleGeometry,{width,theme}),timeout]);
      }finally{clearTimeout(timer);}
      if(geometry===null)continue;
      assert.ok(geometry&&typeof geometry==='object'&&Number.isInteger(geometry.rows)&&Number.isInteger(geometry.visible)&&Number.isInteger(geometry.total)&&
       [geometry.scrollWidth,geometry.width,geometry.doc,geometry.viewport].every(Number.isFinite)&&Array.isArray(geometry.contained)&&Array.isArray(geometry.actions)&&
       geometry.actions.every(action=>(action.height===null||Number.isFinite(action.height))&&Number.isFinite(action.scrollWidth)&&Number.isFinite(action.width)),
       'Invalid Material register geometry snapshot.');
      return geometry;
     }
     throw Error('Material register geometry did not settle within 12000ms.');
    };
    for(const theme of ['light','dark'])for(const width of [320,390,768,834,1440]){
     await page.setViewportSize({width,height:840});
     await page.evaluate(value=>{document.documentElement.dataset.apsMondayTheme=value;},theme);
     const geometry=await readGeometry(width,theme);
     assert.equal(geometry.rows,2);
     const modeToggle=page.getByRole('checkbox',{name:'Show all columns'});
     if(width>640){
      assert.equal(await modeToggle.count(),0);
      const g=geometry;
      assert.equal(g.visible,g.total);
      assert.ok(g.doc<=width+1);
      continue;
     }
     const compact=geometry;
     assert.deepEqual(compact.contained,['name','source','quantity']);
     assert.ok(compact.doc<=width+1&&compact.scrollWidth<=compact.width+1);
     for(const action of compact.actions){
      assert.ok(action.height!==null&&action.height>=44);
      assert.ok(action.scrollWidth<=action.width+1);
     }
     const callsBefore=calls.length;
     const window={width,theme,callsBefore,at:Date.now()};
     windows.push(window);
     if(screenshots&&mode==='board-authorized'&&renderer&&width===390)await table.screenshot({path:screenshots+'/compact-'+theme+'.png'});
     await modeToggle.focus();
     await modeToggle.press('Space');
     assert.equal(await modeToggle.evaluate(el=>el===document.activeElement),true);
     const full=await readGeometry(width,theme);
     assert.equal(full.rows,2);
     assert.equal(full.visible,full.total);
     assert.equal(full.total,mode==='board-authorized'?25:9);
     assert.ok(full.scrollWidth>full.width);
     if(screenshots&&mode==='board-authorized'&&renderer&&width===390)await page.locator('.ms-native-table-scroll').screenshot({path:screenshots+'/full-'+theme+'.png'});
     await page.locator('.ms-native-table-mode').tap();
     assert.equal(await modeToggle.isChecked(),false);
     await page.getByRole('button',{name:'Sort by Qty',exact:true}).click();
     const direction=await table.locator('th[data-ms-col="quantity"]').getAttribute('aria-sort');
     assert.equal(await rows.first().getAttribute('data-ms-item'),direction==='ascending'?second.id:itemId);
     window.end=Date.now();
     window.callsAfter=calls.length;
     window.rawCalls=calls.slice(callsBefore).filter(name=>name.startsWith('mrh_')||name.startsWith('material_request_hub_')||name.startsWith('wm_get_board_'));
     assert.deepEqual(calls.slice(callsBefore).filter(name=>name.startsWith('mrh_')||name.startsWith('material_request_hub_')||name.startsWith('wm_get_board_')),[],
      'display toggle and loaded sort introduce no Material Sourcing or board data RPCs');
     results.push({mode,renderer:layout,width,theme,compact,full});
    }
    // The CRM rebuilds the register while filtering. Keep the chosen full mode,
    // the same projected IDs and public-only download through that rebuild.
    await page.setViewportSize({width:390,height:840});
    await page.getByRole('checkbox',{name:'Show all columns'}).check();
    await page.locator('#mrh-tracker-source').selectOption('Local');
    await rows.first().waitFor();
    assert.equal(await rows.count(),1);
    assert.equal(await rows.first().getAttribute('data-ms-item'),itemId);
    assert.equal(await page.getByRole('checkbox',{name:'Show all columns'}).isChecked(),true);
    const downloadPromise=page.waitForEvent('download');
    await page.getByRole('button',{name:'Export CSV'}).click();
    const download=await downloadPromise;
    const csv=await readFile(await download.path(),'utf8');
    assert.match(csv,/Disposable Material 01/);
    assert.doesNotMatch(csv,/Another disposable material|Buying price|Supplier PO/i);
    await page.getByRole('checkbox',{name:'Show all columns'}).uncheck();
    await table.getByRole('button',{name:row.title,exact:true}).click();
    const detail=page.getByRole('dialog',{name:row.title,exact:true});
    await detail.waitFor();
    await detail.getByRole('button',{name:'Close item details'}).click();
    await detail.waitFor({state:'hidden'});
   }
   results.push({mode,hash,renderer:layout,legacyLoaderCalls:0,boardShell:mode==='board-authorized'});
   if(layout)console.log('MS_CAUSAL_TRACE '+JSON.stringify({mode,layout,windows,networkTrace,routeTrace,
    lifecycle:await page.evaluate(()=>globalThis.materialTestTrace)}));
  }catch(error){
   console.log('MS_CAUSAL_TRACE '+JSON.stringify({mode,layout,windows,networkTrace,routeTrace,
    lifecycle:await page.evaluate(()=>globalThis.materialTestTrace)}));
   throw Error(JSON.stringify({mode,hash,layout,calls,errors,body:(await page.locator('body').innerText()).slice(-900)}),{cause:error});
  }
  finally{await context.close();}
 }
 console.log(JSON.stringify(results,null,2));
}finally{
 await browser?.close();
 await new Promise(done=>server.close(done));
}
