import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  WORK_MANAGEMENT_APPLICATIONS,
  WORK_MANAGEMENT_BOARD_APPLICATIONS,
} from "../workspace-application-ownership.js";
import {
  APPLICATION_ICONS,
  applicationForWorkspaceRoute,
  workspaceApplicationRouteAccess,
  workspaceApplicationsForNavigation,
} from "../workspace-application-routing.js";
import {LUCIDE_ICON_NAMES} from "../lucide-icons.js";
import { WORK_MANAGEMENT_WORKSPACE_ID } from "../workspace-identity.js";

const otherWorkspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const allCanonicalBoards = WORK_MANAGEMENT_BOARD_APPLICATIONS.map(
  (application) => ({
    id: application.boardId,
    name: application.name,
  }),
);

test("Work Management receives the ordered 18-application navigation catalog without duplicate Toolbox Issues", () => {
  const applications = workspaceApplicationsForNavigation(
    WORK_MANAGEMENT_WORKSPACE_ID,
    allCanonicalBoards,
  );
  assert.equal(applications.length, 18);
  assert.deepEqual(
    applications.map((application) => application.id),
    WORK_MANAGEMENT_APPLICATIONS.filter((application) => !["toolbox", "project-leads"].includes(application.id)).map((application) => application.id),
  );
  assert.equal(
    new Set(applications.map((application) => application.href)).size,
    18,
  );
  assert.ok(
    applications.every(
      (application) =>
        application.ownerWorkspaceId === WORK_MANAGEMENT_WORKSPACE_ID,
    ),
  );
});

test("Main Workspace and other workspaces receive no Work Management application navigation", () => {
  assert.deepEqual(
    workspaceApplicationsForNavigation(otherWorkspaceId, allCanonicalBoards),
    [],
  );
  assert.deepEqual(
    workspaceApplicationsForNavigation("invalid-workspace", allCanonicalBoards),
    [],
  );
  assert.deepEqual(
    workspaceApplicationsForNavigation(null, allCanonicalBoards),
    [],
  );
});

test("board-backed applications appear only when their canonical board is in the active catalog", () => {
  const nativeAndAuxiliary = workspaceApplicationsForNavigation(
    WORK_MANAGEMENT_WORKSPACE_ID,
    [],
  );
  assert.deepEqual(
    nativeAndAuxiliary.map((application) => application.id),
    [
      "fm1-ticketing",
      "timetracker",
      "frt",
      "fueltrack",
      "tradelink",
      "paseo-de-lomboy",
      "chatroom",
      "fueltrans",
      "daily-department-activity",
      "intracom",
      "inventory",
    ],
  );

  const withToolbox = workspaceApplicationsForNavigation(
    WORK_MANAGEMENT_WORKSPACE_ID,
    [
      allCanonicalBoards.find((board) =>
        WORK_MANAGEMENT_BOARD_APPLICATIONS.find(
          (application) =>
            application.moduleKey === "toolbox" &&
            application.boardId === board.id,
        ),
      ),
    ],
  );
  assert.ok(withToolbox.some((application) => application.id === "talkbox"));
  assert.ok(!withToolbox.some((application) => application.id === "toolbox"));
  assert.equal(withToolbox.length, 12);
  assert.ok(withToolbox.some((application) => application.id === "daily-department-activity"));
  assert.ok(withToolbox.some((application) => application.id === "fueltrans"));
});

test("native and auxiliary application routes resolve to their registered owners", () => {
  for (const application of WORK_MANAGEMENT_APPLICATIONS.filter(
    (item) => item.routeKind !== "board",
  )) {
    const route = `${application.route}/record/example`;
    assert.equal(applicationForWorkspaceRoute(route)?.id, application.id);
    const allowed = workspaceApplicationRouteAccess(
      route,
      WORK_MANAGEMENT_WORKSPACE_ID,
    );
    assert.equal(allowed.allowed, true);
    assert.equal(allowed.status, "OWNER_WORKSPACE");
  }
});

