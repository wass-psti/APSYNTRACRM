import test from 'node:test';
import assert from 'node:assert/strict';
import {quotationRequiredStages} from '../tradelink/quotation-approval-projection.js';
import {savedReviewRow,savedReviewMetadata,reviewStageAvailable,reviewStageOriginalAt,reviewStageLatestAt,verifiedReviewOutcome} from '../tradelink/review-state.js';
import {renderTradeLinkQuotationPrint} from '../tradelink/quotation-print.js';
const original='2026-12-11T06:00:00Z',latest='2026-12-11T07:00:00Z';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const policy='quotation-local-high-v1';
function fixture(approved=false){
 const assignments=quotationRequiredStages(policy).map((stage,i)=>({stage,actorId:id(i+10),assignedName:'Synthetic '+stage,assignedEmail:stage+'@example.test',recordedAt:approved||i===0?original:null,latestValidation:i===0?{requestId:id(20),recordedAt:latest}:null}));
 const plan={policy,revision:2,phpTotalCentavos:'100000000',complete:approved,assignments,decision:null};
 const record={id:id(1),board_id:id(2),workspace_id:id(3),board_item_id:id(4),document_number:'Q-011130',document_type:'quotation',revision:2,workflow_state:approved?'approved':'for-approval',archived_at:null,deleted_at:null,created_at:original,approval_policy:policy,quotationApproval:plan,content:{documentType:'quotation',documentNumber:'Q-011130',customerName:'Synthetic customer',currency:'PHP',items:[]}};
 const bundle={historyAvailable:true,documentId:record.id,boardItemId:record.board_item_id,currentRevision:2,selected:record,revisions:[{revision:2,current:true,approved,approvalPolicy:policy,primaryAt:null,secondaryAt:null,repeatValidation:true,quotationApproval:plan}]};
 const metadata=savedReviewMetadata(record,bundle);
 return {record,plan,bundle,metadata};
}
test('saved signed assignment uses account UUID and supports repeat validation',()=>{
 const f=fixture();assert.ok(f.metadata);
 const row=savedReviewRow(f.record,f.metadata,'ignored@example.test',id(10));
 assert.equal(row.assignedStage,'sales-head');
 assert.ok(reviewStageAvailable(row,'sales-head'));
 assert.equal(reviewStageOriginalAt(row,'sales-head'),original);
 assert.equal(reviewStageLatestAt(row,'sales-head'),latest);
 assert.equal(reviewStageAvailable(row,'primary'),false);
 assert.equal(savedReviewRow(f.record,f.metadata,'sales-head@example.test',id(99)).assignedStage,null);
});
test('saved revision denies stale and unbound approval metadata',()=>{
 const f=fixture();const stale={...f.metadata,revision:1};
 assert.equal(reviewStageAvailable(savedReviewRow(f.record,stale,'sales-head@example.test',id(10)),'sales-head'),false);
});
test('verified signed readback binds dynamic stage and latest request',()=>{
 const f=fixture();const before=savedReviewRow(f.record,f.metadata,'',id(10));
 const stages={documentId:f.record.id,revision:2,state:'for-approval',approvalPolicy:policy,quotationApproval:f.plan};
 const receipt={documentId:f.record.id,boardItemId:f.record.board_item_id,revision:2,stage:'sales-head',approvalPolicy:policy,recordedAt:original,state:'for-approval',latestValidation:{requestId:id(20),recordedAt:latest}};
 const args={before,after:{record:f.record,reviewStages:f.metadata},stages,stage:'sales-head',actorId:id(10),receipt,requestId:id(20)};
 assert.ok(verifiedReviewOutcome(args));
 assert.equal(verifiedReviewOutcome({...args,actorId:id(99)}),false);
 assert.equal(verifiedReviewOutcome({...args,receipt:{...receipt,latestValidation:{requestId:id(20),recordedAt:original}}}),false);
});
const print=record=>renderTradeLinkQuotationPrint({row:record,company:{id:'watchdog-sales',name:'Synthetic company',address:'Synthetic address',email:'test@example.test',website:'example.test',tin:'QA'},template:{id:'qa-template',version:'qa'},currency:'PHP',terms:'',legacyDefaulted:false,creatorName:'Synthetic creator'});
test('actual quotation print includes four immutable names and designations',()=>{
 const f=fixture(true);f.plan.assignments[0].assignedName='<script>synthetic</script>';
 const markup=print(f.record);
 assert.match(markup,/Sales Department Head/);assert.match(markup,/R&amp;D Department Head/);
 assert.match(markup,/iFab Department Head/);assert.match(markup,/General Manager/);
 assert.match(markup,/&lt;script&gt;synthetic&lt;\/script&gt;/);assert.doesNotMatch(markup,/<script>/);
 assert.equal((markup.match(/Recorded approval on/g)||[]).length,4);
 assert.match(markup,/tl-official-approval-stamp is-approved/);
 assert.match(markup,/Electronic PDF approval and issuance have NOT been verified/);
});
test('pending print cannot mark incomplete evidence approved',()=>{
 const f=fixture();
 assert.match(print(f.record),/tl-official-approval-stamp is-not-approved/);
 assert.throws(()=>print({...f.record,workflow_state:'approved'}),/approval evidence/i);
});
