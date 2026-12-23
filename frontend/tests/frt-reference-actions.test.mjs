import test from 'node:test';
import assert from 'node:assert/strict';
import {frtReferenceActions} from '../apps/FundTracker/registry-model.js';
import {projectFRTDetailMetadata} from '../frt-finance-workflow.js';
import {renderFRTFinanceReadOnly} from '../frt-finance-ui.js';
import {buildFRTRepeatDraft} from '../frt-request-wizard.js';
const id='33333333-3333-4333-8333-333333333333';
const row={requestId:id,title:'<script>bad</script>',voucher:'DV-1',status:'IN_PROGRESS',dateNeeded:'2026-12-11',filingStatus:'NOT_FILED'};
test('eight reference menu actions retain order, supported contracts and role gates',()=>{
 const a=frtReferenceActions(row,'GENERAL_MANAGER');
 assert.deepEqual(a.menu.map(x=>x.label),['View Details','View Attachments','Download All Attachments','Editable Disbursement Voucher','Repeat This Request','Edit Request','Archive Request','Delete Request']);
 assert.equal(a.menu[3].action,'frt-voucher-open');
 assert.equal(a.menu[6].action,'frt-archive-review');
 assert.equal(a.menu[4].action,'frt-ui-dialog');
 assert.equal(a.menu[4].section,'repeat');
 assert.equal(a.menu[4].disabled,false);
 assert.equal(a.menu[5].action,'frt-ui-dialog');
 assert.equal(a.menu[5].section,'edit');
 for(const i of [1,2]){assert.equal(a.menu[i].disabled,true);assert.equal(a.menu[i].action,'');}
 // Without the database's own answer, nobody can delete.
 assert.equal(a.menu[7].action,'frt-request-delete');assert.equal(a.menu[7].disabled,true);
 const viewer=frtReferenceActions(row,'REQUESTOR');
 assert.equal(viewer.menu[5].disabled,true);
 assert.equal(viewer.menu[6].disabled,true);
 assert.equal(a.quick[1].disabled,true);
});
test('metadata projection rejects mismatched scope and excludes unrelated voucher fields',()=>{
 const scope={requestId:id,workspaceId:'workspace',companyCode:'WASS'};
 const raw={voucher_no:'DV-1',title:row.title,date_needed:row.dateNeeded,voucher:{requestId:id,workspaceId:'workspace',company:{code:'WASS'},voucherNumber:'DV-1',title:row.title,dateNeeded:row.dateNeeded,preparedBy:'Test Requestor',fundSource:'Test Account',items:[{category:'Office'},{category:'Office'}],bankAccount:'private'}};
 assert.deepEqual(projectFRTDetailMetadata(raw,scope),{requestor:'Test Requestor',fundSource:'Test Account',categories:['Office']});
 assert.equal(projectFRTDetailMetadata(raw,{...scope,companyCode:'PSTI'}),null);
});
test('details render escaped signed values and preserve bank and discussion semantics',()=>{
 const result={status:'PASS',role:'GENERAL_MANAGER',companyCode:'WASS',companies:[{code:'WASS',name:'WASS'}],requests:[row],summary:{total_requests:1,pending:0,in_progress:1,completed:0,pending_liquidation_count:0}};
 const html=renderFRTFinanceReadOnly({result,selectedRequestId:id,detailResult:{status:'PASS',detail:{...row,workflow:[]},presentation:{requestor:'<script>bad</script>',fundSource:'Test Account',categories:['Office']}}});
 for(const label of ['Fund Request Details','Fund Request Information','Fund Release &amp; Transfer','Activity Timeline','Add Comment','Export Audit Trail','Approve for Release','GM Approval Notes','Post Comment','Test Account','Office'])assert.ok(html.includes(label),label);
 assert.match(html,/role="dialog" aria-modal="true"/);
 assert.doesNotMatch(html,/<script>bad<\/script>/);
 assert.match(html,/GM verification is not proof of bank transfer/);
 assert.match(html,/No recorded bank execution/);
 assert.match(html,/data-frt-detail-comment/);
});

