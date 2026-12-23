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
   return route.fulfill({json:{contract:'fueltrans-role-roster-v1',workspaceId:ws,members:[{userId:user,name:'Test Admin',role,enabled:true},{userId:second,name:'Test Reporter',role:'unioil',enabled:true}]}});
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
 // The same account spans two response pages. Only active tabs contribute
 // to last seen, even when the server returns a newer terminated row.
 const second='33333333-3333-4333-8333-333333333333';
 const seen=seconds=>new Date(Date.now()-seconds*1000).toISOString();
 let activity=[
  ...Array.from({length:100},()=>({user_id:user,last_activity:seen(150)})),
  {user_id:user,last_activity:seen(70)},
  {user_id:user,last_activity:seen(1),terminated_at:seen(1)},
  {user_id:second,last_activity:seen(10)},
  {user_id:ws,last_activity:seen(360)}
 ];
 const offsets=[];
 await page.route('**/fueltrans_sessions?*',async route=>{
  if(route.request().method()!=='GET')return route.fallback();
  const q=new URL(route.request().url()).searchParams;
  assert.equal(q.get('workspace_id'),'eq.'+ws);
  assert.equal(q.get('terminated_at'),'is.null');
  assert.match(q.get('last_activity'),/^gte\./);
  assert.equal(q.get('select'),'workspace_id,user_id,last_activity,terminated_at');
  const start=Number(q.get('offset'));
  offsets.push(start);
  return route.fulfill({json:activity.slice(start,start+Number(q.get('limit'))).map(row=>({...row,workspace_id:ws}))});
 });
 await open('sessions');
 const online=el('[data-online-accounts]');
 await online.waitFor();
 assert.deepEqual(offsets,[0,100]);
 assert.match(await online.innerText(),/Online now \(2\)/i);
 assert.equal(await online.locator('tbody tr').count(),2);
 assert.match(await online.locator('tbody tr').first().innerText(),/Test Reporter/);
 assert.match(await online.locator('tbody tr').last().innerText(),/1 minute ago/);
 assert.doesNotMatch(await el('#main-content').innerText(),/Individual sessions|Open sessions|Tabs|Idle/i);
 activity=[];
 await el('#refresh').click();
 await online.locator('.empty').waitFor();
 assert.match(await online.innerText(),/Online now \(0\)/i);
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
 await el('[data-role-member]').first().waitFor();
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
 assert.deepEqual(errors,[]);
 console.log('FuelTrans station and roster browser checks passed');
 } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
