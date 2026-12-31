/** CP-INIT-01: initialization is presentation-only and does not gate auth. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {initializationPhaseLabel,startInitialization,setInitializationPhase,finishInitialization} from '../initialization-core.js';

test('startup phases describe real work without invented progress or access success',()=>{
 assert.equal(initializationPhaseLabel('startup'),'Preparing frontend…');
 assert.equal(initializationPhaseLabel('authentication'),'Restoring signed session…');
 assert.equal(initializationPhaseLabel('authorization'),'Verifying workspace access…');
 assert.equal(initializationPhaseLabel('workspace'),'Opening authorized workspace…');
 assert.equal(initializationPhaseLabel('fake'),'Preparing frontend…');
 const app=readFileSync('frontend/app.js','utf8');
 assert.match(app,/if\(await startupVerifiedRead\(async\(\)=>await auth\.restore\(\)\)\)/);
 assert.match(app,/state\.user=auth\.session\.user;\s*await restoreSavedWorkspacePreference\(\);\s*startupCriticalPath\.phase\('workspace-authorization'\)/);
 assert.match(app,/await auth\.signIn\(email,password\);\s*await restoreSavedWorkspacePreference\(\);\s*await refreshWorkspace\(\)/);
 assert.match(app,/setInitializationPhase\('authentication'\)/);
 assert.match(app,/setInitializationPhase\('authorization'\)/);
 assert.match(app,/await startupVerifiedRead\(async\(\)=>await refreshWorkspace\(\),\{/);
 assert.match(app,/startupRecoveryStage='route';\s*setInitializationPhase\('workspace'\)/);
 assert.match(app,/finally\{\s*startupCriticalPath\.end\(\{authenticated:outcome==='AUTHENTICATED'\}\);\s*window\.__APSYNTRA_STARTUP\?\.resolve\(outcome\);\s*finishInitialization\(\);\s*startupBusy=false;/);
 assert.match(app,/if\(pendingExternalSignIn\)/);
 assert.match(app,/if\(workspacePreferenceSyncQueued\)/);
 assert.ok(app.lastIndexOf('finishInitialization()')>app.lastIndexOf('await onRoute()'));
 assert.doesNotMatch(app,/await startInitialization\(/);
});
test('splash is the one-line A with CSS-only motion; no WebGL scene or CDN libraries',()=>{
 const html=readFileSync('index.html','utf8');
 const source=readFileSync('frontend/initialization-core.js','utf8');
 const css=readFileSync('frontend/initialization-core.css','utf8');
 const splash=html.slice(html.indexOf('id="apsyntra-init"'),html.indexOf('id="app"'));
 assert.match(html,/id="apsyntra-init"/);
 assert.match(html,/id="apsyntra-init-phase"/);
 assert.match(html,/id="app"><\/div>/);
 for(const stroke of ['violet','mint','blue'])
  assert.match(splash,new RegExp('class="aps-init-stroke aps-init-'+stroke+'"><i></i>'));
 assert.match(splash,/class="aps-init-mark" aria-hidden="true"/);
 assert.doesNotMatch(splash,/<img|style=/);
 assert.match(splash,/class="aps-init-name"/);
 assert.match(splash,/class="aps-init-content"/);
 assert.doesNotMatch(splash,/aps-init-scene|aps-init-orb|Neural|NEURAL/);
 assert.equal(existsSync('frontend/initialization-neural-scene.js'),false);
 assert.doesNotMatch(source,/import\(|three@|gsap@|webgl/i);
 assert.match(source,/prefers-reduced-motion: reduce/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 for(const name of ['mint','violet','blue','hop'])assert.match(css,new RegExp('@keyframes aps-a-'+name+'\\{'));
 // The loop must stay off the main thread while modules evaluate.
 const loop=css.slice(css.indexOf('@keyframes aps-a-mint'),css.indexOf('/* The mark speaks'));
 assert.doesNotMatch(loop,/(?:width|height|left|top|stroke-dashoffset|filter|background)\s*:/);
 assert.doesNotMatch(css,/https?:\/\//);
 assert.doesNotMatch(source,/fetch\(|XMLHttpRequest|access_token|role|permission/);
 assert.doesNotMatch(html,/data-progress="\d+"/);
});
test('motion-capable browsers get the animated logo without deferring readiness',()=>{
 const node={dataset:{},isConnected:true,querySelector(){return {textContent:''};}};
 globalThis.document={getElementById:id=>id==='apsyntra-init'?node:null};
 globalThis.window={matchMedia(){return {matches:false}}};
 startInitialization();
 assert.equal(node.dataset.graphics,'logo');
 assert.equal(node.dataset.phase,'startup');
 delete globalThis.document;
 delete globalThis.window;
});
test('reduced-motion fallback remains accessible and is removed immediately on readiness',()=>{
 let removed=false;
 const node={dataset:{},isConnected:true,
  classList:{add(v){assert.equal(v,'aps-init-exiting')}},
  setAttribute(k,v){assert.equal(k,'aria-hidden');assert.equal(v,'true')},
  querySelector(sel){assert.equal(sel,'#apsyntra-init-phase');return label},
  remove(){removed=true;this.isConnected=false;},
  addEventListener(){},removeEventListener(){}};
 const label={textContent:''};
 const host={isConnected:true};
 globalThis.document={hidden:false,getElementById(id){
  if(id==='apsyntra-init')return node;
  if(id==='apsyntra-init-scene')return host;
  return null;
 }};
 globalThis.window={WebGL2RenderingContext:function(){},
  matchMedia(){return {matches:true}},clearTimeout(){},setTimeout(){throw Error('Reduced motion must not defer readiness');}};
 startInitialization();
 assert.equal(node.dataset.graphics,'reduced');
 setInitializationPhase('authentication');
 assert.equal(label.textContent,'Restoring signed session…');
 finishInitialization();
 assert.equal(removed,true);
 assert.equal(node.inert,true);
 setInitializationPhase('workspace');
 assert.equal(label.textContent,'Restoring signed session…');
 delete globalThis.document;
 delete globalThis.window;
});
test('saved theme is applied before the stylesheet so the splash never flashes',()=>{
 const html=readFileSync('index.html','utf8');
 const theme=readFileSync('frontend/startup-theme.js','utf8');
 const tag=html.indexOf('<script src="./frontend/startup-theme.js"></script>');
 assert.ok(tag>0&&tag<html.indexOf('rel="stylesheet"'));
 const owner=readFileSync('frontend/monday-inspired-ui.js','utf8');
 const key=owner.match(/const THEME_KEY = '([^']+)'/)[1];
 assert.ok(theme.includes("'"+key+"'"),'same saved preference as the theme owner');
 const run=getItem=>{
  const document={documentElement:{dataset:{}}};
  new Function('document','localStorage',theme)(document,{getItem});
  return document.documentElement.dataset.apsMondayTheme;
 };
 assert.equal(run(()=>'dark'),'dark');
 assert.equal(run(()=>null),'light');
 assert.equal(run(()=>'other'),'light');
 assert.equal(run(()=>{throw Error('blocked')}),'light');
});
