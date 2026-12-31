/** CP-WS-OPTIONS-02: the real app against a small fake workspace server. No
 * credentials, network or production writes. */
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
import {chromium} from 'playwright';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../frontend/workspace-identity.js';
const origin='http://localhost',root=process.cwd(),id=n=>'12345678-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(1),main=workspaceId,test=id(20),team=id(30),email='workspace-fixture@example.invalid',shots=process.env.BOARD_PARITY_SCREENSHOT_DIR;
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
if(shots)await mkdir(shots,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
try{
for(const [width,theme,race] of [[1440,'light','none'],[1440,'dark','both'],[1440,'light','empty'],[390,'light','none']]){
 const spaces=new Map([[main,{name:'Work Management',relation:'member',privacy:'closed',protected:true}],
  [test,{name:'Test',relation:'owner',privacy:'closed'}],[team,{name:'Open team',relation:null,privacy:'open'}]]);
 let current=test,admin=false,made=40;const trash=new Map(),calls=[],errors=[],seen=[],toasts=[],began=Date.now();
 const directory=()=>({schemaVersion:1,userId:actor,activeWorkspaceId:current,isAdmin:admin,canCreate:admin,canManage:admin,canDelete:admin,
  canLeave:true,canTrash:admin||trash.size>0,rows:[...spaces].map(([wid,w])=>({id:wid,name:w.name,relation:w.relation,isMember:!!w.relation,privacy:w.privacy,
   active:wid===current,pinned:false,lastOpenedAt:null,protected:!!w.protected,canManage:admin||w.relation==='owner',canJoin:!w.relation&&w.privacy==='open',
   lastOwner:w.relation==='owner',empty:wid!==main&&wid!==team}))});
 const context=await browser.newContext({viewport:{width,height:820},isMobile:width===390,hasTouch:width===390,serviceWorkers:'block'});
 await context.addInitScript(({actor,email,theme})=>{
  localStorage.setItem('apsyntra.crm.auth.v1',JSON.stringify({access_token:'disposable-signed-access',refresh_token:'disposable-signed-refresh',expires_at:Math.floor(Date.now()/1e3)+3600,user:{id:actor,email}}));
  localStorage.setItem('apsyntra.monday-ui-theme',theme);
 },{actor,email,theme});
 await context.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin===origin){
   const path=resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!path.startsWith(root+sep))return route.abort();
   try{
    let body=await readFile(path);
    if(path.endsWith('/frontend/workspace-ui.js'))body=body.toString('utf8').replace('options.notify?.(switchErrorMessage(error),true);','console.log("workspace-switch-diagnostic:"+JSON.stringify({code:error?.code,status:error?.status,message:error?.message})); options.notify?.(switchErrorMessage(error),true);');
    if(race==='both'&&path.endsWith('/frontend/data.js')){
     // Force the same generation race once, after the committed join's
     // authoritative target response and before context validation.
     const marker="catch(error){record('rpc-rejected');throw error;}";
     const inject=`if(expectedWorkspaceId===${JSON.stringify(team)}&&ctx?.workspace_id===expectedWorkspaceId&&!globalThis.__wsJoinRaceInjected){globalThis.__wsJoinRaceInjected=true;this.invalidateBoardCache(null,{reason:'workspace-transition'});console.log('workspace-switch-diagnostic:forced-same-target-invalidation');}`;
     assert.equal(body.toString('utf8').split(marker).length,2);
     body=body.toString('utf8').replace(marker,marker+inject);
    }
    if(path.endsWith('/frontend/workspace-lifecycle-client.js')){
     const marker="const proof=this.#verifiedSelections.get(receipt);";
     const report="console.log('workspace-switch-diagnostic:'+JSON.stringify({phase:'receipt-proof',proof:!!proof,actor:!!proof&&this.auth.userId===proof.actorId,token:!!proof&&this.auth.accessToken===proof.token,signed:this.auth.isSignedIn===true,contextActor:!!proof&&context?.user_id===proof.actorId,contextTarget:context?.workspace_id===receipt?.workspaceId,active:context?.profile?.status==='active'}));";
     assert.equal(body.toString('utf8').split(marker).length,2);body=body.toString('utf8').replace(marker,marker+report);
    }
    if(path.endsWith('/frontend/app.js')){
     const marker="const previousWorkspaceId=receipt?.previousWorkspaceId;";
     const report="console.log('workspace-switch-diagnostic:'+JSON.stringify({phase:'shell-receipt',previous:currentWorkspaceId===previousWorkspaceId,target:currentWorkspaceId===receipt?.workspaceId,missing:!currentWorkspaceId,actor:auth.userId===actor,contextActor:state.context?.user_id===actor,active:state.context?.profile?.status==='active',switched:receipt?.switched===true,validPrevious:validUuid(previousWorkspaceId),validTarget:validUuid(receipt?.workspaceId)}));";
     assert.equal(body.toString('utf8').split(marker).length,2);body=body.toString('utf8').replace(marker,marker+report);
    }
    if(race!=='none'&&path.endsWith('/frontend/app.js')){
     // Reproduce the second race: the verified signed background context
     // reaches the shell before the already-committed receipt callback.
     const marker="const currentWorkspaceId=state.context?.workspace_id;\n      const previousWorkspaceId=receipt?.previousWorkspaceId;";
     const replay=`if(receipt?.workspaceId===${JSON.stringify(team)}&&!globalThis.__wsAlreadySelectedRaceInjected){const verifiedFixtureContext=await db.context({expectedWorkspaceId:receipt.workspaceId,retryInvalidated:false});state.context=${race==='empty'?'null':'verifiedFixtureContext'};globalThis.__wsAlreadySelectedRaceInjected=true;}\n      `;
     assert.equal(body.toString('utf8').split(marker).length,2);
     body=body.toString('utf8').replace(marker,replay+marker);
    }
    return await route.fulfill({status:200,contentType:mime[extname(path)]||'application/octet-stream',body});
   }
   catch{return route.fulfill({status:404,body:'missing'});}
  }
  if(!u.hostname.endsWith('.supabase.co'))return route.abort();
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,PUT,DELETE,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,x-client-info'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  const rpc=u.pathname.match(/^\/rest\/v1\/rpc\/(.+)$/)?.[1];let args={};try{args=req.postDataJSON()||{}}catch{}
  seen.push([Date.now()-began,rpc||u.pathname]);const reply=(value,status=200)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(value)});
  if(u.pathname==='/auth/v1/user')return reply({id:actor,email});
  const target=args.p_workspace_id,w=spaces.get(target);
  if(/^wm_ws_mgmt_(?!directory|trash)/.test(rpc||''))calls.push([rpc,args]);
  if(rpc==='wm_auth_access_context')return reply({user_id:actor,workspace_id:current,profile:{id:actor,status:'active',platform_role:'member',email,display_name:'Fixture Owner',avatar_path:null,updated_at:'2026-12-29T10:00:00Z'}});
  if(rpc==='wm_ws_mgmt_directory')return reply(directory());
  if(rpc==='wm_ws01_list')return reply({schemaVersion:1,userId:actor,activeWorkspaceId:current,rows:[...spaces].filter(([,x])=>x.relation).map(([wid,x])=>({id:wid,name:x.name,relation:x.relation,privacy:x.privacy,active:wid===current}))});
  if(rpc==='wm_ws_mgmt_update'){const updated=w.name!==args.p_name||w.privacy!==args.p_privacy;w.name=args.p_name;w.privacy=args.p_privacy;return reply({schemaVersion:1,workspaceId:target,name:w.name,privacy:w.privacy,updated});}
  if(rpc==='wm_ws_mgmt_enter'){const joined=!w.relation;w.relation||='member';const previousWorkspaceId=current;current=target;return reply({schemaVersion:1,workspaceId:target,previousWorkspaceId,switched:previousWorkspaceId!==target,joined});}
  if(rpc==='wm_ws_mgmt_leave'){w.relation=null;current=main;return reply({schemaVersion:1,workspaceId:target,name:w.name,left:true,activeWorkspaceId:main});}
  if(rpc==='wm_ws_mgmt_delete'){trash.set(target,w);spaces.delete(target);current=main;return reply({schemaVersion:1,workspaceId:target,name:w.name,deleted:true,memberCount:1,deletedAt:'2026-12-30T10:00:00Z',purgeAfter:'2027-01-29T10:00:00Z',activeWorkspaceId:main});}
  if(rpc==='wm_ws_mgmt_restore'){spaces.set(target,trash.get(target));trash.delete(target);return reply({schemaVersion:1,workspaceId:target,name:spaces.get(target).name,restored:true,restoredMembers:1,actorIsMember:true});}
  if(rpc==='wm_ws_mgmt_create'){const wid=id(made++);spaces.set(wid,{name:args.p_name,relation:'owner',privacy:args.p_privacy});return reply({schemaVersion:1,workspaceId:wid,relation:'owner',privacy:args.p_privacy,idempotent:false,active:false});}
  if(rpc==='apsyntra_workspace_people_v1')return reply({contract:'apsyntra-workspace-people-v1',workspaceId:target,workspaceName:w?.name||'',canManageTeams:false,departments:[],people:[{id:actor,name:'Fixture Owner',avatarPath:null,department:null,jobTitle:null,teams:[],admin:false}],boardCreators:{}});
  if(rpc==='wm_list_boards')return reply([]);
  return reply(false);
 });
 const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));
 // A failure prints the messages shown and the request order: this check can depend on timing.
 page.on('console',m=>{if(m.text().startsWith('toast:')||m.text().startsWith('workspace-switch-diagnostic:'))toasts.push([Date.now()-began,m.text()]);});
 await page.addInitScript(()=>new MutationObserver(list=>list.forEach(x=>x.addedNodes.forEach(n=>{if(n.classList?.contains('toast'))console.log('toast:'+n.textContent);}))).observe(document,{childList:true,subtree:true}));
 const shot=name=>shots?page.screenshot({path:shots+'/ws2-'+name+'-'+width+'-'+theme+'.png'}):null;
 const title=text=>page.locator('#aps-ws-title').getByText(text,{exact:true}).waitFor({timeout:30000});
 const options=async()=>{await page.locator('[data-action="ws-m-page-options"]').click();await page.locator('.ws-m-options-page').waitFor();};
 const item=name=>page.locator('.ws-m-options-page [data-ws-m-action="'+name+'"]');
 try{
  await page.goto(origin+'/#/workspace',{waitUntil:'domcontentloaded'});await title('Test');
  await options();
  assert.deepEqual(await page.locator('.ws-m-options-page [data-ws-m-action] > span:not(.ws-m-menu-caret):not(.ws-m-sr)').allTextContents(),['Rename workspace','Change type','Leave workspace','Delete workspace']);
  assert.equal(await item('leave').getAttribute('aria-disabled'),'true','the only owner cannot leave');
  if(width>700)await item('leave').hover();await shot('options');
  await item('rename').click();const field=page.getByLabel('Workspace name',{exact:true});await field.fill('Test A');await shot('rename');
  assert.equal(await page.locator('#ws-m-settings-form input[name=privacy]').count(),0);
  await page.getByRole('button',{name:'Save',exact:true}).click();await title('Test A');
  await options();await item('type').click();await shot('type');await page.locator('[data-ws-m-type="open"]').click();
  await page.getByText('Workspace type changed to Open.').first().waitFor();assert.equal(spaces.get(test).privacy,'open');assert.equal(spaces.get(test).name,'Test A');
  // An empty workspace is deleted at once, with Undo.
  await options();await item('delete').click();
  await page.getByText('“Test A” workspace has been deleted').waitFor();await page.getByText('We successfully deleted the workspace.').waitFor();await shot('deleted');
  await page.getByRole('button',{name:'Undo',exact:true}).click();await title('Test A');
  if(width>700){
   // Join an Open workspace from Browse, then leave it.
   await page.locator('[data-action="ws01-open"]').first().click();await page.locator('[data-ws-m-action="browse"]').click();
   await page.locator('.ws-m-browse .ws-m-card').filter({hasText:'Open team'}).getByText('Join',{exact:true}).waitFor();await shot('browse');
   await page.locator('.ws-m-browse .ws-m-card').filter({hasText:'Open team'}).click();await page.getByText('You joined “Open team”.').first().waitFor();
   assert.equal(current,team);
   assert.equal(calls.filter(([name,args])=>name==='wm_ws_mgmt_enter'&&args.p_workspace_id===team).length,1,'join must never replay the write');
   if(race==='both')assert.deepEqual(await page.evaluate(()=>[globalThis.__wsJoinRaceInjected===true,globalThis.__wsAlreadySelectedRaceInjected===true]),[true,true],'both deterministic target races must be exercised');
   if(race==='empty')assert.equal(await page.evaluate(()=>globalThis.__wsAlreadySelectedRaceInjected===true),true,'deterministic empty-shell race must be exercised');
   await page.evaluate(()=>{location.hash='#/workspace';});await title('Open team');
   await options();assert.equal(await item('rename').getAttribute('aria-disabled'),'true');assert.equal(await item('delete').getAttribute('aria-disabled'),'true');
   await item('delete').hover();await shot('member');
   await item('leave').click();await page.getByText(/you can join again from Browse all/).waitFor();await shot('leave');
   await page.getByRole('button',{name:'Leave workspace',exact:true}).click();await page.getByText('You left “Open team”.').first().waitFor();assert.equal(current,main);
   // Admins get the + button without opening any menu first, and can add.
   assert.equal(await page.locator('[data-action="ws-m-create"]').count(),0);admin=true;
   await page.reload();await page.locator('.ws-m-add').click();await page.getByLabel('Workspace name',{exact:true}).fill('New team');await shot('add');
   await page.getByRole('button',{name:'Add workspace',exact:true}).last().click();
   await page.waitForFunction(()=>document.querySelector('.ws-m-trigger-name')?.textContent==='New team');await title('New team');await shot('added');
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);
  console.log('WS_OPTIONS_APP_PASS '+JSON.stringify({width,theme,race,calls:calls.map(([name])=>name.slice(11))}));
 }catch(error){await page.screenshot({path:(shots||'/tmp')+'/ws2-failure.png'}).catch(()=>{});console.error('TOASTS '+JSON.stringify(toasts)+' REQUESTS '+JSON.stringify(seen.slice(-60)));console.error('Page errors',errors,'calls',calls);throw error;}
 await context.close();
}
}finally{await browser.close();}
