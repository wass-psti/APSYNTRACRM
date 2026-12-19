/** Signed browser acceptance against the isolated Supabase stack. */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import { seed } from './fixtures/frt-supabase-staging-seed.mjs';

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
const {Client}=createRequire(resolve(process.env.FRT_WIZARD_TEST_DEPS,'package.json'))('pg');
const db=new Client({connectionString:dbUrl});
const root=resolve('.cloudflare-build','APSYNTRACRM');
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml'};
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
    res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'});
    createReadStream(file).pipe(res);
  }catch{ if(!res.headersSent)res.writeHead(404).end(); }
});

async function signIn(user) {
  const context=await browser.newContext({serviceWorkers:'block'});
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
  assert.equal(session.user.id,user.actor);
  const headers={apikey:anon,authorization:'Bearer '+session.access_token};
  const verified=await context.request.get(api+'/auth/v1/user',{headers});
  assert.equal(verified.status(),200);
  assert.equal((await verified.json()).id,user.actor);
  await page.getByText('Secure session',{exact:true}).waitFor();
  const signed={context,page,headers};
  return signed;
}

async function rpc(session, name, data, expected=200) {
  const reply=await session.context.request.post(api+'/rest/v1/rpc/'+name,{headers:session.headers,data});
  const result=await reply.json();
  const diagnosis=reply.status()===expected?'':(' ('+String(result?.code||'')+' '+String(result?.message||'').slice(0,220)+')');
  assert.equal(reply.status(),expected,name+' returned '+reply.status()+diagnosis);
  return result;
}




