/** Actual Fund Tracker form and actions in the CRM modal shell, using disposable receipts. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {renderFRTLiquidationForm} from '../frontend/frt-liquidation-ui.js';

const snapshot={requestedAmount:'300.00',spentAmount:'0.00',remainingAmount:'300.00',
 submissionCount:0,reconciliationState:'NOT_SUBMITTED',detailVersion:1,items:[],attachments:[]};
for(const [state,label] of [
 ['NOT_SUBMITTED','Not submitted'],['BALANCED','Balanced'],['UNLIQUIDATED','Unliquidated'],
 ['OVERAGE_RECORDED','Overage recorded'],['future_internal_code','Status unavailable']
]){
 assert.ok(renderFRTLiquidationForm({...snapshot,reconciliationState:state})
  .includes('Reconciliation</span><strong>'+label+'</strong>'));
}
const files=new Map();
const html=`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head>
<body><div id="app"></div><div class="modal-backdrop" role="presentation"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
<div class="modal-head"><h2 id="modal-title">Submit fund liquidation</h2><button type="button" class="modal-close" data-dismiss aria-label="Close dialog">×</button></div>
<form id="modal-form">${renderFRTLiquidationForm(snapshot)}<div class="modal-actions"><button class="secondary" type="button" data-dismiss>Cancel</button>
<button class="primary" type="submit">Submit liquidation</button></div></form></section></div>
<script type="module">
import {enhanceFRTLiquidationForm,collectFRTLiquidationForm} from '/frontend/frt-liquidation-ui.js';
const view=document.querySelector('.modal-backdrop');
enhanceFRTLiquidationForm(view);
view.querySelector('form').addEventListener('submit',event=>{
 event.preventDefault();
 window.fixtureSubmission=collectFRTLiquidationForm(view);
});
view.addEventListener('click',event=>{if(event.target.closest('[data-dismiss]'))view.remove()});
window.fixtureReady=true;
</script></body></html>`;
const server=createServer((req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/fixture')return res.writeHead(200,{'Content-Type':'text/html'}).end(html);
 if(!/^\/(frontend|scripts\/fixtures)\/[a-z0-9._/-]+\.(js|css|html|woff2)$/i.test(path)||path.includes('..'))return res.writeHead(404).end();
 try{
  if(!files.has(path))files.set(path,readFileSync('.'+path));
  const mime=path.endsWith('.css')?'text/css':path.endsWith('.html')?'text/html':path.endsWith('.woff2')?'font/woff2':'text/javascript';
  res.writeHead(200,{'Content-Type':mime}).end(files.get(path));
 }catch{res.writeHead(404).end();}
});
const options={executablePath:process.env.CHROME_BIN,headless:true};
let browser;
try{
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 browser=await chromium.launch(options);
 const origin='http://127.0.0.1:'+server.address().port;
 const page=await browser.newPage({hasTouch:true});
 page.setDefaultTimeout(5000);
 const cases=[];
 for(const theme of ['light','dark'])for(const [width,height] of [[320,560],[390,620],[834,850],[1440,900]]){
  await page.setViewportSize({width,height});
  await page.goto(origin+'/fixture');
  await page.waitForFunction(()=>window.fixtureReady);
  await page.evaluate(theme=>{document.documentElement.dataset.apsMondayTheme=theme},theme);
  const dialog=page.getByRole('dialog');
  const actions=dialog.locator('.modal-actions');
  const body=dialog.locator('.frt-liquidation-workspace');
  const status=body.locator('.frt-liquidation-summary > div').filter({hasText:'Reconciliation'}).locator('strong');
  assert.equal(await status.innerText(),'Not submitted');
  assert.equal(await status.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  const remove=body.locator('[data-frt-receipt-remove]').first();
  const before={width,height,theme,footer:await actions.boundingBox(),removeVisible:await remove.isVisible(),
   ...await dialog.evaluate(el=>({dialog:el.getBoundingClientRect().toJSON(),documentWidth:document.documentElement.scrollWidth}))};
  cases.push(before);
  assert.equal(before.removeVisible,false);
  assert.ok(before.footer.y>=0&&before.footer.y+before.footer.height<=height);
  assert.ok(before.dialog.left>=-1&&before.dialog.right<=width+1&&before.documentWidth<=width+1);
  const buttons=await actions.getByRole('button').all();
  const [cancel,submit]=await Promise.all(buttons.map(button=>button.boundingBox()));
  assert.equal(cancel.y,submit.y,'Cancel and Submit stay aligned');
  for(const action of buttons){
   assert.equal(await action.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  }
  assert.ok(cancel.height>=(width<=720?44:40)&&submit.height>=(width<=720?44:40));
  if(process.env.FRT_SCREENSHOT_DIR&&width===320){
   await page.screenshot({path:process.env.FRT_SCREENSHOT_DIR+'/liquidation-'+theme+'.png'});
  }
  const add=body.getByRole('button',{name:'Add another expense'});
  await add.tap();
  const statements=body.getByRole('textbox',{name:'Expense description'});
  assert.equal(await statements.count(),2);
  assert.equal(await statements.nth(1).evaluate(el=>el===document.activeElement),true);
  await statements.first().fill('Disposable receipt');
  await statements.nth(1).fill('Discard this receipt');
  const removeSecond=body.getByRole('button',{name:'Remove receipt'}).nth(1);
  await removeSecond.focus();
  await removeSecond.press('Enter');
  assert.equal(await statements.count(),1);
  assert.equal(await statements.first().inputValue(),'Disposable receipt');
  assert.equal(await add.evaluate(el=>el===document.activeElement),true);
  const footerAfter=await actions.boundingBox();
  assert.ok(Math.abs(footerAfter.y-before.footer.y)<1,'Footer stays pinned while editing');
  await body.locator('input[type="date"]').fill('2026-12-01');
  await body.getByRole('textbox',{name:'Amount spent'}).fill('125.50');
  await body.getByRole('textbox',{name:'Notes for this submission (optional)'}).fill('Test fixture only');
  await actions.getByRole('button',{name:'Submit liquidation'}).press('Enter');
  const result=await page.evaluate(()=>window.fixtureSubmission);
  assert.equal(result.items[0].amount,'125.50');
  assert.equal(result.notes,'Test fixture only');
  assert.equal(result.items.length,1);
  await actions.getByRole('button',{name:'Cancel',exact:true}).tap();
  await dialog.waitFor({state:'hidden'});
 }
 console.log(JSON.stringify(cases,null,2));
}finally{await browser?.close();server.close();}