test("all canonical board-backed application routes and their deep links resolve to their owner", () => {
  for (const application of WORK_MANAGEMENT_BOARD_APPLICATIONS.filter(
    (item) => item.routeKind === "board",
  )) {
    for (const route of [
      `#/boards/${application.boardId}`,
      `#/boards/${application.boardId}/items`,
      `#/boards/${application.boardId}/native/${application.moduleKey}/record-1`,
    ]) {
      assert.equal(applicationForWorkspaceRoute(route)?.id, application.id);
      assert.equal(
        workspaceApplicationRouteAccess(route, WORK_MANAGEMENT_WORKSPACE_ID)
          .allowed,
        true,
      );
    }
  }
});

test("FuelTrans canonical route and legacy board URLs resolve to the same workspace-owned application", () => {
  const fuelTrans = WORK_MANAGEMENT_APPLICATIONS.find((item) => item.id === "fueltrans");
  for (const route of [
    "#/fueltrans",
    "#/fueltrans/tickets",
    "#/fueltrans/ticket/123",
    "#/boards/" + fuelTrans.boardId,
    "#/boards/" + fuelTrans.boardId + "/fueltrans/ticket/123",
  ]) {
    assert.equal(applicationForWorkspaceRoute(route)?.id, "fueltrans", route);
    assert.equal(workspaceApplicationRouteAccess(route, WORK_MANAGEMENT_WORKSPACE_ID).allowed, true, route);
  }
});

test("direct application URLs do not resolve inside Main Workspace or another workspace", () => {
  const routes = WORK_MANAGEMENT_APPLICATIONS.flatMap((application) =>
    application.routeKind === "board"
      ? [
          `#/boards/${application.boardId}`,
          `#/boards/${application.boardId}/items`,
        ]
      : [application.route, `${application.route}/record/example`],
  );
  for (const route of routes) {
    const result = workspaceApplicationRouteAccess(route, otherWorkspaceId);
    assert.equal(result.allowed, false, route);
    assert.equal(result.status, "WORKSPACE_MISMATCH", route);
    assert.ok(result.applicationId, route);
  }
});

test("ordinary CRM routes and user-created board routes remain unaffected", () => {
  for (const route of [
    "#/overview",
    "#/boards",
    "#/settings",
    "#/native-application-access",
    "#/boards/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/items",
  ]) {
    const result = workspaceApplicationRouteAccess(route, otherWorkspaceId);
    assert.equal(result.allowed, true, route);
    assert.equal(result.status, "NOT_APPLICATION_ROUTE", route);
  }
});

test("known application routes with missing workspace identity are not treated as owned", () => {
  const result = workspaceApplicationRouteAccess("#/tradelink", null);
  assert.equal(result.allowed, false);
  assert.equal(result.status, "WORKSPACE_MISMATCH");
  assert.equal(result.applicationId, "tradelink");
});

test("TalkBox route retains the Toolbox Issues board dependency in sidebar navigation", () => {
  const source = readFileSync(
    "frontend/workspace-application-ownership.js",
    "utf8",
  );
  assert.match(source, /requiresBoardModuleKey: "toolbox"/);
  const applications = workspaceApplicationsForNavigation(
    WORK_MANAGEMENT_WORKSPACE_ID,
    allCanonicalBoards,
  );
  const talkbox = applications.find(
    (application) => application.id === "talkbox",
  );
  assert.equal(talkbox?.href, "#/talkbox");
});

