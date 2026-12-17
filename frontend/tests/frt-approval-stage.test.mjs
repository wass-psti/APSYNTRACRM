import test from 'node:test';
import assert from 'node:assert/strict';
import {projectFRTApprovalStage} from '../apps/FundTracker/approval-stage.js';

const pending = {status:'PENDING_APPROVAL',financeApproved:false,financeApprovedAt:null,transferConfirmed:false,transferConfirmedAt:null};
const finance = {...pending,status:'DONE',financeApproved:true,financeApprovedAt:'2026-11-30T00:00:00Z'};
const gm = {...finance,transferConfirmed:true,transferConfirmedAt:'2026-12-01T00:00:00Z'};
const noBank = {recorded:false,source:'NO_BANK_EXECUTION',executedAt:null,deadlineAt:null};
const bank = {recorded:true,source:'STAFF_RECORDED_BANK_EVIDENCE',executedAt:'2026-12-02T00:00:00Z',deadlineAt:'2026-12-05T00:00:00Z'};

test('legacy DONE after finance does not mean released',()=>{
  assert.equal(projectFRTApprovalStage(pending,noBank),'pending_finance_approval');
  assert.equal(projectFRTApprovalStage(finance,noBank),'pending_gm_approval');
  assert.equal(projectFRTApprovalStage(gm,noBank),'approved_for_release');
  assert.equal(projectFRTApprovalStage(gm,bank),'released');
});
test('unknown or contradictory bank evidence never implies release',()=>{
  assert.equal(projectFRTApprovalStage(gm,null),null);
  assert.equal(projectFRTApprovalStage(gm,{...bank,source:'UNKNOWN'}),null);
  assert.equal(projectFRTApprovalStage(gm,{...bank,deadlineAt:'2026-12-03T00:00:00Z'}),null);
  assert.equal(projectFRTApprovalStage(finance,bank),null);
  assert.equal(projectFRTApprovalStage(gm,{...bank,executedAt:'2026-11-29T23:59:59Z',deadlineAt:'2026-12-02T23:59:59Z'}),null);
  assert.equal(projectFRTApprovalStage(gm,{...bank,executedAt:'2026-11-30T23:59:59Z',deadlineAt:'2026-12-03T23:59:59Z'}),null);
  assert.equal(projectFRTApprovalStage({...gm,transferConfirmedAt:'2026-11-29T00:00:00Z'},bank),null);
  assert.equal(projectFRTApprovalStage({...pending,transferConfirmed:true},noBank),null);
});
test('terminal and blocked states are preserved',()=>{
  assert.equal(projectFRTApprovalStage({...pending,status:'REJECTED'},noBank),'rejected');
  assert.equal(projectFRTApprovalStage({...pending,status:'BLOCKED'},noBank),'blocked');
  assert.equal(projectFRTApprovalStage({...gm,status:'CLOSED'},bank),'closed');
  assert.equal(projectFRTApprovalStage({...gm,status:'CLOSED'},noBank),null);
});
test('partial liquidation does not change the recorded release stage',()=>{
  assert.equal(projectFRTApprovalStage({...gm,liquidationSettled:false,liquidationStatus:'APPROVED'},bank),'released');
});

test('request details present evidence-based stages and retain signed action routing',async()=>{
  const {renderFRTFinanceReadOnly}=await import('../frt-finance-ui.js');
  const id='11111111-1111-4111-8111-111111111111';
  const result={status:'PASS',companyCode:'WASS',role:'FINANCE_APPROVER',companies:[{code:'WASS',name:'WASS'}],summary:{total_requests:1,completed:0,in_progress:0,pending:1,pending_liquidation_count:0},requests:[{requestId:id,title:'Test request',voucher:'DV-WASS-2026-001',dateNeeded:'2026-12-01',status:'PENDING_APPROVAL',filingStatus:'NOT_FILED'}]};
  const render=(state,evidence,workflow=[])=>renderFRTFinanceReadOnly({result,selectedRequestId:id,detailResult:{status:'PASS',detail:{...state,voucher:'DV-WASS-2026-001',title:'Test request',dateNeeded:'2026-12-01',liquidationStatus:'NOT_SUBMITTED',liquidationSettled:false,closed:false,workflow},bankRelease:evidence},view:'tracker'});
  const html=render(pending,noBank,[{code:'approve',label:'Finance approval',candidate:true}]);
  assert.match(html,/data-frt-approval-stage="pending_finance_approval"/);
  assert.match(html,/Finance Approval Required/);
  assert.match(html,/Approve &amp; Endorse to GM/);
  const primary='<button type="button" class="primary frt-reference-primary"';
  assert.ok(html.includes(primary+' data-action="frt-finance-action" data-request-id="'+id+'" data-frt-action="approve">'));
  assert.ok(html.includes(primary+' disabled>'));
  const gmEligible=render(finance,noBank,[{code:'transfer',label:'GM approval',candidate:true}]);
  assert.ok(gmEligible.includes(primary+' data-action="frt-finance-action" data-request-id="'+id+'" data-frt-action="transfer">'));

  assert.doesNotMatch(render(pending,noBank),/Finance Approval Required/);
  assert.match(render(finance,noBank),/data-frt-approval-stage="pending_gm_approval"/);
  assert.match(render(gm,noBank),/data-frt-approval-stage="approved_for_release"/);
  assert.match(render(gm,bank),/data-frt-approval-stage="released"/);
  assert.match(render(gm,null),/data-frt-approval-stage="unknown"/);
});

