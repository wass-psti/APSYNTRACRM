import test from "node:test";
import assert from "node:assert/strict";
import { manualArticles, searchManual } from "../apps/CrmShell/ui/manual-catalog.ts";
import { readFileSync } from "node:fs";

const visibleApps = [
  {id:"fm1-ticketing",label:"FM1 Ticketing",href:"#/fm1"},
  {id:"timetracker",label:"TimeTracker",href:"#/time-tracker"},
  {id:"frt",label:"Fund Tracker",href:"#/fund-tracker"},
  {id:"fueltrack",label:"FuelTrack+",href:"#/fueltrack"},
  {id:"tradelink",label:"TradeLink",href:"#/tradelink"},
  {id:"paseo-de-lomboy",label:"Paseo de Lomboy",href:"#/paseo"},
  {id:"talkbox",label:"TalkBox",href:"#/talkbox"},
  {id:"chatroom",label:"Chatroom",href:"#/chatroom"},
  {id:"fueltrans",label:"FuelTrans Support Portal",href:"#/fueltrans"},
  {id:"tools",label:"Tool Traceability",href:"#/tool-traceability"},
  {id:"orders",label:"Order Intake",href:"#/order-intake"},
  {id:"evaluation",label:"Employee Evaluation",href:"#/employee-evaluation"},
  {id:"charter",label:"Charter Navigator",href:"#/boards/charter"},
  {id:"aims",label:"APS AIMS",href:"#/boards/aims"},
  {id:"materials",label:"Material Sourcing",href:"#/material-sourcing"},
  {id:"daily-department-activity",label:"WorkTracer Portal",href:"#/daily-department-activity"},
  {id:"intracom",label:"IntraCom Portal",href:"#/intracom"},
  {id:"inventory",label:"WASS/PSTI Inventory",href:"#/inventory"},
];

const apps = [
  {id:"materials", label:"Material Sourcing", href:"#/material-sourcing"},
  {id:"frt", label:"Fund Tracker", href:"#/fund-tracker"},
  {id:"tradelink", label:"TradeLink", href:"#/tradelink"},
  {id:"evaluation", label:"Employee Evaluation", href:"#/employee-evaluation"},
  {id:"future", label:"Future application", href:"#/future"},
];

