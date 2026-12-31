import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join,extname} from 'node:path';
import {chromium} from 'playwright';

// Real mounted browser DOM and confirmation dialogs; synthetic adapter only.
// No production accounts, tokens, network calls or membership changes.
const root=process.cwd();
const workspace='11111111-1111-4111-8111-111111111111';
const adminId='22222222-2222-4222-8222-222222222222';
const targetId='33333333-3333-4333-8333-333333333333';
const rev='2026-11-30T08:00:00Z';
const nextRev='2026-11-30T08:01:00Z';
const source=await readFile(join(root,'frontend/fueltrans/app.js'),'utf8');
const imports=[...source.matchAll(/import\s*\{([^}]+)\}\s*from\s*'\.\/supabase-client\.js'/g)]
 .flatMap(m=>m[1].split(',').map(x=>x.trim()));
const admin={workspace_id:workspace,user_id:adminId,display_name:'QA administrator',email:'admin@example.test',role:'admin',status:'active',enabled:true,client_code:null,updated_at:rev};
const target={workspace_id:workspace,user_id:targetId,display_name:'QA employee',email:'employee@example.test',role:'viewer',status:'inactive',enabled:false,client_code:null,updated_at:rev};
const fixture={admin,target,nextRev};
const setup='const fixture='+JSON.stringify(fixture)+';let member={...fixture.target};globalThis.qa={writes:[],reads:0,fail:false,adminActive:true,current:()=>({...member})};';
// The directory now lists workspace roles first. Only the subsequent
// membership view edits client assignments and account status.
const impl={
 callRoleRpc:`async (name,args)=>{
  if(name!=='fueltrans_role_roster_v1'||args.p_workspace_id!==fixture.admin.workspace_id)
   throw Error('Unexpected role operation: '+name);
  return {
   contract:'fueltrans-role-roster-v1',workspaceId:args.p_workspace_id,
   canManage:qa.adminActive,
   members:[fixture.admin,member].map(m=>({
    userId:m.user_id,name:m.display_name,email:m.email,role:m.role,
    enabled:m.enabled,status:m.status,updatedAt:m.updated_at
   }))
  };
 }`,
 verifiedUser:'async()=>({id:fixture.admin.user_id,email:fixture.admin.email})',
 select:'async table=>table==="fueltrans_memberships"?[fixture.admin]:[]',
 readCollection:'async table=>table==="fueltrans_memberships"?[fixture.admin,{...member}]:[]',
 readFreshFuelTransMembership:'async()=>{qa.reads++;return {...fixture.admin,enabled:qa.adminActive};}',
 updateFuelTransMembership:'async args=>{qa.writes.push(structuredClone(args));if(qa.fail||args.expectedUpdatedAt!==member.updated_at)throw Error("Membership changed or permission denied. Refresh and retry.");member={...member,...args.changes,updated_at:fixture.nextRev};return {...member};}'
};
const mockClient=setup+'\n'+[...new Set(imports)].map(name=>
 'export const '+name+'='+(impl[name]||'async()=>{throw Error("Unexpected fixture call: '+name+'")}')+';').join('\n');
