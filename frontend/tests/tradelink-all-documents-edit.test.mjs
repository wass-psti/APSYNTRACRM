import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TRADELINK_BOARD_ID} from '../tradelink-board-items.js';
import {renderTradeLinkApplication} from '../tradelink-application.js';
import {initialTradeLinkDraftView,renderTradeLinkDocumentRepository,
 renderTradeLinkDraftWorkspace,tradeLinkDraftEditHref,
 filterTradeLinkDraftAuthorizedRows,updateTradeLinkDraftListUI,prepareTradeLinkDraftCommand} from '../tradelink-draft-workspace.js';
import {TradeLinkDomainClient} from '../tradelink-domain-client.js';
import {ApiError} from '../session.js';

const workspace='00000000-0000-4000-8000-000000000001';
const actor='11111111-1111-4111-8111-111111111111';
const id='17fb2227-a0b0-4ff0-9e58-105640d719a7';
const archivedId='9be2aeba-a2cd-4f51-8ca1-8088515f591f';
const item='8dea0a2f-e8f2-4a16-aacd-fe370bfd7f10';
const archivedItem='770d7cc7-e124-4dd3-bf6d-a8b3779a7f12';
const detail={
 board:{id:TRADELINK_BOARD_ID,workspace_id:workspace,name:'TradeLink',status:'active',
  description:'[APSYNTRA:MODULE:tradelink:v1]'},
 groups:[],columns:[],
 items:[{id:item,title:'Q-QA-20261108-01',status:'not_started',
  updated_at:'2026-11-08T02:22:55Z'}]
};
const saved={
 id,workspace_id:workspace,board_id:TRADELINK_BOARD_ID,board_item_id:item,
 document_type:'quotation',document_number:'Q-QA-20261108-01',
 workflow_state:'draft',revision:1,archived_at:null,updated_at:'2026-11-08T02:22:55Z',
 content:{documentType:'quotation',documentNumber:'Q-QA-20261108-01',
  customerName:'Example client',currency:'PHP',vatType:'12',
  validity:'30 days',paymentTerms:'Net 30',deliveryCommitment:'Two weeks',
  approvedBy:'Example approver',items:[{id:'item-a',kind:'item',description:'Pump',
   quantity:2,unitPrice:100,unit:'piece'}]}
};
const listed={documentId:id,boardItemId:item,documentNumber:saved.document_number,
 clientName:'Example client',documentType:'quotation',workflowState:'draft',revision:1,
 archived:false,createdAt:'2026-11-08T02:00:00Z',updatedAt:'2026-11-08T02:22:55Z',
 createdByActor:true,assignedStage:null,primaryAt:null,secondaryAt:null};
const archived={...listed,documentId:archivedId,boardItemId:archivedItem,
 documentNumber:'Q-OLD',revision:3,archived:true};
const authorizedView={
 ...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',rows:[listed,archived]
};
const editPath=tradeLinkDraftEditHref(id);

test('document time sorting compares instants across offsets and leaves unavailable times last',()=>{
 const times=['2026-11-08T10:00:00+08:00','2026-11-08T03:00:00Z',null,'invalid'];
 const rows=times.map((createdAt,i)=>({...listed,documentNumber:'Q-'+i,createdAt}));
 for(const [sortDirection,expected] of [['asc',['Q-0','Q-1','Q-2','Q-3']],
  ['desc',['Q-1','Q-0','Q-2','Q-3']]]){
  assert.deepEqual(filterTradeLinkDraftAuthorizedRows(rows,{sortBy:'createdAt',sortDirection})
   .map(row=>row.documentNumber),expected);
  const elements=rows.map(row=>({dataset:{...row,archived:'false'}}));
  const order=[];
  const container={querySelectorAll:()=>elements,
   querySelector:key=>key==='[data-tradelink-domain-list-body]'?
    {appendChild:el=>order.push(el.dataset.documentNumber)}:null};
  assert.equal(updateTradeLinkDraftListUI(container,{sortBy:'createdAt',sortDirection}),4);
  assert.deepEqual(order,expected);
 }
 assert.deepEqual(rows.map(row=>row.createdAt),times);
});

