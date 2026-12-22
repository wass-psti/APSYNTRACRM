/** Authenticate real users against an isolated M45 Supabase replay. Never use a hosted project. */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import { MATERIAL_SOURCING_BOARD_ID as boardId, MATERIAL_SOURCING_GROUP as group } from '../frontend/material-sourcing-schema-plan.js';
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
const compareBase=process.env.MRH_PERFORMANCE_BASELINE;
const baseline=new Map();
if(compareBase) {
  assert.match(compareBase,/^[0-9a-f]{40}$/);
  for(const file of ['frontend/app.js','frontend/apps/MaterialSourcing/native-entry.js']){
    baseline.set('/'+file,execFileSync('git',['show',compareBase+':'+file],{encoding:'utf8',maxBuffer:3*1024*1024}));
  }
}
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
    if(path==='/frontend/app.js'||baseline.has(path)){
      const control=req.headers.cookie?.split('; ').includes('mrh_case=control');
      const source=(control&&baseline.get(path))||await readFile(file,'utf8');
      const served=path==='/frontend/app.js'?
        source.replace(loader,loader+'\n globalThis.mrhLegacyEntryCalls.push({boardId,tab});'):source;
      if(path==='/frontend/app.js')assert.equal(source.split(loader).length,2);
      return res.writeHead(200,{'content-type':'text/javascript'}).end(served);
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

const median=values=>[...values].sort((a,b)=>a-b).filter((_,i)=>i===2||i===3).reduce((sum,x)=>sum+x,0)/2;
const registryRpc=new Set(['mrh_native_ordinary_page','wm_get_board_shell','wm_get_board_items_page']);
const measuredRpc=new Set([...registryRpc,'wm_auth_access_context','material_request_hub_bootstrap','work_board_access','wm_board_ui_read']);
async function seedPerformanceRows(actorId){
  const {rows:[counts]}=await db.query(`select count(*) filter (where archived_at is null)::int active,
    count(*) filter (where archived_at is not null)::int archived,coalesce(max(position),0) as position
    from public.work_board_items where board_id=$1 and group_id=$2`,[boardId,group.id]);
  assert.ok(counts.active<=4&&counts.archived<=3,'Performance fixture must have four active and three archived rows');
  let position=counts.position;
  for(const [total,existing,archived] of [[4,counts.active,false],[3,counts.archived,true]]){
    for(let i=existing;i<total;i++){
      await db.query(`insert into public.work_board_items
        (board_id,group_id,title,position,archived_at,created_by,updated_by)
        values($1,$2,$3,$4,case when $5 then now() else null end,$6,$6)`,
      [boardId,group.id,'Disposable benchmark '+(archived?'archived':'active')+' '+i,++position,archived,actorId]);
    }
  }
}

async function timeRegister(signed,variant,role,fullParity=false,networkDelayMs=80){
  const context=await browser.newContext({serviceWorkers:'block',storageState:await signed.context.storageState()});
  await context.addCookies([{name:'mrh_case',value:variant,url:origin}]);
  await context.addInitScript(()=>{globalThis.mrhLegacyEntryCalls=[];});
  const rpcStarts=[],rpcResponses=[];
  let start=0;
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(![origin,api].includes(url.origin))return route.abort();
    // Same fixed transport latency for both candidates; the actual RPC goes
    // to replayed Supabase under the genuine signed token, never a stub.
    if(start&&url.origin===api){
      if(url.pathname.includes('/rpc/'))rpcStarts.push({name:url.pathname.split('/').at(-1),t:Math.round(performance.now()-start)});
      if(networkDelayMs)await new Promise(resolve=>setTimeout(resolve,networkDelayMs));
    }
    return route.continue();
  });
  const page=await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('response',response=>{
    const path=new URL(response.url()).pathname;
    const name=path.split('/').at(-1);
    if(start&&(measuredRpc.has(name)||name==='material-registry-react-host.js'))
      rpcResponses.push({name,t:Math.round(performance.now()-start),status:response.status()});
  });
  try{
    // Fresh document and browser cache on each pair, with only the authentic
    // session state restored. Count the initial signed context in the timing.
    start=performance.now();
    await page.goto(origin+'/#/material-sourcing',{waitUntil:'domcontentloaded'});
    await page.locator('[data-ms-item] [data-action="board-item-detail"]').first().waitFor();
    const elapsed=Math.round(performance.now()-start);
    assert.equal(await page.locator('[data-ms-item]').count(),fullParity?205:4);
    assert.equal(await page.locator('#mrh-tracker-search').isEnabled(),true);
    assert.deepEqual(await page.evaluate(()=>globalThis.mrhLegacyEntryCalls),[]);
    const commercial=await page.locator('[data-ms-commercial]').count();
    assert.equal(commercial>0,role==='Admin',role+' commercial surface visibility');
    if(fullParity){
      const rows=page.locator('[data-ms-item]');
      const originalCount=await rows.count();
      const target='Disposable last page material';
      const callsBefore=rpcStarts.filter(x=>registryRpc.has(x.name)).length;
      await page.locator('#mrh-tracker-search').fill(target);
      await page.getByRole('button',{name:target,exact:true}).waitFor();
      assert.equal(await rows.count(),1);
      await page.locator('#mrh-tracker-source').selectOption('Local',{force:true});
      await rows.first().waitFor({state:'hidden'});
      await page.locator('#mrh-tracker-source').selectOption('all',{force:true});
      await page.locator('#mrh-tracker-search').fill('');
      await page.waitForFunction(count=>document.querySelectorAll('[data-ms-item]').length===count,originalCount);
      const callsAfter=rpcStarts.filter(x=>registryRpc.has(x.name)).length;
      assert.equal(callsAfter,callsBefore,role+' filter/sort must not reload the registry');
      console.log('MRH_PERFORMANCE_PARITY '+JSON.stringify({role,variant,rows:originalCount,searchMatches:1,extraRegistryReads:callsAfter-callsBefore}));
    }
    return {elapsed,rpcStarts,rpcResponses};
  }finally{await context.close();}
}
async function verifyPerformance(requester,manager,actorId){
  await seedPerformanceRows(actorId);
  const {rows:[sample]}=await db.query('select id from public.work_board_items where board_id=$1 and group_id=$2 and archived_at is null order by position,id limit 1',[boardId,group.id]);
  await db.query(`insert into private.mrh_sourcing_sensitive_cells
    (board_id,workspace_id,item_id,field_name,value,updated_by)
    values($1,$2,$3,'Vendor Details','"Disposable vendor sample"'::jsonb,$4)
    on conflict(board_id,item_id,field_name) do update set value=excluded.value`,[boardId,workspaceId,sample.id,actorId]);
  const protectedArgs={p_board_id:boardId,p_item_id:sample.id};
  await rpc(requester,'mrh_sourcing_board_viewer_read',protectedArgs,403);
  const adminCell=await rpc(manager,'mrh_sourcing_board_viewer_read',protectedArgs);
  assert.equal(adminCell['Vendor Details'].value,'Disposable vendor sample');
  console.log('MRH_PERFORMANCE_PROTECTED_PARITY signed Requestor denied and Admin can read the exact fixture value');
  const measurements={};
  for(const [role,signed] of [['Requestor',requester],['Admin',manager]]){
    const pairs=[];
    for(let i=0;i<6;i++){
      const pair={};
      for(const variant of (i%2?['candidate','control']:['control','candidate']))
        pair[variant]=await timeRegister(signed,variant,role);
      pairs.push(pair);
      console.log('MRH_PERFORMANCE_PAIR '+JSON.stringify({role,pair:i+1,...pair}));
    }
    const control=median(pairs.map(pair=>pair.control.elapsed));
    const candidate=median(pairs.map(pair=>pair.candidate.elapsed));
    const saving=1-candidate/control;
    const loopback={};
    for(const variant of ['control','candidate'])loopback[variant]=(await timeRegister(signed,variant,role,false,0)).elapsed;
    measurements[role]={control,candidate,saving,loopback};
    console.log('MRH_PERFORMANCE_UNSHAPED_SANITY '+JSON.stringify({role,...loopback}));
  }
  console.log('MRH_PERFORMANCE_RESULT '+JSON.stringify({base:compareBase,networkDelayMs:80,pairs:6,measurements}));
  const added=await db.query(`insert into public.work_board_items
    (board_id,group_id,title,position,created_by,updated_by)
    select $1,$2,case when n=201 then 'Disposable last page material' else 'Disposable extra row '||n end,
      10000+n,$3,$3 from generate_series(1,201) n`,[boardId,group.id,actorId]);
  assert.equal(added.rowCount,201);
  for(const [role,signed] of [['Requestor',requester],['Admin',manager]])
    for(const variant of ['control','candidate'])await timeRegister(signed,variant,role,true);
  return measurements;
}

