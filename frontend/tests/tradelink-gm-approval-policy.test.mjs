import test from 'node:test';
import assert from 'node:assert/strict';
import { STANDARD_APPROVAL_POLICY, GM_SALES_EXEMPT_POLICY, GM_CREATOR_APPROVAL_FREE_POLICY,
  requiredTradeLinkReviewStages, tradeLinkReviewEvidenceComplete } from '../tradelink/approval-policy.js';

const time = '2026-11-25T01:00:00Z';
test('existing and unspecified policies retain both required review stages', () => {
  assert.deepEqual(requiredTradeLinkReviewStages(), ['primary','secondary']);
  assert.equal(tradeLinkReviewEvidenceComplete(STANDARD_APPROVAL_POLICY, time, time), true);
  assert.equal(tradeLinkReviewEvidenceComplete(undefined, null, time), false);
  assert.equal(tradeLinkReviewEvidenceComplete(STANDARD_APPROVAL_POLICY, time, null), false);
});
test('explicit GM exemption requires real management evidence and no fabricated primary review', () => {
  assert.deepEqual(requiredTradeLinkReviewStages(GM_SALES_EXEMPT_POLICY), ['secondary']);
  assert.equal(tradeLinkReviewEvidenceComplete(GM_SALES_EXEMPT_POLICY, null, time), true);
  assert.equal(tradeLinkReviewEvidenceComplete(GM_SALES_EXEMPT_POLICY, null, null), false);
  assert.equal(tradeLinkReviewEvidenceComplete(GM_SALES_EXEMPT_POLICY, time, time), false);
  assert.equal(tradeLinkReviewEvidenceComplete(GM_SALES_EXEMPT_POLICY, null, 'invalid'), false);
});
test('unknown policy never silently weakens review requirements', () => {
  for (const policy of [null,'', 'approved', 'gm']) {
    assert.throws(() => requiredTradeLinkReviewStages(policy));
    assert.throws(() => tradeLinkReviewEvidenceComplete(policy, null, time));
  }
});

import {normalizeTradeLinkRevisionBundle, TradeLinkDomainClient} from '../tradelink-domain-client.js';
import {initialTradeLinkDraftView,renderTradeLinkDraftWorkspace} from '../tradelink-draft-workspace.js';
import {renderTradeLinkSavedDocumentOutput} from '../tradelink-saved-document-output.js';

const workspaceId='00000000-0000-4000-8000-000000000001';
const boardId='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
const documentId='99999999-9999-4999-8999-999999999992';
const boardItemId='99999999-9999-4999-8999-999999999991';
const actorId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const detail={board:{id:boardId,workspace_id:workspaceId,name:'TradeLink',
 description:'[APSYNTRA:MODULE:tradelink:v1]',status:'active'},items:[],groups:[],columns:[]};
const content={documentType:'quotation',documentNumber:'Q-000001',customerName:'Synthetic customer',
 verifiedBy:'Sales Supervisor',verifiedByEmail:'aacsenagan@watchdogautomation.com.ph',
 approvedBy:'Management',approvedByEmail:'asenagan@watchdogautomation.com.ph',items:[],currency:'PHP'};
const saved={id:documentId,board_id:boardId,workspace_id:workspaceId,board_item_id:boardItemId,
 document_type:'quotation',document_number:content.documentNumber,workflow_state:'approved',
 revision:1,content,created_by:actorId,updated_by:actorId,created_at:time,updated_at:time,
 archived_at:null,snapshot_source:'captured',revision_at:time,approved:true,
 approval_policy:GM_SALES_EXEMPT_POLICY,primary_reviewed_at:null,secondary_reviewed_at:time};
const meta={revision:1,workflowState:'approved',approved:true,current:true,
 snapshotSource:'captured',revisionAt:time,capturedAt:time,primaryAt:null,secondaryAt:time,
 approvalPolicy:GM_SALES_EXEMPT_POLICY};
