/** CP-BOARD-VIEWS-13 in the real app: a group is renamed in its own title, its color is a separate
 * choice, any view can be hidden and found again, and moved columns have their own save button.
 * Fixture replies only. Run: CHROME_BIN=/usr/bin/google-chrome node scripts/cp-board-views-13-browser.mjs */
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launchFixtureBrowser,openBoardApp} from './fixtures/board-app-fixture.mjs';
import {boardViewsServer} from './fixtures/board-views-server.mjs';
const shots=process.env.BOARD_PARITY_SCREENSHOT_DIR;if(shots)await mkdir(shots,{recursive:true});
const browser=await launchFixtureBrowser();
const until=async(check,message,ms=12000)=>{const end=Date.now()+ms;for(;;){try{const value=await check();if(value)return value;}catch(error){if(Date.now()>end)throw error;}if(Date.now()>end)assert.fail(message);await new Promise(r=>setTimeout(r,50));}};
try{
 for(const [width,theme] of [[1600,'light'],[1600,'dark'],[390,'light']]){
  const server=boardViewsServer(),s=server.state,app=await openBoardApp(browser,{width,theme,rpcReply:server.reply}),{page}=app;
  await page.locator('tr[data-bulk-row]').first().waitFor({timeout:30000});await page.locator('.bv-add').waitFor();
  const shot=name=>shots?page.screenshot({path:shots+'/views13-'+name+'-'+width+'-'+theme+'.png'}):null;
  const title=n=>page.locator('[data-group-title][data-id="'+app.groups[n].id+'"]'),box=page.locator('[data-mb124-inline-rename] input'),sent=rpc=>app.calls.filter(c=>c[0]===rpc).length;
  const blank=async()=>{
   // Use a real pointer gesture on the visible, non-interactive toolbar
   // surface rather than screen coordinates that may land on another row.
   const point=await page.locator('.board-customize-toolbar').evaluate(toolbar=>{
    const rect=toolbar.getBoundingClientRect(),margin=3;
    for(let y=Math.ceil(Math.max(0,rect.top))+margin;y<Math.min(innerHeight,rect.bottom)-margin;y+=margin){
     for(let x=Math.ceil(Math.max(0,rect.left))+margin;x<Math.min(innerWidth,rect.right)-margin;x+=margin){
      if([[0,0],[-2,0],[2,0],[0,-2],[0,2]].every(([dx,dy])=>document.elementFromPoint(x+dx,y+dy)===toolbar))return {x,y};
     }
    }
    return null;
   });
   assert.ok(point,'A visible inert toolbar surface is required to test pointer blur');
   if(width===390)await page.touchscreen.tap(point.x,point.y);
   else await page.mouse.click(point.x,point.y);
  },tabs=()=>page.locator('.board-draggable-tabs .tab').allTextContents();

  // Rename: click the name, type, Enter. No buttons and no color question.
  await page.getByRole('heading',{name:'Group Title',exact:true}).waitFor(); // the heading keeps its own name for screen readers
  await title(0).click();assert.equal(await box.inputValue(),'Group Title');await shot('rename');
  assert.equal(await page.locator('.board-group-editing :is(select,button:not([data-mb125-trigger]):not([data-mb125-pick]))').count(),0);
  await page.keyboard.type('Running Starlinks');await page.keyboard.press('Enter');
  assert.equal(await title(0).textContent(),'Running Starlinks','the new name shows before the server answers');
  assert.equal(await page.evaluate(()=>document.activeElement?.matches('[data-group-title]')),true);
  await until(()=>app.groups[0].title==='Running Starlinks','Enter saves');
  // Two groups in a row, the first saved by going to the second.
  await title(0).click();await page.keyboard.type('By leaving');await title(1).click();await until(()=>app.groups[0].title==='By leaving','leaving saves');
  assert.equal(await box.inputValue(),'Second group','and the same click opens the second');
  await box.fill('Second renamed');
  const beforeBlur=sent('wm_board_group_cas');
  await blank();await until(()=>app.groups[1].title==='Second renamed','clicking elsewhere saves');
  await box.waitFor({state:'detached'});
  assert.equal(await title(1).textContent(),'Second renamed');
  assert.equal(sent('wm_board_group_cas'),beforeBlur+1,'Pointer blur saves the renamed group exactly once');
  assert.equal(await page.locator('.board-updates-drawer').count(),0,'Clicking inert toolbar space never opens an item');
  // Escape, no change and an emptied name send nothing.
  const before=sent('wm_board_group_cas');
  await title(0).click();await page.keyboard.type('Never');await page.keyboard.press('Escape');assert.equal(await title(0).textContent(),'By leaving');
  await title(0).click();await page.keyboard.press('Enter');await title(0).click();await box.fill('   ');await page.keyboard.press('Enter');
  await page.waitForTimeout(400);assert.equal(await title(0).textContent(),'By leaving');assert.equal(sent('wm_board_group_cas'),before);
  // A refused name goes back.
  s.failNext='wm_board_group_cas';await title(0).click();await page.keyboard.type('Refused');await page.keyboard.press('Enter');
  await page.getByText('The server refused this change.').first().waitFor();await until(async()=>await title(0).textContent()==='By leaving','the stored name is back');
  // Typing survives a redraw of the board.
  await title(0).click();await page.keyboard.type('Half typ');await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await page.waitForTimeout(500);assert.equal(await box.inputValue(),'Half typ');await page.keyboard.press('Escape');

  // Color: from the menu, saved when picked. The swatch does the same with an unsaved name.
  const heading=page.locator('.group-heading').first();
  if(width>700)await heading.hover();await heading.locator('.board-group-actions summary').click();await page.locator('[data-action="group-color-edit"]:visible').click();
  await page.locator('.mb125-group-palette:not([hidden])').waitFor();await shot('color');
  await page.locator('[data-mb125-pick="#9cd326"]:visible').click();await until(()=>app.groups[0].accent_color==='#9cd326','color saved');
  assert.equal(app.groups[0].title,'By leaving');assert.equal(await box.count(),0);assert.equal(await heading.getAttribute('data-mb125-color'),'#9cd326');
  await title(0).click();await page.keyboard.type('Named and colored');await page.locator('[data-mb125-trigger]').click();assert.equal(await box.inputValue(),'Named and colored','pressing the swatch does not leave the box');
  await page.keyboard.press('Escape');assert.equal(await box.count(),1,'Escape closes only the palette');
  await page.locator('[data-mb125-trigger]').click();await page.locator('[data-mb125-pick="#0086c0"]:visible').click();await until(()=>app.groups[0].accent_color==='#0086c0'&&app.groups[0].title==='Named and colored','both saved');
  // Quick changes to one group are sent one after another with the right revision.
  await title(0).click();await page.keyboard.type('One');await page.keyboard.press('Enter');await title(0).click();await page.keyboard.type('Two');await page.keyboard.press('Enter');
  await until(()=>app.groups[0].title==='Two','the last name wins');await page.waitForTimeout(300);assert.equal(await title(0).textContent(),'Two');

  // Views. Hide the main table, find it under All, bring it back.
  await page.locator('.bv-add').click();await page.locator('[data-bv="table"]').click();await until(async()=>(await tabs()).join()==='Main table,Table','view added');
  assert.equal(await page.locator('.bv-all').count(),0,'All appears only while something is hidden');
  if(width>700){
   await page.locator('[data-board-view="main"]').click({button:'right'});assert.equal(await page.locator('.tab[aria-selected="true"]').textContent(),'Table','right-click does not open the tab');await shot('right-click');
   assert.equal(await page.locator('[data-bv="rename"]').isDisabled(),true);
  }else{await page.locator('[data-board-view="main"]').click();await page.locator('.bv-more').click();}
  await page.locator('[data-bv="hide"]').click();await until(()=>s.hidden.join()==='main','the main table is hidden');
  assert.deepEqual(await tabs(),['Table']);assert.equal(await page.locator('.tab[aria-selected="true"]').textContent(),'Table');
  await page.locator('.bv-more').click();assert.equal(await page.locator('[data-bv="hide"]').isDisabled(),true,'the last tab stays');await page.keyboard.press('Escape');
  await page.locator('.bv-all').click();await shot('all');assert.match(await page.locator('.bv-list').textContent(),/In the bar \(1\)\s*Table\s*Hidden \(1\)\s*Main table/);
  await page.keyboard.type('zzz');await page.getByText('No views found').waitFor();await page.locator('.bv-search input').fill('main');assert.equal(await page.locator('.bv-view').count(),1);
  await page.locator('[data-section="hidden"]').click();assert.equal(await page.locator('.bv-view').count(),0,'a section folds');await page.locator('[data-section="hidden"]').click();
  await page.locator('.bv-view').click();await until(async()=>(await tabs()).join()==='Table,Main table','a hidden view opens as the last tab');
  await page.reload({waitUntil:'domcontentloaded'});await page.locator('.bv-all').waitFor({timeout:30000});await until(async()=>await page.locator('.tab[aria-selected="true"]').textContent()==='Main table','the open view is remembered');
  await page.locator('[data-board-view]').first().click();await until(async()=>(await tabs()).join()==='Table','and leaves the bar with the next one');
  await page.evaluate(()=>sessionStorage.clear());await page.reload({waitUntil:'domcontentloaded'});await page.locator('.bv-all').waitFor({timeout:30000});
  await until(async()=>(await tabs()).join()==='Table'&&await page.locator('.tab[aria-selected="true"]').count()===1,'the board opens on the first shown view');
  await page.locator('.bv-all').click();await page.locator('.bv-view').filter({hasText:'Main table'}).click();await page.locator('.bv-more').click();
  assert.equal(await page.locator('[data-bv="reorder"]').isDisabled(),true);await page.locator('[data-bv="show"]').click();
  await until(()=>s.hidden.length===0,'unhidden');await until(async()=>await page.locator('.bv-all').count()===0,'All is gone again');

  // Moved columns: only a view offers to save them; moving back leaves nothing to save.
  if(width>700){
   const save=page.locator('.bv-save-order'),order=()=>page.locator('.board-table-custom').first().locator('thead th[data-column-key]').evaluateAll(list=>list.map(t=>t.textContent.replace(/[^A-Za-z]/g,'')).filter(t=>['Status','Date','Budget'].includes(t)));
   const panel=open=>page.locator('.mb77-hide').evaluate((node,value)=>{node.open=value;},open);
   const move=async(name,key)=>{await panel(true);await page.locator('.mb77-choice').filter({hasText:name}).locator('.mb77-grip').focus();await page.keyboard.press(key);await page.waitForTimeout(250);await panel(false);};
   const start=await order();assert.equal(await save.isVisible(),false);
   await page.locator('[data-board-view]').filter({hasText:/^Table$/}).click();await until(async()=>await page.locator('.tab[aria-selected="true"]').textContent()==='Table','view open');
   await move('Budget','Alt+ArrowUp');await until(async()=>(await order()).join()!==start.join(),'column moved');await save.waitFor();await shot('save-order');
   await move('Budget','Alt+ArrowDown');await until(async()=>(await order()).join()===start.join(),'moved back');assert.equal(await save.isVisible(),false);
   await move('Budget','Alt+ArrowUp');const moved=await until(async()=>{const now=await order();return now.join()!==start.join()&&now;},'moved again');
   await save.click();await until(()=>s.views[0].config.columns?.length>0,'order saved to the view');await until(async()=>!await save.isVisible(),'nothing left to save');
   await page.locator('[data-board-view="main"]').click();await until(async()=>(await order()).join()===start.join(),'the main table keeps its order');assert.equal(await save.isVisible(),false);
   await page.reload({waitUntil:'domcontentloaded'});await page.locator('.bv-add').waitFor({timeout:30000});await page.locator('[data-board-view]').filter({hasText:/^Table$/}).click();await until(async()=>(await order()).join()===moved.join(),'and the view keeps the new one');
   // A copy of the main table made from another tab copies the main table, not the open view.
   await page.locator('[data-board-view="main"]').click({button:'right'});await page.locator('[data-bv="duplicate"]').click();await until(()=>s.views.length===2,'copied');assert.deepEqual(s.views[1].config.columns||[],[]);
  }
  assert.deepEqual(app.errors,[]);await app.close();console.log('BOARD_VIEWS_13_PASS '+width+' '+theme);
 }
 // An editor who is not an owner moves columns in a view and saves them; the main table is not theirs to arrange.
 {
  const server=boardViewsServer(),app=await openBoardApp(browser,{width:1600,rpcReply:async call=>call.rpc==='work_board_access'?{body:call.args.p_required!=='manage'}:server.reply(call)}),{page}=app;
  await page.locator('.bv-add').waitFor({timeout:30000});await page.waitForTimeout(500);await page.locator('.mb77-hide summary').click();assert.equal(await page.locator('.mb77-grip').count(),0,'main table');await page.keyboard.press('Escape');
  await page.locator('.bv-add').click();await page.locator('[data-bv="table"]').click();await until(async()=>await page.locator('.tab[aria-selected="true"]').textContent()==='Table','view open');
  const head=name=>page.locator('.board-table-custom').first().locator('thead th[data-column-key]').filter({hasText:name});
  await head('Budget').dragTo(head('Status'));await page.locator('.bv-save-order').click();await until(()=>server.state.views[0].config.columns?.[0]?.endsWith('12'),'an editor saves the order by dragging the heading');
  await head('Budget').dragTo(head('Date'));await page.locator('.bv-save-order').click();await until(()=>server.state.views[0].config.columns?.at(-1)?.endsWith('12'),'and to the last place');
  assert.deepEqual(app.errors,[]);await app.close();console.log('BOARD_VIEWS_13_EDITOR_PASS');
 }
 // A viewer cannot rename, but hides views for themselves.
 {
  const server=boardViewsServer({editable:false}),app=await openBoardApp(browser,{width:1600,rpcReply:async call=>call.rpc==='work_board_access'?{body:['view','read'].includes(call.args.p_required)}:server.reply(call)}),{page}=app;
  server.state.hidden=['main'];server.state.views.push({id:app.id(850),name:'Shared',is_main:false,filters:{},sort:[],config:{},position:0,created_by:app.actor,creator_name:'Ann',creator_avatar:null,created_at:app.stamp(),updated_at:app.stamp()});
  await page.reload({waitUntil:'domcontentloaded'});await page.locator('.bv-all').waitFor({timeout:30000});
  assert.equal(await page.locator('.bv-add,[data-group-title],.bv-save-order:visible').count(),0);assert.match(await page.locator('.group-heading h3').first().textContent(),/Group Title/);
  assert.deepEqual(app.errors,[]);await app.close();console.log('BOARD_VIEWS_13_VIEWER_PASS');
 }
}finally{await browser.close();}
