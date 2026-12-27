import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {LUCIDE_ICON_NAMES} from '../lucide-icons.js';
import {boardIcon,boardIconName} from '../board-icons.js';

const app=readFileSync('frontend/app.js','utf8');
const sidebarCss=readFileSync('frontend/sidebar-experience.css','utf8');
const overviewCss=readFileSync('frontend/overview-experience.css','utf8');
const catalogCss=readFileSync('frontend/board-catalog-experience.css','utf8');
const darkCss=readFileSync('frontend/dark-overview-legibility.css','utf8');

test('semantic board categories resolve to canonical icons in the pinned Lucide registry',()=>{
 const cases=[
  [{name:'Employee Evaluation'},'users'],
  [{name:'Contacts'},'users'],
  [{name:'Attendance Logs'},'clock'],
  [{name:'TimeTracker'},'clock'],
  [{name:'Material Sourcing'},'package-search'],
  [{name:'Tool Traceability'},'package-search'],
  [{name:'Fund Released Tracker'},'wallet'],
  [{name:'FuelTrans'},'truck'],
  [{name:'FuelTrack+'},'truck'],
  [{name:'Sales Pipeline'},'chart-no-axes-column'],
  [{name:'TalkBox'},'messages-square'],
  [{name:'Order Intake'},'file-text'],
  [{name:'TradeLink'},'file-text'],
  [{name:'Trade-Link'},'file-text'],
  [{name:'Project Tasks'},'list-checks'],
  [{name:'Unclassified workspace'},'layout-dashboard'],
  [{name:'General board',description:'Attendance and shift tracking for operations'},'clock']
 ];
 for(const [board,expected] of cases){
  assert.equal(boardIconName(board),expected,board.name);
  assert.ok(LUCIDE_ICON_NAMES.includes(expected),expected);
  const markup=boardIcon(board);
  assert.match(markup,new RegExp('data-lucide-name="'+expected+'"'));
  assert.match(markup,/class="board-lucide-icon"/);
  assert.match(markup,/aria-hidden="true" focusable="false"/);
  assert.match(markup,/<path\b|<rect\b|<circle\b|<line\b|<polyline\b/);
  assert.match(markup,/<\/svg>$/);
 }
});

test('icon selection is deterministic, uses safe fallbacks and does not inject board text',()=>{
 assert.equal(boardIconName(null),'layout-dashboard');
 assert.equal(boardIconName({name:42,description:{value:'clock'}}),'layout-dashboard');
 const markup=boardIcon({name:'<script>alert(1)</script>'});
 assert.equal((markup.match(/<svg\b/g)||[]).length,1);
 assert.doesNotMatch(markup,/<script|alert\(1\)/);
 assert.equal(boardIconName({name:'TimeTracker'}),boardIconName({name:'TimeTracker'}));
});

test('all four board surfaces use the shared renderer instead of letter initials',()=>{
 const cardStart=app.indexOf('function boardCard(board,index,catalog){');
 const cardEnd=app.indexOf('function empty(',cardStart);
 const resultsStart=app.indexOf('function dashboardBoardResults(');
 const resultsEnd=app.indexOf('\nfunction ',resultsStart+1);
 const sidebarStart=app.indexOf('function sidebar(){');
 const sidebarEnd=app.indexOf('// One permission-checked application list',sidebarStart);
 assert.ok(cardStart>=0&&cardEnd>cardStart);
 assert.ok(resultsStart>=0&&resultsEnd>resultsStart);
 assert.ok(sidebarStart>=0&&sidebarEnd>sidebarStart);
 const card=app.slice(cardStart,cardEnd);
 const results=app.slice(resultsStart,resultsEnd);
 const sidebar=app.slice(sidebarStart,sidebarEnd);
 assert.match(card,/boardIcon\(board\)/);
 assert.match(results,/boardIcon\(board\)/);
 assert.match(sidebar,/boardIcon\(board\)/,'Content board links use the shared renderer');
 assert.match(app,/import \{boardIcon\} from '\.\/board-icons\.js\?v=cp-crm-boards-icon-01-20261205'/);
 assert.doesNotMatch(card,/board\.name\|\|'B'\)\.slice\(0,1\)/);
 assert.doesNotMatch(results,/title\.slice\(0,1\)/);
 assert.doesNotMatch(sidebar,/title\.slice\(0,1\)/);
 assert.match(app,/all\.map\(\(board,index\)=>boardCard\(board,index,\{hidden:!matches\.has\(board\)\}\)\)/);
 assert.match(app,/recent\.map\(boardCard\)/);
});

test('board icon geometry is consistent and legible in light and dark surfaces',()=>{
 assert.match(sidebarCss,/\.sidebar-board-icon/);
 assert.match(sidebarCss,/\.sidebar-board-icon \.board-lucide-icon/);
 assert.match(overviewCss,/\.overview-board-grid \.board-symbol \.board-lucide-icon/);
 assert.match(overviewCss,/\.dash-board-icon \.board-lucide-icon/);
 assert.match(catalogCss,/\.boards-catalog-grid \.board-symbol \.board-lucide-icon/);
 assert.match(darkCss,/\.sidebar-board-icon/);
 assert.match(darkCss,/\.board-symbol\.green/);
 assert.match(darkCss,/\.board-symbol\.blue/);
});

test('the board icon implementation adds no runtime dependency or training execution path',()=>{
 const source=readFileSync('frontend/board-icons.js','utf8');
 const packageJson=JSON.parse(readFileSync('package.json','utf8'));
 assert.doesNotMatch(source,/fetch\(|XMLHttpRequest|new Worker|requestAnimationFrame|setInterval/);
 assert.doesNotMatch(source,/gradient.?descent|backpropagation|fine.?tuning|train(?:ing)?\s*\(/i);
 assert.equal(packageJson.dependencies?.['lucide']??null,null);
 assert.equal(packageJson.devDependencies?.['lucide']??null,null);
});
