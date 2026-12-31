import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TRADELINK_BOARD_ID} from '../tradelink-board-items.js';
import {TradeLinkDomainClient} from '../tradelink-domain-client.js';
import {renderTradeLinkDocumentRepository,initialTradeLinkDraftView,reconcileTradeLinkSavedListing} from '../tradelink-draft-workspace.js';
import {validTradeLinkCommercialTotal,formatTradeLinkCommercialTotal,calculateTradeLinkAmounts,formatTradeLinkAmount} from '../tradelink-finance.js';

const actor='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const workspace='00000000-0000-4000-8000-000000000001';
const documentId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const boardItemId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const timestamp='2026-11-08T06:23:14.478231+00:00';
const row={documentId,boardItemId,documentType:'quotation',
 documentNumber:'Q-0001',revision:5,workflowState:'draft',
 archived:false,hidden:false,clientName:'Example Client',createdAt:timestamp,
 updatedAt:timestamp,createdByActor:false,createdBy:actor,
 createdByName:'Original Document Creator',assignedStage:'primary',
 primaryAt:null,secondaryAt:null};
const page={rows:[row],hasMore:true,totalCount:2,nextCursor:{documentId,sortBy:'updatedAt',sortValue:timestamp}};
const finalPage={rows:[row],hasMore:false,totalCount:1,nextCursor:null};
const detail={board:{id:TRADELINK_BOARD_ID,workspace_id:workspace,
 name:'TradeLink',status:'active',description:'[APSYNTRA:MODULE:tradelink:v1]'},
 items:[],groups:[],columns:[]};
function signedClient({allowed=true,rpc=async()=>finalPage}={}){
 const calls=[];
 const client=new TradeLinkDomainClient({
  auth:{userId:actor,getVerifiedUser:async()=>({id:actor})},
  api:{
   context:async()=>({user_id:actor,workspace_id:workspace,profile:{status:'active'}}),
   board:async()=>detail,allowed:async()=>allowed,
   rpc:async(name,params)=>{calls.push({name,params});return rpc(name,params);}
  }
 });
 return {client,calls};
}
test('signed server page sends normalized bounded filters and an exact keyset cursor',async()=>{
 const {client,calls}=signedClient({rpc:async()=>page});
 const result=await client.searchPage({query:'Q-0',documentType:'quotation',
  workflowState:'draft',archiveMode:'active',cursor:page.nextCursor,limit:1});
 assert.deepEqual(result,page);
 assert.equal(calls.length,1);
 assert.deepEqual(calls[0],{name:'tl03_documents_query',params:{
  p_board_id:TRADELINK_BOARD_ID,p_search:'Q-0',
  p_document_type:'quotation',p_workflow_state:'draft',
  p_archive_mode:'active',p_visibility_mode:'visible',
  p_updated_from:null,p_updated_to:null,p_sort_by:'updatedAt',p_sort_direction:'desc',
  p_cursor:page.nextCursor,p_limit:1}});
});