test('authorized listing shows server update time and preview shows creation time',()=>{
 const updatedAt='2026-11-08T02:22:55.123456+00:00';
 const view={...authorizedView,rows:[{...listed,updatedAt}],
  documentPreview:{documentId:id,record:{...saved,created_at:'2026-11-07T01:00:00Z'}}};
 const html=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,view,canManage:true});
 assert.ok(html.includes('<time datetime="'+updatedAt+'" title="Philippine Standard Time (Asia/Manila, UTC+08:00)">Nov 8, 2026, 10:22:55 AM</time>'));
 assert.match(html,/<option value="createdAt"[^>]*>Date created<\/option>/);
 assert.match(html,/<th(?: class="[^"]+")? scope="col">Document Number<\/th>/);
 assert.match(html,/<th(?: class="[^"]+")? scope="col">Client Name<\/th>/);
 assert.match(html,/Example client/);
 assert.match(html,/<dt>Created<\/dt><dd>2026-11-07T01:00:00Z<\/dd>/);
 const denied=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,view,canManage:false});
 assert.ok(!denied.includes(updatedAt));
 const malformed=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,
  view:{...authorizedView,rows:[{...listed,updatedAt:'"><script>alert(1)</script>'}]},canManage:true});
 assert.doesNotMatch(malformed,/<script>/);
 assert.match(malformed,/data-created-at=\"2026-11-08T02:00:00Z\"/);
 assert.match(malformed,/data-updated-at=\"\"/);
});

test('All Documents exposes signed edit, archive and restore for the matching Draft',()=>{
 assert.equal(editPath,'#/tradelink/drafts/edit/'+id);
 assert.equal(tradeLinkDraftEditHref('"><script>alert(1)</script>'),'');
 const html=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,
  view:authorizedView,canManage:true});
 assert.match(html,/All TradeLink documents/);
 assert.match(html,/Preview\/Edit/);
 assert.match(html,/Preview/);
 assert.match(html,/data-action="tradelink-draft-archive"/);
 assert.match(html,/data-action="tradelink-draft-restore"/);
 assert.equal((html.match(/data-tradelink-document-edit/g)||[]).length,1);
 assert.ok(html.includes(editPath));
 assert.doesNotMatch(html,/drafts\/edit\/9be2aeba/);
});

test('legacy saved preview offers Preview/Edit only when its revision is current',()=>{
 const html=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,
  view:{...authorizedView,documentPreview:{documentId:id,record:saved}},canManage:true});
 assert.match(html,/data-tradelink-saved-preview/);
 assert.match(html,/tl-document-edit-action[^>]*><a[^>]*>Preview\/Edit<\/a>/);
 assert.match(html,/Q-QA-20261108-01/);
 assert.match(html,/Pump/);
 assert.equal((html.match(/data-tradelink-document-edit/g)||[]).length,2);
 const stale=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,
  view:{...authorizedView,documentPreview:{documentId:id,record:{...saved,revision:2}}},canManage:true});
 assert.doesNotMatch(stale,/data-tradelink-saved-preview/);
 assert.doesNotMatch(stale,/tl-document-edit-action/);
});

test('All Documents no longer duplicates Board projection and stays signed',()=>{
 const documentTime='2026-11-08T04:44:39.383119+00:00';
 const current={...authorizedView,rows:[{...listed,revision:3,updatedAt:documentTime}]};
 const html=renderTradeLinkApplication({detail,workspaceId:workspace,
  section:'documents',draftView:current,canManage:true});
 assert.match(html,/All Documents/);
 assert.match(html,/data-tradelink-domain-record/);
 assert.match(html,/data-tradelink-document-edit/);
 assert.doesNotMatch(html,/Board updated|Authorized board projection|data-tradelink-board-edit/);
 const denied=renderTradeLinkApplication({detail,workspaceId:workspace,
  section:'documents',draftView:current,canManage:false});
 assert.doesNotMatch(denied,/data-tradelink-domain-record|data-tradelink-document-edit/);
});

