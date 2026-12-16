import test from 'node:test';
import assert from 'node:assert/strict';
import {projectFRTApprovalStage} from '../apps/FundTracker/approval-stage.js';

const pending = {status:'PENDING_APPROVAL',financeApproved:false,transferConfirmed:false};
const finance = {...pending,status:'DONE',financeApproved:true};
const gm = {...finance,transferConfirmed:true};
const noBank = {recorded:false,source:'NO_BANK_EXECUTION',executedAt:null,deadlineAt:null};
const bank = {recorded:true,source:'STAFF_RECORDED_BANK_EVIDENCE',executedAt:'2026-12-01T00:00:00Z',deadlineAt:'2026-12-04T00:00:00Z'};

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
