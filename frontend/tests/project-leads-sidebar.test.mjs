import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {parseProjectLeadsView,projectLeadsHref,projectLeadsNavigation} from "../apps/ProjectLeads/navigation.js";
import {sidebarPilotGroups,renderSidebarPilotGroup} from "../app-sidebar-pilot.js";
import {workspaceApplicationRouteAccess} from "../workspace-application-routing.js";
import {WORK_MANAGEMENT_WORKSPACE_ID} from "../workspace-identity.js";

const capabilities={canManageRoles:true,catalogEnabled:true,rfqEnabled:true,teamEnabled:true,quotesEnabled:true,commercial:true};
const itemsFor=options=>projectLeadsNavigation(options).flatMap(([,items])=>items);

test("Project Leads retains the registry root and adds fifteen distinct signed destinations",()=>{
 const items=itemsFor(capabilities);
 assert.equal(items.length,15);
 assert.equal(projectLeadsHref("registry"),"#/project-leads");
 assert.equal(new Set(items.map(x=>projectLeadsHref(x.id))).size,15);
 assert.equal(items.every(x=>!x.disabled),true);
 for(const {id} of items){
  const href=projectLeadsHref(id);
  assert.equal(parseProjectLeadsView(href),id);
  assert.equal(workspaceApplicationRouteAccess(href,WORK_MANAGEMENT_WORKSPACE_ID).allowed,true);
  assert.equal(workspaceApplicationRouteAccess(href,null).allowed,false);
 }
 for(const hash of ["#/project-leads/unknown","#/project-leads/registry","#/project-leads/roles/extra","#/project-leads/projects?q=doc"]){
  assert.equal(parseProjectLeadsView(hash),null);
 }
});

test("both navigation menus preserve the existing signed and unavailable destinations",()=>{
 const viewer=itemsFor({...capabilities,canManageRoles:false,commercial:false});
 assert.equal(viewer.some(x=>["roles","suppliers"].includes(x.id)),false);
 assert.equal(viewer.find(x=>x.id==="rfqs").disabled,true);
 assert.equal(viewer.find(x=>x.id==="products").disabled,false);
 const unavailable=itemsFor({});
 assert.equal(unavailable.filter(x=>x.disabled).length,6);
 assert.equal(sidebarPilotGroups().projectLeads,undefined);
 const groups=sidebarPilotGroups({projectLeads:{items:viewer,selected:"clients"}});
 const html=renderSidebarPilotGroup({key:"project-leads",label:"Project Leads",parent:'<a href="#/project-leads">Project Leads</a>',
  group:groups["project-leads"],active:true,escape:String,chevron:""});
 assert.equal((html.match(/aria-current="page"/g)??[]).length,1);
 assert.match(html,/<li class="aps-sidebar-child-group-label">Commercial<\/li>/);
 assert.match(html,/<span class="aps-sidebar-app-child" aria-disabled="true">Supplier RFQs<\/span>/);
 assert.doesNotMatch(html,/href="#\/project-leads\/(roles|suppliers|rfqs)"/);
});

test("same-app hash navigation stays in the host and restores a declined transition",async()=>{
 const source=await readFile(new URL("../app.js",import.meta.url),"utf8");
 const a=source.indexOf("function handleProjectLeadsHash(");
 const b=source.indexOf("function appSidebarPilotNavigation(",a);
 const simulate=new Function("hash","result","inScope","parseProjectLeadsView","workspaceApplicationRouteAccess","workspace",`
  const PROJECT_LEADS_SECTION="project-leads",PROJECT_LEADS_ROUTE="#/project-leads";
  const projectLeadsAcceptedHash="#/project-leads/clients",auth={userId:"fixture"};
  const state={context:{workspace_id:workspace}};
  const pendingGlobalSearchItem=null,pendingNativeSearchSelection=null;
  const location={hash,pathname:"/APSYNTRACRM/",search:""};
  const history={replaceState(_a,_b,href){location.hash=href.slice(href.indexOf("#"));}};
  let sidebarMobileOpen=true,layouts=0,calls=[];
  const syncSidebarLayout=()=>{layouts++};
  const projectLeadsSidebarScope=()=>inScope?"fixture-scope":null;
  const syncProjectLeads={select(params){calls.push(params.view);return result;}};
  ${source.slice(a,b)}
  const handled=handleProjectLeadsHash(hash);
  return {handled,hash:location.hash,layouts,calls};
 `);
 const run=(hash,result,inScope=true)=>simulate(hash,result,inScope,parseProjectLeadsView,workspaceApplicationRouteAccess,WORK_MANAGEMENT_WORKSPACE_ID);
 assert.deepEqual(run("#/project-leads/settings",true),{handled:true,hash:"#/project-leads/settings",layouts:1,calls:["settings"]});
 assert.deepEqual(run("#/project-leads/settings",false),{handled:true,hash:"#/project-leads/clients",layouts:0,calls:["settings"]});
 assert.equal(run("#/project-leads/settings",null).handled,false);
 assert.deepEqual(run("#/project-leads/unknown",true).calls,["registry"]);
 assert.deepEqual(run("#/intracom",true).calls,[]);
 assert.deepEqual(run("#/project-leads/roles",true,false).calls,[]);
});

test("an older host report cannot overwrite a newer CRM sidebar URL",async()=>{
 const source=await readFile(new URL("../app.js",import.meta.url),"utf8");
 const a=source.indexOf("function receiveProjectLeadsNavigation(");
 const b=source.indexOf("function handleProjectLeadsHash(",a);
 const simulate=new Function("hash","accepted","data","parseProjectLeadsView","projectLeadsHref",`
  let projectLeadsSidebarSnapshot=null,projectLeadsAcceptedHash=accepted,approvedRouteHash=accepted;
  const projectLeadsSidebarScope=()=>"test|workspace";
  const location={hash,pathname:"/APSYNTRACRM/",search:""};
  let action=null;
  const write=(method,href)=>{action=method;location.hash=href.slice(href.indexOf("#"));};
  const history={replaceState(_a,_b,href){write("replace",href);},pushState(_a,_b,href){write("push",href);}};
  const queueMicrotask=()=>{};
  ${source.slice(a,b)}
  const syncCoordinatedSidebar=()=>{};
  const presentCoordinatedApplication=()=>{};
  receiveProjectLeadsNavigation(data,{userId:"test",workspaceId:"workspace"},{isConnected:true});
  return {action,hash:location.hash};
 `);
 const run=(hash,accepted,data)=>simulate(hash,accepted,data,parseProjectLeadsView,projectLeadsHref);
 assert.deepEqual(run("#/project-leads/projects","#/project-leads/clients",{selected:"clients",mode:"none"}),
  {action:null,hash:"#/project-leads/projects"});
 assert.deepEqual(run("#/project-leads/projects","#/project-leads/clients",{selected:"registry",mode:"push",from:"clients"}),
  {action:null,hash:"#/project-leads/projects"});
 assert.deepEqual(run("#/project-leads/clients","#/project-leads/clients",{selected:"registry",mode:"push",from:"clients"}),
  {action:"push",hash:"#/project-leads"});
 assert.deepEqual(run("#/project-leads/roles","#/project-leads",{selected:"registry",mode:"replace",from:"roles"}),
  {action:"replace",hash:"#/project-leads"});
});
