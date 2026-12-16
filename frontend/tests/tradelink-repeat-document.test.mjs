import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TRADELINK_BOARD_ID} from '../tradelink-board-items.js';
import {
 initialTradeLinkDraftView,renderTradeLinkDocumentRepository,
 prepareTradeLinkRepeatDraft,tradeLinkCanRepeatDocument
} from '../tradelink-draft-workspace.js';

const workspace='00000000-0000-4000-8000-000000000001';
const documentId='11111111-1111-4111-8111-111111111111';
const boardItemId='22222222-2222-4222-8222-222222222222';
const detail={board:{id:TRADELINK_BOARD_ID,workspace_id:workspace,
 name:'TradeLink',status:'active',description:'[APSYNTRA:MODULE:tradelink:v1]'},
 groups:[],items:[],columns:[]};
const record=(overrides={})=>({
 id:documentId,board_item_id:boardItemId,document_type:'quotation',
 document_number:'Q-202612160001',workflow_state:'approved',revision:3,
 archived_at:null,
 content:{
  documentType:'quotation',documentNumber:'Q-202612160001',
  vendorId:'wao',templateId:'wao-official-v1',
  date:'2026-11-20',dueDate:'2026-12-20',
  customerName:'Example Customer',customerContact:'Procurement',
  customerAddress:'Cebu City',customerEmail:'buyer@example.test',
  customerPhone:'09171234567',referenceNumber:'RFQ-100',
  currency:'PHP',vatType:'VATABLE',discountType:'percentage',
  discountValue:5,exchangeRate:1,terms:'Original commercial terms',
  paymentTerms:'Net 30',validity:'30 days',
  deliveryCommitment:'Within 14 days',quoteStatus:'Accepted',
  verifiedBy:'Old Reviewer',verifiedByEmail:'old-reviewer@example.test',
  approvedBy:'Old Approver',approvedByEmail:'old-approver@example.test',
  checkedBy:'Old QC',deliveredBy:'Old Logistics',
  receivedBy:'Old Receiver',attachments:[{id:'must-not-copy'}],
  approval_policy:'old-policy',
  items:[
   {id:'source-line-1',kind:'item',description:'Industrial valve',
    quantity:4,unitPrice:250,unit:'pcs'},
   {id:'source-line-2',kind:'note',description:'Deliver with certificate'}
  ]
 },
 ...overrides
});

test('Repeat This Document copies business content into a clean new draft',()=>{
 let next=0;
 const source=record();
 const prepared=prepareTradeLinkRepeatDraft(source,{
  today:'2026-12-16',lineId:()=> 'new-line-'+(++next)
 });
 assert.equal(prepared.documentType,'quotation');
 assert.equal(prepared.formValues.documentNumber,'');
 assert.equal(prepared.formValues.date,'2026-12-16');
 assert.equal(prepared.formValues.documentStatus,'for-approval');
 assert.equal(prepared.formValues.customerName,'Example Customer');
 assert.equal(prepared.formValues.customerEmail,'buyer@example.test');
 assert.equal(prepared.formValues.vendorId,'wao');
 assert.equal(prepared.formValues.templateId,'wao-official-v1');
 assert.equal(prepared.formValues.terms,'Original commercial terms');
 assert.equal(prepared.formValues.paymentTerms,'Net 30');
 assert.equal(prepared.formValues.discountValue,5);
 assert.equal(prepared.formValues.quoteStatus,'Working on it');
 for(const key of ['verifiedBy','verifiedByEmail','approvedBy','approvedByEmail',
  'checkedBy','deliveredBy','receivedBy'])assert.equal(prepared.formValues[key],'');
 assert.equal(Object.hasOwn(prepared.formValues,'attachments'),false);
 assert.equal(Object.hasOwn(prepared.formValues,'approval_policy'),false);
 assert.equal(prepared.lineDrafts.length,2);
 assert.notEqual(prepared.lineDrafts[0].id,'source-line-1');
 assert.notEqual(prepared.lineDrafts[1].id,'source-line-2');
 assert.deepEqual(prepared.lineDrafts.map(line=>line.description),
  ['Industrial valve','Deliver with certificate']);
 assert.equal(prepared.lineDrafts[0].quantity,'4');
 assert.equal(prepared.lineDrafts[0].unitPrice,'250');
 assert.equal(prepared.lineDrafts[0].unit,'pcs');
 assert.equal(prepared.lineDrafts[1].kind,'note');
 assert.equal(prepared.lineDrafts[1].quantity,'');
 assert.match(prepared.message,/Q-202612160001/);
 assert.match(prepared.message,/attachments/);
 assert.equal(source.content.documentNumber,'Q-202612160001');
 assert.equal(source.content.quoteStatus,'Accepted');
 assert.equal(source.content.items[0].id,'source-line-1');
});

