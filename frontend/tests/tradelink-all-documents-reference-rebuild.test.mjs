import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TRADELINK_BOARD_ID} from '../tradelink-board-items.js';
import {initialTradeLinkDraftView,renderTradeLinkDocumentRepository,
 tradeLinkUpdatedDateMatches,updateTradeLinkDraftListUI}
 from '../tradelink-draft-workspace.js';

const workspace='00000000-0000-4000-8000-000000000001';
const id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const detail={board:{id:TRADELINK_BOARD_ID,workspace_id:workspace,
 name:'TradeLink',status:'active',description:'[APSYNTRA:MODULE:tradelink:v1]'},
 groups:[],items:[],columns:[]};
const row={documentId:id,boardItemId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
 documentNumber:'Q-001',clientName:'Reference Client',documentType:'quotation',
 revision:2,workflowState:'draft',archived:false,hidden:false,
 createdAt:'2026-11-08T20:00:00+08:00',updatedAt:'2026-11-08T22:12:00+08:00'};
const render=(canManage=true)=>renderTradeLinkDocumentRepository({
 detail,workspaceId:workspace,canManage,
 view:{...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',rows:[row]}
});

test('reference All Documents uses real signed row fields, compact menu, and no fabricated totals',()=>{
 const html=render();
 assert.match(html,/<h2 id="tl-domain-repository-title">All Documents/);
 assert.match(html,/tl-ref-count-badge">1<\/span>/);
 assert.match(html,/Create New Document/);
 assert.match(html,/data-action="tradelink-documents-refresh"/);
 assert.match(html,/data-tradelink-domain-record data-document-id="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"/);
 assert.match(html,/id="tl-select-visible-documents"/);
 assert.match(html,/data-tl-select-document/);
 assert.match(html,/data-tl-selected-count/);
 assert.match(html,/data-action="tradelink-documents-clear-selection"/);
 assert.match(html,/data-action="tradelink-documents-delete-selection"/);
 assert.match(html,/data-action="tradelink-documents-hide-selection"/);
 assert.match(html,/data-action="tradelink-documents-unhide-selection"/);
 assert.match(html,/name="visibilityMode"/);
 assert.match(html,/data-tradelink-action-menu/);
 assert.match(html,/data-aps-popover-target="tl-doc-menu-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"/);
 assert.match(html,/aria-haspopup="menu"/);
 assert.match(html,/popover="manual"/);
 assert.match(html,/Preview\/Edit/);
 assert.match(html,/data-action="tradelink-document-print"/);
 assert.match(html,/data-action="tradelink-draft-archive"/);
 assert.match(html,/data-tradelink-document-edit/);
 assert.match(html,/Workflow Status/);
 assert.match(html,/tl-doc-status--draft/);
 assert.match(html,/Nov 08, 2026/);
 assert.match(html,/Quotation/);
 assert.doesNotMatch(html,/₱18,520|Watchdog Automation Sales and Services|Q-011692|100 documents|Auto-sync enabled/);
 assert.doesNotMatch(html,/data-action="tradelink-document-delete"|data-action="tradelink-export-excel"/);
});

test('manager All Documents shows the persisted visibility state for every row',()=>{
 const visibleHtml=render();
 assert.ok(visibleHtml.includes('<th class="tl-ref-visibility-column" scope="col">Visibility</th>'));
 assert.ok(visibleHtml.includes('data-tl-visibility-status="visible"'));
 assert.ok(visibleHtml.includes('>Visible</span>'));

 const hiddenRow={...row,hidden:true};
 const hiddenHtml=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,canManage:true,
  view:{...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',rows:[hiddenRow],
   listFilters:{...initialTradeLinkDraftView().listFilters,visibilityMode:'hidden'}}});
 assert.ok(hiddenHtml.includes('data-tl-visibility-status="hidden"'));
 assert.ok(hiddenHtml.includes('>Hidden</span>'));
 assert.ok(!hiddenHtml.includes('data-tl-visibility-status="visible"'));
});