test('denied manager and foreign workspace cannot edit; Approved opens the existing revision editor',()=>{
 const denied=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,
  view:authorizedView,canManage:false});
 assert.doesNotMatch(denied,/data-tradelink-document-edit|tradelink-draft-archive/);
 const foreign=renderTradeLinkDocumentRepository({detail,
  workspaceId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  view:authorizedView,canManage:true});
 assert.doesNotMatch(foreign,/data-tradelink-document-edit/);
 assert.match(foreign,/workspace unavailable/);
 const final=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,
  view:{...authorizedView,rows:[{...listed,workflowState:'approved'}]},canManage:true});
 assert.match(final,/data-tradelink-document-edit/);
 assert.match(final,/Preview\/Edit/);
 assert.doesNotMatch(final,/data-action="tradelink-draft-archive"/);
});

test('direct edit reload cannot expose an unrelated blank Draft form',()=>{
 const view={...initialTradeLinkDraftView(),editRequestId:id,busy:true};
 const loading=renderTradeLinkDraftWorkspace({detail,workspaceId:workspace,view,canManage:true});
 assert.match(loading,/Verifying the signed document and its latest revision/);
 assert.match(loading,/Back to All Documents/);
 assert.doesNotMatch(loading,/data-tradelink-draft-form/);
 const rejected=renderTradeLinkDraftWorkspace({detail,workspaceId:workspace,
  view:{...view,busy:false,error:'Draft revision changed'},canManage:true});
 assert.match(rejected,/Draft revision changed/);
 assert.doesNotMatch(rejected,/data-tradelink-draft-form/);
 const loaded=renderTradeLinkDraftWorkspace({detail,workspaceId:workspace,
  view:{...authorizedView,editRequestId:id,mode:'edit',
   selected:{documentId:id,record:saved}},canManage:true});
 assert.match(loaded,/data-tradelink-draft-form/);
 assert.match(loaded,/Save Changes/);
 assert.match(loaded,/Back to All Documents/);
 assert.match(loaded,/Q-QA-20261108-01/);
 assert.match(loaded,/value="item-a"/);
});