test('bulk actions send only selected IDs and validate an exact atomic server receipt',async()=>{
 const selected=[
  {documentId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',revision:5},
  {documentId:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',revision:2}
 ];
 const receipt={boardId:TRADELINK_BOARD_ID,action:'hide',applied:2,documents:[
  {documentId:selected[0].documentId,revision:5,hidden:true,deleted:false},
  {documentId:selected[1].documentId,revision:2,hidden:true,deleted:false}
 ]};
 const {client,calls}=signedClient({rpc:async()=>receipt});
 const result=await client.bulkAction({action:'hide',documents:selected});
 assert.equal(result.applied,2);
 assert.equal(result.actorId,actor);
 assert.equal(result.workspaceId,workspace);
 assert.deepEqual(calls,[{name:'tl03_documents_bulk_action',params:{
  p_board_id:TRADELINK_BOARD_ID,p_action:'hide',
  p_rows:selected.map(row=>({id:row.documentId,revision:row.revision}))
 }}]);
 for(const input of [
  {action:'hide',documents:[]},
  {action:'purge',documents:selected},
  {action:'hide',documents:[selected[0],selected[0]]},
  {action:'hide',documents:[{documentId:'bad',revision:1}]},
  {action:'hide',documents:[{documentId:selected[0].documentId,revision:0}]}
 ])await assert.rejects(()=>client.bulkAction(input),/Invalid|Select between/);
 assert.equal(calls.length,1,'invalid or duplicate selections must not reach the RPC');
});

test('bulk action receipts reject missing, extra or mismatched selected documents',async()=>{
 const selected=[{documentId,revision:5}];
 for(const bad of [
  {boardId:TRADELINK_BOARD_ID,action:'hide',applied:0,documents:[]},
  {boardId:TRADELINK_BOARD_ID,action:'hide',applied:1,documents:[
   {documentId,revision:4,hidden:true,deleted:false}]},
  {boardId:TRADELINK_BOARD_ID,action:'hide',applied:1,documents:[
   {documentId,revision:5,hidden:false,deleted:false}]},
  {boardId:TRADELINK_BOARD_ID,action:'delete',applied:1,documents:[
   {documentId,revision:5,hidden:false,deleted:true}]}
 ]){
  const {client}=signedClient({rpc:async()=>bad});
  await assert.rejects(()=>client.bulkAction({action:'hide',documents:selected}),
   /bulk-action receipt/i);
 }
});

test('malformed inputs are blocked before the network and denied Board manager never reaches RPC',async()=>{
 const {client,calls}=signedClient();
 for(const input of [{query:'x'.repeat(121)},{documentType:'forged'},
  {workflowState:'forged'},{archiveMode:'untrusted'},{visibilityMode:'untrusted'},
  {limit:0},{limit:51},
  {cursor:{sortBy:'updatedAt',sortValue:timestamp,documentId:'not-a-uuid'}},
  {cursor:{sortBy:'updatedAt',sortValue:'not-a-date',documentId}},
  {cursor:{sortBy:'createdAt',sortValue:timestamp,documentId}},
  {updatedFrom:'2026-02-30'},{updatedFrom:'2026-11-09',updatedTo:'2026-11-08'},
  {sortBy:'forged'},{sortDirection:'forged'}]){
  await assert.rejects(()=>client.searchPage(input),/Invalid TradeLink server repository query/);
 }
 assert.equal(calls.length,0);
 const denied=signedClient({allowed:false,rpc:()=>{throw Error('Denied client reached RPC');}});
 await assert.rejects(()=>denied.client.searchPage(),/manager scope required|Create New context is unavailable|Signed TradeLink reviewer API unavailable/);
 assert.equal(denied.calls.length,0);
});
test('assigned reviewers use the paged RPC through their existing reviewer session',async()=>{
 const calls=[];
 const board=detail.board;
 const client=new TradeLinkDomainClient({
  auth:{userId:actor,getVerifiedUser:async()=>({id:actor})},
  api:{
   context:async()=>({user_id:actor,workspace_id:workspace,profile:{status:'active'}}),
   board:async()=>detail,allowed:async()=>false,
   nativeApplicationBoardContext:async moduleId=>({
    moduleId,userId:actor,workspaceId:workspace,role:'Reviewer',board
   }),
   rpc:async(name,args)=>{calls.push([name,args]);return finalPage;}
  }
 });
 const result=await client.searchPage();
 assert.equal(result.rows[0].documentId,documentId);
 assert.equal(calls.length,1);
 assert.equal(calls[0][0],'tl03_documents_query');
});

test('All Documents displays the original creator name from the signed page response',()=>{
 const view={...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',rows:[{
  ...row,createdByName:'Original Document Creator'
 }],listFilters:{query:'',documentType:'all',workflowState:'all',archiveMode:'active',
  visibilityMode:'visible',sortBy:'createdAt',sortDirection:'desc'}};
 const html=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,view,canManage:true});
 assert.match(html,/<th(?: class="[^"]+")? scope="col">Created By<\/th>/);
 assert.match(html,/Original Document Creator/);
 assert.match(html,/class="tl-ref-created-by"/);
});
test('untrusted page envelopes, revisions, times, and cursors fail closed',async()=>{
 const invalid=[
  {...page,rows:[{...row,documentId:'bad'}]},
  {...page,rows:[{...row,revision:0}]},
  {...page,rows:[{...row,workflowState:'forged'}]},
  {...page,rows:[{...row,updatedAt:'bad'}]},
  {...page,rows:[{...row,archived:'false'}]},
  {...page,rows:[{...row,hidden:'false'}]},
  {...page,nextCursor:{...page.nextCursor,documentId:boardItemId}},
  {...page,hasMore:false},
  {...page,rows:[]},
  {...page,totalCount:0},{...page,totalCount:1},{...page,totalCount:'2'},
  {...page,nextCursor:{...page.nextCursor,sortValue:'2026-11-09T00:00:00Z'}},
  {...page,nextCursor:{...page.nextCursor,sortBy:'createdAt'}},
  null,[],{...finalPage,other:'ok'} // valid below
 ];
 for(const bad of invalid.slice(0,-1)){
  const {client}=signedClient({rpc:async()=>bad});
  await assert.rejects(()=>client.searchPage({limit:1}),/Invalid authorized TradeLink repository response/);
 }
 const {client}=signedClient({rpc:async()=>invalid.at(-1)});
 assert.equal((await client.searchPage()).rows[0].documentId,documentId);
});
test('server-paged All Documents shows actionable search, previous and next without leaking other rows',()=>{
 const view={...initialTradeLinkDraftView(),
  status:'AUTHORIZED_READ',rows:[row],
  listFilters:{query:'Q-',documentType:'quotation',workflowState:'draft',
   archiveMode:'active',sortBy:'createdAt',sortDirection:'desc'},
  listPage:{server:true,hasMore:true,totalCount:52,limit:50,nextCursor:page.nextCursor,
   cursor:page.nextCursor,
   history:[null],pageIndex:1,
   appliedFilters:{query:'',documentType:'all',workflowState:'all',
    archiveMode:'active',sortBy:'createdAt',sortDirection:'desc'}}};
 const html=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,
  view,canManage:true});
 assert.match(html,/Search documents/);
 assert.match(html,/Next page/);
 assert.match(html,/Previous page/);
 assert.match(html,/Page 2/);
 assert.match(html,/Search, date filtering and sorting run against the complete TradeLink repository in the database/);
 assert.match(html,/Q-0001/);
 const denied=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,
  view,canManage:false});
 assert.doesNotMatch(denied,/Q-0001|Search documents|Next page/);
 const legacy=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,
  view:{...view,listPage:null},canManage:true});
 assert.doesNotMatch(legacy,/Next page|Search documents/);
 assert.match(legacy,/This is a bounded fallback response/);
});
test('manager and reviewer accounts use the standard document action menu with capability-aware controls',()=>{
 const assigned={...row,workflowState:'for-approval',assignedStage:'primary',
  approvalPolicy:'standard-dual-v1',primaryAt:null,secondaryAt:null};
 const view={...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',rows:[assigned]};
 const manager=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,
  view,canManage:true,canReview:true});
 assert.match(manager,/class="tl-ref-actions-menu"/);
 assert.match(manager,/Preview\/Edit/);
 assert.match(manager,/Revision history &amp; details/);
 assert.match(manager,/Print PDF/);
 assert.match(manager,/PDF printing is available only after approval/);
 assert.match(manager,/Change status/);
 assert.match(manager,/data-tradelink-status-select/);
 assert.match(manager,/Save status/);
 assert.doesNotMatch(manager,/tl-reviewer-menu-actions|Sales Supervisor approval exempted|Primary: Exempted/);
 const reviewer=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,
  view,canManage:false,canReview:true});
 assert.match(reviewer,/View document/);
 assert.match(reviewer,/Revision history &amp; details/);
 assert.match(reviewer,/Print PDF/);
 assert.match(reviewer,/Change status/);
 assert.match(reviewer,/Save status/);
 assert.match(reviewer,/data-action="tradelink-document-review-stage"/);
 assert.match(reviewer,/Use Time Now/);
 assert.match(reviewer,/data-tradelink-status-select[^>]*disabled/);
 assert.doesNotMatch(reviewer,/tl-reviewer-menu-actions|Primary:|Secondary:|Sales Supervisor approval exempted/);
 assert.doesNotMatch(reviewer,/data-action="tradelink-review-document-open"/);
 const css=readFileSync(new URL('../tradelink-reference-ui.css',import.meta.url),'utf8');
 assert.match(css,/position-area:bottom span-left;position-try-fallbacks:flip-block,flip-inline/);
 assert.match(css,/width:min\(310px,calc\(100vw - 24px\)\)/);
 assert.match(css,/grid-template-columns:minmax\(0,1fr\);align-content:start/);
 assert.match(css,/overflow-x:hidden/);
 assert.match(css,/--tl-menu-background:var\(--tl-ui-panel,#fff\)/);
});
test('source integrates route-safe signed pagination and exact record recovery beyond list window',()=>{
 const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 for(const action of ['tradelink-documents-next','tradelink-documents-previous',
  'tradelink-documents-search']){
  assert.match(source,new RegExp("case '"+action+"'"));
 }
 assert.match(source,/await tradeLinkDraftWorkspace\.searchPage/);
 assert.match(source,/await tradeLinkDraftWorkspace\.read\(target\)/);
 assert.match(source,/err\?\.code!=='PGRST202'/);
 assert.match(source,/if\(!state\.tradeLinkDraft\.listPage\?\.server\)/);
 assert.doesNotMatch(source,/localStorage\.setItem\('tradelink/);
});
test('scoped RPC does not replace existing domain read API or expose unauthenticated access',()=>{
 const sql=readFileSync('sql/tradelink-documents-page-candidate.sql','utf8');
 assert.match(sql,/CREATE FUNCTION public\.tl03_documents_page/);
 assert.match(sql,/SECURITY INVOKER SET search_path=''/);
 assert.match(sql,/private\.tl03_can_manage\(p_board_id\)/);
 assert.match(sql,/d\.workspace_id=public\.current_workspace_id\(auth\.uid\(\)\)/);
 assert.match(sql,/ORDER BY d\.updated_at DESC,d\.id DESC/);
 assert.match(sql,/LIMIT \(p_limit\+1\)/);
 assert.match(sql,/pg_catalog\.strpos/);
 assert.match(sql,/p_before_at IS NULL OR \(d\.updated_at,d\.id\)</);
 assert.match(sql,/FROM PUBLIC,anon,authenticated/);
 assert.match(sql,/TO authenticated/);
 assert.doesNotMatch(sql,/SECURITY DEFINER|DROP TABLE|ALTER TABLE|CREATE ROLE|service_role/);
});


test('active TradeLink document RPCs use persisted created_at ordering and expose client identity',()=>{
 const migration=readFileSync(new URL('../../supabase/migrations/20261123080322_cp_tl_document_identity_order_01.sql',import.meta.url),'utf8');
 assert.match(migration,/ORDER BY s\.created_at DESC,s\.id DESC/);
 assert.match(migration,/ORDER BY d\.created_at DESC,d\.id DESC/);
 assert.match(migration,/ORDER BY a\.created_at DESC,a\.id DESC/);
 assert.match(migration,/\(d\.created_at,d\.id\)<\(p_before_at,p_before_id\)/);
 assert.match(migration,/'clientName',r\.content->>'customerName'/);
 assert.match(migration,/'createdAt',r\.created_at/);
 assert.match(migration,/private\.tl03_can_review\(p_board_id\)/);
 assert.match(migration,/CREATE INDEX IF NOT EXISTS tl03_document_created/);
 assert.doesNotMatch(migration,/ALTER TABLE public\.tradelink_documents\s+RENAME|UPDATE public\.tradelink_documents\s+SET content/i);
 assert.doesNotMatch(migration,/gradient descent|backpropagation|fine.?tun|training loop/i);
});

test('All Documents distinguishes an authorized empty result from pending, failed, and loading reads',()=>{
 const renderState=(view,canReview=true)=>renderTradeLinkDocumentRepository({
  detail,workspaceId:workspace,canManage:!canReview,canReview,view
 });
 const base=initialTradeLinkDraftView();
 const pending=renderState(base);
 assert.match(pending,/<p class="muted" role="status" aria-live="polite">The signed document list has not been loaded/);
 const loading=renderState({...base,busy:true});
 assert.match(loading,/<p class="muted" role="status" aria-live="polite">Loading the signed TradeLink document list/);
 const refreshingEmpty=renderState({...base,status:'AUTHORIZED_READ',rows:[],busy:true});
 assert.match(refreshingEmpty,/Loading the signed TradeLink document list/);
 assert.doesNotMatch(refreshingEmpty,/No documents are currently assigned/);
 const failed=renderState({...base,status:'READ_FAILED',error:'Signed list unavailable'});
 assert.match(failed,/Signed list unavailable/);
 assert.match(failed,/could not be loaded\. Refresh to retry/);
 const empty=renderState({...base,status:'AUTHORIZED_READ',rows:[]});
 assert.match(empty,/No documents match the current TradeLink workspace filters/);
 assert.match(empty,/0 of 0 documents in this response/);
 const managerEmpty=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,
  canManage:true,view:{...base,status:'AUTHORIZED_READ',rows:[]}});
 assert.match(managerEmpty,/No documents match the current TradeLink workspace filters/);
});

