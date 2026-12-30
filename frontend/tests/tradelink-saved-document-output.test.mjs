import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TRADELINK_BOARD_ID} from '../tradelink-board-items.js';
import {renderTradeLinkSavedDocumentOutput} from '../tradelink-saved-document-output.js';
import {TRADELINK_MAX_DESCRIPTION_CHARS} from '../tradelink/limits.js';
import {renderTradeLinkDocumentRepository,initialTradeLinkDraftView}
 from '../tradelink-draft-workspace.js';
import {tradeLinkCompanyTemplateSnapshot,TRADELINK_DEFAULT_TERMS} from '../tradelink-official-templates.js';

const workspace='00000000-0000-4000-8000-000000000001';
const id='17fb2227-a0b0-4ff0-9e58-105640d719a7';
const item='8dea0a2f-e8f2-4a16-aacd-fe370bfd7f10';
const stamp='2026-11-08T09:35:00.098765+00:00';
const line={id:'line-1',kind:'item',description:'Filter assembly',quantity:2,
 unit:'pieces',unitPrice:300.5,serialNumber:'A-2026-001'};
const base={
 id,workspace_id:workspace,board_id:TRADELINK_BOARD_ID,board_item_id:item,
 revision:5,workflow_state:'draft',updated_at:stamp,created_at:stamp,
 created_by:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',created_by_name:'Original TradeLink Creator',
 archived_at:null,document_type:'quotation',document_number:'Q-QA-20261108-01',
 content:{documentType:'quotation',documentNumber:'Q-QA-20261108-01',
  customerName:'Synthetic buyer',customerContact:'Jordan Reyes',customerAddress:'Cebu City',
  currency:'PHP',vatType:'12',discountType:'fixed',discountValue:10,
  validity:'30 days',deliveryCommitment:'14 days',paymentTerms:'Net 30',
  items:[line],remarks:'Signed record print snapshot',terms:TRADELINK_DEFAULT_TERMS.quotation}
};
const docs={
 quotation:base.content,
 esi:{...base.content,documentType:'esi',documentNumber:'ESI-001',
  customerTin:'TIN-100',approvedBy:'Approver',verifiedBy:'Verifier'},
 po:{...base.content,documentType:'po',documentNumber:'PO-001',
  poNumber:'PO-SRC-001',targetDeliveryDate:'2026-12-01',approvedBy:'Approver'},
 packing:{documentType:'packing',documentNumber:'PK-001',
  customerName:'Consignee',referenceNumber:'SO-001',items:[line],terms:TRADELINK_DEFAULT_TERMS.packing},
 delivery:{documentType:'delivery',documentNumber:'DR-001',
  customerName:'Recipient',referenceNumber:'SO-001',
  checkedBy:'qc@example.test',deliveredBy:'logistics@example.test',
  receivedBy:'Recipient',items:[line],terms:TRADELINK_DEFAULT_TERMS.delivery},
 payment:{documentType:'payment',documentNumber:'AR-001',
  customerName:'Payor',paymentParticulars:'Invoice settlement',
  currency:'PHP',cashAmount:50,chequeAmount:150,
  bankName:'Bank',chequeNumber:'CH-001',receivedBy:'cashier@example.test',
  terms:TRADELINK_DEFAULT_TERMS.payment}
};
const record=(type,content=docs[type])=>({...base,document_type:type,
 document_number:content.documentNumber,content});