test('signed historical exemption normalizes and prints without representing the supervisor as an approving reviewer',()=>{
 const bundle={documentId,boardItemId,currentRevision:1,revisions:[meta],selected:saved};
 const normalized=normalizeTradeLinkRevisionBundle(bundle,workspaceId,documentId,1);
 assert.equal(normalized.selected.approved,true);
 const markup=renderTradeLinkSavedDocumentOutput(normalized.selected,workspaceId,documentId);
 assert.match(markup,/Sales Supervisor approval — Exempted/);
 assert.ok(markup.includes('<div class="tl-official-approval-stamp is-approved"><strong>APPROVED</strong></div>'));
 assert.doesNotMatch(markup,/WORKFLOW APPROVED|PDF NOT ISSUED|Approved revision/);
 assert.throws(()=>normalizeTradeLinkRevisionBundle({...bundle,selected:{...saved,approval_policy:STANDARD_APPROVAL_POLICY}},workspaceId,documentId,1));
 assert.throws(()=>normalizeTradeLinkRevisionBundle({...bundle,revisions:[{...meta,approvalPolicy:undefined}]},workspaceId,documentId,1));
});
test('signed receipt permits a single real secondary review only with explicit exemption',async()=>{
 const base={documentId,boardItemId,revision:1,stage:'secondary',state:'approved',
 recordedAt:time,primaryAt:null,secondaryAt:time,idempotent:false};
 let response={...base,approvalPolicy:GM_SALES_EXEMPT_POLICY};
 const client=new TradeLinkDomainClient({auth:{userId:actorId},api:{rpc:async()=>response}});
 client.reviewerSession=async()=>({actorId,workspaceId});
 const command={documentId,expectedRevision:1,stage:'secondary'};
 assert.equal((await client.recordReviewStage(command)).state,'approved');
 response={...base};await assert.rejects(()=>client.recordReviewStage(command));
 response={...base,approvalPolicy:GM_SALES_EXEMPT_POLICY,primaryAt:time};await assert.rejects(()=>client.recordReviewStage(command));
});
test('named GM new quotation shows prospective exemption; other accounts retain normal UI',()=>{
 const render=(actorEmail,actorModuleRole)=>renderTradeLinkDraftWorkspace({detail,workspaceId,
  view:initialTradeLinkDraftView('quotation'),canManage:true,actorEmail,actorModuleRole});
 const gm=render('asenagan@watchdogautomation.com.ph','General Manager');
 assert.match(gm,/Reviewer approval — Not Applicable/);
 assert.match(gm,/Management approval — Not Applicable/);
 assert.match(gm,/Approved \(on save\)/);
 assert.doesNotMatch(gm,/data-tl-review-stage="(?:primary|secondary)"|name="verifiedByEmail"|name="approvedByEmail"/);
 for(const [email,role] of [['other@example.test','General Manager'],['asenagan@watchdogautomation.com.ph','User']]){
  const other=render(email,role);assert.match(other,/Primary approver — Sales Supervisor/);
  assert.match(other,/data-tl-review-stage="primary"/);
  assert.doesNotMatch(other,/Exemption on save/);
 }
});

test('executive PO optional intermediate reviewer is scoped to preview and own final assignment',async()=>{
 const {validateTradeLinkModuleAccountAssignments}=await import('../tradelink-draft-workspace.js');
 const po={documentType:'po',approvedBy:'asenagan@watchdogautomation.com.ph'};
 assert.doesNotThrow(()=>validateTradeLinkModuleAccountAssignments({...po},{executivePreview:true}));
 assert.throws(()=>validateTradeLinkModuleAccountAssignments({...po}));
 assert.throws(()=>validateTradeLinkModuleAccountAssignments({...po,approvedBy:'dsenagan@watchdogautomation.com.ph'},{executivePreview:true}));
});

test('explicit creator approval-free policy requires no reviewer evidence', () => {
  assert.deepEqual(requiredTradeLinkReviewStages(GM_CREATOR_APPROVAL_FREE_POLICY), []);
  assert.equal(tradeLinkReviewEvidenceComplete(GM_CREATOR_APPROVAL_FREE_POLICY, null, null), true);
  assert.equal(tradeLinkReviewEvidenceComplete(GM_CREATOR_APPROVAL_FREE_POLICY, time, null), false);
  assert.equal(tradeLinkReviewEvidenceComplete(GM_CREATOR_APPROVAL_FREE_POLICY, null, time), false);
  assert.equal(tradeLinkReviewEvidenceComplete(GM_SALES_EXEMPT_POLICY, null, null), false);
});

test('approval-free revision normalizes and prints without reviewer evidence',()=>{
 const free={...saved,approval_policy:GM_CREATOR_APPROVAL_FREE_POLICY,primary_reviewed_at:null,secondary_reviewed_at:null};
 const freeMeta={...meta,approvalPolicy:GM_CREATOR_APPROVAL_FREE_POLICY,primaryAt:null,secondaryAt:null};
 const bundle={documentId,boardItemId,currentRevision:1,revisions:[freeMeta],selected:free};
 const normalized=normalizeTradeLinkRevisionBundle(bundle,workspaceId,documentId,1);
 assert.equal(normalized.selected.approved,true);
 const markup=renderTradeLinkSavedDocumentOutput(normalized.selected,workspaceId,documentId);
 assert.equal((markup.match(/Not Applicable/g)||[]).length,2);
 assert.doesNotMatch(markup,/Recorded validation on/);
 assert.throws(()=>normalizeTradeLinkRevisionBundle({...bundle,selected:{...free,secondary_reviewed_at:time}},workspaceId,documentId,1));
});

