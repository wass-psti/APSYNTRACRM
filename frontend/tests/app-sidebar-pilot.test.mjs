import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sidebarPilotGroups,renderSidebarPilotGroup } from '../app-sidebar-pilot.js';
import { ORDER_INTAKE_SECTIONS,parseOrderIntakeRoute } from '../order-intake-route.js';
import { TIME_TRACKER_NAV,parseTimeTrackerSectionRoute,timeTrackerNavigationSections,timeTrackerSectionHref } from '../apps/TimeTracker/time-tracker-section-navigation.js';

import { FUND_TRACKER_NAV,fundTrackerApplicationHref,parseFundTrackerApplicationRoute } from '../fund-tracker-application.js';
import { sidebarIcon } from '../sidebar-visuals.js';

const id='00000000-0000-4000-8000-000000000001';
test('Order Intake sidebar destinations preserve filters without inheriting a record ID',()=>{
 const oi=sidebarPilotGroups({orderRoute:'#/order-intake/all-orders/record/'+id+'?year=2026&status=Closed'})['order-intake'];
 assert.equal(oi.selected,'all-orders');
 assert.deepEqual(oi.items.map(i=>i.id),ORDER_INTAKE_SECTIONS);
 for (const item of oi.items) {
  const route=parseOrderIntakeRoute(item.href);
  assert.equal(route.section,item.id);
  assert.equal(route.filters.year,'2026');
  assert.equal(route.filters.status,'Closed');
  assert.equal(route.recordId,null);
 }
 assert.equal(sidebarPilotGroups()['order-intake'].items[0].href,'#/order-intake/dashboard');
});

test('TimeTracker requires signed eligibility and does not promote hidden or busy controls',()=>{
 assert.equal(sidebarPilotGroups()['time-tracker'],undefined);
 const regular=sidebarPilotGroups({timeTracker:{selected:'clock',leave:true}})['time-tracker'];
 assert.deepEqual(regular.items.map(i=>i.id),['overview','clock','log','ot','leave','reports','calendar','hours','monitor']);
 const staff=sidebarPilotGroups({timeTracker:{selected:'log',gps:true,employees:true,leave:true,busy:true}})['time-tracker'];
 assert.equal(staff.items.some(i=>i.id==='team'),false);
 assert.deepEqual(staff.items.filter(i=>!i.disabled).map(i=>i.id),['log']);
 assert.deepEqual(timeTrackerNavigationSections({team:true,gps:true,employees:true,leave:true}),TIME_TRACKER_NAV);
 assert.deepEqual(timeTrackerNavigationSections().map(([key])=>key),['overview','clock','log','ot','reports','calendar','hours','monitor']);
});

test('TimeTracker pilot namespaces view links and leaves old record and notification paths alone',()=>{
 for(const [id] of TIME_TRACKER_NAV)assert.equal(parseTimeTrackerSectionRoute(timeTrackerSectionHref(id)),id);
 for(const hash of ['#/time-tracker','#/time-tracker/ot','#/time-tracker/leave',
  '#/time-tracker/attendance/'+id,'#/time-tracker/overtime/'+id,'#/time-tracker/view/admin',
  '#/time-tracker/view/log/extra','#/time-tracker/view/log?record='+id])assert.equal(parseTimeTrackerSectionRoute(hash),null);
 assert.equal(timeTrackerSectionHref('admin'),'#/time-tracker');
});

test('Pilot renderer separates disclosure from navigation and marks only its active child',()=>{
 const parent='<a class="nav-link" href="#/order-intake" aria-current="page">Order Intake</a>';
 const group=sidebarPilotGroups({orderRoute:'#/order-intake/archived'})['order-intake'];
 const html=renderSidebarPilotGroup({key:'order-intake',label:'Order Intake',parent,group,active:true,escape:String,chevron:'<svg></svg>'});
 assert.equal([...html.matchAll(/aria-current="page"/g)].length,1);
 assert.match(html,/button[^>]+aria-expanded="true" aria-controls="aps-app-sections-order-intake"/);
 assert.match(html,/href="#\/order-intake\/archived"[^>]*aria-current="page"/);
 assert.doesNotMatch(html,/aria-selected|role="tablist"/);
 assert.match(renderSidebarPilotGroup({key:'order-intake',label:'Order Intake',parent:parent.replace(' aria-current="page"',''),group,active:false,escape:String,chevron:''}),/<ul[^>]+hidden>/);
});

