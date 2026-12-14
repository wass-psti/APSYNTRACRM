import {coordinatedApplication} from './application-first-render.js?v=cp-platform-initial-render-01b';
import {intracomHref} from './intracom-route.js';
import {INVENTORY_VIEWS,inventoryHref} from './inventory-route.js';
import {projectLeadsHref} from './apps/ProjectLeads/navigation.js';
/** Presentation data for the CRM application navigation pilots.
 * Callers supply existing signed view eligibility; this module grants no access.
 */
import {orderIntakeHref,parseOrderIntakeRoute,ORDER_INTAKE_NAV} from './order-intake-route.js';

import {timeTrackerNavigationSections,timeTrackerSectionHref} from './apps/TimeTracker/time-tracker-section-navigation.js';
import {FUND_TRACKER_NAV,fundTrackerApplicationHref} from './fund-tracker-application.js';
import {FUELTRACK_TABS,fuelTrackHref,parseFuelTrackApplicationRoute} from './fueltrack-v3-application-route.js';
import {TRADELINK_NAV,tradeLinkApplicationHref} from './tradelink-application-route.js';
import {fuelTransApplicationHref} from './fueltrans-application-route.js';
import {EMPLOYEE_EVALUATION_NAV,employeeEvaluationHref} from './employee-evaluation-route.js';
import {MATERIAL_SOURCING_NAV,materialSourcingHref} from './material-sourcing-route.js';
import {WORKTRACER_VIEWS,workTracerHref} from './worktracer-route.js';

function fuelTransSidebarGroup({selected,links,count}){
 return {
  selected,
  items:links.map(({id,label})=>({
   id,label,href:fuelTransApplicationHref(id==='dashboard'?'':id),
   ...(id==='tickets'&&Number.isSafeInteger(count)&&count>=0?
    {badge:count>99?'99+':String(count),badgeLabel:count+' active tickets in queue'}:{})
  }))
 };
}

function tradeLinkSidebarGroup({selected,canCreate}){
 return {
  selected:selected??null,
  items:TRADELINK_NAV.filter(({id})=>id!=='drafts'||typeof canCreate==='boolean')
   .map(({id,label,path})=>({id,label,href:tradeLinkApplicationHref(path),
    disabled:id==='drafts'&&canCreate!==true}))
 };
}

function fuelTrackSidebarGroup(fuelTrack){
 const {selected,analyticsView,analyticsRange,analyticsMetric}=fuelTrack;
 const analytics=analyticsView&&analyticsRange&&analyticsMetric?
  parseFuelTrackApplicationRoute(['fueltrack','analytics',analyticsView,analyticsRange,analyticsMetric]):null;
 return {
  selected:selected??null,
  items:FUELTRACK_TABS.map(({key,label})=>({
   id:key,label,href:key==='analytics'&&analytics?analytics.canonicalHash:fuelTrackHref(key)
  }))
 };
}

function fundTrackerSidebarGroup(fundTracker){
 const {view,companyCode,statusFilter,filingStatus,searchQuery,dateFrom,dateTo}=fundTracker;
 return {
  selected:view??null,
  items:FUND_TRACKER_NAV.map(([id,label])=>({
   id,label,
   href:fundTrackerApplicationHref({view:id,companyCode,statusFilter,filingStatus,searchQuery,dateFrom,dateTo}),
   disabled:fundTracker.busy===true
  }))
 };
}

function orderSidebarHref(id, filters){
 const href=orderIntakeHref(id,filters);
 // The app root can restore a saved section. An explicit Dashboard click must not.
 return id==='dashboard'?href.replace('#/order-intake','#/order-intake/dashboard'):href;
}

