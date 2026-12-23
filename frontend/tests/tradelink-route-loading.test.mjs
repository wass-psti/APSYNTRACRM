import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initialTradeLinkDraftView,resetTradeLinkDraftForm,tradeLinkDraftEditHref,tradeLinkDraftHasUnsavedChanges} from '../tradelink-draft-state.js';
import {TradeLinkDraftWorkspace} from '../tradelink-draft-workspace.js';

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const app=read('app.js');
const state=read('tradelink-draft-state.js');
const renderer=read('tradelink-application.js');

test('initial route state is lightweight and independent of the signed editor graph',()=>{
 assert.doesNotMatch(state,/tradelink-draft-workspace|tradelink-application\.js|quotation-approval-routing|use-time-now-button/);
 for(const type of ['esi','packing','delivery','payment','quotation','po']){
  const fresh=initialTradeLinkDraftView(type);
  assert.equal(fresh.status,'READ_PENDING');
  assert.deepEqual(fresh.formValues,{documentType:type});
  assert.equal(fresh.unsavedChanges,false);
  const reset=resetTradeLinkDraftForm({...fresh,unsavedChanges:true,formValues:{documentType:type,customerName:'unsaved'}});
  assert.deepEqual(reset.formValues,{documentType:type});
  assert.equal(tradeLinkDraftHasUnsavedChanges(reset),false);
  assert.notEqual(reset.draftLineId,fresh.draftLineId);
 }
 assert.equal(initialTradeLinkDraftView('unknown').formValues,null);
 assert.equal(tradeLinkDraftEditHref('bad'),'');
 assert.equal(tradeLinkDraftEditHref('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),'#/tradelink/drafts/edit/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
});

test('native TradeLink route loads code concurrently with its unchanged signed context check',()=>{
 assert.doesNotMatch(app,/from ['"]\.\/tradelink-(?:ui|application|draft-workspace)\.js/);
 const route=app.slice(app.indexOf("if(parts[0]==='tradelink')"),app.indexOf("if(parts[0]==='fueltrack')"));
 assert.match(route,/beginApplicationRouteRead\('TradeLink'\)/);
 assert.match(route,/Promise\.all\(\[\s*db\.nativeApplicationBoardContext\('tradelink'\),prepareTradeLinkRouteUi\(\)/);
 assert.match(route,/if\(!finishApplicationRouteRead\(routeRead\)\)return/);
 assert.match(route,/await loadBoard\(TRADELINK_BOARD_ID,'tradelink',tradeLinkRoute\.draftType,tradeLinkRoute\.editId,tradeLinkContext\)/);
 assert.match(route,/await openPendingNativeSearchRecord\(TRADELINK_BOARD_ID\)/);
 assert.match(app,/tradeLinkRouteUiPromise=null;throw error/);
});

test('search uses the signed native reader without fetching document editors',()=>{
 const search=app.slice(app.indexOf('const tradeLinkNativeSearchAdapter='),app.indexOf('const frtNativeSearchAdapter='));
 assert.match(search,/await tradeLinkClient\.searchPage\(/);
 assert.match(search,/visibilityMode:'visible'/);
 assert.match(search,/Math\.max\(1,Math\.min\(20/);
 assert.doesNotMatch(search,/prepareTradeLinkRouteUi|tradeLinkDraftWorkspace/);
 // On the editor route, reuse the exact same client instead of starting a second session.
 const client={searchPage:async()=>({rows:[],hasMore:false,nextCursor:null,totalCount:0})};
 const workspace=new TradeLinkDraftWorkspace({client});
 assert.equal(workspace.client,client);
});

test('lazy importers address one exact workspace version and retain #1776 cache protection',()=>{
 const dynamic=app.match(/import\(['"](\.\/tradelink-draft-workspace\.js\?v=[^'"]+)['"]\)/)?.[1];
 const nested=renderer.match(/from ['"](\.\/tradelink-draft-workspace\.js\?v=[^'"]+)['"]/)?.[1];
 assert.ok(dynamic);
 assert.equal(dynamic,nested);
 assert.match(dynamic,/cp-tl-rich-desc-all-01-20261223-cp-crm-route-loading-tl-20261223$/);
 assert.match(app,/import\('\.\/tradelink-ui\.js\?v=[^']+cp-crm-route-loading-tl-20261223'\)/);
 assert.match(read('tradelink-ui.js'),/tradelink-application\.js\?v=[^']+cp-crm-route-loading-tl-20261223/);
 assert.match(read('tradelink-react-host.js'),/REACT_HOST_VERSION = "[^"]+cp-tl-rich-desc-all-01-20261223"/);
});
