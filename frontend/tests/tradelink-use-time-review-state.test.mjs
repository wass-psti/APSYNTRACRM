import test from 'node:test';
import assert from 'node:assert/strict';
import {savedReviewAssignee,savedReviewMetadata,savedReviewRow,reviewStageAvailable,verifiedReviewOutcome,readCurrentReview} from '../tradelink/review-state.js';
import {renderTradeLinkDraftWorkspace,initialTradeLinkDraftView,renderTradeLinkDocumentRepository} from '../tradelink-draft-workspace.js';
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',item='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const workspace='cccccccc-cccc-4ccc-8ccc-cccccccccccc',actor='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const board='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88',stamp='2026-11-20T08:00:00.000000+00:00';
const primary='aacsenagan@watchdogautomation.com.ph',secondary='asenagan@watchdogautomation.com.ph';
const policies=['standard-dual-v1','gm-sales-supervisor-exempt-v1','dsenagan-management-single-v1','gm-creator-approval-free-v1'];
const fields={quotation:['verifiedByEmail','approvedByEmail'],po:['verifiedBy','approvedBy'],
 esi:['verifiedBy','approvedBy'],packing:['verifiedBy','approvedBy'],delivery:['checkedBy','deliveredBy'],payment:['receivedBy','verifiedBy']};