try{
  await db.connect();
  assert.equal((await db.query("select to_regprocedure('public.mrh_native_ordinary_page(integer,uuid,integer)') is not null as installed")).rows[0].installed,true,'Missing replayed Material Sourcing contract');
  if(!(await db.query("select to_regprocedure('public.mrh_requestor_register_create_v1(uuid,text,jsonb)') is not null as installed")).rows[0].installed){
    await db.query(await readFile(resolve(root,'supabase/migrations/20261214042825_cp_ms_register_requestor_create.sql'),'utf8'));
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

  const manager=await signIn(editor);
  const performanceResults=compareBase?await verifyPerformance(requester,manager,editor.id):null;
  const title='Disposable Material '+randomUUID();
  const form=requester.page.locator('#mrh-add-material-form');
  await openWithoutLegacy(requester,'#/material-sourcing/add',form);
  await form.locator('[name=partNumber]').fill(title);
  for(const [name,value] of [['brand','Disposable QA'],['description','Signed register acceptance'],['quantity','1']]){
    const field=form.locator('[name='+name+']');
    if(await field.isEnabled())await field.fill(value);
  }
  const source=form.locator('[name=sourceType]');
  if(await source.isEnabled())await source.selectOption('Local');
  const [write]=await Promise.all([
    requester.page.waitForResponse(res=>new URL(res.url()).pathname.endsWith('/rpc/mrh_requestor_register_create_v1')&&
      res.request().postDataJSON()?.p_part_number===title),
    form.locator('[data-mrh-add-submit]').click(),
  ]);
  assert.equal(write.status(),200,'Signed browser register create did not succeed');
  const receipt=await write.json();
  assert.equal(receipt.status,'committed');
  assert.equal(receipt.part_number,title);
  const pageAfterCreate=await rpc(requester,'mrh_native_ordinary_page',{});
  let readback=pageAfterCreate;
  let found=readback.items.some(row=>row.id===receipt.item_id&&row.title===title);
  while(!found&&readback.has_more){
    readback=await rpc(requester,'mrh_native_ordinary_page',{p_after_id:readback.next_cursor.id,p_after_position:readback.next_cursor.position});
    found=readback.items.some(row=>row.id===receipt.item_id&&row.title===title);
  }
  assert.ok(found,'Committed register item missing from signed readback');
  const registerRow=page=>page.locator('tr').filter({hasText:title}).first();
  await openWithoutLegacy(requester,'#/material-sourcing',registerRow(requester.page));
  console.log('PASS: Requestor register create from browser, independent signed readback, and cold launch');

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

  const editorPage=await rpc(manager,'mrh_native_ordinary_page',{});
  assert.equal(editorPage.role,'ADMIN');
  assert.equal(editorPage.boardView,true);
  await openWithoutLegacy(manager,'#/boards/'+boardId+'/sourcing',registerRow(manager.page));

  const unassigned=await signIn(denied);
  await rpc(unassigned,'mrh_native_ordinary_page',{},403);
  await rpc(unassigned,'material_request_hub_create_request',{...args,p_fields:{name:'must deny'}},403);
  await rpc(unassigned,'material_request_hub_update_request',{...args,...id,p_fields:{name:'must deny'},p_expected_version:2},403);
  const blockedStorage=await unassigned.context.request.get(api+'/storage/v1/object/authenticated/'+bucket+'/'+object,{headers:unassigned.headers});
  assert.ok(!blockedStorage.ok(),'Unassigned account could download attachment');
  await openWithoutLegacy(unassigned,'#/material-sourcing',unassigned.page.getByText('Access denied by your workspace permissions.',{exact:true}));
  if(performanceResults)for(const [role,{saving}] of Object.entries(performanceResults))
    assert.ok(saving>=0.30,role+' median must improve by at least 30%');
  console.log('PASS: three real GoTrue accounts; register create; request create and versioned edit; attachment registration and exact byte round trip; denied RPCs and Storage; zero legacy loader calls on five signed routes.');
}finally{
  await browser?.close();
  if(server.listening)await new Promise(resolve=>server.close(resolve));
  await db.end().catch(()=>{});
}
