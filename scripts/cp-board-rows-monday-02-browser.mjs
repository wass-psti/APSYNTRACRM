/** CP-BOARD-ROWS-02: row icons, naming, rename and expand, in the real app with fixture replies.
 * Run: CHROME_BIN=/usr/bin/google-chrome node scripts/cp-board-rows-monday-02-browser.mjs */
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launchFixtureBrowser,openBoardApp} from './fixtures/board-app-fixture.mjs';
const shots=process.env.BOARD_SCREENSHOTS;if(shots)await mkdir(shots,{recursive:true});
const browser=await launchFixtureBrowser();
try{
 for(const [width,theme] of [[1440,'light'],[1440,'dark'],[390,'light']]){
  const app=await openBoardApp(browser,{width,theme,setup:api=>{
   const done=[api.task('A',true),api.task('B',true)];
   api.updates[api.items[3].id]=[{id:'9',body:'A\nB',authorId:api.mate,createdAt:api.stamp(),richContent:{version:1,document:{type:'doc',content:[{type:'taskList',content:done}]}}}];
  }});
  const {page,items}=app,shot=name=>shots?page.screenshot({path:shots+'/rows-'+name+'-'+width+'-'+theme+'.png'}):null;
  try{
   const name=n=>page.locator('[data-board-name="open"][data-item-id="'+items[n].id+'"]');
   const row=n=>page.locator('tr:has([data-board-name="open"][data-item-id="'+items[n].id+'"])');
   const input=page.locator('[data-inline-cell-form][data-column-key="record"] input[name=value]'),drawer=page.locator('.board-updates-drawer');
   await name(0).waitFor({timeout:30000});
   await page.waitForFunction(id=>document.querySelector('[data-board-update-count="'+id+'"]')?.textContent==='1',items[1].id);
   // Words: "Board name" is the default for ordinary boards.
   assert.equal((await page.locator('.board-toolbar-primary-main').textContent()).trim(),'New board name');
   assert.deepEqual(await page.locator('[data-inline-add-row] input').evaluateAll(list=>list.map(el=>el.placeholder)),['+ Add board name','+ Add board name']);
   assert.equal((await page.locator('th[data-column-key="record"] .board-primary-label-button').first().textContent()).trim(),'Board name');
   assert.equal(await page.getByText(/\b(New|Add) item\b/).count(),0);
   // No plus or column icon inside a row's cells.
   assert.deepEqual(await page.locator('.board-table-custom tbody tr[aria-rowindex] td:not(.board-frozen-column)').evaluateAll(cells=>cells.filter(td=>td.textContent.includes('+')||td.querySelector('.board-empty-plus,.board-empty-glyph')).length),0);
   // The chat icon is 26px, inside its cell and the row keeps its height.
   for(const n of [0,1]){
    const g=await row(n).evaluate(tr=>{const b=tr.querySelector('.board-item-open'),svg=[...b.querySelectorAll('svg')].find(x=>getComputedStyle(x).display!=='none');
     const s=svg.getBoundingClientRect(),c=b.getBoundingClientRect();return {size:s.width,h:tr.getBoundingClientRect().height,inside:s.left>=c.left&&s.right<=c.right&&s.top>=c.top-1&&s.bottom<=c.bottom+1};});
    assert.equal(g.size,26);assert.equal(g.inside,true);assert.ok(g.h<=(await page.locator('table[data-mb-phone-rows]').count()?45:37),'row height '+g.h);
   }
   // Checklist: a ring with a check while open, a solid check when complete.
   const ring=n=>page.locator('[data-board-checklist="'+items[n].id+'"]');
   assert.equal(await ring(1).getAttribute('data-aps-board-tip'),'1 / 2 are checked');
   assert.equal(await ring(1).locator('.bu-ring-check').count(),1);assert.equal(await ring(3).locator('.bu-ring-check').count(),0);
   assert.match(await ring(3).getAttribute('class'),/is-complete/);
   if(theme==='light'){
    const odd=await page.evaluate(()=>[...document.querySelectorAll('main,main *')].filter(el=>el.offsetWidth>400&&el.offsetHeight>60)
     .map(el=>[el.className,getComputedStyle(el).backgroundColor]).filter(([,c])=>!['rgb(255, 255, 255)','rgba(0, 0, 0, 0)'].includes(c)));
    assert.deepEqual(odd,[],'the board surface is plain white');
   }
   await shot('board');
   // Selecting the name renames it; there is no pencil.
   assert.equal(await page.locator('.bu-row-rename').count(),0);
   await name(2).locator('.board-wrap-cell').click();await input.waitFor();assert.equal(await input.inputValue(),'Item 3');assert.equal(await drawer.count(),0);
   await shot('rename');await input.press('Escape');await name(2).waitFor();
   await name(2).focus();await page.keyboard.press('Enter');await input.waitFor();await input.press('Escape');await name(2).waitFor();
   // The expand icon appears on hover and opens the updates; so do the chat icon and the space beside the name.
   const expand=row(2).locator('.bu-row-expand');
   if(width>700){await page.mouse.move(5,5);await page.waitForTimeout(150);assert.equal(await expand.evaluate(el=>getComputedStyle(el).opacity),'0');await name(2).hover();await page.waitForTimeout(150);assert.equal(await expand.evaluate(el=>getComputedStyle(el).opacity),'1');await shot('hover');}
   const close=async()=>{await drawer.getByRole('button',{name:'Close item updates'}).click();await drawer.waitFor({state:'hidden'});};
   await expand.click();await drawer.getByText('No updates yet',{exact:true}).waitFor();assert.equal(await page.locator('tr.bu-row-open').count(),1);await shot('open');await close();
   await row(2).locator('.board-item-open').click();await drawer.waitFor();await close();
   if(width>700){const box=await name(2).boundingBox();await page.mouse.click(box.x+box.width-12,box.y+box.height/2);await drawer.waitFor();assert.equal(await input.count(),0);await close();}
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.deepEqual(app.errors,[]);
   console.log('BOARD_ROWS_MONDAY_02_PASS '+JSON.stringify({width,theme}));
  }catch(error){await page.screenshot({path:(shots||'/tmp')+'/rows-failure.png'}).catch(()=>{});throw error;}
  await app.close();
 }
}finally{await browser.close();}