test('signed deep-link loading uses real revision and Board checks and no local fallback',()=>{
 const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(source,/parseTradeLinkApplicationRoute\(parts\)/);
 assert.match(source,/tradeLinkRoute\.editId/);
 const route=readFileSync(new URL('../apps/TradeLink/tradelink-application-route.js',import.meta.url),'utf8');
 assert.ok(route.includes("if (raw[1] === 'edit' && validUuid(raw[2] || ''))"));
 assert.match(source,/state\.tradeLinkDraft\.editRequestId=draftEditId/);
 assert.match(source,/await openTradeLinkDraft\(target\)/);
 assert.match(source,/record\.revision!==listed\.revision/);
 assert.match(source,/listed\.archived\|\|!\['draft','revision-required'\]\.includes\(listed\.workflowState\)/);
 assert.match(source,/no longer an editable Draft/);
 assert.match(source,/record\.board_item_id!==listed\.boardItemId/);
 assert.match(source,/tradeLinkDraftWorkspace\.changeState/);
 assert.match(source,/state\.board=board/);
 assert.match(source,/tradeLinkDraftWorkspace\.read\(documentId\)/);
 assert.match(source,/tradeLinkDraftWorkspace\.list\(\)/);
 assert.doesNotMatch(source,/localStorage\.setItem\('tradelink/);
});

test('stale save is rejected by the signed RPC, denied user never calls read RPC',async()=>{
 const auth={userId:actor,getVerifiedUser:async()=>({id:actor})};
 let calls=0;
 const api={context:async()=>({user_id:actor,workspace_id:workspace,
  profile:{status:'active'}}),board:async()=>detail,allowed:async()=>true,
  rpc:async(name)=>{
   calls++;
   if(name==='tl03_document_read')return {...saved,revision:2};
   throw new ApiError('Revision conflict',409,'40001');
  }};
 const client=new TradeLinkDomainClient({api,auth});
 assert.equal((await client.read(id)).revision,2);
 await assert.rejects(()=>client.commit({
  documentId:id,expectedRevision:1,operation:'update',draft:saved.content
 }),err=>err instanceof ApiError&&err.status===409);
 assert.equal(calls,2);
 const denied=new TradeLinkDomainClient({api:{...api,
  allowed:async()=>false,rpc:async()=>{throw Error('must not call');}},auth});
 await assert.rejects(()=>denied.read(id),/Signed TradeLink reviewer API unavailable/);
});


test('saved one-item edit has exactly one line ID and preserves quantity and price',()=>{
 const html=renderTradeLinkDraftWorkspace({detail,workspaceId:workspace,
  view:{...authorizedView,mode:'edit',selected:{documentId:id,record:saved}},canManage:true});
 assert.equal((html.match(/name="lineId"/g)||[]).length,1);
 assert.equal((html.match(/name="lineQuantity"/g)||[]).length,1);
 assert.equal((html.match(/name="lineUnitPrice"/g)||[]).length,1);
 assert.match(html,/name="lineQuantity"[^>]*value="2"/);
 assert.match(html,/name="lineUnitPrice"[^>]*value="100"/);
 assert.equal((html.match(/<fieldset\b/g)||[]).length,
  (html.match(/<\/fieldset>/g)||[]).length);
});

test('multi-item editing has aligned IDs, descriptions, quantities, and prices',()=>{
 const items=[saved.content.items[0],{
  id:'line-b',kind:'item',description:'Replacement hose',quantity:3,unitPrice:75,unit:'each'
 }];
 const record={...saved,content:{...saved.content,items}};
 const html=renderTradeLinkDraftWorkspace({detail,workspaceId:workspace,
  view:{...authorizedView,mode:'edit',selected:{documentId:id,record}},canManage:true});
 for(const key of ['lineId','lineDescription','lineQuantity','lineUnitPrice','lineUnit']){
  assert.equal((html.match(new RegExp('name="'+key+'"','g'))||[]).length,2,key);
 }
 assert.match(html,/name="lineQuantity"[^>]*value="3"/);
 assert.match(html,/name="lineUnitPrice"[^>]*value="75"/);
 assert.equal((html.match(/<fieldset\b/g)||[]).length,
  (html.match(/<\/fieldset>/g)||[]).length);
});

test('Delivery editing has exactly one serial field per real item',()=>{
 const record={...saved,document_type:'delivery',
  content:{documentType:'delivery',documentNumber:saved.document_number,
   customerName:'Test recipient',referenceNumber:'SO-100',
   checkedBy:'QC',deliveredBy:'Logistics',
   items:[{id:'line-d',kind:'item',description:'Delivered item',quantity:1,
    unitPrice:0,serialNumber:'SER-1'}]}};
 const html=renderTradeLinkDraftWorkspace({detail,workspaceId:workspace,
  view:{...authorizedView,mode:'edit',selected:{documentId:id,record}},canManage:true});
 assert.equal((html.match(/name="lineId"/g)||[]).length,1);
 assert.equal((html.match(/name="lineSerialNumber"/g)||[]).length,1);
 assert.equal((html.match(/<fieldset\b/g)||[]).length,
  (html.match(/<\/fieldset>/g)||[]).length);
});


test('Preview/Edit routes to the shared saved-document editor and replaces the separate Edit Draft action',()=>{
 const html=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,
  view:authorizedView,canManage:true});
 assert.match(html,new RegExp('data-tradelink-document-edit href="'+editPath.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'">Preview/Edit</a>'));
 assert.doesNotMatch(html,/Edit Draft/);
 const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(source,/async function openTradeLinkDraft\(documentId\)/);
 assert.match(source,/record\.content\?\.documentType!==record\.document_type/);
 assert.match(source,/record\.content\?\.documentNumber!==record\.document_number/);
});

