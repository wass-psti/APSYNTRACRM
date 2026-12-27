// CP-SHELL-05: compact workspace selector, "Boards" page, notifications drawer,
// and the shared TimeTracker-style reference layer for seven applications.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const app=read('app.js');

test('sidebar uses one compact Monday-style workspace row and labels Boards distinctly',()=>{
 const css=read('monday-inspired-ui.css');
 assert.match(css,/CP-SHELL-05 — compact sidebar/);
 assert.match(css,/\.workspace-switcher \.ws01-switcher-button \{[^}]*height: 38px/);
 // "Connected workspace" stays available to screen readers only.
 assert.match(css,/\.workspace-switcher \.workspace-sub \{[^}]*clip: rect\(0 0 0 0\)/);
 // CP-SHELL-06: apps and boards are listed together under one Content heading.
 const ui=read('sidebar-content-ui.js');
 assert.match(ui,/<h2 class="aps-content-title" id="aps-content-heading">Content<\/h2>/);
 assert.match(ui,/aria-label="Content"/);
 assert.match(app,/<span class="nav-label">Manage workspace<\/span>/);
 assert.doesNotMatch(app,/My boards/);
});

test('Boards page follows the dashboard layout and keeps every catalogue hook',()=>{
 const start=app.indexOf('function boardsPage(){');
 const page=app.slice(start,app.indexOf('/** Presentation-only typed cells.',start));
 assert.match(page,/<h1 id="boards-page-title" class="boards-dash-title">Boards<\/h1>/);
 assert.match(page,/class="boards-search-centre boards-entrance" role="search"/);
 assert.match(page,/id="board-search"[^>]*data-aps-search-native/);
 for(const hook of ['data-action="new-board"','data-action="active-boards"','data-action="archived-boards"',
  'data-action="trashed-boards"','id="board-search-result"','class="boards-hero-decor"'])assert.ok(page.includes(hook),hook);
 const css=read('board-overhaul-experience.css');
 assert.match(css,/\.boards-search-centre\s*\{\s*display:\s*flex;\s*justify-content:\s*center;/);
});

test('notifications drawer searches real items and groups approvals by day',async()=>{
 const shell=read('monday-inspired-ui.js');
 assert.match(shell,/id="aps-notify-search" name="aps-notify-search" data-aps-notify-search data-aps-search-native/);
 assert.match(shell,/function filterNotifications\(\)/);
 assert.match(shell,/new MutationObserver\(filterNotifications\)/);
 const n=await import('../time-tracker-notifications.js');
 const scope={userId:'a',workspaceId:'w',boardId:'b'};
 const now=new Date('2026-12-05T10:00:00Z');
 const model=n.projectTimeTrackerNotifications({contract:'tt-notifications-1',actorId:'a',workspaceId:'w',boardId:'b',
  otEnabled:true,leaveEnabled:true,otPending:1,leavePending:1,items:[
   {kind:'ot',id:'r1',name:'Darril Humonong',date:'2026-12-05',minutes:60,at:'2026-12-05T09:30:00Z'},
   {kind:'leave',id:'l1',name:'Edmundo Rosal',date:'2026-12-21',days:1,at:'2026-11-01T09:30:00Z'}]},scope);
 const html=n.renderTimeTrackerNotifications(model,now);
 assert.match(html,/<section class="tt-notify-group" aria-label="Today">/);
 assert.match(html,/<section class="tt-notify-group" aria-label="Earlier">/);
 assert.match(html,/data-notify-text="darril humonong overtime request/);
 assert.match(html,/class="tt-notify-avatar" aria-hidden="true">DH/);
 assert.match(html,/<span class="sr-only">Needs review<\/span>/);
});

test('seven applications share the full-width reference layer without changing their markup',()=>{
 const toggle=app.slice(app.indexOf("classList.toggle('aps-app-reference'"));
 const condition=toggle.slice(0,toggle.indexOf(');')+2);
 for(const part of ["state.view==='order-intake'","state.tlStandalone===true",
  "state.fuelTrackStandalone===true","state.frtStandalone===true","state.view===EMPLOYEE_EVALUATION_SECTION",
  "state.view===INTRACOM_SECTION","state.boardId===MATERIAL_SOURCING_BOARD_ID&&state.tab==='sourcing'"])
  assert.ok(condition.includes(part),part);
 const shared=read('application-ui-refinement.css');
 assert.match(shared,/#app#app \.main\.aps-app-reference \{[^}]*--ref-accent: #4c37c8/);
 assert.match(shared,/html\[data-aps-monday-theme="dark"\] #app#app \.main\.aps-app-reference \{/);
 assert.match(shared,/#app#app \.main\.aps-app-reference > \.main-content \{[^}]*max-width: none/);
 for(const [file,root] of [['order-intake-application.css','.oi-app'],
  ['tradelink-shell-reference.css','.tl-reference-portal'],['fund-tracker-application.css','.frt-ref'],
  ['fueltrack-v3-new-request-redesign.css','.ft3-app'],['apps/EmployeeEvaluation/styles/dashboard.css','.ee-app'],
  ['styles.css','.mrh-tracker'],['application-ui-refinement.css','.ic-react-root']]){
  const css=read(file);
  assert.ok(css.includes('#app#app .aps-app-reference '+root),file);
 }
 assert.match(read('employee-evaluation-application.js'),/styles\/dashboard\.css\?v=cp-shell-05-20261205/);
});
