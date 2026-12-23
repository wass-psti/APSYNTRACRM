import assert from "node:assert/strict";
import { createServer } from "vite";
import { chromium } from "playwright";

const server = await createServer({
  configFile: "vite.config.js",
  logLevel: "error",
  server: { host: "127.0.0.1", port: 0, strictPort: false },
});
let browser;

try {
  await server.listen();
  const address = server.httpServer.address();
  assert.ok(address && typeof address === "object");
  const origin = `http://127.0.0.1:${address.port}`;
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_BIN || chromium.executablePath(),
  });

  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(`${origin}/frontend/workspace-application-routing.js`, {
    waitUntil: "domcontentloaded",
  });

  // Exact old URLs use the same retirement matcher as the signed CRM router.
  const retired = await page.evaluate(async () => {
    const { retiredApplicationForRoute } =
      await import("/frontend/retired-applications.js");
    const { WORK_MANAGEMENT_BOARD_IDS } =
      await import("/frontend/workspace-application-ownership.js");
    return [
      "fm1",
      "fm1/ticket/old",
      "talkbox",
      "talkbox/issue/42",
      "boards/" + WORK_MANAGEMENT_BOARD_IDS.toolbox,
      "boards/" + WORK_MANAGEMENT_BOARD_IDS.toolbox + "/native/toolbox/42",
      "chatroom",
      "boards/ordinary-board/items",
    ].map((path) => retiredApplicationForRoute(path.split("/")));
  });
  assert.deepEqual(retired, [
    "FM1 Ticketing",
    "FM1 Ticketing",
    "TalkBox",
    "TalkBox",
    "TalkBox",
    "TalkBox",
    null,
    null,
  ]);

  const result = await page.evaluate(async () => {
    const [routing, ownership, identity, visuals, lucide] = await Promise.all([
      import("/frontend/workspace-application-routing.js"),
      import("/frontend/workspace-application-ownership.js"),
      import("/frontend/workspace-identity.js"),
      import("/frontend/sidebar-visuals.js?v=cp-crm-icon-01d-20261204"),
      import("/frontend/lucide-icons.js?v=cp-crm-icon-01d-20261204"),
    ]);
    const otherWorkspaceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const boards = ownership.WORK_MANAGEMENT_BOARD_APPLICATIONS.map(
      (application) => ({
        id: application.boardId,
        name: application.name,
      }),
    );
    const workManagement = routing.workspaceApplicationsForNavigation(
      identity.WORK_MANAGEMENT_WORKSPACE_ID,
      boards,
    );
    const otherWorkspace = routing.workspaceApplicationsForNavigation(
      otherWorkspaceId,
      boards,
    );
    const navigation = document.createElement("nav");
    navigation.setAttribute("aria-label", "Workspace applications");
    for (const application of workManagement) {
      const link = document.createElement("a");
      link.href = application.href;
      link.dataset.applicationId = application.id;
      link.innerHTML = visuals.sidebarIcon(application.icon);
      link.append(document.createTextNode(application.label));
      navigation.append(link);
    }
    document.body.replaceChildren(navigation);

    const nativeRoutes = ownership.WORK_MANAGEMENT_APPLICATIONS.filter(
      (application) => application.routeKind !== "board",
    ).map((application) => `${application.route}/deep-link`);
    const boardRoutes = ownership.WORK_MANAGEMENT_BOARD_APPLICATIONS.map(
      (application) => `#/boards/${application.boardId}/items`,
    );
    const deniedRoutes = [...nativeRoutes, ...boardRoutes].filter(
      (route) =>
        routing.workspaceApplicationRouteAccess(route, otherWorkspaceId)
          .allowed,
    );
    const allowedRoutes = [...nativeRoutes, ...boardRoutes].filter(
      (route) =>
        !routing.workspaceApplicationRouteAccess(
          route,
          identity.WORK_MANAGEMENT_WORKSPACE_ID,
        ).allowed,
    );
    return {
      workManagementCount: workManagement.length,
      workManagementIds: workManagement.map((application) => application.id),
      foreignWorkspaceCount: otherWorkspace.length,
      renderedLinkCount: navigation.querySelectorAll("a").length,
      deniedForeignRoutes: deniedRoutes.length,
      deniedOwnerRoutes: allowedRoutes.length,
      ordinaryRouteAllowed: routing.workspaceApplicationRouteAccess(
        "#/overview",
        otherWorkspaceId,
      ).allowed,
      customBoardRouteAllowed: routing.workspaceApplicationRouteAccess(
        "#/boards/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/items",
        otherWorkspaceId,
      ).allowed,
      duplicateToolboxAbsent: !navigation.querySelector(
        '[data-application-id="toolbox"]',
      ),
      allIconsCanonical: workManagement.every((application) => {
        const icon = navigation.querySelector(
          '[data-application-id="' + application.id + '"] svg',
        );
        return (
          lucide.LUCIDE_ICON_NAMES.includes(application.icon) &&
          icon?.dataset.lucideIcon === application.icon &&
          icon.classList.contains("lucide") &&
          icon.children.length > 0 &&
          !icon.classList.contains("icon-outline") &&
          !icon.classList.contains("icon-solid")
        );
      }),
      iconNames: workManagement.map((application) => ({
        id: application.id,
        icon: application.icon,
      })),
      materialIconCorrect:
        workManagement.find((application) => application.id === "materials")
          ?.icon === "package-search" &&
        navigation.querySelector('[data-application-id="materials"] svg')
          ?.dataset.lucideIcon === "package-search" &&
        navigation.querySelector('[data-application-id="tools"] svg')?.dataset
          .lucideIcon === "wrench",
      retiredAppsAbsent: !workManagement.some((application) =>
        ["talkbox", "fm1-ticketing"].includes(application.id),
      ),
      chatroomEntryCorrect: workManagement.some(
        (application) =>
          application.id === "chatroom" &&
          application.href === "#/chatroom" &&
          application.icon === "message-circle",
      ),
    };
  });

  assert.equal(result.workManagementCount, 16);
  assert.equal(result.foreignWorkspaceCount, 0);
  assert.equal(result.renderedLinkCount, 16);
  assert.equal(result.deniedForeignRoutes, 0);
  assert.equal(result.deniedOwnerRoutes, 0);
  assert.equal(result.ordinaryRouteAllowed, true);
  assert.equal(result.customBoardRouteAllowed, true);
  assert.equal(result.retiredAppsAbsent, true);
  assert.equal(result.chatroomEntryCorrect, true);
  assert.equal(result.duplicateToolboxAbsent, true);
  assert.equal(result.materialIconCorrect, true);
  assert.equal(result.allIconsCanonical, true);

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileLinks = page.locator(
    'nav[aria-label="Workspace applications"] a',
  );
  const mobileLinkCount = await mobileLinks.count();
  const mobileIconNames = await mobileLinks
    .locator("svg")
    .evaluateAll((icons) => icons.map((icon) => icon.dataset.lucideIcon));
  assert.equal(mobileLinkCount, 16);
  assert.deepEqual(
    mobileIconNames,
    result.iconNames.map((application) => application.icon),
  );
  assert.equal(
    await page.locator('[data-application-id="toolbox"]').count(),
    0,
  );
  assert.equal(
    await page.locator('[data-application-id="talkbox"]').count(),
    0,
  );
  assert.equal(
    await page.locator('[data-application-id="chatroom"]').count(),
    1,
  );
  assert.equal(
    await page.locator('[data-application-id="materials"] svg').count(),
    1,
  );

  // Run the real mobile home module in a fresh document so its module root
  // is bound to the test shell before initialization.
  const mobileAppLinks = result.iconNames
    .map(
      (application) =>
        '<a class="nav-link" href="#/' +
        application.id +
        '" data-global-search-application="true">' +
        '<span class="nav-ico"><svg data-lucide-icon="' +
        application.icon +
        '" viewBox="0 0 24 24"><path d="M1 1"/></svg></span>' +
        '<span class="nav-label">' +
        application.id +
        "</span></a>",
    )
    .join("");
  const mobileHtml =
    '<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body>' +
    '<div id="app"><div class="shell">' +
    '<aside class="aps-sidebar"><span class="workspace-name">Work Management</span>' +
    '<nav aria-label="Primary">' +
    mobileAppLinks +
    "</nav>" +
    '<div class="sidebar-recent-list"></div></aside>' +
    '<main class="main"></main></div></div>' +
    '<script type="module">import "/frontend/mobile-home.js?v=cp-crm-icon-01d-20261204";</script>' +
    "</body></html>";
  const mobilePage = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  const mobileFailedRequests = [];
  mobilePage.on("pageerror", (error) => pageErrors.push(error.message));
  mobilePage.on("requestfailed", (request) =>
    mobileFailedRequests.push({
      url: request.url(),
      error: request.failure()?.errorText || "unknown",
    }),
  );
  await mobilePage.route("**/mobile-home-icon-test.html", (route) =>
    route.fulfill({ status: 200, contentType: "text/html", body: mobileHtml }),
  );
  await mobilePage.goto(origin + "/mobile-home-icon-test.html");
  await mobilePage.waitForTimeout(500);
  const mobileState = await mobilePage.evaluate(() => ({
    root: Boolean(document.querySelector("#app")),
    shell: Boolean(document.querySelector("#app > .shell")),
    home: Boolean(document.querySelector(".apsm-home")),
    appsSection: Boolean(document.querySelector(".apsm-applications")),
    navLinks: document.querySelectorAll(
      '.aps-sidebar nav[aria-label="Primary"] a.nav-link',
    ).length,
    appRows: document.querySelectorAll(".apsm-applications .apsm-list-row")
      .length,
    svgIcons: document.querySelectorAll(
      ".apsm-applications .apsm-list-row .apsm-list-icon svg[data-lucide-icon]",
    ).length,
    favoriteIcons: document.querySelectorAll(
      ".apsm-applications .apsm-list-row .apsm-list-star svg[data-lucide-icon]",
    ).length,
    scripts: [...document.scripts].map((script) => script.src),
    text: document.body.innerText.slice(0, 400),
  }));
  console.log(
    "CP_CRM_ICON_01D_MOBILE_HOME_DIAGNOSTIC",
    JSON.stringify({
      ...mobileState,
      pageErrors,
      mobileFailedRequests,
    }),
  );
  assert.equal(
    mobileState.svgIcons,
    16,
    "mobile home must render 16 primary Lucide application icons",
  );
  assert.equal(
    mobileState.favoriteIcons,
    16,
    "mobile home must render 16 Lucide favorite controls",
  );
  const mobileLauncherIconNames = await mobilePage
    .locator(
      ".apsm-applications .apsm-list-row .apsm-list-icon svg[data-lucide-icon]",
    )
    .evaluateAll((icons) => icons.map((icon) => icon.dataset.lucideIcon));
  assert.deepEqual(
    mobileLauncherIconNames,
    result.iconNames.map((application) => application.icon),
  );
  const mobileFavoriteIconNames = await mobilePage
    .locator(
      ".apsm-applications .apsm-list-row .apsm-list-star svg[data-lucide-icon]",
    )
    .evaluateAll((icons) => icons.map((icon) => icon.dataset.lucideIcon));
  assert.deepEqual(mobileFavoriteIconNames, Array(16).fill("star"));
  const mobileBottomIconNames = await mobilePage
    .locator(".apsm-bottom-nav svg[data-lucide-icon]")
    .evaluateAll((icons) => icons.map((icon) => icon.dataset.lucideIcon));
  assert.deepEqual(mobileBottomIconNames, [
    "house",
    "columns-3",
    "search",
    "star",
    "settings",
  ]);
  await mobilePage.close();
  assert.deepEqual(pageErrors, []);

  console.log(
    JSON.stringify(
      {
        status: "PASS",
        browser: "Chromium",
        desktopViewport: "1440x900",
        mobileViewport: "390x844",
        ...result,
        mobileLinkCount,
        mobileIconNames,
        mobileLauncherIconNames,
        mobileFavoriteIconNames,
        mobileBottomIconNames,
        mobileState,
        mobileFailedRequests,
        pageErrors,
      },
      null,
      2,
    ),
  );
} finally {
  await browser?.close();
  await server.close();
}
