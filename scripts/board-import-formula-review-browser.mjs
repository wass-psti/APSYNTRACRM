/** Real browser exercising the staged wizard; no backend or production writes. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
const base=resolve(import.meta.dirname,'..');
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/fixture'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/frontend/board-import.css"></head><body><main id="app">Disposable Formula wizard</main></body></html>');}
 if(!/^\/frontend\/[\w/.-]+\.(?:js|css)$/.test(path))return res.writeHead(404).end();
 const file=resolve(base,'.'+path);
 if(!file.startsWith(resolve(base,'frontend')+'/'))return res.writeHead(403).end();
 res.setHeader('Content-Type',extname(file)==='.js'?'text/javascript':'text/css');
 try{res.end(await readFile(file));}catch{res.writeHead(404).end();}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
let browser;
try{
 browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{})});
 const origin='http://127.0.0.1:'+server.address().port;
 for(const [width,enabled] of [[1440,true],[390,true],[1440,false]]){
  const page=await browser.newPage({viewport:{width,height:850}});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  await page.goto(origin+'/fixture');
  await page.evaluate(async enabled=>{
   const {openSpreadsheetBoardWizard}=await import('/frontend/board/import/spreadsheet-board-ui.js');
   const actor='10000000-0000-4000-8000-000000000001',workspace='10000000-0000-4000-8000-000000000002';
   window.rpcCalls=0;
   const auth={userId:actor,getVerifiedUser:async()=>({id:actor})};
   const api={context:async()=>({user_id:actor,workspace_id:workspace,profile:{status:'active'}}),rpc:async()=>{window.rpcCalls++;throw Error('No backend calls allowed in review fixture');}};
   await openSpreadsheetBoardWizard({api,auth,workspaceId:workspace,workspaceLabel:'Synthetic fixture',onComplete:()=>{throw Error('Unexpected completion');},stagedFormulaReview:enabled});
  },enabled);
  await page.locator('[data-spreadsheet-file]').setInputFiles({name:'formula.csv',mimeType:'text/csv',buffer:Buffer.from('Name,Qty,Total\nOne,21,999\nTwo,10,888')});
  const next=page.getByRole('button',{name:'Next',exact:true});
  await next.click();await next.click();
  const total=page.getByLabel('Type for Total');
  await total.waitFor();
  if(enabled){
   await page.getByLabel('Type for Qty').selectOption('number');
   await total.selectOption('formula');
   await page.getByLabel('Formula for Total').fill('{Qty}*2');
   await next.click();
   await page.getByRole('alert').waitFor();
   assert.match(await page.getByRole('alert').innerText(),/confirm/i);
   await page.getByLabel('Formula for Total').fill('{Missing}*2');
   await page.getByLabel('Use these native expressions instead of saved spreadsheet results').check();
   await next.click();
   await page.getByRole('alert').waitFor();
   assert.match(await page.getByRole('alert').innerText(),/column|reference/i);
   await page.getByLabel('Formula for Total').fill('{Qty}*2');
   assert.equal(await page.getByLabel('Use these native expressions instead of saved spreadsheet results').isChecked(),false);
   await page.getByLabel('Use these native expressions instead of saved spreadsheet results').check();
   await next.click();
   await page.getByText('Total — Formula: {Qty}*2',{exact:true}).waitFor();
   assert.equal(await page.getByRole('button',{name:'Create Board'}).isDisabled(),true);
  }else{
   assert.equal(await total.locator('option[value="formula"]').count(),0);
  }
  assert.equal(await page.evaluate(()=>window.rpcCalls),0);
  assert.deepEqual(errors,[]);
  console.log('PASS '+width+'px staged Formula='+enabled+'; zero backend calls');
  await page.close();
 }
}finally{await browser?.close();await new Promise(ok=>server.close(ok));}