test("the production HTML loads the versioned manual-aware shell and React host", () => {
  const html=readFileSync("index.html","utf8");
  const shell=readFileSync("frontend/monday-inspired-ui.js","utf8");
  const tools=readFileSync("frontend/user-manual-tools.js","utf8");
  const reactHost=readFileSync("frontend/global-search-react-host.js","utf8");
  assert.match(html,/monday-inspired-ui\.js\?v=[^"]*cp-platform-user-manual-01a/);
  assert.match(shell,/shell-navigation\.js\?v=[^']*cp-platform-user-manual-01a/);
  assert.match(tools,/global-search-react-host\.js\?v=cp-platform-user-manual-01a/);
  assert.match(reactHost,/cp-crm-ui-redesign-01a-20261213-components01b-shell01-manual01a/);
});

test("only current workspace application guidance and platform basics are indexed", () => {
  assert.deepEqual(manualArticles([]).map(a => a.id), ["platform-navigation"]);
  assert.ok(manualArticles(apps).every(a => a.applicationId === "platform" || apps.some(app => app.id === a.applicationId)));
  assert.ok(!manualArticles(apps.slice(0, 1)).some(a => a.applicationId === "frt"));
});

test("cross-application search uses case-insensitive terms, title and workflow content", () => {
  assert.equal(searchManual(apps,"MATERIAL OVERDUE")[0].id,"materials-filter");
  assert.equal(searchManual(apps,"commercial CSV")[0].id,"materials-export");
  assert.deepEqual(searchManual(apps,"unknown impossible query"),[]);
});

test("application scope and existing manual deep links are preserved", () => {
  assert.equal(searchManual(apps,"","future")[0].navigationOnly,true);
  assert.equal(searchManual(apps,"","frt")[0].href,"#/fund-tracker?view=manual");
  assert.equal(searchManual(apps,"","tradelink")[0].href,"#/tradelink/manual");
  assert.equal(searchManual(apps,"","materials").length,8);
  assert.deepEqual(searchManual([],"TradeLink"),[]);
});

test("each available application receives a navigation-only guide, not fabricated feature procedures", () => {
  const starters=manualArticles(apps).filter(a => a.navigationOnly);
  assert.deepEqual(starters.map(a => a.applicationId), apps.map(app => app.id));
  assert.equal(searchManual(apps,"Future application")[0].applicationId,"future");
});

test("all 18 visible Work Management applications receive a guide while hidden registry entries stay out of the user directory", () => {
  const articles=manualArticles(visibleApps);
  for(const app of visibleApps) assert.ok(articles.some(article=>article.id==="navigation:"+app.id));
  assert.ok(!articles.some(article=>article.applicationId==="project-leads"));
  assert.ok(!articles.some(article=>article.applicationId==="toolbox"));
});

test("expanded source-backed guides are searchable by application and workflow", () => {
  assert.equal(searchManual(visibleApps,"FuelTrack vehicle fuel")[0].id,"fueltrack-submit-request");
  assert.equal(searchManual(visibleApps,"WorkTracer deadline")[0].id,"worktracer-manage-tasks");
  assert.equal(searchManual(visibleApps,"Paseo payment")[0].id,"paseo-booking");
  assert.equal(searchManual(visibleApps,"Chatroom group attachments")[0].id,"chatroom-groups-and-media");
  assert.equal(searchManual(visibleApps,"inventory valuation")[0].id,"inventory-search-items");
  assert.equal(searchManual(visibleApps,"FM1 acceptance")[0].id,"fm1-navigation-status");
  assert.equal(searchManual(visibleApps,"FuelTrans Critical priority escalation")[0].id,"fueltrans-create-ticket");
  assert.equal(searchManual(visibleApps,"FuelTrans audit lifecycle")[0].id,"fueltrans-analytics-audit");
  assert.equal(searchManual(visibleApps,"TalkBox meeting notes history")[0].id,"talkbox-meeting-sheet");
  assert.equal(searchManual(visibleApps,"TalkBox issue tracked time")[0].id,"talkbox-create-and-track-issue");
  assert.equal(searchManual(visibleApps,"Tool Traceability overdue inspection")[0].id,"tool-traceability-review-request");
  assert.equal(searchManual(visibleApps,"TimeTracker fresh GPS Start session")[0].id,"timetracker-clock-session");
  assert.equal(searchManual(visibleApps,"TimeTracker leave request pending balance")[0].id,"timetracker-leave-request");
  assert.equal(searchManual(visibleApps,"FuelTrack LightFuels actual amount receipt")[0].id,"fueltrack-lightfuels");
  assert.equal(searchManual(visibleApps,"FuelTrack Activity export audit")[0].id,"fueltrack-activity-center");
  assert.equal(searchManual(visibleApps,"Material Sourcing bulk import worksheet")[0].id,"materials-bulk-import");
  assert.equal(searchManual(visibleApps,"Material Sourcing batch archive restore")[0].id,"materials-batch-operations");
  const requestorGuide=searchManual(visibleApps,"Requestor create register entry capability")[0];
  assert.equal(requestorGuide.id,"materials-add-material-capability");
  assert.ok(requestorGuide.summary.includes("ordinary material fields"));
  assert.ok(requestorGuide.troubleshooting.includes("registerCreate"));
  assert.equal(searchManual(visibleApps,"Material Sourcing Release Queue warehouse request")[0].id,"materials-request-lifecycle");
  assert.equal(searchManual(visibleApps,"Order Intake new PO VAT financial preview")[0].id,"order-intake-create-po");
  assert.equal(searchManual(visibleApps,"Order Intake workflow status archive restore")[0].id,"order-intake-workflow");
  assert.equal(searchManual(visibleApps,"Inventory stock movements physical count adjustment")[0].id,"inventory-stock-movements");
  assert.equal(searchManual(visibleApps,"Inventory transfer requisition dispatch receive issue")[0].id,"inventory-transfer-requisition");
  assert.equal(searchManual(visibleApps,"Inventory purchase supplier delivery receipt")[0].id,"inventory-purchasing");
  assert.equal(searchManual(visibleApps,"Inventory reports historical CSV Excel")[0].id,"inventory-reports");
  assert.equal(searchManual(visibleApps,"WorkTracer Team Insights completion department")[0].id,"worktracer-team-insights");
  assert.equal(searchManual(visibleApps,"WorkTracer Employee Setup categories supervisor")[0].id,"worktracer-employee-setup");
  assert.equal(searchManual(visibleApps,"IntraCom daily toolbox briefing live presentation")[0].id,"intracom-daily-toolbox");
  assert.equal(searchManual(visibleApps,"IntraCom department workspace pinned active closed")[0].id,"intracom-department-workspaces");
  assert.equal(searchManual(visibleApps,"IntraCom Management Reports weekly activity company")[0].id,"intracom-management-reports");
  assert.equal(searchManual(visibleApps,"IntraCom discussion filters replies resolution")[0].id,"intracom-discussion-feed");
  assert.equal(searchManual(visibleApps,"FuelTrans shift handover L1 L2 Shift A")[0].id,"fueltrans-shift-handover");
  assert.equal(searchManual(visibleApps,"FuelTrans Station Manager network deployment")[0].id,"fueltrans-station-manager");
  assert.equal(searchManual(visibleApps,"Tool Traceability catalog category search traceability log")[0].id,"tool-traceability-catalog-log");
  assert.deepEqual(searchManual(visibleApps,"Project Leads"),[]);
  const withProjectLeads=[...visibleApps,{id:"project-leads",label:"Project Leads",href:"#/project-leads"}];
  assert.ok(manualArticles(withProjectLeads).some(article=>article.id==="project-leads-navigation"));
});

test("published articles contain unique identifiers and evidence, without placeholder procedures", () => {
  const articles=manualArticles(apps);
  assert.equal(new Set(articles.map(a=>a.id)).size,articles.length);
  for(const article of articles){
    assert.ok(article.prerequisites && article.outcome && article.troubleshooting && article.evidence);
    assert.ok(article.steps.length && article.steps.every(Boolean));
  }
});