const detail={board:{id:board,workspace_id:workspace,name:'TradeLink',status:'active',description:'[APSYNTRA:MODULE:tradelink:v1]'},items:[],groups:[],columns:[]};
function fixture(type='quotation',policy=policies[0],state='for-approval',primaryAt=null,secondaryAt=null){
 const [p,s]=fields[type];
 const record={id,board_id:board,workspace_id:workspace,board_item_id:item,document_number:'QA-REVIEW',document_type:type,
  revision:2,workflow_state:state,archived_at:null,deleted_at:null,created_by:actor,created_at:stamp,updated_at:stamp,
  content:{documentType:type,documentNumber:'QA-REVIEW',[p]:policy===policies[2]||policy===policies[3]?'':primary,[s]:policy===policies[3]?'':secondary,items:[]}};
 const meta={current:true,revision:2,approvalPolicy:policy,primaryAt,secondaryAt,approved:state==='approved'};
 const bundle={historyAvailable:true,documentId:id,boardItemId:item,currentRevision:2,selected:{...record},revisions:[meta]};
 const reviewStages=savedReviewMetadata(record,bundle);
 return {record,bundle,reviewStages};
}
function editor(f,actorEmail,extra={}){
 return renderTradeLinkDraftWorkspace({detail,workspaceId:workspace,canCreate:true,actorId:actor,actorEmail,
  view:{...initialTradeLinkDraftView(f.record.document_type),mode:'edit',status:'AUTHORIZED_READ',canEditExisting:true,
   selected:{documentId:id,record:f.record},reviewStages:f.reviewStages,...extra}});
}
function enabled(html,stage){
 return (html.match(/<button[^>]*data-tl-review-stage="[^"]+"[^>]*>/g)||[]).some(tag=>
  tag.includes('data-tl-review-stage="'+stage+'"')&&!/\sdisabled(?:\s|=|>)/.test(tag)&&!tag.includes(' hidden'));
}
for(const type of Object.keys(fields)){
 test(type+' saved assignment and stage eligibility',()=>{
  const f=fixture(type),p=savedReviewRow(f.record,f.reviewStages,primary),s=savedReviewRow(f.record,f.reviewStages,secondary);
  assert.equal(savedReviewAssignee(f.record,'primary'),primary);
  assert.equal(reviewStageAvailable(p,'primary'),true);
  assert.equal(reviewStageAvailable(s,'secondary'),true);
  assert.equal(reviewStageAvailable(p,'secondary'),false);
  assert.equal(reviewStageAvailable(savedReviewRow(f.record,f.reviewStages,'other@example.test'),'primary'),false);
  assert.equal(enabled(editor(f,primary),'primary'),true);
  assert.match(editor(f,primary),/<button[^>]*data-tl-use-time-now=""[^>]*data-tl-review-stage="primary"/);
  assert.equal(enabled(editor(f,secondary),'secondary'),true);
  const recorded=fixture(type,policies[0],'for-approval',stamp);
  assert.equal(enabled(editor(recorded,primary),'primary'),false);
  assert.equal(enabled(editor(recorded,secondary),'secondary'),true);
  const approved=fixture(type,policies[0],'approved',stamp,stamp);
  assert.equal(enabled(editor(approved,primary),'primary'),false);
  assert.equal(enabled(editor(approved,secondary),'secondary'),false);
 });
}
for(const policy of policies){
 test(policy+' editor and repository policy agree',()=>{
  const f=fixture('quotation',policy,policy===policies[3]?'approved':'for-approval');
  for(const [email,stage] of [[primary,'primary'],[secondary,'secondary']]){
   const row=savedReviewRow(f.record,f.reviewStages,email);
   const expected=policy===policies[0]||policy!==policies[3]&&stage==='secondary';
   assert.equal(reviewStageAvailable(row,stage),expected);
   assert.equal(enabled(editor(f,email),stage),expected);
   const html=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,canReview:true,actorEmail:email,
    view:{...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',sharedVisibility:true,rows:[{...row,documentType:'quotation',createdAt:stamp,updatedAt:stamp}]}});
   assert.equal(html.includes('data-action="tradelink-document-review-stage"'),expected);
   assert.equal(html.includes('data-tl-use-time-now=""'),expected);
  }
 });
}
test('missing or stale metadata, unknown policy, archived/deleted and unsaved revisions are not actionable',()=>{
 const f=fixture();
 for(const meta of [null,{...f.reviewStages,revision:1},{...f.reviewStages,documentId:item},{...f.reviewStages,approvalPolicy:'unknown'}]){
  assert.equal(reviewStageAvailable(savedReviewRow(f.record,meta,primary),'primary'),false);
  assert.equal(enabled(editor({...f,reviewStages:meta},primary),'primary'),false);
 }
 for(const record of [{...f.record,archived_at:stamp},{...f.record,deleted_at:stamp}]){
  assert.equal(reviewStageAvailable(savedReviewRow(record,f.reviewStages,primary),'primary'),false);
 }
 assert.equal(enabled(editor(f,primary,{unsavedChanges:true}),'primary'),false);
 assert.equal(enabled(editor(f,primary,{busy:true}),'primary'),false);
 assert.equal(enabled(editor(f,primary,{formValues:{approvedByEmail:primary},unsavedChanges:true}),'secondary'),false);
 assert.equal(savedReviewMetadata(f.record,{...f.bundle,currentRevision:3}),null);
 assert.equal(savedReviewMetadata(f.record,{...f.bundle,boardItemId:id}),null);
 assert.equal(savedReviewMetadata(f.record,{...f.bundle,historyAvailable:false}),null);
});
test('concurrent approval and lost receipt reconcile exact persisted actor and revision, not a newer revision',()=>{
 const f=fixture(),before=savedReviewRow(f.record,f.reviewStages,primary),after=fixture('quotation',policies[0],'approved',stamp,stamp);
 const stages={...after.reviewStages,primary:{actorId:actor,assignedEmail:primary,recordedAt:stamp}};
 const receipt={documentId:id,boardItemId:item,revision:2,stage:'primary',approvalPolicy:policies[0],recordedAt:stamp,state:'for-approval'};
 const args={before,after,stages,stage:'primary',actorId:actor,receipt};
 assert.equal(verifiedReviewOutcome(args),true);
 assert.equal(verifiedReviewOutcome({...args,receipt:null}),true);
 assert.equal(verifiedReviewOutcome({...args,actorId:item}),false);
 assert.equal(verifiedReviewOutcome({...args,receipt:{...receipt,revision:1}}),false);
 assert.equal(verifiedReviewOutcome({...args,after:{...after,record:{...after.record,revision:3}}}),false);
 assert.equal(verifiedReviewOutcome({...args,stages:{...stages,primary:{...stages.primary,recordedAt:'2026-11-21T00:00:00Z'}}}),false);
});
test('signed read context uses live state plus exact current revision metadata',async()=>{
 const f=fixture('quotation',policies[2]);
 const calls=[];
 const result=await readCurrentReview({read:async doc=>{calls.push(['read',doc]);return f.record;},
  revisionBundle:async doc=>{calls.push(['revisionBundle',doc]);return f.bundle;}},id);
 assert.deepEqual(calls,[['read',id],['revisionBundle',id]]);
 assert.equal(result.reviewStages.approvalPolicy,policies[2]);
 assert.equal(reviewStageAvailable(savedReviewRow(result.record,result.reviewStages,primary),'primary'),false);
});

test('activated repeat validation preserves original evidence and supports each assigned document type',()=>{
 const latest='2026-11-20T09:10:11.000000+00:00',requestId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
 for(const type of Object.keys(fields)){
  for(const state of ['for-approval','approved']){
   const f=fixture(type,policies[0],state,stamp,state==='approved'?stamp:null);
   f.bundle.revisions[0]={...f.bundle.revisions[0],repeatValidation:true,
    latestPrimary:{requestId,recordedAt:latest}};
   f.reviewStages=savedReviewMetadata(f.record,f.bundle);
   const row=savedReviewRow(f.record,f.reviewStages,primary);
   assert.equal(row.primaryAt,stamp);
   assert.equal(row.latestPrimary.recordedAt,latest);
   assert.equal(enabled(editor(f,primary),'primary'),true);
   assert.equal(enabled(editor(f,secondary),'primary'),false);
   assert.equal(enabled(editor(f,primary,{busy:true}),'primary'),false);
   const html=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,canReview:true,actorEmail:primary,
    view:{...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',sharedVisibility:true,rows:[{...row,documentType:type,createdAt:stamp,updatedAt:stamp}]}});
   assert.match(html,/Latest validation:/);
   assert.match(html,/data-action="tradelink-document-review-stage"/);
   const stages={...f.reviewStages,primary:{...f.reviewStages.primary,actorId:actor,assignedEmail:primary}};
   const args={before:row,after:{record:f.record,reviewStages:f.reviewStages},stages,stage:'primary',actorId:actor,receipt:null,requestId};
   assert.equal(verifiedReviewOutcome(args),true);
   assert.equal(verifiedReviewOutcome({...args,requestId:item}),false);
  }
 }
});
test('activated repeat validation still honors all revision policies and original approvals',()=>{
 for(const policy of policies){
  const f=fixture('quotation',policy,'approved',policy===policies[0]?stamp:null,policy===policies[3]?null:stamp);
  f.bundle.revisions[0].repeatValidation=true;
  f.reviewStages=savedReviewMetadata(f.record,f.bundle);
  assert.equal(reviewStageAvailable(savedReviewRow(f.record,f.reviewStages,primary),'primary'),policy===policies[0]);
  assert.equal(reviewStageAvailable(savedReviewRow(f.record,f.reviewStages,secondary),'secondary'),policy!==policies[3]);
 }
 const invalid=fixture('quotation',policies[0],'approved',null,stamp);
 invalid.bundle.revisions[0].repeatValidation=true;
 assert.equal(reviewStageAvailable(savedReviewRow(invalid.record,savedReviewMetadata(invalid.record,invalid.bundle),primary),'primary'),false);
});
