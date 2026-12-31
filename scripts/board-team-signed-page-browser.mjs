/** Open the real ordinary Board page using two isolated local GoTrue sessions. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {readTitleGeometry,assertTitleGeometry} from './board-inline-title-geometry.mjs';

const origin='http://localhost';
const root=origin+'/APSYNTRACRM/';
const proxy=origin+'/__boards_fixture_api';
const mime={
 '.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.mjs':'text/javascript;charset=utf-8',
 '.css':'text/css;charset=utf-8','.json':'application/json','.svg':'image/svg+xml',
 '.webp':'image/webp','.png':'image/png'
};
const mediaPath=/^frontend\/[a-zA-Z0-9/._-]+$/;
export async function openSignedTeamBoard(browser,{apiUrl,anon,account,boardId,width,workspaceId=null,delayCellResponseMs=0,delayUpdateReadMs=0,delayThreadReadMs=0,dropAttachmentReceipt=false,initialUpdateHash=null}) {
 assert.equal(apiUrl.origin,'http://127.0.0.1:54321');
 const context=await browser.newContext({viewport:{width,height:780},serviceWorkers:'block'});
 const page=await context.newPage();
 const responses=new Map();
 // Retain the exact upstream bytes delivered to the browser before a reload can
 // evict their CDP resource. Keep this scoped to the disposable signed session.
 const signedReplies=new WeakMap();
 const signedBody=async pending=>{
  const response=await pending;
  const bytes=signedReplies.get(response.request());
  assert.ok(bytes,'Missing captured signed response');
  return JSON.parse(bytes.toString('utf8'));
 };
 page.on('response',reply=>{
  const url=new URL(reply.url());
  if(reply.url().startsWith(proxy+'/rest/v1/rpc/'))
   responses.set(url.pathname.split('/').at(-1),reply.status());
 });
 const rpcWrites=[];
 const updateRequests={reads:0,writes:0,batches:[]};
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin===origin&&url.pathname.startsWith('/__boards_fixture_api/')){
   const path=url.pathname.slice('/__boards_fixture_api'.length);
   if(!/^\/(?:auth|rest|storage)\/v1\//.test(path))return route.abort();
   if(/\/rpc\/(?:wm_r143_group_lifecycle_v2|wm_set_board_cell_if_current)$/.test(path))rpcWrites.push(path);
   if(path.endsWith('/wm_r142_item_updates_read_v1')||path.endsWith('/wm_board_item_updates_page_v1')||path.endsWith('/wm_board_item_updates_page_v2')||path.endsWith('/wm_board_item_updates_page_v3')||path.endsWith('/wm_board_item_updates_page_v4'))updateRequests.reads++;
   if(path.endsWith('/wm_board_item_update_counts_v1'))updateRequests.batches.push(route.request().postDataJSON().p_item_ids);
   if(path.endsWith('/wm_r142_item_update_post_v1'))updateRequests.writes++;
   const request=route.request();
   const incoming=await request.allHeaders();
   const headers=Object.fromEntries(['authorization','apikey','content-type','accept','x-client-info','x-supabase-api-version','x-upsert']
    .filter(key=>incoming[key]).map(key=>[key,incoming[key]]));
   const response=await fetch(new URL(path+url.search,apiUrl),{
    method:request.method(),headers,body:request.postDataBuffer()??undefined,redirect:'error'
   });
   const body=Buffer.from(await response.arrayBuffer());
   if(dropAttachmentReceipt&&response.ok&&path.endsWith('/wm_board_item_update_post_files_v1')){dropAttachmentReceipt=false;return route.abort();}
   if(delayCellResponseMs&&path.endsWith('/wm_set_board_cell_if_current'))await new Promise(ok=>setTimeout(ok,delayCellResponseMs));
   if(delayUpdateReadMs&&(path.endsWith('/wm_r142_item_updates_read_v1')||path.endsWith('/wm_board_item_updates_page_v1')||path.endsWith('/wm_board_item_updates_page_v2')))await new Promise(ok=>setTimeout(ok,delayUpdateReadMs));
   if(delayThreadReadMs&&path.endsWith('/wm_board_update_thread_page_v1'))await new Promise(ok=>setTimeout(ok,delayThreadReadMs));
   if(response.ok&&(path==='/auth/v1/token'||path==='/rest/v1/rpc/wm_auth_access_context'))
    signedReplies.set(request,body);
   return route.fulfill({status:response.status,contentType:response.headers.get('content-type')||'application/json',body});
  }
  if(url.origin!==origin || !url.pathname.startsWith('/APSYNTRACRM/'))return route.abort();
  const path=url.pathname.slice('/APSYNTRACRM/'.length)||'index.html';
  if(path==='index.html')return route.fulfill({contentType:mime['.html'],body:await readFile(path)});
  if(path==='frontend/config.js')return route.fulfill({contentType:mime['.js'],body:
   'export const SUPABASE_URL='+JSON.stringify(proxy)+';'+
   'export const SUPABASE_PUBLISHABLE_KEY='+JSON.stringify(anon)+';'+
   'export const APP_NAME="APSYNTRA CRM";'});
  if(!mediaPath.test(path)||path.split('/').includes('..'))return route.abort();
  const bytes=await readFile(path).catch(()=>null);
  if(!bytes)return route.fulfill({status:404,body:'Fixture asset not found'});
  return route.fulfill({contentType:mime[extname(path)]||'application/octet-stream',body:bytes});
 });
 try {
  await page.goto(root+(initialUpdateHash||''),{waitUntil:'domcontentloaded'});
  await page.locator('#email').fill(account.email);
  await page.locator('#password').fill(account.password);
  const contextReply=page.waitForResponse(r=>r.url().startsWith(proxy+'/rest/v1/rpc/wm_auth_access_context')&&r.ok());
  const tokenReply=workspaceId?page.waitForResponse(r=>new URL(r.url()).pathname===new URL(proxy+'/auth/v1/token').pathname&&r.ok()):null;
  await page.getByRole('button',{name:'Sign in to workspace'}).click();
  const initial=await signedBody(contextReply);
  assert.equal(initial.user_id,account.id);
  await page.locator('#email').waitFor({state:'hidden',timeout:12000});
  if(workspaceId){
   const session=await signedBody(tokenReply);
   assert.equal(session.user.id,account.id);
   const headers={apikey:anon,Authorization:'Bearer '+session.access_token};
   if(initial.workspace_id!==workspaceId){
    const selected=await context.request.post(new URL('/rest/v1/rpc/wm_ws01_select',apiUrl).href,
     {headers,data:{p_workspace_id:workspaceId,p_expected_workspace_id:initial.workspace_id}});
    assert.equal(selected.status(),200,'Real signed workspace selection failed');
    const restored=page.waitForResponse(r=>r.url().startsWith(proxy+'/rest/v1/rpc/wm_auth_access_context')&&r.ok());
    await page.reload({waitUntil:'domcontentloaded'});
    const verified=await signedBody(restored);
    assert.equal(verified.user_id,account.id);
    assert.equal(verified.workspace_id,workspaceId,'Browser did not restore the selected signed workspace');
    // The signed session pill is intentionally hidden by the mobile shell CSS.
    // The server-verified actor/workspace above is the authority; require the
    // actual signed shell to mount, not a desktop-only visual badge.
    await page.getByText('Secure session',{exact:true}).waitFor({state:'attached'});
   }
   const verify=await context.request.post(new URL('/rest/v1/rpc/wm_auth_access_context',apiUrl).href,{headers,data:{}});
   assert.equal(verify.status(),200);
   const verified=await verify.json();
   assert.equal(verified.user_id,account.id);
   assert.equal(verified.workspace_id,workspaceId);
  }
  if(!initialUpdateHash)await page.evaluate(id=>{location.hash='#/boards/'+id;},boardId);
  await page.getByRole('button',{name:'Board information: Disposable Board'}).waitFor({timeout:15000});
  await page.waitForFunction(()=>document.head.querySelector('link[data-aps-board-team-theme]')?.sheet);
  for(const rpc of ['wm_get_board_shell','wm_get_board_items_page','work_board_access'])
   assert.equal(responses.get(rpc),200,rpc+' did not return a signed response');
  return {page,context,rpcWrites,updateRequests};
 }catch(error){
  const failures=[...responses].filter(([,status])=>status>=400).map(([rpc,status])=>rpc+'='+status);
  const observed=await page.locator('body').innerText().catch(()=>'');
  await context.close();
  throw new Error('Signed Board entry, '+width+'px: '+error.message+
   '\nObserved: '+observed.slice(0,700)+'\nFixture RPC failures: '+failures.join(', '));
 }
}

export async function verifyBoardPageRead({page,rpcWrites},owner,itemId) {
 const row=page.locator('.board-item-open[data-id="'+itemId+'"]');
 await row.waitFor();
 assert.equal(await row.count(),1);
 const done=page.locator('.board-configured-status[data-mb107-paint="#00c875"]');
 await done.waitFor({state:'visible'});
 assert.equal(await done.innerText(),'Done');
 assert.equal(await done.evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(0, 200, 117)');
 // Revision 150 keeps the group accent above summaries using a pseudo-element,
 // rather than painting the panel border through the empty item-column footer.
 const accent=await page.locator('.mb-board-grid[data-mb125-color="#5b7cfa"]').evaluate(n=>{
  const summary=n.querySelector('.board-column-summaries');
  const lead=summary?.querySelector('td.board-summary-lead');
  const panel=getComputedStyle(n),edge=getComputedStyle(n,'::before');
  return {hasSummary:!!summary,border:panel.borderLeftColor,edgeColor:edge.backgroundColor,
   edgeWidth:edge.width,edgeBottom:edge.bottom,edgePosition:edge.position,
   leadBorders:lead?['Top','Right','Bottom','Left'].map(side=>getComputedStyle(lead)['border'+side+'Width']):null,
   leadBefore:lead?getComputedStyle(lead,'::before').display:null,
   leadAfter:lead?getComputedStyle(lead,'::after').display:null};
 });
 if(owner)assert.equal(accent.hasSummary,true,'Owner fixture must exercise the revised group footer');
 if(accent.hasSummary){
  assert.equal(accent.border,'rgba(0, 0, 0, 0)','Panel border must not paint through the footer');
  assert.equal(accent.edgeColor,'rgb(91, 124, 250)','Group accent must remain blue above the footer');
  assert.equal(accent.edgePosition,'absolute');
  assert.equal(accent.edgeWidth,'6px');
  assert.ok(parseFloat(accent.edgeBottom)>0,'Accent must stop before the panel bottom');
  assert.deepEqual(accent.leadBorders,['0px','0px','0px','0px'],'Item-column summary must have no borders');
  assert.equal(accent.leadBefore,'none');
  assert.equal(accent.leadAfter,'none');
 }else{
  assert.equal(accent.border,'rgb(91, 124, 250)','Group without summaries retains its normal border');
 }
 assert.equal(await page.getByLabel('New board name options').count(),owner?1:0);
 if(owner){
  const caret=page.getByLabel('New board name options');
  await caret.click();
  await page.getByRole('button',{name:'New group of board names'}).waitFor({state:'visible'});
  await page.getByRole('button',{name:'Import board names'}).waitFor({state:'visible'});
  await caret.click();
  const itemRow=row.locator('xpath=ancestor::tr');
  const titleTrigger=itemRow.locator('[data-action="inline-cell-start"][data-column-key="record"]');
  await page.locator('#app[data-board-inline-host-ready="true"]').waitFor({state:'attached'});
  const before=await readTitleGeometry(itemRow);
  await titleTrigger.dblclick(); // One click opens the updates panel.
  const editor=itemRow.locator('[data-inline-cell-form][data-board-inline-react-ready=true] input[name=value]');
  await editor.waitFor();
  const during=await readTitleGeometry(itemRow);
  assertTitleGeometry(before,during);
  await editor.press('Escape');await titleTrigger.waitFor();
  assert.deepEqual(await readTitleGeometry(itemRow),before);
  assert.deepEqual(rpcWrites,[]);
  console.log('BOARD_SIGNED_TITLE_GEOMETRY_PASS '+JSON.stringify({width:page.viewportSize().width,before,during}));
 }
 assert.equal(await page.locator('.group-heading small').filter({hasText:'1 board name'}).count(),1);
 const search=page.locator('#search-board-items');
 const searchHost=page.locator('.mb71-search');
 const mobileSearch=page.viewportSize().width<=700;
 const searchGeometry=()=>searchHost.evaluate(el=>({
  hostWidth:el.getBoundingClientRect().width,
  fieldWidth:el.querySelector('.mb71-search-field').getBoundingClientRect().width,
  toolbarHeight:el.closest('.board-customize-toolbar').getBoundingClientRect().height
 }));
 const collapsed=await searchGeometry();
 await search.focus();
 await page.waitForFunction(({mobileSearch,collapsed})=>{
  const host=document.querySelector('.mb71-search');
  const target=mobileSearch?host?.querySelector('.mb71-search-field'):host;
  return target?.getBoundingClientRect().width>(mobileSearch?collapsed.fieldWidth:collapsed.hostWidth)+40;
 },{mobileSearch,collapsed});
 if(mobileSearch){
  const expanded=await searchGeometry();
  assert.ok(Math.abs(expanded.hostWidth-collapsed.hostWidth)<=1,'Mobile Search reserves its expanded host width');
  assert.ok(Math.abs(expanded.toolbarHeight-collapsed.toolbarHeight)<=1,'Mobile Search focus must not reflow the toolbar');
 }
 await searchHost.getByRole('button',{name:'Search options',exact:true}).click();
 const optionsPanel=searchHost.locator('.mb71-search-panel');
 await optionsPanel.waitFor({state:'visible'});
 assert.equal(await optionsPanel.getByRole('checkbox',{name:'All columns'}).isChecked(),true);
 await optionsPanel.getByRole('textbox',{name:'Find a column'}).fill('Board');
 await optionsPanel.getByRole('textbox',{name:'Find a column'}).press('Escape');
 await optionsPanel.waitFor({state:'hidden'});
 await search.fill('not present fixture');
 await row.waitFor({state:'hidden'});
 await search.fill('Original Item');
 await row.waitFor({state:'visible'});
 await search.fill('');
 await search.blur();
 if(mobileSearch){
  await page.waitForFunction(width=>Math.abs(document.querySelector('.mb71-search .mb71-search-field')?.getBoundingClientRect().width-width)<=1,collapsed.fieldWidth);
  const restored=await searchGeometry();
  assert.ok(Math.abs(restored.hostWidth-collapsed.hostWidth)<=1,'Clearing and blurring mobile Search retains host width');
  assert.ok(Math.abs(restored.toolbarHeight-collapsed.toolbarHeight)<=1,'Clearing and blurring mobile Search retains toolbar height');
  await row.waitFor({state:'visible'});
 }
 const groupMenu=page.locator('.mb80-group-menu');
 await groupMenu.locator('summary').click();
 await groupMenu.locator('[data-mb80-dropdown="column"] [data-mb80-trigger]').click();
 await groupMenu.locator('[data-mb80-dropdown="column"] [data-mb80-value="status"]').click();
 await page.getByRole('heading',{name:'Planned',exact:true}).waitFor();
 assert.equal(await row.count(),1);
 // A board readback can replace the toolbar after applying a temporary view.
 // Reopen the visible Group by control if needed, then exercise the actual Clear action.
 if(!await groupMenu.evaluate(el=>el.open))await groupMenu.locator('summary').click();
 await groupMenu.locator('[data-mb80-clear]').click();
 await page.getByRole('heading',{name:'Fixture Group',exact:true}).waitFor();
 const filter=page.locator('.mb90-filter');
 await filter.locator('.split-caret').click();
 // At narrow widths the toolbar wraps; the open filter must not mask later
 // rows of controls (including More board actions).
 await page.waitForFunction(()=>{
  const panel=document.querySelector('.mb90-filter[open] .mb90-panel');
  const toolbar=panel?.closest('.board-customize-toolbar');
  return !!toolbar&&panel.getBoundingClientRect().top>=toolbar.getBoundingClientRect().bottom-1;
 });
 await filter.locator('[data-kind="key"] .mb91-trigger').first().click();
 await filter.locator('[data-kind="key"] [data-mb91-value="record"]').first().click();
 await filter.locator('[data-kind="op"] .mb91-trigger').first().click();
 await filter.locator('[data-kind="op"] [data-mb91-value="empty"]').first().click();
 await row.waitFor({state:'hidden'});
 await filter.locator('[data-mb90-action="clear"]').click();
 await row.waitFor({state:'visible'});
 const overflow=page.locator('.mb81-overflow');
 async function height(kind,n){
  if(!await overflow.evaluate(el=>el.open))await overflow.locator('summary').click();
  await overflow.locator('[data-mb82-open="'+kind+'"]').click();
  await overflow.locator('[data-mb82-kind="'+kind+'"][data-mb82-height="'+n+'"]').click();
 }
 await height('header',2);
 await page.locator('table[data-mb82-header="2"]').first().waitFor();
 await height('item',2);
 await page.locator('table[data-mb82-item="2"]').first().waitFor();
 await height('item',1);
 await height('header',1);
 assert.equal(await page.locator('[data-action="group-inline-edit"][data-id]').count()>0,owner);
 assert.deepEqual(rpcWrites,[]);
}

export async function verifyBoardRecoveryRead({page,rpcWrites},owner,tab="archive") {
 // Match the actual Board options menu introduced by the existing main layout.
 const options=page.getByRole('button',{name:'Board options',exact:true});
 await options.click();
 const panel=page.locator('#mb-board-options-panel');
 await panel.waitFor({state:'visible'});
 const recovery=panel.getByRole('button',{name:'View archive / trash',exact:true});
 await recovery.click();
 assert.equal(await recovery.getAttribute('aria-expanded'),'true');
 assert.equal(await panel.getByRole('button',{name:'Group recovery',exact:true}).count(),0);
 const boardUrl=page.url();
 const label=tab==='trash'?'Trash':'Archive';
 await panel.getByRole('button',{name:label,exact:true}).click({timeout:5000});
 const dialog=page.getByRole('dialog',{name:label});
 await dialog.getByText('Fixture Group',{exact:true}).waitFor();
 if(tab==='trash'){
  const actions=dialog.getByRole('button',{name:'Actions for Fixture Group',exact:true});
  assert.equal(await actions.count(),owner?1:0);
  if(owner){await actions.click();assert.equal(await dialog.getByRole('button',{name:'Restore',exact:true}).isEnabled(),true);}
 }else assert.equal(await dialog.getByRole('button',{name:'Restore',exact:true}).count(),owner?1:0);
 assert.equal(page.url(),boardUrl);
 const other=tab==='trash'?'Archive':'Trash';
 await dialog.getByRole('tab',{name:other}).click();
 // The dialog is labelled by its current heading, so switching tabs changes its accessible name.
 const switchedDialog=page.getByRole('dialog',{name:other,exact:true});
 await switchedDialog.getByRole('heading',{name:other,exact:true}).waitFor();
 assert.equal(await switchedDialog.getByRole('tab',{name:other,exact:true}).getAttribute('aria-selected'),'true');
 assert.equal(page.url(),boardUrl);
 assert.deepEqual(rpcWrites,[]);
}