test('saved approval-free quotation and PO render no reviewer controls',()=>{
 for(const type of ['quotation','po']){
  const record={...saved,document_type:type,content:{...content,documentType:type},approval_policy:GM_CREATOR_APPROVAL_FREE_POLICY};
  const view={...initialTradeLinkDraftView(type),mode:'edit',selected:{documentId,record},reviewStages:{documentId,revision:record.revision,state:record.workflow_state,approvalPolicy:GM_CREATOR_APPROVAL_FREE_POLICY,primary:null,secondary:null}};
  const html=renderTradeLinkDraftWorkspace({detail,workspaceId,view,canManage:true,actorId,actorEmail:'asenagan@watchdogautomation.com.ph',actorModuleRole:'General Manager'});
  assert.match(html,/Reviewer approval — Not Applicable/);
  assert.match(html,/Management approval — Not Applicable/);
  assert.doesNotMatch(html,/data-tl-review-stage="(?:primary|secondary)"/);
 }
});

test('saved revision exemption UI follows the current signed original creator across all six modules',()=>{
 const otherActorId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 const prefixes={esi:'ESI-',quotation:'Q-',packing:'PL-',delivery:'DR-',payment:'AR-',po:'PO-'};
 const scenarios=[
  {policy:GM_CREATOR_APPROVAL_FREE_POLICY,state:'approved'},
  {policy:STANDARD_APPROVAL_POLICY,state:'for-approval'}
 ];
 for(const [type,prefix] of Object.entries(prefixes)){
  const number=prefix+'000001';
  for(const scenario of scenarios){
   const record={...saved,document_type:type,document_number:number,
    workflow_state:scenario.state,
    content:{...content,documentType:type,documentNumber:number},
    approval_policy:scenario.policy,
    primary_reviewed_at:null,secondary_reviewed_at:null};
   const reviewStages={documentId,revision:record.revision,state:record.workflow_state,
    approvalPolicy:scenario.policy,primary:null,secondary:null};
   const view={...initialTradeLinkDraftView(type),mode:'edit',
    selected:{documentId,record},reviewStages};
   const creator=renderTradeLinkDraftWorkspace({detail,workspaceId,view,canManage:true,
    actorId,actorEmail:'asenagan@watchdogautomation.com.ph',actorModuleRole:'General Manager'});
   assert.doesNotMatch(creator,/data-tl-review-stage="(?:primary|secondary)"/,
    type+' original creator retains exemption for '+scenario.policy);
   assert.match(creator,/No approval action required|No reviewer validation is expected/,
    type+' original creator sees exemption preview for '+scenario.policy);

   const other=renderTradeLinkDraftWorkspace({detail,workspaceId,view,canManage:true,
    actorId:otherActorId,actorEmail:'other@example.test',actorModuleRole:'General Manager'});
   assert.match(other,/data-tl-review-stage="primary"/,
    type+' different editor sees primary review for '+scenario.policy);
   assert.match(other,/data-tl-review-stage="secondary"/,
    type+' different editor sees secondary review for '+scenario.policy);
   if(type==='quotation'){
    assert.match(other,/Permanent first-stage reviewer for standard policy/,
     type+' different editor sees the standard quotation route for '+scenario.policy);
    assert.match(other,/Secondary approver — Management/,
     type+' different editor sees the management approver for '+scenario.policy);
   }else{
    assert.match(other,/Assigned reviewers are validated against their existing signed TradeLink accounts/,
     type+' different editor sees standard reviewer guidance for '+scenario.policy);
   }
   assert.doesNotMatch(other,/No approval action required for this revision|No reviewer validation is expected/,
    type+' different editor is not shown creator exemption for '+scenario.policy);
  }
 }
});


