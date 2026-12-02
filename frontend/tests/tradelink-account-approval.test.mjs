import test from 'node:test';
import assert from 'node:assert/strict';
import {
 DSENAGAN_MANAGEMENT_SINGLE_POLICY,GM_SALES_EXEMPT_POLICY,GM_CREATOR_APPROVAL_FREE_POLICY,
 STANDARD_APPROVAL_POLICY,requiredTradeLinkReviewStages,tradeLinkReviewEvidenceComplete
} from '../tradelink/approval-policy.js';
import {
 applyQuotationApprovalHierarchy,initialTradeLinkDraftView,parseTradeLinkDraftForm,
 prepareTradeLinkDraftCommand,renderTradeLinkDraftWorkspace
} from '../tradelink-draft-workspace.js';
import {renderTradeLinkQuotationPrint} from '../tradelink/quotation-print.js';
import {TRADELINK_BOARD_ID} from '../tradelink-board-items.js';

const time='2026-12-02T02:00:00Z';
const actorId='ffffffff-ffff-4fff-8fff-ffffffffffff';
const workspaceId='00000000-0000-4000-8000-000000000001';
const detail={board:{id:TRADELINK_BOARD_ID,workspace_id:workspaceId,name:'TradeLink',
 description:'[APSYNTRA:MODULE:tradelink:v1]',status:'active'},items:[],groups:[],columns:[]};
const fields=values=>({
 get:key=>values[key]??'',
 getAll:key=>key==='lineDescription'||key==='lineQuantity'||key==='lineUnitPrice'||
  key==='lineUnit'||key==='lineId'||key==='lineSerialNumber'||key==='lineKind'?
  [values[key]??'']: [values[key]??'']
});
const base={
 documentType:'quotation',documentNumber:'Q-ACCOUNT-01',customerName:'Synthetic client',
 customerEmail:'client@example.test',currency:'PHP',vatType:'12',
 paymentTerms:'Net 30',validity:'30 days',deliveryCommitment:'14 days',
 lineDescription:'Synthetic item',lineQuantity:'1',lineUnitPrice:'100',
 verifiedBy:'Forged supervisor',verifiedByEmail:'aacsenagan@watchdogautomation.com.ph',
 approvedBy:'Forged approver',approvedByEmail:'dsenagan@watchdogautomation.com.ph'
};

test('new policy requires only a real secondary Management review',()=>{
 assert.deepEqual(requiredTradeLinkReviewStages(DSENAGAN_MANAGEMENT_SINGLE_POLICY),['secondary']);
 assert.equal(tradeLinkReviewEvidenceComplete(DSENAGAN_MANAGEMENT_SINGLE_POLICY,null,time),true);
 assert.equal(tradeLinkReviewEvidenceComplete(DSENAGAN_MANAGEMENT_SINGLE_POLICY,time,time),false);
 assert.equal(tradeLinkReviewEvidenceComplete(DSENAGAN_MANAGEMENT_SINGLE_POLICY,null,null),false);
 assert.deepEqual(requiredTradeLinkReviewStages(STANDARD_APPROVAL_POLICY),['primary','secondary']);
 assert.deepEqual(requiredTradeLinkReviewStages(GM_SALES_EXEMPT_POLICY),['secondary']);
 assert.deepEqual(requiredTradeLinkReviewStages(GM_CREATOR_APPROVAL_FREE_POLICY),[]);
});

test('dsenagan quotation routing removes the supervisor and fixes asenagan as sole approver',()=>{
 const routed=applyQuotationApprovalHierarchy({...base},{singleApprovalPreview:true});
 assert.equal(Object.hasOwn(routed,'verifiedBy'),false);
 assert.equal(Object.hasOwn(routed,'verifiedByEmail'),false);
 assert.equal(routed.approvedBy,'Management');
 assert.equal(routed.approvedByEmail,'asenagan@watchdogautomation.com.ph');
 assert.equal(base.verifiedByEmail,'aacsenagan@watchdogautomation.com.ph');
 const forged=applyQuotationApprovalHierarchy({...base,approvedByEmail:'aacsenagan@watchdogautomation.com.ph'},
  {singleApprovalPreview:true});
 assert.equal(forged.approvedByEmail,'asenagan@watchdogautomation.com.ph');
});

