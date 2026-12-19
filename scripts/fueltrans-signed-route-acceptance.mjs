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
const boardId=WORK_MANAGEMENT_BOARD_IDS.fueltrans;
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
const {Client}=createRequire(resolve(process.env.FUELTRANS_TEST_DEPS,'package.json'))('pg');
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
        source.replace(loader,loader+'\n globalThis.fuelTransLegacyCalls.push({boardId,tab});'));
    }
    res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'});
    createReadStream(file).pipe(res);
  }catch{ if(!res.headersSent)res.writeHead(404).end(); }
});

async function actor(label) {
  const email='fueltrans-qa-'+label+'-'+randomUUID()+'@example.invalid';
  const password=randomBytes(24).toString('base64url');
  const response=await fetch(api+'/auth/v1/admin/users',{
    method:'POST',headers:{apikey:service,authorization:'Bearer '+service,'content-type':'application/json'},
    body:JSON.stringify({email,password,email_confirm:true}),
  });
  assert.ok(response.ok,'Disposable user setup failed ('+response.status+')');
  const {id}=await response.json();
  assert.ok(id,'Disposable Auth did not return a user ID');
  await db.query("insert into public.profiles(id,email,display_name,platform_role,status) values($1,$2,$3,'employee','active') on conflict(id) do update set display_name=excluded.display_name,platform_role=excluded.platform_role,status=excluded.status",[id,email,'FuelTrans QA '+label]);
  await db.query("insert into public.workspace_members(workspace_id,user_id,active) values($1,$2,true) on conflict(workspace_id,user_id) do update set active=true",[workspaceId,id]);
  return {id,email,password};
}