test('shared workspace members retain the shared document view without manager-only visibility controls',()=>{
 const html=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,canManage:false,
  view:{...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',sharedVisibility:true,rows:[row]}});
 assert.match(html,/data-tradelink-domain-record/);
 assert.doesNotMatch(html,/tl-ref-visibility-column|data-tl-visibility-status|name="visibilityMode"/);
 assert.doesNotMatch(html,/data-action="tradelink-documents-hide-selection"|data-action="tradelink-documents-unhide-selection"/);
});

test('visibility labels use the existing Lucide eye icons and include dark-theme styles',()=>{
 const presentation=readFileSync('frontend/apps/TradeLink/ui/TradeLinkPresentation.tsx','utf8');
 const css=readFileSync('frontend/tradelink-reference-ui.css','utf8');
 assert.match(presentation,/\.tl-doc-visibility-icon/);
 assert.match(presentation,/"eye-off"/);
 assert.match(presentation,/"eye"/);
 assert.match(css,/\.tl-doc-visibility-status--visible/);
 assert.match(css,/\.tl-doc-visibility-status--hidden/);
 assert.ok(css.includes('html[data-aps-monday-theme="dark"] .tl-reference-portal .tl-doc-visibility-status--visible'));
});



test('All Documents restores selected checkbox IDs after a render and exposes scoped bulk actions',()=>{
 const html=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,canManage:true,
  view:{...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',rows:[row],
   selectedDocumentIds:[id],selectedDocuments:[row]}});
 assert.match(html,new RegExp('data-document-id="'+id+'" checked'));
 assert.match(html,/1 selected/);
 assert.match(html,/data-action="tradelink-documents-export-selection"/);
 assert.match(html,/data-action="tradelink-documents-delete-selection"/);
 assert.match(html,/data-action="tradelink-documents-hide-selection"/);
 assert.match(html,/data-action="tradelink-documents-unhide-selection"/);
 assert.match(html,/data-action="tradelink-documents-clear-selection"/);
});


test('hidden document view enables Unhide only for selected hidden records',()=>{
 const hiddenRow={...row,hidden:true};
 const html=renderTradeLinkDocumentRepository({detail,workspaceId:workspace,canManage:true,
  view:{...initialTradeLinkDraftView(),status:'AUTHORIZED_READ',rows:[hiddenRow],
   listFilters:{...initialTradeLinkDraftView().listFilters,visibilityMode:'hidden'},
   selectedDocumentIds:[id],selectedDocuments:[hiddenRow]}});
 assert.match(html,/data-action="tradelink-documents-unhide-selection"(?! disabled)/);
 assert.match(html,/data-action="tradelink-documents-hide-selection" disabled/);
});

