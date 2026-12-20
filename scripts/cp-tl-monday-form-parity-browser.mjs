import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve, sep} from 'node:path';
import {chromium} from 'playwright';
import {initialTradeLinkDraftView, parseTradeLinkDraftForm} from '../frontend/tradelink-draft-workspace.js';
import {TRADELINK_BOARD_ID} from '../frontend/tradelink-board-items.js';
import {renderTradeLinkApplication} from '../frontend/tradelink-application.js';

const workspaceId='00000000-0000-4000-8000-000000000001';
const detail={board:{id:TRADELINK_BOARD_ID,workspace_id:workspaceId,name:'TradeLink',
 status:'active',description:'[APSYNTRA:MODULE:tradelink:v1]'},groups:[],items:[],columns:[]};
const types=['esi','packing','delivery','payment','quotation','po'];
const css=await readFile('frontend/apsyntra-styles.bundle.css','utf8');
const origin='http://tradelink-form-fixture.test';
const frontend=resolve('frontend');
const browser=await chromium.launch({
 headless:true,...(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}:{}),
});
let cases=0;

try{
 for(const theme of ['light','dark'])for(const width of [390,872,1440]){
  const page=await browser.newPage({viewport:{width,height:960}});
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   const file=resolve(frontend,'.'+url.pathname);
   if(url.origin!==origin||!file.startsWith(frontend+sep)||!file.endsWith('.js')){
    await route.abort();return;
   }
   await route.fulfill({contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:await readFile(file)});
  });
  for(const type of types){
   const markup=renderTradeLinkApplication({detail,workspaceId,section:'drafts',
    draftView:initialTradeLinkDraftView(type),canManage:true});
   await page.setContent('<!doctype html><html data-aps-monday-theme="'+theme+
    '"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+
    css+'</style></head><body><div id="app">'+markup+'</div></body></html>');
   await page.evaluate(async origin=>{
    const {updateTradeLinkLineRowTotals,updateTradeLinkPaymentInstrumentFields}=
     await import(origin+'/tradelink-draft-workspace.js');
    document.querySelector('[data-tradelink-draft-form]').addEventListener('change',e=>{
     updateTradeLinkPaymentInstrumentFields(e.currentTarget);
     updateTradeLinkLineRowTotals(e.currentTarget);
    });
   },origin);
   const form=page.locator('[data-tradelink-draft-form]');
   for(const field of ['customerAddress','customerEmail','customerPhone','customerTin','paymentTerms']){
    assert.equal(await form.locator('[name='+field+']').isVisible(),true,type+': '+field);
   }
   if(type==='payment'){
    const mode=form.locator('[name=paymentForm]');
    const cash=form.locator('[name=cashAmount]');
    const cheque=form.locator('[name=chequeAmount]');
    const rate=form.locator('[name=exchangeRate]');
    assert.equal(await mode.inputValue(),'cash');
    assert.equal(await cash.isVisible(),true);assert.equal(await cheque.isVisible(),false);
    await cash.fill('150');await mode.selectOption('cheque');
    assert.equal(await cash.isVisible(),false);assert.equal(await cheque.isVisible(),true);
    await cheque.fill('420');await form.locator('[name=bankName]').fill('Fixture bank');
    await form.locator('[name=chequeNumber]').fill('0001');
    await form.locator('[name=currency]').selectOption('USD');
    assert.equal(await rate.isVisible(),true);
    await rate.fill('56.5');
    const values=await form.evaluate(e=>Object.fromEntries(new FormData(e)));
    const draft=parseTradeLinkDraftForm(new Map(Object.entries({...values,customerName:'Fixture client',
     paymentParticulars:'Fixture purpose',receivedBy:'msenagan@watchdogautomation.com.ph',
     verifiedBy:'asenagan@watchdogautomation.com.ph'})));
    assert.equal(draft.paymentForm,'cheque');
    assert.equal(draft.chequeAmount,420);
    assert.equal(draft.exchangeRate,56.5);
    assert.equal('cashAmount' in draft,false);
    await mode.selectOption('cash');assert.equal(await cash.inputValue(),'150');
   }
   if(type==='delivery'){
    const serial=form.locator('[name=lineSerialNumber]');
    const price=form.locator('[name=lineUnitPrice]');
    const toggle=form.locator('[name=drIncludePricing]');
    assert.equal(await serial.isVisible(),true);assert.equal(await price.isVisible(),false);
    await serial.fill('0012');await toggle.check();
    assert.equal(await serial.isVisible(),false);assert.equal(await price.isVisible(),true);
    await toggle.uncheck();assert.equal(await serial.inputValue(),'0012');
   }
   if(type==='po'){
    assert.equal(await form.locator('[name=validity]').isVisible(),true);
    assert.equal(await form.locator('[name=deliveryCommitment]').isVisible(),true);
    assert.equal(await form.locator('[name=targetDeliveryDate]').isVisible(),true);
   }
   cases++;
  }
  await page.close();
 }
 console.log('PASS: '+cases+' native-form fixtures across six modules, three viewports and both themes; no writes.');
}finally{
 await browser.close();
}