test('all six submitted TradeLink document types can seed a new draft',()=>{
 const types=['esi','quotation','packing','delivery','payment','po'];
 for(const type of types){
  const row={documentId,boardItemId,documentNumber:'DOC-001',
   documentType:type,workflowState:'submitted'};
  assert.equal(tradeLinkCanRepeatDocument(row),true,type);
  const source=record({document_type:type,document_number:'DOC-001',content:{
   documentType:type,documentNumber:'DOC-001',
   items:[{id:'old',kind:'item',description:'Test item',
    quantity:2,unitPrice:50,unit:'pc',serialNumber:'SN-1'}]
  }});
  const repeated=prepareTradeLinkRepeatDraft(source,{
   today:'2026-12-16',lineId:()=> 'new-'+type
  });
  assert.equal(repeated.formValues.documentType,type);
  assert.equal(repeated.formValues.documentNumber,'');
  assert.notEqual(repeated.lineDrafts[0].id,'old');
 }
});


test('Payment AR and supplier PO repeats clear reused instrument and PO identifiers',()=>{
 const payment=record({document_type:'payment',document_number:'PAY-001',content:{
  documentType:'payment',documentNumber:'PAY-001',
  customerName:'Customer',paymentParticulars:'Deposit',
  cashAmount:100,chequeAmount:200,bankName:'Example Bank',
  chequeNumber:'CHK-OLD',receivedBy:'Old Receiver',verifiedBy:'Old Verifier'
 }});
 const repeatedPayment=prepareTradeLinkRepeatDraft(payment,{
  today:'2026-12-16',lineId:()=> 'payment-line'
 });
 assert.equal(repeatedPayment.formValues.cashAmount,100);
 assert.equal(repeatedPayment.formValues.chequeAmount,200);
 assert.equal(repeatedPayment.formValues.bankName,'Example Bank');
 assert.equal(repeatedPayment.formValues.chequeNumber,'');
 assert.equal(repeatedPayment.formValues.receivedBy,'');
 assert.equal(repeatedPayment.formValues.verifiedBy,'');
 const purchaseOrder=record({document_type:'po',document_number:'PO-001',content:{
  documentType:'po',documentNumber:'PO-001',customerName:'Supplier',
  poNumber:'SUPPLIER-PO-OLD',targetDeliveryDate:'2026-12-30',
  paymentTerms:'Net 30',verifiedBy:'Old Reviewer',approvedBy:'Old Approver'
 }});
 const repeatedPo=prepareTradeLinkRepeatDraft(purchaseOrder,{
  today:'2026-12-16',lineId:()=> 'po-line'
 });
 assert.equal(repeatedPo.formValues.poNumber,'');
 assert.equal(repeatedPo.formValues.targetDeliveryDate,'2026-12-30');
 assert.equal(repeatedPo.formValues.paymentTerms,'Net 30');
 assert.equal(repeatedPo.formValues.verifiedBy,'');
 assert.equal(repeatedPo.formValues.approvedBy,'');
});

