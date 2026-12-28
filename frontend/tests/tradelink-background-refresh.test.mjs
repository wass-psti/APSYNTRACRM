import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {captureTradeLinkBackgroundView,refreshTradeLinkBackgroundView} from '../tradelink-background-refresh.js';
import {mergeTradeLinkDocumentSelection,normalizeTradeLinkDraftListFilters} from '../tradelink-draft-workspace.js';

const id=n=>'10000000-aaaa-4000-8000-'+String(n).padStart(12,'0');
const row=(n,revision=1)=>({documentId:id(n),boardItemId:id(n+100),documentType:'quotation',
 documentNumber:'Q-999'+n,workflowState:'draft',revision,createdAt:'2026-12-20T00:00:00.000Z',archived:false});
const appliedFilters=normalizeTradeLinkDraftListFilters({query:'Q',documentType:'quotation'});
const cursor={key:'second'};
const page={server:true,limit:50,cursor,history:[null],pageIndex:1,appliedFilters,hasMore:true,nextCursor:{key:'third'},totalCount:100};
const view=()=>({status:'AUTHORIZED_READ',busy:false,sharedVisibility:true,assignedOnly:false,rows:[row(1),row(2)],
 listFilters:{...appliedFilters,query:'unapplied typing'},listPage:page,
 selectedDocuments:[row(1),row(3)],selectedDocumentIds:[id(1),id(3)],documentPreview:null,message:'Loaded',error:''});
const result=(rows=[row(1),row(2)],p=page)=>({status:'AUTHORIZED_READ',rows,listPage:{...p,history:[],pageIndex:0}});
const preview=(latest=3,revision=latest,n=1)=>({documentId:id(n),record:{revision},latestRecord:{revision:latest,
 document_number:row(n).documentNumber},verifiedListRow:row(n,latest),attachments:[],events:[]});
function harness(initial=view(),overrides={}){
 let current=initial;const calls=[];const captured=captureTradeLinkBackgroundView(initial);
 const run=()=>refreshTradeLinkBackgroundView({view:initial,mergeSelection:mergeTradeLinkDocumentSelection,
  canManage:true,isCurrent:()=>captured?.(current)===true,
  readPage:async request=>{calls.push(['page',request]);return result();},
  readPreview:async request=>{calls.push(['preview',request]);return {preview:request.previous,message:'Fresh'};},...overrides});
 return {run,calls,replace:next=>{current=next;}};
}

test('20 unchanged refresh cycles each use exactly one current-page read with no state replacement',async()=>{
 const model=view(),h=harness(model);
 for(let i=0;i<20;i++)assert.equal(await h.run(),model);
 assert.equal(h.calls.length,20);
 for(const [type,request] of h.calls)assert.deepEqual([type,request],['page',{filters:appliedFilters,cursor,limit:50}]);
 assert.equal(model.listFilters.query,'unapplied typing');
});

test('changed page retains cursor history, unapplied filter and off-page selection',async()=>{
 const model=view(),h=harness(model,{readPage:async()=>result([row(1,2),row(4)])});
 const next=await h.run();
 assert.equal(next.listPage.pageIndex,1);
 assert.deepEqual(next.listPage.history,[null]);
 assert.equal(next.listPage.cursor,cursor);
 assert.equal(next.listFilters,model.listFilters);
 assert.deepEqual(next.selectedDocumentIds,[id(1),id(3)]);
 assert.deepEqual(next.selectedDocuments,[row(1,2),row(3)]);
 assert.equal(next.busy,false);
 assert.equal(model.rows[0].revision,1);
});

test('a historical preview remains on its selected revision when current revision changes',async()=>{
 const model={...view(),documentPreview:preview(3,1)};
 let requested;
 const h=harness(model,{
  readPage:async()=>result([row(1,4),row(2)]),
  readPreview:async request=>{requested=request;return {preview:preview(4,1),message:'Historical'};}
 });
 const next=await h.run();
 assert.equal(requested.revision,1);
 assert.equal(next.documentPreview.record.revision,1);
 assert.equal(next.documentPreview.latestRecord.revision,4);
 assert.equal(next.documentPreview.documentId,id(1));
});

