/** FuelTrack+ mobile submit regression: actual CRM UI and disposable signed GoTrue/PostgREST. */
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve,sep,extname} from 'node:path';
import {chromium} from 'playwright';
import {FUELTRACK_V3_ID as boardId} from '../frontend/fueltrack-v3-application.js';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../frontend/workspace-identity.js';
import {FUELTRACK_PLATE_OPTIONS,FUELTRACK_PERSON_OPTIONS} from '../frontend/fueltrack-v3-reference-options.js';
assert.equal(process.env.GITHUB_ACTIONS,'true','Disposable GitHub runner required');
const status=JSON.parse(await readFile(process.argv[2],'utf8'));
function local(value){const url=new URL(value);assert.ok(['127.0.0.1','localhost'].includes(url.hostname));return url;}
const api=local(status.API_URL).origin,dbUrl=local(status.DB_URL).toString(),anon=status.ANON_KEY,service=status.SERVICE_ROLE_KEY;
assert.ok(anon&&service);
const {Client}=createRequire(resolve(process.env.FUELTRACK_TEST_DEPS,'package.json'))('pg');
const db=new Client({connectionString:dbUrl});const root=process.cwd();let origin,browser;
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{try{
 const path=new URL(req.url,origin).pathname;
 if(path==='/frontend/config.js')return res.writeHead(200,{'content-type':'text/javascript'}).end('export const SUPABASE_URL='+JSON.stringify(api)+';export const SUPABASE_PUBLISHABLE_KEY='+JSON.stringify(anon)+';export const APP_NAME="APSYNTRA CRM";');
 if(path==='/'||path==='/index.html'){
  const html=(await readFile(resolve(root,'index.html'),'utf8')).replace(/connect-src ([^;]+);/,(_,sources)=>'connect-src '+sources.replace(/(?:https|wss):\/\/[^\s;]+\.supabase\.co\s*/g,'')+' '+api+' '+api.replace(/^http/,'ws')+';');
  return res.writeHead(200,{'content-type':'text/html'}).end(html);
 }
 const file=resolve(root,'.'+path);if(!file.startsWith(root+sep)||!(await stat(file)).isFile())return res.writeHead(404).end();
 res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'});createReadStream(file).pipe(res);
}catch{if(!res.headersSent)res.writeHead(404).end();}});
async function actor(role){
 const email='fueltrack-submit-'+role.toLowerCase()+'-'+randomUUID()+'@example.invalid',password=randomBytes(24).toString('base64url');
 const response=await fetch(api+'/auth/v1/admin/users',{method:'POST',headers:{apikey:service,authorization:'Bearer '+service,'content-type':'application/json'},body:JSON.stringify({email,password,email_confirm:true})});
 assert.ok(response.ok,'Disposable GoTrue actor creation failed');const {id}=await response.json();assert.ok(id);
 await db.query("insert into public.profiles(id,email,display_name,platform_role,status) values($1,$2,$3,'employee','active') on conflict(id) do update set display_name=excluded.display_name,platform_role=excluded.platform_role,status='active'",[id,email,'FuelTrack QA '+role]);
 await db.query('insert into public.workspace_members(workspace_id,user_id,active) values($1,$2,true) on conflict(workspace_id,user_id) do update set active=true',[workspaceId,id]);
 await db.query("insert into public.apsyntra_workspace_module_roles(workspace_id,user_id,module_id,role,enabled) values($1,$2,'fueltrack-plus',$3,true) on conflict (workspace_id,user_id,module_id) do update set role=excluded.role,enabled=true",[workspaceId,id,role]);
 return {id,email,password,role};
}
async function rpc(s,name,data,status=200){const r=await s.context.request.post(api+'/rest/v1/rpc/'+name,{headers:s.headers,data});const result=await r.json();assert.equal(r.status(),status,name+' '+String(result?.message||'').slice(0,180));return result;}
async function signIn(user,width){
 const context=await browser.newContext({viewport:{width,height:844},isMobile:width===390,hasTouch:width===390,serviceWorkers:'block'});
 await context.route('**/*',route=>[origin,api].includes(new URL(route.request().url()).origin)?route.continue():route.abort());
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(25000);
 await page.goto(origin+'/#/login');await page.locator('#login-form input[type=email]').fill(user.email);await page.locator('#login-form input[type=password]').fill(user.password);
 const [login]=await Promise.all([page.waitForResponse(res=>new URL(res.url()).pathname==='/auth/v1/token'),page.locator('#login-form button[type=submit]').click()]);assert.equal(login.status(),200);
 const session=await login.json();assert.equal(session.user.id,user.id);const headers={apikey:anon,authorization:'Bearer '+session.access_token};const identity=await context.request.get(api+'/auth/v1/user',{headers});assert.equal(identity.status(),200);assert.equal((await identity.json()).id,user.id);
 const s={context,page,headers,errors};await page.locator('#login-form').waitFor({state:'hidden'});
 const before=await rpc(s,'wm_auth_access_context',{});assert.equal(before.user_id,user.id);
 if(before.workspace_id!==workspaceId){await rpc(s,'wm_ws01_select',{p_workspace_id:workspaceId,p_expected_workspace_id:before.workspace_id});await page.reload({waitUntil:'domcontentloaded'});await page.locator('#login-form').waitFor({state:'hidden'});}
 const after=await rpc(s,'wm_auth_access_context',{});assert.equal(after.workspace_id,workspaceId);assert.equal(await rpc(s,'has_module_access',{p_module_id:'fueltrack-plus'}),true);
 const snapshot=await rpc(s,'fueltrack_v3_read',{p_board_id:boardId,p_limit:200});assert.equal(snapshot.role,user.role);return s;
}
async function openForm(page){await page.goto(origin+'/#/fueltrack/new-request',{waitUntil:'domcontentloaded'});await page.locator('#ft3-new-request-form').waitFor();await page.locator('.ftx-submit').waitFor({state:'visible'});assert.equal(await page.locator('.ftx-submit').isEnabled(),true);}
const purpose='Controlled employee mobile submission acceptance';
async function fillVehicle(page){await page.locator('#ft3-plate').selectOption(FUELTRACK_PLATE_OPTIONS[0]);await page.locator('#ft3-owner').selectOption(FUELTRACK_PERSON_OPTIONS[0]);await page.locator('#ft3-origin').fill('Office');await page.locator('#ft3-destination').fill('Disposable QA site');await page.locator('#ft3-odometer').fill('123456');await page.locator('#ft3-distance').fill('42.75');await page.locator('#ft3-purpose').fill(purpose);assert.match(await page.locator('.ftx-progress').innerText(),/3\/3/);}
async function submit(page){
 const [res]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/rest/v1/rpc/fueltrack_v3_submit'&&r.request().method()==='POST'),page.locator('.ftx-submit').click()]);
 assert.equal(res.status(),200,'Signed submit RPC failed');const result=await res.json();assert.equal(result.state,'submitted');assert.equal(result.idempotent,false);await page.waitForURL(url=>url.hash==='#/fueltrack/requests');return result;
}
try{
 await db.connect();assert.ok((await db.query('select 1 from public.work_boards where id=$1 and workspace_id=$2 and status=\'active\'',[boardId,workspaceId])).rowCount===1);
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;browser=await chromium.launch({headless:true});
 const employee=await actor('User'),admin=await actor('Admin');const mobile=await signIn(employee,390),manager=await signIn(admin,1440);const {page}=mobile;
 let submits=0;page.on('request',r=>{if(new URL(r.url()).pathname==='/rest/v1/rpc/fueltrack_v3_submit'&&r.method()==='POST')submits++;});
 await openForm(page);await fillVehicle(page);await page.locator('#ft3-purpose').fill('short');await page.locator('.ftx-submit').click();await page.waitForFunction(()=>document.querySelector('#ft3-new-catalog-note')?.textContent.includes('Purpose must contain'));assert.equal(submits,0);assert.equal(await page.locator('#ft3-origin').inputValue(),'Office');assert.equal(await page.locator('.ftx-submit').isEnabled(),true);
 await page.locator('#ft3-purpose').fill(purpose);const first=await submit(page);assert.equal(submits,1);
 const row=await db.query('select details,state,requested_by from public.fueltrack_v3_requests where id=$1',[first.id]);assert.equal(row.rowCount,1);assert.equal(row.rows[0].requested_by,employee.id);assert.equal(row.rows[0].details.odometer,123456);assert.equal(row.rows[0].details.distance,42.75);assert.equal(row.rows[0].details.purpose,purpose);
 const rejected=await rpc(manager,'fueltrack_v3_decide',{p_board_id:boardId,p_request_id:first.id,p_expected_revision:first.revision,p_decision:'rejected',p_reason:'Disposable signed repeat test'});assert.equal(rejected.state,'rejected');
 await openForm(page);await fillVehicle(page);const repeat=await submit(page);assert.notEqual(repeat.id,first.id);assert.equal(submits,2);
 await openForm(page);await page.locator('label[for="ft3-mode-container"]').click();await page.locator('#ft3-quantity').selectOption('custom');await page.locator('#ft3-custom-count').fill('4');await page.locator('#ft3-responsible').selectOption(FUELTRACK_PERSON_OPTIONS[0]);await page.locator('#ft3-container-purpose').fill('Controlled container fuel request');
 const container=await submit(page);assert.notEqual(container.id,repeat.id);assert.equal(submits,3);
 const all=await db.query('select id,kind,state,details from public.fueltrack_v3_requests where requested_by=$1 order by created_at,id',[employee.id]);assert.equal(all.rowCount,3);assert.equal(all.rows.filter(r=>r.kind==='vehicle').length,2);assert.equal(all.rows.find(r=>r.id===container.id).details.containerCount,4);
 // Isolate the retry case with a fresh genuine employee. Only the recovery-key
 // storage slot is faulted; auth/session state and the actual signed RPC are untouched.
 const recoveryActor=await actor('User'),recovery=await signIn(recoveryActor,390),rp=recovery.page;
 const recoveryKey='apsyntra:fueltrack:v3:pending-submissions:v1';
 await recovery.context.addInitScript(key=>{
  const nativeGet=Storage.prototype.getItem,nativeSet=Storage.prototype.setItem;
  Storage.prototype.getItem=function(name){if(name===key&&window.__ftRecoveryFault==='read')throw new DOMException('Storage denied','SecurityError');return nativeGet.call(this,name);};
  Storage.prototype.setItem=function(name,value){if(name===key&&window.__ftRecoveryFault==='write')throw new DOMException('Storage denied','QuotaExceededError');return nativeSet.call(this,name,value);};
 },recoveryKey);
 await rp.reload({waitUntil:'domcontentloaded'});await openForm(rp);await fillVehicle(rp);
 const count=async()=>Number((await db.query('select count(*) from public.fueltrack_v3_requests where requested_by=$1',[recoveryActor.id])).rows[0].count);
 let recoveryCalls=[];rp.on('request',request=>{if(new URL(request.url()).pathname==='/rest/v1/rpc/fueltrack_v3_submit'&&request.method()==='POST')recoveryCalls.push(request.postDataJSON().p_client_key);});
 await rp.evaluate(()=>{window.__ftRecoveryFault='write';});await rp.locator('.ftx-submit').click();
 await rp.waitForFunction(()=>document.querySelector('#ft3-new-catalog-note')?.textContent.includes('safely save the submission recovery key'));
 assert.equal(recoveryCalls.length,0);assert.equal(await count(),0);assert.equal(await rp.locator('#ft3-purpose').inputValue(),purpose);
 await rp.evaluate(()=>{window.__ftRecoveryFault='';});
 // Commit on the disposable DB then deliberately drop the response seen by the browser.
 let lostReceipt;let resolveLost;const lost=new Promise(r=>resolveLost=r);
 const submitPattern='**/rest/v1/rpc/fueltrack_v3_submit';
 await rp.route(submitPattern,async route=>{try{const upstream=await route.fetch();assert.equal(upstream.status(),200);lostReceipt=await upstream.json();assert.equal(lostReceipt.idempotent,false);await route.abort('failed');resolveLost();}catch(e){resolveLost(e);}});
 await rp.locator('.ftx-submit').click();const lostError=await lost;if(lostError)throw lostError;
 await rp.locator('.ftx-submit').waitFor({state:'visible'});await rp.waitForFunction(()=>!document.querySelector('.ftx-submit')?.disabled);
 await rp.unroute(submitPattern);assert.equal(await count(),1);assert.equal(recoveryCalls.length,1);
 assert.equal(await rp.locator('#ft3-purpose').inputValue(),purpose);
 const recoveryRejected=await rpc(manager,'fueltrack_v3_decide',{p_board_id:boardId,p_request_id:lostReceipt.id,p_expected_revision:lostReceipt.revision,p_decision:'rejected',p_reason:'Disposable lost-ack recovery test'});assert.equal(recoveryRejected.state,'rejected');
 // A reload with temporarily inaccessible storage must not mint a replacement key.
 await rp.reload({waitUntil:'domcontentloaded'});await openForm(rp);await fillVehicle(rp);
 await rp.evaluate(()=>{window.__ftRecoveryFault='read';});await rp.locator('.ftx-submit').click();
 await rp.waitForFunction(()=>document.querySelector('#ft3-new-catalog-note')?.textContent.includes('safely save the submission recovery key'));
 assert.equal(recoveryCalls.length,1);assert.equal(await count(),1);assert.equal(await rp.locator('#ft3-purpose').inputValue(),purpose);
 await rp.evaluate(()=>{window.__ftRecoveryFault='';});
 const [replayResponse]=await Promise.all([rp.waitForResponse(r=>new URL(r.url()).pathname==='/rest/v1/rpc/fueltrack_v3_submit'),rp.locator('.ftx-submit').click()]);
 assert.equal(replayResponse.status(),200);const replay=await replayResponse.json();assert.equal(replay.id,lostReceipt.id);assert.equal(replay.idempotent,true);assert.equal(replay.state,'rejected');
 await rp.waitForURL(url=>url.hash==='#/fueltrack/requests');assert.equal(await count(),1);assert.deepEqual(recoveryCalls,[recoveryCalls[0],recoveryCalls[0]]);
 // Fresh, deliberate repeat after the recovered receipt clears the durable marker.
 await openForm(rp);await fillVehicle(rp);const deliberate=await submit(rp);assert.notEqual(deliberate.id,lostReceipt.id);assert.equal(await count(),2);assert.equal(recoveryCalls.length,3);assert.notEqual(recoveryCalls[2],recoveryCalls[0]);
 const recoveryAudit=await db.query("select request_id,count(*)::int as n from public.fueltrack_v3_audit_events where request_id=any($1::uuid[]) and operation='submit' group by request_id",[[lostReceipt.id,deliberate.id]]);assert.equal(recoveryAudit.rowCount,2);assert.ok(recoveryAudit.rows.every(r=>r.n===1));
 assert.deepEqual(recovery.errors,[]);
 console.log('FUELTRACK_RECOVERY_SIGNED_PASS storage write/read denial zero RPCs; lost ACK persisted exactly once; terminal replay same key and row; deliberate new submission once');
 const desktop=await signIn(await actor('User'),1440);await openForm(desktop.page);await fillVehicle(desktop.page);await submit(desktop.page);assert.deepEqual(desktop.errors,[]);assert.deepEqual(mobile.errors,[]);
 console.log('FUELTRACK_REAL_SIGNED_SUBMIT_PASS mobile invalid feedback; valid vehicle; identical terminal repeat; container; desktop vehicle; 4 exact signed writes, no duplicates, persisted request data and unchanged role scope');
}finally{await browser?.close();await db.end().catch(()=>{});if(server.listening)await new Promise(r=>server.close(r));}