test('registry stage filters preserve labels, company scope and legacy rows',async()=>{
 const {projectFundTrackerRegistry,registryStatusLabel,registryStatusTone}=await import('../apps/FundTracker/registry-model.js');
 const stages=['pending_finance_approval','pending_gm_approval','approved_for_release','released'];
 const labels=['Pending Finance Approval','Pending GM Approval','Approved for Release','Released'];
 const rows=stages.map((approvalStage,i)=>({requestId:String(i),companyCode:'WASS',status:i===0?'PENDING_APPROVAL':i===3?'DONE':'IN_PROGRESS',approvalStage}));
 const legacy={requestId:'legacy',companyCode:'WASS',status:'DONE'};
 const unknown={requestId:'unknown',companyCode:'WASS',status:'DONE',approvalStage:'unknown'};
 const foreign={...rows[3],requestId:'foreign',companyCode:'PSTI'};
 const result={companyCode:'WASS',companies:[{code:'WASS'},{code:'PSTI'}],requests:[...rows,legacy,unknown]};
 for(let i=0;i<stages.length;i++){
  const m=projectFundTrackerRegistry({result,statusFilter:stages[i]});
  assert.deepEqual(m.filteredRows,[rows[i]]);
  assert.equal(m.uniqueStatusOptions.find(x=>x[0]===stages[i])[1],labels[i]);
  assert.equal(registryStatusLabel(rows[i]),labels[i]);
 }
 assert.notEqual(registryStatusLabel(legacy),'Released');
 assert.equal(registryStatusLabel(unknown),'Approval stage unavailable');
 assert.notEqual(registryStatusTone(unknown),'completed');
 const unified=projectFundTrackerRegistry({result:{...result,register:{status:'PASS',requests:[...result.requests,foreign]}},statusFilter:'released'});
 assert.deepEqual(unified.filteredRows,[rows[3],foreign]);
});


test('explicit Finance-only policy authorizes release without fictitious GM evidence',()=>{
  const low={...finance,gmApprovalRequired:false};
  assert.equal(projectFRTApprovalStage({...pending,gmApprovalRequired:false},noBank),'pending_finance_approval');
  assert.equal(projectFRTApprovalStage(low,noBank),'approved_for_release');
  assert.equal(projectFRTApprovalStage(low,bank),'released');
  assert.equal(projectFRTApprovalStage({...low,status:'CLOSED'},bank),'closed');
  assert.equal(projectFRTApprovalStage(low,null),null);
  assert.equal(projectFRTApprovalStage(low,{...bank,executedAt:'2026-11-29T00:00:00Z',deadlineAt:'2026-12-02T00:00:00Z'}),null);
  assert.equal(projectFRTApprovalStage(low,{...bank,deadlineAt:'2026-12-03T00:00:00Z'}),null);
});
test('GM-required and unknown policy retain existing approval evidence requirements',()=>{
  assert.equal(projectFRTApprovalStage({...finance,gmApprovalRequired:true},noBank),'pending_gm_approval');
  assert.equal(projectFRTApprovalStage({...finance,gmApprovalRequired:true},bank),null);
  assert.equal(projectFRTApprovalStage(finance,noBank),'pending_gm_approval');
  assert.equal(projectFRTApprovalStage({...finance,gmApprovalRequired:'false'},noBank),null);
  assert.equal(projectFRTApprovalStage({...gm,gmApprovalRequired:true},bank),'released');
  assert.equal(projectFRTApprovalStage({...gm,gmApprovalRequired:false},bank),'released');
});