test('a latest preview follows the latest signed revision, not a different document',async()=>{
 const model={...view(),documentPreview:preview(3)};
 const h=harness(model,{readPage:async()=>result([row(1,4)]),
  readPreview:async request=>{assert.equal(request.revision,null);assert.equal(request.documentId,id(1));return {preview:preview(4),message:'Latest'};}});
 assert.equal((await h.run()).documentPreview.record.revision,4);
});

test('off-page preview uses one bounded visibility lookup, not a repeated full listing',async()=>{
 const model={...view(),documentPreview:preview(2,1,9)},calls=[];
 const h=harness(model,{readPage:async request=>{
  calls.push(request);
  if(calls.length===1)return result();
  return result([row(9,2)],{...page,cursor:null,hasMore:false});
 }});
 const next=await h.run();
 assert.equal(next.documentPreview,model.documentPreview);
 assert.equal(calls.length,2);
 assert.equal(calls[1].filters.query,row(9).documentNumber);
 assert.equal(calls[1].limit,50);
});

test('an absent off-page preview is closed only after a complete visibility lookup',async()=>{
 const model={...view(),documentPreview:preview(2,1,9)};
 let count=0;
 const h=harness(model,{readPage:async()=>++count===1?result():result([],{...page,cursor:null,hasMore:false})});
 const next=await h.run();
 assert.equal(next.documentPreview,null);
 assert.match(next.message,/no longer available/);
 assert.deepEqual(next.selectedDocumentIds,model.selectedDocumentIds);
 count=0;
 const partial=harness(model,{readPage:async()=>++count===1?result():result([],{...page,cursor:null,hasMore:true})});
 await assert.rejects(partial.run(),/explicit refresh/);
 assert.equal(model.documentPreview.documentId,id(9));
});

test('permission changes remove management selection; preview access denial closes only the preview',async()=>{
 const model={...view(),documentPreview:preview(1)};
 const h=harness(model,{canManage:false,readPreview:async()=>{throw Object.assign(Error('denied'),{status:403});}});
 const next=await h.run();
 assert.deepEqual(next.selectedDocumentIds,[]);
 assert.deepEqual(next.selectedDocuments,[]);
 assert.equal(next.documentPreview,null);
 assert.equal(next.rows.length,2);
});

test('new foreground selections, filter changes or closed preview invalidate in-flight reads',async()=>{
 for(const change of ['selection','filter','preview','busy']){
  const model={...view(),documentPreview:preview(1)};
  let finish;
  const gate=new Promise(resolve=>{finish=resolve;});
  const h=harness(model,{readPage:async()=>{await gate;return result([row(1,2)]);}});
  const pending=h.run();
  if(change==='selection')h.replace({...model,selectedDocumentIds:[id(2)]});
  if(change==='filter')model.listFilters.query='new';
  if(change==='preview')model.documentPreview=null;
  if(change==='busy')model.busy=true;
  finish();assert.equal(await pending,null,change);
 }
});

test('transient errors never replace the current view or falsely report success',async()=>{
 const model={...view(),documentPreview:preview(1)},h=harness(model,{readPreview:async()=>{throw Object.assign(Error('timeout'),{status:503});}});
 await assert.rejects(h.run(),/timeout/);
 assert.equal(model.documentPreview.documentId,id(1));
 assert.equal(model.busy,false);
});

test('reject wrong cursor/filter or unauthoritative page, even if it contains rows',async()=>{
 for(const bad of [{...page,cursor:null},{...page,appliedFilters:{query:'wrong'}}]){
  await assert.rejects(harness(view(),{readPage:async()=>result([row(1)],bad)}).run(),/could not be verified/);
 }
});

