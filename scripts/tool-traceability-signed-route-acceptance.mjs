/** Signed browser acceptance against the isolated M45 Supabase replay. */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import { createToolTraceabilityRepository } from '../frontend/apps/ToolTraceability/repository.js';
import { WORK_MANAGEMENT_BOARD_IDS } from '../frontend/workspace-application-ownership.js';
const boardId=WORK_MANAGEMENT_BOARD_IDS.tools;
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
const {Client}=createRequire(resolve(process.env.TOOLS_TEST_DEPS,'package.json'))('pg');
const db=new Client({connectionString:dbUrl});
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
        source.replace(loader,loader+'\n globalThis.toolLegacyEntryCalls.push({boardId,tab});'));
    }
    res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'});
    createReadStream(file).pipe(res);
  }catch{ if(!res.headersSent)res.writeHead(404).end(); }
});

async function actor(label, role) {
  const email='tool-qa-'+label+'-'+randomUUID()+'@example.invalid';
  const password=randomBytes(24).toString('base64url');
  const response=await fetch(api+'/auth/v1/admin/users',{
    method:'POST',headers:{apikey:service,authorization:'Bearer '+service,'content-type':'application/json'},
    body:JSON.stringify({email,password,email_confirm:true}),
  });
  assert.ok(response.ok,'Disposable user setup failed ('+response.status+')');
  const {id}=await response.json();
  assert.ok(id,'Disposable Auth did not return a user ID');
  await db.query("insert into public.profiles(id,email,display_name,platform_role,status) values($1,$2,$3,'employee','active') on conflict(id) do update set display_name=excluded.display_name,platform_role=excluded.platform_role,status=excluded.status",[id,email,'Tool QA '+label]);
  await db.query("insert into public.workspace_members(workspace_id,user_id,active) values($1,$2,true) on conflict(workspace_id,user_id) do update set active=true",[workspaceId,id]);
  if(role)await db.query('insert into public.tool_traceability_memberships(workspace_id,user_id,role) values($1,$2,$3)',[workspaceId,id,role]);
  return {id,email,password};
}

async function signIn(user) {
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.addInitScript(()=>{globalThis.toolLegacyEntryCalls=[];});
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
  return signed;
}

async function rpc(session, name, data, expected=200) {
  const reply=await session.context.request.post(api+'/rest/v1/rpc/'+name,{headers:session.headers,data});
  const result=await reply.json();
  const diagnosis=reply.status()===expected?'':(' ('+String(result?.code||'')+' '+String(result?.message||'').slice(0,220)+')');
  assert.equal(reply.status(),expected,name+' returned '+reply.status()+diagnosis);
  return result;
}

