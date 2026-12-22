/** Authenticate real users against an isolated M45 Supabase replay. Never use a hosted project. */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { createSecureServer } from 'node:http2';
import { brotliCompressSync, constants as compression } from 'node:zlib';
import { readFile, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import {addStartupProbe} from './lib/crm-startup-timing.mjs';
import {profileSharedStartupPairs} from './lib/crm-startup-signed-browser.mjs';
import {addMaterialSaveProbe} from './lib/material-save-probe.mjs';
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
const startupProfile=process.env.CRM_STARTUP_PROFILE==='1';
const baseline='0ab397fbed8f8633a70c0da3619965d79efe54a2';
assert.equal(startupProfile,true,'Paired startup pilot is opt-in in the disposable runner only');
const baselineFiles=new Map();
const changed=execFileSync('git',['diff','--name-only',baseline,'HEAD','--','index.html','frontend'],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
for(const path of changed){
  assert.ok(path==='index.html'||path.startsWith('frontend/'),'Unexpected baseline override');
  try{baselineFiles.set('/'+path,execFileSync('git',['show',baseline+':'+path],{maxBuffer:4*1024*1024}));}
  catch{baselineFiles.set('/'+path,null);}
}
console.log('CRM_STARTUP_BASELINE '+JSON.stringify({baseline,candidate:process.env.GITHUB_SHA,baselineOverrides:changed}));
const pilotHeader='x-crm-startup-arm';
const basePath='/APSYNTRACRM';
const packageRoot=resolve(process.env.CRM_STARTUP_OUTPUT);
const manifest=JSON.parse(await readFile(resolve(packageRoot,'manifest.json'),'utf8'));
const entry=manifest.entries.find(([name])=>name==='startup-0')?.[1];
assert.match(entry,/^startup-0-[A-Za-z0-9_-]+\.js$/);
assert.deepEqual(changed.sort(),[
  'frontend/app.js',
  'frontend/apps/MaterialSourcing/native-entry.js',
  'frontend/data.js',
  'frontend/notification-host.js',
  'frontend/tests/board-session-cache.test.mjs',
  'frontend/tests/material-sourcing-native-entry.test.mjs',
  'frontend/tests/notification-host.test.mjs',
],'Only the isolated Material and background notification candidates and their regression tests may differ from the deployed control');
assert.equal(manifest.packaged[0],1,'Expected exactly one conservative package');
console.log('CRM_STARTUP_PACKAGE '+JSON.stringify(manifest));
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml'};
const loader='async function loadBoard(boardId,tab,draftType=null,draftEditId=null,nativeContext=null){';
let origin,browser;
// CDN-shaped, loopback-only HTTPS/HTTP2 delivery. Cache the encoded public assets
// by content, not by request identity; no authorization or operational data is cached.
const encodedAssets=new Map();
function sendAsset(req,res,type,body){
  const bytes=Buffer.isBuffer(body)?body:Buffer.from(body);
  const headers={'content-type':type,'cache-control':'public, max-age=0, must-revalidate','vary':'accept-encoding'};
  if(/^(text\/|image\/svg)/.test(type)&&/\bbr\b/.test(req.headers['accept-encoding']||'')){
    const key=bytes.toString('base64');
    let encoded=encodedAssets.get(key);
    if(!encoded){
      encoded=brotliCompressSync(bytes,{params:{[compression.BROTLI_PARAM_QUALITY]:4}});
      encodedAssets.set(key,encoded);
    }
    headers['content-encoding']='br';
    return res.writeHead(200,headers).end(encoded);
  }
  return res.writeHead(200,headers).end(bytes);
}
const server=createSecureServer({
  key:await readFile(process.env.CRM_CDN_PILOT_KEY),
  cert:await readFile(process.env.CRM_CDN_PILOT_CERT),
  allowHTTP1:false,
},async(req,res)=>{
  try{
    const pathname=new URL(req.url,origin).pathname;
    if(!pathname.startsWith(basePath+'/'))return res.writeHead(404).end();
    const path=pathname.slice(basePath.length);
    const arm=req.headers[pilotHeader]||'candidate';
    assert.ok(arm==='control'||arm==='candidate','Unknown isolated startup arm');
    const key=path==='/'?'/index.html':path;
    const controlOverride=arm==='control'&&baselineFiles.has(key);
    const baselineBytes=controlOverride?baselineFiles.get(key):null;
    if(controlOverride&&!baselineBytes)return res.writeHead(404).end();
    const readSource=async file=>controlOverride?baselineBytes.toString('utf8'):readFile(file,'utf8');
    if(path==='/frontend/'+entry){
      if(arm!=='candidate')return res.writeHead(404).end();
      return sendAsset(req,res,'text/javascript',await readFile(resolve(packageRoot,entry)));
    }
    if(path==='/frontend/config.js'){
      return sendAsset(req,res,'text/javascript',
        'export const SUPABASE_URL='+JSON.stringify(api)+';export const SUPABASE_PUBLISHABLE_KEY='+JSON.stringify(anon)+';export const APP_NAME="APSYNTRA CRM";');
    }
    if(path==='/'||path==='/index.html'){
      let html=(await readSource(resolve(root,'index.html'))).replace(/connect-src ([^;]+);/,(_,sources)=>
        'connect-src '+sources.replace(/(?:https|wss):\/\/[^\s;]+\.supabase\.co\s*/g,'')+' '+api+' '+api.replace(/^http/,'ws')+';');
      if(arm==='candidate'){
        const pattern=/(<script\b[^>]*\btype="module"[^>]*\bsrc=")\.\/frontend\/app\.js[^"]*(")/g;
        assert.equal([...html.matchAll(pattern)].length,1,'Expected one core module element');
        html=html.replace(pattern,'$1'+basePath+'/frontend/'+entry+'$2');
      }
      return sendAsset(req,res,'text/html',html);
    }
    const file=resolve(root,'.'+path);
    if(!file.startsWith(root+sep)||(!controlOverride&&!(await stat(file)).isFile()))return res.writeHead(404).end();
    if(path==='/frontend/app.js'){
      const original=await readSource(file);
      const source=startupProfile?addMaterialSaveProbe(path,addStartupProbe(path,original)):original;
      assert.equal(source.split(loader).length,2);
      return sendAsset(req,res,'text/javascript',
        source.replace(loader,loader+'\n globalThis.mrhLegacyEntryCalls.push({boardId,tab});'));
    }
    if(startupProfile&&path==='/frontend/performance-critical-path.js'){
      return sendAsset(req,res,'text/javascript',addStartupProbe(path,await readSource(file)));
    }
    return sendAsset(req,res,mime[extname(file)]||'application/octet-stream',controlOverride?baselineBytes:await readFile(file));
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

async function signIn(user,arm='candidate') {
  const context=await browser.newContext({serviceWorkers:'block',ignoreHTTPSErrors:true});
  await context.addInitScript(()=>{globalThis.mrhLegacyEntryCalls=[];globalThis.__mrhSaveTrace=[];});
  await context.route('**/*',route=>{
    const host=new URL(route.request().url()).origin;
    if(host===origin)return route.continue({headers:{...route.request().headers(),[pilotHeader]:arm}});
    return host===api?route.continue():route.abort();
  });
  const page=await context.newPage();
  page.setDefaultTimeout(25000);
  await page.goto(origin+basePath+'/#/login');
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
  // Force a new document, not a hash change racing an earlier form handler.
  // Then exercise the same direct link and its cold reload as before.
  await page.goto('about:blank');
  await page.goto(origin+basePath+'/'+hash,{waitUntil:'domcontentloaded'});
  await page.reload({waitUntil:'domcontentloaded'});
  try{
    await marker.waitFor();
  }catch(error){
    const main=await page.locator('main').first().innerText({timeout:5000}).catch(()=>'Main content unavailable');
    throw new Error('Signed route '+hash+' did not render expected content: '+main.slice(0,1100),{cause:error});
  }
  assert.deepEqual(await page.evaluate(()=>globalThis.mrhLegacyEntryCalls),[],hash);
}


async function compareSignedRegisterSaves(requestor,requester){
  const control=await signIn(requestor,'control');
  const sessions={control,candidate:requester};
  const results=[];
  try{
    for(let round=1;round<=6;round++){
      for(const arm of round%2?['control','candidate']:['candidate','control']){
        const signed=sessions[arm],page=signed.page;
        const title='Disposable save pair '+round+' '+arm+' '+randomUUID();
        const form=page.locator('#mrh-add-material-form');
        const errors=[];
        const onError=error=>errors.push(error.name);
        page.on('pageerror',onError);
        try{
          await openWithoutLegacy(signed,'#/material-sourcing/add',form);
          await form.locator('[name=partNumber]').fill(title);
          for(const [name,value] of [['brand','Disposable QA'],['description','Signed register save pair'],['quantity','1']]){
            const field=form.locator('[name='+name+']');
            if(await field.isEnabled())await field.fill(value);
          }
          const source=form.locator('[name=sourceType]');
          if(await source.isEnabled())await source.selectOption('Local');
          await page.evaluate(()=>{globalThis.__mrhSaveTrace=[];});
          const started=await page.evaluate(()=>performance.now());
          const [response]=await Promise.all([
            page.waitForResponse(res=>new URL(res.url()).pathname.endsWith('/rpc/mrh_requestor_register_create_v1')&&
              res.request().postDataJSON()?.p_part_number===title),
            form.locator('[data-mrh-add-submit]').click(),
          ]);
          assert.equal(response.status(),200,'Signed browser save must return a successful response');
          const receipt=await response.json();
          assert.equal(receipt.status,'committed');
          assert.equal(receipt.part_number,title);
          let uiMs=null;
          try{
            const ready=await page.waitForFunction(({title})=>{
              const form=document.querySelector('#mrh-add-material-form');
              const row=[...document.querySelectorAll('tr')].find(r=>r.textContent.includes(title)&&r.getClientRects().length);
              const completed=globalThis.__mrhSaveTrace?.some(event=>event.stage==='finally-after-control');
              return !form&&row&&completed?performance.now():0;
            },{title},{timeout:5000});
            uiMs=await ready.jsonValue()-started;
          }catch(error){if(error.name!=='TimeoutError')throw error;}
          const evidence=await page.evaluate(()=>({
            hash:location.hash,formPresent:!!document.querySelector('#mrh-add-material-form'),
            buttonText:document.querySelector('[data-mrh-add-submit]')?.textContent?.trim()??null,
            buttonDisabled:document.querySelector('[data-mrh-add-submit]')?.disabled??null,
            drawer:!!document.querySelector('.mrh-detail-drawer'),
            trace:globalThis.__mrhSaveTrace,legacy:globalThis.mrhLegacyEntryCalls.length,
          }));
          assert.equal(evidence.legacy,0);
          const readback=await rpc(signed,'mrh_native_ordinary_page',{p_limit:500});
          assert.equal(readback.items.filter(row=>row.title===title&&row.id===receipt.item_id).length,1);
          assert.equal(readback.items.filter(row=>row.title===title).length,1,'Save must create exactly one material');
          const registerRow=page.locator('tr').filter({hasText:title}).first();
          await openWithoutLegacy(signed,'#/material-sourcing',registerRow);
          const after=await rpc(signed,'mrh_native_ordinary_page',{p_limit:500});
          assert.equal(after.items.filter(row=>row.title===title&&row.id===receipt.item_id).length,1);
          assert.equal(after.items.filter(row=>row.title===title).length,1);
          const result={round,arm,uiMs,uiPass:uiMs!==null,persisted:true,duplicates:0,errors,evidence};
          results.push(result);
          console.log('CRM_MATERIAL_SAVE_PAIR '+JSON.stringify(result));
        }finally{page.off('pageerror',onError);}
      }
    }
    const summary={control:results.filter(x=>x.arm==='control'&&x.uiPass).length,
      candidate:results.filter(x=>x.arm==='candidate'&&x.uiPass).length,
      persisted:results.filter(x=>x.persisted).length,
      duplicates:results.reduce((n,x)=>n+x.duplicates,0),
      errors:results.reduce((n,x)=>n+x.errors.length,0)};
    console.log('CRM_MATERIAL_SAVE_SUMMARY '+JSON.stringify(summary));
    assert.deepEqual(summary,{control:6,candidate:6,persisted:12,duplicates:0,errors:0},
      'Both exact arms must return to the register after all six signed saves');
  }finally{await control.context.close();}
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
  origin='https://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true});
  const requester=await signIn(requestor);
  const args={p_workspace_id:workspaceId};
  const scopedPage=await rpc(requester,'mrh_native_ordinary_page',{});
  assert.equal(scopedPage.role,'REQUESTOR');
  assert.equal(scopedPage.boardView,false,'Requestor received unexpected Board visibility');
  await compareSignedRegisterSaves(requestor,requester);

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
  assert.ok(pageAfterCreate.items.some(row=>row.id===receipt.item_id&&row.title===title),'Committed register item missing from signed readback');
  const registerRow=page=>page.locator('tr').filter({hasText:title}).first();
  await requester.page.waitForFunction(()=>{
    const submit=document.querySelector('#mrh-add-material-form [data-mrh-add-submit]');
    return !submit||!submit.disabled;
  },null,{timeout:25000});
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

  const manager=await signIn(editor);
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
  console.log('PASS: three real GoTrue accounts; register create; request create and versioned edit; attachment registration and exact byte round trip; denied RPCs and Storage; zero legacy loader calls on five signed routes.');
  // Verify the initial background refresh is eventually published, then use
  // the actual bell and explicit refresh controls without waiting for a quiet route.
  await requester.page.addInitScript(()=>{
    globalThis.__signedInboxEvidence=[];
    window.addEventListener('apsyntra:notifications:update',event=>{
      const detail=event.detail;
      globalThis.__signedInboxEvidence.push({userId:detail.userId,workspaceId:detail.workspaceId,
        sources:detail.sources.map(source=>source.source)});
    });
  });
  await requester.page.goto(origin+basePath+'/#/overview',{waitUntil:'domcontentloaded'});
  // A hash-only goto may retain the previous document; force a fresh document
  // so the inbox event observer is installed before boot.
  await requester.page.reload({waitUntil:'domcontentloaded'});
  await requester.page.waitForFunction(()=>globalThis.__signedInboxEvidence?.length>=1,null,{timeout:12000});
  const bell=requester.page.locator('[data-aps-monday-notifications]').filter({visible:true}).first();
  await bell.click();
  const refresh=requester.page.getByRole('button',{name:'Refresh notifications',exact:true});
  await refresh.waitFor();
  await requester.page.waitForFunction(()=>globalThis.__signedInboxEvidence.length>=2,null,{timeout:12000});
  await refresh.click();
  await requester.page.waitForFunction(()=>globalThis.__signedInboxEvidence.length>=3,null,{timeout:12000});
  const inboxResults=await requester.page.evaluate(()=>globalThis.__signedInboxEvidence);
  for(const sample of inboxResults){
    assert.equal(sample.userId,requestor.id);
    assert.equal(sample.workspaceId,workspaceId);
    for(const source of ['timetracker','order-intake','intracom','chatroom'])assert.ok(sample.sources.includes(source));
  }
  await requester.page.getByRole('button',{name:'Close notifications',exact:true}).click();
  console.log('PASS: background bell publication, explicit open and refresh, signed inbox sources and identity retained.');
  await profileSharedStartupPairs({browser,origin,basePath,api,pilotHeader,actors:[['Requestor',requester],['Material Admin',manager]],savedLink,savedTitle:edited.name});
}finally{
  await browser?.close();
  if(server.listening)await new Promise(resolve=>server.close(resolve));
  await db.end().catch(()=>{});
}
