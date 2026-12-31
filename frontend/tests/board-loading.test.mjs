import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderBoardLoading,renderBoardLoadingError,setBoardLoadingVisibility,keepLoadingMotionContinuous} from '../board/presentation/loading.js';
import {resolveApplicationLoadingState} from '../application-loading.js';
const app=readFileSync('frontend/app.js','utf8');
const css=readFileSync('frontend/board-loading.css','utf8');
test('all applications render the same accessible indeterminate splash',()=>{
 const markup=renderBoardLoading();
 for(const application of ['TimeTracker','Fund Tracker','FuelTrack+','TradeLink','Board'])
  assert.equal(renderBoardLoading({application}),markup);
 assert.match(markup,/class="apx-loader" role="status" aria-live="polite" aria-atomic="true"/);
 const html=readFileSync('index.html','utf8');
 const mark=source=>source.slice(source.indexOf('<div class="aps-init-mark"')).split('</div>')[0].replace(/>\s+</g,'><').trim();
 assert.equal(mark(markup),mark(html),'in-app splash and startup splash share one mark');
 assert.match(markup,/Loading your workspace…/);
 assert.doesNotMatch(markup,/TimeTracker|aps-board-loading-preview|orbit|aria-valuenow|<script|<canvas|style=/);
});
test('visibility and reduced motion retain static loading status',()=>{
 assert.match(renderBoardLoading({hidden:true,lowPower:true}),/data-paused="true" data-quality="low"/);
 const node={dataset:{paused:'false'}};
 const root={querySelector(selector){assert.equal(selector,'.apx-loader');return node;}};
 setBoardLoadingVisibility(root,true);
 assert.equal(node.dataset.paused,'true');
 setBoardLoadingVisibility(root,false);
 assert.equal(node.dataset.paused,'false');
 setBoardLoadingVisibility(null,true);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(css,/animation-play-state:paused/);
 assert.match(css,/data-aps-monday-theme="dark"/);
 assert.match(css,/@media\(max-width:700px\)/);
 assert.match(css,/\.apx-loader__sub\{[^}]*5s both/);
});
test('denial remains actionable and escapes untrusted messages',()=>{
 const markup=renderBoardLoadingError('<svg onload="alert(1)">& test',{application:'TimeTracker'});
 assert.match(markup,/role="alert"/);
 assert.match(markup,/TimeTracker unavailable/);
 assert.match(markup,/href="#\/boards"/);
 assert.match(markup,/&lt;svg onload=&quot;alert\(1\)&quot;&gt;&amp; test/);
 assert.doesNotMatch(markup,/<svg|class="apx-loader"/);
});
test('native authorization and attendance read both use the shared splash',()=>{
 assert.ok(app.includes("if(applicationRouteRead){shell(sharedApplicationLoading());return;}"));
 assert.ok(app.includes("beginApplicationRouteRead('TimeTracker')"));
 assert.ok(app.includes("isCurrentApplicationRouteRead(token,applicationRouteRead"));
 assert.match(readFileSync('frontend/application-loading.js','utf8'),/currentHash\s*===\s*token\.hash/);
 assert.match(app,/if\(\(state\.ttReadLoading\|\|state\.nativeInitialRead==='attendance'\)&&!state\.ttAttendance\)/);
 assert.match(app,/if\(\(state\.frtFinanceBusy\|\|state\.nativeInitialRead==='finance'\)&&!state\.frtFinance\)/);
 assert.match(app,/if\(\(state\.fuelTrackBackendBusy\|\|state\.nativeInitialRead==='fueltrack'\)&&!hasCurrentData\)/);
 assert.ok(app.includes("state.ttReadLoading=false;state.ttBusy=false;render()"));
 assert.ok(app.includes("setBoardLoadingVisibility(root,document.hidden)"));
 for(const path of ['frontend/fm1/components.js','frontend/fueltrans-lazy.js','frontend/fueltrans/app.js'])
  assert.match(readFileSync(path,'utf8'),/renderBoardLoading\(\)/);
 assert.match(readFileSync('frontend/fueltrans-native.js','utf8'),/board-loading\.css/);
 assert.match(readFileSync('frontend/fueltrans-native.js','utf8'),/initialization-core\.css/);
 for(const host of ['project-leads','tradelink-react','employee-evaluation','tool-traceability','dda-native','chatroom','intracom','inventory']){
  const source=readFileSync('frontend/'+host+'-host.js','utf8');
  assert.match(source,/showApplicationLoading\(container\)/,host+' uses the shared splash');
  assert.doesNotMatch(source,/textContent\s*=\s*["']Loading /,host+' has no text-only loader');
 }
 for(const host of ['time-tracker-react','fueltrack-react'])
  assert.match(readFileSync('frontend/'+host+'-host.js','utf8'),/renderBoardLoading\(\)/);
});

test('TimeTracker entry replaces the previous signed dashboard while refresh retains the mounted page',()=>{
 const signed={pending:true,hasRenderedShell:true,isSignedIn:true,
  userId:'actor',workspaceId:'workspace',renderedScope:'actor|workspace'};
 assert.equal(resolveApplicationLoadingState({...signed,destinationEntryPending:true}),'show-loader');
 assert.equal(resolveApplicationLoadingState(signed),'retain-shell');
 assert.equal(resolveApplicationLoadingState({...signed,pending:false,destinationEntryPending:true}),'ready');
 assert.equal(resolveApplicationLoadingState({...signed,renderedScope:'other|workspace'}),'show-loader');
 assert.equal(resolveApplicationLoadingState({...signed,workspaceTransitionPending:true}),'show-loader');
 assert.match(app,/destinationEntryPending:timeTrackerEntryPending/);
 assert.match(app,/state\.ttStandalone=true;state\.view='time-tracker';state\.ttAttendance=null;/);
 assert.match(app,/if\(tab==='attendance'&&!state\.board\)state\.nativeInitialRead=null;/);
 assert.ok(app.includes(".aps-time-tracker-shell .main-content > .apx-loader'))return;"));
 assert.match(css,/\.aps-time-tracker-shell \.apx-loader__inner\{animation:none;\}/);
 assert.match(readFileSync('frontend/mobile-home.css','utf8'),/\.aps-time-tracker-shell > \.main-content:has\(> \.apx-loader\)/);
});

test('a redrawn splash continues the loop instead of restarting it',()=>{
 let onStart;
 const mark=startTime=>({animationName:'aps-a-mint',playState:'running',startTime});
 keepLoadingMotionContinuous({getAnimations:()=>[mark(100)],addEventListener(type,fn){assert.equal(type,'animationstart');onStart=fn;}});
 const next=mark(900),other={animationName:'apx-in',playState:'running',startTime:900},paused={...mark(null),playState:'paused'};
 onStart({animationName:'aps-a-mint',target:{getAnimations:()=>[next,other,paused]}});
 assert.equal(next.startTime,100);
 assert.equal(other.startTime,900);
 assert.equal(paused.startTime,null);
});