// Keep these tests within the existing loopback-only GoTrue/PostgREST replay.
const quietProjectionKeys=['tools','requests','myRequests','personnel'];
const quietRpcNames=[
  'tool_traceability_role_policy_get_v1',
  'tool_traceability_list_tools','tool_traceability_list_requests',
  'tool_traceability_list_my_requests_v1','tool_traceability_personnel_list_v2',
];
async function operationalFingerprint() {
  const tables=[
    'public.tool_traceability_memberships','public.tool_traceability_tools','public.tool_traceability_requests',
    'public.tool_traceability_request_tools','public.tool_traceability_personnel_v2',
    'public.tool_traceability_updates','public.tool_traceability_attachments','public.tool_traceability_activity',
    'public.tool_traceability_reference_counters','private.tool_traceability_role_policy03a',
  ];
  const result={};
  for(const table of tables){
    const {rows}=await db.query(
      "select count(*)::integer as count,md5(coalesce(string_agg(to_jsonb(record_row)::text,'|' order by to_jsonb(record_row)::text),'')) as digest from "+table+" as record_row where workspace_id=$1",
      [workspaceId],
    );
    result[table]=rows[0];
  }
  return result;
}
function signedQuietRepository(session,userId) {
  const calls=[];
  const storage={getItem:()=>null,setItem(){throw Error('Unexpected quiet pending-marker write');},removeItem(){throw Error('Unexpected quiet pending-marker removal');}};
  const repo=createToolTraceabilityRepository({
    auth:{isSignedIn:true,userId},workspaceId,storage,
    api:{async rpc(name,args,options){
      calls.push({name,args,options});
      const response=await session.context.request.post(api+'/rest/v1/rpc/'+name,{headers:session.headers,data:args});
      const result=await response.json();
      if(!response.ok())throw Object.assign(Error(String(result?.message||'Signed RPC rejected')),{status:response.status(),code:result?.code});
      return result;
    }},
  });
  return {repo,calls};
}
async function verifySignedQuiet(session,user,role) {
  const {repo,calls}=signedQuietRepository(session,user.id);
  const before=await operationalFingerprint();
  const baseline=await repo.load();
  const access=await repo.access(); // Existing membership; verify the actual foreground role/policy.
  assert.equal(access.role,role);
  assert.equal(access.rolePolicy?.role,role);
  for(const group of ['sections','actions','actionLimits']){
    assert.ok(Object.keys(access.rolePolicy[group]).length>0);
    assert.ok(Object.values(access.rolePolicy[group]).every(value=>typeof value==='boolean'));
  }
  assert.deepEqual(Object.keys(access.rolePolicy.actionLimits).sort(),Object.keys(access.rolePolicy.actions).sort());
  calls.length=0;
  const result=await repo.readQuiet(baseline,access.rolePolicy);
  assert.deepEqual(result?.snapshot,Object.fromEntries(quietProjectionKeys.map(key=>[key,baseline[key]])));
  assert.deepEqual(result.policy,access.rolePolicy);
  assert.deepEqual(calls.map(call=>call.name),quietRpcNames);
  assert.deepEqual(calls.map(call=>call.args.p_limit??null),[null,200,200,50,null]);
  assert.equal(calls[0].args.p_role,null);
  assert.ok(calls.every(call=>call.args.p_workspace_id===workspaceId&&call.args.p_cursor==null&&call.options.requestKind!=='mutation'));
  assert.equal(repo.pendingSubmission(),null);
  assert.deepEqual(await operationalFingerprint(),before,'Signed quiet phase changed operational records');
  console.log('TOOL_TRACEABILITY_SIGNED_QUIET_PASS '+JSON.stringify({role,finiteReads:calls.length,matchingProjections:quietProjectionKeys.length,counts:Object.fromEntries(quietProjectionKeys.map(key=>[key,result.snapshot[key].length])),exactPolicy:true,unchangedOperationalTables:Object.keys(before).length}));
  return {snapshot:baseline,policy:access.rolePolicy};
}
async function verifyDeniedQuiet(session,user,baseline) {
  const {repo,calls}=signedQuietRepository(session,user.id);
  const before=await operationalFingerprint();
  await assert.rejects(repo.readQuiet(baseline.snapshot,baseline.policy),error=>error.status===403&&error.code==='42501');
  assert.deepEqual(calls.map(call=>call.name),[quietRpcNames[0]]);
  assert.equal(calls[0].args.p_role,null);
  assert.equal(repo.pendingSubmission(),null);
  assert.deepEqual(await operationalFingerprint(),before,'Denied background read must not provision membership or modify records');
  console.log('TOOL_TRACEABILITY_DENIED_QUIET_PASS '+JSON.stringify({reads:1,noProvision:true,unchangedOperationalTables:Object.keys(before).length}));
}

