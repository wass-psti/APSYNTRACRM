import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseOrderIntakeRoute, orderIntakeHref, ORDER_INTAKE_BOARD_ID } from '../order-intake-route.js';
import { createOrderIntakeReadState, filterOrderIntakeRows } from '../order-intake-read-state.js';
import { renderOrderIntake } from '../order-intake-ui.js';
import {oiIcon,oiSubmitIcon,ORDER_INTAKE_ICON_NAMES} from '../order-intake-icons.js';
import {LUCIDE_ICON_NAMES,lucideMarkup} from '../lucide-icons.js';
import {sidebarIcon} from '../sidebar-visuals.js';
import {orderEditorMarkup,orderEditorDraft} from '../order-intake-editor.js';
import {historicalEditorMarkup} from '../order-intake-historical-editor.js';
import {confirmationFields} from '../order-intake-confirmation-ui.js';
import {notificationInbox} from '../order-intake-notifications.js';
import { workspaceApplicationsForNavigation } from '../workspace-application-routing.js';
import { WORK_MANAGEMENT_WORKSPACE_ID } from '../workspace-identity.js';
import { sidebarActiveRoute } from '../sidebar-active-route.js';

const row = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', po_number: 'PO-001', client_name: 'Pump & Co',
  account_manager: 'Sales', company: 'Example', industry: 'Water', date_received: '2026-11-20',po_date:'2026-11-19',delivery_date:'2026-12-10',
  fiscal_year: 2026, status: 'Working on it', currency: 'PHP', po_amount: '100.00',
  vat_exclusive_amount:'89.29',vat_amount:'10.71',procurement_expenses: '5.00', gross_profit: '84.29',record_kind:'native',archived:false,revision:1 };
const another = { ...row, id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', po_number: 'PO-002',
  status: 'Collected', fiscal_year: 2025, currency: 'USD' };
const route = section => parseOrderIntakeRoute(orderIntakeHref(section));

