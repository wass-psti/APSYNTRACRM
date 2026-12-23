/** Signed browser acceptance against the isolated M45 Supabase replay. */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import { WORK_MANAGEMENT_BOARD_IDS } from '../frontend/workspace-application-ownership.js';
const boardId=WORK_MANAGEMENT_BOARD_IDS.evaluation;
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
const {Client}=createRequire(resolve(process.env.EVALUATION_TEST_DEPS,'package.json'))('pg');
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
        source.replace(loader,loader+'\n globalThis.evaluationLegacyCalls.push({boardId,tab});'));
    }
    res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'});
    createReadStream(file).pipe(res);
  }catch{ if(!res.headersSent)res.writeHead(404).end(); }
});

async function actor(label) {
  const email='evaluation-qa-'+label+'-'+randomUUID()+'@example.invalid';
  const password=randomBytes(24).toString('base64url');
  const response=await fetch(api+'/auth/v1/admin/users',{
    method:'POST',headers:{apikey:service,authorization:'Bearer '+service,'content-type':'application/json'},
    body:JSON.stringify({email,password,email_confirm:true}),
  });
  assert.ok(response.ok,'Disposable user setup failed ('+response.status+')');
  const {id}=await response.json();
  assert.ok(id,'Disposable Auth did not return a user ID');
  await db.query("insert into public.profiles(id,email,display_name,platform_role,status) values($1,$2,$3,'employee','active') on conflict(id) do update set display_name=excluded.display_name,platform_role=excluded.platform_role,status=excluded.status",[id,email,'Evaluation QA '+label]);
  await db.query("insert into public.workspace_members(workspace_id,user_id,active) values($1,$2,true) on conflict(workspace_id,user_id) do update set active=true",[workspaceId,id]);
  return {id,email,password};
}