test('new GM supplier PO has no reviewer controls and standard user remains unchanged',()=>{
 const view=initialTradeLinkDraftView('po');
 const gm=renderTradeLinkDraftWorkspace({detail,workspaceId,view,canManage:true,actorId,actorEmail:'asenagan@watchdogautomation.com.ph',actorModuleRole:'General Manager'});
 assert.match(gm,/Approved \(on save\)/);
 assert.doesNotMatch(gm,/name="verifiedBy"|name="approvedBy"|data-tl-review-stage="(?:primary|secondary)"/);
 const ordinary=renderTradeLinkDraftWorkspace({detail,workspaceId,view,canManage:true,actorId,actorEmail:'other@example.test',actorModuleRole:'General Manager'});
 assert.match(ordinary,/name="verifiedBy"/);assert.match(ordinary,/name="approvedBy"/);
});
test('approval-free form parsing and workspace save omit reviewer fields',async()=>{
 const {parseTradeLinkDraftForm,prepareTradeLinkDraftCommand,TradeLinkDraftWorkspace}=await import('../tradelink-draft-workspace.js');
 const fields=values=>({get:key=>values[key]??'',getAll:key=>[values[key]??'']});
 for(const type of ['quotation','po']){
  const values={documentType:type,documentNumber:type==='quotation'?'Q-000001':'PO-000001',customerName:'Synthetic buyer',customerPhone:'09170000001',validity:'30 days',deliveryCommitment:'14 days',paymentTerms:'Net 30',targetDeliveryDate:'2026-12-01',lineDescription:'Synthetic item',lineQuantity:'2',lineUnitPrice:'10',verifiedBy:'old reviewer',approvedBy:'old approver',verifiedByEmail:'old@example.test',approvedByEmail:'old@example.test'};
  const draft=parseTradeLinkDraftForm(fields(values),{approvalFreePreview:true,lineId:()=> 'l1'});
  for(const key of ['verifiedBy','approvedBy','verifiedByEmail','approvedByEmail'])assert.equal(Object.hasOwn(draft,key),false);
  const command=prepareTradeLinkDraftCommand(initialTradeLinkDraftView(type),fields(values),{executivePreview:true,actorId,documentId:()=>documentId,lineId:()=> 'l1'});
  assert.equal(command.approvalFreePreview,true);
  const workspace=new TradeLinkDraftWorkspace({auth:{},api:{}});
  let sent;workspace.client.commit=async value=>(sent=value,{});
  await workspace.save(command);assert.deepEqual(sent.draft,command.draft);
 }
});
test('approved creator-exemption receipts are accepted for all six modules but never for Draft',async()=>{
 const prefixes={esi:'ESI-',quotation:'Q-',packing:'PL-',delivery:'DR-',payment:'AR-',po:'PO-'};
 for(const type of Object.keys(prefixes)){
  const response={documentId,boardItemId,revision:1,documentNumber:prefixes[type]+'000001',
   state:'approved',operation:'create',idempotent:false,approvalPolicy:GM_CREATOR_APPROVAL_FREE_POLICY};
  const client=new TradeLinkDomainClient({auth:{},api:{rpc:async()=>response}});
  client.session=async()=>({actorId,workspaceId,canManage:true});
  const command={documentId,expectedRevision:0,operation:'create',
   draft:{documentType:type,documentNumber:''},initialState:'for-approval'};
  assert.equal((await client.commit(command)).state,'approved',type);
  await assert.rejects(()=>client.commit({...command,initialState:'draft'}),undefined,type);
 }
});

test('signed creator exemption revision metadata normalizes for all six modules',()=>{
 const prefixes={esi:'ESI-',quotation:'Q-',packing:'PL-',delivery:'DR-',payment:'AR-',po:'PO-'};
 for(const [type,prefix] of Object.entries(prefixes)){
  const content={...saved.content,documentType:type,documentNumber:prefix+'000001'};
  const selected={...saved,document_type:type,document_number:content.documentNumber,content,
   approval_policy:GM_CREATOR_APPROVAL_FREE_POLICY,primary_reviewed_at:null,secondary_reviewed_at:null};
  const revision={...meta,approvalPolicy:GM_CREATOR_APPROVAL_FREE_POLICY,primaryAt:null,secondaryAt:null};
  const bundle={documentId,boardItemId,currentRevision:1,revisions:[revision],selected};
  assert.equal(normalizeTradeLinkRevisionBundle(bundle,workspaceId,documentId,1).selected.approved,true,type);
 }
});