export function sidebarPilotGroups({orderRoute,timeTracker=null,fundTracker=null,fuelTrack=null,tradeLink=null,fuelTrans=null,employeeEvaluation=null,materialSourcing=null,workTracer=null,intracom=null,inventory=null,projectLeads=null}={}){
 const order=parseOrderIntakeRoute(orderRoute);
 return {
  'order-intake':{
   selected:order?.section??null,
   items:ORDER_INTAKE_NAV.map(([id,label])=>({id,label,href:orderSidebarHref(id,order?.filters)}))
  },
  ...(fundTracker?{'fund-tracker':fundTrackerSidebarGroup(fundTracker)}:{}),
  ...(fuelTrack?{fueltrack:fuelTrackSidebarGroup(fuelTrack)}:{}),
  ...(tradeLink?{tradelink:tradeLinkSidebarGroup(tradeLink)}:{}),
  ...(fuelTrans?.links?.length?{fueltrans:fuelTransSidebarGroup(fuelTrans)}:{}),
  ...(projectLeads?.items?.length?{'project-leads':{
   selected:projectLeads.selected,
   items:projectLeads.items.map(({id,label,group,disabled})=>({id,label,group,disabled,href:projectLeadsHref(id)}))
  }}:{}),
  ...(inventory?{inventory:{
   selected:inventory.selected,
   items:INVENTORY_VIEWS.map(({id,label})=>({id,label,href:inventoryHref(id)}))
  }}:{}),
  ...(intracom?.sections?.length?{'intracom':{
   selected:intracom.selected,
   items:intracom.sections.map(({id,label})=>({
    id,label,href:intracomHref(id),
    ...(id==='notifications'&&Number.isSafeInteger(intracom.unread)&&intracom.unread>0?
      {badge:intracom.unread>99?'99+':String(intracom.unread),badgeLabel:intracom.unread+' unread notifications'}:{})
   }))
  }}:{}),
  ...(workTracer?{'daily-department-activity':{
   selected:workTracer.selected,
   items:WORKTRACER_VIEWS.map(({id,label})=>({id,label,href:workTracerHref(id)}))
  }}:{}),
  ...(materialSourcing?{'material-sourcing':{
   selected:materialSourcing.selected,
   items:MATERIAL_SOURCING_NAV.filter(([id])=>id!=='add'||materialSourcing.canOpenAdd===true)
    .map(([id,label])=>({id,label,href:materialSourcingHref(id,materialSourcing.currentHash),disabled:materialSourcing.busy===true}))
  }}:{}),
  ...(employeeEvaluation?.management?{'employee-evaluation':{
   selected:employeeEvaluation.selected,
   items:EMPLOYEE_EVALUATION_NAV.map(([id,label])=>({id,label,href:employeeEvaluationHref(id)}))
  }}:{}),
  ...(timeTracker?{'time-tracker':{
   selected:timeTracker.selected,
   items:timeTrackerNavigationSections(timeTracker).map(([id,label])=>
    ({id,label,href:timeTrackerSectionHref(id),disabled:timeTracker.busy===true&&timeTracker.selected!==id}))
  }}:{})
 };
}

const SECTION_APPLICATIONS=new Set([
 'order-intake','time-tracker','fund-tracker','fueltrack','tradelink','fueltrans',
 'employee-evaluation','material-sourcing','daily-department-activity','intracom','inventory','project-leads'
]);

export function sidebarGroupForApplication(key,group){
 // Keep the control while the signed section menu loads, without exposing child links.
 return group??(SECTION_APPLICATIONS.has(key)?{selected:null,items:[],deferred:true}:null);
}

/** Only called for a visible application from the signed parent navigation list. */
export function renderSidebarPilotGroup({key,label,parent,group,active,escape,chevron}){
 const id='aps-app-sections-'+key;
 const current=active&&group.items.some(item=>item.id===group.selected);
 const expanded=active&&!group.deferred;
 const home=current?parent.replace(' aria-current="page"',''):parent;
 return '<div class="aps-sidebar-app-group'+(active?' is-current-app':'')+
  '" data-sidebar-app-group="'+escape(key)+'" data-sidebar-app-expanded="'+expanded+'"'+(group.deferred?' data-sidebar-app-deferred':'')+
  (coordinatedApplication(key)?' data-sidebar-prefers-local-tablet':'')+'>'+
  '<div class="aps-sidebar-app-row">'+home+
  '<button class="aps-sidebar-app-toggle" type="button" data-sidebar-app-toggle="'+escape(key)+
  '" data-sidebar-focus="'+escape(key)+':toggle" aria-label="'+escape(label+' sections')+
  '" aria-expanded="'+expanded+'" aria-controls="'+id+'">'+chevron+'</button></div>'+
  '<ul class="aps-sidebar-app-sections" id="'+id+'" aria-label="'+escape(label+' sections')+'"'+
  (expanded?'':' hidden')+'>'+group.items.map((item,index)=>{
   const selected=active&&item.id===group.selected;
   const focus=escape(key+':'+item.id);
   const heading=item.group&&item.group!==group.items[index-1]?.group?
    '<li class="aps-sidebar-child-group-label">'+escape(item.group)+'</li>':'';
   return heading+'<li class="aps-sidebar-app-section">'+(item.disabled?
    '<span class="aps-sidebar-app-child'+(selected?' is-current':'')+'" aria-disabled="true"'+
     (selected?' aria-current="page"':'')+'>'+escape(item.label)+'</span>':
    '<a class="aps-sidebar-app-child'+(selected?' is-current':'')+'" href="'+escape(item.href)+
    '" data-sidebar-child data-sidebar-focus="'+focus+'"'+(selected?' aria-current="page"':'')+
    (item.badge?' aria-label="'+escape(item.label+', '+item.badgeLabel)+'"':'')+
    '><span class="aps-sidebar-child-label">'+escape(item.label)+'</span>'+
    (item.badge?'<span class="aps-sidebar-child-badge" aria-hidden="true">'+escape(item.badge)+'</span>':'')+
    '</a>')+'</li>';
  }).join('')+'</ul></div>';
}
