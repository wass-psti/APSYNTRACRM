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
   const draft=JSON.parse(await page.locator('#draft').innerText());
   assert.equal(draft.plainText,'Literal <script> content');
   await editor.press('End');
   await editor.press('Enter');
   await page.getByRole('button',{name:'Checklist',exact:true}).click();
   await editor.pressSequentially('Inspect attachment');
   await page.locator('#preview').getByText('Inspect attachment',{exact:true}).waitFor();
   assert.equal(await page.locator('#preview input[type=checkbox]').count(),1);
   assert.equal(await page.locator('#feedback').innerText(),'');
   assert.deepEqual(errors,[]);
   console.log('BOARD_RICH_EDITOR_BROWSER_PASS '+JSON.stringify({width,theme,formatted:true,escapedText:true,checklist:true}));
   await page.close();
  }
 }finally{await browser.close();}
}finally{await rm(out,{recursive:true,force:true});}
