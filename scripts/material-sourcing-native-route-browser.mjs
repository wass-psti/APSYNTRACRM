/** Exercise the real CRM entry with disposable HTTP fixtures, never a live account. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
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
const itemPage={items:[row],values:[{item_id:itemId,column_id:column.id,value:7}],has_more:false,next_cursor:null};
const type={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml'};
const root=process.cwd();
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
   bytes=source.replace(loader,loader+'\n globalThis.materialTestLegacyCalls.push({boardId,tab});');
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
 for(const [mode,hash] of [
  ['requestor','#/material-sourcing'],
  ['requestor','#/material-sourcing/add'],
  ['requestor','#/boards/'+boardId+'/sourcing'],
  ['requestor','#/boards/'+boardId+'/native/materials/'+recordId],
  ['board-authorized','#/material-sourcing'],
  ['denied','#/material-sourcing'],
 ]){
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.addInitScript(({actor,email})=>{
   globalThis.materialTestLegacyCalls=[];
   localStorage.setItem('apsyntra.crm.auth.v1',JSON.stringify({access_token:'disposable-signed-access',
    refresh_token:'disposable-signed-refresh',expires_at:Math.floor(Date.now()/1e3)+3600,user:{id:actor,email}}));
  },{actor,email});
  const calls=[],errors=[];
  await context.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin===origin)return route.continue();
   if(!url.hostname.endsWith('.supabase.co'))return route.abort();
   const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers':'apikey,authorization,content-type,x-client-info'};
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   const rpc=url.pathname.match(/^\/rest\/v1\/rpc\/(.+)$/)?.[1];
   if(rpc)calls.push(rpc);
   if(rpc==='mrh_native_ordinary_page')assert.equal(req.headers().authorization,'Bearer disposable-signed-access');
   const privileged=mode==='board-authorized', role=privileged?'ADMIN':'REQUESTOR';
   const values={
    wm_auth_access_context:{user_id:actor,workspace_id:workspaceId,profile:{id:actor,status:'active',platform_role:'member',email}},
    wm_list_boards:[board],
    mrh_native_ordinary_page:{...itemPage,contract:'mrh-native-ordinary-v1',userId:actor,workspaceId,role,boardView:privileged,
     board,groups:[group],columns:[column],counts:{total_count:1,active_count:1,archived_count:0}},
    material_request_hub_bootstrap:{workspaceId,role,registerCreate:!privileged,capabilities:['view','create','edit','comment','attach']},
    material_request_hub_get_request:{id:recordId,title:'Disposable request detail'},
    wm_get_board_shell:{board,groups:[group],columns:[column],members:[]},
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
   results.push({mode,hash,legacyLoaderCalls:0,boardShell:mode==='board-authorized'});
  }catch(error){throw Error(JSON.stringify({mode,hash,calls,errors,body:(await page.locator('body').innerText()).slice(-900)}),{cause:error});}
  finally{await context.close();}
 }
 console.log(JSON.stringify(results,null,2));
}finally{
 await browser?.close();
 await new Promise(done=>server.close(done));
}