test('signed commercial totals are optional, exact, currency-bound, and have no extra RPC',async()=>{
 const quoted={...row,commercialTotal:{currency:'USD',amount:'12345.67'}};
 const esi={...row,documentType:'esi',assignedStage:undefined,commercialTotal:{currency:'SGD',amount:'0.00'}};
 const {client,calls}=signedClient({rpc:async()=>({...finalPage,rows:[quoted,esi],totalCount:2})});
 const result=await client.searchPage();
 assert.equal(calls.length,1);
 assert.equal(calls[0].name,'tl03_documents_query');
 assert.deepEqual(result.rows.map(r=>r.commercialTotal),[quoted.commercialTotal,esi.commercialTotal]);
 for(const commercialTotal of [
  {currency:'XXX',amount:'1.23'},{currency:'PHP',amount:0},
  {currency:'PHP',amount:'1.2'},{currency:'PHP',amount:'-1.00'},
  {currency:'PHP',amount:'1e+2'},{currency:'PHP',amount:'<script>'},
  {currency:'PHP',amount:'1.00',extra:true}
 ]){
  const {client:bad}=signedClient({rpc:async()=>({...finalPage,rows:[{...row,commercialTotal}]})});
  await assert.rejects(()=>bad.searchPage(),/Invalid authorized TradeLink repository response/);
 }
 assert.equal(formatTradeLinkCommercialTotal('quotation',{currency:'PHP',amount:'287500000000000000000.00'}),'287,500,000,000,000,000,000.00\u00a0PHP');
 assert.equal(formatTradeLinkCommercialTotal('esi',null),'—');
 assert.equal(formatTradeLinkCommercialTotal('quotation',undefined),'—');
 assert.equal(formatTradeLinkCommercialTotal('po',{currency:'PHP',amount:'0.00'}),'—');
 assert.equal(validTradeLinkCommercialTotal('po',{currency:'PHP',amount:'0.00'}),false);
});