test('only submitted lifecycle records are repeatable',()=>{
 const base={documentId,boardItemId,documentNumber:'DOC-001',documentType:'esi'};
 assert.equal(tradeLinkCanRepeatDocument({...base,workflowState:'draft'}),false,'draft');
 for(const state of ['for-approval','revision-required','submitted','under-review','approved','rejected','completed',
  'cancelled','under-negotiation','expired','on-hold','won','lost','delivered','closed']){
  assert.equal(tradeLinkCanRepeatDocument({...base,workflowState:state}),true,state);
 }
 assert.equal(tradeLinkCanRepeatDocument({...base,workflowState:'approved',archived:true}),true);
});

test('invalid source records and malformed repeat dates are rejected',()=>{
 assert.throws(()=>prepareTradeLinkRepeatDraft(record({
  content:{documentType:'esi',documentNumber:'MISMATCH'}
 })),/verified submitted/);
 assert.throws(()=>prepareTradeLinkRepeatDraft(record(),{today:'not-a-date'}),/valid new document date/);
 assert.throws(()=>prepareTradeLinkRepeatDraft(record({
  content:{documentType:'quotation',documentNumber:'Q-202612160001',items:[null]}
 }),{today:'2026-12-16'}),/invalid line item/);
});

test('All Documents exposes the repeat action only for eligible rows and existing create capability',()=>{
 const row={documentId,boardItemId,documentNumber:'Q-202612160001',
  documentType:'quotation',revision:3,workflowState:'approved',
  archived:false,hidden:false,createdByActor:true,
  createdAt:'2026-12-01T00:00:00Z',updatedAt:'2026-12-02T00:00:00Z',
  clientName:'Example Customer',createdByName:'Document Creator'};
 const view={...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',
  sharedVisibility:true,rows:[row]};
 const html=renderTradeLinkDocumentRepository({
  detail,workspaceId:workspace,view,canManage:true,canCreate:true
 });
 assert.match(html,/data-action="tradelink-document-repeat"/);
 assert.match(html,/Repeat This Document/);
 const draftHtml=renderTradeLinkDocumentRepository({
  detail,workspaceId:workspace,
  view:{...view,rows:[{...row,workflowState:'draft'}]},
  canManage:true,canCreate:true
 });
 assert.doesNotMatch(draftHtml,/data-action="tradelink-document-repeat"/);
 const noCreateHtml=renderTradeLinkDocumentRepository({
  detail,workspaceId:workspace,view,canManage:false,canCreate:false
 });
 assert.doesNotMatch(noCreateHtml,/data-action="tradelink-document-repeat"/);
});

test('application delegates the repeat action and the React host uses a Lucide icon',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const presentation=readFileSync(new URL('../apps/TradeLink/ui/TradeLinkPresentation.tsx',import.meta.url),'utf8');
 assert.match(app,/case 'tradelink-document-repeat'/);
 assert.ok(app.includes("import {TL03_DOMAIN_READS_ENABLED,TL03_DOMAIN_WRITES_ENABLED,"));
 assert.ok(app.includes("!TL03_DOMAIN_WRITES_ENABLED"));
 const native=readFileSync(new URL('../tradelink-native.js',import.meta.url),'utf8');
 const domain=readFileSync(new URL('../tradelink-domain-client.js',import.meta.url),'utf8');
 const index=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
 assert.ok(native.includes("export * from './tradelink-domain-client.js"));
 assert.ok(domain.includes("export const TL03_DOMAIN_WRITES_ENABLED="));
 assert.ok(index.includes("frontend/app.js?v=")&&index.includes("cp-tl-repeat-document-binding-01a"));
 assert.ok(app.includes("prepareTradeLinkRepeatDraft(record)"));
 assert.match(app,/record\.revision!==listed\.revision/);
 assert.match(app,/record\.board_item_id!==listed\.boardItemId/);
 assert.match(app,/pendingTradeLinkRepeat/);
 assert.match(presentation,/"tradelink-document-repeat": "file-plus"/);
});
