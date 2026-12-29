import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sidebarIcon,sidebarIconName,animateSidebarSelection,stopSidebarSelection} from '../sidebar-visuals.js';
import {LUCIDE_ICON_NAMES,lucideMarkup} from '../lucide-icons.js';

const app=readFileSync('frontend/app.js','utf8');
const css=readFileSync('frontend/sidebar-experience.css','utf8');
const html=readFileSync('index.html','utf8');
const smoke=readFileSync('scripts/pages-smoke.mjs','utf8');
const sidebar=app.slice(app.indexOf('function sidebarNav('),
 app.indexOf('/** Signed session-local basemap opt-in.'));

test('signed sidebar preserves the required route vocabulary and active semantics',()=>{
 assert.match(sidebar,/class="sidebar aps-sidebar" aria-label="Workspace sidebar"/);
 assert.match(sidebar,/' aria-current="page"'/);
 // CP-SHELL-06: Dashboard, Teams, Settings and the verified diagnostics are in the Manage workspace menu.
 assert.match(sidebar,/\{label:'Dashboard',icon:'layout-dashboard',href:'#\/overview'\}/);
 assert.match(sidebar,/href="#\/boards\/'\+e\(board\.id\)/);
 assert.match(sidebar,/\{label:'12-board foundation',icon:'layers',href:'#\/foundation'\}/);
 assert.match(sidebar,/\{label:'Access acceptance',icon:'shield-check',href:'#\/security'\}/);
 assert.match(sidebar,/\{label:'Settings',icon:'settings',href:'#\/settings'\}/);
 assert.doesNotMatch(sidebar,/sidebarNav\('#\/native-application-access'/);
 assert.doesNotMatch(app,/account-access-recovery|href="#\/native-application-access"/);
 assert.match(sidebar,/\{label:'Pages acceptance',icon:'list-checks',href:'#\/acceptance'\}/);
 assert.doesNotMatch(sidebar,/sidebarNav\('#\/role-configuration','Role Configuration','roles'/);
 assert.match(sidebar,/\{label:'Teams',icon:'users',href:'#\/user-role-management'\}/);
 assert.match(sidebar,/state\.roleVerified===true/);
 assert.match(sidebar,/aria-label="Manage workspace"/);
 assert.match(sidebar,/aria-label="Primary"/);
 assert.match(sidebar,/renderContentSection\(\{/);
});
test('workspace and recent board lists use existing authorized state only',()=>{
 assert.match(sidebar,/renderWorkspaceSwitcher\(\{id:state\.context\?\.workspace_id,name:workspaceName\(\)\},\{directory:currentWorkspaceDirectory\(\)\}\)/);
 assert.match(sidebar,/const contentBoards=\(\)=>state\.boards\.filter\(board=>!isStandaloneApplicationBoard\(board\)\);/);
 assert.match(sidebar,/const active=selectedNav==='recent:'\+board\.id/);

 assert.match(sidebar,/href="#\/boards\/'\+e\(board\.id\)/);
 assert.match(sidebar,/e\(title\)/);
 assert.match(app,/href="#\/settings" class="avatar top-avatar"/);
 assert.doesNotMatch(sidebar,/class="side-bottom"/);
 assert.match(app,/case 'logout':/);
 assert.doesNotMatch(sidebar,/(?:fetch|XMLHttpRequest|setItem|localStorage)\s*\(/);
});
test('brand uses approved image and retains the signed shell controls',()=>{
 assert.match(sidebar,/src="\.\/frontend\/apsyntra-logo\.webp"/);
 assert.match(sidebar,/href="#\/overview" class="brand"/);
 assert.match(app,/function shell\(body\)\{/);
 assert.match(app,/class="shell">\$\{sidebar\(\)\}<main class="main"/);
 assert.match(app,/animateSidebarSelection\(root.querySelector\('\.aps-sidebar'\),currentSidebarNavigation\(\)\)/);
 assert.match(app,/stopSidebarSelection\(\)/);
 assert.match(app,/state\.context\?\.profile\?\.platform_role/);
});
test('constant Lucide icon set excludes user-controlled markup and interactive handlers',()=>{
 for(const name of ['overview','boards','tradelink','foundation','security','roles',
  'users','settings','acceptance','recent','logout']){
  const icon=sidebarIcon(name);
  const canonical=sidebarIconName(name);
  assert.ok(LUCIDE_ICON_NAMES.includes(canonical),name);
  assert.match(icon,/^<svg class="sidebar-svg-icon lucide lucide-/);
  assert.match(icon,new RegExp('data-lucide-icon="'+canonical+'"'));
  assert.match(icon,/aria-hidden="true" focusable="false"/);
  assert.ok(icon.endsWith(lucideMarkup(canonical)+'</svg>'),name);
  assert.doesNotMatch(icon,/class="icon-outline"|class="icon-solid"|\son\w+=|\sstyle=|<script/);
 }
 assert.equal(sidebarIcon('unknown'),sidebarIcon('boards'));
});
test('sidebar styling is exclusively scoped and retains responsive accessibility',()=>{
 assert.match(html,/frontend\/sidebar-experience\.css/);
 assert.match(css,/#app \.aps-sidebar/);
 assert.match(css,/@media\(max-width:810px\)/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(css,/@media\(prefers-contrast:more\)/);
 assert.match(css,/\.nav-link:focus-visible/);
 assert.match(css,/\.sign-out:focus-visible/);
 assert.match(css,/\.sidebar-nav-scroll/);
 assert.match(css,/overflow-y:auto/);
 assert.match(css,/overscroll-behavior:contain/);
 assert.match(css,/height:100dvh/);
 assert.doesNotMatch(css,/url\(\s*https?:|@import|animation:.*infinite/);
 assert.match(smoke,/'frontend\/sidebar-experience\.css'/);
 assert.match(smoke,/'frontend\/sidebar-visuals\.js'/);
});
test('view-only native motion cancels on replacement and respects reduced motion',()=>{
 const oldWindow=globalThis.window;
 let calls=0,cancels=0,selectorCalls=0;
 const current={animate(frames,opts){
  calls++;
  assert.equal(frames.length,2);
  assert.equal(opts.duration,190);
  return {cancel(){cancels++;}};
 }};
 const side={isConnected:true,querySelector(sel){
  selectorCalls++;
  assert.equal(sel,'.nav-link.active');
  return current;
 }};
 try{
  globalThis.window={matchMedia:()=>({matches:false})};
  stopSidebarSelection();
  animateSidebarSelection(side,'overview');
  assert.equal(calls,1);
  animateSidebarSelection(side,'overview');
  assert.equal(calls,1,'re-render on same route must not replay animation');
  animateSidebarSelection(side,'boards');
  assert.equal(calls,2);
  assert.equal(cancels,1,'same-route replacement releases the previous animation');
  stopSidebarSelection();
  assert.equal(cancels,2);
  globalThis.window={matchMedia:()=>({matches:true})};
  animateSidebarSelection(side,'settings');
  assert.equal(calls,2,'reduced motion must suppress animation');
  assert.equal(selectorCalls,2,'reduced motion must avoid selector/WAAPI work');
 }finally{
  stopSidebarSelection();
  globalThis.window=oldWindow;
 }
});
test('sidebar visuals never fetch, change permissions, create GPU loops or inject CSSOM',()=>{
 const source=readFileSync('frontend/sidebar-visuals.js','utf8');
 assert.doesNotMatch(source,/WebGL|requestAnimationFrame|fetch\(|XMLHttpRequest|new Worker/);
 assert.doesNotMatch(source,/setAttribute\(\s*['"]style|\.style\s*\.|\.cssText\s*=/);
 assert.doesNotMatch(source,/auth\.|db\.|roleVerified|grant|permission|token/i);
});

test('the signed sidebar uses neutral surfaces without changing the workspace palette',()=>{
 const signedLayer=css.slice(css.indexOf('@layer signed-navigation'));
 for(const [token,light,dark] of [
  ['surface','#fff','#202020'],['hover','#f4f4f4','#2c2c2c'],['selected','#eaeaea','#393939'],
 ]){
  assert.ok(signedLayer.includes(`--rail-${token}: ${light};`),`light ${token}`);
  assert.ok(signedLayer.includes(`--rail-${token}: ${dark};`),`dark ${token}`);
 }
 assert.match(signedLayer,/background: var\(--rail-surface\) !important/);
 assert.doesNotMatch(signedLayer,/--rail-surface: var\(--shell-surface\)/);
 assert.doesNotMatch(signedLayer,/#(?:091e46|1357ce|51f0d1)\b/i);
 assert.match(signedLayer,/\.aps-sidebar-app-child\.is-current/);
 assert.match(signedLayer,/\.aps-sidebar-app-sections:not\(\[hidden\]\) \.is-current/);
});
