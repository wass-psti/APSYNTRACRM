const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ws = '11111111-1111-4111-8111-111111111111';
const user = '22222222-2222-4222-8222-222222222222';
(async () => {
 const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
 try {
 const page = await browser.newPage();
 page.setDefaultTimeout(3500);
 const errors = [];
 page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
 let role='admin', unavailable=false, reads=0, rosters=0;
 await page.route('**/*', async route => {
  const {pathname:p,searchParams:q} = new URL(route.request().url());
  if(p==='/') return route.fulfill({contentType:'text/html',body:'<div id="host"></div>'});
  if(p==='/frontend/config.js') return route.fulfill({contentType:'application/javascript',body:"export const SUPABASE_URL=location.origin,SUPABASE_PUBLISHABLE_KEY='test';"});
  if(p.startsWith('/frontend/') && fs.existsSync('.'+p)) return route.fulfill({path:'.'+p});
  if(p.endsWith('/fueltrans_memberships')) return route.fulfill({json:[{workspace_id:ws,user_id:user,role,status:'active',enabled:true}]});
  if(p.endsWith('/fueltrans_station_list_v1')){
   reads++;
   assert.equal(q.get('p_workspace_id'),ws);
   if(unavailable)return route.fulfill({status:503,json:{message:'unavailable'}});
   return route.fulfill({json:{contract:'fueltrans-stations-v1',workspaceId:ws,stations:[{workspaceId:ws,id:user,network:'UNIOIL',siteId:'U01',name:'Test Station'}]}});
  }
  if(p.endsWith('/fueltrans_role_roster_v1')){
   rosters++;
   assert.equal(q.get('p_workspace_id'),ws);
   return route.fulfill({json:{contract:'fueltrans-role-roster-v1',workspaceId:ws,members:[{userId:user,name:'Test Admin',role,enabled:true}]}});
  }
  return route.fulfill({json:[],headers:{'content-range':'*/0'}});
 });
 async function open(route){
  await page.goto('http://localhost/?case='+Math.random()+'#/fueltrans/'+route);
  await page.evaluate(async ({ws,user,route})=>{
   const {syncFuelTrans}=await import('/frontend/fueltrans-native.js');
   syncFuelTrans({container:document.querySelector('#host'),base:'#/fueltrans',route,workspaceId:ws,userId:user,boardId:'test',
    auth:{userId:user,getVerifiedUser:async()=>({id:user}),token:async()=>'test'},
    api:{context:async()=>({user_id:user,workspace_id:ws}),board:async()=>({board:{workspace_id:ws,name:'FuelTrans Standalone'}}),allowed:async()=>true,rpc:async()=>true}});
  },{ws,user,route});
 }
 const el=s=>page.locator(s);
 const client=c=>el('[data-client-choice="'+c+'"]').click();
 const picker=el('[data-station-select]'), manual=el('[data-station-manual]'), name=el('[data-station-name]');
 await open('create-ticket');
 await picker.waitFor();
 assert.ok(await picker.isDisabled());
 assert.equal(await manual.isVisible(),false);
 await client('UNIOIL');
 await picker.selectOption('U01');
 assert.equal(await name.inputValue(),'Test Station');
 assert.equal(await manual.isVisible(),false);
 assert.deepEqual(await el('#ticket-form').evaluate(f=>new FormData(f).getAll('stationId')),['U01']);
 await client('PETRON');
 assert.equal(await name.inputValue(),'');
 await client('UNIOIL');
 assert.equal(await picker.inputValue(),'');
 assert.equal(reads,1);
 await picker.selectOption('__manual__');
 await manual.fill('TEST01');
 await name.fill('Manual Station');
 assert.deepEqual(await el('#ticket-form').evaluate(f=>new FormData(f).getAll('stationId')),['TEST01']);
 await page.getByText('Back to station list',{exact:true}).click();
 assert.equal(await name.inputValue(),'');
 assert.ok(await picker.isVisible());
 unavailable=true;
 await open('create-ticket');
 await client('UNIOIL');
 const retry=page.getByText('Retry station list',{exact:true});
 await retry.waitFor();
 assert.ok(await picker.isVisible());
 assert.equal(await manual.isVisible(),false);
 unavailable=false;
 await retry.click();
 await picker.selectOption('U01');
 assert.equal(await name.inputValue(),'Test Station');
 await open('users');
 await el('[data-role-member]').waitFor();
 assert.ok(rosters>0);
 const previous=[reads,rosters];
 await assert.rejects(page.evaluate(async other=>{
  const {callRoleRpc}=await import('/frontend/fueltrans/supabase-client.js');
  await callRoleRpc('fueltrans_role_roster_v1',{p_workspace_id:other});
 },user),/workspace does not match/);
 role='unioil';
 await open('create-ticket');
 await manual.waitFor();
 assert.equal(await picker.isVisible(),false);
 assert.deepEqual([reads,rosters],previous);
 role='admin';
 const target='33333333-3333-4333-8333-333333333333';
 const member={userId:target,name:'Alex Rivera',email:'alex@example.test',enabled:false,updatedAt:null};
 let canManage=true,mode='ok',writes=0;
 const members=[{userId:user,name:'Test Admin',role,enabled:true},member,
  {userId:target.replace(/^3/,'4'),name:'Other Member',enabled:false},
  {userId:target.replace(/^3/,'5'),name:'Protected Admin',role:'admin',enabled:true,protected:true},
  {userId:target.replace(/^3/,'6'),name:'Client Account',role:'unioil',enabled:true,clientManaged:true}];
 await page.route('**/rpc/fueltrans_role_roster_v1?*',route=>{
  assert.equal(new URL(route.request().url()).searchParams.get('p_workspace_id'),ws);
  return route.fulfill({json:{contract:'fueltrans-role-roster-v1',workspaceId:ws,canManage,members}});
 });
 await page.route('**/rpc/fueltrans_role_assign_v1',route=>{
  const req=route.request(),body=req.postDataJSON();
  assert.equal(req.method(),'POST');
  assert.equal(body.p_workspace_id,ws);
  assert.equal(body.p_target_user_id,target);
  assert.equal(body.p_expected_updated_at,member.updatedAt);
  writes++;
  if(mode==='denied')return route.fulfill({status:403,json:{message:'Access denied'}});
  if(mode==='conflict')return route.fulfill({status:409,json:{code:'PT409',message:'Conflict'}});
  if(mode==='wrong')return route.fulfill({json:{contract:'fueltrans-role-assign-v1',userId:user,workspaceId:ws}});
  Object.assign(member,{role:body.p_role??member.role,enabled:body.p_role!==null,updatedAt:new Date(1700000000000+writes).toISOString()});
  return route.fulfill({json:{contract:'fueltrans-role-assign-v1',workspaceId:ws,...member}});
 });
 await open('users');
 const forms=el('.ft-role-form'),field=forms.first().locator('select'),save=forms.first().locator('button');
 const search=el('#ft-role-search'),notice=el('[data-role-notice]');
 const total=key=>el('[data-role-total="'+key+'"]').textContent();
 await field.waitFor();
 await page.setViewportSize({width:390,height:844});
 await field.scrollIntoViewIfNeeded();
 assert.ok(await save.evaluate(b=>b.getBoundingClientRect().right<=innerWidth),"Save fits on mobile");
 await page.setViewportSize({width:1280,height:900});
 assert.equal(await forms.count(),2,'Self, protected and client accounts stay locked');
 await forms.last().locator('select').selectOption('viewer');
 await search.fill('alex@');
 assert.equal(await el('[data-role-member]:visible').count(),1);
 page.on('dialog',dialog=>dialog.accept());
 async function assign(value){
  await field.selectOption(value);
  await save.click();
  await notice.waitFor();
 }
 await assign('global_l1_support');
 assert.equal(await total('l1'),'1');
 assert.ok(await save.isDisabled());
 assert.equal(await forms.last().locator('select').inputValue(),'viewer');
 assert.equal(await search.inputValue(),'alex@');
 await el('[data-role-filter="l1"]').click();
 await assign('local_l2_support');
 assert.equal(await total('l1'),'0');
 assert.equal(await total('l2'),'1');
 assert.ok(await el('[data-role-empty]').isVisible());
 await el('[data-role-filter="all"]').click();
 await assign('');
 assert.equal(await total('l2'),'0');
 assert.equal(member.enabled,false);
 mode='conflict';
 await assign('viewer');
 assert.match(await notice.innerText(),/Refresh/);
 assert.ok(await field.isDisabled());
 await el('#refresh').click();
 await el('.ft-role-form select:enabled:visible').first().waitFor();
 assert.equal(await search.inputValue(),'alex@');
 mode='wrong';
 await assign('admin');
 assert.match(await notice.innerText(),/could not be confirmed/);
 assert.equal(await total('admins'),'2');
 mode='denied';
 await open('users');
 await assign('admin');
 assert.match(await notice.innerText(),/Permission denied/);
 assert.ok(await save.isDisabled());
 canManage=false;
 await open('users');
 await el('[data-role-member]').first().waitFor();
 assert.equal(await forms.count(),0);
 assert.equal(writes,6);
 assert.deepEqual(errors,[]);
 console.log('FuelTrans station and roster browser checks passed');
 } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
