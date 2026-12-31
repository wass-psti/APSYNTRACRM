import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {chromium} from 'playwright';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const fixture='/frontend/tests/fixtures/board-file-comments/index.html';
const cacheDir=await mkdtemp(join(tmpdir(),'board-file-comment-vite-'));
const server=await createServer({configFile:false,cacheDir,optimizeDeps:{entries:[fixture.slice(1)]},server:{host:'127.0.0.1',port:9794,strictPort:true}});
let browser;
try{await server.listen();browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined,args:['--no-sandbox']});
 for(const width of [1440,768,390,320])for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:800}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:9794'+fixture);await page.evaluate(t=>document.documentElement.dataset.apsMondayTheme=t,theme);
  const modal=page.getByRole('dialog',{name:'File preview'});await modal.getByText('No comments yet on this asset.').waitFor();
  const c=()=>page.evaluate(()=>window.qaFileCounters());assert.deepEqual(await c(),{reads:1,writes:0,count:0});
  await modal.getByRole('button',{name:'Comment',exact:true}).click();const img=modal.getByRole('img',{name:'qa.png'});const rect=await img.boundingBox();assert.ok(rect&&rect.width>1&&rect.height>1);
  await img.click({position:{x:rect.width*.76,y:rect.height*.28}});await modal.getByRole('textbox',{name:'Write image annotation'}).fill('QA annotation');await modal.getByRole('button',{name:'Update',exact:true}).click();
  await modal.getByRole('button',{name:'Retry same change'}).waitFor();assert.equal(await modal.getByRole('textbox',{name:'Write image annotation'}).inputValue(),'QA annotation');await modal.getByRole('button',{name:'Retry same change'}).click();
  const pin=modal.getByRole('button',{name:'Annotation 1',exact:true});await pin.waitFor();assert.deepEqual(await c(),{reads:1,writes:2,count:1});
  assert.match(await pin.getAttribute('style'),/left: 7[56]/);await pin.click();let thread=modal.locator('.bu-file-thread').first();assert.match(await thread.getAttribute('class'),/is-active/);
  await thread.getByRole('button',{name:'Reply',exact:true}).click();await thread.getByRole('textbox',{name:'Write a file reply'}).fill('QA reply');await thread.getByRole('button',{name:'Reply',exact:true}).last().click();await thread.getByText('QA reply',{exact:true}).waitFor();
  await thread.getByRole('button',{name:'Like',exact:true}).first().click();await thread.getByRole('button',{name:'1',exact:true}).waitFor();
  await thread.getByRole('button',{name:'Resolve',exact:true}).click();await thread.getByRole('button',{name:'Resolved',exact:true}).waitFor();assert.match(await pin.getAttribute('class'),/is-resolved/);
  await thread.getByRole('button',{name:'Resolved',exact:true}).click();await thread.getByRole('button',{name:'Resolve',exact:true}).waitFor();
  await modal.getByRole('button',{name:'Hide annotations'}).click();assert.equal(await pin.count(),0);await modal.getByRole('button',{name:'Show annotations'}).click();await pin.waitFor();
  await modal.getByRole('textbox',{name:'Write a file comment'}).fill('General file comment');await modal.getByRole('button',{name:'Update',exact:true}).click();await modal.getByText('General file comment',{exact:true}).waitFor();
  await modal.getByRole('button',{name:'Close preview'}).click();await page.getByRole('button',{name:'Reopen file'}).click();await modal.getByText('QA reply',{exact:true}).waitFor();assert.equal((await c()).reads,2);assert.equal((await c()).count,3);
  assert.ok(await page.evaluate(()=>{const m=document.querySelector('.bu-file-annotation-modal');const r=m.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1}));assert.deepEqual(errors,[]);await page.close();console.log('BOARD_FILE_COMMENTS_BROWSER_PASS',width,theme);
 }
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:800}});await page.goto('http://127.0.0.1:9794'+fixture+'?rich=1');await page.evaluate(t=>document.documentElement.dataset.apsMondayTheme=t,theme);
  const modal=page.getByRole('dialog',{name:'File preview'});await modal.getByText('No comments yet on this asset.').waitFor();await modal.getByRole('button',{name:'Comment',exact:true}).click();await modal.getByRole('button',{name:'Format file comment'}).click();
  const editor=modal.getByRole('textbox',{name:'Write a formatted update'});await editor.waitFor();await editor.pressSequentially('Rich QA text');await editor.press('Control+a');await modal.getByRole('button',{name:'Bold',exact:true}).click();
  await modal.getByLabel('Choose file comment attachments').setInputFiles({name:'synthetic.txt',mimeType:'text/plain',buffer:Buffer.from('QA only')});await modal.getByRole('button',{name:'Mention',exact:true}).click();await modal.locator('.bu-mention-picker').getByRole('button',{name:'@Synthetic reviewer',exact:true}).click();
  await modal.getByRole('button',{name:'Update',exact:true}).click();const card=modal.locator('.bu-file-thread');await card.locator('.bu-rich-content strong').filter({hasText:'Rich QA text'}).waitFor();await card.getByLabel('Mentioned people').getByText('@Synthetic reviewer',{exact:true}).waitFor();await card.getByRole('button',{name:'Download synthetic.txt'}).waitFor();assert.deepEqual(await page.evaluate(()=>window.qaFileCounters()),{reads:1,writes:1,count:1});
  await modal.getByRole('button',{name:'Close preview'}).click();await page.getByRole('button',{name:'Reopen file'}).click();await modal.locator('.bu-rich-content strong').filter({hasText:'Rich QA text'}).waitFor();assert.deepEqual(await page.evaluate(()=>window.qaFileCounters()),{reads:2,writes:1,count:1});await page.close();console.log('BOARD_FILE_RICH_COMMENTS_BROWSER_PASS',width,theme);
 }
 // Crowded threads used to shrink to 2px on mobile because the list was a
 // shrinking flex child. Verify actual hit targets and downloaded fixture bytes.
 for(const width of [320,390,1440])for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:780}});await page.goto('http://127.0.0.1:9794'+fixture+'?rich=1&crowded=1');await page.evaluate(t=>document.documentElement.dataset.apsMondayTheme=t,theme);
  const modal=page.getByRole('dialog',{name:'File preview'}),button=modal.getByRole('button',{name:'Download crowded-7.txt',exact:true});await button.waitFor();
  const layout=await modal.evaluate(root=>{const sidebar=root.querySelector('.bu-file-comment-sidebar');return {scrollable:sidebar.scrollHeight>sidebar.clientHeight,clipped:[...root.querySelectorAll('.bu-file-thread')].filter(card=>card.scrollHeight>card.clientHeight+1).length};});assert.deepEqual(layout,{scrollable:true,clipped:0});
  const [download]=await Promise.all([page.waitForEvent('download'),button.click()]);assert.deepEqual(await readFile(await download.path()),Buffer.from('QA only'));await page.close();console.log('BOARD_FILE_CROWDED_DOWNLOAD_PASS',width,theme);
 }
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:800}});await page.goto('http://127.0.0.1:9794'+fixture+'?rich=1&video=1');await page.evaluate(t=>document.documentElement.dataset.apsMondayTheme=t,theme);
  const modal=page.getByRole('dialog',{name:'File preview'}),video=modal.locator('video'),seek=modal.getByRole('slider',{name:'Seek video'});
  await modal.getByRole('button',{name:'Comment',exact:true}).waitFor();
  await seek.fill('4000');await page.waitForFunction(()=>Math.abs(document.querySelector('video').currentTime-4)<.1);
  await modal.getByRole('button',{name:'Comment',exact:true}).click();await modal.getByRole('textbox',{name:'Write video annotation'}).fill('Timed QA comment');
  await modal.getByRole('button',{name:'Update',exact:true}).click();const chip=modal.getByRole('button',{name:'Seek to 00:04'});await chip.waitFor();
  assert.deepEqual(await page.evaluate(()=>window.qaFileCounters()),{reads:1,writes:1,count:1});
  await seek.fill('0');await page.waitForFunction(()=>document.querySelector('video').currentTime<.1);assert.equal(await modal.getByRole('button',{name:'Annotation 1',exact:true}).count(),0);
  await chip.click();await page.waitForFunction(()=>Math.abs(document.querySelector('video').currentTime-4)<.1);await modal.getByRole('button',{name:'Annotation 1',exact:true}).waitFor();
  await modal.getByRole('button',{name:'Close preview'}).click();await page.getByRole('button',{name:'Reopen file'}).click();await chip.waitFor();await modal.getByRole('button',{name:'Annotation 1 at 00:04'}).click();
  await page.waitForFunction(()=>Math.abs(document.querySelector('video').currentTime-4)<.1);assert.equal(await video.count(),1);assert.deepEqual(await page.evaluate(()=>window.qaFileCounters()),{reads:2,writes:1,count:1});await page.close();console.log('BOARD_FILE_VIDEO_BROWSER_PASS',width,theme);
 }
 for(const width of [1440,390])for(const theme of ['light','dark']){
  const page=await browser.newPage({viewport:{width,height:800}});await page.goto('http://127.0.0.1:9794'+fixture+'?rich=1&pdf=1');await page.evaluate(t=>document.documentElement.dataset.apsMondayTheme=t,theme);
  const modal=page.getByRole('dialog',{name:'File preview'});await modal.locator('canvas[data-rendered-page="1"]').waitFor();
  await modal.getByRole('button',{name:'Next PDF page'}).click();const canvas=modal.locator('canvas[data-rendered-page="2"]');await canvas.waitFor();
  await modal.getByRole('button',{name:'Comment',exact:true}).click();const rect=await canvas.boundingBox();assert.ok(rect&&rect.width>10&&rect.height>10);
  await canvas.click({position:{x:rect.width*.26,y:Math.min(rect.height*.25,80)}});
  await modal.getByRole('textbox',{name:'Write PDF annotation'}).fill('PDF page two QA');
  await modal.getByRole('button',{name:'Update',exact:true}).click();const chip=modal.getByRole('button',{name:'Go to PDF page 2'});await chip.waitFor();
  const pin=modal.getByRole('button',{name:'Annotation 1',exact:true});await pin.waitFor();assert.deepEqual(await page.evaluate(()=>window.qaFileCounters()),{reads:1,writes:1,count:1});
  const point=await pin.getAttribute('style');assert.match(point,/left: 2[56]/);
  await modal.getByRole('button',{name:'Zoom in PDF'}).click();await pin.waitFor();assert.equal(await pin.getAttribute('style'),point);
  await modal.getByRole('button',{name:'Previous PDF page'}).click();await modal.locator('canvas[data-rendered-page="1"]').waitFor();assert.equal(await pin.count(),0);
  await chip.click();await canvas.waitFor();await pin.waitFor();
  await modal.getByRole('button',{name:'Close preview'}).click();await page.getByRole('button',{name:'Reopen file'}).click();await chip.waitFor();await chip.click();await canvas.waitFor();await pin.waitFor();
  assert.deepEqual(await page.evaluate(()=>window.qaFileCounters()),{reads:2,writes:1,count:1});await page.close();console.log('BOARD_FILE_PDF_BROWSER_PASS',width,theme);
 }
 const viewer=await browser.newPage({viewport:{width:390,height:800}});await viewer.goto('http://127.0.0.1:9794'+fixture+'?viewer=1');await viewer.getByText('No comments yet on this asset.').waitFor();assert.equal(await viewer.getByRole('textbox',{name:'Write a file comment'}).count(),0);assert.equal(await viewer.getByRole('button',{name:'Comment',exact:true}).isEnabled(),false);await viewer.close();console.log('BOARD_FILE_COMMENTS_VIEWER_PASS');
}finally{await browser?.close();await server.close();await rm(cacheDir,{recursive:true,force:true});}
