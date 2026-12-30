/** CP-CRM-PROFILE-SETTINGS-01A: actual CRM entry with isolated signed-contract responses. No live credentials or network. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
import {chromium} from 'playwright';
import {WORK_MANAGEMENT_WORKSPACE_ID as workspaceId} from '../frontend/workspace-identity.js';
const origin='http://localhost', root=process.cwd(), id=n=>'12345678-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(1),boardId=id(2),email='perf-fixture@example.invalid',stamp='2026-12-29T10:00:00Z';
const board={id:boardId,workspace_id:workspaceId,name:'Synthetic populated Board',status:'active',archived_at:null,trashed_at:null,updated_at:stamp,item_count:138};
const groups=[{id:id(3),board_id:boardId,title:'Synthetic group A',position:0},{id:id(4),board_id:boardId,title:'Synthetic group B',position:1}];
const columns=Array.from({length:12},(_,i)=>({id:id(10+i),board_id:boardId,name:'Field '+i,data_type:i<8?'text':'number',column_key:'custom:field-'+i,position:i,system_key:null,visible:true,config:{}}));
const items=Array.from({length:138},(_,i)=>({id:id(100+i),board_id:boardId,group_id:groups[i<130?0:1].id,title:'Synthetic item '+i,position:i+1,archived_at:null,created_at:stamp,updated_at:stamp,status:'not_started'}));
const values=items.flatMap((item,i)=>columns.filter((c,j)=>(i+j)%12<5).map((column,j)=>({item_id:item.id,column_id:column.id,value:column.data_type==='number'?i+j:'Fixture text '+i+'-'+j})));
const catalog=[board,...Array.from({length:260},(_,i)=>({...board,id:id(1000+i),name:'Synthetic board '+i,item_count:0}))];
const pageData={items,values,has_more:false,next_cursor:null,counts:{total_count:138,active_count:138,archived_count:0,groups:groups.map((g,i)=>({group_id:g.id,total_count:i===0?130:8,active_count:i===0?130:8,archived_count:0}))}};

const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
try{
for(const width of [1363,390].filter(n=>!process.env.PROFILE_FIXTURE_LAYOUT||n===Number(process.env.PROFILE_FIXTURE_LAYOUT)))for(const theme of ['light','dark'].filter(t=>!process.env.PROFILE_FIXTURE_THEME||t===process.env.PROFILE_FIXTURE_THEME)){
 const bootstrap=theme==='light';
 const context=await browser.newContext({viewport:{width,height:width===390?844:936},isMobile:width===390,hasTouch:width===390,serviceWorkers:'block'});
 await context.addInitScript(({actor,email,theme})=>{
  localStorage.setItem('apsyntra.crm.auth.v1',JSON.stringify({access_token:'disposable-signed-access',refresh_token:'disposable-signed-refresh',expires_at:Math.floor(Date.now()/1e3)+3600,user:{id:actor,email}}));
  if(!localStorage.getItem('apsyntra.monday-ui-theme'))localStorage.setItem('apsyntra.monday-ui-theme',theme);
 },{actor,email,theme});
 const calls=[],errors=[],uploads=new Map();let displayName='Fixture tester',avatarPath=null;
 await context.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url()),method=req.method();
  if(u.origin===origin){
   const path=resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!path.startsWith(root+sep))return route.abort();
   try{return route.fulfill({status:200,contentType:mime[extname(path)]||'application/octet-stream',body:await readFile(path)});}
   catch{return route.fulfill({status:404,body:'Local fixture asset unavailable'});}
  }
  if(!u.hostname.endsWith('.supabase.co'))return route.abort();
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,PUT,DELETE,OPTIONS','Access-Control-Allow-Headers':'apikey,authorization,content-type,x-client-info,x-upsert,cache-control'};
  if(method==='OPTIONS')return route.fulfill({status:204,headers});
  const rpc=u.pathname.match(/^\/rest\/v1\/rpc\/(.+)$/)?.[1];
  let args={};try{args=req.postDataJSON()||{}}catch{}
  if(rpc)calls.push({rpc,authorized:req.headers().authorization?.startsWith('Bearer ')===true});
  if(u.pathname.startsWith('/storage/v1/object/account-avatars/')&&method==='POST'){
   const path=decodeURIComponent(u.pathname.split('/account-avatars/')[1]);uploads.set(path,req.postDataBuffer());calls.push({rpc:'avatar-upload',authorized:req.headers().authorization?.startsWith('Bearer ')===true});
   return route.fulfill({status:200,headers,body:JSON.stringify({Key:'account-avatars/'+path})});
  }
  if(u.pathname.startsWith('/storage/v1/object/sign/account-avatars/')){
   const path=decodeURIComponent(u.pathname.split('/account-avatars/')[1]);
   if(method==='POST')return route.fulfill({status:200,headers,body:JSON.stringify({signedURL:'/object/sign/account-avatars/'+path+'?token=fixture'})});
   if(method==='GET'&&uploads.has(path))return route.fulfill({status:200,headers,contentType:'image/webp',body:uploads.get(path)});
  }
  if(u.pathname==='/auth/v1/user'&&method==='PUT'){calls.push({rpc:'change-password',authorized:req.headers().authorization?.startsWith('Bearer ')===true});}
  if(rpc==='update_own_profile'){displayName=args.p_display_name;}
  if(rpc==='set_own_profile_avatar'){assert.equal(args.p_expected_avatar_path,avatarPath);avatarPath=args.p_avatar_path;}
  const mapped={
   wm_auth_access_context:{user_id:actor,workspace_id:workspaceId,profile:{id:actor,status:'active',platform_role:'member',email,display_name:displayName,avatar_path:avatarPath,updated_at:stamp}},
   apsyntra_role_is_bootstrap:bootstrap,
   wm_list_boards:args.p_status==='active'?catalog:[],
   wm_get_board_shell:{board,groups,columns,members:[]},wm_get_board_items_page:pageData,
   work_board_access:true,wm_board_ui_read:{board_id:boardId,revision:0,primary_label:'Item',tabs:[],column_labels:{}},
   wm_board_group_view_read:{board_id:boardId,groups:groups.map(g=>({group_id:g.id,collapsed:false,revision:1}))},
   wm_board_item_update_counts_v1:{boardId,counts:(args.p_item_ids||[]).map(itemId=>({itemId,count:'0',latestCreatedAt:null}))},
   update_own_profile:[{id:actor,display_name:displayName,status:'active'}],
   set_own_profile_avatar:{avatar_path:avatarPath,updated_at:new Date().toISOString()}
  };
  const value=u.pathname==='/auth/v1/user'?{id:actor,email}:mapped[rpc]??false;
  return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify(value)});
 });
 const page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
 const writes=()=>calls.filter(x=>['update_own_profile','change-password','set_own_profile_avatar','avatar-upload'].includes(x.rpc));
 try{
  await page.goto(origin+'/#/overview',{waitUntil:'domcontentloaded'});
  await page.locator('.shell').waitFor({timeout:20000});
  await page.waitForFunction(()=>document.querySelector('.main-content')?.textContent.includes('Synthetic populated Board'),null,{timeout:20000});
  const trigger=page.locator('[data-account-menu-trigger]').first();
  async function open(){
   if(width===390){
    const launch=page.locator('.apsm-home-route .apsm-settings,.apsm-destination-route .apsm-profile');
    await launch.waitFor({state:'visible'});
    const target=await launch.evaluate(el=>{const r=el.getBoundingClientRect();return {width:r.width,height:r.height,fits:r.left>=0&&r.right<=innerWidth};});
    assert.ok(target.width>=44&&target.height>=44&&target.fits,'mobile profile touch target must remain visible');
    await launch.click();
   }else{
    await trigger.click();
    await page.getByRole('menuitem',{name:'My profile and settings'}).click();
   }
   const dialog=page.locator('dialog[data-profile-settings-modal][open]');
   await dialog.waitFor({timeout:12000});
   return dialog;
  }
  await page.evaluate(()=>window.__underlying=document.querySelector('.main-content'));
  const hash=await page.evaluate(()=>location.hash);
  let modal=await open();
  assert.equal(await page.evaluate(()=>location.hash),hash);
  assert.equal(await page.evaluate(()=>window.__underlying===document.querySelector('.main-content')),true);
  assert.equal(await modal.getByRole('tab').count(),bootstrap?4:3);
  assert.equal(await modal.locator('[data-action="copy-token"]').count(),0);
  assert.equal(await modal.locator('.settings-token-warning').count(),0);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'profile-settings-tab-profile');
  assert.equal(await modal.getByRole('tablist').getAttribute('aria-orientation'),width===390?'horizontal':'vertical');
  const layout=await modal.evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,viewport:innerWidth,fits:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,overflow:el.scrollWidth>el.clientWidth+1};});
  assert.equal(layout.fits&&!layout.overflow,true,JSON.stringify(layout));
  if(width===390)assert.equal(await modal.locator('.profile-settings-nav').evaluate(el=>el.scrollWidth<=el.clientWidth+1&&[...el.children].every(b=>b.getBoundingClientRect().right<=innerWidth)),true,'all mobile tabs must be visible');
  assert.equal(await modal.evaluate(el=>[...el.querySelectorAll('[role=tab]')].every(b=>getComputedStyle(b.querySelector('svg')).stroke===getComputedStyle(b).color)),true,'icons must inherit contrasting tab color');
  assert.equal(writes().length,0);
  await page.mouse.click(2,2);assert.equal(await modal.count(),1,'backdrop must not close');
  await modal.getByRole('tab',{name:'Personal info'}).press('ArrowDown');
  assert.equal(await modal.getByRole('tab',{name:'Appearance'}).getAttribute('aria-selected'),'true');
  const opposite=theme==='light'?'dark':'light';
  await modal.locator('[data-settings-theme="'+opposite+'"]').click();
  await page.waitForFunction(t=>document.documentElement.dataset.apsMondayTheme===t,opposite);
  await modal.locator('[data-settings-theme="'+theme+'"]').click();
  await page.waitForFunction(t=>document.documentElement.dataset.apsMondayTheme===t,theme);
  await modal.getByRole('tab',{name:'Personal info'}).click();
  if(process.env.PROFILE_SCREENSHOTS)await page.screenshot({path:process.env.PROFILE_SCREENSHOTS+'/profile-'+width+'-'+theme+'.png'});
  await modal.getByRole('button',{name:'Edit',exact:true}).click();
  const field=modal.locator('#settings-display-name');await field.fill('Fixture draft');
  await modal.getByRole('tab',{name:'Appearance'}).click();
  await modal.getByRole('tab',{name:'Personal info'}).click();
  assert.equal(await field.inputValue(),'Fixture draft','tab switch must retain draft');
  await modal.locator('[data-action="profile-name-cancel"]').click();assert.equal(writes().length,0);
  await modal.getByRole('button',{name:'Edit',exact:true}).click();
  await field.fill('Fixture tester');await modal.getByRole('button',{name:'Save display name'}).click();assert.equal(writes().length,0);
  await modal.getByRole('button',{name:'Edit',exact:true}).click();
  await field.fill('Fixture <invalid>');await modal.getByRole('button',{name:'Save display name'}).click();
  await modal.getByText('Enter a display name of 2–80 readable characters.').waitFor();
  assert.equal(writes().length,0);
  await modal.locator('[data-action="profile-name-cancel"]').click();
  await modal.getByRole('button',{name:'Edit',exact:true}).click();
  await field.evaluate(el=>{el.value='Fixture\u0001invalid';el.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.ok((await field.inputValue()).includes('\u0001'));
  await modal.getByRole('button',{name:'Save display name'}).click();
  await modal.getByText('Enter a display name of 2–80 readable characters.').waitFor();
  assert.equal(writes().length,0);
  await field.fill('fixture rena\u0301med');
  await modal.getByRole('button',{name:'Save display name'}).click();
  await modal.getByText('Display name updated successfully.').first().waitFor();
  assert.equal(writes().filter(x=>x.rpc==='update_own_profile').length,1);
  assert.equal(await page.evaluate(()=>window.__underlying===document.querySelector('.main-content')),true);
  assert.equal(await trigger.getAttribute('data-account-name'),'fixture renámed');
  assert.equal(displayName,'fixture renámed','Name must be NFC normalized before the signed write');
  await modal.getByRole('button',{name:'Change photo'}).click();
  const photo=modal.locator('#account-photo[open]');await photo.waitFor();
  await page.keyboard.press('Escape');await photo.waitFor({state:'hidden'});assert.equal(await modal.count(),1);
  await modal.getByRole('button',{name:'Change photo'}).click();
  const data=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d');g.fillStyle='#26529a';g.fillRect(0,0,32,32);return c.toDataURL('image/png').split(',')[1]});
  await photo.locator('input[type=file]').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});
  await photo.locator('[data-account-photo-submit]').waitFor({state:'visible'});
  await page.waitForFunction(()=>!document.querySelector('#account-photo [data-account-photo-submit]').disabled,null,{timeout:10000});
  await photo.locator('[data-account-photo-submit]').click();
  await photo.waitFor({state:'hidden',timeout:12000});
  assert.equal(writes().filter(x=>x.rpc==='avatar-upload').length,1);
  assert.equal(writes().filter(x=>x.rpc==='set_own_profile_avatar').length,1);
  assert.ok(avatarPath&&uploads.get(avatarPath)?.length>0);
  await modal.getByRole('tab',{name:'Password'}).click();
  await modal.locator('.account-password summary').click();
  const first=modal.locator('#settings-new-password'),second=modal.locator('#settings-confirm-password');
  await first.fill('DisposableTestABC123');await second.fill('DisposableTestDifferent123');
  await modal.getByRole('button',{name:'Update password'}).click();
  await modal.getByText('Passwords do not match.').waitFor();
  assert.equal(writes().filter(x=>x.rpc==='change-password').length,0);
  await modal.locator('[data-password-target="settings-new-password"]').click();
  assert.equal(await first.getAttribute('type'),'text');
  await second.fill('DisposableTestABC123');await modal.getByRole('button',{name:'Update password'}).click();
  await modal.getByText('Password updated successfully.').waitFor();
  assert.equal(writes().filter(x=>x.rpc==='change-password').length,1);
  assert.equal(await first.inputValue(),'');assert.equal(await first.getAttribute('type'),'password');
  if(bootstrap){
   await modal.getByRole('tab',{name:'Diagnostics'}).click();
   assert.equal(await modal.getByRole('button',{name:'Verify backend connection'}).count(),1);
   assert.equal(await modal.getByRole('button',{name:'Verify board and GPS access'}).count(),1);
  }
  assert.ok(writes().every(x=>x.authorized),'all account writes use existing signed request adapter');
  await modal.getByRole('button',{name:'Close profile settings'}).focus();
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.evaluate(()=>document.querySelector('[data-profile-settings-modal]').contains(document.activeElement)),true);
  await page.keyboard.press('Escape');await modal.waitFor({state:'detached'});
  await page.waitForFunction(()=>document.activeElement.matches('[data-account-menu-trigger],.apsm-settings,.apsm-profile'),null,{timeout:4000});
  assert.equal(await page.evaluate(()=>location.hash),hash);
  await page.evaluate(id=>location.hash='#/boards/'+id,boardId);
  await page.locator('table.board-table-custom tbody tr[aria-rowindex]').first().waitFor({timeout:30000});
  await page.evaluate(()=>{window.__underlying=document.querySelector('.main-content');window.__row=document.querySelector('table.board-table-custom tbody tr[aria-rowindex]');const group=document.querySelector('.board-group-scroll');group.scrollLeft=80;window.__group=group;window.__scroll=group.scrollLeft;});
  const boardHash=await page.evaluate(()=>location.hash);
  modal=await open();
  assert.equal(await modal.getByText('fixture renámed',{exact:true}).count()>=1,true);
  await modal.getByRole('button',{name:'Close profile settings'}).click();await modal.waitFor({state:'detached'});
  assert.equal(await page.evaluate(()=>location.hash),boardHash);
  assert.equal(await page.evaluate(()=>window.__underlying===document.querySelector('.main-content')),true);
  assert.equal(await page.evaluate(()=>window.__row===document.querySelector('table.board-table-custom tbody tr[aria-rowindex]')),true);
  assert.equal(await page.evaluate(()=>window.__group.scrollLeft),await page.evaluate(()=>window.__scroll));
  modal=await open();
  await page.evaluate(()=>location.hash='#/settings');await modal.waitFor({state:'detached'});
  await page.locator('.main-content #account-profile').waitFor({timeout:20000});
  await page.reload({waitUntil:'domcontentloaded'});await page.locator('.main-content #account-profile').waitFor({timeout:20000});
  assert.match(await page.locator('#account-profile').innerText(),/fixture renámed/);
  assert.equal(await page.locator('[data-action="copy-token"]').count(),bootstrap?1:0);
  assert.equal(await page.locator('[data-profile-settings-modal]').count(),0);
  assert.equal(writes().length,4);
  assert.deepEqual(errors,[]);
  console.log('PROFILE_SETTINGS_PASS '+JSON.stringify({width,theme,bootstrap,layout,accountWrites:writes().map(x=>x.rpc),boardRetained:true,legacyRoute:true}));
 }catch(e){console.log('PROFILE_SETTINGS_FAILURE '+JSON.stringify({width,theme,message:e.message,errors,hash:await page.evaluate(()=>location.hash),calls:calls.slice(-14).map(x=>x.rpc)}));throw e;}
 finally{await context.close();}
}
}finally{await browser.close();}