test('repository shows Total Amount immediately after Last updated, and no inferred amount',()=>{
 const entries=[
  {...row,commercialTotal:{currency:'EUR',amount:'1200.50'}},
  {...row,documentId:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',documentType:'esi',documentNumber:'ESI-001',commercialTotal:{currency:'PHP',amount:'0.00'}},
  {...row,documentId:'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',documentType:'po',documentNumber:'PO-001',commercialTotal:null},
  {...row,documentId:'ffffffff-ffff-4fff-8fff-ffffffffffff',documentNumber:'Q-MISSING'}
 ];
 const html=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,view:{...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',rows:entries},canManage:true});
 assert.match(html,/<th class="tl-ref-updated-at" scope="col">Last updated<\/th><th class="tl-ref-total-amount" scope="col" width="160">Total Amount<\/th>/);
 assert.match(html,/<td class="tl-ref-total-amount">1,200\.50\sEUR<\/td>/);
 assert.match(html,/<td class="tl-ref-total-amount">0\.00\sPHP<\/td>/);
 assert.equal((html.match(/<td class="tl-ref-total-amount">—<\/td>/g)||[]).length,2);
});

test('revision reconciliation takes only current signed amount, never the previous revision',()=>{
 const record={id:documentId,board_item_id:boardItemId,document_number:row.documentNumber,document_type:'quotation',
  revision:6,workflow_state:'draft',archived_at:null,created_at:timestamp,updated_at:timestamp,
  content:{documentType:'quotation'},commercialTotal:{currency:'USD',amount:'99.99'}};
 const receipt={documentId,boardItemId,revision:6,state:'draft'};
 const old={...row,commercialTotal:{currency:'PHP',amount:'100.00'}};
 const list={status:'AUTHORIZED_READ',rows:[old]};
 const result=reconcileTradeLinkSavedListing(list,record,receipt);
 assert.deepEqual(result.rows[0].commercialTotal,record.commercialTotal);
 const without={...record};delete without.commercialTotal;
 assert.equal(reconcileTradeLinkSavedListing(list,without,receipt).rows[0].commercialTotal,undefined);
 const same={...old,revision:6};
 assert.deepEqual(reconcileTradeLinkSavedListing({...list,rows:[same]},without,receipt).rows[0].commercialTotal,same.commercialTotal);
 assert.equal(reconcileTradeLinkSavedListing(list,{...record,commercialTotal:null},receipt).rows[0].commercialTotal,null);
});

test('existing saved-preview formula matches the canonical commercial total fixtures',()=>{
 const item=(quantity,unitPrice)=>({kind:'item',quantity,unitPrice});
 const cases=[
  [{items:[item(2,99.95),item(3,.05),{kind:'note',quantity:100,unitPrice:100}],discountType:'percentage',discountValue:10,vatType:'12',currency:'PHP'},'201.65'],
  [{items:[item(3,125.4)],discountType:'fixed',discountValue:6.2,vatType:'15_ksa',currency:'USD'},'425.50'],
  [{items:[item(3,0)],vatType:'zero',currency:'EUR'},'0.00'],
  [{items:[item(1,100.12)],vatType:'exempt',currency:'SGD'},'100.12'],
  [{items:[item(1,100)],discountType:'percentage',discountValue:100,vatType:'15_tkm',currency:'AUD'},'0.00'],
  [{items:[item(1,101.005)],vatType:'zero',currency:'JPY'},'101.01']
 ];
 for(const [content,expected] of cases)assert.equal(formatTradeLinkAmount(calculateTradeLinkAmounts(content).total).replace(/,/g,''),expected);
});