const home='#/tool-traceability';
const legacy=(scope,id)=>`#/boards/${boardId}/native/tools/${id}/${scope}`;
const record=(scope,id)=>`${home}/record/${scope}/${id}`;
const drawer=page=>page.locator('[data-tool-traceability-record]');
const noLegacy=async page=>assert.deepEqual(await page.evaluate(()=>globalThis.toolLegacyEntryCalls),[]);
const nativeTitle=(page,name)=>drawer(page).getByRole('heading',{name,exact:true});
async function coldOpen(page,hash) {
  // A fresh document prevents a redirect from hiding loader calls before reload.
  await page.goto(origin+'/?route-case='+randomUUID()+hash,{waitUntil:'domcontentloaded'});
  await page.getByText('Secure session',{exact:true}).waitFor();
}
async function expectRecord(page,hash,title,label) {
  const replies=[];
  const collect=response=>{
    const path=new URL(response.url()).pathname;
    if(/^\/rest\/v1\/rpc\/(wm_auth_access_context|wm_list_boards|work_board_access|tool_traceability_get_item|tool_traceability_bootstrap)$/.test(path))
      replies.push({rpc:path.split('/').at(-1),status:response.status()});
  };
  page.on('response',collect);
  try{
    await coldOpen(page,hash);
    await nativeTitle(page,title).waitFor();
    await noLegacy(page);
    assert.ok(!replies.some(row=>row.rpc==='tool_traceability_bootstrap'),'Saved records must not provision application membership');
  }catch(error){
    const view=await page.evaluate(()=>({
      hash:location.hash,
      loaderCalls:globalThis.toolLegacyEntryCalls?.length,
      nativeHost:!!document.querySelector('#tool-traceability-native-host'),
      drawer:!!document.querySelector('[data-tool-traceability-record]'),
      alerts:[...document.querySelectorAll('.toast,[role="alert"]')].map(node=>node.textContent?.trim().slice(0,150)).slice(-4),
    }));
    console.log(JSON.stringify({label,replies,view}));
    throw error;
  }finally{page.off('response',collect);}
}
async function search(page, query, title) {
  await page.locator('[data-global-search-open]').filter({visible:true}).first().click();
  await page.locator('.aps-global-search-input:visible').fill(query);
  await page.getByRole('option').filter({
    has:page.locator('.aps-global-search-option-title').getByText(title,{exact:true}),
  }).click();
}
async function grantBoard(user, board=boardId) {
  await db.query("insert into public.work_board_members(board_id,user_id,role) values($1,$2,'viewer') on conflict do nothing",[board,user.id]);
}
async function seedBoard(id,name,user) {
  await db.query("insert into public.work_boards(id,workspace_id,name,created_by,updated_by) values($1,$2,$3,$4,$4) on conflict(id) do nothing",
    [id,workspaceId,name,user.id]);
}
const access=(session,board)=>rpc(session,'work_board_access',{p_board_id:board,p_required:'view'});
const lookup=(session,scope,id,expected=200)=>rpc(session,'tool_traceability_get_item',
  {p_workspace_id:workspaceId,p_board:scope,p_item_id:id},expected);
