/** Responsive actual React detail and inline receipt editor; no financial production calls. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
const requestId='33333333-3333-4333-8333-333333333333';
const result={status:'PASS',role:'REQUESTOR',companyCode:'WASS',requests:[{requestId,title:'Disposable fund',voucher:'DV-QA'}],attachmentCounts:{}};
const executedAt='2026-12-26T00:00:00Z',deadlineAt='2026-12-29T00:00:00Z';
const detailResult={status:'PASS',detail:{voucher:'DV-QA',title:'Disposable fund',dateNeeded:'2026-12-25',status:'DONE',
 liquidationStatus:'NOT_SUBMITTED',financeApproved:true,financeApprovedAt:'2026-12-25T00:00:00Z',liquidationSettled:false,
 transferConfirmed:false,transferConfirmedAt:null,gmApprovalRequired:false,closed:false,workflow:[]},
 bankRelease:{recorded:true,source:'STAFF_RECORDED_BANK_EVIDENCE',executedAt,deadlineAt,confirmationDetails:'Fixture transfer',liquidationSettled:false,submissionCount:1,reconciliationState:'UNLIQUIDATED'},
 presentation:{requestor:'Signed Requestor',fundSource:'Operating Fund',categories:['Office supplies']},
 collaboration:{actor:{},comments:[],audit:{hasMore:false,requests:[{requestId,voucher:'DV-QA',title:'Disposable fund'}],events:[{id:'1',requestId,userId:'44444444-4444-4444-8444-444444444444',userName:'Signed Finance',action:'FINANCE_APPROVED',createdAt:executedAt,details:{}}]}}};
const snapshot={eligible:true,requestedAmount:'300.00',spentAmount:'100.00',remainingAmount:'200.00',submissionCount:1,reconciliationState:'UNLIQUIDATED',detailVersion:1,items:[],attachments:[{id:'saved-file',name:'saved-receipt.pdf',available:true}],submissions:[{id:'prior',totalSpent:'100.00',cumulativeSpentAmount:'100.00',remainingAmount:'200.00',notes:'Prior signed note',attachments:[{name:'prior-receipt.pdf',size:12}],submittedAt:executedAt,items:[{description:'Earlier receipt',amount:'100.00'}]}]};
const html=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css"></head><body><main id="app"></main>
<script type="module">
import {mountFundTrackerReactDetail,mountFundTrackerReactInlineLiquidation} from '/frontend/apps/FundTracker/react-ui/generated/fund-tracker-react-dashboard.js';
import {createFRTInlineLiquidationSession} from '/frontend/frt-inline-liquidation.js';
import {startInputExperience} from '/frontend/input-experience.js';
const app=document.querySelector('#app');
startInputExperience(app);
mountFundTrackerReactDetail(app,{result:${JSON.stringify(result)},detailResult:${JSON.stringify(detailResult)},selectedRequestId:${JSON.stringify(requestId)}});
window.writes=[];window.downloads=[];let session,mounted,host;
const open=()=>{
 host=app.querySelector('[data-frt-inline-liquidation-host]');host.hidden=false;
 app.querySelector('[data-action="frt-liquidation-open"]').hidden=true;
 session=createFRTInlineLiquidationSession({snapshot:${JSON.stringify(snapshot)},isCurrent:()=>true,
 submit:async fields=>{const data={items:fields.items,notes:fields.notes,files:await Promise.all(fields.files.map(async file=>({name:file.name,bytes:[...new Uint8Array(await file.arrayBuffer())]})))};window.writes.push(data);return {verified:true};},download:async id=>{window.downloads.push(id);},onCancel:close,onSuccess:close});
 mounted=mountFundTrackerReactInlineLiquidation(host,{session});
};
const close=()=>{session.dispose();mounted.dispose();host.hidden=true;app.querySelector('[data-action="frt-liquidation-open"]').hidden=false;};
app.addEventListener('click',event=>{if(event.target.closest('[data-action="frt-liquidation-open"]'))open();});
window.remount=()=>{mounted.dispose();const next=host.cloneNode(false);host.replaceWith(next);host=next;mounted=mountFundTrackerReactInlineLiquidation(host,{session});};
window.ready=true;
</script></body></html>`;
const server=createServer((req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 if(url.pathname==='/')return res.writeHead(200,{'Content-Type':'text/html'}).end(html);
 if(!/^\/frontend\/[a-z0-9._/-]+\.(js|css)$/i.test(url.pathname)||url.pathname.includes('..'))return res.writeHead(404).end();
 try{res.writeHead(200,{'Content-Type':url.pathname.endsWith('.css')?'text/css':'text/javascript'}).end(readFileSync('.'+url.pathname));}catch{res.writeHead(404).end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const browser=await chromium.launch({headless:true,...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),args:['--no-sandbox']});
let layouts=0;
try{
 for(const theme of ['light','dark'])for(const [width,height] of [[320,620],[390,844],[1440,900]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<500});
  try{
   await page.goto('http://127.0.0.1:'+server.address().port);
   await page.waitForFunction(()=>window.ready);
   await page.evaluate(theme=>{document.documentElement.dataset.apsMondayTheme=theme},theme);
   const detail=page.getByRole('dialog',{name:'Fund Request Details'});
   const open=detail.getByRole('button',{name:'Submit Liquidation',exact:true});
   await open.click();
   const editor=detail.locator('[data-frt-inline-liquidation-form]');
   await editor.waitFor();
   assert.equal(await page.getByRole('dialog').count(),1);
   assert.equal(await editor.getByRole('button',{name:'Submit Liquidation',exact:true}).isEnabled(),false);
   assert.equal(await editor.getByText('Prior signed note',{exact:true}).count(),1);
   assert.equal(await editor.getByText('prior-receipt.pdf',{exact:false}).count(),1);
   assert.equal(await detail.getByText('Actor: Signed Finance',{exact:true}).count(),1);
   // Real activation must survive the blank required textarea's blur. The
   // shared enhancer owns its error message and native validation; no mock
   // focus events, keyboard activation or forced click.
   const description=editor.locator('[name="receipt_0_description"]');
   const feedback=description.locator('xpath=following-sibling::*[1]');
   await feedback.waitFor({state:'attached'});
   assert.deepEqual(await feedback.evaluate(node=>({hidden:node.hidden,height:node.getBoundingClientRect().height})),{hidden:true,height:0},'Untouched feedback must not occupy space');
   await description.focus();
   const slots=await description.evaluate(node=>{
    const feedback=node.nextElementSibling;
    return {focused:document.activeElement===node,invalid:!node.validity.valid,hidden:feedback.hidden,
      reserved:feedback.getBoundingClientRect().height,visibility:getComputedStyle(feedback).visibility};
   });
   assert.equal(slots.focused&&slots.invalid&&slots.hidden,true);
   assert.equal(slots.visibility,'hidden');
   assert.ok(Math.abs(slots.reserved-(width<=720?34:29))<=1,JSON.stringify({width,slots}));
   const saved=editor.locator('.frt-inline-files li').filter({hasText:'saved-receipt.pdf'});
   const download=saved.getByRole('button',{name:'Download',exact:true});
   await download.evaluate(node=>{
    window.receiptClicks=[];
    const capture=e=>{
     const rect=node.getBoundingClientRect();
     window.receiptClicks.push({type:e.type,trusted:e.isTrusted,same:e.target?.closest?.('button')===node,y:rect.y});
    };
    window.receiptClickCleanup=()=>['pointerdown','pointerup','click'].forEach(type=>document.removeEventListener(type,capture,true));
    ['pointerdown','pointerup','click'].forEach(type=>document.addEventListener(type,capture,true));
   });
   if(width<500)await download.tap();else await download.click();
   const activation=await page.evaluate(()=>{window.receiptClickCleanup();return {clicks:window.receiptClicks,downloads:window.downloads};});
   assert.deepEqual(activation.downloads,['saved-file'],'First genuine receipt activation was lost');
   const press=activation.clicks.find(event=>event.type==='pointerdown'),click=activation.clicks.find(event=>event.type==='click');
   assert.ok(press?.trusted&&press.same&&click?.trusted&&click.same&&Math.abs(press.y-click.y)<=1,JSON.stringify({width,activation}));
   await feedback.getByText('This field is required.',{exact:true}).waitFor({state:'visible'});
   assert.equal(await description.getAttribute('aria-invalid'),'true');
   assert.ok((await description.getAttribute('aria-describedby'))?.split(/\s+/).includes(await feedback.getAttribute('id')));
   const fill=async(index,amount)=>{
    for(const [key,value] of Object.entries({description:'Receipt '+index,receiptDate:'2026-12-30',requestedAmount:'100.00',amount,vendor:'Fixture Vendor',orInvoiceNo:'OR-'+index,vendorAddress:'Fixture Address',vendorTin:'TIN-'+index}))
     await editor.locator('[name="receipt_'+index+'_'+key+'"]').fill(value);
   };
   await fill(0,'45.25');
   await editor.getByRole('button',{name:'Add Another Expense'}).click();
   await fill(1,'54.75');
   await editor.locator('[data-frt-liquidation-files]').setInputFiles({name:'receipt.pdf',mimeType:'application/pdf',buffer:Buffer.from([37,80,68,70])});
   await editor.locator('[name="frtLiquidationNotes"]').fill('Exact draft');
   await page.evaluate(()=>window.remount());
   assert.equal(await editor.locator('[name="receipt_1_amount"]').inputValue(),'54.75');
   assert.equal(await editor.getByText('receipt.pdf',{exact:true}).count(),1);
   assert.match(await editor.locator('.frt-inline-liquidation-metrics').innerText(),/₱100.00/);
   assert.match(await editor.locator('.frt-inline-expense-variance').first().innerText(),/To Return/);
   await editor.getByRole('button',{name:'Remove expense 2'}).click();
   assert.equal(await editor.locator('.frt-inline-expense').count(),1);
   assert.equal(await editor.locator('[name="receipt_0_amount"]').inputValue(),'45.25');
   const bounds=await detail.evaluate(el=>{const box=el.getBoundingClientRect(),host=el.querySelector('[data-frt-inline-liquidation-form]'),body=el.querySelector('.frt-reference-detail-body');return {left:box.left,right:box.right,top:box.top,bottom:box.bottom,bodyOverflow:body.scrollWidth-body.clientWidth,editorOverflow:host.scrollWidth-host.clientWidth,docOverflow:document.documentElement.scrollWidth-innerWidth};});
   assert.ok(bounds.left>=-1&&bounds.right<=width+1&&bounds.top>=-1&&bounds.bottom<=height+1&&bounds.bodyOverflow<=1&&bounds.editorOverflow<=1&&bounds.docOverflow<=1,JSON.stringify({theme,width,bounds}));
   await editor.getByRole('button',{name:'Submit Liquidation',exact:true}).click();
   await editor.waitFor({state:'detached'});
   const writes=await page.evaluate(()=>window.writes);
   assert.equal(writes.length,1);assert.equal(writes[0].items[0].amount,'45.25');assert.equal(writes[0].items[0].receiptDate,'2026-12-30');
   assert.deepEqual(writes[0].files,[{name:'receipt.pdf',bytes:[37,80,68,70]}]);
   await open.click();await editor.waitFor();await editor.getByRole('button',{name:'Cancel',exact:true}).click();
   await editor.waitFor({state:'detached'});assert.equal(await page.evaluate(()=>window.writes.length),1);
   layouts++;
  }finally{await page.close();}
 }
 console.log('CP_FRT_INLINE_LIQUIDATION_BROWSER_PASS:',layouts,'desktop/mobile light/dark layouts, exact draft bytes, single detail dialog, one submission and zero cancel writes');
}finally{await browser.close();server.close();}