test('dsenagan editor displays one required Management approver and no aacsenagan assignment',()=>{
 const html=renderTradeLinkDraftWorkspace({detail,workspaceId,view:initialTradeLinkDraftView('quotation'),
  canManage:true,canCreate:true,actorId,actorEmail:'dsenagan@watchdogautomation.com.ph',
  actorName:'Dsenagan'});
 assert.match(html,/Sales Supervisor approval — Not Required/);
 assert.match(html,/asenagan@watchdogautomation\.com\.ph/);
 assert.doesNotMatch(html,/aacsenagan@watchdogautomation\.com\.ph/);
 assert.match(html,/name="approvedByEmail" value="asenagan@watchdogautomation\.com\.ph"/);
 assert.doesNotMatch(html,/name="verifiedByEmail"/);
});

test('prepared dsenagan save omits primary assignment and pins Management approver',()=>{
 const command=prepareTradeLinkDraftCommand(initialTradeLinkDraftView('quotation'),fields(base),{
  actorId,actorEmail:'dsenagan@watchdogautomation.com.ph',
  documentId:()=> '99999999-9999-4999-8999-999999999991',lineId:()=> 'line-1'
 });
 assert.equal(command.singleApprovalPreview,true);
 assert.equal(Object.hasOwn(command.draft,'verifiedByEmail'),false);
 assert.equal(Object.hasOwn(command.draft,'verifiedBy'),false);
 assert.equal(command.draft.approvedByEmail,'asenagan@watchdogautomation.com.ph');
});

test('single-approval parser ignores forged reviewer fields and emits the canonical assignment',()=>{
 const parsed=parseTradeLinkDraftForm(fields(base),{purpose:'save',singleApprovalPreview:true,lineId:()=> 'line-1'});
 assert.equal(Object.hasOwn(parsed,'verifiedByEmail'),false);
 assert.equal(Object.hasOwn(parsed,'verifiedBy'),false);
 assert.equal(parsed.approvedByEmail,'asenagan@watchdogautomation.com.ph');
 assert.equal(parsed.approvedBy,'Management');
});

test('other creator and existing GM creator paths retain their prior UI behavior',()=>{
 const standard=renderTradeLinkDraftWorkspace({detail,workspaceId,
  view:initialTradeLinkDraftView('quotation'),canManage:true,actorEmail:'other@example.test'});
 assert.match(standard,/Primary approver — Sales Supervisor/);
 assert.match(standard,/aacsenagan@watchdogautomation\.com\.ph/);
 const gm=renderTradeLinkDraftWorkspace({detail,workspaceId,
  view:initialTradeLinkDraftView('quotation'),canManage:true,actorId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  actorEmail:'asenagan@watchdogautomation.com.ph',actorModuleRole:'General Manager'});
 assert.match(gm,/Reviewer approval — Not Applicable/);
 assert.doesNotMatch(gm,/dsenagan-management-single-v1/);
});

test('approved quotation print output identifies asenagan and marks supervisor review not required',()=>{
 const row={document_type:'quotation',document_number:'Q-ACCOUNT-01',revision:1,
  workflow_state:'approved',approval_policy:DSENAGAN_MANAGEMENT_SINGLE_POLICY,
  created_at:time,primary_reviewed_at:null,secondary_reviewed_at:time,
  content:{documentType:'quotation',documentNumber:'Q-ACCOUNT-01',
   verifiedByEmail:'',approvedBy:'Management',
   approvedByEmail:'asenagan@watchdogautomation.com.ph',items:[],currency:'PHP'}};
 const markup=renderTradeLinkQuotationPrint({row,
  company:{id:'watchdog-sales',name:'Watchdog Automation',address:'Cebu',
   email:'info@example.test',website:'example.test',tin:'TIN',phone:'+63 900 000 0000'},
  template:{id:'watchdog-sales-reference-v1',version:'1.42.0'},currency:'PHP',terms:''});
 assert.match(markup,/Sales Supervisor approval is not required/);
 assert.match(markup,/asenagan@watchdogautomation\.com\.ph/);
 assert.doesNotMatch(markup,/aacsenagan@watchdogautomation\.com\.ph/);
});
