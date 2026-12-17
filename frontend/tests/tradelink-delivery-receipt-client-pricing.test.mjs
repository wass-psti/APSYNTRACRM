import test from 'node:test';
import assert from 'node:assert/strict';
import {initialTradeLinkDraftView,renderTradeLinkDraftWorkspace,parseTradeLinkDraftForm,tradeLinkExactLineCents,renderTradeLinkDraftLineItem} from '../tradelink-draft-workspace.js';
import {captureRecoveryFields} from '../tradelink/draft-recovery-state.js';
import {renderTradeLinkSavedDocumentOutput} from '../tradelink-saved-document-output.js';
import {TRADELINK_BOARD_ID} from '../tradelink-board-items.js';
const ws='00000000-0000-4000-8000-000000000001',id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',boardItem='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const detail={board:{id:TRADELINK_BOARD_ID,workspace_id:ws,name:'TradeLink',status:'active',description:'[APSYNTRA:MODULE:tradelink:v1]'},items:[],groups:[],columns:[]};
const values={documentType:'delivery',documentNumber:'DR-QA-001',customerName:'QA Recipient',referenceNumber:'SO-QA-1',customerAddress:'12 Test Street',customerEmail:'client@example.test',customerPhone:'09171234567',customerTin:'001-234-567-000',dueDate:'2026-12-30',paymentTerms:'30 Days Net',lineDescription:'Delivered equipment',lineQuantity:'3',lineUnit:'pcs',lineSerialNumber:'SN-001',checkedBy:'dsenagan@watchdogautomation.com.ph',deliveredBy:'rogang@watchdogautomation.com.ph'};
const form=extra=>{const data={...values,...extra};return {get:key=>data[key]??null,getAll:key=>Array.isArray(data[key])?data[key]:data[key]===undefined?[]:[data[key]]};};
const parse=extra=>parseTradeLinkDraftForm(form(extra),{purpose:'save',lineId:()=> 'delivery-line-1'});
const record=content=>({id,board_id:TRADELINK_BOARD_ID,workspace_id:ws,board_item_id:boardItem,revision:1,workflow_state:'draft',document_type:'delivery',document_number:content.documentNumber,content,archived_at:null,created_at:'2026-12-17T00:00:00Z',updated_at:'2026-12-17T00:00:00Z'});
test('Delivery Receipt Client Information fields and payment terms render',()=>{
 const html=renderTradeLinkDraftWorkspace({detail,workspaceId:ws,view:initialTradeLinkDraftView('delivery'),canManage:true});
 for(const name of ['customerAddress','customerEmail','customerPhone','customerTin','dueDate','paymentTerms'])assert.ok(html.includes('name="'+name+'"'),name);
 for(const term of ['Due on Receipt','COD (Cash on Delivery)','15 Days PDC','30 Days PDC','50% DP-Balance upon completion','Advance payment prior to delivery','Installment plans','30 Days Net','45 Days Net','60 Days Net','90 Days Net'])assert.ok(html.includes(term),term);
});
test('Delivery Receipt client details persist without coercing phone and TIN',()=>{
 const draft=parse({});
 for(const key of ['customerAddress','customerEmail','customerPhone','customerTin','dueDate','paymentTerms'])assert.equal(draft[key],values[key]);
 assert.equal(draft.customerPhone,'09171234567');assert.equal(draft.customerTin,'001-234-567-000');assert.equal(draft.items[0].unitPrice,0);
});
test('Include Pricing ON persists unit price and OFF keeps the unpriced receipt shape',()=>{
 const priced=parse({drIncludePricing:'true',lineUnitPrice:'125.50'});
 assert.equal(priced.drIncludePricing,true);assert.equal(priced.items[0].unitPrice,125.5);
 const free=parse({drIncludePricing:'true',lineUnitPrice:'0.00'});assert.equal(free.items[0].unitPrice,0);
 const unpriced=parse({});assert.equal(unpriced.drIncludePricing,undefined);assert.equal(unpriced.items[0].unitPrice,0);
});
test('Delivery Receipt price controls and line totals remain mounted while pricing is off',()=>{
 const html=renderTradeLinkDraftLineItem({id:'line-1',description:'Equipment',quantity:'1',unitPrice:'0.00'},'delivery','PHP',0,false);
 assert.match(html,/name="lineUnitPrice"/);assert.match(html,/data-tradelink-line-total/);assert.match(html,/tl-ref-item-price" hidden/);
});
test('existing quotation pricing fields remain visible and required',()=>{
 const html=renderTradeLinkDraftLineItem({id:'quote-line',description:'Quoted service',quantity:'1',unitPrice:'125.50'},'quotation','PHP',0);
 assert.match(html,/tl-ref-item-price"><span/);assert.match(html,/data-tradelink-line-total/);assert.match(html,/name="lineUnitPrice"[^>]*required/);
});
test('Delivery Receipt line totals use exact cents arithmetic',()=>{
 assert.equal(tradeLinkExactLineCents('3','125.50'),37650n);
 assert.equal(tradeLinkExactLineCents('0.1','0.1'),1n);
 assert.equal(tradeLinkExactLineCents('1.005','1'),101n);
 assert.equal(tradeLinkExactLineCents('bad','2'),null);
});
test('saved Delivery Receipt PDF includes client details and pricing only when enabled',()=>{
 const priced=parse({drIncludePricing:'true',lineUnitPrice:'125.50'});
 const pricedHtml=renderTradeLinkSavedDocumentOutput(record(priced),ws,id);
 assert.ok(pricedHtml.includes('client@example.test'));assert.ok(pricedHtml.includes('30 Days Net'));assert.ok(pricedHtml.includes('Due date'));assert.ok(pricedHtml.includes('UNIT PRICE'));assert.ok(pricedHtml.includes('TOTAL'));
 const unpricedHtml=renderTradeLinkSavedDocumentOutput(record(parse({})),ws,id);
 assert.doesNotMatch(unpricedHtml,/UNIT PRICE/);
});
test('recovery preserves the Delivery Receipt pricing preference',()=>{
 const checked=new Map([['drIncludePricing','true']]);assert.equal(captureRecoveryFields(checked).drIncludePricing,'true');
});
