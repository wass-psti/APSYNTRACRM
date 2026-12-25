/** Signed browser acceptance against the isolated M45 Supabase replay. */
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { verifyStagedStartup } from './timetracker-shared-startup-staging.mjs';
import { chromium } from 'playwright';
import { WORK_MANAGEMENT_BOARD_IDS } from '../frontend/workspace-application-ownership.js';
import { TIMETRACKER_SHARED_OJT_USER_ID } from '../frontend/apps/TimeTracker/time-tracker-ojt.js';
const boardId=WORK_MANAGEMENT_BOARD_IDS.timetracker;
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
const {Client}=createRequire(resolve(process.env.TIMETRACKER_TEST_DEPS,'package.json'))('pg');
const db=new Client({connectionString:dbUrl});
const root=process.cwd();
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml'};
const loader='async function loadBoard(boardId,tab,draftType=null,draftEditId=null,nativeContext=null){';
const appSource=await readFile(resolve(root,'frontend/app.js'),'utf8');
let origin,browser;
const browserConfig='export const SUPABASE_URL='+JSON.stringify(api)+';export const SUPABASE_PUBLISHABLE_KEY='+JSON.stringify(anon)+';export const APP_NAME="APSYNTRA CRM";';
function decorateHost(source){
 assert.equal(source.split(loader).length,2);
 return source.replace(loader,loader+'\n globalThis.timeTrackerLegacyCalls.push({boardId,tab});')
  .replace('const startupCriticalPath=createStartupCriticalPath();',
   'const startupCriticalPath=createStartupCriticalPath();globalThis.clockStartupSample=()=>startupCriticalPath.snapshot();');
}
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,origin);
    const path=url.pathname;
    if(path==='/frontend/config.js'){
      return res.writeHead(200,{'content-type':'text/javascript'}).end(
        browserConfig);
    }
    if(path==='/'||path==='/index.html'){
      const source=await readFile(resolve(root,'index.html'),'utf8');
      const html=source.replace(/connect-src ([^;]+);/,(_,sources)=>
        'connect-src '+sources.replace(/(?:https|wss):\/\/[^\s;]+\.supabase\.co\s*/g,'')+' '+api+' '+api.replace(/^http/,'ws')+';');
      return res.writeHead(200,{'content-type':'text/html'}).end(html);
    }
    const file=resolve(root,'.'+path);
    if(!file.startsWith(root+sep)||!(await stat(file)).isFile())return res.writeHead(404).end();
    if(path==='/frontend/app.js'){
      const source=appSource;
      return res.writeHead(200,{'content-type':'text/javascript'}).end(decorateHost(source));
    }
    res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'});
    createReadStream(file).pipe(res);
  }catch{ if(!res.headersSent)res.writeHead(404).end(); }
});

async function actor(label, fixedId) {
  // The existing shared OJT contract checks its designated identity in this loopback-only stack.
  const email=fixedId?'ojt@watchdogautomation.com.ph':'timetracker-qa-'+label+'-'+randomUUID()+'@example.invalid';
  const password=randomBytes(24).toString('base64url');
  const response=await fetch(api+'/auth/v1/admin/users',{
    method:'POST',headers:{apikey:service,authorization:'Bearer '+service,'content-type':'application/json'},
    body:JSON.stringify({email,password,email_confirm:true,...(fixedId?{id:fixedId}:{})}),
  });
  assert.ok(response.ok,'Disposable user setup failed ('+response.status+')');
  const {id}=await response.json();
  assert.ok(id,'Disposable Auth did not return a user ID');
  if(fixedId)assert.equal(id,fixedId,'Shared OJT fixture must use its designated test identity');
  await db.query("insert into public.profiles(id,email,display_name,platform_role,status) values($1,$2,$3,'employee','active') on conflict(id) do update set display_name=excluded.display_name,platform_role=excluded.platform_role,status=excluded.status",[id,email,'TimeTracker QA '+label]);
  await db.query("insert into public.workspace_members(workspace_id,user_id,active) values($1,$2,true) on conflict(workspace_id,user_id) do update set active=true",[workspaceId,id]);
  return {id,email,password};
}

async function signIn(user, internId, siteOrigin=origin, entry='/') {
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.addInitScript(()=>{globalThis.timeTrackerLegacyCalls=[];});
  await context.route('**/*',route=>[siteOrigin,api].includes(new URL(route.request().url()).origin)?route.continue():route.abort());
  const page=await context.newPage();
  page.setDefaultTimeout(25000);
  await page.goto(siteOrigin+entry+'#/login');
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
  }
  const current=await rpc(signed,'wm_auth_access_context',{});
  assert.equal(current.workspace_id,workspaceId,'Test account must be signed into Work Management');
  if(internId){
    await page.locator('#ojt-app-identity').selectOption(internId);
    await page.getByRole('button',{name:'Continue to workspace'}).click();
  }
  await page.getByText('Secure session',{exact:true}).waitFor();
  return signed;
}