const workspace='00000000-0000-4000-8000-000000000001';
async function createEmployee() {
  const email='access-employee-'+randomUUID()+'@fixture.invalid';
  const password='Disposable-'+randomBytes(16).toString('hex');
  const res=await fetch(api+'/auth/v1/admin/users',{
    method:'POST',
    headers:{apikey:service,authorization:'Bearer '+service,'content-type':'application/json'},
    body:JSON.stringify({email,password,email_confirm:true}),
  });
  assert.ok(res.ok,'Disposable GoTrue provisioning failed: '+res.status);
  const {id:actor}=await res.json();
  await db.query("insert into public.profiles(id,status,platform_role,email,display_name) values($1,'active','member',$2,'Disposable employee')",[actor,email]);
  await db.query("insert into public.workspace_members(workspace_id,user_id,active) values($1,$2,true)",[workspace,actor]);
  await db.query("insert into public.module_role_assignments values($1,'fund-released-tracker','REQUESTOR',true)",[actor]);
  await db.query("insert into public.frt_memberships(workspace_id,user_id,role,enabled,status) values($1,$2,'REQUESTOR',true,'active')",[workspace,actor]);
  return {email,password,actor};
}
async function goto(page,path) {
  await page.goto(origin+'/#/'+path);
  await page.getByText('Secure session',{exact:true}).waitFor({state:'attached'});
}
async function verifySidebar(page) {
  const nav=page.locator('.aps-sidebar');
  await nav.getByRole('link',{name:'Teams',exact:true}).waitFor({state:'attached'});
  assert.equal(await nav.locator('a[href="#/native-application-access"]').count(),0);
}
async function setupAdmin(actor) {
  // Use the released effective-role check and scope guard; the staging stack
  // exposes only a minimal read-only role directory. No writer is installed.
  const released=await readFile('supabase/migrations/20261112121235_cp_urm04b_crm_admin_capability_parity_20261112.sql','utf8');
  const start=released.indexOf('CREATE OR REPLACE FUNCTION public.apsyntra_role_is_admin()');
  const end=released.indexOf('-- Separate internal guard',released.indexOf('REVOKE ALL ON FUNCTION public.apsyntra_role_require_scope',start));
  assert.ok(start>=0&&end>start);
  await db.query(released.slice(start,end));
  await db.query("insert into public.apsyntra_crm_platform_roles(workspace_id,user_id,role) values($1,$2,'admin')",[workspace,actor]);
  await db.query(`
    CREATE FUNCTION public.apsyntra_role_user_management_snapshot(p_workspace_id uuid)
    RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fixture$
    BEGIN
      PERFORM public.apsyntra_role_require_scope(p_workspace_id);
      RETURN jsonb_build_object('workspaceId',p_workspace_id,'adminVerified',true,
        'users',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name,'email',p.email,
          'platformRole',p.platform_role,'protected',false,'activeWorkspaceCount',1))
          from public.profiles p join public.workspace_members m on p.id=m.user_id
          where m.workspace_id=p_workspace_id and m.active),'[]'::jsonb),
        'modules','[]'::jsonb,
        'moduleAssignments',coalesce((select jsonb_agg(jsonb_build_object('userId',a.user_id,'moduleId',a.module_id,
          'role',a.role,'enabled',a.enabled,'updatedAt',null))
          from public.module_role_assignments a join public.workspace_members m on a.user_id=m.user_id
          where m.workspace_id=p_workspace_id and m.active),'[]'::jsonb),
        'boards','[]'::jsonb,'boardAssignments','[]'::jsonb);
    END
    $fixture$;
    REVOKE ALL ON FUNCTION public.apsyntra_role_user_management_snapshot(uuid) FROM public,anon;
    GRANT EXECUTE ON FUNCTION public.apsyntra_role_user_management_snapshot(uuid) TO authenticated;
  `);
  await db.query("notify pgrst, 'reload schema'");
}
async function assignmentState() {
  const r=await db.query("select user_id,module_id,role,enabled from public.module_role_assignments order by user_id,module_id,role");
  return r.rows;
}
try {
  await db.connect();
  const admin=await seed(db,api,service);
  const employee=await createEmployee();
  await setupAdmin(admin.actor);
  const before=await assignmentState();
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true});

  const elevated=await signIn(admin);
  assert.equal(await rpc(elevated,'apsyntra_role_is_admin',{}),true);
  console.log('SIGNED_APP_SETTINGS_ADMIN_AUTH_OK');
  await goto(elevated.page,'settings');
  await verifySidebar(elevated.page);
  await elevated.page.locator('#account-access-recovery').getByRole('link',{name:'Open Native Application Access'}).click();
  await elevated.page.getByRole('heading',{name:'Native Application Access'}).waitFor();
  await goto(elevated.page,'role-configuration');
  await elevated.page.getByRole('heading',{name:'Native Application Access'}).waitFor();
  assert.equal(new URL(elevated.page.url()).hash,'#/native-application-access');
  assert.equal((await rpc(elevated,'apsyntra_role_user_management_snapshot',{p_workspace_id:workspace})).adminVerified,true);
  console.log('SIGNED_APP_SETTINGS_ADMIN_RECOVERY_PASS');

  await goto(elevated.page,'fund-tracker');
  await elevated.page.getByRole('tab',{name:'Role Configuration',exact:true}).click();
  await elevated.page.getByRole('button',{name:'Manage application roles',exact:true}).click();
  await elevated.page.getByRole('dialog').getByRole('button',{name:'Open Access Configuration',exact:true}).click();
  await elevated.page.getByRole('heading',{name:/Fund (?:Released )?Tracker.*Access Configuration/i}).waitFor();
  await elevated.page.getByRole('dialog').getByRole('button',{name:'Cancel',exact:true}).click();
  assert.equal(new URL(elevated.page.url()).hash.split('?')[0],'#/fund-tracker');
  await elevated.page.locator('.aps-sidebar').getByRole('link',{name:'Teams',exact:true}).click();
  await elevated.page.locator('#teams-route-host').waitFor();
  assert.equal(new URL(elevated.page.url()).hash,'#/user-role-management');
  console.log('SIGNED_APP_SETTINGS_ADMIN_LOCAL_AND_TEAMS_PASS');
  await elevated.context.close();

  const ordinary=await signIn(employee);
  assert.equal(await rpc(ordinary,'apsyntra_role_is_admin',{}),false);
  await goto(ordinary.page,'settings');
  await verifySidebar(ordinary.page);
  assert.equal(await ordinary.page.locator('#account-access-recovery').count(),0);
  await goto(ordinary.page,'fund-tracker');
  await ordinary.page.getByRole('button',{name:/New Fund Request/i}).first().waitFor();
  assert.equal(await ordinary.page.getByRole('tab',{name:'Role Configuration',exact:true}).count(),0);
  await rpc(ordinary,'apsyntra_role_user_management_snapshot',{p_workspace_id:workspace},403);
  await ordinary.context.close();
  assert.deepEqual(await assignmentState(),before);
  console.log('SIGNED_APP_SETTINGS_ACCEPTANCE_PASS: two GoTrue sessions, same-app access dialog, legacy recovery, Teams and no assignment writes');
} finally {
  await browser?.close();
  if(server.listening)await new Promise(resolve=>server.close(resolve));
  await db.end();
}