try{
  await db.connect();
  const user=await actor('user','USER');
  const viewer=await actor('viewer','VIEWER');
  const boardOnly=await actor('board-only',null);
  const neither=await actor('unassigned',null);
  const standaloneId=randomUUID();
  await seedBoard(boardId,'Tool Traceability',user);
  await seedBoard(standaloneId,'Standalone release QA',user);
  for(const account of [user,viewer,boardOnly])await grantBoard(account);
  await grantBoard(user,standaloneId);
  const name='RouteFixture'+randomBytes(6).toString('hex');
  const toolName=name+' Torque Wrench',requestName=name+' Request',reference='QA-'+name;
  const toolId=(await db.query('insert into public.tool_traceability_tools(workspace_id,name,creator_user_id) values($1,$2,$3) returning id',
    [workspaceId,toolName,user.id])).rows[0].id;
  const requestId=(await db.query('insert into public.tool_traceability_requests(workspace_id,reference,name,creator_user_id) values($1,$2,$3,$4) returning id',
    [workspaceId,reference,requestName,user.id])).rows[0].id;
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true});

  const regular=await signIn(user);
  assert.equal(await access(regular,boardId),true);
  await coldOpen(regular.page,home);
  await regular.page.locator('#tool-traceability-native-host').waitFor();
  await noLegacy(regular.page);
  for(const [scope,id,title,result] of [['tools',toolId,toolName,toolName],['requests',requestId,requestName,reference]]){
    assert.equal((await lookup(regular,scope,id)).id,id);
    await coldOpen(regular.page,home);
    await search(regular.page,result,result);
    await nativeTitle(regular.page,title).waitFor();
    assert.equal(new URL(regular.page.url()).hash,record(scope,id));
    await noLegacy(regular.page);
    await regular.page.goBack();
    await drawer(regular.page).waitFor({state:'hidden'});
    await regular.page.goForward();
    await nativeTitle(regular.page,title).waitFor();
    await noLegacy(regular.page);
    await coldOpen(regular.page,legacy(scope,id));
    await nativeTitle(regular.page,title).waitFor();
    assert.equal(new URL(regular.page.url()).hash,record(scope,id));
    await noLegacy(regular.page);
    console.log('PASS: signed '+scope+' Global Search, Back/Forward and cold old bookmark');
  }

  await expectRecord(regular.page,record('tools',toolId),toolName,'USER native cold Tools');
  await expectRecord(regular.page,record('requests',requestId),requestName,'USER native cold Requests');
  const readOnly=await signIn(viewer);
  assert.equal(await access(readOnly,boardId),true);
  for(const [scope,id,title] of [['tools',toolId,toolName],['requests',requestId,requestName]]){
    assert.equal((await lookup(readOnly,scope,id)).id,id,'Viewer signed read must match the record');
    await expectRecord(readOnly.page,record(scope,id),title,'VIEWER native cold '+scope);
  }
  console.log('PASS: existing Viewer can open both native saved records');
  const signedQuietBaseline=await verifySignedQuiet(regular,user,'USER');
  await verifySignedQuiet(readOnly,viewer,'VIEWER');

  const noMembership=await signIn(boardOnly);
  assert.equal(await access(noMembership,boardId),true);
  for(const [scope,id] of [['tools',toolId],['requests',requestId]]){
    await lookup(noMembership,scope,id,403);
    await coldOpen(noMembership.page,legacy(scope,id));
    await noMembership.page.getByRole('alert').filter({hasText:'Access denied by your workspace permissions.'}).waitFor();
    assert.equal(await drawer(noMembership.page).count(),0);
    await noLegacy(noMembership.page);
    await lookup(noMembership,scope,id,403);
  }

  const noAccess=await signIn(neither);
  assert.equal(await access(noAccess,boardId),false);
  for(const [scope,id] of [['tools',toolId],['requests',requestId]]){
    await coldOpen(noAccess.page,record(scope,id));
    await noAccess.page.getByRole('alert').filter({hasText:'Access denied by your workspace permissions.'}).waitFor();
    assert.equal(await drawer(noAccess.page).count(),0);
    await noLegacy(noAccess.page);
  }
  console.log('PASS: Board-only and unassigned accounts cannot open either record');
  await verifyDeniedQuiet(noMembership,boardOnly,signedQuietBaseline);
  await verifyDeniedQuiet(noAccess,neither,signedQuietBaseline);
  await coldOpen(regular.page,'#/boards/'+standaloneId+'/items');
  await regular.page.waitForFunction(()=>globalThis.toolLegacyEntryCalls.length>0);
  assert.deepEqual(await regular.page.evaluate(()=>globalThis.toolLegacyEntryCalls),[{boardId:standaloneId,tab:'items'}]);
  console.log('PASS: standalone Board still uses its original loader');
}finally{
  await browser?.close();
  if(server.listening)await new Promise(resolve=>server.close(resolve));
  await db.end().catch(()=>{});
}