async function rpc(session, name, data, expected=200) {
  const reply=await session.context.request.post(api+'/rest/v1/rpc/'+name,{headers:session.headers,data});
  const result=await reply.json();
  const diagnosis=reply.status()===expected?'':(' ('+String(result?.code||'')+' '+String(result?.message||'').slice(0,220)+')');
  assert.equal(reply.status(),expected,name+' returned '+reply.status()+diagnosis);
  return result;
}


const home='#/time-tracker';
const old='#/boards/'+boardId;
const view=(page,name)=>page.locator('.tt-application[data-tt-view="'+name+'"]');
const logRecord=(page,id)=>page.locator('[data-tt-log-detail-dialog][data-record-id="'+id+'"]');
const otRecord=(page,id)=>page.locator('.tt-ot-request[data-request-id="'+id+'"] .tt-ot-detail');
const noLegacy=async page=>assert.deepEqual(await page.evaluate(()=>globalThis.timeTrackerLegacyCalls),[]);

async function coldOpen(page,hash){
  await page.goto(origin+'/?case='+randomUUID()+hash,{waitUntil:'domcontentloaded'});
  await page.getByText('Secure session',{exact:true}).waitFor();
}
async function applicationRole(user,role,module='time-tracker'){
  await db.query("insert into public.apsyntra_workspace_module_roles(workspace_id,user_id,module_id,role,enabled) values($1,$2,$4,$3,true) on conflict (workspace_id,user_id,module_id) do update set role=excluded.role,enabled=true",[workspaceId,user.id,role,module]);
}
async function boardAccess(id,user){
  await db.query("insert into public.work_board_members(board_id,user_id,role) values($1,$2,'viewer') on conflict do nothing",[id,user.id]);
}
async function sharedIntern(user){
  await db.query("insert into private.tt_ojt_shared_accounts(workspace_id,board_id,shared_user_id,enabled,updated_by) values($1,$2,$3,true,$3) on conflict (workspace_id,board_id,shared_user_id) do update set enabled=true",[workspaceId,boardId,user.id]);
  return (await db.query("insert into private.tt_ojt_interns(workspace_id,board_id,shared_user_id,display_name,active,created_by) values($1,$2,$3,'Signed Route QA Intern',true,$3) returning id",[workspaceId,boardId,user.id])).rows[0].id;
}

