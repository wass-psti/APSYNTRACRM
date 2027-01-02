import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {overviewIcon,mountOverviewMotion,stopOverviewMotion} from '../overview-visuals.js';
import {boardIcon} from '../board-icons.js';
import {signedCrmRoleLabel,signedCrmIdentityLabel} from '../crm-role-context.js';
import {workspaceRelationLabel} from '../workspace-relation-context.js';

const app=readFileSync('frontend/app.js','utf8');
const css=readFileSync('frontend/overview-experience.css','utf8');
const html=readFileSync('index.html','utf8');
const smoke=readFileSync('scripts/pages-smoke.mjs','utf8');
const previewStart=app.indexOf('function overviewBoardPreview(');
const start=app.indexOf('function overview(){');
const end=app.indexOf('function boardsPage(){',start);
const view=app.slice(previewStart,end);
const card=app.slice(app.indexOf('function boardCard(board,index,catalog){'),app.indexOf('function empty(',app.indexOf('function boardCard(board,index,catalog){')));

test('overview is isolated from signed sidebar and other board views',()=>{
 assert.ok(start>0&&end>start);
 assert.match(view,/return \`<div class="aps-overview" data-overview-design data-immersive="true">/);
 assert.match(app,/root\.querySelector\('\.main'\)\?\.classList\.toggle\('aps-overview-shell',state\.view==='overview'\)/);
 assert.match(app,/mountOverviewMotion\(root\.querySelector\('\.aps-overview'\),state\.view\)/);
 assert.match(app,/stopOverviewMotion\(\)/);
 assert.match(app,/function shell\(body\)\{/);
 assert.match(app,/class="shell">\$\{sidebar\(\)\}<main class="main"/);
 assert.match(html,/frontend\/overview-experience\.css/);
 assert.match(smoke,/'frontend\/overview-experience\.css'/);
 assert.match(smoke,/'frontend\/overview-visuals\.js'/);
});
test('all four metrics remain based on authoritative signed board and role state',()=>{
 assert.match(view,/visibleBoards\.reduce\(\(a,b\)=>a\+\(Number\(b\.item_count\)\|\|0\),0\)/);
 assert.match(view,/visibleBoards\.length/);
 assert.match(view,/signedCrmRoleLabel\(state\.crmRoleSnapshot,state\.context\)/);
 for(const label of ['Active boards','Board items','Workspace status','Your access']){
  assert.ok(view.includes(label),label);
 }
 assert.match(view,/aria-label="Workspace statistics"/);
 assert.match(view,/class="stat-value csp-u041"/);
 assert.match(view,/class="stat-value csp-u042"/);
 assert.doesNotMatch(view,/\b94%\b|\b8 workflows\b/);
});
test('overview retains exact page navigation, refresh, new-board and board-card handlers',()=>{
 assert.match(view,/data-action="refresh"/);
 assert.match(view,/data-action="new-board"/);
 assert.match(view,/href="#\/boards"/);
 assert.match(view,/recent\.map\(boardCard\)/);
 assert.match(view,/overviewBoardPreview\(visibleBoards\)/);
 assert.doesNotMatch(view,/state\.boards\.slice\(0,6\)/);
 assert.match(card,/return '<article class="board-card"/);
 assert.match(card,/class="board-card-actions"/);
 assert.match(card,/class="board-card-main"/);
 assert.match(card,/class="board-symbol '/);
 assert.doesNotMatch(card,/class="board-card-symbol-link"/);
 assert.match(card,/aria-label="Open '/);
 assert.match(card,/boardCardActionState\(board\)/);
 assert.match(card,/data-action="board-card-trash"/);
 assert.match(card,/data-action="board-card-edit"/);
 assert.match(card,/data-action="board-card-restore"/);
 assert.match(app,/await db\.allowed\(id,'manage'\)/);
 assert.match(app,/case 'refresh':/);
 assert.match(app,/case 'new-board':/);
});

test('Overview preview excludes standalone application boards without mutating the signed board catalog',()=>{
 const start=app.indexOf('function overviewBoardPreview(');
 const end=app.indexOf('function overview(){',start);
 assert.ok(start>=0&&end>start);
 const select=new Function('boards','isStandaloneApplicationBoard','limit',
  app.slice(start,end)+'\nreturn overviewBoardPreview(boards,limit);');
 const canonical={id:'264ca40d-6e4a-4e4f-97e6-3bd77c97cd88',name:'TradeLink',item_count:4};
 const duplicate={id:'d8aeffbf-afea-42ba-bb88-a84cbedf86bf',name:'TradeLink',item_count:0};
 const fuelTrack={id:'fueltrack',name:'FuelTrack+ v3',item_count:8};
 const other={id:'other',name:'Other',item_count:1};
 const boards=[canonical,duplicate,fuelTrack,other];
 const before=[...boards];
 const preview=select(boards,board=>['TradeLink','FuelTrack+ v3'].includes(board?.name),6);
 assert.deepEqual(preview,[other]);
 assert.deepEqual(boards,before,'the authoritative board catalog remains unchanged');
});

test('Overview preview keeps its requested limit after excluding application-managed boards',()=>{
 const start=app.indexOf('function overviewBoardPreview(');
 const end=app.indexOf('function overview(){',start);
 const select=new Function('boards','isStandaloneApplicationBoard','limit',
  app.slice(start,end)+'\nreturn overviewBoardPreview(boards,limit);');
 const boards=[{id:'tl',name:'TradeLink'},...Array.from({length:8},(_,i)=>({id:String(i),name:'Board '+i}))];
 assert.equal(select(boards,()=>null,0).length,0);
 assert.equal(select(boards,board=>board?.name==='TradeLink',3).length,3);
});

test('overview uses escaped identity and board descriptions, no mock operational data',()=>{
 assert.match(view,/e\(name\(\)\.split\(' '\)\[0\]\)/);
 assert.match(card,/e\(board\.name\)/);
 assert.match(card,/e\(publicBoardDescription\(board\)\)/);
 assert.doesNotMatch(view,/Supabase Auth connected/);
 assert.doesNotMatch(view,/Board permissions are centralized/);
 assert.doesNotMatch(view,/Native issue transactions/);
 assert.match(view,/aria-labelledby="overview-title"/);
 assert.match(view,/aria-hidden="true"/);
 assert.doesNotMatch(view,/\sonclick=|\sonmouseover=|\sstyle="/);
});
test('overview board summary clarifies limited preview, formats signed counts and keeps paths',()=>{
 const render=new Function('state','name','e','overviewIcon','boardCard','empty',
  'signedCrmRoleLabel','signedCrmIdentityLabel','workspaceRelationLabel','TRADELINK_BOARD_ID','isStandaloneApplicationBoard',
  'boardIcon',
  // CP-SHELL-02: the dashboard also renders permission-filtered applications.
  'const favorites={has:()=>false,list:()=>[]},favoriteRef=href=>href,navigationApplications=()=>[],contentBoards=()=>[];const dashboardApplications=()=>[];const sidebarIcon=()=>"";const oiIcon=()=>"";'+view+'\nreturn overview();');
 const boards=Array.from({length:175},(_,i)=>({id:String(i),name:'Board '+i,item_count:i===0?6212:0}));
 const state={boards,roleVerified:false,context:{profile:{platform_role:'employee'}}};
 const html=render(state,()=> 'Example User',String,()=>'',b=>'<article data-id="'+b.id+'"></article>',
  ()=>'<div>Empty board</div>',signedCrmRoleLabel,signedCrmIdentityLabel,workspaceRelationLabel,
  '264ca40d-6e4a-4e4f-97e6-3bd77c97cd88',board=>board?.name==='TradeLink',boardIcon);
 assert.match(html,/role="group" aria-label="Active boards: 175"/);
 assert.match(html,/role="group" aria-label="Board items: 6,212"/);
 assert.match(html,/Showing 6 of 175 available boards/);
 assert.match(html,/aria-labelledby="overview-boards-title"/);
 assert.equal((html.match(/<article data-id=/g)||[]).length,6);
 assert.match(html,/href="#\/boards"/);
 assert.doesNotMatch(html,/Workspace essentials/);
 assert.match(css,/overview-board-count/);
 assert.match(css,/overview-hero \.head-actions button\{min-height:44px/);
 assert.match(css,/overview-board-grid \.board-card p\{font-size:12px/);
});
test('static SVG icons and CSS support reduced motion, focus and mobile without GPU loops',()=>{
 for(const icon of ['refresh','plus','grid','items','pulse','shield','arrow','lock','check']){
  const svg=overviewIcon(icon);
  assert.match(svg,/^<svg class="overview-svg-icon"/);
  assert.match(svg,/aria-hidden="true"/);
  assert.match(svg,/<\/svg>$/);
  assert.doesNotMatch(svg,/\son\w+=|\sstyle=|<script/);
 }
 assert.equal(overviewIcon('unsupported'),overviewIcon('grid'));
 assert.match(css,/#app \.aps-overview/);
 assert.match(css,/#app \.aps-overview-shell/);
 assert.match(css,/@media\(max-width:1250px\)/);
 assert.match(css,/@media\(max-width:1090px\)/);
 assert.match(css,/@media\(max-width:650px\)/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(css,/@media\(prefers-contrast:more\)/);
 assert.match(css,/\.overview-hero button:focus-visible/);
 assert.match(css,/\.inline-link:focus-visible/);
 assert.match(css,/\.board-card-main:focus-visible/);
 assert.doesNotMatch(css,/@import|url\(\s*https?:|animation:.*infinite/);
 const visuals=readFileSync('frontend/overview-visuals.js','utf8');
 assert.doesNotMatch(visuals,/WebGL|requestAnimationFrame|setInterval|new Worker|fetch\(/);
 assert.doesNotMatch(visuals,/\.style\s*\.|\.cssText\s*=|setAttribute\s*\(\s*['"]style/);
});
test('mounted overview components remain stationary on entry and refresh',()=>{
 let queries=0,animations=0;
 const node={isConnected:true,querySelectorAll(){queries++;return [{animate(){animations++;}}]},
  animate(){animations++;}};
 stopOverviewMotion();
 mountOverviewMotion(node,'overview');
 mountOverviewMotion(node,'overview');
 mountOverviewMotion(null,'overview');
 mountOverviewMotion(node,'overview');
 stopOverviewMotion();
 assert.equal(queries,0,'no entrance element traversal');
 assert.equal(animations,0,'no mount-time animations');
 const source=readFileSync('frontend/overview-visuals.js','utf8');
 assert.doesNotMatch(source,/\.animate\s*\(|translate3d\(|requestAnimationFrame\s*\(/);
});

test('Workspace essentials is hidden for all role states while signed bootstrap checks remain',()=>{
 // Execute only the pure Overview renderer with inert view dependencies.
 // Profile roles must never substitute for the verified bootstrap RPC gate.
 const render=new Function('state','name','e','overviewIcon','boardCard','empty',
  'signedCrmRoleLabel','signedCrmIdentityLabel','workspaceRelationLabel','TRADELINK_BOARD_ID','isStandaloneApplicationBoard',
  'boardIcon',
  // CP-SHELL-02: the dashboard also renders permission-filtered applications.
  'const favorites={has:()=>false,list:()=>[]},favoriteRef=href=>href,navigationApplications=()=>[],contentBoards=()=>[];const dashboardApplications=()=>[];const sidebarIcon=()=>"";const oiIcon=()=>"";'+view+'\nreturn overview();');
 const makeState=roleVerified=>({
  roleVerified,boards:[],context:{profile:{platform_role:'admin_general_manager'}}
 });
 const deps=[()=> 'Example User',String,v=>`<i>${v}</i>`,()=>'',()=>'<div>Empty board</div>'];
 for(const flag of [false,undefined,null,0,true]){
  const markup=render(makeState(flag),...deps,signedCrmRoleLabel,signedCrmIdentityLabel,workspaceRelationLabel,
   '264ca40d-6e4a-4e4f-97e6-3bd77c97cd88',board=>board?.name==='TradeLink',boardIcon);
  assert.doesNotMatch(markup,/Workspace essentials|overview-essentials|FOUNDATION|Supabase Auth connected|Board permissions are centralized|Native issue transactions/);
  assert.match(markup,/Your boards/);
  assert.match(markup,/Active boards/);
  assert.match(markup,/New board/);
 }
 assert.match(app,/roleConfig\.bootstrapVerified\(\)/);
 assert.match(app,/if\(roleRecheck\)\{/);
 assert.doesNotMatch(app,/if\(roleChanged\|\|sensitive\)/);
});

test('dashboard leads with search and the permitted applications, and indexes every board for search',()=>{
 const render=new Function('state','name','e','overviewIcon','boardCard','empty',
  'signedCrmRoleLabel','signedCrmIdentityLabel','workspaceRelationLabel','TRADELINK_BOARD_ID','isStandaloneApplicationBoard',
  'boardIcon','dashboardApplications','sidebarIcon','oiIcon',
  'const favorites={has:()=>false,list:()=>[]},favoriteRef=href=>href,navigationApplications=()=>[],contentBoards=()=>[];'+view+'\nreturn overview();');
 const esc=v=>String(v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
 const boards=Array.from({length:12},(_,i)=>({id:'b'+i,name:i===3?'<Fuel> requests':'Board '+i,item_count:i}));
 const apps=[{href:'#/time-tracker',label:'TimeTracker',icon:'clock'},{href:'#/order-intake',label:'Order Intake',icon:'x'}];
 const html=render({boards,roleVerified:false,context:{profile:{platform_role:'employee'}}},()=> 'Lucky Example',esc,()=> '',
  b=>'<article data-id="'+b.id+'"></article>',()=>'<div>Empty</div>',
  signedCrmRoleLabel,signedCrmIdentityLabel,workspaceRelationLabel,'tl',()=>false,boardIcon,
  ()=>apps,name=>'<svg data-i="'+name+'"></svg>',()=>'<svg data-oi></svg>');
 const search=html.indexOf('data-dashboard-search'),appsAt=html.indexOf('class="dash-apps'),stats=html.indexOf('overview-stat-grid'),preview=html.indexOf('overview-board-grid');
 assert.ok(search>0&&search<appsAt&&appsAt<preview&&preview<stats,'prioritize the app and board launch surfaces over metrics');
 assert.match(html,/<input type="search" id="dashboard-search" data-dashboard-search data-aps-search-native placeholder="Search apps and boards…"/);
 assert.match(html,/<span class="sr-only">Search apps and boards<\/span>/);
 assert.match(html,/Open an app or a board, or search everything you can access\./);
 assert.match(html,/Applications <span class="dash-count">2<\/span>/);
 assert.match(html,/<a class="dash-app" href="#\/time-tracker" data-dashboard-item data-dashboard-text="TimeTracker">/);
 assert.doesNotMatch(html,/dash-tone-/,'one tone for every app');
 assert.match(html,/href="#\/time-tracker"[^>]*>\s*<span class="dash-app-icon" aria-hidden="true"><svg data-i="clock">/,'each app shows its own symbol');
 assert.match(html,/href="#\/order-intake"[^>]*>\s*<span class="dash-app-icon" aria-hidden="true"><svg data-i="x">/);
 assert.equal((html.match(/class="dash-board-row"/g)||[]).length,12,'every board remains searchable, not only the preview');
 assert.match(html,/data-dashboard-text="&lt;Fuel&gt; requests" hidden>/);
 assert.match(html,/class="dash-board-results" data-dashboard-section="boards"[^>]*hidden>/);
 const none=render({boards:[],roleVerified:false,context:{profile:{}}},()=> 'A',esc,()=> '',
  ()=>'',()=>'<div>Empty</div>',signedCrmRoleLabel,signedCrmIdentityLabel,workspaceRelationLabel,'x',()=>false,boardIcon,()=>[],()=>'',()=>'');
 assert.doesNotMatch(none,/class="dash-apps|dash-board-results/,'no empty app or board sections');
});
