/** Isolated attachment picker and download list, no real Storage writes. */
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'vite';
import {chromium} from 'playwright';
const out=await mkdtemp(join(tmpdir(),'board-attachments-ui-')),origin='http://127.0.0.1:9791';
try{
 await build({configFile:false,define:{'process.env.NODE_ENV':JSON.stringify('production')},build:{outDir:out,emptyOutDir:true,lib:{entry:'frontend/tests/fixtures/board-update-attachments.tsx',formats:['es'],fileName:()=> 'attachments.js',cssFileName:'attachments'},minify:false}});
 const js=await readFile(join(out,'attachments.js')),css=await readFile(join(out,'attachments.css'));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined});
 try{
  for(const width of [1440,390])for(const theme of ['light','dark']){
   const page=await browser.newPage({viewport:{width,height:700}}),errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   await page.route(origin+'/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/attachments.js')return route.fulfill({contentType:'text/javascript',body:js});
    if(path==='/attachments.css')return route.fulfill({contentType:'text/css',body:css});
    return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/attachments.css"><div id="app"></div><script type="module" src="/attachments.js"></script>'});
   });
   await page.goto(origin);
   await page.evaluate(theme=>document.documentElement.dataset.apsMondayTheme=theme,theme);
   const picker=page.getByLabel('Choose update attachments');
   await picker.setInputFiles([{name:'proof.pdf',mimeType:'application/pdf',buffer:Buffer.from('first')},{name:'photo.png',mimeType:'image/png',buffer:Buffer.from('second')}]);
   await page.getByRole('button',{name:'Remove proof.pdf'}).waitFor();
   assert.equal(await page.getByRole('list',{name:'Selected attachments'}).getByRole('listitem').count(),2);
   assert.equal((await page.getByRole('button',{name:'Remove proof.pdf'}).boundingBox()).height,width===390?44:36);
   await page.getByRole('button',{name:'Remove proof.pdf'}).click();
   assert.equal(await page.getByRole('list',{name:'Selected attachments'}).getByRole('listitem').count(),1);
   await page.getByRole('button',{name:'Download Signed proof.pdf'}).click();
   await page.waitForFunction(()=>document.querySelector('#downloads').textContent==='1');
   await page.getByRole('button',{name:'Fail downloads'}).click();
   await page.getByRole('button',{name:'Download Signed proof.pdf'}).click();
   await page.getByText(/could not be downloaded and verified/).waitFor();
   assert.equal(await page.locator('#downloads').innerText(),'1');assert.deepEqual(errors,[]);
   console.log('BOARD_ATTACHMENT_UI_PASS '+JSON.stringify({width,theme,select:true,remove:true,download:true,failureFeedback:true}));
   await page.close();
  }
 }finally{await browser.close();}
}finally{await rm(out,{recursive:true,force:true});}