let stage='setup';
try{
  await db.connect();
  const employee=await actor('employee'),hr=await actor('hr'),denied=await actor('board-only');
  const ojt=await actor('shared-ojt',TIMETRACKER_SHARED_OJT_USER_ID);
  await applicationRole(employee,'Employee');
  await applicationRole(hr,'HR');
  await applicationRole(ojt,'Employee');
  await db.query("insert into private.tt_employee_departments(workspace_id,user_id,department,changed_by) values($1,$2,'OJT',$2) on conflict (workspace_id,user_id) do update set department=excluded.department",[workspaceId,ojt.id]);
  await db.query("insert into private.tt_employee_departments(workspace_id,user_id,department,changed_by) values($1,$2,'Information Technology',$2) on conflict (workspace_id,user_id) do update set department=excluded.department",[workspaceId,employee.id]);
  await boardAccess(boardId,ojt);
  const internId=await sharedIntern(ojt);
  const standalone=randomUUID();
  await db.query("insert into public.work_boards(id,workspace_id,name,created_by,updated_by) values($1,$2,'Standalone TimeTracker route control',$3,$3)",[standalone,workspaceId,employee.id]);
  await boardAccess(standalone,employee);
  await boardAccess(boardId,denied);
  const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const attendanceId=randomUUID(),otId=randomUUID();
  const attendance={version:1,selection:{location:'',department:''},records:[{
    id:attendanceId,ownerId:'cloud:'+employee.id,ownerName:'TimeTracker QA employee',
    clockIn:{timestamp:date+'T00:00:00.000Z',location:'Office-Base Duty',department:'Information Technology'},
    clockOut:{timestamp:date+'T08:00:00.000Z',location:'Office-Base Duty',status:'On time'}
  }]};
  await db.query("insert into public.module_state_entries(workspace_id,module_id,state_key,scope,owner_key,value,revision,updated_by) values($1,'time-tracker','timetracker.attendance.v1','shared','*',$2,1,$3) on conflict (workspace_id,module_id,state_key,scope,owner_key) do update set value=excluded.value,revision=module_state_entries.revision+1,updated_by=excluded.updated_by",[workspaceId,JSON.stringify(attendance),employee.id]);
  await db.query("insert into public.timetracker_ot_requests(id,workspace_id,owner_id,ot_date,start_time,end_time,duration_minutes,reason,submitted_by,submission_source,status) values($1,$2,$3,$4,'18:00','19:00',60,'Disposable TimeTracker native route acceptance',$3,'employee','Submitted')",[otId,workspaceId,employee.id,date]);

  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});

  stage='employee native launch';
  const signed=await signIn(employee),page=signed.page;
  const authority=await rpc(signed,'native_application_board_context',{p_module_id:'time-tracker'});
  assert.equal(authority.role,'Employee');
  await coldOpen(page,home);
  await view(page,'clock').waitFor();
  await noLegacy(page);
  stage='employee signed OT fixture readback';
  const otSnapshot=await rpc(signed,'timetracker_ot_snapshot',{p_board_id:boardId});
  const otFixture=otSnapshot.rows?.find(row=>row.id===otId);
  assert.ok(otFixture,'Signed OT snapshot lacks fixture; mode='+otSnapshot.mode+', scope='+otSnapshot.scope);
  assert.equal(otFixture.date,date);
  assert.equal(otFixture.status,'Submitted');
  console.log('PASS: existing signed OT snapshot returned the same disposable request');
  stage='employee old launch and record paths';
  await coldOpen(page,old+'/attendance');
  await view(page,'clock').waitFor();
  assert.equal(new URL(page.url()).hash,home+'/view/clock');
  await noLegacy(page);
  for(const prefix of [home,old]){
    await coldOpen(page,prefix+'/attendance/'+attendanceId);
    await logRecord(page,attendanceId).waitFor();
    assert.equal(new URL(page.url()).hash,home+'/attendance/'+attendanceId);
    await noLegacy(page);
    await coldOpen(page,prefix+'/overtime/'+otId);
    try{
      await otRecord(page,otId).waitFor();
    }catch(error){
      console.log(await page.evaluate(id=>({
        hash:location.hash,view:document.querySelector('[data-tt-view]')?.getAttribute('data-tt-view'),
        matchingRow:!!document.querySelector('[data-request-id="'+id+'"]'),
        selected:document.querySelector('[data-action="tt-ot-status"][aria-pressed="true"]')?.getAttribute('data-status'),
        period:document.querySelector('[data-tt-ot-period]')?.textContent,
        alerts:[...document.querySelectorAll('.tt-native [role="alert"]')].map(n=>n.textContent.trim()).slice(0,3)
      }),otId));
      throw error;
    }
    assert.equal(new URL(page.url()).hash,home+'/overtime/'+otId);
    await noLegacy(page);
  }
  console.log('PASS: signed Employee Clock and old bookmarks; attendance and OT selected via native and old record paths; zero legacy loader calls');

  stage='warm OT to Log';
  let stateReads=0;
  page.on('request',request=>{if(new URL(request.url()).pathname.endsWith('/rpc/list_module_state'))stateReads++;});
  await coldOpen(page,home+'/view/ot');
  await view(page,'ot').locator('[data-request-id="'+otId+'"]').waitFor();
  const directReads=stateReads;
  assert.ok(directReads>0,'Direct OT must get the full signed snapshot');
  const start=Date.now();
  await page.locator('a[href="'+home+'/view/log"]:visible').first().click();
  await view(page,'log').locator('[data-record-id="'+attendanceId+'"]').first().waitFor();
  assert.equal(stateReads,directReads,'OT → Log must not repeat the signed module-state snapshot');
  await noLegacy(page);
  console.log('PASS: signed OT → Log reused its full snapshot ('+(Date.now()-start)+' ms observed)');

  stage='HR signed attendance and OT';
  const manager=await signIn(hr);
  assert.equal((await rpc(manager,'native_application_board_context',{p_module_id:'time-tracker'})).role,'HR');
  await coldOpen(manager.page,home+'/attendance/'+attendanceId);
  await logRecord(manager.page,attendanceId).waitFor();
  await coldOpen(manager.page,home+'/overtime/'+otId);
  await otRecord(manager.page,otId).waitFor();
  await noLegacy(manager.page);
  console.log('PASS: HR opened the authorized attendance and overtime records');

  stage='shared OJT identity and Clock';
  const intern=await signIn(ojt,internId);
  await coldOpen(intern.page,old);
  await view(intern.page,'clock').waitFor();
  assert.equal(await intern.page.locator('a[href="'+home+'/view/employees"]').count(),0);
  await noLegacy(intern.page);
  console.log('PASS: shared OJT kept its signed intern identity on an old bookmark');

  stage='denied and standalone controls';
  const noApp=await signIn(denied);
  assert.equal(await rpc(noApp,'work_board_access',{p_board_id:boardId,p_required:'view'}),true);
  await rpc(noApp,'native_application_board_context',{p_module_id:'time-tracker'},403);
  await coldOpen(noApp.page,old+'/overtime/'+otId);
  await noApp.page.getByText(/TimeTracker native application access is unavailable/).first().waitFor();
  assert.equal(await otRecord(noApp.page,otId).count(),0);
  await noLegacy(noApp.page);
  await coldOpen(page,'#/boards/'+standalone);
  await page.getByText('Standalone TimeTracker route control',{exact:true}).first().waitFor();
  assert.ok((await page.evaluate(()=>globalThis.timeTrackerLegacyCalls)).some(call=>call.boardId===standalone));
  console.log('PASS: Board-only account remains denied; standalone Board still uses its original loader');

  stage='staging-only local Worker and signed cross-app release checks';
  // The M45 TimeTracker replay predates this registered Fund Tracker entry.
  // Reuse its exact committed contract only on the verified loopback database.
  const nativeContextPresent=await db.query("select to_regprocedure('public.native_fund_tracker_context()') is not null as installed");
  if(!nativeContextPresent.rows[0].installed){
   const name='20261216234255_cp_native_fund_tracker_context_01b.sql';
   const migration=await readFile(resolve(root,'supabase/migrations',name));
   const manifest=JSON.parse(await readFile(resolve(root,'supabase/migration-source-manifest.json'),'utf8'));
   const pinned=manifest.forward_migrations.find(entry=>entry.file===name);
   assert.equal(migration.length,pinned?.bytes,'Unexpected registered Fund Tracker entry length');
   assert.equal(createHash('sha256').update(migration).digest('hex'),pinned?.sha256,
    'Unexpected registered Fund Tracker entry digest');
   await db.query(migration.toString('utf8'));
   await db.query("notify pgrst, 'reload schema'");
   console.log('TT_STAGING_REPLAY_FRT_NATIVE '+JSON.stringify({version:pinned.version,disposable:true}));
  }
  await applicationRole(employee,'Admin','order-intake');
  await applicationRole(employee,'User','tradelink');
  // Fund Tracker uses the existing central application assignment plus its signed domain membership.
  await db.query("insert into public.module_role_assignments(user_id,module_id,role,enabled,assigned_by) values($1,'fund-released-tracker','REQUESTOR',true,$1) on conflict(user_id,module_id) do update set role=excluded.role,enabled=true",[employee.id]);
  await boardAccess(WORK_MANAGEMENT_BOARD_IDS.tradelink,employee);
  await boardAccess(WORK_MANAGEMENT_BOARD_IDS.frt,employee);
  await db.query("insert into public.frt_companies(workspace_id,code,name,display_order) select $1::uuid,c.code,c.name,c.n from (values ('WAO','Watchdog Automation',1),('WASS','Watchdog Automation Sales',2),('PSTI','PSTI',3)) as c(code,name,n) on conflict do nothing",[workspaceId]);
  await db.query("insert into public.frt_memberships(workspace_id,user_id,role,enabled,status,display_name) values($1,$2,'REQUESTOR',true,'active','Staging Fund Requestor') on conflict(workspace_id,user_id) do update set role=excluded.role,enabled=true,status='active'",[workspaceId,employee.id]);
  await db.query("insert into public.order_intake_orders(workspace_id,po_number,client_name,po_date,date_received,delivery_date,currency,po_amount,vat_rate,vat_exclusive_amount,vat_amount,procurement_expenses,gross_profit,status,company,industry,fiscal_year) values($1,'STAGE-PO-001','Disposable Staging Customer',$2,$2,$2,'PHP',112,12,100,12,5,95,'Processed','Fixture','Fixture',extract(year from $2::date)::integer)",[workspaceId,date]);
  await verifyStagedStartup({root,api,config:browserConfig,signIn,employee,alternate:employee,workspaceId,attendanceId,standaloneId:standalone});

}catch(error){
  console.error('TimeTracker signed acceptance failed at: '+stage);
  throw error;
}finally{
  await browser?.close();
  if(server.listening)await new Promise(resolve=>server.close(resolve));
  await db.end();
}