const html='<!doctype html><html><head><meta charset="utf-8"></head><body><section id="fixture"></section><script type="module" src="/boot.js"></script></body></html>';
const boot='import {mountFuelTrans} from "/frontend/fueltrans/app.js";const shadow=document.querySelector("#fixture").attachShadow({mode:"open"});const root=document.createElement("div");shadow.append(root);mountFuelTrans(root,{workspaceId:'+JSON.stringify(workspace)+',route:"users",base:"#/fueltrans"});';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 // Keep the existing 20-second background role poll deterministic during this
 // action-level fixture; timers still run and the initial signed read is counted.
 await page.clock.setFixedTime(new Date('2026-12-29T00:00:00Z'));
 const errors=[];const dialogs=[];
 const started=performance.now();const bootstrapTrace=[];
 const trace=(phase,details={})=>{if(bootstrapTrace.length<160)bootstrapTrace.push({elapsedMs:Math.round(performance.now()-started),phase,...details});};
 const localPath=request=>new URL(request.url()).pathname;
 page.on('request',request=>trace('request',{path:localPath(request),resourceType:request.resourceType()}));
 page.on('response',response=>trace('response',{path:localPath(response.request()),status:response.status()}));
 page.on('requestfailed',request=>trace('requestfailed',{path:localPath(request),failure:request.failure()?.errorText}));
 let decision='dismiss';
 page.on('pageerror',e=>{errors.push(e.message);trace('pageerror',{message:e.message});});
 page.on('dialog',async dialog=>{
  dialogs.push({type:dialog.type(),message:dialog.message()});
  if(decision==='accept')await dialog.accept();else await dialog.dismiss();
 });
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  assert.equal(url.origin,'http://localhost','unexpected external request');
  let body,type='application/javascript';
  if(url.pathname==='/fixture'){body=html;type='text/html';}
  else if(url.pathname==='/frontend/teams-role-fixture'){body='<!doctype html><html><head><meta charset="utf-8"></head><body><div id="app"><div data-aps-ws-app-roles-slot></div></div></body></html>';type='text/html';}
  else if(url.pathname==='/boot.js')body=boot;
  else if(url.pathname==='/frontend/fueltrans/supabase-client.js')body=mockClient;
  else if(url.pathname==='/frontend/fueltrans/storage-client.js')body='export const listEvidence=async()=>[];export const signedEvidenceUrl=async()=>"";export const uploadEvidence=async()=>{throw Error("No upload")};';
  else if(url.pathname.startsWith('/frontend/')){
   body=await readFile(join(root,url.pathname.slice(1)));if(extname(url.pathname)==='.css')type='text/css';
  }else throw Error('Unexpected fixture request: '+url.pathname);
  await route.fulfill({status:200,body,contentType:type});
 });
 await page.goto('http://localhost/fixture');
 trace('navigation-complete');
 const pointer=page.locator('#fixture .ft-roles-moved05 a');
 try{
  await pointer.waitFor({state:'visible',timeout:15000});
 }catch(error){
  const readiness=await page.locator('#fixture').evaluate(host=>({shadowAttached:Boolean(host.shadowRoot),loading:Boolean(host.shadowRoot?.querySelector('.apx-loader')),rootText:host.shadowRoot?.textContent?.replace(/\s+/g,' ').trim().slice(0,800)??''})).catch(()=>({unavailable:true}));
  console.error('FuelTrans role directory bootstrap diagnostic:',JSON.stringify({readiness,errors,bootstrapTrace}));
  throw error;
 }
 assert.equal(await page.locator('#fixture .ft-role-form').count(),0,'retired duplicate editor stays removed');
 assert.equal(await pointer.getAttribute('href'),'#/workspace/teams/app-roles');
 assert.equal(await page.evaluate(()=>qa.writes.length),0);
 await pointer.click();
 assert.equal(await page.evaluate(()=>location.hash),'#/workspace/teams/app-roles','native pointer navigates to central Teams');
 // Navigate back into the app to test its separate client membership workflow.
 await page.goto('http://localhost/fixture');
 await page.locator('#fixture .ft-roles-moved05').waitFor({state:'visible',timeout:15000});
 await page.locator('#fixture a[href="#/fueltrans/memberships"]').click();
 assert.equal(await page.evaluate(()=>location.hash),'#/fueltrans/memberships','local route keeps FuelTrans prefix');
 const form=page.locator('#fixture form.member-edit[data-user-id="'+targetId+'"]');
 await form.waitFor({timeout:15000});
 assert.equal(await form.evaluate(el=>typeof el.onsubmit),'function','mounted Shadow DOM submit handler');
 assert.equal(await page.locator('#fixture form.member-edit').count(),1,'self administration not editable');
 const save=form.getByRole('button',{name:'Save',exact:true});
 const status=page.locator('#fixture #feedback');
 await form.locator('[name=role]').selectOption('unioil');
 await form.locator('[name=client_code]').selectOption('UNIOIL');
 assert.equal(await form.locator('[name=status]').inputValue(),'inactive');
 assert.equal(await form.locator('[name=enabled]').isChecked(),false);
 // Account for the existing initial navigation role refresh before measuring
 // the four independently authorized membership submissions.
 await page.waitForFunction(()=>qa.reads===1);
 const initialReads=await page.evaluate(()=>qa.reads);
 // Cancel confirmation: no mutation and the form remains available.
 await save.click();
 await page.waitForFunction(expected=>qa.reads===expected,initialReads+1);
 await save.waitFor({state:'visible'});
 await page.waitForFunction(()=>!document.querySelector('#fixture').shadowRoot.querySelector('form.member-edit button[type=submit]').disabled);
 assert.equal(dialogs.length,1);
 assert.equal(dialogs[0].type,'confirm');
 assert.match(dialogs[0].message,/QA employee/);
 assert.equal(await page.evaluate(()=>qa.writes.length),0);
 // Accept confirmation: exact target, version and state must be persisted.
 decision='accept';
 await save.click();
 await page.waitForFunction(()=>qa.writes.length===1);
 assert.equal(await page.evaluate(()=>qa.reads),initialReads+2);
 await status.waitFor({state:'visible'});
 assert.equal(await status.textContent(),'Membership change saved.');
 assert.deepEqual(await page.evaluate(()=>qa.writes[0]),{
  workspaceId:workspace,userId:targetId,expectedUpdatedAt:rev,
  changes:{role:'unioil',status:'inactive',enabled:false,client_code:'UNIOIL'}
 });
 assert.equal(await form.locator('[name=role]').inputValue(),'unioil');
 assert.equal(await form.locator('[name=client_code]').inputValue(),'UNIOIL');
 assert.equal(await form.locator('[name=enabled]').isChecked(),false);
 assert.equal(await page.evaluate(()=>qa.current().updated_at),nextRev);
 // Stale write: no false success and no automatic replay.
 await page.evaluate(()=>{qa.fail=true;});
 await form.locator('[name=role]').selectOption('aramco');
 await form.locator('[name=client_code]').selectOption('ARAMCO');
 await save.click();
 await page.waitForFunction(()=>qa.writes.length===2);
 assert.equal(await page.evaluate(()=>qa.reads),initialReads+3);
 await status.waitFor({state:'visible'});
 assert.equal(await status.textContent(),'Membership changed or permission denied. Refresh and retry.');
 assert.equal(await page.evaluate(()=>qa.current().client_code),'UNIOIL');
 // Fresh administrator authorization is checked before showing confirmation.
 await page.evaluate(()=>{qa.fail=false;qa.adminActive=false;});
 await save.click();
 await page.waitForFunction(expected=>qa.reads===expected,initialReads+4);
 assert.equal(await status.textContent(),'Administrator authorization is no longer active.');
 assert.equal(await page.evaluate(()=>qa.writes.length),2);
 assert.equal(dialogs.length,3);
 assert.deepEqual(errors,[]);
 console.log('PASS mounted Shadow DOM client membership submit, cancel, confirm, exact target/version, disabled client-role preservation, stale write, fresh admin denial');
 // Use the actual central Teams route controller and actual role management
 // client with a synthetic signed-RPC adapter. No duplicate role editor, no
 // production endpoints, and the same fresh-scope and readback checks as app.js.
 await page.goto('http://localhost/frontend/teams-role-fixture#/workspace/teams/app-roles');
 const crmSource=await readFile(join(root,'frontend/app.js'),'utf8');
 const from=crmSource.indexOf('let nativeRolePage=null;'),to=crmSource.indexOf('function syncApplicationRoleTabs(',from);
 assert.ok(from>=0&&to>from,'central role controllers remain part of the app');
 await page.evaluate(async()=>{
  window.centralModules={
   ...await import('/frontend/teams-app-roles.js'),
   ...await import('/frontend/native-access-policy.js'),
   ...await import('/frontend/user-role-management.js')
  };
 });
 await page.addScriptTag({content:`(()=>{
 const {teamsAppRoleModules,renderTeamsAppRolesOverview,renderTeamsAppRolePicker,renderTeamsAppRolesShell,hasSeparatedNativeAccess,UserRoleManagementClient}=centralModules;
 const root=document.querySelector('#app'),workspaceId='00000000-0000-4000-8000-000000000001',actorId=${JSON.stringify(adminId)},targetId=${JSON.stringify(targetId)},revision=${JSON.stringify(rev)},nextRevision=${JSON.stringify(nextRev)};
 const clientId='44444444-4444-4444-8444-444444444444';
 const users=[{id:actorId,name:'QA administrator',email:'admin@example.test',protected:true,activeWorkspaceCount:1},
  {id:targetId,name:'QA employee',email:'employee@example.test',activeWorkspaceCount:1},
  {id:clientId,name:'QA client',email:'client@example.test',activeWorkspaceCount:1}];
 let target={userId:targetId,moduleId:'fueltrans',role:'viewer',enabled:false,rawEnabled:false,status:'inactive',clientManaged:false,clientCode:null,updatedAt:revision};
 const client={userId:clientId,moduleId:'fueltrans',role:'unioil',enabled:false,rawEnabled:false,status:'inactive',clientManaged:true,clientCode:'UNIOIL',updatedAt:revision};
 window.cqa={writes:[],reads:0,verified:0,active:true,fail:false,current:()=>structuredClone(target),client:()=>structuredClone(client),makeStale:()=>{target.updatedAt='2026-11-30T08:02:00Z';}};
 class ApiError extends Error{constructor(message,status,code){super(message);this.status=status;this.code=code;}}
 const state={view:'workspace',adminVerified:true,userRoleBusy:false,context:{user_id:actorId,workspace_id:workspaceId}};
 const auth={isSignedIn:true,userId:actorId,getVerifiedUser:async()=>({id:actorId})};
 const roleConfig={adminVerified:async()=>{cqa.verified++;return cqa.active;}};
 const db={context:async()=>({user_id:actorId,workspace_id:workspaceId}),async rpc(name,args){
  if(args.p_workspace_id!==workspaceId||!cqa.active)throw new ApiError('Administrator authorization is no longer active.',403);
  if(name==='apsyntra_role_user_management_snapshot'){
   cqa.reads++;return {adminVerified:true,workspaceId,users:structuredClone(users),modules:[],moduleAssignments:[],boards:[],boardAssignments:[],nativeRoleOnlyContract:'cp-native-access-split-02d-v1'};}
  if(name==='apsyntra_crm_platform_role_snapshot')return {adminVerified:true,workspaceId,roles:[]};
  if(name==='apsyntra_role_fueltrans_workspace_snapshot')return {contract:'cp-urm-fueltrans-workspace-v1',workspaceId,separatedContract:'cp-native-access-split-02d-v1',clientAccessAvailable:true,assignments:[structuredClone(target),structuredClone(client)]};
  if(name==='apsyntra_role_fueltrans_separated_set'){
   cqa.writes.push(structuredClone(args));
   if(args.p_target_user_id!==targetId||args.p_operation!=='role'||args.p_enabled!==null||args.p_expected_updated_at!==target.updatedAt||cqa.fail)throw new ApiError('Membership changed or permission denied. Refresh and retry.',409);
   const before=structuredClone(target);target={...target,role:args.p_role,updatedAt:nextRevision};
   return {effective:true,workspaceId,targetUserId:targetId,scope:'module',resourceId:'fueltrans',before,after:structuredClone(target)};
  }
  // Optional non-FuelTrans contracts absent in this isolated fixture.
  if(['apsyntra_role_tooltrace_workspace_snapshot','apsyntra_role_frt_workspace_snapshot','apsyntra_role_scoped_six_snapshot','apsyntra_role_charter_workspace_snapshot','apsyntra_auxiliary_access_snapshot_v1'].includes(name))throw new ApiError('Optional fixture RPC unavailable',404,'PGRST202');
  throw Error('Unexpected fixture call: '+name);
 }};
 const userRoleManager=new UserRoleManagementClient(db,{auth,projectLeadsEnabled:false});
 const workspacePage={tab:'teams',teamsPage:'app-roles',appRoleModule:'fueltrans'};
 const currentNativeLocalRoleModule=()=>{throw Error('Unexpected local editor')},currentNativeRoleTabModule=currentNativeLocalRoleModule;
 const nativeRoleApplicationLabel=moduleId=>teamsAppRoleModules(workspaceId).find(m=>m.id===moduleId)?.label||'Application';
 const errorMessage=error=>error.message;
 ${crmSource.slice(from,to)}
 syncTeamsAppRoles(root);
 })();`});
 const central=page.locator('.aps-ws-app-roles');
 const appPicker=central.locator('[data-aps-ws-app-role-module]');
 const roleForm=central.locator('[data-role-access-form="roles"]');
 const roleMember=roleForm.locator('[name=roleMember]'),roleValue=roleForm.locator('[name=roleValue]');
 const centralSave=roleForm.getByRole('button',{name:'Save application role',exact:true});
 await roleForm.waitFor({state:'visible',timeout:15000});
 assert.equal(await appPicker.inputValue(),'fueltrans');
 assert.equal(await roleMember.locator('option[value="'+adminId+'"]').count(),0,'no self/protected edit');
 assert.equal(await roleMember.locator('option[value="44444444-4444-4444-8444-444444444444"]').count(),0,'client role remains in native membership workflow');
 await roleMember.selectOption(targetId);await roleValue.selectOption('global_l1_support');
 // Compare search and cancelled application switch keep the real editor/draft and never write.
 await central.locator('details > summary').click();
 const search=central.locator('[data-aps-ws-app-roles-search]');
 await search.fill('employee@example.test');
 assert.equal(await search.evaluate(el=>el===document.activeElement),true,'search focus retained');
 assert.equal(await central.locator('.aps-ws-approles-table tbody tr').count(),1);
 assert.equal(await roleMember.inputValue(),targetId);assert.equal(await roleValue.inputValue(),'global_l1_support');
 decision='dismiss';const beforeDialogs=dialogs.length;
 await appPicker.selectOption('time-tracker');
 assert.equal(await appPicker.inputValue(),'fueltrans');assert.equal(await roleMember.inputValue(),targetId);assert.equal(await roleValue.inputValue(),'global_l1_support');
 assert.equal(dialogs.length,beforeDialogs+1);assert.match(dialogs.at(-1).message,/Discard the unsaved role choice/);
 assert.equal(await page.evaluate(()=>cqa.writes.length),0);
 // Explicit unchanged save gives no write; changed role makes exactly one
 // scoped/versioned role-only RPC and verifies the disabled membership unchanged.
 await roleValue.selectOption('viewer');await centralSave.click();
 await page.waitForFunction(()=>document.querySelector('.rc-page-notice')?.textContent.includes('No changes were made.'));
 assert.equal(await page.evaluate(()=>cqa.writes.length),0);
 await roleMember.selectOption(targetId);await roleValue.selectOption('global_l1_support');await centralSave.click();
 await page.waitForFunction(()=>document.querySelector('.rc-page-notice')?.textContent==='Application role verified; access unchanged.');
 assert.deepEqual(await page.evaluate(()=>cqa.writes),[{p_workspace_id:'00000000-0000-4000-8000-000000000001',p_target_user_id:targetId,p_operation:'role',p_role:'global_l1_support',p_enabled:null,p_expected_updated_at:rev}]);
 assert.deepEqual(await page.evaluate(()=>cqa.current()),{userId:targetId,moduleId:'fueltrans',role:'global_l1_support',enabled:false,rawEnabled:false,status:'inactive',clientManaged:false,clientCode:null,updatedAt:nextRev});
 assert.equal(await page.evaluate(()=>cqa.client().clientCode),'UNIOIL');
 // A changed fresh snapshot must be rejected before any write.
 await roleMember.selectOption(targetId);await roleValue.selectOption('viewer');await page.evaluate(()=>cqa.makeStale());await centralSave.click();
 await page.waitForFunction(()=>document.querySelector('.rc-page-notice')?.textContent.includes('Membership changed since review.'));
 assert.equal(await page.evaluate(()=>cqa.writes.length),1);assert.equal(await centralSave.isDisabled(),true);
 await central.locator('[data-role-page-refresh]').click();await roleForm.waitFor({state:'visible',timeout:15000});
 // A signed backend CAS denial blocks replay and never reports success.
 await roleMember.selectOption(targetId);await roleValue.selectOption('viewer');await page.evaluate(()=>{cqa.fail=true;});await centralSave.click();
 await page.waitForFunction(()=>document.querySelector('.rc-page-notice')?.textContent.includes('Membership changed or permission denied.'));
 assert.equal(await page.evaluate(()=>cqa.writes.length),2);assert.equal(await page.evaluate(()=>cqa.current().role),'global_l1_support');
 await central.locator('[data-role-page-refresh]').click();await roleForm.waitFor({state:'visible',timeout:15000});
 // Revocation after a legitimate load is checked again before a write.
 await roleMember.selectOption(targetId);await roleValue.selectOption('viewer');await page.evaluate(()=>{cqa.fail=false;cqa.active=false;});await centralSave.click();
 await page.waitForFunction(()=>document.querySelector('.rc-page-notice')?.textContent.includes('Application configuration context changed.'));
 assert.equal(await page.evaluate(()=>cqa.writes.length),2);assert.equal(await centralSave.isDisabled(),true);
 assert.deepEqual(errors,[]);
 console.log('PASS central Teams FuelTrans role editor: actual controller and client, cancelled draft, no-op, one exact role-only RPC, unchanged disabled membership, stale snapshot, CAS denial and fresh authorization denial');
}finally{await browser.close();}
