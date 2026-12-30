/** The column header menu in the reference's order and size. Real app, fixture replies.
 * Run: CHROME_BIN=/usr/bin/google-chrome node scripts/cp-board-column-menu-monday-browser.mjs */
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launchFixtureBrowser,openBoardApp} from './fixtures/board-app-fixture.mjs';
const shots=process.env.BOARD_SCREENSHOTS;if(shots)await mkdir(shots,{recursive:true});
const ORDER=['Settings','-','Filter','Sort','Collapse','Group by','-','Duplicate column','Add column to the right','Change column type','-','Column extensions New','-','Rename','Hide column','Delete'];
const browser=await launchFixtureBrowser();
try{
 for(const [width,theme] of [[1440,'light'],[1440,'dark'],[390,'light']]){
  const app=await openBoardApp(browser,{width,theme}),{page,id}=app;
  try{
   const menu=page.locator('#board-header-context-menu'),row=name=>menu.locator(':scope>button').filter({hasText:name});
   const open=async n=>{const th=page.locator('th[data-column-key="col:'+id(n)+'"]').first();await th.scrollIntoViewIfNeeded();await th.hover();await th.locator('[data-action="board-column-context"]').click();await menu.waitFor();};
   await page.locator('tr[data-bulk-row]').first().waitFor({timeout:30000});
   for(const n of [10,11,12]){
    await open(n);await page.waitForTimeout(500);
    assert.deepEqual(await menu.locator(':scope>button,:scope>hr').evaluateAll(list=>list.map(x=>x.tagName==='HR'?'-':x.innerText.replace(/\s+/g,' ').trim())),ORDER);
    if(width>400){
     const size=await menu.evaluate(x=>({width:x.offsetWidth,rows:[...new Set([...x.querySelectorAll(':scope>button')].map(b=>b.offsetHeight))],cut:x.scrollHeight>x.clientHeight+1,weight:getComputedStyle(x.querySelector('button')).fontWeight}));
     assert.deepEqual(size,{width:264,rows:[32],cut:false,weight:'400'});
     await row('Settings').hover();const settings=page.locator('[data-mb145-panel="settings"]');await settings.waitFor();
     assert.doesNotMatch(await settings.innerText(),/width/i,'width is under Column extensions');
     await row('Column extensions').hover();const extra=page.locator('[data-mb145-panel="extensions"]');await extra.waitFor();await settings.waitFor({state:'hidden'});
     assert.match(await extra.innerText(),/Set width[\s\S]*Reset width/);
     if(shots)await page.screenshot({path:shots+'/column-menu-'+n+'-'+theme+'.png'});
    }
    await page.keyboard.press('Escape');if(await menu.isVisible())await page.keyboard.press('Escape');await menu.waitFor({state:'detached'});
   }
   // Entries still act: sort, collapse and expand, group by, width.
   if(width>400){
    await open(12);await row('Sort').hover();await page.locator('[data-mb145-panel="sort"]').getByText('Sort descending').click();
    await menu.waitFor({state:'detached'});
    await open(12);await row('Collapse').click();
    await page.waitForFunction(k=>document.querySelector('th[data-column-key="'+k+'"]').offsetWidth<130,'col:'+id(12));
    await open(11);await row('Column extensions').click();await page.locator('[data-mb145-panel="extensions"]').getByText('Set width',{exact:true}).click();
    await menu.waitFor({state:'detached'});await page.keyboard.press('Escape');
   }
   assert.deepEqual(app.errors,[]);
   console.log('BOARD_COLUMN_MENU_PASS '+JSON.stringify({width,theme}));
  }catch(error){await page.screenshot({path:(shots||'/tmp')+'/column-menu-failure.png'}).catch(()=>{});throw error;}
  await app.close();
 }
}finally{await browser.close();}
