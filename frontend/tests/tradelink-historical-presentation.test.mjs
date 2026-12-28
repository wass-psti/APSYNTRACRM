import test from 'node:test';
import assert from 'node:assert/strict';
import {TRADELINK_BOARD_ID} from '../tradelink-board-items.js';
import {normalizeTradeLinkDomainRow} from '../tradelink-domain-client.js';
import {initialTradeLinkDraftView,renderTradeLinkDocumentRepository,
 renderTradeLinkSavedDocumentPreview} from '../tradelink-draft-workspace.js';

const workspace='00000000-0000-4000-8000-000000000001';
const documentId='10000000-aaaa-4000-8000-000000009981';
const boardItemId='10000000-aaaa-4000-8000-000000009999';
const stamp='2026-12-20T00:00:00.000Z';
const record={
 id:documentId,board_id:TRADELINK_BOARD_ID,workspace_id:workspace,
 board_item_id:boardItemId,document_type:'quotation',document_number:'Q-999981',
 workflow_state:'draft',revision:1,created_at:stamp,updated_at:stamp,
 content:{documentType:'quotation',documentNumber:'Q-999981',customerName:'Synthetic',
  currency:'PHP',items:[]}
};
const list=status=>({
 documentId,boardItemId,documentType:'quotation',documentNumber:'Q-999981',
 workflowState:'draft',revision:1,createdAt:stamp,updatedAt:stamp,
 archived:false,historicalStatus:status
});
const detail={board:{id:TRADELINK_BOARD_ID,workspace_id:workspace,
 name:'TradeLink',status:'active',description:'[APSYNTRA:MODULE:tradelink:v1]'},
 groups:[],columns:[],items:[]};
function render(status,listStatus=status){
 const signed={...record,historicalStatus:status};
 const view={...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',
  rows:[list(listStatus)],documentPreview:{
   documentId,record:signed,latestRecord:signed,revisions:[],events:null,attachments:[]}};
 return renderTradeLinkDocumentRepository({
  detail,workspaceId:workspace,view,canManage:true});
}

test('individual signed document accepts only supported historical status',()=>{
 for(const historicalStatus of ['Approved','For Approval',null]){
  const row=normalizeTradeLinkDomainRow(
   {...record,historicalStatus},workspace,documentId);
  assert.equal(row.workflow_state,'draft');
  assert.equal(row.historicalStatus,historicalStatus);
 }
 for(const historicalStatus of ['approved','Rejected','<script>'])
  assert.throws(()=>normalizeTradeLinkDomainRow(
   {...record,historicalStatus},workspace,documentId));
});
test('register and signed detail distinguish historical from native workflow',()=>{
 for(const status of ['Approved','For Approval']){
  const html=render(status);
  assert.equal((html.match(/data-tradelink-historical-status/g)||[]).length,2);
  assert.match(html,new RegExp('Historical: '+status));
  assert.match(html,/Workflow state<\/dt><dd>draft/);
  assert.doesNotMatch(html,/data-action="tradelink-document-revision-print"/);
 }
 const normal=render(null);
 assert.doesNotMatch(normal,/data-tradelink-historical-status/);
 assert.match(renderTradeLinkSavedDocumentPreview(record,workspace,documentId),
  /Authoritative saved record/);
});
test('detail prefers authoritative individual read over stale list projection',()=>{
 const html=render('Approved','For Approval');
 assert.match(html,/Historical: Approved/);
 assert.match(html,/Historical: For Approval/);
 assert.equal((html.match(/Historical: Approved/g)||[]).length,1);
});

test('retired temporary six-record action stays absent even if old state claims availability',()=>{
 const view={...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',sharedVisibility:true};
 const renderAction=(extra,canManage=true)=>renderTradeLinkDocumentRepository({
  detail,workspaceId:workspace,view:{...view,...extra},canManage});
 assert.doesNotMatch(renderAction({}),/tradelink-six-import/);
 assert.doesNotMatch(renderAction({sixImportAvailable:true},false),/tradelink-six-import/);
 assert.doesNotMatch(renderAction({sixImportAvailable:true,error:'Not verified'}),/tradelink-six-import/);
 assert.doesNotMatch(renderAction({sixImportAvailable:true}),/tradelink-six-import|Import six historical documents/);
 assert.doesNotMatch(renderAction({sixImportAvailable:true,sixImportBusy:true,sixImportMessage:"stale"}),/tradelink-six-import|Import six historical documents|>stale</);
});
