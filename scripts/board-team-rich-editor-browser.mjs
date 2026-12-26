/** Real Tiptap composer and React preview in an isolated browser fixture. */
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'vite';
import {chromium} from 'playwright';
const out=await mkdtemp(join(tmpdir(),'board-rich-editor-'));
const origin='http://127.0.0.1:9790';
try{
 await build({configFile:false,define:{'process.env.NODE_ENV':JSON.stringify('production')},build:{outDir:out,emptyOutDir:true,lib:{entry:'frontend/tests/fixtures/board-update-rich-editor.tsx',formats:['es'],fileName:()=> 'editor.js',cssFileName:'editor'},minify:false}});
 const bundle=await readFile(join(out,'editor.js'));
 const stylesheet=await readFile(join(out,'editor.css'));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined});
 try{
  for(const width of [1440,390])for(const theme of ['light','dark']){
   const page=await browser.newPage({viewport:{width,height:780}}),errors=[];
   page.on('pageerror',error=>{errors.push(error.message);console.error('Browser error:',error.message);});
   await page.route(origin+'/**',async route=>{
    if(new URL(route.request().url()).pathname==='/editor.js')return route.fulfill({contentType:'text/javascript',body:bundle});
    if(new URL(route.request().url()).pathname==='/editor.css')return route.fulfill({contentType:'text/css',body:stylesheet});
    return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/editor.css"><div id="app"></div><script type="module" src="/editor.js"></script>'});
   });
   await page.goto(origin);
   await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   const editor=page.getByRole('textbox',{name:'Write a formatted update'});
   await editor.fill('Literal <script> content');
   await editor.press('Control+a');
   await page.getByRole('button',{name:'Bold',exact:true}).click();
   await page.locator('#preview strong').getByText('Literal <script> content',{exact:true}).waitFor();
   assert.equal(await page.locator('#preview script').count(),0);
   const button=await page.getByRole('button',{name:'Bold',exact:true}).boundingBox();
   assert.equal(button.height,width===390?40:32);
   await page.getByRole('combobox',{name:'Text color'}).selectOption('blue');
   await page.locator('#preview [data-bu-color=blue]').waitFor();
   const color=await page.locator('#preview [data-bu-color=blue]').evaluate(el=>getComputedStyle(el).color);
   assert.equal(color,theme==='dark'?'rgb(139, 175, 255)':'rgb(50, 107, 201)');
   await page.getByRole('combobox',{name:'Text highlight'}).selectOption('#ffcb00');
   await page.locator('#preview [data-bu-highlight="#ffcb00"]').waitFor();
   assert.equal(await page.locator('#preview [data-bu-highlight="#ffcb00"]').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 203, 0)');
   await page.getByRole('combobox',{name:'Text highlight'}).selectOption('');
   await page.waitForFunction(()=>!document.querySelector('#preview [data-bu-highlight]'));
   const draft=JSON.parse(await page.locator('#draft').innerText());
   assert.equal(draft.plainText,'Literal <script> content');
   await editor.press('End');
   await editor.press('Enter');
   await page.getByRole('button',{name:'Checklist',exact:true}).click();
   await editor.pressSequentially('Inspect attachment');
   await page.locator('#preview').getByText('Inspect attachment',{exact:true}).waitFor();
   assert.equal(await page.locator('#preview input[type=checkbox]').count(),1);
   assert.equal(await page.locator('#feedback').innerText(),'');
   // M10A: typed size/direction, root emoji, and rectangular editable tables.
   await page.reload();await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   await editor.fill('Composer parity');
   await editor.press('Control+a');
   await page.getByRole('combobox',{name:'Font size'}).selectOption('24');
   await page.locator('#preview [data-bu-size="24"]').waitFor();
   assert.equal(await page.locator('#preview [data-bu-size="24"]').evaluate(el=>getComputedStyle(el).fontSize),'24px');
   await page.getByRole('combobox',{name:'Text direction'}).selectOption('rtl');
   await page.locator('#preview p[dir=rtl]').waitFor();
   assert.equal(await page.locator('#preview p[dir=rtl]').evaluate(el=>getComputedStyle(el).direction),'rtl');
   await editor.press('Control+End');
   await page.getByRole('button',{name:'Emoji',exact:true}).click();
   await page.getByRole('dialog',{name:'Update emojis',exact:true}).getByRole('button',{name:'party popper',exact:true}).click();
   await page.waitForFunction(()=>JSON.parse(document.querySelector('#draft').textContent).plainText==='Composer parity🎉');
   await editor.press('Control+End');await editor.press('Enter');
   await page.getByRole('button',{name:'Table',exact:true}).click();
   await page.getByRole('combobox',{name:'Table rows'}).selectOption('2');
   await page.getByRole('combobox',{name:'Table columns'}).selectOption('3');
   await page.getByRole('button',{name:'Insert table',exact:true}).click();
   const inserted=editor.locator('table');await inserted.waitFor();
   assert.equal(await inserted.locator('tr').count(),2);
   assert.equal(await inserted.locator('tr').first().locator('th').count(),3);
   const firstCell=inserted.locator('th').first();
   await firstCell.click();await editor.pressSequentially('Header');
   await page.locator('#preview th').getByText('Header',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Add table row'}).click();
   assert.equal(await inserted.locator('tr').count(),3);
   await page.getByRole('button',{name:'Add table column'}).click();
   assert.equal(await inserted.locator('tr').first().locator('th,td').count(),4);
   await page.getByRole('button',{name:'Remove table column'}).click();
   assert.equal(await inserted.locator('tr').first().locator('th,td').count(),3);
   assert.equal(await page.locator('#preview table tr').count(),3);
   assert.equal(await page.locator('#feedback').innerText(),'');
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   console.log('BOARD_COMPOSER_PARITY_BROWSER_PASS '+JSON.stringify({width,theme,emoji:true,fontSize:true,direction:true,table:true,editable:true}));
   // Fresh plain paragraph: insert at caret, resize with real pointer input,
   // keep image identity during movement and render the resulting layout.
   await page.reload();await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   await editor.fill('BeforeAfter');
   const cursor=await editor.evaluate(el=>{const text=el.querySelector('p').firstChild,range=document.createRange();range.setStart(text,6);range.collapse(true);const rect=range.getBoundingClientRect();return {x:rect.x,y:rect.y+rect.height/2};});
   await page.mouse.click(cursor.x,cursor.y);
   await page.waitForFunction(()=>window.getSelection()?.anchorOffset===6);
   const imageBytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aM9sAAAAASUVORK5CYII=','base64');
   await page.getByLabel('Choose inline images').setInputFiles({name:'inline-proof.png',mimeType:'image/png',buffer:imageBytes});
   const image=editor.locator('.bu-inline-image-editor');await image.locator('img').waitFor();
   const readDraft=async()=>JSON.parse(await page.locator('#draft').innerText());
   let layout=await readDraft();assert.equal(layout.plainText,'Before[Image]After');
   const key=layout.document.content[0].content.find(n=>n.type==='attachmentImage').attrs.fileKey;
   await page.getByRole('button',{name:'Shrink inline image'}).click();
   assert.equal(await image.evaluate(el=>el.style.width),'65%');
   const handle=image.getByRole('button',{name:'Drag to resize inline image'}),box=await handle.boundingBox();
   await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();
   await page.mouse.move(box.x+box.width/2+30,box.y+box.height/2,{steps:4});await page.mouse.up();
   layout=await readDraft();const resized=layout.document.content[0].content.find(n=>n.type==='attachmentImage').attrs.width;
   assert.ok(resized>65&&resized<=100);
   await page.getByRole('button',{name:'Move image earlier'}).click();
   await page.waitForFunction(()=>JSON.parse(document.querySelector('#draft').textContent).plainText==='Befor[Image]eAfter');
   layout=await readDraft();
   assert.equal(layout.document.content[0].content.find(n=>n.type==='attachmentImage').attrs.fileKey,key);
   await page.getByRole('button',{name:'Move image later'}).click();
   await page.waitForFunction(()=>JSON.parse(document.querySelector('#draft').textContent).plainText==='Before[Image]After');
   if(width===1440){
    const grip=editor.locator('[data-drag-handle]');await grip.scrollIntoViewIfNeeded();const source=await grip.boundingBox();
    const target=await editor.evaluate(el=>{const p=el.querySelector('p'),text=p.lastChild,range=document.createRange();range.setStart(text,text.textContent.length);range.collapse(true);const r=range.getBoundingClientRect();return {x:r.x,y:r.y+r.height/2};});
    await page.mouse.move(source.x+source.width/2,source.y+source.height/2);await page.mouse.down();await editor.locator('.is-moving').waitFor({timeout:5000});
    await page.mouse.move(target.x,target.y,{steps:12});await page.mouse.move(target.x,target.y,{steps:2});await page.mouse.up();
    await page.waitForFunction(()=>JSON.parse(document.querySelector('#draft').textContent).plainText==='BeforeAfter[Image]',{},{timeout:7000}).catch(async error=>{console.log('Drag debug',source,target,await readDraft());throw error;});
    assert.equal((await readDraft()).document.content[0].content.find(n=>n.type==='attachmentImage').attrs.fileKey,key);
   }
   await page.locator('#preview .bu-inline-image').scrollIntoViewIfNeeded();
   await page.locator('#preview img[alt="inline-proof.png"]').waitFor();
   assert.equal(await page.locator('#feedback').innerText(),'');
   assert.deepEqual(errors,[]);
   console.log('BOARD_INLINE_IMAGE_EDITOR_BROWSER_PASS '+JSON.stringify({width,theme,caret:true,pointerResize:true,reposition:true,pointerDrag:width===1440,identity:true}));
   console.log('BOARD_RICH_EDITOR_BROWSER_PASS '+JSON.stringify({width,theme,formatted:true,escapedText:true,checklist:true}));
   await page.close();
  }
 }finally{await browser.close();}
}finally{await rm(out,{recursive:true,force:true});}