test('creator exemption UI covers all six modules and preserves operational responsibility fields',()=>{
 const responsibilityFields={
  esi:['name="verifiedBy"','name="approvedBy"'],
  quotation:[],
  packing:['name="verifiedBy"','name="approvedBy"'],
  delivery:['name="checkedBy"','name="deliveredBy"','name="receivedBy"'],
  payment:['name="receivedBy"','name="verifiedBy"'],
  po:[]
 };
 for(const type of Object.keys(responsibilityFields)){
  const view=initialTradeLinkDraftView(type);
  const gm=renderTradeLinkDraftWorkspace({detail,workspaceId,view,canManage:true,actorId,
   actorEmail:'asenagan@watchdogautomation.com.ph',actorModuleRole:'General Manager'});
  assert.doesNotMatch(gm,/data-tl-review-stage="(?:primary|secondary)"/,type+' exemption hides review actions');
  for(const field of responsibilityFields[type])assert.ok(gm.includes(field),type+' responsibility field remains');
  const ordinary=renderTradeLinkDraftWorkspace({detail,workspaceId,view,canManage:true,actorId,
   actorEmail:'other@example.test',actorModuleRole:'User'});
  assert.match(ordinary,/data-tl-review-stage="(?:primary|secondary)"/,type+' standard review remains');
 }
});

test('approval-free parsing preserves operational responsibility fields across all six modules',async()=>{
 const {parseTradeLinkDraftForm,prepareTradeLinkDraftCommand}=await import('../tradelink-draft-workspace.js');
 const fields=values=>({get:key=>values[key]??'',getAll:key=>[values[key]??'']});
 const common={vendorId:'watchdog-sales',lineDescription:'Synthetic item',lineQuantity:'1',lineUnitPrice:'10',lineUnit:'pc'};
 const cases=[
  {type:'esi',values:{...common,documentType:'esi',documentNumber:'ESI-000001',
   customerName:'Synthetic client',customerTin:'TIN-ESI',verifiedBy:'msenagan@watchdogautomation.com.ph',
   approvedBy:'asenagan@watchdogautomation.com.ph',currency:'PHP'},keep:['verifiedBy','approvedBy']},
  {type:'quotation',values:{...common,documentType:'quotation',documentNumber:'Q-000001',
   customerName:'Synthetic client',customerEmail:'buyer@example.test',customerPhone:'09170000001',
   validity:'30 days',deliveryCommitment:'14 days',paymentTerms:'Net 30',currency:'PHP'},
   keep:[]},
  {type:'packing',values:{...common,documentType:'packing',documentNumber:'PL-000001',
   customerName:'Synthetic consignee',referenceNumber:'SO-PL-001',
   verifiedBy:'packing-reviewer@example.test',approvedBy:'packing-approver@example.test'},
   keep:['verifiedBy','approvedBy']},
  {type:'delivery',values:{...common,documentType:'delivery',documentNumber:'DR-000001',
   customerName:'Synthetic recipient',referenceNumber:'SO-DR-001',
   checkedBy:'dsenagan@watchdogautomation.com.ph',deliveredBy:'rogang@watchdogautomation.com.ph',
   receivedBy:'Synthetic receiver',lineSerialNumber:'SERIAL-001'},
   keep:['checkedBy','deliveredBy','receivedBy']},
  {type:'payment',values:{...common,documentType:'payment',documentNumber:'AR-000001',
   customerName:'Synthetic payor',paymentParticulars:'Synthetic payment',
   receivedBy:'msenagan@watchdogautomation.com.ph',verifiedBy:'asenagan@watchdogautomation.com.ph',
   cashAmount:'25',chequeAmount:'0'},keep:['receivedBy','verifiedBy']},
  {type:'po',values:{...common,documentType:'po',documentNumber:'PO-000001',
   customerName:'Synthetic supplier',targetDeliveryDate:'2026-12-01',paymentTerms:'Net 30',currency:'PHP'},
   keep:[]}
 ];
 for(const item of cases){
  const draft=parseTradeLinkDraftForm(fields(item.values),{approvalFreePreview:true,executivePreview:true,lineId:()=> 'line-'+item.type});
  for(const key of item.keep)assert.ok(draft[key],item.type+' keeps '+key);
  if(['quotation','po'].includes(item.type)){
   assert.equal(Object.hasOwn(draft,'verifiedBy'),false,item.type+' does not require reviewer');
   assert.equal(Object.hasOwn(draft,'approvedBy'),false,item.type+' does not require approver');
  }
  const command=prepareTradeLinkDraftCommand(initialTradeLinkDraftView(item.type),fields(item.values),
   {executivePreview:true,actorId,documentId:()=>documentId,lineId:()=> 'line-'+item.type});
  assert.equal(command.approvalFreePreview,true,item.type+' command preserves signed exemption preview');
 }
});