test("Chatroom is a native Work Management application with its own Lucide icon", () => {
  const applications = workspaceApplicationsForNavigation(WORK_MANAGEMENT_WORKSPACE_ID, []);
  const chatroom = applications.find((application) => application.id === "chatroom");
  assert.equal(chatroom?.href, "#/chatroom");
  assert.equal(chatroom?.routeKind, "auxiliary");
  assert.equal(chatroom?.boardId, null);
  assert.equal(chatroom?.moduleKey, null);
  assert.equal(APPLICATION_ICONS.chatroom, "message-circle");
  assert.ok(LUCIDE_ICON_NAMES.includes("message-circle"));
  assert.notEqual(APPLICATION_ICONS.chatroom, APPLICATION_ICONS.talkbox);
  assert.notEqual(APPLICATION_ICONS.chatroom, APPLICATION_ICONS.intracom);
  assert.equal(applicationForWorkspaceRoute("#/chatroom/messages/123")?.id, "chatroom");
  assert.equal(workspaceApplicationRouteAccess("#/chatroom", WORK_MANAGEMENT_WORKSPACE_ID).allowed, true);
  assert.equal(workspaceApplicationRouteAccess("#/chatroom", otherWorkspaceId).allowed, false);
});

test("application routing is presentation-only and does not introduce role or permission checks", () => {
  const source = readFileSync(
    "frontend/workspace-application-routing.js",
    "utf8",
  );
  assert.doesNotMatch(source, /roleConfig|adminVerified|db\.allowed|\.rpc\(/);
  assert.match(source, /This is presentation\/routing metadata only/);
});

test("app shell checks workspace ownership and signed application-entry access before loading applications", () => {
  const app = readFileSync("frontend/app.js", "utf8");
  assert.match(
    app,
    /workspaceApplicationsForNavigation\(state\.context\?\.workspace_id,state\.boards,\{/,
  );
  assert.match(
    app,
    /workspaceApplicationRouteAccess\(hash,state\.context\?\.workspace_id\)/,
  );
  assert.match(app, /const applicationSection=applications\.length\?/);
  assert.match(
    app,
    /history\.replaceState\(null,'',location\.pathname\+location\.search\+routeHome\)/,
  );
  const routeGuard = app.indexOf(
    "const applicationRoute=workspaceApplicationRouteAccess",
  );
  const fm1Route = app.indexOf("if(parts[0]==='fm1'){", routeGuard);
  const fm1Loading = app.indexOf(
    "beginApplicationRouteRead('FM1 Ticketing')",
    fm1Route,
  );
  const fm1Import = app.indexOf(
    "fm1Module=await import('./fm1/index.js')",
    fm1Loading,
  );
  assert.ok(routeGuard > 0 && fm1Route > routeGuard);
  assert.ok(fm1Loading > fm1Route && fm1Import > fm1Loading);
  const guardBranch = app.slice(routeGuard, fm1Route);
  assert.match(guardBranch, /const auxiliaryDenied=normalizeAuxiliaryApplicationAccess\(state\.context\?\.auxiliary_application_access\)\?\.\[applicationRoute\.application\?\.id\]===false;/);
  assert.match(guardBranch, /if\(!applicationRoute\.allowed\|\|auxiliaryDenied\)\{/);
  assert.match(guardBranch, /await onRoute\(\);[\s\S]*?return;/);
});

test("workspace switch reconciles the new signed workspace in place without a page reload", () => {
  const app = readFileSync("frontend/app.js", "utf8");
  const start = app.indexOf(
    "onWorkspaceSwitched:async(receipt,targetWorkspace)=>{",
  );
  const end = app.indexOf("}});", start);
  const handler = app.slice(start, end);
  assert.ok(start > 0 && end > start);
  assert.match(handler, /receipt\.previousWorkspaceId!==previousWorkspaceId/);
  assert.match(handler, /state\.workspaceTransitionPending=true/);
  assert.match(
    handler,
    /state\.workspaceTransitionTargetId=receipt\.workspaceId/,
  );
  assert.match(
    handler,
    /state\.boards=\[\];state\.archived=\[\];state\.trashed=\[\]/,
  );
  assert.match(handler, /await refreshWorkspace\(\)/);
  assert.match(handler, /await onRoute\(\)/);
  assert.match(handler, /closeWorkspacePanels\(\)/);
  assert.doesNotMatch(handler, /location\.reload\(\)/);
  assert.match(app, /if\(state\.workspaceTransitionPending\)return false/);
  assert.match(app, /if\(state\.workspaceTransitionPending\)/);
  assert.match(
    app,
    /state\.context\?\.workspace_id===state\.workspaceTransitionTargetId/,
  );
});

test("a changed workspace clears the previous workspace catalog and app state before loading new boards", () => {
  const app = readFileSync("frontend/app.js", "utf8");
  const start = app.indexOf("async function refreshWorkspace(){");
  const end = app.indexOf("async function loadUserRoleManagement()", start);
  const refresh = app.slice(start, end);
  assert.ok(start > 0 && end > start);
  assert.match(
    refresh,
    /const workspaceIdentityChanged=priorIdentity!==state\.context\?\.user_id/,
  );
  assert.match(refresh, /if\(priorWorkspace\)\{/);
  assert.match(
    refresh,
    /state\.boards=\[\];state\.archived=\[\];state\.trashed=\[\]/,
  );
  assert.match(
    refresh,
    /state\.boardId=null;state\.board=null;state\.boardUi=null/,
  );
  assert.match(refresh, /state\.view='overview'/);
  assert.match(refresh, /pendingNativeSearchSelection=null/);
  assert.match(
    refresh,
    /state\.context\?\.workspace_id===state\.workspaceTransitionTargetId&&/,
  );
  assert.match(refresh, /!state\.boardCatalogError/);
  assert.match(
    refresh,
    /history\.replaceState\(null,'',location\.pathname\+location\.search\+routeHome\)/,
  );
});

import { sidebarIcon } from "../sidebar-visuals.js";

test("FuelTrans and Order Intake have distinct presentation icons and stable routes", () => {
  const apps = workspaceApplicationsForNavigation(WORK_MANAGEMENT_WORKSPACE_ID, allCanonicalBoards);
  const fuel = apps.find(app => app.id === "fueltrans");
  const orders = apps.find(app => app.id === "orders");
  assert.equal(fuel.label, "FuelTrans Support Portal");
  assert.equal(fuel.name, "FuelTrans Standalone");
  assert.equal(fuel.href, "#/fueltrans");
  assert.equal(orders.href, "#/order-intake");
  assert.equal(fuel.icon, "headset");
  assert.equal(orders.icon, "clipboard-list");
  for (const app of [fuel, orders]) {
    const svg = sidebarIcon(app.icon);
    assert.match(svg, /width="19" height="19"/);
    assert.match(svg, new RegExp('data-lucide-icon="'+app.icon+'"'));
    assert.match(svg, /class="sidebar-svg-icon lucide lucide-/);
    assert.doesNotMatch(svg, /icon-outline|icon-solid/);
    assert.notEqual(svg, sidebarIcon("boards"));
    assert.notEqual(svg, sidebarIcon("ticket"));
  }
  assert.notEqual(sidebarIcon(fuel.icon), sidebarIcon(orders.icon));
});


test("Material Sourcing uses the canonical Lucide package-search icon", () => {
  const applications = workspaceApplicationsForNavigation(WORK_MANAGEMENT_WORKSPACE_ID, allCanonicalBoards);
  const material = applications.find((application) => application.id === "materials");
  assert.equal(material.icon, "package-search");
  assert.equal(material.href, "#/material-sourcing");
  const svg = sidebarIcon(material.icon);
  assert.match(svg, /viewBox="0 0 24 24" width="19" height="19"/);
  assert.match(svg, /aria-hidden="true" focusable="false"/);
  assert.match(svg, /data-lucide-icon="package-search"/);
  assert.doesNotMatch(svg, /icon-outline|icon-solid/);
  assert.equal(applications.filter((application) => application.id === "talkbox").length, 1);
  assert.equal(applications.some((application) => application.label === "Toolbox Issues"), false);
});


test("every registered workspace application has an explicit pinned Lucide icon", () => {
  for (const application of WORK_MANAGEMENT_APPLICATIONS) {
    const icon = APPLICATION_ICONS[application.id];
    assert.ok(icon, "missing icon mapping for " + application.id);
    assert.ok(LUCIDE_ICON_NAMES.includes(icon), "unregistered Lucide icon " + icon);
  }
  const visible = workspaceApplicationsForNavigation(WORK_MANAGEMENT_WORKSPACE_ID, allCanonicalBoards);
  assert.equal(visible.length, 18);
  for (const application of visible) {
    assert.equal(application.icon, APPLICATION_ICONS[application.id]);
    assert.ok(LUCIDE_ICON_NAMES.includes(application.icon));
  }
});


test("renamed sidebar applications retain their canonical routes and identities", () => {
  const applications = workspaceApplicationsForNavigation(
    WORK_MANAGEMENT_WORKSPACE_ID,
    allCanonicalBoards,
  );
  const workTracer = applications.find((application) => application.id === "daily-department-activity");
  const intracom = applications.find((application) => application.id === "intracom");

  assert.equal(workTracer?.name, "WorkTracer Portal");
  assert.equal(workTracer?.label, "WorkTracer Portal");
  assert.equal(workTracer?.href, "#/daily-department-activity");

  assert.equal(intracom?.name, "IntraCom Portal");
  assert.equal(intracom?.label, "IntraCom Portal");
  assert.equal(intracom?.href, "#/intracom");
  assert.equal(applications.some((application) => application.label === "INTRACOM"), false);
  assert.equal(applications.some((application) => application.label === "Task Traceability"), false);
});

test("Inventory is a Work Management auxiliary preview without a new board or role",()=>{const entry=workspaceApplicationsForNavigation(WORK_MANAGEMENT_WORKSPACE_ID,[]).find(x=>x.id==="inventory");assert.equal(entry.href,"#/inventory");assert.equal(entry.boardId,null);assert.equal(entry.moduleKey,null);assert.equal(workspaceApplicationRouteAccess("#/inventory",otherWorkspaceId).allowed,false);});


test("activated Project Leads is listed exactly once only after signed access in Work Management",()=>{
 const options={projectLeadsAccess:true};
 const allowed=workspaceApplicationsForNavigation(WORK_MANAGEMENT_WORKSPACE_ID,allCanonicalBoards,options);
 assert.equal(allowed.length,19);
 assert.equal(allowed.filter(a=>a.id==="project-leads").length,1);
 const entry=allowed.find(a=>a.id==="project-leads");
 assert.equal(entry.href,"#/project-leads");
 assert.equal(entry.label,"Project Leads Pre-Design Engineering");
 assert.equal(entry.icon,"clipboard-list");
 assert.equal(workspaceApplicationsForNavigation(WORK_MANAGEMENT_WORKSPACE_ID,allCanonicalBoards).some(a=>a.id==="project-leads"),false);
 assert.deepEqual(workspaceApplicationsForNavigation(otherWorkspaceId,allCanonicalBoards,options),[]);
 assert.equal(workspaceApplicationRouteAccess("#/project-leads",otherWorkspaceId).allowed,false);
});

test("Order Intake application visibility uses existing signed module access without needing a board",()=>{
 const w=WORK_MANAGEMENT_WORKSPACE_ID;
 const orders=apps=>apps.find(app=>app.id==="orders");
 assert.equal(orders(workspaceApplicationsForNavigation(w,[],{orderIntakeAccess:true}))?.href,"#/order-intake");
 assert.equal(orders(workspaceApplicationsForNavigation(w,allCanonicalBoards,{orderIntakeAccess:false})),undefined);
 assert.equal(orders(workspaceApplicationsForNavigation(otherWorkspaceId,[],{orderIntakeAccess:true})),undefined);
});
