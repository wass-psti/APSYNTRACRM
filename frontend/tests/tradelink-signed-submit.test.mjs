import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TradeLinkDomainClient,TL03_WORKFLOW_SUBMIT_ENABLED,
 normalizeTradeLinkSubmitReceipt} from '../tradelink-domain-client.js';
import {TRADELINK_BOARD_ID} from '../tradelink-board-items.js';
import {initialTradeLinkDraftView,renderTradeLinkDocumentRepository,tradeLinkDraftSaveFailureMessage} from '../tradelink-draft-workspace.js';

const board=TRADELINK_BOARD_ID;
const documentId='17fb2227-a0b0-4ff0-9e58-105640d719a7';
const item='8dea0a2f-e8f2-4a16-aacd-fe370bfd7f10';
const ws='00000000-0000-4000-8000-000000000001';
const receipt={documentId,boardItemId:item,revision:6,state:'submitted',operation:'submit',from:'draft'};
const detail={board:{id:board,workspace_id:ws,name:'TradeLink',
 status:'active',description:'[APSYNTRA:MODULE:tradelink:v1]'},items:[],groups:[],columns:[]};

test('source submission receipt increments revision and enforces the module-specific destination',()=>{
 assert.deepEqual(normalizeTradeLinkSubmitReceipt(receipt,documentId,'quotation',5),receipt);
 assert.equal(normalizeTradeLinkSubmitReceipt({...receipt,state:'completed'},
  documentId,'packing',5).state,'completed');
 for(const wrong of [
  {...receipt,state:'approved'}, // never infer an authorized approval
  {...receipt,revision:5}, // revision must advance
  {...receipt,documentId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'},
  {...receipt,boardItemId:'wrong'},
  {...receipt,operation:'update'}, {...receipt,from:'submitted'}
 ])assert.throws(()=>normalizeTradeLinkSubmitReceipt(wrong,documentId,'quotation',5),/mismatch/);
 assert.throws(()=>normalizeTradeLinkSubmitReceipt(receipt,documentId,'packing',5),/mismatch/);
 assert.throws(()=>normalizeTradeLinkSubmitReceipt(receipt,documentId,'invalid',5),/mismatch/);
});
test('activated Submit requires a signed manager session and calls the exact installed RPC',async()=>{
 assert.equal(TL03_WORKFLOW_SUBMIT_ENABLED,true);
 const actor='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
 const calls=[];
 const client=new TradeLinkDomainClient({
  auth:{userId:actor,getVerifiedUser:async()=>({id:actor})},
  api:{
   context:async()=>({user_id:actor,workspace_id:ws,profile:{status:'active'}}),
   allowed:async(id,capability)=>{assert.equal(id,board);assert.equal(capability,'manage');return true;},
   boardCached:async()=>({board:detail.board}),
   rpc:async(name,args)=>{calls.push({name,args});return receipt;}
  }
 });
 assert.deepEqual(await client.submit({
  documentId,expectedRevision:5,documentType:'quotation',fromState:'draft'}),receipt);
 assert.deepEqual(calls,[{name:'tl03_document_submit',args:{
  p_board_id:board,p_document_id:documentId,p_expected_revision:5}}]);
 for(const invalid of [
  {documentId:'invalid',expectedRevision:5,documentType:'quotation'},
  {documentId,expectedRevision:5,documentType:'quotation',fromState:'for-approval'},
  {documentId,expectedRevision:5,documentType:'unknown'},
  {documentId,expectedRevision:0,documentType:'quotation'}
 ])await assert.rejects(()=>client.submit(invalid),/Invalid TradeLink submission request/);
 assert.equal(calls.length,1);
});
test('Submit refuses unsigned or unmanageable sessions without invoking the mutation RPC',async()=>{
 const actor='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
 let writes=0;
 const client=new TradeLinkDomainClient({
  auth:{userId:actor,getVerifiedUser:async()=>({id:actor})},
  api:{
   context:async()=>({user_id:actor,workspace_id:ws,profile:{status:'active'}}),
   allowed:async()=>false,
   boardCached:async()=>({board:detail.board}),
   rpc:async()=>{writes++;return receipt;}
  }
 });
 await assert.rejects(()=>client.submit({
  documentId,expectedRevision:5,documentType:'quotation',fromState:'draft'}),/manager scope required/);
 assert.equal(writes,0);
});
test('signed All Documents offers enabled Submit only for active authorized Drafts',()=>{
 const draft={documentId,boardItemId:item,documentType:'quotation',
  documentNumber:'Q-QA-20261108-01',revision:5,
  workflowState:'draft',archived:false};
 const view={...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',
  rows:[draft,{...draft,documentId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   workflowState:'approved'},
   {...draft,documentId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',archived:true}]};
 const html=renderTradeLinkDocumentRepository({detail,workspaceId:ws,view,canManage:true});
 assert.equal((html.match(/data-action="tradelink-document-submit"/g)||[]).length,1);
 assert.match(html,/data-action="tradelink-document-submit"/);
 assert.match(html,/Submit Draft/);
 assert.doesNotMatch(html,/Submission backend not activated|Submit \(pending activation\)/);
 const denied=renderTradeLinkDocumentRepository({detail,workspaceId:ws,view,canManage:false});
 assert.doesNotMatch(denied,/data-action="tradelink-document-submit"|Q-QA-20261108-01/);
});
test('user manual explains the activated legacy Submit lifecycle without replacing dual review',()=>{
 const manual=readFileSync('frontend/tradelink-application.js','utf8');
 assert.match(manual,/separate legacy Submit Draft action is available in All Documents/);
 assert.match(manual,/Packing List transitions directly to Completed/);
 assert.match(manual,/does not replace the For Approval two-reviewer route/);
 assert.doesNotMatch(manual,/legacy Submitted intermediate stage is documented but is not active/);
});
test('source Submit affordance is limited to Draft and Revision Required for all six types',()=>{
 const types=['esi','packing','delivery','payment','quotation','po'];
 const states=['draft','revision-required','for-approval','approved','submitted',
  'under-review','completed','cancelled','rejected'];
 for(const documentType of types){
  for(const workflowState of states){
   const row={documentId,boardItemId:item,documentType,
    documentNumber:`SRC-${documentType}`,revision:4,workflowState,archived:false};
   const view={...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',rows:[row]};
   const html=renderTradeLinkDocumentRepository({detail,workspaceId:ws,view,canManage:true});
   const count=(html.match(/data-action="tradelink-document-submit"/g)||[]).length;
   assert.equal(count,['draft','revision-required'].includes(workflowState)?1:0,
    `${documentType}: ${workflowState}`);
  }
 }
});
test('source SQL candidate enforces CAS, workspace, session, Board lock, append-only event and no approvals',()=>{
 const sql=readFileSync('sql/tradelink-document-submit-candidate.sql','utf8');
 for(const match of [/private\.tl03_can_manage\(p_board_id\)/,
  /FOR UPDATE/,/d\.workspace_id IS DISTINCT FROM public\.current_workspace_id\(actor\)/,
  /d\.revision IS DISTINCT FROM p_expected_revision/,/d\.workflow_state NOT IN \('draft','revision-required'\)/,
  /Board submit projection changed/,/INSERT INTO public\.tradelink_document_events/,
  /operation IN \('created','updated','archived','restored','submitted','completed'\)/,
  /SECURITY INVOKER SET search_path=''/,
  /REVOKE ALL ON FUNCTION public\.tl03_document_submit/,
  /FROM PUBLIC,anon,authenticated/,
  /has_function_privilege\('anon'/,
  /SELECT private\.tl03_submit\(p_board_id,p_document_id,p_expected_revision\)/])
  assert.match(sql,match);
 assert.doesNotMatch(sql,/\bGRANT\s+(?:INSERT|UPDATE|DELETE)\b|\bservice_role\b/);
});
test('UI wiring refuses optimistic success and verifies signed workflow, Board and document revision',()=>{
 const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(source,/case 'tradelink-document-submit'/);
 assert.match(source,/const receipt=await tradeLinkDraftWorkspace\.submit/);
 assert.match(source,/record\.workflow_state!==receipt\.state/);
 assert.match(source,/tradeLinkBoardProjectionMatches\(item,\{[\s\S]*?boardItemId:receipt\.boardItemId,documentNumber:listed\.documentNumber/);
 assert.match(source,/if\(!TL03_WORKFLOW_SUBMIT_ENABLED/);
 assert.match(source,/committed\?\s*'The server committed a submission/);
});

test('unverified submission confirmations across all modules advise refresh rather than retry',()=>{
 for(const type of ['quotation','po','esi','packing','delivery','payment']){
  const valid={...receipt,state:type==='packing'?'completed':'submitted'};
  assert.deepEqual(normalizeTradeLinkSubmitReceipt(valid,documentId,type,5),valid);
  for(const invalid of [null,{...valid,revision:5},{...valid,boardItemId:'wrong'},{...valid,operation:'update'}]){
   assert.throws(()=>normalizeTradeLinkSubmitReceipt(invalid,documentId,type,5),error=>{
    assert.equal(error.status,409);
    assert.equal(error.code,'TL_SUBMISSION_RECEIPT_UNVERIFIED');
    const message=tradeLinkDraftSaveFailureMessage(error);
    assert.match(message,/confirmation could not be verified/);
    assert.match(message,/Refresh All Documents/);
    assert.doesNotMatch(message,/Draft number or revision conflicts|retry unchanged inputs|successfully submitted/i);
    return true;
   });
  }
 }
 assert.match(tradeLinkDraftSaveFailureMessage({status:409,code:'40001'}),/revision conflicts/);
});

test('creator-exempt Quotation Submit reconciles the exact authoritative revision without another mutation',async()=>{
 const policy='gm-creator-approval-free-v1';
 const time='2026-12-12T05:00:00Z';
 const approvedReceipt={...receipt,state:'approved'};
 const selected={id:documentId,board_id:board,workspace_id:ws,board_item_id:item,
  document_type:'quotation',document_number:'Q-000001',workflow_state:'approved',
  revision:6,content:{documentType:'quotation',documentNumber:'Q-000001'},
  archived_at:null,snapshot_source:'captured',revision_at:time,approved:true,
  approval_policy:policy,primary_reviewed_at:null,secondary_reviewed_at:null};
 const meta={revision:6,workflowState:'approved',approved:true,current:true,
  snapshotSource:'captured',revisionAt:time,capturedAt:time,primaryAt:null,secondaryAt:null,
  approvalPolicy:policy};
 const bundle={documentId,boardItemId:item,currentRevision:6,revisions:[meta],selected};
 const calls=[];
 let response=approvedReceipt;
 let history=bundle;
 const actor='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
 const client=new TradeLinkDomainClient({auth:{userId:actor},api:{
  rpc:async(name,args)=>{
   calls.push({name,args});
   if(name==='tl03_document_submit')return response;
   assert.equal(name,'tl03_document_revision_bundle');
   if(history instanceof Error)throw history;
   return history;
  }
 }});
 client.session=async()=>({actorId:actor,workspaceId:ws});
 client.documentReadSession=async()=>({actorId:actor,workspaceId:ws});
 const command={documentId,expectedRevision:5,documentType:'quotation',fromState:'draft'};
 assert.deepEqual(await client.submit(command),approvedReceipt);
 assert.deepEqual(calls,[
  {name:'tl03_document_submit',args:{p_board_id:board,p_document_id:documentId,p_expected_revision:5}},
  {name:'tl03_document_revision_bundle',args:{p_board_id:board,p_document_id:documentId,p_revision:6}}
 ]);
 assert.throws(()=>normalizeTradeLinkSubmitReceipt(approvedReceipt,documentId,'quotation',5),
  error=>error.code==='TL_SUBMISSION_RECEIPT_UNVERIFIED');
 for(const invalid of [null,
  {...bundle,currentRevision:7},
  {...bundle,boardItemId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'},
  {...bundle,selected:{...selected,document_type:'po'}},
  {...bundle,selected:{...selected,workflow_state:'submitted'}},
  {...bundle,selected:{...selected,archived_at:time}},
  {...bundle,selected:{...selected,secondary_reviewed_at:time}},
  {...bundle,selected:{...selected,snapshot_source:'baseline'},revisions:[{...meta,snapshotSource:'baseline'}]},
  {...bundle,selected:{...selected,approved:false},revisions:[{...meta,approved:false}]},
  {...bundle,selected:{...selected,approval_policy:'standard-dual-v1',primary_reviewed_at:time,secondary_reviewed_at:time},
   revisions:[{...meta,approvalPolicy:'standard-dual-v1',primaryAt:time,secondaryAt:time}]},
  new Error('Signed history unavailable')
 ]){
  history=invalid;calls.length=0;
  await assert.rejects(()=>client.submit(command),error=>error.code==='TL_SUBMISSION_RECEIPT_UNVERIFIED');
  assert.equal(calls.filter(call=>call.name==='tl03_document_submit').length,1);
 }
 history=bundle;
 for(const invalid of [{...approvedReceipt,revision:5},{...approvedReceipt,documentId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'},
  {...approvedReceipt,operation:'update'},{...approvedReceipt,from:'submitted'},
  {...approvedReceipt,approvalPolicy:'standard-dual-v1'},
  {...approvedReceipt,quotationApproval:{}}]){
  response=invalid;calls.length=0;
  await assert.rejects(()=>client.submit(command),error=>error.code==='TL_SUBMISSION_RECEIPT_UNVERIFIED');
  assert.equal(calls.length,1);
 }
 for(const documentType of ['esi','packing','delivery','payment','quotation','po']){
  response={...receipt,state:documentType==='packing'?'completed':'submitted'};calls.length=0;
  assert.deepEqual(await client.submit({...command,documentType}),response);
  assert.equal(calls.length,1);
  if(documentType!=='quotation'){
   response=approvedReceipt;calls.length=0;
   await assert.rejects(()=>client.submit({...command,documentType}),error=>error.code==='TL_SUBMISSION_RECEIPT_UNVERIFIED');
   assert.equal(calls.length,1);
  }
 }
});
