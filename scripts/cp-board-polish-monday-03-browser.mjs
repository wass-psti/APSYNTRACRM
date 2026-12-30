/** CP-BOARD-POLISH-03: the add row, selected rows, the row checkbox, the expand icon,
 * the group count, the date picker arrows, the Create board dialog, attached files
 * in an update and the Files tab, in the real app with fixture replies.
 * Run: CHROME_BIN=/usr/bin/google-chrome node scripts/cp-board-polish-monday-03-browser.mjs */
import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {launchFixtureBrowser,openBoardApp} from './fixtures/board-app-fixture.mjs';
const shots=process.env.BOARD_SCREENSHOTS;if(shots)await mkdir(shots,{recursive:true});
const png=await readFile(new URL('../frontend/tests/fixtures/board-file-comments/qa.png',import.meta.url));
const browser=await launchFixtureBrowser();
try{
 for(const [width,theme] of [[1440,'light'],[1440,'dark'],[390,'light']]){
  const added=[];
  const app=await openBoardApp(browser,{width,theme,rpcReply:({rpc,args,app:api})=>{
   if(rpc==='wm_add_board_item'){const id=api.id(700+added.length);added.push(args);api.items.push({...api.items[0],id,title:args.p_title,group_id:args.p_group_id,position:999+added.length});return id;}
   if(rpc==='wm_board_item_workspace_v2')return {boardId:api.boardId,itemId:args.p_item_id,canAttach:true,files:[],activity:[]};
  }});
  const {page}=app,shot=name=>shots?page.screenshot({path:shots+'/polish03-'+name+'-'+width+'-'+theme+'.png'}):null;
  try{
   const rows=page.locator('tr[data-bulk-row]');await rows.first().waitFor({timeout:30000});
   const dark=theme==='dark',style=(loc,prop)=>loc.evaluate((el,p)=>getComputedStyle(el).getPropertyValue(p),prop);

   // 9. The row count stays beside the group name without a hover.
   const count=page.locator('.group-heading small, .mb123-count-hover small').first();
   assert.equal(await style(count,'opacity'),'1');assert.match(await count.innerText(),/\d+ /);

   // 2. The add box sits inside the row and keeps its height; Enter adds and reopens.
   const add=page.locator('[data-inline-add-row] input').first(),addRow=page.locator('.board-add-item-row').first();
   const box=await add.boundingBox(),rowBox=await addRow.boundingBox();
   assert.ok(box.height<=28&&box.y>=rowBox.y&&box.y+box.height<=rowBox.y+rowBox.height,'the add box fits the row');
   await add.click();await page.waitForTimeout(400);assert.equal(await style(add,'border-top-color'),dark?'rgb(197, 199, 212)':'rgb(50, 51, 56)');
   await add.fill('Polish row');await add.press('Enter');
   await page.waitForFunction(()=>[...document.querySelectorAll('tr[data-bulk-row]')].some(tr=>tr.textContent.includes('Polish row')));
   assert.equal(added.length,1);assert.equal(added[0].p_title,'Polish row');
   await page.waitForFunction(()=>document.activeElement?.matches('[data-inline-add-row] input')&&!document.activeElement.value);
   // Escape clears the box and adds nothing.
   await page.keyboard.type('Never mind');await page.keyboard.press('Escape');
   assert.equal(await page.locator('[data-inline-add-row] input').first().inputValue(),'');assert.equal(added.length,1,JSON.stringify(added));

   // 4. A selected row: pale blue in light, the bright blue in dark. The check is square.
   const check=rows.first().locator('input[type=checkbox]').first();await check.check({force:true});
   const cell=rows.first().locator('td').nth(2);
   await page.waitForFunction(el=>getComputedStyle(el).backgroundColor!=='rgba(0, 0, 0, 0)',await cell.elementHandle());
   assert.equal(await style(cell,'background-color'),dark?'rgb(39, 137, 235)':'rgb(204, 229, 255)');
   const cb=await check.boundingBox();assert.ok(Math.abs(cb.width-cb.height)<1&&cb.width<=17,'the checkbox is square');
   assert.equal(await style(check,'background-color'),'rgb(0, 115, 234)');
   await shot('selected');await check.uncheck({force:true});

   // 5. The expand icon has no box on hover.
   if(width>600){const expand=rows.nth(1).locator('.bu-row-expand').first();
    if(await expand.count()){await rows.nth(1).hover();await expand.hover();assert.equal(await style(expand,'background-color'),'rgba(0, 0, 0, 0)');}}

   // 1. Create board: name, two privacy choices with a hint, the action, an "or" and import.
   await page.evaluate(()=>{const x=document.createElement('button');x.dataset.action='new-board';x.hidden=true;document.querySelector('#app').append(x);x.click();x.remove();});
   const dialog=page.locator('.modal.aps-create-board');await dialog.waitFor();
   assert.equal(await page.evaluate(()=>document.activeElement?.id),'modal-name');
   assert.equal(await dialog.getByRole('radio',{name:/Private/}).isChecked(),true);
   const hint=dialog.locator('[data-create-board-hint]');assert.match(await hint.innerText(),/Only people you invite/);
   await dialog.getByRole('radio',{name:/Main/}).check();assert.match(await hint.innerText(),/Visible to everyone/);
   await dialog.getByRole('button',{name:'Import from a spreadsheet'}).waitFor();
   const order=await dialog.evaluate(el=>['.modal-actions','.aps-create-board-or','.aps-create-board-import'].map(s=>el.querySelector(s).getBoundingClientRect().top));
   assert.ok(order[0]<order[1]&&order[1]<order[2],'create, then or, then import');
   const dbox=await dialog.boundingBox();assert.ok(dbox.width<=Math.min(width,620)+1,'the dialog fits');
   await shot('create-board');await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});

   // 6–8. Updates: the word toolbar, files as links, the tools row stays put, the Files tab.
   await rows.nth(2).locator('.board-item-open').click();const drawer=page.locator('.board-updates-drawer');
   await drawer.locator('.bu-composer textarea, .bu-composer [contenteditable]').first().click();
   const toolbar=drawer.locator('.bu-rich-toolbar');await toolbar.waitFor();
   for(const name of ['Text style','Bold','Italic','Underline','Strikethrough','Text color','Font size','Numbered list','Bulleted list'])await toolbar.getByRole('button',{name,exact:true}).waitFor();
   const footer=drawer.locator('.bu-composer-footer').first(),clip=footer.locator('button').nth(1),before=await clip.boundingBox();
   await drawer.getByLabel('Choose update attachments').setInputFiles([{name:'Sample File.sql',mimeType:'application/sql',buffer:Buffer.from('select 1;')},{name:'clip.mp4',mimeType:'video/mp4',buffer:Buffer.alloc(64)},{name:'dot.png',mimeType:'image/png',buffer:png}]);
   const links=drawer.locator('.bu-attached-links a');await links.first().waitFor();
   assert.deepEqual(await links.allInnerTexts(),['Sample File.sql','clip.mp4','dot.png'],'attached files are links until posted');
   assert.match(await links.first().getAttribute('href'),/^blob:/);
   const after=await clip.boundingBox();assert.equal(Math.round(after.y-before.y)>=0,true);
   assert.ok(Math.abs((await footer.boundingBox()).y+((await footer.boundingBox()).height)/2-(after.y+after.height/2))<12,'the paperclip stays in the tools row');
   await shot('composer');

   await drawer.getByRole('button',{name:'Files',exact:true}).click();
   await drawer.getByRole('searchbox',{name:'Search files'}).waitFor();
   await drawer.locator('.bu-file-bar').getByRole('button',{name:'Add file',exact:true}).waitFor();
   await drawer.getByRole('button',{name:'More ways to add a file'}).waitFor();
   await drawer.getByRole('button',{name:'Grid view',exact:true}).waitFor();
   await drawer.getByRole('button',{name:'Download all as ZIP'}).waitFor();
   const empty=drawer.locator('.bu-files-empty');
   assert.match(await empty.innerText(),/Drag & drop or add files here[\s\S]*Upload, comment and review all files in this item to easily collaborate in context/);
   await empty.getByRole('button',{name:'Add file',exact:true}).waitFor();
   assert.equal(await drawer.getByRole('button',{name:'Refresh files'}).count(),0);
   await shot('files');
   assert.deepEqual(app.errors,[]);
   console.log('ok',width,theme);
  }finally{await app.close();}
 }

 // 3. The month and year pickers show one arrow each.
 const app=await openBoardApp(browser,{width:1440,theme:'light'});
 try{
  const {page}=app;await page.locator('tr[data-bulk-row]').first().waitFor({timeout:30000});
  // The fixture's date column; the month and year selects are enhanced as in production.
  await page.locator('[data-action="inline-cell-start"][data-column-key="col:'+app.id(11)+'"]').first().click();
  const pick=page.locator('.mb144-select:has(.aps-select-trigger)');await pick.first().waitFor();
  assert.equal(await pick.count(),2);
  for(const n of [0,1])assert.equal(await pick.nth(n).locator('.mb144-icon').evaluate(el=>getComputedStyle(el).display),'none');
  assert.deepEqual(app.errors,[]);console.log('ok date arrows');
 }finally{await app.close();}
}finally{await browser.close();}
