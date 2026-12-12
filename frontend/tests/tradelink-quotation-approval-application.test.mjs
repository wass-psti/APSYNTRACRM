import test from 'node:test';
import assert from 'node:assert/strict';
import {quotationRoutingPreviewText,parseTradeLinkDraftForm,prepareTradeLinkDraftCommand,initialTradeLinkDraftView,renderTradeLinkDraftWorkspace,TradeLinkDraftWorkspace} from '../tradelink-draft-workspace.js';
import {validQuotationConfiguration,quotationRequiredStages,quotationDecisionAvailable} from '../tradelink/quotation-approval-projection.js';
import {normalizeTradeLinkDomainReceipt,normalizeTradeLinkSubmitReceipt,normalizeTradeLinkQuotationDecisionReceipt,tradeLinkQuotationReceiptMatchesBundle} from '../tradelink-domain-client.js';
import {TRADELINK_BOARD_ID} from '../tradelink-board-items.js';
const at='2026-12-11T07:00:00Z',doc='11111111-1111-4111-8111-111111111111',item='22222222-2222-4222-8222-222222222222',ws='00000000-0000-4000-8000-000000000001';
const policies=['quotation-local-heads-v1','quotation-local-high-v1','quotation-local-gm-exempt-v1','quotation-foreign-gm-v1'];
function plan(policy,revision){
 const assignments=quotationRequiredStages(policy).map((stage,i)=>({stage,actorId:'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),assignedName:'Synthetic '+stage,assignedEmail:stage+'@example.test',recordedAt:null,latestValidation:null}));
 return {policy,revision,complete:!assignments.length,assignments,phpTotalCentavos:policy==='quotation-foreign-gm-v1'?null:policy==='quotation-local-high-v1'?'100000000':'99999999',decision:null};
}
for(const [currency,total,gm,count] of [['PHP',999999.99,false,3],['PHP',1000000,false,4],['PHP',999999.99,true,0],['PHP',1000000,true,4],['USD',1,false,1],['USD',1,true,1]]){
 test('advisory preview '+currency+' '+total+' '+gm,()=>assert.match(quotationRoutingPreviewText(currency,total,gm),count===0?/No required approvals/:new RegExp('^'+count+' required:')));
}
test('signed configuration excludes extra identity fields and is document-bound',()=>{
 assert.ok(validQuotationConfiguration({enabled:true,documentId:doc,creatorIsGm:false},doc));
 assert.equal(validQuotationConfiguration({enabled:true,documentId:doc,creatorIsGm:false,gmId:doc},doc),false);
 assert.equal(validQuotationConfiguration({enabled:true,documentId:doc,creatorIsGm:false},null),false);
});
const fields={documentType:'quotation',documentNumber:'',customerName:'QA customer',customerEmail:'customer@example.test',validity:'30 days',deliveryCommitment:'4 weeks',paymentTerms:'Net 30',verifiedBy:'Manual',verifiedByEmail:'manual@example.test',approvedBy:'Manual',approvedByEmail:'manual@example.test',currency:'PHP',lineDescription:'Item',lineQuantity:'1',lineUnitPrice:'1000000'};
const form={get:k=>fields[k]??'',getAll:k=>[fields[k]??'']};
test('automatic save parsing strips only legacy approver fields',()=>{
 const draft=parseTradeLinkDraftForm(form,{purpose:'save',automaticQuotationApproval:true,lineId:()=>doc});
 for(const key of ['verifiedBy','verifiedByEmail','approvedBy','approvedByEmail'])assert.equal(Object.hasOwn(draft,key),false);
 assert.equal(draft.customerName,fields.customerName);
 const view={...initialTradeLinkDraftView('quotation'),quotationConfiguration:{enabled:true,documentId:null,creatorIsGm:false}};
 const command=prepareTradeLinkDraftCommand(view,form,{documentId:()=>doc,lineId:()=>doc});
 assert.equal(command.automaticQuotationApproval,true);
 assert.equal(command.draft.approvedByEmail,undefined);
});
test('configured editor renders preview rather than manual reviewer fields',()=>{
 const view={...initialTradeLinkDraftView('quotation'),quotationConfiguration:{enabled:true,documentId:null,creatorIsGm:false}};
 const html=renderTradeLinkDraftWorkspace({detail:{board:{id:TRADELINK_BOARD_ID,workspace_id:ws,name:'TradeLink',description:'[APSYNTRA:MODULE:tradelink:v1]',status:'active'}},workspaceId:ws,view,canManage:true});
 assert.match(html,/data-tl-quotation-route-preview/);assert.doesNotMatch(html,/name="approvedByEmail"/);
});
test('automatic workspace save preserves financial and commercial data',async()=>{
 const workspace=new TradeLinkDraftWorkspace({auth:{},api:{}});
 let command;workspace.client={commit:async c=>(command=c,c)};
 await workspace.save({documentId:doc,draft:{documentType:'quotation',documentNumber:'',approvedByEmail:'manual@example.test',customerName:'QA'},automaticQuotationApproval:true});
 assert.equal(command.draft.approvedByEmail,undefined);assert.equal(command.draft.customerName,'QA');
});
for(const policy of policies){
 test('signed create receipt '+policy,()=>{
  const p=plan(policy,1),state=p.complete?'approved':'for-approval';
  const receipt={documentId:doc,boardItemId:item,documentNumber:'Q-011130',revision:1,state,operation:'create',idempotent:false,approvalPolicy:policy,quotationApproval:p};
  assert.equal(normalizeTradeLinkDomainReceipt(receipt,doc,'create',0,'for-approval',true),receipt);
  const bundle={documentId:doc,boardItemId:item,currentRevision:1,selected:{revision:1,approval_policy:policy,quotationApproval:p}};
  assert.ok(tradeLinkQuotationReceiptMatchesBundle(receipt,bundle));
  assert.equal(tradeLinkQuotationReceiptMatchesBundle(receipt,{...bundle,currentRevision:2}),false);
  assert.throws(()=>normalizeTradeLinkDomainReceipt({...receipt,quotationApproval:{...p,revision:2}},doc,'create',0,'for-approval',true));
 });
 test('signed submission receipt '+policy,()=>{
  const p=plan(policy,2),state=p.complete?'approved':'for-approval';
  const receipt={documentId:doc,boardItemId:item,revision:2,state,operation:'submit',from:'draft',approvalPolicy:policy,quotationApproval:p};
  assert.equal(normalizeTradeLinkSubmitReceipt(receipt,doc,'quotation',1),receipt);
  assert.throws(()=>normalizeTradeLinkSubmitReceipt({...receipt,quotationApproval:null},doc,'quotation',1));
 });
}
test('negative decision controls bind actual assigned identity and receipt',()=>{
 const p=plan('quotation-local-high-v1',2),stage='sales-head',actorId=p.assignments[0].actorId;
 const row={workflowState:'for-approval',revision:2,approvalPolicy:p.policy,quotationApproval:p,assignedStage:stage};
 assert.ok(quotationDecisionAvailable(row,actorId));assert.equal(quotationDecisionAvailable(row,doc),false);
 for(const action of ['reject','request-revision']){
  const reason='Synthetic reason',state=action==='reject'?'rejected':'revision-required';
  const receipt={documentId:doc,boardItemId:item,revision:2,stage,action,reason,state,recordedAt:at,idempotent:false};
  const expected={documentId:doc,expectedRevision:2,stage,action,reason};
  assert.equal(normalizeTradeLinkQuotationDecisionReceipt(receipt,expected),receipt);
  assert.throws(()=>normalizeTradeLinkQuotationDecisionReceipt({...receipt,stage:'gm'},expected));
 }
 assert.equal(quotationDecisionAvailable({...row,workflowState:'rejected'},actorId),false);
});

test('configured exempt quotation has one prospective approval panel and consistent Save messaging',()=>{
 const detail={board:{id:TRADELINK_BOARD_ID,workspace_id:ws,name:'TradeLink',description:'[APSYNTRA:MODULE:tradelink:v1]',status:'active'}};
 const view={...initialTradeLinkDraftView('quotation'),quotationConfiguration:{enabled:true,documentId:null,creatorIsGm:true}};
 const render=(actorEmail,actorModuleRole,documentStatus)=>renderTradeLinkDraftWorkspace({
  detail,workspaceId:ws,view:{...view,formValues:{...view.formValues,documentStatus}},
  canManage:true,actorId:doc,actorEmail,actorModuleRole
 });
 for(const status of ['for-approval','draft']){
  const html=render('asenagan@watchdogautomation.com.ph','General Manager',status);
  assert.equal((html.match(/data-tl-creator-approval-preview/g)||[]).length,1);
  assert.match(html,/No required approvals — creator exemption/);
  assert.match(html,/Explicit Draft selection keeps the document as Draft/);
  assert.match(html,/Not saved. Save requests approval-free completion/);
  assert.doesNotMatch(html,/data-tl-quotation-route-preview|Required approvers are assigned automatically|Not saved. Save creates a For Approval document/);
  assert.match(html,new RegExp('value="'+status+'" selected'));
 }
 for(const [email,role] of [['other@example.test','General Manager'],['asenagan@watchdogautomation.com.ph','User']]){
  const html=render(email,role,'for-approval');
  assert.match(html,/data-tl-quotation-route-preview/);
  assert.doesNotMatch(html,/data-tl-creator-approval-preview/);
  assert.match(html,/Required approvers are assigned automatically/);
 }
});