async function signIn(user) {
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.addInitScript(()=>{globalThis.evaluationLegacyCalls=[];});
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


const home='#/employee-evaluation';
const native=id=>home+'/record/'+id;
const legacy=id=>'#/boards/'+boardId+'/native/evaluation/'+id;
const drawer=page=>page.locator('[data-employee-evaluation-record]');
const noLegacy=async page=>assert.deepEqual(await page.evaluate(()=>globalThis.evaluationLegacyCalls),[]);
async function coldOpen(page,hash) {
  await page.goto(origin+'/?case='+randomUUID()+hash,{waitUntil:'domcontentloaded'});
  await page.getByText('Secure session',{exact:true}).waitFor();
}
async function expectRecord(page,hash,id,title) {
  await coldOpen(page,hash);
  try{
    await drawer(page).getByRole('heading',{name:title,exact:true}).waitFor();
    assert.equal(new URL(page.url()).hash,native(id));
    await noLegacy(page);
  }catch(error){
    const state=await page.evaluate(()=>({
      hash:location.hash,loaderCalls:globalThis.evaluationLegacyCalls.length,
      alerts:[...document.querySelectorAll('[role="alert"]')].map(node=>node.textContent.trim()).filter(Boolean).slice(-4),
    }));
    console.log(JSON.stringify({case:'cold record',...state}));
    throw error;
  }
}
async function board(id,name,owner) {
  await db.query("insert into public.work_boards(id,workspace_id,name,created_by,updated_by) values($1,$2,$3,$4,$4) on conflict(id) do nothing",[id,workspaceId,name,owner.id]);
}
async function grantBoard(id,user) {
  await db.query("insert into public.work_board_members(board_id,user_id,role) values($1,$2,'viewer') on conflict do nothing",[id,user.id]);
}
async function employee(actor,role,name,supervisor=null) {
  await db.query("insert into public.apsyntra_workspace_module_roles(workspace_id,user_id,module_id,role,enabled) values($1,$2,'employee-eval',$3,true) on conflict(workspace_id,user_id,module_id) do update set role=excluded.role, enabled=true",[workspaceId,actor.id,role]);
  return (await db.query("insert into public.employee_evaluation_employees(workspace_id,auth_user_id,employee_code,name,email,role,supervisor_id) values($1,$2,$3,$4,$5,$6,$7) returning id",[workspaceId,actor.id,randomUUID(),name,actor.email,role,supervisor])).rows[0].id;
}
async function evaluation(employeeId,period) {
  return (await db.query("insert into public.employee_evaluation_evaluations(workspace_id,employee_id,period,status,overall_score) values($1,$2,$3,'Finalized',4) returning id",[workspaceId,employeeId,period])).rows[0].id;
}
const access=session=>rpc(session,'work_board_access',{p_board_id:boardId,p_required:'view'});
const ids=snapshot=>snapshot.evaluations.map(item=>item.id);

try{
  await db.connect();
  const manager=await actor('supervisor'),staff=await actor('employee'),other=await actor('other'),boardOnly=await actor('board-only');
  const name='EvaluationFixture'+randomBytes(5).toString('hex');
  const managerId=await employee(manager,'supervisor',name+' Supervisor');
  const staffId=await employee(staff,'employee',name+' Employee',managerId);
  const otherId=await employee(other,'employee',name+' Other');
  const own=await evaluation(staffId,'2026-Q4'),foreign=await evaluation(otherId,'2026-Q4');
  const standaloneId=randomUUID();
  await board(boardId,'Employee Evaluation',manager);
  await board(standaloneId,'Standalone evaluation QA control',manager);
  for(const user of [manager,staff,other,boardOnly])await grantBoard(boardId,user);
  await grantBoard(standaloneId,staff);

  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true});

  const user=await signIn(staff),p=user.page;
  assert.equal(await access(user),true);
  assert.deepEqual(ids(await rpc(user,'employee_evaluation_my_snapshot',{})),[own]);
  await rpc(user,'employee_evaluation_management_snapshot',{},403);
  await coldOpen(p,home);
  await p.locator('#employee-evaluation-native-host').waitFor();
  await noLegacy(p);
  await p.locator('[data-global-search-open]:visible').first().click();
  await p.locator('.aps-global-search-input:visible').fill(name+' Employee');
  await p.getByRole('option').filter({has:p.locator('.aps-global-search-option-title')
    .getByText(name+' Employee',{exact:true})}).click();
  const heading=drawer(p).getByRole('heading',{name:name+' Employee',exact:true});
  await heading.waitFor();
  assert.equal(new URL(p.url()).hash,native(own));
  await noLegacy(p);
  await p.goBack();await drawer(p).waitFor({state:'hidden'});
  await p.goForward();await heading.waitFor();await noLegacy(p);
  await expectRecord(p,native(own),own,name+' Employee');
  await expectRecord(p,legacy(own),own,name+' Employee');
  console.log('PASS: signed employee home, Global Search, Back/Forward, native and old bookmarks; zero legacy loads');

  const supervisor=await signIn(manager),m=supervisor.page;
  assert.equal(await access(supervisor),true);
  assert.deepEqual(ids(await rpc(supervisor,'employee_evaluation_management_snapshot',{})),[own]);
  await expectRecord(m,native(own),own,name+' Employee');
  await expectRecord(m,legacy(own),own,name+' Employee');
  console.log('PASS: signed supervisor opens direct report; out-of-scope evaluation is not in management snapshot');

  const boardUser=await signIn(boardOnly);
  assert.equal(await access(boardUser),true);
  await rpc(boardUser,'employee_evaluation_my_snapshot',{},403);
  await rpc(boardUser,'employee_evaluation_management_snapshot',{},403);
  for(const [page,id] of [[p,foreign],[m,foreign],[boardUser.page,own]]){
    await coldOpen(page,legacy(id));
    await page.getByRole('alert').filter({hasText:'The evaluation is no longer available in the signed application view.'}).waitFor();
    assert.equal(await drawer(page).count(),0);
    await noLegacy(page);
  }
  console.log('PASS: employee, supervisor and Board-only accounts cannot open evaluations outside their signed scope');
  await coldOpen(p,'#/boards/'+standaloneId+'/items');
  await p.waitForFunction(()=>globalThis.evaluationLegacyCalls.length>0);
  assert.deepEqual(await p.evaluate(()=>globalThis.evaluationLegacyCalls),[{boardId:standaloneId,tab:'items'}]);
  console.log('PASS: standalone Board retains its original loader');
}finally{
  await browser?.close();
  if(server.listening)await new Promise(resolve=>server.close(resolve));
  await db.end().catch(()=>{});
}
