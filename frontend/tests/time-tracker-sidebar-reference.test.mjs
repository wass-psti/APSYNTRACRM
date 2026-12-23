import test from 'node:test';
import assert from 'node:assert/strict';
import {syncTimeTrackerSidebar,renderTimeTrackerNative} from '../time-tracker-ui.js';

// Minimal DOM tree for the real reparenting contract. Moving a node preserves
// its permission-filtered children and event-delegation attributes.
function fixture(){
 const attrs=new Map();
 const orientation=new Map();
 const selected={textContent:'Clock'};
 const tablist={
  setAttribute:(k,v)=>orientation.set(k,v),
  removeAttribute:k=>orientation.delete(k)
 };
 let location='application';
 let mounted=false;
 let crumb=null;
 const nav={
  hidden:false,
  removeAttribute(){},
  remove(){location='removed';},
  querySelector(selector){
   return selector==='[role="tablist"]'?tablist:
    selector==='[aria-selected="true"]'?selected:null;
  }
 };
 const parent={
  get nextElementSibling(){return location==='sidebar'?nav:null;},
  after(node){assert.equal(node,nav);location='sidebar';},
  setAttribute:(k,v)=>attrs.set(k,v),
  removeAttribute:k=>attrs.delete(k)
 };
 const header={after(node){assert.equal(node,nav);location='application';}};
 const application={prepend(node){assert.equal(node,nav);location='application';},querySelector(selector){
  return selector==='.tt-navigation'&&location==='application'?nav:
   selector==='.tt-app-header'?header:null;
 }};
 const sidebar={
  querySelector(selector){
   return selector==='.tt-navigation'?(location==='sidebar'?nav:null):
    selector==='a.nav-link[href="#/time-tracker"]'?parent:null;
  },
  contains(node){return node===nav&&location==='sidebar';}
 };
 const breadcrumb={
  querySelector(){return crumb;},
  ownerDocument:{createElement(){return {remove(){crumb=null;}};}},
  append(node){crumb=node;}
 };
 const shell={
  querySelector(selector){
   return ({
    '.aps-sidebar':sidebar,'.main-content .tt-application':application,
    '.breadcrumb':breadcrumb
   })[selector]||null;
  },
  classList:{toggle(key,value){assert.equal(key,'tt-sidebar-mounted');mounted=value;}}
 };
 return {shell,nav,selected,attrs,orientation,location:()=>location,mounted:()=>mounted,crumb:()=>crumb,
  newBody(){location='application';},strandInSidebar(){location='sidebar';}};
}

test('TimeTracker tabs stay in the application content on desktop, collapsed and narrow layouts',()=>{
 const f=fixture();
 for(const expanded of [true,false,true]){
  assert.equal(syncTimeTrackerSidebar(f.shell,{enabled:true,expanded}),expanded);
  assert.equal(f.location(),'application');
  assert.equal(f.nav.hidden,false);
  assert.equal(f.orientation.has('aria-orientation'),false);
  assert.equal(f.attrs.has('aria-expanded'),false);
  assert.equal(f.attrs.has('data-action'),false);
  assert.equal(f.mounted(),expanded);
 }
 assert.equal(f.crumb().textContent,'› Clock');
 f.selected.textContent='Log';
 syncTimeTrackerSidebar(f.shell,{enabled:true,expanded:true});
 assert.equal(f.crumb().textContent,'› Log');
});

test('tabs left in the sidebar by an earlier shell return to the content area',()=>{
 const f=fixture();
 f.strandInSidebar();
 f.nav.hidden=true;
 syncTimeTrackerSidebar(f.shell,{enabled:true,expanded:true});
 assert.equal(f.location(),'application');
 assert.equal(f.nav.hidden,false);
});

test('disabled placement never mounts the tabs or leaves a stale breadcrumb',()=>{
 const f=fixture();
 syncTimeTrackerSidebar(f.shell,{enabled:true,expanded:true});
 assert.equal(syncTimeTrackerSidebar(f.shell,{enabled:false,expanded:true}),false);
 assert.equal(f.location(),'application');
 assert.equal(f.crumb(),null);
});

test('standalone verified Clock has no duplicate application header and greets the escaped employee name',()=>{
 const result={status:'VERIFIED_READ',access:{moduleRole:'Employee',attendanceWritesAccepted:false},records:[],active:null,otRequests:[]};
 const html=renderTimeTrackerNative({result,referenceShell:true,displayName:'  A<B Employee  ',now:new Date('2026-11-24T09:15:00Z')});
 assert.match(html,/data-tt-reference-shell/);
 assert.doesNotMatch(html,/class="tt-app-header/);
 assert.match(html,/Good evening,<\/span> A&lt;B!<\/h2>/);
 assert.doesNotMatch(html,/data-target="employees"/);
 assert.match(html,/name="tt-action" value="clock-in"/);
 assert.match(html,/data-action="tt-refresh"/);
 const denied=renderTimeTrackerNative({referenceShell:true});
 assert.match(denied,/class="tt-app-header/);
});

test('first-name greeting trims whitespace and handles missing names without exposing a role',()=>{
 const result={status:'VERIFIED_READ',access:{moduleRole:'Employee',attendanceWritesAccepted:false},records:[],active:null,otRequests:[]};
 const render=displayName=>renderTimeTrackerNative({result,referenceShell:true,displayName,now:new Date('2026-11-24T01:15:00Z')});
 assert.match(render('  Lucky   Ampalayohan  '),/Good morning,<\/span> Lucky!<\/h2>/);
 assert.match(render(''),/Good morning,<\/span> there!<\/h2>/);
});

test('every TimeTracker page opens with one banner: centered title, one description and decorative art',()=>{
 const result={status:'VERIFIED_READ',access:{moduleRole:'System Admin',attendanceWritesAccepted:false},records:[],active:null,otRequests:[]};
 for(const view of ['overview','employees','log','ot','leave','reports','calendar','hours','monitor','gps']){
  const html=renderTimeTrackerNative({view,result,referenceShell:true,gpsEligible:true,now:new Date('2026-11-24T01:15:00Z')});
  assert.equal((html.match(/class="tt-page-banner"/g)||[]).length,1,view);
  assert.match(html,new RegExp('data-tt-banner="'+view+'"'));
  assert.match(html,/<p class="tt-page-subtitle">[^<]+<\/p><\/header>/,view);
  assert.match(html,new RegExp('src="\\./frontend/assets/tt-banners/'+view+'\\.svg" alt="" aria-hidden="true" width="120" height="100" decoding="async"'),view);
  assert.match(html,/tt-banners\/waves\.svg/);
 }
 const clock=renderTimeTrackerNative({result,referenceShell:true,displayName:'Lucky',now:new Date('2026-11-24T01:15:00Z')});
 assert.match(clock,/<header class="tt-page-banner tt-clock-banner" data-tt-banner="clock">.*tt-banners\/clock\.svg.*<h2 class="tt-reference-welcome"><span data-tt-welcome-greeting>Good morning,<\/span> Lucky!<\/h2>/);
});
