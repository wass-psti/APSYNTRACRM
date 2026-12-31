/** CP-BOARD-VIEWS-12 in the real app: typed rows and subitems are saved however the box is left,
 * views show the same data their own way, and cells work with spreadsheet keys. Fixture replies only.
 * Run: CHROME_BIN=/usr/bin/google-chrome node scripts/cp-board-views-12-browser.mjs */
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launchFixtureBrowser,openBoardApp} from './fixtures/board-app-fixture.mjs';
import {boardViewsServer} from './fixtures/board-views-server.mjs';
const shots=process.env.BOARD_PARITY_SCREENSHOT_DIR;if(shots)await mkdir(shots,{recursive:true});
const browser=await launchFixtureBrowser();
const until=async(check,message,ms=12000)=>{const end=Date.now()+ms;for(;;){try{const value=await check();if(value)return value;}catch(error){if(Date.now()>end)throw error;}if(Date.now()>end)assert.fail(message);await new Promise(r=>setTimeout(r,50));}};
async function start(options={},open={}){
 const server=boardViewsServer(options),app=await openBoardApp(browser,{width:1600,rpcReply:server.reply,...open}),{page}=app;
 await page.locator('tr[data-bulk-row]').first().waitFor({timeout:30000});
 const names=()=>page.locator('tr[data-bulk-row] .board-wrap-cell').allTextContents();
 const add=page.locator('[data-inline-add-row] input').first(),blank=()=>page.mouse.click(1250,60);
 const shot=name=>shots?page.screenshot({path:shots+'/views-'+name+'.png'}):null;
 return {server,s:server.state,app,page,names,add,blank,shot};
}
try{
 for(const theme of ['light','dark']){
  const {s,app,page,names,add,blank,shot}=await start({},{theme});
  await page.locator('.bv-add').waitFor();
  assert.deepEqual(await page.locator('.board-draggable-tabs .tab').allTextContents(),['Main table']);
  assert.equal(await page.getByText('Person',{exact:true}).count(),0,'no Person filter or column');
  assert.match(await page.locator('.group-heading small').first().textContent(),/^3 Board names$/);

  // Rows: Enter twice in a row, then leave the box.
  await add.click();await page.keyboard.type('By Enter');await page.keyboard.press('Enter');await page.keyboard.type('Right after');await page.keyboard.press('Enter');
  assert.deepEqual(await page.locator('.bn-row .bn-title').allTextContents(),['By Enter','Right after'],'typed rows show before the server answers');
  await page.keyboard.type('By leaving the box');await blank();
  await until(async()=>(await names()).join().includes('Item 3,By Enter,Right after,By leaving the box'),'three rows saved in order');
  await until(async()=>await page.locator('.bn-row').count()===0,'typed rows give way to the saved ones');
  assert.equal(await add.inputValue(),'');
  // The blue button opens a named row at the top.
  await page.locator('[data-action="new-item"]').click();assert.equal(await page.locator('.bn-input').inputValue(),'New board name');await shot('new-row-'+theme);
  {const box=await page.locator('.bn-input').boundingBox(),name=await page.locator('.board-table-custom thead th').nth(0).boundingBox();const gap=name.x+name.width-(box.x+box.width);assert.ok(gap>=0&&gap<=20,'the new row box ends inside the name column: '+gap);}
  await page.keyboard.type('From the button');await page.keyboard.press('Enter');await until(async()=>(await names())[0]==='From the button','a new row at the top');
  await page.locator('[data-action="new-item"]').click();await page.keyboard.press('Escape');assert.equal(await page.locator('.bn-row').count(),0,'Escape leaves nothing behind');
  // A refused row keeps its text.
  s.failNext='wm_add_board_item';await add.click();await page.keyboard.type('Refused once');await page.keyboard.press('Enter');
  await page.locator('.bn-row.is-failed').waitFor();assert.match(await page.locator('.bn-row').textContent(),/Refused once.*The server refused this change/);
  await page.locator('[data-new-row-retry]').click();await until(async()=>(await names()).includes('Refused once'),'the retry saves it');

  // Subitems.
  const first=page.locator('tr[data-bulk-row]').first();await first.hover();await first.locator('.r135-toggle').click();
  const box=page.locator('[data-r135-add] input');await box.click();
  for(const name of ['Weee','Second']){await page.keyboard.type(name);await page.keyboard.press('Enter');}
  await page.keyboard.type('Third by leaving');await blank();await until(()=>s.subs.length===3,'three subitems saved');
  assert.deepEqual(s.subs.map(x=>x.title),['Weee','Second','Third by leaving']);
  await until(async()=>await first.locator('.r135-count').textContent()==='3','count beside the name');
  assert.match((await page.locator('.group-heading small').first().textContent()).replace(/\u00a0/g,' '),/ \/ 3 Subitems$/);
  const sub=n=>page.locator('.r135-record').nth(n);
  await sub(0).locator('[data-r135-action="status"]').click();await page.locator('[data-r135-status="done"]').click();await until(()=>s.subs[0].status==='done','status saved');
  await sub(0).locator('[data-r135-action="date"]').click();await page.getByRole('button',{name:'Today',exact:true}).click();await until(()=>s.subs[0].due_date,'date saved');
  await page.locator('[data-r135-action="column-add"]').click();await page.getByRole('menuitem',{name:'Number'}).click();await page.locator('.r135-grid-head .r135-title-edit').waitFor();
  await page.keyboard.type('Qty');await page.keyboard.press('Enter');await until(()=>s.columns.at(-1).name==='Qty','new column named');
  await sub(1).locator('[data-r135-action="text"]').click();await page.keyboard.type('1,250');await page.keyboard.press('Tab');await until(()=>Object.values(s.subs[1].cells)[0]===1250,'number saved');
  await sub(1).locator('[data-r135-action="title"]').click();await page.keyboard.type('Second, renamed');await page.keyboard.press('Enter');await until(()=>s.subs[1].title==='Second, renamed','renamed');
  await shot('subitems-'+theme);
  await sub(0).locator('.r135-updates').click();await page.locator('.r135-drawer textarea').fill('Ready for pickup');await page.locator('.r135-drawer [type=submit]').click();
  await page.locator('.r135-update p').waitFor();assert.equal(await page.locator('.r135-update p').textContent(),'Ready for pickup');await shot('subitem-update-'+theme);await page.keyboard.press('Escape');
  await until(async()=>await sub(0).locator('.bu-row-count').textContent()==='1','update badge');
  await sub(2).hover();await sub(2).locator('[data-r135-action="menu"]').click();await page.getByRole('menuitem',{name:'Delete'}).click();await until(()=>s.subs.length===2,'subitem deleted');
  await page.locator('.aps-undo-toast button').first().click();await until(()=>s.subs.length===3,'undo brings it back');
  await page.locator('[data-r135-head="status"]').hover();await page.locator('[data-r135-head="status"] .r135-head-more').click();await page.getByRole('menuitem',{name:'Delete'}).click();await until(()=>s.columns.length===2,'subitem column deleted');
  // Two rows can be open; both survive a redraw of the board.
  const other=page.locator('tr[data-bulk-row]').nth(1);await other.hover();await other.locator('.r135-toggle').click();await until(async()=>await page.locator('.r135-grid').count()===2,'two open tables');
  await add.click();await page.keyboard.type('While open');await page.keyboard.press('Enter');await until(async()=>(await names()).includes('While open'),'row added');
  assert.equal(await page.locator('.r135-grid').count(),2,'open subitems stay open after the board redraws');
  await other.locator('.r135-toggle').click();await first.locator('.r135-toggle').click();assert.equal(await page.locator('.r135-grid').count(),0);

  // Views: same rows, own sort, filter, columns and grouping.
  await page.locator('.bv-add').click();await page.locator('[data-bv="table"]').click();await until(async()=>(await page.locator('.board-draggable-tabs .tab').allTextContents()).join()==='Main table,Table','view added');
  await page.locator('.tab[aria-selected="true"]').dblclick();await page.keyboard.type('Second Table?');await page.keyboard.press('Enter');await until(()=>s.views[0]?.name==='Second Table?','view renamed');
  const main=await names();assert.ok(main.length>8,'the view shows every row');
  const head=page.locator('.mb148-sort-button[data-column-key="record"]').first();
  await page.locator('th[data-column-key="record"]').first().hover();await head.click();
  const ascending=await until(async()=>{const now=await names();return now.join()!==main.join()&&now;},'sorted');
  await page.locator('[data-action="board-header-sort-save"]').first().click();await until(()=>s.views[0].sort.length===1,'sort saved to the view');
  await page.locator('.mb77-hide summary').click();await page.locator('.mb77-panel [data-board-column-toggle]').nth(2).click();
  const saveHide=page.locator('[data-board-view-save="hide"]');assert.equal(await saveHide.isDisabled(),false);assert.equal(s.views[0].config.hidden.length,0,'hiding is not shared until saved');
  await saveHide.click();await until(()=>s.views[0].config.hidden.length===1,'hidden column saved');assert.equal(await saveHide.isDisabled(),true);await page.locator('.mb77-hide summary').click();
  await page.locator('[data-board-view="main"]').click();await until(async()=>(await names()).join()===main.join(),'the main table keeps its order');
  assert.equal(await page.locator('th[data-column-key]').filter({hasText:'Budget'}).count(),2,'and its columns');
  await page.locator('[data-board-view]').nth(1).click();await until(async()=>(await names()).join()===ascending.join(),'the view keeps its sort');
  assert.equal(await page.locator('th[data-column-key]').filter({hasText:'Budget'}).count(),0);
  // Group by stays editable; a new row starts in its group.
  await page.locator('.mb80-group-menu summary').click();await page.locator('.mb80-group-panel [data-mb80-trigger]').first().click();await page.locator('.mb80-list [data-mb80-value]').filter({hasText:'Status'}).first().click();
  await until(async()=>(await page.locator('.bv-group-heading h3').allTextContents()).join()==='Done,Working on it,Blank','grouped by status');await page.locator('.mb80-group-menu summary').click();await shot('grouped-'+theme);
  await add.click();await page.keyboard.type('Starts as done');await page.keyboard.press('Enter');
  await until(()=>{const item=app.items.find(i=>i.title==='Starts as done');return item&&app.values.some(v=>v.item_id===item.id&&v.value==='done');},'the new row gets the group value');
  await until(async()=>(await page.locator('.bv-group-heading small').first().textContent()).startsWith('2 '),'and shows in that group');
  // Reorder and hide are personal; delete keeps the rows.
  await page.locator('.bv-more').click();await shot('view-menu-'+theme);await page.locator('[data-bv="reorder"]').click();await page.locator('[data-bv="first"]').click();
  await until(async()=>(await page.locator('.board-draggable-tabs .tab').allTextContents()).join()==='Second Table?,Main table','moved first');assert.equal(s.order[1],'main');
  await page.locator('.bv-more').click();await page.locator('[data-bv="hide"]').click();await until(async()=>(await page.locator('.board-draggable-tabs .tab').allTextContents()).join()==='Main table','hidden');
  await page.locator('.bv-all').click();await page.locator('.bv-view').filter({hasText:'Second Table?'}).click();await page.locator('.bv-more').click();await page.locator('[data-bv="show"]').click();await until(()=>s.hidden.length===0,'shown again');await until(async()=>await page.locator('.board-draggable-tabs .tab').count()===2,'both tabs');
  const rows=app.items.length;await page.locator('.bv-more').click();await page.locator('[data-bv="delete"]').click();await page.locator('[data-bv="confirm"]').click();
  await until(()=>s.views.length===0,'view deleted');assert.equal(app.items.length,rows);await until(async()=>(await page.locator('.board-draggable-tabs .tab').allTextContents()).join()==='Main table','back on the main table');

  // Spreadsheet keys.
  const budget=app.columns[2].id,valueOf=item=>app.values.find(v=>v.item_id===item&&v.column_id===budget)?.value,ids=await page.locator('tr[data-bulk-row]').evaluateAll(list=>list.map(r=>r.dataset.bulkRow));
  await page.locator('tr[data-bulk-row]').first().locator('[data-column-key="col:'+budget+'"]').focus();await page.keyboard.type('77');await page.keyboard.press('Enter');await until(()=>valueOf(ids[0])===77,'typing replaces the cell');
  await page.waitForFunction(id=>document.activeElement?.dataset?.itemId===id,ids[0]);await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.itemId),ids[1]);
  const paste=text=>page.evaluate(value=>{const data=new DataTransfer();data.setData('text/plain',value);document.activeElement.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));},text);
  await paste('12\n13');await until(()=>valueOf(ids[1])===12&&valueOf(ids[2])===13,'a block pastes down the column');
  await until(()=>page.evaluate(id=>document.activeElement?.dataset?.itemId===id,ids[1]),'the cell stays selected');
  await page.keyboard.press('Delete');await until(()=>valueOf(ids[1])===null,'Delete clears the cell');
  const sent=app.calls.filter(c=>c[0]==='wm_set_board_cell_if_current').length;await paste('not a number');await page.getByText('is not a number').waitFor();assert.equal(app.calls.filter(c=>c[0]==='wm_set_board_cell_if_current').length,sent);
  // Row options.
  await page.locator('tr[data-bulk-row]').nth(1).hover();await page.locator('.mb129-row-float').click();assert.deepEqual((await page.locator('.bv-menu [data-bv]').allTextContents()).slice(0,3).map(t=>t.trim()),['Open updates','Rename','Add subitem']);await shot('row-menu-'+theme);await page.keyboard.press('Escape');
  assert.deepEqual(app.errors,[]);await app.close();console.log('BOARD_VIEWS_PASS '+theme);
 }
 // Before the migration is applied: rows and subitems still save, and nothing offers what cannot work.
 {
  const {s,app,page,names,add,blank}=await start({contract:false});
  assert.equal(await page.locator('.bv-add,.bv-more').count(),0);
  await add.click();await page.keyboard.type('Old server');await blank();await until(async()=>(await names()).includes('Old server'),'row saved');
  const row=page.locator('tr[data-bulk-row]').first();await row.hover();await row.locator('.r135-toggle').click();await page.locator('[data-r135-add] input').click();await page.keyboard.type('Old child');await blank();
  await until(()=>s.subs.length===1,'subitem saved through the first contract');await until(async()=>await row.locator('.r135-count').textContent()==='1','count');
  assert.equal(await page.locator('[data-r135-action="column-add"],.r135-updates').count(),0);
  assert.deepEqual(app.errors,[]);await app.close();console.log('BOARD_VIEWS_OLD_SERVER_PASS');
 }
 // A viewer sees views and subitems and can change neither.
 {
  const viewer=({rpc,args})=>rpc==='work_board_access'?{body:args.p_required==='view'||args.p_required==='read'}:undefined,server=boardViewsServer({editable:false});
  const app=await openBoardApp(browser,{width:1600,rpcReply:async call=>viewer(call)??server.reply(call)}),{page}=app;
  await page.locator('tr[data-bulk-row]').first().waitFor({timeout:30000});await page.waitForTimeout(800);
  assert.equal(await page.locator('.bv-add,[data-inline-add-row],[data-action="new-item"]').count(),0);
  const row=page.locator('tr[data-bulk-row]').first();await row.hover();await row.locator('.r135-toggle').click();await page.locator('.r135-grid').waitFor();assert.equal(await page.locator('[data-r135-add]').count(),0);
  assert.deepEqual(app.errors,[]);await app.close();console.log('BOARD_VIEWS_VIEWER_PASS');
 }
 // Phone width.
 {
  const {app,page,names,add,shot}=await start({},{width:390});await add.tap();await page.keyboard.type('From a phone');await page.keyboard.press('Enter');await until(async()=>(await names()).includes('From a phone'),'row saved');
  await page.locator('.bv-add').tap();await page.locator('[data-bv="table"]').tap();await until(async()=>await page.locator('.board-draggable-tabs .tab').count()===2,'view added');await shot('phone');
  assert.deepEqual(app.errors,[]);await app.close();console.log('BOARD_VIEWS_PHONE_PASS');
 }
}finally{await browser.close();}