test('repeat draft copies supported new-request fields, not payment identifiers or lifecycle',()=>{
 const voucher={company:{code:'PSTI'},voucherNumber:'OLD-VOUCHER',requestId:id,
  department:'Operations',fundSource:'Cash in Bank',description:'Office supplies',
  payee:'Example Supplier',payeeBank:'BPI',recipientAccount:'do-not-copy',
  dateNeeded:'2026-11-01',requestStatus:'DONE',financeApproval:{approvedBy:'Finance'},
  requestReference:{orderIntakeNo:'OI-001',checkNo:'OLD-CHECK'},
  items:[{category:'Office',amount:'100.50'},{category:'Freight',amount:'20.00'}]};
 const draft=buildFRTRepeatDraft(voucher,'2026-12-11');
 assert.deepEqual(draft,{companyCode:'PSTI',requestDate:'2026-12-11',dateNeeded:'',
  fundSource:'Cash in Bank',department:'Operations',description:'Office supplies',
  orderIntakeNo:'OI-001',recipientName:'Example Supplier',recipientBank:'BPI',
  checkNo:'',items:[{category:'Office',amount:'100.50'},{category:'Freight',amount:'20.00'}],step:1});
 assert.equal(buildFRTRepeatDraft({...voucher,items:[]},'2026-12-11'),null);
 assert.equal(buildFRTRepeatDraft({...voucher,items:[{category:'Office',amount:'0'}]},'2026-12-11'),null);
});

test('transfer confirmation uses the same primary style as release approval without changing its action',()=>{
 const result={status:'PASS',role:'FINANCE_APPROVER',companyCode:'WASS',companies:[{code:'WASS',name:'WASS'}],requests:[row],summary:{total_requests:1,pending:0,in_progress:1,completed:0,pending_liquidation_count:0}};
 const html=renderFRTFinanceReadOnly({result,selectedRequestId:id,detailResult:{status:'PASS',detail:{...row,workflow:[],gmApprovalRequired:false,financeApproved:true,financeApprovedAt:'2026-12-16T00:00:00Z',transferConfirmed:false,transferConfirmedAt:null},bankRelease:{recorded:false,eligible:true,source:'NO_BANK_EXECUTION',executedAt:null,deadlineAt:null}}});
 assert.match(html,/<button type="button" class="primary frt-reference-primary" data-action="frt-bank-record" data-request-id="33333333-3333-4333-8333-333333333333">/);
 assert.match(html,/data-frt-finance-release-note>Release authorized by Finance\. GM approval is not required\./);
 assert.doesNotMatch(html,/GM Approval Notes|data-frt-action="transfer"|>Approve for Release<\/button>/);
 assert.doesNotMatch(html,/class="secondary" data-action="frt-bank-record"/);
});

test('release presentation follows the signed policy, preserving GM and unknown-policy workflows',()=>{
 const result={status:'PASS',role:'FINANCE_APPROVER',companyCode:'WASS',companies:[{code:'WASS',name:'WASS'}],requests:[row],summary:{total_requests:1,pending:0,in_progress:1,completed:0,pending_liquidation_count:0}};
 const pending={...row,status:'PENDING_APPROVAL',financeApproved:false,financeApprovedAt:null,transferConfirmed:false,transferConfirmedAt:null};
 const approved={...pending,status:'DONE',financeApproved:true,financeApprovedAt:'2026-12-16T00:00:00Z'};
 const bank={recorded:false,eligible:false,source:'NO_BANK_EXECUTION',executedAt:null,deadlineAt:null};
 const render=(state,policy,evidence=bank,workflow=[])=>renderFRTFinanceReadOnly({result,selectedRequestId:id,detailResult:{status:'PASS',detail:{...state,gmApprovalRequired:policy,workflow},bankRelease:evidence}});
 const lowPending=render(pending,false,bank,[{code:'approve',candidate:true,label:'Finance approval'}]);
 assert.match(lowPending,/Approve Fund Request/);
 assert.match(lowPending,/GM approval is not required for this request/);
 assert.doesNotMatch(lowPending,/Release authorized by Finance|GM Approval Notes|data-action="frt-bank-record"/);
 for(const policy of [true,undefined]){
  const high=render(approved,policy);
  assert.match(high,/GM Approval Notes/);
  assert.match(high,/>Approve for Release<\/button>/);
  assert.doesNotMatch(high,/Release authorized by Finance|data-action="frt-bank-record"/);
 }
 const lowReleased=render(approved,false,{recorded:true,source:'STAFF_RECORDED_BANK_EVIDENCE',executedAt:'2026-12-16T01:00:00Z',deadlineAt:'2026-12-19T01:00:00Z',confirmationDetails:'Recorded test evidence'});
 assert.match(lowReleased,/Release authorized by Finance/);
 assert.doesNotMatch(lowReleased,/GM Approval Notes|data-action="frt-bank-record"/);
});