test('The shell pilot reuses the old signed transition and leaves in-content mobile fallback',()=>{
 const app=readFileSync('frontend/app.js','utf8');
 const css=readFileSync('frontend/sidebar-experience.css','utf8');
 assert.match(app,/async function selectTimeTrackerView\(next/);
 assert.match(app,/workspaceApplicationRouteAccess\(nextHash,state\.context\?\.workspace_id\)\.allowed/);
 assert.match(app,/selectTimeTrackerView\(sidebarView,\{hydrateCurrent:true\}\)/);
 assert.match(app,/state\.ttAttendance\?\.status==='VERIFIED_READ'/);
 assert.match(css,/@media \(min-width: 811px\)[\s\S]*?\.oi-tabs,[\s\S]*?\.tt-navigation,[\s\S]*?\.frt-ref-nav,[\s\S]*?\.ft3-app-tabs\s*\{/);
 assert.match(css,/\.shell:not\(\.sidebar-user-collapsed\):has/);
});


test('Fund Tracker lists only its four canonical read views and preserves the signed company and filters',()=>{
 assert.equal(sidebarPilotGroups()['fund-tracker'],undefined);
 const hash=fundTrackerApplicationHref({view:'tracker',companyCode:'WASS',recordCompanyCode:'PSTI',
  recordId:id,action:'archive',section:'intercompany',page:3,filingStatus:'FILED',
  statusFilter:'pending',searchQuery:'test filter',dateFrom:'2026-12-01',dateTo:'2026-12-13'});
 const parsed=parseFundTrackerApplicationRoute(hash);
 const group=sidebarPilotGroups({fundTracker:parsed})['fund-tracker'];
 assert.deepEqual(group.items.map(({id,label})=>[id,label]),FUND_TRACKER_NAV.map(([id,label])=>[id,label]));
 for(const link of group.items){
  const route=parseFundTrackerApplicationRoute(link.href);
  assert.equal(route.view,link.id);
  for(const key of ['companyCode','filingStatus','statusFilter','searchQuery','dateFrom','dateTo'])
   assert.equal(route[key],parsed[key],key);
  assert.equal(route.page,0);
  assert.equal(route.record,null);
  assert.equal(route.action,'');
  assert.equal(route.section,'');
 }
 const activeSearch=sidebarPilotGroups({fundTracker:{...parsed,busy:true}})['fund-tracker'];
 assert.ok(activeSearch.items.every(item=>item.disabled));
 const widget=renderSidebarPilotGroup({key:'fund-tracker',label:'Fund Tracker',
  parent:'<a aria-current="page">Fund Tracker</a>',group:activeSearch,active:true,escape:String,chevron:sidebarIcon('chevron')});
 assert.match(widget,/data-lucide-icon="chevron-right"/);
 assert.doesNotMatch(widget,/data-lucide-icon="columns-3"/);
 assert.match(widget,/aria-disabled="true" aria-current="page"/);
 assert.equal([...widget.matchAll(/aria-current="page"/g)].length,1);
 const source=readFileSync('frontend/app.js','utf8');
 assert.match(source,/chevron:sidebarIcon\('chevron'\)/);
 assert.match(source,/state\.boardId===FRT_BOARD_ID&&state\.tab==='finance'/);
});


test('FuelTrack+ sidebar mirrors all seven existing sections without copying record actions',async()=>{
 const { FUELTRACK_TABS, fuelTrackHref, parseFuelTrackApplicationRoute }=await import('../fueltrack-v3-application-route.js');
 assert.equal(sidebarPilotGroups().fueltrack,undefined);
 const initial=sidebarPilotGroups({fuelTrack:{}}).fueltrack;
 assert.deepEqual(initial.items.map(item=>[item.id,item.label,item.href]),
  FUELTRACK_TABS.map(({key,label})=>[key,label,fuelTrackHref(key)]));
 const record=parseFuelTrackApplicationRoute(['fueltrack','requests','record',id]);
 assert.equal(record.recordId,id);
 const selected=sidebarPilotGroups({fuelTrack:{selected:record.section,recordId:record.recordId}}).fueltrack;
 assert.equal(selected.selected,'requests');
 assert.ok(selected.items.every(item=>!item.href.includes('/record/')&&!item.href.includes('?')));
 const analytics=sidebarPilotGroups({fuelTrack:{selected:'analytics',analyticsView:'efficiency',
  analyticsRange:'month',analyticsMetric:'spend'}}).fueltrack;
 assert.equal(analytics.items.find(item=>item.id==='analytics').href,'#/fueltrack/analytics/efficiency/month/spend');
 const sanitized=sidebarPilotGroups({fuelTrack:{selected:'analytics',analyticsView:'../../invalid',
  analyticsRange:'bogus',analyticsMetric:'unknown'}}).fueltrack;
 assert.equal(sanitized.items.find(item=>item.id==='analytics').href,'#/fueltrack/analytics/fuel-price/all/both');
 const markup=renderSidebarPilotGroup({key:'fueltrack',label:'FuelTrack+',group:analytics,
  active:true,parent:'<a aria-current="page">FuelTrack+</a>',escape:String,chevron:sidebarIcon('chevron')});
 assert.equal([...markup.matchAll(/aria-current="page"/g)].length,1);
 assert.doesNotMatch(markup,/data-action|role="tablist"/);
});