test('editing a saved Draft preserves document ID, expected revision, and existing line IDs',()=>{
 const formValues={documentType:'quotation',documentNumber:saved.document_number,
  customerName:saved.content.customerName,customerEmail:'client@example.invalid',
  customerPhone:'09170000000',validity:saved.content.validity,
  deliveryCommitment:saved.content.deliveryCommitment,paymentTerms:saved.content.paymentTerms,
  currency:'PHP',vatType:'12',discountType:'percentage',discountValue:'',exchangeRate:'',
  remarks:'Existing terms',verifiedByEmail:'aacsenagan@watchdogautomation.com.ph',
  approvedByEmail:'asenagan@watchdogautomation.com.ph',verifiedBy:'Sales Supervisor',
  approvedBy:'Management',lineDescription:'Pump',lineQuantity:'2',lineUnitPrice:'100',
  lineUnit:'piece',lineKind:'item',lineId:'item-a'};
 const fields={get:key=>formValues[key]??'',getAll:key=>
  ['lineDescription','lineQuantity','lineUnitPrice','lineUnit','lineKind','lineId']
   .includes(key)?[formValues[key]??'']:[formValues[key]??'']};
 const command=prepareTradeLinkDraftCommand({...initialTradeLinkDraftView(),mode:'edit',
  selected:{documentId:id,record:saved}},fields,
  {documentId:()=>{throw new Error('Edit must not allocate a new ID');},lineId:()=> 'new-line'});
 assert.equal(command.documentId,id);
 assert.equal(command.expectedRevision,saved.revision);
 assert.equal(command.draft.documentNumber,saved.document_number);
 assert.equal(command.draft.items[0].id,'item-a');
 assert.equal(command.pendingCreateDraft,null);
});