test('native sidebar link retains existing board visibility and active navigation', () => {
  const nav = workspaceApplicationsForNavigation(WORK_MANAGEMENT_WORKSPACE_ID, [{ id: ORDER_INTAKE_BOARD_ID }]);
  assert.equal(nav.find(app => app.id === 'orders').href, '#/order-intake');
  assert.equal(sidebarActiveRoute('#/order-intake/workflow'), 'order-intake');
  assert.equal(workspaceApplicationsForNavigation(WORK_MANAGEMENT_WORKSPACE_ID, []).some(app => app.id === 'orders'), false);
});
test('four view routes preserve filters and record deep links', () => {
  for (const section of ['dashboard','workflow','search','all-orders']) {
    const href = orderIntakeHref(section, { q: 'A & B', year: '2026' });
    assert.equal(parseOrderIntakeRoute(href).section, section);
    assert.equal(parseOrderIntakeRoute(href).filters.q, 'A & B');
  }
  assert.equal(parseOrderIntakeRoute(orderIntakeHref('all-orders', {}, row.id)).recordId, row.id);
  assert.equal(parseOrderIntakeRoute('#/order-intake/nope?year=bad').canonicalHash, '#/order-intake');
  assert.equal(parseOrderIntakeRoute('#/overview'), null);
});
test('combined filter terms and status, fiscal year, dates, company and currency', () => {
  assert.deepEqual(filterOrderIntakeRows([row,another], { q: 'pump sales', year: '2026',
    from: '2026-11-01', to: '2026-11-30', status: 'Working on it', company: 'Example', currency: 'PHP' }), [row]);
  assert.deepEqual(filterOrderIntakeRows([{ ...row, date_received: null }], { to: '2026-11-30' }), []);
});
test('shared state loads once across tabs, appends pages, refreshes from offset zero', async () => {
  const offsets = [];
  const state = createOrderIntakeReadState({ isCurrent: () => true, onChange: () => {},
    clientFor: () => ({ list: async ({offset}) => { offsets.push(offset);
      return offset ? {items:[another],hasMore:false} : {items:[row],hasMore:true}; } }) });
  await state.open('scope'); await state.open('scope');
  await state.more('scope'); assert.equal(state.read('scope').rows.length, 2);
  assert.equal(state.read('scope').hasMore, false);
  await state.refresh('scope'); assert.equal(state.read('scope').rows.length, 1);
  assert.deepEqual(offsets,[0,1,0]); assert.equal(state.read('other'), null);
});
test('old workspace response cannot replace current state; clear invalidates pending reads', async () => {
  let active = 'a', resolveOld;
  const state = createOrderIntakeReadState({ isCurrent: scope => scope === active, onChange: () => {},
    clientFor: scope => ({list: () => scope === 'a' ? new Promise(resolve => {resolveOld=resolve;}) :
      Promise.resolve({items:[another],hasMore:false})}) });
  const pending = state.open('a'); await Promise.resolve(); active='b'; await state.open('b');
  resolveOld({items:[row],hasMore:false}); await pending;
  assert.deepEqual(state.read('b').rows,[another]); assert.equal(state.read('a'),null);
  state.clear(); assert.equal(state.read('b'),null);
});
test('duplicate page fails visibly and preserves previous records', async () => {
  const state = createOrderIntakeReadState({isCurrent:()=>true,onChange:()=>{},
    clientFor:()=>({list:async()=>({items:[row],hasMore:true})})});
  await state.open('a'); await state.more('a');
  assert.match(state.read('a').error,/Refresh/);
  assert.deepEqual(state.read('a').rows,[row]);
});
test('all views render actual records and honest partial scope; HTML is escaped', () => {
  for (const section of ['dashboard','workflow','search','all-orders']) {
    const html = renderOrderIntake({route:route(section),snapshot:{rows:[{...row,po_number:'<script>bad</script>'},another],hasMore:true}});
    assert.match(html,/2 matching of 2 loaded orders/); assert.match(html,/loaded records only/);
    assert.match(html,/Load more orders/); assert.doesNotMatch(html,/<script>bad/);
    assert.match(html,/&lt;script&gt;bad/);
  }
  const html = renderOrderIntake({route:route('dashboard'),snapshot:{rows:[row,another],hasMore:false}});
  assert.match(html,/PHP 100.00/); assert.match(html,/USD 100.00/);
  assert.match(html,/All available pages loaded/);
});
test('redesigned overview, workflow, orders table and details drawer use the live row collection',()=>{
 const overview=renderOrderIntake({route:route('dashboard'),snapshot:{rows:[row,another],hasMore:false}});
 assert.match(overview,/oi-pipeline/);assert.match(overview,/Total orders/);assert.match(overview,/Active pipeline/);assert.match(overview,/Account Distribution/);assert.match(overview,/Recent Orders Activity/);
 const board=renderOrderIntake({route:route('workflow'),snapshot:{rows:[row,another],hasMore:false}});
 assert.match(board,/oi-workflow-board/);assert.match(board,/data-oi-stage="Working on it"/);
 const orders=renderOrderIntake({route:route('all-orders'),snapshot:{rows:[row,another],hasMore:false},tableState:{page:0,selected:new Set(),results:[],busy:false}});
 assert.match(orders,/oi-orders-table/);assert.match(orders,/oi-status-pill/);assert.match(orders,/data-oi-select=/);
 const details=renderOrderIntake({route:parseOrderIntakeRoute(orderIntakeHref('all-orders',{},row.id)),snapshot:{rows:[row],hasMore:false},record:{row}});
 assert.match(details,/role="dialog"/);assert.match(details,/<h3>[^]*?Financial overview<\/h3>/);assert.match(details,/class="oi-detail-financials"/);assert.match(details,/Progress/);
});
test('host wiring retains scope cleanup and workspace-derived editor suggestions', () => {
  const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
  assert.match(src,/state.view='order-intake';state.boardId=null/);
  assert.match(src,/currentOrderIntakeRead\(\).open\(scope,completeOrderIntakeView\(\)\)/);
  assert.match(src,/clearOrderIntake\(\);\s*trashBoardSelection.clear/);
  assert.match(src,/suggestionRows/);
  assert.match(src,/orderEditorMarkup\(save.pendingDraft\(\)\|\|orderEditorDraft\(row,\{vatClassificationAvailable:/);
  assert.match(src,/data-oi-action/);
});

test('reference navigation and registry retain archive, selection and separate columns',()=>{
 const html=renderOrderIntake({route:route('search'),snapshot:{rows:[row],hasMore:false},tableState:{page:0,selected:new Set(),results:[],busy:false}});
 for(const label of ['Dashboard','Workflow','Search','All Orders','Archived','PO number','Delivery date'])assert.ok(html.includes(label),label);
 const registry=renderOrderIntake({route:route('all-orders'),snapshot:{rows:[row],hasMore:false},tableState:{page:0,selected:new Set(),results:[],busy:false}});
 for(const label of ['Client name','Currency','Gross profit','Delivery date','Create Confirmation'])assert.ok(registry.includes(label),label);
 assert.match(html,/oi-search-layout/);assert.match(html,/data-oi-select=/);assert.match(html,/Apply Filters/);assert.match(html,/Date Range/);assert.match(html,/aria-current="page"><svg[^>]*data-oi-icon="search"[^>]*>[\s\S]*?<\/svg>Search/);
});

test('row actions, source routes and 50-order registry pages',()=>{
 for(const section of ['dashboard','workflow','search','all-orders','archived']){
  const parsed=parseOrderIntakeRoute(orderIntakeHref(section,{year:'2026'},row.id));
  assert.equal(parsed.recordId,row.id);assert.equal(parsed.section,section);assert.equal(parsed.filters.year,'2026');
 }
 const native=renderOrderIntake({route:route('all-orders'),snapshot:{rows:[row],hasMore:false}});
 assert.match(native,/data-oi-action="row-edit"/);assert.match(native,/data-oi-action="row-confirmation"/);
 const historical=renderOrderIntake({route:route('all-orders'),snapshot:{rows:[{...row,record_kind:'legacy'}],hasMore:false}});
 assert.doesNotMatch(historical,/data-oi-action="row-edit"/);
 const registry=renderOrderIntake({route:route('all-orders'),snapshot:{rows:Array.from({length:55},(_,i)=>({...row,id:'id-'+i,po_number:'PO-'+i})),hasMore:false},tableState:{page:0,selected:new Set(),results:[],busy:false}});
 assert.match(registry,/Showing 1–50 of 55 orders/);
 assert.equal((registry.match(/data-oi-select=/g)||[]).length,50);
});

test('search supports several status values without altering individual workflow statuses',()=>{
 const filters={status:'Working on it,Collected'};
 assert.deepEqual(filterOrderIntakeRows([row,another],filters),[row,another]);
 assert.deepEqual(filterOrderIntakeRows([row,another],{status:'Collected'}),[another]);
 const parsed=parseOrderIntakeRoute(orderIntakeHref('search',filters));
 assert.equal(parsed.filters.status,filters.status);
 const html=renderOrderIntake({route:parsed,snapshot:{rows:[row,another],hasMore:false}});
 assert.match(html,/name="status" value="Working on it" checked/);assert.match(html,/name="status" value="Collected" checked/);
});


test('workflow pipeline and lane values retain historical financial basis and original currencies',()=>{
 const legacy={...row,id:'historical',record_kind:'legacy',archived:null,po_amount:'1.001',currency:'USD',gross_profit:null,procurement_expenses:null};
 const unknown={...legacy,id:'unknown',currency:null,po_amount:'9999'};
 const html=renderOrderIntake({route:route('workflow'),snapshot:{rows:[row,legacy,unknown],hasMore:false}});
 assert.equal((html.match(/Historical reported USD 1\.001 \(1\/1 with value\)/g)||[]).length,2);
 assert.equal((html.match(/Native PHP 100\.00 \(1\/1 with value\)/g)||[]).length,2);
 assert.equal((html.match(/1 unknown currency \(excluded\)/g)||[]).length,2);
 assert.doesNotMatch(html,/PHP 101\.001|USD 9999|PHP 9999/);
 assert.equal((html.match(/9,999 \(currency unknown\)/g)||[]).length,1);
});


test('pinned local Lucide geometry is decorative, non-focusable and allowlisted',()=>{
 assert.equal(ORDER_INTAKE_ICON_NAMES.length,30);
 assert.deepEqual(LUCIDE_ICON_NAMES.slice(0,ORDER_INTAKE_ICON_NAMES.length),ORDER_INTAKE_ICON_NAMES);
 for(const name of ORDER_INTAKE_ICON_NAMES){
  const svg=oiIcon(name);
  assert.match(svg,/viewBox="0 0 24 24"/);assert.match(svg,/aria-hidden="true"/);assert.match(svg,/focusable="false"/);
  assert.ok(svg.includes('data-oi-icon="'+name+'"'));
  assert.doesNotMatch(svg,/<(?:script|style|foreignObject|image|use)\b|\bon\w+=|href=/i);
 }
 assert.equal(oiIcon('__proto__'),'');assert.equal(oiIcon('<script>'),'');
 assert.match(oiIcon('check','" onload="bad'),/width="18"/);
 assert.match(oiSubmitIcon('Generate PDF'),/data-oi-icon="download"/);
});
test('all Order Intake routes and key actions use Lucide without changing labels or handlers',()=>{
 const snapshot={rows:[row],hasMore:false};
 const tableState={page:0,selected:new Set([row.id]),results:[],busy:false};
 const nav=['layout-dashboard','columns-3','search','clipboard-list','archive'];
 for(const section of ['dashboard','workflow','search','all-orders','archived']){
  const html=renderOrderIntake({route:route(section),snapshot,tableState});
  for(const name of nav)assert.ok(html.includes('data-oi-icon="'+name+'"'),section+' '+name);
  for(const [action,icon] of [['inbox','bell'],['refresh','refresh-cw'],['create','plus'],['row-confirmation','file-text']]){
   if(section==='workflow'&&action==='row-confirmation')continue;
   assert.match(html,new RegExp('data-oi-action="'+action+'"[^>]*>[^<]*<svg[^>]*data-oi-icon="'+icon+'"'));
  }
  assert.doesNotMatch(html,/[▥▦⌕☷▤ϟ↻＋✎⋮]/);
 }
 const registry=renderOrderIntake({route:route('all-orders'),snapshot,tableState});
 assert.match(registry,/data-oi-action="bulk-archive"[^>]*><svg[^>]*data-oi-icon="archive"/);
 assert.match(registry,/data-oi-action="row-edit"[^>]*><svg[^>]*class="oi-icon aps-action-icon"/);
 const empty=renderOrderIntake({route:route('search'),snapshot:{rows:[],hasMore:false}});
 assert.match(empty,/oi-empty-state"><svg[^>]*data-oi-icon="search"/);
});
test('editor, historical correction, confirmation and inbox render semantic icons',()=>{
 const forms=[orderEditorMarkup(orderEditorDraft(row)),historicalEditorMarkup({...row,record_kind:'legacy',historical_details_editable:true}),confirmationFields(row)];
 for(const html of forms){assert.match(html,/data-oi-icon="clipboard-list"/);assert.match(html,/data-oi-icon="wallet"/);}
 assert.match(forms[2],/data-oi-add-item><svg[^>]*data-oi-icon="plus"/);
 assert.match(forms[2],/data-oi-remove-item><svg[^>]*data-oi-icon="x"/);
 assert.match(notificationInbox({rows:[],hasMore:true}),/data-oi-inbox-more><svg[^>]*data-oi-icon="chevrons-down"/);
});

test('mobile launcher reuses the same canonical Lucide geometry as Order Intake sidebar',()=>{
 const source=readFileSync(new URL('../mobile-home.js',import.meta.url),'utf8');
 const sidebar=sidebarIcon('orders');
 assert.match(source,/lucideMarkup/);
 assert.match(source,/data-lucide-icon/);
 assert.match(source,/link\.querySelector\('\.nav-ico \[data-lucide-icon\]'\)/);
 assert.match(source,/const itemIcon=\(item,size\)=>svg\(item\.icon \|\| 'board',size\)/);
 assert.ok(sidebar.endsWith(lucideMarkup('clipboard-list')+'</svg>'));
 assert.match(sidebar,/data-lucide-icon="clipboard-list"/);
 assert.doesNotMatch(source,/const glyphs\s*=\s*Object\.freeze/);
});

test('linked expenses occupy the reported financial field and preserve source currency',()=>{
 const source={...row,currency:'USD',procurement_expenses:'5.00'};
 const html=renderOrderIntake({route:parseOrderIntakeRoute(orderIntakeHref('all-orders',{},row.id)),snapshot:{rows:[source],hasMore:false},record:{row:source,linkedExpenses:{currency:'PHP',requestCount:2,total:'1234.56'}}});
 assert.match(html,/Linked Fund Tracker expenses<\/small><strong data-oi-linked-expense-value>₱ 1,234.56/);
 assert.match(html,/Original \/ recorded procurement expenses<\/small><strong>\$ 5.00/);
 assert.match(html,/No currency conversion applied/);
 assert.match(html,/oi-drawer oi-detail-redesign/);
 assert.match(html,/primary oi-linked-financial/);
 assert.match(html,/data-oi-linked-expense-status/);
 const zero=renderOrderIntake({route:parseOrderIntakeRoute(orderIntakeHref('all-orders',{},row.id)),snapshot:{rows:[source],hasMore:false},record:{row:source,linkedExpenses:{currency:'PHP',requestCount:0,total:'0.00'}}});
 assert.match(zero,/data-oi-linked-expense-value>₱ 0.00/);
});

test('Dashboard drill-through keeps the same filters for Workflow and All Orders', () => {
 const filters={year:'2026',q:'Pump & Co',from:'2026-11-20',to:'2026-11-20',company:'Example',status:'Working on it'};
 const dashboard=parseOrderIntakeRoute(orderIntakeHref('dashboard',filters));
 const snapshot={rows:[row,another],hasMore:false};
 const html=renderOrderIntake({route:dashboard,snapshot});
 assert.match(html,/1 matching of 2 loaded orders/);
 for(const [label,section] of [['View all orders','all-orders'],['Open workflow board','workflow']]){
  const href=html.match(new RegExp('<a href="([^"]+)">'+label))?.[1];
  const destination=parseOrderIntakeRoute(href?.replaceAll('&amp;','&'));
  assert.equal(destination?.section,section);
  assert.deepEqual(destination.filters,dashboard.filters);
  assert.match(renderOrderIntake({route:destination,snapshot}),/1 matching of 2 loaded orders/);
 }
});
