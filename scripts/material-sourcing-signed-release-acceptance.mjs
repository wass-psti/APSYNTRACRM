/** Authenticate real users against an isolated M45 Supabase replay. Never use a hosted project. */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import { MATERIAL_SOURCING_BOARD_ID as boardId } from '../frontend/material-sourcing-schema-plan.js';
import { WORK_MANAGEMENT_WORKSPACE_ID as workspaceId } from '../frontend/workspace-identity.js';

assert.equal(process.env.GITHUB_ACTIONS,'true','Use a disposable GitHub runner');
const status=JSON.parse(await readFile(process.argv[2],'utf8'));
function localUrl(value) {
  const url=new URL(value);
  assert.ok(['127.0.0.1','localhost'].includes(url.hostname),'Acceptance must use loopback services');
  return url;
}
const api=localUrl(status.API_URL).origin;
const dbUrl=localUrl(status.DB_URL).toString();
const anon=status.ANON_KEY;
const service=status.SERVICE_ROLE_KEY;
assert.ok(anon&&service,'Disposable stack keys are required');
const {Client}=createRequire(resolve(process.env.MRH_TEST_TOOLS,'package.json'))('pg');
const db=new Client({connectionString:dbUrl});
const bucket='material-request-hub-attachments';
const root=process.cwd();
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml'};
const loader='async function loadBoard(boardId,tab,draftType=null,draftEditId=null,nativeContext=null){';
let origin,browser;
const server=createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,origin).pathname;
    if(path==='/frontend/config.js'){
      return res.writeHead(200,{'content-type':'text/javascript'}).end(
        'export const SUPABASE_URL='+JSON.stringify(api)+';export const SUPABASE_PUBLISHABLE_KEY='+JSON.stringify(anon)+';export const APP_NAME="APSYNTRA CRM";');
    }
    if(path==='/'||path==='/index.html'){
      const html=(await readFile(resolve(root,'index.html'),'utf8')).replace(/connect-src ([^;]+);/,(_,sources)=>
        'connect-src '+sources.replace(/(?:https|wss):\/\/[^\s;]+\.supabase\.co\s*/g,'')+' '+api+' '+api.replace(/^http/,'ws')+';');
      return res.writeHead(200,{'content-type':'text/html'}).end(html);
    }
    const file=resolve(root,'.'+path);
    if(!file.startsWith(root+sep)||!(await stat(file)).isFile())return res.writeHead(404).end();
    if(path==='/frontend/app.js'){
      const source=await readFile(file,'utf8');
      assert.equal(source.split(loader).length,2);
      return res.writeHead(200,{'content-type':'text/javascript'}).end(
        source.replace(loader,loader+'\n globalThis.mrhLegacyEntryCalls.push({boardId,tab});'));
    }
    res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'});
    createReadStream(file).pipe(res);
  }catch{ if(!res.headersSent)res.writeHead(404).end(); }
});

async function actor(label, role) {
  const email='mrh-'+label+'-'+randomUUID()+'@example.invalid';
  const password=randomBytes(24).toString('base64url');
  const response=await fetch(api+'/auth/v1/admin/users',{
    method:'POST',headers:{apikey:service,authorization:'Bearer '+service,'content-type':'application/json'},
    body:JSON.stringify({email,password,email_confirm:true}),
  });
  assert.ok(response.ok,'Disposable user setup failed ('+response.status+')');
  const {id}=await response.json();
  assert.ok(id,'Disposable Auth did not return a user ID');
  await db.query("insert into public.profiles(id,email,display_name,platform_role,status) values($1,$2,$3,'employee','active') on conflict(id) do update set display_name=excluded.display_name,platform_role=excluded.platform_role,status=excluded.status",[id,email,'MRH '+label]);
  await db.query("insert into public.workspace_members(workspace_id,user_id,active) values($1,$2,true) on conflict(workspace_id,user_id) do update set active=true",[workspaceId,id]);
  if(role)await db.query('insert into public.material_request_hub_memberships(workspace_id,user_id,role) values($1,$2,$3)',[workspaceId,id,role]);
  return {id,email,password,hasMaterialAccess:!!role};
}

