/** Measure Teams dialogs using genuine disposable Supabase Auth and the real CRM route. */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';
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
const {Client}=createRequire(resolve(process.env.ROLE_UI_TEST_DEPS,'package.json'))('pg');
const db=new Client({connectionString:dbUrl});
const root=resolve('.cloudflare-build/APSYNTRACRM');
const basePath='/APSYNTRACRM';
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml'};
let origin,browser;
const server=createServer(async(req,res)=>{
  try{
    const pathname=new URL(req.url,origin).pathname;
    if(!pathname.startsWith(basePath+'/'))return res.writeHead(404).end();
    const path=pathname.slice(basePath.length);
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

async function actor(label, role) {
  const email='teams-ui-'+label+'-'+randomUUID()+'@example.invalid';
  const password=randomBytes(24).toString('base64url');
  const response=await fetch(api+'/auth/v1/admin/users',{
    method:'POST',headers:{apikey:service,authorization:'Bearer '+service,'content-type':'application/json'},
    body:JSON.stringify({email,password,email_confirm:true}),
  });
  assert.ok(response.ok,'Disposable user setup failed ('+response.status+')');
  const {id}=await response.json();
  assert.ok(id,'Disposable Auth did not return a user ID');
  await db.query("insert into public.profiles(id,email,display_name,platform_role,status) values($1,$2,$3,$4,'active') on conflict(id) do update set display_name=excluded.display_name,platform_role=excluded.platform_role,status=excluded.status",[id,email,'Teams UI '+label,role]);
  await db.query("insert into public.workspace_members(workspace_id,user_id,active) values($1,$2,true) on conflict(workspace_id,user_id) do update set active=true",[workspaceId,id]);
  return {id,email,password,admin:role==='admin_general_manager'};
}

async function signIn(user) {
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.route('**/*',route=>[origin,api].includes(new URL(route.request().url()).origin)?route.continue():route.abort());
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
  assert.equal(await rpc(signed,'apsyntra_role_is_admin',{}),user.admin,'Expected real signed CRM role');
  return signed;
}

async function rpc(session, name, data, expected=200) {
  const reply=await session.context.request.post(api+'/rest/v1/rpc/'+name,{headers:session.headers,data});
  const result=await reply.json();
  const diagnosis=reply.status()===expected?'':(' ('+String(result?.code||'')+' '+String(result?.message||'').slice(0,220)+')');
  assert.equal(reply.status(),expected,name+' returned '+reply.status()+diagnosis);
  return result;
}
const home='#/user-role-management';
const snapshot=session=>rpc(session,'apsyntra_org_teams_snapshot',{p_workspace_id:workspaceId});
const modal=page=>page.locator('.teams-subdialog');
async function measure(page,width,label){
 const row=modal(page).locator('.teams-dialog-buttons');
 await row.waitFor();
 const geometry=await row.evaluate(el=>{
   return {width:el.clientWidth,scroll:el.scrollWidth,buttons:[...el.querySelectorAll('button')].map(button=>{
    const box=button.getBoundingClientRect(),style=getComputedStyle(button);
    return {text:button.textContent,height:box.height,width:box.width,top:box.top,padding:style.paddingInline,
      font:style.fontSize,weight:style.fontWeight,clipped:button.scrollWidth>button.clientWidth+1};
   })};
 });
 assert.equal(geometry.buttons.length,2);
 assert.ok(geometry.scroll<=geometry.width+1);
 assert.equal(geometry.buttons[1].text,label);
 for(const b of geometry.buttons){assert.equal(b.height,width<=720?44:40);assert.equal(b.padding,'12px');assert.equal(b.font,'13px');assert.equal(b.weight,'650');assert.equal(b.clipped,false);}
 assert.equal(geometry.buttons[0].top,geometry.buttons[1].top);
 if(width<=720)assert.equal(geometry.buttons[0].width,geometry.buttons[1].width);
 console.log(JSON.stringify({width,theme:await page.locator('.teams-dialog').getAttribute('data-teams-theme'),label,geometry}));
 // Observe the real click path without replacing handlers or invoking a synthetic click.
 await page.evaluate(()=>{
   const host=document.querySelector('#teams-route-host'),button=document.querySelector('[data-teams-cancel]');
   const identify=node=>node instanceof Element?{tag:node.tagName,classes:node.className?.baseVal??node.className,
     cancel:node.hasAttribute('data-teams-cancel'),action:node.getAttribute('data-action')}:null;
   const rect=button.getBoundingClientRect();
   const evidence={before:{button:identify(button),hit:identify(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)),
      withinHost:host?.contains(button),active:identify(document.activeElement)},events:[]};
   window.teamsClickEvidence=evidence;
   for(const [node,location] of [[window,'window'],[document,'document'],[host,'host']]){
     for(const type of ['pointerdown','pointerup','click']){
       node?.addEventListener(type,event=>evidence.events.push({location,type,target:identify(event.target),
         defaultPrevented:event.defaultPrevented,connected:button.isConnected,
         withinHost:host?.contains(event.target)}),{capture:true,once:true});
     }
   }
 });
 await modal(page).getByRole('button',{name:'Cancel',exact:true}).click();
 try{await modal(page).waitFor({state:'hidden',timeout:5000});}
 catch(error){
   console.log('TEAMS_CANCEL_EVIDENCE '+JSON.stringify(await page.evaluate(()=>{
     const host=document.querySelector('#teams-route-host'),button=document.querySelector('[data-teams-cancel]');
     return {...window.teamsClickEvidence,after:{modalCount:document.querySelectorAll('.teams-subdialog').length,
       withinHost:host?.contains(button),buttonConnected:button?.isConnected,
       hash:location.hash,dialogBusy:document.querySelector('.teams-dialog')?.getAttribute('aria-busy')}};
   })));
   throw error;
 }
}
try{
 await db.connect();
 const admin=await actor('admin','admin_general_manager'),employee=await actor('employee','employee');
 const teamId=randomUUID();
 await db.query('insert into private.apsyntra_org_teams(id,workspace_id,name) values($1,$2,$3)',[teamId,workspaceId,'Disposable UI team']);
 await db.query('insert into private.apsyntra_org_team_members(workspace_id,team_id,user_id) values($1,$2,$3)',[workspaceId,teamId,employee.id]);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true});
 const owner=await signIn(admin),page=owner.page;
 page.on('pageerror',error=>console.log('TEAMS_PAGE_ERROR '+error.name+' '+error.message.slice(0,180)));
 const before=await snapshot(owner);
 let commands=0;
 page.on('request',request=>{if(new URL(request.url()).pathname.endsWith('/apsyntra_org_teams_change'))commands++;});
 await page.goto(origin+basePath+'/'+home,{waitUntil:'domcontentloaded'});
 await page.locator('[data-action="teams-create"]:enabled').waitFor();
 for(const width of [320,390,768,1440])for(const theme of ['light','dark']){
  await page.setViewportSize({width,height:900});
  if(await page.locator('.teams-dialog').getAttribute('data-teams-theme')!==theme){
   await page.locator('[data-action="teams-theme"]').click();
   await page.locator('.teams-dialog[data-teams-theme="'+theme+'"]').waitFor();
  }
  await page.locator('[data-action="teams-create"]').click();
  await measure(page,width,'Create');
  await page.locator('[data-action="teams-select"][data-team-id="'+teamId+'"]').click();
  if(await page.locator('.teams-header-menu').getAttribute('open')===null)await page.locator('.teams-header-menu > summary').click();
  await page.locator('[data-action="teams-rename"]').click();
  await measure(page,width,'Save');
  if(await page.locator('.teams-header-menu').getAttribute('open')===null)await page.locator('.teams-header-menu > summary').click();
  await page.locator('[data-action="teams-delete"]').click();
  await measure(page,width,'Delete team');
  await page.locator('[data-action="teams-directory"]').click();
 }
 assert.equal(commands,0);
 assert.deepEqual(await snapshot(owner),before,'Cancelled dialogs must not change disposable records');
 const denied=await signIn(employee);
 await rpc(denied,'apsyntra_org_teams_snapshot',{p_workspace_id:workspaceId},403);
 await denied.page.goto(origin+basePath+'/'+home,{waitUntil:'domcontentloaded'});
 await denied.page.getByText('Secure session',{exact:true}).waitFor();
 // The existing denied service must never expose management controls.
 await denied.page.locator('.teams-dialog').waitFor();
 await denied.page.locator('.teams-dialog [data-action="teams-create"]:disabled').waitFor();
 assert.equal(await denied.page.locator('[data-action="teams-create"]:enabled').count(),0);
 console.log('PASS: 24 genuine signed Teams confirmation cases, denied employee, zero mutating requests and exact snapshot unchanged');
}finally{await browser?.close();if(server.listening)await new Promise(resolve=>server.close(resolve));await db.end().catch(()=>{});}