test('the shared scheduler routes a loaded TradeLink register through the quiet signed reader',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(app,/if\(state\.tradeLinkSection==='documents'&&!pendingSelection&&\s*captureTradeLinkBackgroundView\(state\.tradeLinkDraft\)\)\{\s*if\(!await refreshTradeLinkDocumentsQuietly\(serial\)\)return false/);
 const quiet=app.slice(app.indexOf('async function refreshTradeLinkDocumentsQuietly('),app.indexOf('async function loadTradeLinkDrafts('));
 assert.match(quiet,/captured\(state\.tradeLinkDraft\)&&!platformSyncEditInProgress\(\)/);
 assert.match(quiet,/tradeLinkDraftWorkspace\.searchPage\(request\)/);
 assert.doesNotMatch(quiet,/busy:true|loadTradeLinkDrafts\(|openSharedTradeLinkDocument\(/);
 assert.match(quiet,/status:'READ_FAILED',rows:\[\],selected:null/);
 assert.match(app,/readVerifiedTradeLinkPreview\(\{documentId,revision,listed,previous,isCurrent:same\}\)/);
});

test('the verified preview helper refreshes independently signed history and attachments for a historical revision',async()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const source=app.slice(app.indexOf('async function readVerifiedTradeLinkPreview('),app.indexOf('async function openTradeLinkDocument('));
 const calls=[],listed=row(1,4),record={id:id(1),revision:1,board_item_id:listed.boardItemId,
  document_type:'quotation',document_number:listed.documentNumber,workflow_state:'draft',content:{},created_at:'2026-12-20T00:00:00Z'};
 const bundle={currentRevision:4,selected:record,revisions:[{revision:4,approved:false},{revision:1,approved:false}]};
 const state={boardManage:true};
 const make=new Function('state','tradeLinkCanCreate','tradeLinkDraftWorkspace','tradeLinkAttachments',
  'TL03_WORKFLOW_REVIEW_ENABLED','TL03_ATTACHMENTS_ENABLED','ApiError','tradeLinkDisplayRevision',
  source+';return readVerifiedTradeLinkPreview;');
 const read=make(state,()=>false,{
  revisionBundle:async(documentId,revision)=>{calls.push(['revision',documentId,revision]);return bundle;},
  history:async documentId=>{calls.push(['history',documentId]);return [{revision:4}];}
 },{list:async documentId=>{calls.push(['attachments',documentId]);return [{name:'signed file'}];}},true,true,Error,String);
 const refreshed=await read({documentId:id(1),revision:1,listed,previous:preview(3,1),refreshRelated:true,isCurrent:()=>true});
 assert.equal(refreshed.preview.record.revision,1);
 assert.equal(refreshed.preview.latestRecord.revision,4);
 assert.deepEqual(calls,[['revision',id(1),1],['history',id(1)],['attachments',id(1)]]);
 assert.deepEqual(refreshed.preview.attachments,[{name:'signed file'}]);
 calls.length=0;state.boardManage=false;
 const reviewer=await read({documentId:id(1),revision:1,listed,previous:refreshed.preview,refreshRelated:true,isCurrent:()=>true});
 assert.deepEqual(calls,[['revision',id(1),1]]);
 assert.equal(reviewer.preview.attachments,null);assert.equal(reviewer.preview.events,null);
 bundle.currentRevision=5;
 await assert.rejects(read({documentId:id(1),revision:1,listed,previous:reviewer.preview,refreshRelated:true,isCurrent:()=>true}),/history changed/);
});

test('quiet host never overwrites an access decision while a signed page is in flight',async()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const source=app.slice(app.indexOf('async function refreshTradeLinkDocumentsQuietly('),app.indexOf('async function loadTradeLinkDrafts('));
 const state={tradeLinkDraft:view(),boardManage:true,tradeLinkModuleRole:'General Manager',
  context:{workspace_id:'workspace'},tradeLinkSection:'documents'};
 let release;const pending=new Promise(resolve=>{release=resolve;});
 let renders=0;
 const deps={state,auth:{userId:'actor'},routeSerial:1,captureTradeLinkBackgroundView,
  refreshTradeLinkBackgroundView,mergeTradeLinkDocumentSelection,readVerifiedTradeLinkPreview:async()=>null,
  tradeLinkAuthorizedListRoute:()=>true,platformSyncEditInProgress:()=>false,
  tradeLinkDraftWorkspace:{searchPage:async()=>{await pending;return result([row(1,2)]);}},
  renderBackground:()=>{renders++;}};
 const run=new Function(...Object.keys(deps),source+';return refreshTradeLinkDocumentsQuietly;')(...Object.values(deps));
 const current=state.tradeLinkDraft,p=run();
 state.boardManage=false;release();
 assert.equal(await p,false);
 assert.equal(state.tradeLinkDraft,current);assert.equal(renders,0);
});