test('all six saved TradeLink modules use the recovered official company template',()=>{
 const labels={esi:'ELECTRONIC SALES INVOICE',quotation:'QUOTATION',po:'PURCHASE ORDER TO SUPPLIERS',
  packing:'PACKING LIST',delivery:'DELIVERY RECEIPT',payment:'PAYMENT ACKNOWLEDGEMENT RECEIPT'};
 for(const [type,content] of Object.entries(docs)){
  const html=renderTradeLinkSavedDocumentOutput(record(type,content),workspace,id);
  assert.match(html,/data-tradelink-signed-output/);
  assert.match(html,/CREATED BY:/,type+' original creator field');
  assert.match(html,/Original TradeLink Creator/,type+' original creator name');
  assert.match(html,/data-tradelink-template-version="v1\.42\.0"/);
  assert.equal((html.match(/class="tl-official-footer"/g)||[]).length,1,type+' footer count');
  if(type==='quotation'){
   assert.match(html,/CLIENT:/);
   assert.doesNotMatch(html,/PROSPECTIVE CLIENT/);
   assert.match(html,/tl-quote-letterhead/);
   assert.match(html,/tl-quote-parties/);
   assert.match(html,/tl-quote-terms/);
  }
  assert.match(html,/Watchdog Automation Sales &amp; Services/);
  assert.match(html,type==='quotation'?/watchdog-sales-quotation\.png/:/watchdog-logo\.png/);
  assert.match(html,new RegExp(labels[type]));
  assert.match(html,new RegExp(content.documentNumber));
  assert.match(html,type==='quotation'?/Rev:<\/b> 5/:/>Rev\.<\/dt><dd>5<\/dd>/);
  assert.match(html,/NOT APPROVED/);
  if(content.customerContact){
   assert.match(html,/Contact Person/,type+' saved contact label');
   assert.ok(html.includes(content.customerContact),type+' saved contact');
  }else{
   assert.doesNotMatch(html,/Contact Person|Jordan Reyes/,type+' absent contact must not be invented');
  }
  assert.match(html,/Workflow assignments \/ recorded responsibility/);
  assert.doesNotMatch(html,/workspace_id|board_item_id|Authoritative document ID|Linked Board item ID/);
  assert.doesNotMatch(html,/onclick=|<script|<iframe|src="https?:\/\//i);
 }
});
test('creator identity is escaped and never inferred from the latest editor',()=>{
 const creator='<Original Creator> & Team';
 const row=record('delivery',{...docs.delivery});
 const html=renderTradeLinkSavedDocumentOutput({...row,created_by_name:creator},workspace,id);
 assert.match(html,/&lt;Original Creator&gt; &amp; Team/);
 assert.doesNotMatch(html,/<Original Creator>/);
});
test('commercial print totals use all saved lines, source VAT, discount and currency',()=>{
 const multi={...docs.quotation,items:[
  {...line,quantity:2,unitPrice:300.5},
  {...line,id:'line-2',description:'Second service',quantity:3,unitPrice:100}
 ]};
 const html=renderTradeLinkSavedDocumentOutput(record('quotation',multi),workspace,id);
 // 601+300=901 subtotal, 10 discount, 12% VAT of 891 = 106.92, total 997.92.
 assert.match(html,/₱901\.00/);
 assert.match(html,/₱-10\.00/);
 assert.match(html,/₱106\.92/);
 assert.match(html,/₱997\.92/);
 assert.match(html,/Second service/);
 assert.equal((html.match(/class="tl-official-items"/g)||[]).length,1);
 const foreign={...multi,currency:'USD',exchangeRate:58};
 const fx=renderTradeLinkSavedDocumentOutput(record('quotation',foreign),workspace,id);
 assert.match(fx,/997\.92 USD/);
 assert.match(fx,/₱57,879\.36/);
});

test('saved official output renders all 250 line items and rejects the 251st',()=>{
 const items=Array.from({length:250},(_,index)=>({...line,id:'line-'+(index+1),
  description:'Capacity item '+(index+1),quantity:1,unitPrice:1}));
 const content={...docs.quotation,items};
 const html=renderTradeLinkSavedDocumentOutput(record('quotation',content),workspace,id);
 assert.match(html,/data-tradelink-signed-output/);
 assert.match(html,/Capacity item 250/);
 assert.throws(()=>renderTradeLinkSavedDocumentOutput(record('quotation',{
  ...content,items:[...items,{...items[0],id:'line-251'}]
 }),workspace,id),/cannot be verified/);
});

test('incomplete Drafts and note-only rows remain truthful and render terms without fabricated values',()=>{
 const content={documentType:'packing',documentNumber:'PK-INCOMPLETE',
  items:[{id:'note-1',kind:'note'},{...line,kind:'item',description:'Packed cartons'}]};
 const html=renderTradeLinkSavedDocumentOutput(record('packing',content),workspace,id);
 assert.match(html,/PK-INCOMPLETE/);
 assert.match(html,/Packed cartons/);
 assert.match(html,/NOT APPROVED/);
 assert.match(html,/Packing List identifies the goods packaged for shipment/);
 assert.doesNotMatch(html,/undefined|null/);
});
test('Payment AR shows cash and cheque acknowledgement without tax invoice claims',()=>{
 const html=renderTradeLinkSavedDocumentOutput(record('payment'),workspace,id);
 assert.match(html,/Payment particulars/);
 assert.match(html,/Bank/);
 assert.match(html,/CH-001/);
 assert.match(html,/Cash amount/);
 assert.match(html,/Cheque amount/);
 assert.match(html,/Total recorded amount/);
 assert.match(html,/200\.00 PHP/);
 assert.match(html,/not a tax or BIR-related document/i);
 assert.doesNotMatch(html,/VAT amount|Commercial amounts/);
});
test('all three historical company profiles resolve to their own legal identity, logo and template',()=>{
 const cases=[
  ['watchdog-sales','Watchdog Automation Sales &amp; Services','watchdog-sales-quotation.png','#ff3d57'],
  ['watchdog-opc','Watchdog Automation OPC','watchdog-opc-quotation.png','#00d748'],
  ['plc-systems','PLC Systems Technik, Inc.','plc-systems-quotation.png','#009999']
 ];
 for(const [profile,name,logo,color] of cases){
  const content={...docs.quotation,vendorId:profile,
   templateId:tradeLinkCompanyTemplateSnapshot(profile).id};
  const html=renderTradeLinkSavedDocumentOutput(record('quotation',content),workspace,id);
  assert.match(html,new RegExp(name));
  assert.match(html,new RegExp(logo));
  assert.match(html,new RegExp('data-tradelink-company-profile="'+profile+'"'));
  assert.match(html,new RegExp('data-tradelink-template-id="'+tradeLinkCompanyTemplateSnapshot(profile).id+'"'));
  assert.match(html,new RegExp('tl-official-profile-'+profile));
  const css=readFileSync(new URL('../tradelink-application.css',import.meta.url),'utf8');
  assert.ok(css.includes(color),profile+' template accent');
  assert.match(html,/data-tradelink-legacy-company-default="false"/);
 }
});
test('legacy records without a company assignment use the historical v1.42 default, not a fabricated company',()=>{
 const html=renderTradeLinkSavedDocumentOutput(record('quotation',docs.quotation),workspace,id);
 assert.match(html,/data-tradelink-company-profile="watchdog-sales"/);
 assert.match(html,/data-tradelink-legacy-company-default="true"/);
});
test('unknown or mismatched legacy company/template identifiers cannot produce official output',()=>{
 assert.throws(()=>renderTradeLinkSavedDocumentOutput(record('quotation',{
  ...docs.quotation,vendorId:'unknown-entity',templateId:'unknown-template'}),workspace,id),
  /official profile/i);
 assert.throws(()=>renderTradeLinkSavedDocumentOutput(record('quotation',{
  ...docs.quotation,vendorId:'watchdog-sales',templateId:'watchdog-opc-reference-v1'}),workspace,id),
  /official profile/i);
});
test('saved terms snapshot overrides defaults and is safely escaped',()=>{
 const content={...docs.quotation,terms:'CUSTOM TERMS\n1. Special condition\nNo external <script>alert(1)</script>'};
 const html=renderTradeLinkSavedDocumentOutput(record('quotation',content),workspace,id);
 assert.match(html,/CUSTOM TERMS/);
 assert.match(html,/Special condition/);
 assert.match(html,/No external &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
 assert.doesNotMatch(html,/<script>/);
});
test('saved printable content and attributes escape customer text',()=>{
 const content={...docs.quotation,
  customerName:'<script>alert(1)</script> & "Acme"',
  remarks:'Close </article><script>alert("x")</script>',
  items:[{...line,description:'"><img src=x onerror=alert(1)>'}]
 };
 const html=renderTradeLinkSavedDocumentOutput(record('quotation',content),workspace,id);
 assert.match(html,/&lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; &quot;Acme&quot;/);
 assert.match(html,/&lt;\/article&gt;&lt;script&gt;/);
 assert.match(html,/&lt;img src=x onerror=alert\(1\)&gt;/);
 assert.doesNotMatch(html,/<script>|<img[^>]*onerror=/);
});
test('no verified print for mismatched, stale, cross-workspace or malformed signed rows',()=>{
 const broken=[
  {...base,workspace_id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'},
  {...base,board_id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'},
  {...base,board_item_id:'broken'},
  {...base,revision:0},
  {...base,updated_at:'bad'},
  {...base,content:{...base.content,documentNumber:'OTHER'}},
  {...base,content:{...base.content,documentType:'esi'}},
  {...base,content:{...base.content,items:[{...line,quantity:NaN}]}},
  {...base,content:{...base.content,items:Array.from({length:251},()=>line)}},
  {...base,content:{...base.content,customerName:null}},
  null
 ];
 for(const candidate of broken)
  assert.throws(()=>renderTradeLinkSavedDocumentOutput(candidate,workspace,id),/Invalid|mismatch|cannot be verified/i);
 assert.throws(()=>renderTradeLinkSavedDocumentOutput(base,workspace,'invalid'),/Invalid/);
});
test('only signed Approved workflow state displays the APPROVED mark and exact revision',()=>{
 const approved={...base,workflow_state:'approved'};
 const html=renderTradeLinkSavedDocumentOutput(approved,workspace,id);
 const approvalStampStart=html.indexOf('<div class="tl-official-approval-stamp is-approved">');
 const approvalStampEnd=html.indexOf('</div>',approvalStampStart);
 assert.ok(approvalStampStart>=0&&approvalStampEnd>approvalStampStart,
  'approved quotation contains its approval stamp');
 assert.equal(html.slice(approvalStampStart,approvalStampEnd+6),
  '<div class="tl-official-approval-stamp is-approved"><strong>APPROVED</strong></div>',
  'approved stamp contains only the exact APPROVED label');
 assert.match(html,/Revision 5/,'document revision remains in its separate workflow metadata');
 assert.doesNotMatch(html,/WORKFLOW APPROVED|PDF NOT ISSUED|Approved revision/);
 const rejected={...base,workflow_state:'rejected'};
 const rejectedHtml=renderTradeLinkSavedDocumentOutput(rejected,workspace,id);
 const rejectedStampStart=rejectedHtml.indexOf('<div class="tl-official-approval-stamp is-not-approved">');
 const rejectedStampEnd=rejectedHtml.indexOf('</div>',rejectedStampStart);
 assert.ok(rejectedStampStart>=0&&rejectedStampEnd>rejectedStampStart);
 assert.equal(rejectedHtml.slice(rejectedStampStart,rejectedStampEnd+6),
  '<div class="tl-official-approval-stamp is-not-approved"><strong>NOT APPROVED</strong><span> · This print view does not approve the document.</span></div>',
  'unapproved stamp retains its existing explanatory text');
 assert.doesNotMatch(rejectedHtml,/class="tl-official-approval-stamp is-approved"/);
});
test('All Documents enables Print PDF for managers, creators and existing shared readers only on Approved rows',()=>{
 const detail={board:{id:TRADELINK_BOARD_ID,workspace_id:workspace,name:'TradeLink',
  status:'active',description:'[APSYNTRA:MODULE:tradelink:v1]'},groups:[],columns:[],items:[]};
 const row={documentId:id,boardItemId:item,documentType:'quotation',
  documentNumber:base.document_number,revision:5,workflowState:'approved',archived:false};
 const render=(options={})=>renderTradeLinkDocumentRepository({
  detail,workspaceId:workspace,
  view:{...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',
   sharedVisibility:options.sharedVisibility===true,
   rows:[{...row,createdByActor:options.createdByActor===true,
    workflowState:options.workflowState||'approved'}]},
  canManage:options.canManage===true,canReview:options.canReview===true,
  canCreate:options.canCreate===true
 });
 const assertEnabled=html=>{
  const button=html.match(/<button[^>]*data-action="tradelink-document-print"[^>]*>/)?.[0];
  assert.ok(button,'Print PDF action is rendered');
  assert.doesNotMatch(button,/disabled/);
 };
 assertEnabled(render({canManage:true}));
 assertEnabled(render({canCreate:true,createdByActor:true}));
 assertEnabled(render({sharedVisibility:true}));
 const pending=render({sharedVisibility:true,workflowState:'for-approval'});
 const pendingButton=pending.match(/<button[^>]*data-action="tradelink-document-print"[^>]*>/)?.[0];
 assert.ok(pendingButton);
 assert.match(pendingButton,/disabled/);
 const foreign=renderTradeLinkDocumentRepository({detail,
  workspaceId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  view:{...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',sharedVisibility:true,rows:[row]},
  canManage:false,canReview:false,canCreate:false});
 assert.doesNotMatch(foreign,/data-action="tradelink-document-print"/);
});
test('print action reloads signed record and matching Board before mounting the official template',()=>{
 const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const start=source.indexOf('async function printTradeLinkDocument(');
 const end=source.indexOf('async function commitTradeLinkDraft(',start);
 assert.ok(start>0&&end>start);
 const flow=source.slice(start,end);
 for(const pattern of [
  /tradeLinkDraftWorkspace\.revisionBundle\(documentId,targetRevision\)/,/tradeLinkDraftWorkspace\.boardProjection\(documentId\)/,
  /record\.revision!==targetRevision/,
  /record\.workflow_state!=='approved'/,
  /record\.board_item_id!==listed\.boardItemId/,
  /record\.created_by!==listed\.createdBy/,
  /record\.created_by_name!==listed\.createdByName/,
  /creatorName=record\.created_by_name/,
  /board\.board\.workspace_id!==ws/,
  /item\.title===listed\.documentNumber/,
  /renderTradeLinkSavedDocumentOutput\(record,ws,documentId,\{creatorName,renderSnapshot\}\)/,
  /mountTradeLinkSavedDocumentOutput\(markup,\{/,
  /if\(!same\(\)\)return/
 ])assert.match(flow,pattern);
 assert.doesNotMatch(flow,/!tradeLinkCanCreate\(\)/,
  'printing uses the existing signed shared-read session, not draft-creation capability');
 assert.doesNotMatch(flow,/listed\.createdByActor!==true/,
  'printing does not require the original creator identity to be the signed actor');
 assert.match(flow,/state\.tradeLinkDraft\.status!=='AUTHORIZED_READ'/);
 assert.match(source,/case 'tradelink-document-print'/);
 assert.match(source,/window\.addEventListener\('pagehide',closeTradeLinkSavedDocumentOutput\)/);
 const markup=readFileSync('frontend/tradelink-saved-document-output.js','utf8');
 assert.match(markup,/data-tradelink-print-action="print"/);
 assert.match(markup,/CREATED BY:/);
 assert.match(markup,/created_by_name/);
 assert.match(markup,/data-tradelink-legacy-company-default/);
 assert.match(markup,/Print \/ Save as PDF/);
 assert.match(markup,/disable browser Headers and footers/);
 assert.match(markup,/Enable Background graphics/);
 assert.match(markup,/Legacy company profile defaulted|legacyNotice/);
 assert.match(markup,/windowRef\.print\(\)/);
 assert.match(markup,/await active\.stylesheetReady/);
 assert.match(markup,/stylesheetLinks\.forEach\(link=>link\.remove\(\)/);
 assert.doesNotMatch(markup,/localStorage|sessionStorage|window[.]open|new Blob|createObjectURL/);
 const css=readFileSync('frontend/tradelink-application.css','utf8');
 assert.match(css,/@media print/);
 assert.match(css,/body>\*:not\(#tradelink-saved-print\)/);
 assert.match(css,/@page\{size:A4/);
 assert.match(css,/tl-official-terms-page/);
});

test('All Documents displays immutable revisions and only offers reprint for approved snapshots',()=>{
 const detail={board:{id:TRADELINK_BOARD_ID,workspace_id:workspace,name:'TradeLink',
  status:'active',description:'[APSYNTRA:MODULE:tradelink:v1]'},groups:[],columns:[],items:[]};
 const latest={...base,revision:5,workflow_state:'for-approval'};
 const historical={...base,revision:4,workflow_state:'approved'};
 const revisions=[
  {revision:5,workflowState:'for-approval',approved:false,current:true,
   snapshotSource:'captured',revisionAt:stamp,capturedAt:stamp,primaryAt:null,secondaryAt:null},
  {revision:4,workflowState:'approved',approved:true,current:false,
   snapshotSource:'captured',revisionAt:stamp,capturedAt:stamp,primaryAt:stamp,secondaryAt:stamp}
 ];
 const view={...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',
  rows:[{documentId:id,boardItemId:item,documentType:'quotation',
   documentNumber:base.document_number,revision:5,workflowState:'for-approval',archived:false}],
  documentPreview:{documentId:id,record:historical,
   latestRecord:{board_item_id:item,document_number:base.document_number,revision:5},
   revisions,events:null,attachments:[]}};
 const html=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,view,canManage:true});
 assert.match(html,/Revision history/);
 assert.match(html,/data-action="tradelink-document-revision-open"[^>]*data-revision="5"/);
 assert.match(html,/data-action="tradelink-document-revision-print"[^>]*data-revision="4"/);
 assert.doesNotMatch(html,/data-action="tradelink-document-revision-print"[^>]*data-revision="5"/);
 const sharedReader=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,
  view:{...view,sharedVisibility:true},canManage:false,canReview:false,canCreate:false});
 assert.match(sharedReader,/data-action="tradelink-document-revision-print"[^>]*data-revision="4"/);
 assert.doesNotMatch(sharedReader,/data-action="tradelink-document-revision-print"[^>]*data-revision="5"/);
});

test('quotation PDF follows the reference hierarchy while preserving every existing content section',()=>{
 const content={...docs.quotation,vendorId:'watchdog-opc',
  templateId:tradeLinkCompanyTemplateSnapshot('watchdog-opc').id,
  customerName:'Marcela Farms Inc',customerAddress:'Cebu City',
  customerContact:'Synthetic Contact',customerEmail:'buyer@example.test',
  customerPhone:'+63 900 000 0000',customerTin:'TIN-TEST',
  referenceNumber:'Danfoss LCP',quoteStatus:'Working on it',
  paymentTerms:'30 Days Net',validity:'30 Days',
  deliveryCommitment:'3 Days (in Stock)',currency:'PHP',vatType:'exempt',
  discountType:'fixed',discountValue:0,
  items:[{...line,description:'VLT® Control Panel LCP 31 Model: 132B0200 Brand: Danfoss'},
   {id:'note-1',kind:'note',description:'Installation note remains visible'}],
  remarks:'Retain all saved quotation remarks',
  verifiedByEmail:'sales-supervisor@example.test',
  approvedByEmail:'management@example.test',
  terms:'QUOTATION TERMS AND CONDITIONS\n1. Validity\nSynthetic terms remain visible'};
 const approved={...record('quotation',content),workflow_state:'approved',
  approval_policy:'standard-dual-v1',primary_reviewed_at:stamp,secondary_reviewed_at:stamp};
 const html=renderTradeLinkSavedDocumentOutput(approved,workspace,id,
  {creatorName:'Original TradeLink Creator'});
 const sections=['tl-quote-letterhead','tl-quote-workflow-line','tl-quote-client',
  'tl-quote-commercial','tl-official-items','tl-quote-financial-summary',
  'tl-quote-approval','tl-quote-terms','tl-quote-acceptance','tl-official-footer'];
 let previous=-1;
 for(const section of sections){
  const position=html.indexOf(section);
  assert.ok(position>previous,section+' remains in the reference-led document order');
  previous=position;
 }
 for(const text of [
  'Watchdog Automation OPC','QUOTATION','Q-QA-20261108-01','CLIENT:',
  'Marcela Farms Inc','Cebu City','Contact Person:','buyer@example.test',
  '+63 900 000 0000','TIN-TEST','COMMERCIAL DETAILS','Reference:',
  'Danfoss LCP','Commercial status:','Working on it','Payment Terms:',
  '30 Days Net','Validity:','Delivery:','3 Days (in Stock)','Currency:',
  'MATERIAL DESCRIPTION','UNIT PRICE','Installation note remains visible',
  'Retain all saved quotation remarks','Subtotal:','Discount:','After discount:',
  'VAT / tax classification:','VAT (0% - Tax Exempt):','TOTAL:','CREATED BY:','Original TradeLink Creator',
  'REVIEWED BY:','APPROVED BY:','Recorded validation on','Revision 5',
  'Electronic PDF approval and issuance have NOT been verified.',
  'Standard Terms &amp; Conditions of Sale','Synthetic terms remain visible','Accepted by: (Client)',
  '(Printed Name &amp; Signature)','Thank you for considering Watchdog Automation OPC.'
 ])assert.ok(html.includes(text),'quotation output preserves: '+text);
 assert.match(html,/class="tl-official-approval-stamp is-approved"/);
 assert.match(html,/tl-quote-approval-summary/);
 assert.match(html,/tl-quote-responsibility/);
 assert.ok(html.includes('₱0.00'));
 const sparseContent={...content,customerAddress:'',customerContact:'',
  customerEmail:'',customerPhone:'micfad@marcelafarms.com',customerTin:''};
 const sparseHtml=renderTradeLinkSavedDocumentOutput(
  {...approved,content:sparseContent},workspace,id,
  {creatorName:'Original TradeLink Creator'});
 assert.ok(sparseHtml.includes('Phone:</b> micfad@marcelafarms.com'));
 assert.ok(!sparseHtml.includes('Contact Person:</b>'));
 assert.ok(!sparseHtml.includes('Email:</b>'));
 assert.ok(!sparseHtml.includes('TIN:</b>'));
 assert.ok(!sparseHtml.includes('tl-quote-client-address'));
 const css=readFileSync('frontend/tradelink-quotation-redesign.css','utf8');
 const bundle=readFileSync('frontend/apsyntra-styles.bundle.css','utf8');
 const marker='/* frontend/tradelink-quotation-redesign.css */\n'+css.trimEnd()+'\n';
 assert.equal(bundle.split(marker).length-1,1);
 assert.ok(bundle.indexOf(marker)>bundle.indexOf('/* frontend/tradelink-ui-refresh.css */'));
 assert.ok(bundle.indexOf(marker)<bundle.indexOf('/* frontend/board-overhaul-experience.css */'));
 for(const selector of ['.tl-quote-workflow-line','.tl-quote-commercial',
  '.tl-quote-financial-summary','.tl-quote-approval-summary'])
  assert.ok(css.includes(selector),'reference layout style exists: '+selector);
});

test('creator approval-free quotation replaces flat Not Applicable rows with the two-column authority display',()=>{
 const content={...docs.quotation,
  verifiedBy:'Assigned reviewer should not be displayed',
  approvedBy:'Assigned approver should not be displayed'};
 const creatorApprovalFree={
  ...record('quotation',content),workflow_state:'approved',
  approval_policy:'gm-creator-approval-free-v1',
  primary_reviewed_at:null,secondary_reviewed_at:null
 };
 const html=renderTradeLinkSavedDocumentOutput(creatorApprovalFree,workspace,id,
  {creatorName:'Original TradeLink Creator'});
 assert.match(html,/class="tl-quote-approval is-creator-authority"/);
 assert.match(html,/class="tl-quote-responsibility is-creator-authority"/);
 assert.match(html,/<h3>REVIEWED BY:<\/h3><strong>Not Applicable<\/strong><p>Creator has approval authority<\/p>/);
 assert.match(html,/<h3>APPROVED BY:<\/h3><strong>Not Applicable<\/strong><p>Creator has final approval authority<\/p>/);
 assert.doesNotMatch(html,/Assigned reviewer should not be displayed|Assigned approver should not be displayed/);
 const css=readFileSync('frontend/tradelink-quotation-redesign.css','utf8');
 for(const selector of [
  '.tl-quote-approval.is-creator-authority',
  '.tl-quote-responsibility.is-creator-authority',
  '.tl-quote-stage-authority strong',
  '.tl-quote-stage-authority p'
 ])assert.ok(css.includes(selector),'creator authority presentation rule: '+selector);
});


test('creator exemption preserves ESI, Packing, Delivery and Payment operational responsibility in saved output',()=>{
 const responsibilities={
  esi:{verifiedBy:'msenagan@watchdogautomation.com.ph',approvedBy:'asenagan@watchdogautomation.com.ph'},
  packing:{verifiedBy:'packing-reviewer@example.test',approvedBy:'packing-approver@example.test'},
  delivery:{checkedBy:'dsenagan@watchdogautomation.com.ph',deliveredBy:'rogang@watchdogautomation.com.ph',receivedBy:'Synthetic recipient'},
  payment:{receivedBy:'msenagan@watchdogautomation.com.ph',verifiedBy:'asenagan@watchdogautomation.com.ph'}
 };
 for(const [type,values] of Object.entries(responsibilities)){
  const content={...docs[type],...values};
  const row={...record(type,content),workflow_state:'approved',
   approval_policy:'gm-creator-approval-free-v1',
   primary_reviewed_at:null,secondary_reviewed_at:null};
  const html=renderTradeLinkSavedDocumentOutput(row,workspace,id,{creatorName:'Original TradeLink Creator'});
  assert.match(html,/Workflow assignments \/ recorded responsibility/);
  for(const value of Object.values(values))assert.ok(html.includes(value),type+' retains '+value);
  assert.doesNotMatch(html,/Not Applicable/,type+' responsibility is not replaced by an approval label');
 }
});

test('creator exemption keeps Quotation and PO reviewer assignments Not Applicable',()=>{
 for(const type of ['quotation','po']){
  const content={...docs[type],verifiedBy:'Historical reviewer',approvedBy:'Historical approver'};
  const row={...record(type,content),workflow_state:'approved',
   approval_policy:'gm-creator-approval-free-v1',
   primary_reviewed_at:null,secondary_reviewed_at:null};
  const html=renderTradeLinkSavedDocumentOutput(row,workspace,id,{creatorName:'Original TradeLink Creator'});
  assert.match(html,/Not Applicable/);
  assert.doesNotMatch(html,/Historical reviewer|Historical approver/);
 }
});

test('first official output for a new-series record shows Rev. 0 in all six modules',()=>{
 for(const type of Object.keys(docs)){
  const initialized={...record(type),created_at:'2026-12-15T03:00:00Z',revision:1};
  const html=renderTradeLinkSavedDocumentOutput(initialized,workspace,id);
  assert.match(html,type==='quotation'?/Rev:<\/b> 0/:/>Rev\.<\/dt><dd>0<\/dd>/,type);
  assert.match(html,/Revision 0/,type);
 }
});

test('saved output accepts 20,000-character descriptions across all six TradeLink modules',()=>{
 const longDescription=('PDF-CAPACITY-START Technical specification dimensions tolerances materials installation and acceptance.'+String.fromCharCode(10))
  .repeat(400).slice(0,TRADELINK_MAX_DESCRIPTION_CHARS-'PDF-CAPACITY-END'.length)+'PDF-CAPACITY-END';
 assert.equal(longDescription.length,TRADELINK_MAX_DESCRIPTION_CHARS);
 for(const type of ['esi','quotation','po','packing','delivery']){
  const content={...docs[type],items:[{...line,description:longDescription}]};
  const html=renderTradeLinkSavedDocumentOutput(record(type,content),workspace,id);
  assert.ok(html.includes('PDF-CAPACITY-START'),type+' start');
  assert.ok(html.includes('PDF-CAPACITY-END'),type+' end');
  assert.ok(html.includes(longDescription),type+' exact description');
  assert.match(html,/tl-official-long-description/,type+' long row may flow across print pages');
 }
 const payment=renderTradeLinkSavedDocumentOutput(record('payment',{
  ...docs.payment,paymentParticulars:longDescription
 }),workspace,id);
 assert.ok(payment.includes(longDescription),'Payment Acknowledgement long particulars');
});
test('saved output rejects descriptions above the shared 20,000-character limit',()=>{
 const tooLong='X'.repeat(TRADELINK_MAX_DESCRIPTION_CHARS+1);
 for(const type of ['esi','quotation','po','packing','delivery','payment']){
  const content={...docs[type],items:[{...line,description:tooLong}]};
  assert.throws(()=>renderTradeLinkSavedDocumentOutput(record(type,content),workspace,id),
   /cannot be verified/,type+' rejects over-limit description');
 }
});

test('Electronic SI official print accepts an optional TIN and retains supplied TIN and currency',()=>{
 for(const customerTin of [undefined,'','TIN-PDF-001']){
  const content={...docs.esi,customerTin,currency:'USD'};
  if(customerTin===undefined)delete content.customerTin;
  const html=renderTradeLinkSavedDocumentOutput(record('esi',content),workspace,id);
  assert.match(html,/ELECTRONIC SALES INVOICE/);
  assert.match(html,/USD/);
  if(customerTin)assert.match(html,/TIN-PDF-001/);
  else assert.doesNotMatch(html,/TIN-PDF-001|undefined/);
 }
});