async function signIn(user) {
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.addInitScript(()=>{globalThis.mrhLegacyEntryCalls=[];});
  await context.route('**/*',route=>[origin,api].includes(new URL(route.request().url()).origin)?route.continue():route.abort());
  const page=await context.newPage();
  page.setDefaultTimeout(25000);
  await page.goto(origin+'/#/login');
  await page.locator('#login-form input[type=email]').fill(user.email);
  await page.locator('#login-form input[type=password]').fill(user.password);
  const [response]=await Promise.all([
    page.waitForResponse(res=>new URL(res.url()).pathname==='/auth/v1/token'),
    page.locator('#login-form button[type=submit]').click(),
  ]);
  assert.equal(response.status(),200,'Real GoTrue sign-in failed');
  const session=await response.json();
  assert.equal(session.user.id,user.id);
  const headers={apikey:anon,authorization:'Bearer '+session.access_token};
  const verified=await context.request.get(api+'/auth/v1/user',{headers});
  assert.equal(verified.status(),200);
  assert.equal((await verified.json()).id,user.id);
  await page.getByText('Secure session',{exact:true}).waitFor();
  const signed={context,page,headers};
  const before=await rpc(signed,'wm_auth_access_context',{});
  assert.equal(before.user_id,user.id,'Unexpected signed workspace actor');
  assert.ok(before.workspace_id,'Fixture is not in an active workspace');
  // New verified accounts may initially open their provisioned Main workspace.
  // Reuse the real signed workspace selector instead of overriding access.
  if(before.workspace_id!==workspaceId){
    await rpc(signed,'wm_ws01_select',{
      p_workspace_id:workspaceId,p_expected_workspace_id:before.workspace_id,
    });
    await page.reload({waitUntil:'domcontentloaded'});
    await page.getByText('Secure session',{exact:true}).waitFor();
  }
  const current=await rpc(signed,'wm_auth_access_context',{});
  assert.equal(current.workspace_id,workspaceId,'Test account must be signed into Work Management');
  assert.equal(await rpc(signed,'has_module_access',{p_module_id:'material-request-hub'}),user.hasMaterialAccess,
    'Fixture must preserve existing Material Sourcing entitlement');
  return signed;
}

async function rpc(session, name, data, expected=200) {
  const reply=await session.context.request.post(api+'/rest/v1/rpc/'+name,{headers:session.headers,data});
  const result=await reply.json();
  const diagnosis=reply.status()===expected?'':(' ('+String(result?.code||'')+' '+String(result?.message||'').slice(0,220)+')');
  assert.equal(reply.status(),expected,name+' returned '+reply.status()+diagnosis);
  return result;
}

async function openWithoutLegacy(session, hash, marker) {
  const {page}=session;
  await page.goto('about:blank');
  await page.goto(origin+'/'+hash,{waitUntil:'domcontentloaded'});
  await page.reload({waitUntil:'domcontentloaded'});
  try{
    await marker.waitFor();
  }catch(error){
    const main=await page.locator('main').first().innerText({timeout:5000}).catch(()=>'Main content unavailable');
    throw new Error('Signed route '+hash+' did not render expected content: '+main.slice(0,1100),{cause:error});
  }
  assert.deepEqual(await page.evaluate(()=>globalThis.mrhLegacyEntryCalls),[],hash);
}