test('all six saved document types hydrate the shared Create New form with their saved fields',()=>{
 const modules={
  esi:{documentNumber:'ESI-HYDRATE-01',customerName:'ESI Client',referenceNumber:'INV-01',
   customerTin:'TIN-01',verifiedBy:'msenagan@watchdogautomation.com.ph',
   approvedBy:'asenagan@watchdogautomation.com.ph',currency:'PHP',vatType:'12',
   discountType:'percentage',discountValue:5,exchangeRate:1,remarks:'ESI terms',
   items:[{id:'esi-line',kind:'item',description:'ESI Pump',quantity:2,unitPrice:10,unit:'pcs'}]},
  packing:{documentNumber:'PL-HYDRATE-01',customerName:'Consignee',referenceNumber:'SO-01',
   remarks:'Packing terms',items:[{id:'packing-line',kind:'item',description:'Packed item',quantity:3,unit:'box'}]},
  delivery:{documentNumber:'DR-HYDRATE-01',customerName:'Recipient',referenceNumber:'DR-REF',
   checkedBy:'dsenagan@watchdogautomation.com.ph',deliveredBy:'rogang@watchdogautomation.com.ph',
   receivedBy:'Recipient Acknowledgement',remarks:'Delivery terms',
   items:[{id:'delivery-line',kind:'item',description:'Delivered item',quantity:1,unit:'pcs',serialNumber:'SER-123'}]},
  payment:{documentNumber:'AR-HYDRATE-01',customerName:'Payor',paymentParticulars:'Bank transfer',
   cashAmount:100,chequeAmount:50,bankName:'QA Bank',chequeNumber:'CHK-01',
   receivedBy:'msenagan@watchdogautomation.com.ph',verifiedBy:'asenagan@watchdogautomation.com.ph',remarks:'Payment terms'},
  quotation:{...saved.content,documentNumber:'Q-HYDRATE-01',customerName:'Quote Client',customerAddress:'12 Example Street, Cebu City',
   customerEmail:'quote@example.invalid',customerPhone:'09170000001',validity:'45 days',
   deliveryCommitment:'6 weeks',paymentTerms:'Net 45',
   verifiedByEmail:'aacsenagan@watchdogautomation.com.ph',
   approvedByEmail:'asenagan@watchdogautomation.com.ph',approvedBy:'Management',
   verifiedBy:'Sales Supervisor',remarks:'Quote terms',
   items:[{id:'quote-line',kind:'item',description:'Quoted pump',quantity:4,unitPrice:25,unit:'unit'}]},
  po:{documentNumber:'PO-HYDRATE-01',customerName:'Supplier',poNumber:'SUP-PO-01',
   targetDeliveryDate:'2026-12-01',paymentTerms:'Net 30',
   verifiedBy:'asenagan@watchdogautomation.com.ph',
   approvedBy:'asenagan@watchdogautomation.com.ph',currency:'PHP',vatType:'zero',
   discountType:'fixed',discountValue:10,exchangeRate:1,remarks:'PO terms',
   items:[{id:'po-line',kind:'item',description:'Purchased valve',quantity:5,unitPrice:20,unit:'pcs'}]}
 };
 for(const [type,content] of Object.entries(modules)){
  content.documentType=type;
  const documentId='aaaaaaaa-aaaa-4aaa-8aaa-'+({esi:'aaaaaaaaaaa1',packing:'aaaaaaaaaaa2',delivery:'aaaaaaaaaaa3',payment:'aaaaaaaaaaa4',quotation:'aaaaaaaaaaa5',po:'aaaaaaaaaaa6'}[type]);
  const record={id:documentId,board_id:TRADELINK_BOARD_ID,workspace_id:workspace,
   board_item_id:item,document_type:type,document_number:content.documentNumber,
   workflow_state:'draft',revision:4,archived_at:null,content};
  const sharedView={...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',mode:'edit',canEditExisting:true,
   selected:{documentId,record:{...record,created_by:'22222222-2222-4222-8222-222222222222'}}};
  const ordinary=renderTradeLinkApplication({detail,workspaceId:workspace,section:'drafts',
   actorId:actor,canManage:false,canCreate:false,draftView:sharedView});
  assert.match(ordinary,/Save Changes/,type+' shared editor');
  assert.match(ordinary,/data-tradelink-draft-form/,type+' shared form');
  assert.doesNotMatch(ordinary,/Create New is unavailable/,type+' shared route');
  const html=renderTradeLinkDraftWorkspace({detail,workspaceId:workspace,canManage:true,
   view:{...initialTradeLinkDraftView(),mode:'edit',selected:{documentId,record}}});
  assert.match(html,/<form data-tradelink-draft-form/ ,type);
  assert.match(html,/Editing saved document/,type);
  assert.match(html,new RegExp('value="'+content.documentNumber+'"'),type);
  assert.match(html,/Save Changes/,type);
  assert.match(html,/Saved revision 4 loaded\. Changes remain local until Save Changes\./,type);
  assert.match(html,new RegExp('name="documentType" value="'+type+'"'),type);
  if(content.items?.length){
   assert.match(html,new RegExp('value="'+content.items[0].id+'"'),type);
   assert.ok(html.includes(content.items[0].description),type);
  }
  for(const key of ['customerName','customerAddress','referenceNumber','customerTin','customerEmail',
   'customerPhone','validity','deliveryCommitment','paymentTerms','poNumber',
   'targetDeliveryDate','paymentParticulars','cashAmount','chequeAmount','bankName',
   'chequeNumber','receivedBy','checkedBy','deliveredBy','verifiedBy','approvedBy',
   'remarks','discountValue','exchangeRate']){
   if(Object.hasOwn(content,key))assert.ok(html.includes(String(content[key])),type+' '+key);
  }
 }
});


test('edit command cannot fall back to a new create when its saved record is missing or mismatched',()=>{
 const fields={get:key=>({documentType:'quotation',documentNumber:'Q-EDIT-01',
  customerName:'Existing client'}[key]??''),getAll:key=>({
  lineDescription:[],lineQuantity:[],lineUnitPrice:[],lineUnit:[],lineId:[],lineSerialNumber:[],lineKind:[]
 }[key]??[])};
 assert.throws(()=>prepareTradeLinkDraftCommand({...initialTradeLinkDraftView(),mode:'edit'},fields),
  /must be loaded and verified/);
 assert.throws(()=>prepareTradeLinkDraftCommand({...initialTradeLinkDraftView(),mode:'edit',
  selected:{documentId:id,record:{...saved,id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'}}},fields),
  /must be loaded and verified/);
});