async function signIn(user) {
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.addInitScript(()=>{globalThis.fuelTransLegacyCalls=[];});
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



const home='#/fueltrans';
const pick=(page,selector)=>page.locator('#fueltrans-native-host '+selector);
const noLegacy=async page=>assert.deepEqual(await page.evaluate(()=>globalThis.fuelTransLegacyCalls),[]);
async function coldOpen(page,hash) {
  await page.goto(origin+'/?route-case='+randomUUID()+hash,{waitUntil:'domcontentloaded'});
  await page.getByText('Secure session',{exact:true}).waitFor();
}
async function seedBoard(id,name,owner) {
  await db.query("insert into public.work_boards(id,workspace_id,name,created_by,updated_by) values($1,$2,$3,$4,$4) on conflict(id) do nothing",[id,workspaceId,name,owner.id]);
}
async function grantBoard(id,user,role) {
  await db.query("insert into public.work_board_members(board_id,user_id,role) values($1,$2,$3) on conflict (board_id,user_id) do update set role=excluded.role",[id,user.id,role]);
}
async function fuelTransMember(user,role) {
  await db.query("insert into public.fueltrans_memberships(workspace_id,user_id,role,status,enabled) values($1,$2,$3,'active',true)",[workspaceId,user.id,role]);
}

try{
  await db.connect();
  // The historical M45 ledger predates Station Manager. Load its actual schema and RPCs only on this disposable stack.
  const stationMigration = '20261205093000_cp_ft_stations_01_station_manager.sql';
  await db.query(await readFile(resolve(root,'supabase','migrations',stationMigration),'utf8'));
  await db.query("notify pgrst, 'reload schema'");
  console.log('Prepared disposable Station Manager schema from '+stationMigration);
  const reporter=await actor('reporter'),support=await actor('support'),denied=await actor('unassigned');
  const standalone=randomUUID();
  await seedBoard(boardId,'FuelTrans Standalone',reporter);
  await seedBoard(standalone,'Standalone FuelTrans QA control',reporter);
  await grantBoard(boardId,reporter,'editor');
  await grantBoard(boardId,support,'editor');
  await grantBoard(standalone,reporter,'viewer');
  await fuelTransMember(reporter,'call_center_specialist');
  await fuelTransMember(support,'global_l1_support');
  const station='FTQA'+randomBytes(4).toString('hex').toUpperCase();
  await db.query("insert into private.fueltrans_stations(workspace_id,network,site_id,name,created_by,updated_by) values($1,'UNIOIL',$2,'Signed route QA Station',$3,$3)",[workspaceId,station,reporter.id]);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true});

  const user=await signIn(reporter),p=user.page;
  await coldOpen(p,home);
  await pick(p,'.ft-main').waitFor();
  await noLegacy(p);
  await coldOpen(p,home+'/create-ticket');
  await pick(p,'#ticket-form').waitFor();
  await pick(p,'[data-client-choice="UNIOIL"]').click();
  await pick(p,'[data-station-select]').selectOption(station);
  await pick(p,'#create-next').click();
  await pick(p,'select[name=category]').selectOption('POS Software Issue');
  await pick(p,'.source-choice[data-choice-field="systemType"][data-choice-value="POS"]').click();
  await pick(p,'.source-choice[data-choice-field="priority"][data-choice-value="Medium"]').click();
  await pick(p,'select[name=impactLevel]').selectOption({index:1});
  await pick(p,'#create-next').click();
  const title='Disposable native link '+randomUUID();
  await pick(p,'input[name=title]').fill(title);
  await pick(p,'textarea[name=description]').fill('Disposable signed CRM route acceptance. No real station is affected.');
  await pick(p,'select[name=reportingChannel]').selectOption({index:1});
  await pick(p,'#create-submit').click();
  await pick(p,'.ft-detail-columns').waitFor();
  const hash=new URL(p.url()).hash;
  assert.match(hash,/^#\/fueltrans\/ticket\/[a-f0-9-]{36}$/i);
  const ticketId=hash.split('/').at(-1);
  await pick(p,'.ft-main').getByText(title,{exact:true}).first().waitFor();
  await noLegacy(p);
  await coldOpen(p,'#/boards/'+boardId+'/fueltrans/ticket/'+ticketId);
  await pick(p,'.ft-detail-columns').waitFor();
  await pick(p,'.ft-main').getByText(title,{exact:true}).first().waitFor();
  assert.equal(new URL(p.url()).hash,hash);
  await noLegacy(p);
  console.log('PASS: signed reporter home, create and cold old ticket bookmark; zero legacy loader calls');

  const agent=await signIn(support),q=agent.page;
  await coldOpen(q,home+'/tickets');
  await pick(q,'.ft-main').getByText('Ticket Queue',{exact:true}).first().waitFor();
  await pick(q,'.ft-main').getByText(title,{exact:true}).first().waitFor();
  await noLegacy(q);
  await coldOpen(q,hash);
  await pick(q,'[data-ticket-action="claim-l1"]').click();
  await pick(q,'.ft-main').getByText('Under L1 Review',{exact:true}).first().waitFor();
  await noLegacy(q);
  await coldOpen(q,hash);
  await pick(q,'.ft-main').getByText('Under L1 Review',{exact:true}).first().waitFor();
  await noLegacy(q);
  console.log('PASS: signed support queue, cold native link, claim status action and persisted readback');

  const blocked=await signIn(denied);
  await coldOpen(blocked.page,hash);
  await blocked.page.getByRole('alert',{name:'FuelTrans application unavailable'}).waitFor();
  assert.equal(await pick(blocked.page,'.ft-detail-columns').count(),0);
  await noLegacy(blocked.page);
  console.log('PASS: unassigned account remains denied');
  await coldOpen(p,'#/boards/'+standalone+'/items');
  await p.waitForFunction(()=>globalThis.fuelTransLegacyCalls.length>0);
  assert.deepEqual(await p.evaluate(()=>globalThis.fuelTransLegacyCalls),[{boardId:standalone,tab:'items'}]);
  console.log('PASS: a standalone Board still uses its original loader');
}finally{
  await browser?.close();
  if(server.listening)await new Promise(resolve=>server.close(resolve));
  await db.end().catch(()=>{});
}