try{
  await db.connect();
  assert.equal((await db.query("select to_regprocedure('public.mrh_native_ordinary_page(integer,uuid,integer)') is not null as installed")).rows[0].installed,true,'Missing replayed Material Sourcing contract');
  if(!(await db.query("select to_regprocedure('public.mrh_requestor_register_create_v1(uuid,text,jsonb)') is not null as installed")).rows[0].installed){
    await db.query(await readFile(resolve(root,'supabase/migrations/20261214042825_cp_ms_register_requestor_create.sql'),'utf8'));
  }
  // Candidate qualification is deliberately a disposable overlay until its
  // exact SQL is approved and registered through the real migration ledger.
  // Match the established cumulative replay identity and Docker DB mapping,
  // not merely a caller-provided URL that happens to be local.
  if(!(await db.query("select to_regprocedure('public.mrh_sourcing_board_viewer_batch_read_v1(uuid,uuid[])') is not null as installed")).rows[0].installed){
    const replay=JSON.parse(await readFile(resolve(root,'artifacts/cp-tt-crm-02a8-replay-result.json'),'utf8'));
    assert.equal(replay.status,'PASS');
    assert.equal(replay.runtime.project_id,'cp-tt-crm-02a8-replay');
    assert.equal(replay.cumulative_candidate?.status,'PASS');
    assert.equal(replay.safety?.production_database_modified,false);
    assert.equal(replay.safety?.production_credentials_used,false);
    const dbEndpoint=new URL(dbUrl),apiEndpoint=new URL(api);
    assert.equal(dbEndpoint.port,'55432');assert.equal(dbEndpoint.pathname,'/postgres');
    assert.equal(apiEndpoint.protocol,'http:');assert.equal(apiEndpoint.port,'54321');
    const mapping=execFileSync('docker',['port','supabase_db_cp-tt-crm-02a8-replay','5432/tcp'],{encoding:'utf8'});
    assert.ok(mapping.split(/\r?\n/).some(line=>line.endsWith(':55432')),'Expected disposable replay DB port mapping');
    const identity=(await db.query('select current_database() as db,current_user as actor')).rows[0];
    assert.deepEqual(identity,{db:'postgres',actor:'postgres'});
    await db.query(await readFile(resolve(root,'supabase/migration-candidates/mrh-commercial-batch.sql'),'utf8'));
    console.log('Installed exact commercial batch candidate on disposable M45 replay only.');
  }
  const requestor=await actor('requestor','REQUESTOR');
  const editor=await actor('editor','ADMIN');
  const denied=await actor('denied',null);
  await db.query("insert into public.work_board_members(board_id,user_id,role) values($1,$2,'editor') on conflict(board_id,user_id) do update set role='editor'",[boardId,editor.id]);
  await db.query("notify pgrst,'reload schema'");
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true});
  const requester=await signIn(requestor);
  const args={p_workspace_id:workspaceId};
  const scopedPage=await rpc(requester,'mrh_native_ordinary_page',{});
  assert.equal(scopedPage.role,'REQUESTOR');
  assert.equal(scopedPage.boardView,false,'Requestor received unexpected Board visibility');

  // Verify the actual post-save transition, rather than navigating away
  // immediately after the write response and accidentally hiding a stuck form.
  let title;
  const form=requester.page.locator('#mrh-add-material-form');
  const registerRow=page=>page.locator('tr').filter({hasText:title}).first();
  async function fillMaterial(value){
    await form.locator('[name=partNumber]').fill(value);
    for(const [name,fieldValue] of [['brand','Disposable QA'],['description','Signed register acceptance'],['quantity','1']]){
      const field=form.locator('[name='+name+']');
      if(await field.isEnabled())await field.fill(fieldValue);
    }
    const source=form.locator('[name=sourceType]');
    if(await source.isEnabled())await source.selectOption('Local');
  }
  async function verifyReturnedRegister(receipt,started){
    assert.equal(receipt.status,'committed');
    assert.equal(receipt.part_number,title);
    await form.waitFor({state:'detached',timeout:5000});
    await registerRow(requester.page).waitFor({timeout:5000});
    await requester.page.getByRole('heading',{name:title,exact:true}).waitFor({timeout:5000});
    const elapsed=await requester.page.evaluate(()=>performance.now())-started;
    assert.ok(elapsed<=5000,'Committed save must return to the register within five seconds');
    await requester.page.getByRole('button',{name:'Close item details',exact:true}).click();
    const add=requester.page.locator('[data-action="mrh-add-view"]').filter({visible:true}).first();
    assert.equal(await add.isEnabled(),true,'Add Material remains available after confirmed save');
    const pageAfterCreate=await rpc(requester,'mrh_native_ordinary_page',{p_limit:500});
    assert.equal(pageAfterCreate.items.filter(row=>row.id===receipt.item_id&&row.title===title).length,1);
    assert.equal(pageAfterCreate.items.filter(row=>row.title===title).length,1,'No duplicate persisted record');
    await openWithoutLegacy(requester,'#/material-sourcing',registerRow(requester.page));
    const reloaded=await rpc(requester,'mrh_native_ordinary_page',{p_limit:500});
    assert.equal(reloaded.items.filter(row=>row.id===receipt.item_id&&row.title===title).length,1);
    assert.equal(reloaded.items.filter(row=>row.title===title).length,1,'No duplicate after cold reload');
    return Math.round(elapsed);
  }
  const timings=[];
  for(let round=1;round<=6;round++){
    title='Disposable Material '+randomUUID();
    if(round===1)await openWithoutLegacy(requester,'#/material-sourcing/add',form);
    else{
      await requester.page.locator('[data-action="mrh-add-view"]').filter({visible:true}).first().click();
      await form.waitFor();
    }
    await fillMaterial(title);
    const started=await requester.page.evaluate(()=>performance.now());
    const [write]=await Promise.all([
      requester.page.waitForResponse(res=>new URL(res.url()).pathname.endsWith('/rpc/mrh_requestor_register_create_v1')&&
        res.request().postDataJSON()?.p_part_number===title),
      form.locator('[data-mrh-add-submit]').click(),
    ]);
    assert.equal(write.status(),200,'Signed register write must succeed');
    timings.push(await verifyReturnedRegister(await write.json(),started));
  }
  console.log('PASS: six consecutive signed register saves, immediate register + detail, enabled Add Material, cold persistence and zero duplicates. '+JSON.stringify({timings}));

  // Lose only the response after the real local server commits. The user must
  // recover the same saved row through the original receipt without a duplicate.
  const lastNormalTitle=title;
  title='Disposable recovered Material '+randomUUID();
  await requester.page.locator('[data-action="mrh-add-view"]').filter({visible:true}).first().click();
  await form.waitFor();
  await fillMaterial(title);
  const writeUrl=api+'/rest/v1/rpc/mrh_requestor_register_create_v1';
  let lostReceipt=null;
  await requester.page.route(writeUrl,async route=>{
    const body=route.request().postDataJSON();
    assert.equal(body.p_part_number,title);
    const response=await route.fetch();
    assert.equal(response.status(),200);
    lostReceipt=await response.json();
    await route.abort('failed');
  });
  try{
    await form.locator('[data-mrh-add-submit]').click();
    await requester.page.getByText('Creation status needs verification.',{exact:false}).waitFor({timeout:10000});
    assert.equal(lostReceipt?.status,'committed');
  }finally{await requester.page.unroute(writeUrl);}
  const recoverStarted=await requester.page.evaluate(()=>performance.now());
  const [recovery]=await Promise.all([
    requester.page.waitForResponse(res=>new URL(res.url()).pathname.endsWith('/rpc/mrh_requestor_register_create_v1')&&
      res.request().postDataJSON()?.p_request_id===lostReceipt.request_id&&
      !res.request().postDataJSON()?.p_part_number),
    form.getByRole('button',{name:'Recover previous save',exact:true}).click(),
  ]);
  assert.equal(recovery.status(),200);
  const recovered=await recovery.json();
  assert.equal(recovered.item_id,lostReceipt.item_id);
  const recoveryMs=await verifyReturnedRegister(recovered,recoverStarted);
  console.log('PASS: committed response loss recovered through signed receipt with zero duplicates. '+JSON.stringify({recoveryMs}));
  title=lastNormalTitle;

  const created=await rpc(requester,'material_request_hub_create_request',{...args,p_fields:{name:'Disposable signed request',requestedQty:1}});
  assert.equal(created.version,1);
  const id={p_request_id:created.id};
  const edited=await rpc(requester,'material_request_hub_update_request',{
    ...args,...id,p_fields:{name:'Disposable signed request edited'},p_expected_version:1,
  });
  assert.equal(edited.version,2);
  const bytes=Buffer.from('disposable material attachment\r\n' + randomUUID());
  const object=workspaceId+'/'+created.id+'/'+randomUUID()+'/fixture.txt';
  const uploaded=await requester.context.request.post(api+'/storage/v1/object/'+bucket+'/'+object,{
    data:bytes,headers:{...requester.headers,'content-type':'text/plain'},
  });
  assert.ok(uploaded.ok(),'Signed Storage upload failed ('+uploaded.status()+')');
  const attachment=await rpc(requester,'material_request_hub_register_attachment',{
    ...args,...id,p_update_id:null,p_storage_path:object,p_name:'fixture.txt',p_mime_type:'text/plain',p_size_bytes:bytes.length,
  });
  const saved=await rpc(requester,'material_request_hub_get_request',{...args,...id});
  assert.equal(saved.version,2);
  assert.equal(saved.name,edited.name);
  assert.ok(saved.assets.some(asset=>asset.id===attachment.id&&Number(asset.file_size)===bytes.length));
  const downloaded=await requester.context.request.get(api+'/storage/v1/object/authenticated/'+bucket+'/'+object,{headers:requester.headers});
  assert.equal(downloaded.status(),200);
  assert.deepEqual(await downloaded.body(),bytes);
  const savedLink='#/boards/'+boardId+'/native/materials/'+encodeURIComponent(created.id);
  await openWithoutLegacy(requester,savedLink,requester.page.getByRole('heading',{name:edited.name,exact:true}));

  const manager=await signIn(editor);
  const editorPage=await rpc(manager,'mrh_native_ordinary_page',{});
  assert.equal(editorPage.role,'ADMIN');
  assert.equal(editorPage.boardView,true);
  const commercialIdList=editorPage.items.map(item=>item.id).slice(0,200);
  assert.ok(commercialIdList.length>=6,'Expected at least six disposable register items');
  const commercialBatch=ids=>({p_board_id:boardId,p_item_ids:ids});
  const selected=commercialIdList.slice(0,6);
  const readOne=id=>rpc(manager,'mrh_sourcing_board_viewer_read',{p_board_id:boardId,p_item_id:id});
  for(const ids of [[selected[0]],selected]){
    const result=await rpc(manager,'mrh_sourcing_board_viewer_batch_read_v1',commercialBatch(ids));
    assert.equal(result.boardId,boardId);assert.equal(result.workspaceId,workspaceId);
    assert.deepEqual(result.rows.map(row=>row.itemId),ids);
    for(const row of result.rows){
      assert.equal(row.allowed,true);
      assert.deepEqual(row.cells,await readOne(row.itemId),'Exact signed values and revisions');
    }
  }
  const absent=randomUUID(),mixed=await rpc(manager,'mrh_sourcing_board_viewer_batch_read_v1',commercialBatch([selected[0],absent]));
  assert.deepEqual(mixed.rows[1],{itemId:absent,allowed:false,cells:null});
  await rpc(requester,'mrh_sourcing_board_viewer_batch_read_v1',commercialBatch(selected),403);
  for(const ids of [[],[selected[0],selected[0]],Array.from({length:201},()=>randomUUID())]){
    await rpc(manager,'mrh_sourcing_board_viewer_batch_read_v1',commercialBatch(ids),400);
  }
  await openWithoutLegacy(manager,'#/boards/'+boardId+'/sourcing',registerRow(manager.page));

  const unassigned=await signIn(denied);
  await rpc(unassigned,'mrh_native_ordinary_page',{},403);
  await rpc(unassigned,'mrh_sourcing_board_viewer_batch_read_v1',commercialBatch(selected),403);
  // Existing signed account loses its board entitlement; never serve a retained batch.
  await db.query('update public.workspace_members set active=false where workspace_id=$1 and user_id=$2',[workspaceId,editor.id]);
  await rpc(manager,'mrh_sourcing_board_viewer_batch_read_v1',commercialBatch(selected),403);
  await db.query('update public.workspace_members set active=true where workspace_id=$1 and user_id=$2',[workspaceId,editor.id]);
  await rpc(unassigned,'material_request_hub_create_request',{...args,p_fields:{name:'must deny'}},403);
  await rpc(unassigned,'material_request_hub_update_request',{...args,...id,p_fields:{name:'must deny'},p_expected_version:2},403);
  const blockedStorage=await unassigned.context.request.get(api+'/storage/v1/object/authenticated/'+bucket+'/'+object,{headers:unassigned.headers});
  assert.ok(!blockedStorage.ok(),'Unassigned account could download attachment');
  await openWithoutLegacy(unassigned,'#/material-sourcing',unassigned.page.getByText('Access denied by your workspace permissions.',{exact:true}));
  console.log('PASS: three real GoTrue accounts; register create; request create and versioned edit; attachment registration and exact byte round trip; denied RPCs and Storage; zero legacy loader calls on five signed routes.');
}finally{
  await browser?.close();
  if(server.listening)await new Promise(resolve=>server.close(resolve));
  await db.end().catch(()=>{});
}