test('reference controls use a bounded updatedAt range, not a fabricated document issue date',()=>{
 assert.equal(tradeLinkUpdatedDateMatches(row.updatedAt,'2026-11-08','2026-11-08'),true);
 assert.equal(tradeLinkUpdatedDateMatches(row.updatedAt,'2026-11-09',''),false);
 assert.equal(tradeLinkUpdatedDateMatches(row.updatedAt,'','2026-11-07'),false);
 assert.equal(tradeLinkUpdatedDateMatches('bad','2026-11-08','2026-11-08'),false);
 assert.equal(tradeLinkUpdatedDateMatches('bad','',''),true);
 const html=render();
 for(const preset of ['today','week','month','30','clear'])
  assert.match(html,new RegExp('data-range="'+preset+'"'));
 assert.match(html,/Last updated \(UTC\)/);
 assert.match(html,/id="tl-doc-updated-start"[^>]+data-tl-updated-start/);
 assert.match(html,/id="tl-doc-updated-end"[^>]+data-tl-updated-end/);
 assert.match(html,/data-action="tradelink-documents-apply-dates"/);
 assert.match(html,/More filters and sorting/);
 assert.match(html,/Global search, sorting and date filtering require the unified server repository query/);
 assert.match(html,/name="archiveMode"/);
 assert.match(html,/name="sortBy"/);
 const source=readFileSync('frontend/app.js','utf8');
 assert.match(source,/case 'tradelink-documents-apply-dates':/);
 assert.match(source,/state\.tradeLinkDraft\?\.status!=='AUTHORIZED_READ'/);
 const handler=source.slice(source.indexOf("case 'tradelink-documents-date':"),
  source.indexOf("case 'tradelink-documents-module':"));
 assert.match(handler,/updatedFrom:start\.value,updatedTo:end\.value/);
 assert.match(handler,/await loadTradeLinkDrafts\(routeSerial,\{cursor:null,history:\[\],pageIndex:0,filters\}\)/);
 assert.doesNotMatch(handler,/localStorage|\.rpc\(/);
});

test('date filter changes only locally loaded, signed record visibility',()=>{
 const fakeRow=(date)=>({hidden:false,dataset:{documentNumber:'Q-001',documentType:'quotation',
  workflowState:'draft',archived:'false',updatedAt:date}});
 const included=fakeRow('2026-11-08T06:00:00Z');
 const excluded=fakeRow('2026-11-06T06:00:00Z');
 const start={value:'2026-11-08'},end={value:'2026-11-09'};
 const count={textContent:''},empty={hidden:true},ordered=[];
 const container={
  querySelectorAll:()=>[included,excluded],
  querySelector(selector){
   if(selector==='[data-tl-updated-start]')return start;
   if(selector==='[data-tl-updated-end]')return end;
   if(selector==='[data-tradelink-domain-count]')return count;
   if(selector==='[data-tradelink-domain-no-match]')return empty;
   if(selector==='[data-tradelink-domain-list-body]')return {appendChild:row=>ordered.push(row)};
   return null;
  }
 };
 assert.equal(updateTradeLinkDraftListUI(container,{}),1);
 assert.equal(included.hidden,false);
 assert.equal(excluded.hidden,true);
 assert.equal(count.textContent,'1 of 2 authorized records in this response');
 assert.equal(ordered.length,2);
});

test('denied users cannot see record actions or use document filters',()=>{
 const html=render(false);
 assert.doesNotMatch(html,/data-tradelink-domain-record|tl-doc-menu-bbbbbbbb/);
 assert.doesNotMatch(html,/Create New Document/);
 assert.match(html,/data-action="tradelink-documents-date"[^>]+disabled/);
});

test('visibility release invalidates the complete TradeLink browser module cache chain',()=>{
 const version='cp-tl-visibility-03a-20261211';
 const index=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const ui=readFileSync(new URL('../tradelink-ui.js',import.meta.url),'utf8');
 const application=readFileSync(new URL('../tradelink-application.js',import.meta.url),'utf8');
 const reactHost=readFileSync(new URL('../tradelink-react-host.js',import.meta.url),'utf8');
 const entryVersion=index.match(/frontend\/app\.js\?v=([^"]+)/)?.[1]||'';
 const styleVersion=index.match(/apsyntra-styles\.bundle\.css\?v=([^"]+)/)?.[1]||'';
 const uiVersion=app.match(/tradelink-ui\.js\?v=([^']+)/)?.[1]||'';
 const directDraftVersion=app.match(/tradelink-draft-workspace\.js\?v=([^']+)/)?.[1]||'';
 const applicationVersion=ui.match(/tradelink-application\.js\?v=([^']+)/)?.[1]||'';
 const repositoryVersion=application.match(/tradelink-draft-workspace\.js\?v=([^']+)/)?.[1]||'';
 const reactHostImportVersion=app.match(/tradelink-react-host\.js\?v=([^']+)/)?.[1]||'';
 const reactHostBundleVersion=reactHost.match(/REACT_HOST_VERSION\s*=\s*"([^"]+)"/)?.[1]||'';
 for(const [name,value] of Object.entries({
  entryVersion,styleVersion,uiVersion,directDraftVersion,applicationVersion,repositoryVersion,
  reactHostImportVersion,reactHostBundleVersion
 }))assert.ok(value.endsWith(version),name+' must invalidate the TradeLink visibility release');
 assert.equal(uiVersion,directDraftVersion);
 assert.equal(uiVersion,applicationVersion);
 assert.equal(uiVersion,repositoryVersion);
 assert.equal(reactHostImportVersion,reactHostBundleVersion);
});
