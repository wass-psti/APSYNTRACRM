/** Exercise the shipped shell renderers without a production session or writes. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { chromium } from "playwright";
import { renderSidebarPilotGroup } from "../frontend/app-sidebar-pilot.js";
import { sidebarIcon } from "../frontend/sidebar-visuals.js";
import { settingsIcon } from "../frontend/settings-visuals.js";
import { avatarPreviewMarkup } from "../frontend/profile-avatar.js";
import { renderWorkspaceSwitcher } from "../frontend/workspace-ui.js";
const app = readFileSync("frontend/app.js", "utf8");
const part = (start, end) =>
  app.slice(app.indexOf(start), app.indexOf(end, app.indexOf(start)));
const context = {
  state: {
    view: "settings",
    adminVerified: true,
    roleVerified: true,
    context: {
      user_id: "11111111-1111-4111-8111-111111111111",
      workspace_id: "22222222-2222-4222-8222-222222222222",
      profile: {
        status: "active",
        display_name: "Alex Rivera",
        email: "alex@example.invalid",
      },
    },
    boards: ["Sales forecast", "December planning"].map((name, id) => ({
      name,
      id,
    })),
  },
  location: { search: "" },
  name: () => "Alex Rivera",
  initials: () => "AR",
  signedCrmRoleLabel: () => "Workspace admin",
  workspaceName: () => "Work Management",
  workspaceRelationLabel: () => "Owner",
  settingsIcon,
  avatarPreviewMarkup,
  sidebarIcon,
  renderWorkspaceSwitcher,
  showEngineeringDiagnostics: () => false,
  e: String,
  isStandaloneApplicationBoard: () => false,
  currentSidebarNavigation: () => "settings",
  appOrderScope: () => "demo",
  boardIcon: () => sidebarIcon("boards"),
  renderSidebarPilotGroup,
  appSidebarPilotNavigation: () => ({
    tradelink: {
      items: [
        { id: "activity", label: "Activity", href: "#/tradelink/activity" },
      ],
    },
  }),
  navigationApplications: () =>
    [
      ["Order Intake", "orders"],
      ["TimeTracker", "clock"],
      ["Fund Tracker", "finance"],
      ["FuelTrack+", "fueltrack"],
      ["TradeLink", "tradelink"],
      ["Employee Evaluation", "users"],
    ].map(([label, icon]) => ({
      label,
      icon,
      navigationKey: icon,
      href: "#/" + icon,
    })),
};
const markup = runInNewContext(
  part("function sidebarNav(", "// Session-local navigation presentation") +
    part("function sidebar(){", "// One permission-checked application list") +
    part(
      "function settingsPage(){",
      "function preserveTimeTrackerLogExpansion(){",
    ) +
    "\nsidebar()+'<main class=\"main aps-settings-shell\"><div class=\"main-content\">'+settingsPage()+'</div></main>'",
  context,
);
const hosted = process.argv.includes("--hosted");
const base =
  (hosted
    ? "https://apsyntracrm.watchdog-521.workers.dev"
    : "http://localhost") + "/APSYNTRACRM/frontend/";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  chromiumSandbox: true,
});
try {
  for (const width of [1440, 1024, 768, 390, 320])
    for (const theme of ["light", "dark"]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.setDefaultTimeout(6000);
      await page.route("**/*", (route) => {
        const url = route.request().url();
        if (!url.startsWith(base) || route.request().method() !== "GET")
          return route.abort();
        const path = new URL(url).pathname.slice(new URL(base).pathname.length);
        if (
          !hosted &&
          path === "apsyntra-styles.bundle.css" &&
          process.env.RAIL_BASELINE_CSS
        ) {
          return route.fulfill({
            path: process.env.RAIL_BASELINE_CSS,
            contentType: "text/css",
          });
        }
        if (path === "fixture.html")
          return route.fulfill({
            contentType: "text/html",
            body:
              '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="apsyntra-styles.bundle.css"><div id="app"><div class="shell">' +
              markup.replace(
                "./frontend/apsyntra-logo.webp",
                "apsyntra-logo.webp",
              ) +
              "</div></div>",
          });
        if (
          !/^[a-z0-9./_-]+\.(css|js|webp|woff2)$/i.test(path) ||
          path.includes("..")
        )
          return route.abort();
        return hosted
          ? route.continue()
          : route.fulfill({ path: "frontend/" + path });
      });
      await page.goto(base + "fixture.html");
      await page.evaluate(async (theme) => {
        localStorage.setItem("apsyntra.monday-ui-theme", theme);
        await import("./monday-inspired-ui.js");
        const { mountSettingsMotion } = await import("./settings-visuals.js");
        mountSettingsMotion(
          document.querySelector(".aps-settings"),
          "settings",
        );
      }, theme);
      const el = (s) => page.locator(s);
      await page.waitForSelector("#aps-sidebar-board-search", {
        state: "attached",
      });
      await page.evaluate(() => document.fonts.ready);
      const baseline = process.argv.includes("--baseline");
      if (!baseline)
        await page.waitForSelector("[data-theme-picker]", {
          state: "attached",
        });
      const capture = async (suffix) => {
        if (process.env.CAPTURE)
          await page.screenshot({
            path:
              process.env.CAPTURE + "/" + width + "-" + theme + suffix + ".jpg",
            quality: 86,
          });
      };
      await capture("");
      const stats = await page.evaluate(() => {
        const rail = document.querySelector(".aps-sidebar"),
          link = rail.querySelector(".nav-link.active");
        return {
          background: getComputedStyle(rail).backgroundColor,
          active: getComputedStyle(link).backgroundColor,
          rail: rail.clientWidth,
          overflow: document.documentElement.scrollWidth - innerWidth,
          surface: getComputedStyle(rail)
            .getPropertyValue("--shell-surface")
            .trim(),
          selected: getComputedStyle(rail)
            .getPropertyValue("--shell-selected")
            .trim(),
          accent: getComputedStyle(rail)
            .getPropertyValue("--shell-accent")
            .trim(),
          ink: getComputedStyle(link).color,
          marker: getComputedStyle(link).boxShadow,
          brandClipped:
            rail.querySelector(".brand-text").scrollWidth >
            rail.querySelector(".brand-text").clientWidth + 1,
          controls: [
            ...document.querySelectorAll(".aps-sidebar button,.aps-sidebar a"),
          ].filter(
            (n) =>
              n.offsetWidth > 0 &&
              n.getBoundingClientRect().right >
                rail.getBoundingClientRect().right + 2,
          ).length,
        };
      });
      console.log(width, theme, JSON.stringify(stats));
      if (baseline) {
        await page.close();
        continue;
      }
      // These tokens are owned by the existing shared shell, not by the rail.
      const normalizedColor = (value) =>
        page.evaluate((value) => {
          const sample = document.createElement("span");
          sample.style.color = value;
          document.body.append(sample);
          const color = getComputedStyle(sample).color;
          sample.remove();
          return color;
        }, value);
      assert.equal(stats.background, await normalizedColor(stats.surface));
      assert.equal(stats.active, await normalizedColor(stats.selected));
      const accent = await normalizedColor(stats.accent);
      assert.equal(stats.ink, accent);
      assert.ok(stats.marker.includes(accent));
      assert.ok(stats.overflow <= 1);
      assert.equal(stats.controls, 0);
      assert.equal(stats.brandClipped, false);
      if (width <= 810)
        await el(".shell").evaluate((n) =>
          n.classList.add("sidebar-mobile-open"),
        );
      await capture("-expanded");
      const searchBox = el(".aps-board-search-field");
      const searchInput = el("#aps-sidebar-board-search");
      assert.ok(
        (await searchBox.boundingBox()).height >= (width <= 810 ? 44 : 36),
      );
      await searchInput.focus();
      assert.equal(
        await searchBox.evaluate((n) => getComputedStyle(n).outlineColor),
        accent,
      );
      await searchInput.blur();
      const group = el("[data-sidebar-app-toggle=tradelink]");
      await group.click();
      const child = el("[data-sidebar-child]");
      assert.ok(await child.isVisible());
      // A selected child gets the indicator; its parent remains a distinct context row.
      await group.evaluate((button) => {
        const group = button.closest(".aps-sidebar-app-group");
        group.classList.add("is-current-app");
        group.querySelector("[data-sidebar-child]").classList.add("is-current");
      });
      assert.notEqual(
        await child.evaluate((n) => getComputedStyle(n).backgroundColor),
        await group.evaluate(
          (n) => getComputedStyle(n.parentElement).backgroundColor,
        ),
      );
      if (width <= 810) assert.ok((await child.boundingBox()).height >= 44);
      await capture("-nested");
      await group.evaluate((button) => {
        const group = button.closest(".aps-sidebar-app-group");
        group.classList.remove("is-current-app");
        group
          .querySelector("[data-sidebar-child]")
          .classList.remove("is-current");
      });
      await group.click();
      const fold = el("[data-app-disclosure]");
      await fold.click();
      assert.equal(
        await el("[data-global-search-application]:visible").count(),
        0,
      );
      const search = el("#aps-sidebar-board-search");
      await search.fill("TradeLink");
      assert.equal(
        await el("[data-global-search-application]:visible").count(),
        1,
      );
      await search.fill("Activity");
      assert.ok(await el("[data-sidebar-child]").isVisible());
      await search.press("Escape");
      assert.equal(
        await el("[data-global-search-application]:visible").count(),
        0,
      );
      await fold.click();
      assert.equal(
        await el("[data-global-search-application]:visible").count(),
        6,
      );
      await el(".shell").evaluate((n) =>
        n.classList.remove("sidebar-mobile-open"),
      );
      if (width > 810) {
        await el(".shell").evaluate((n) =>
          n.classList.add("sidebar-user-collapsed"),
        );
        await capture("-compact");
        assert.ok((await el(".aps-sidebar").boundingBox()).width <= 76);
        await el(".shell").evaluate((n) =>
          n.classList.remove("sidebar-user-collapsed"),
        );
      }
      await el('[data-settings-go="account-security"]').click();
      assert.ok(
        await el("#account-security").evaluate(
          (n) => n === document.activeElement,
        ),
      );
      await el(".account-password summary").click();
      assert.ok(await el("#settings-new-password").isVisible());
      const next = theme === "light" ? "dark" : "light";
      await el('[data-settings-theme="' + next + '"]').click();
      assert.equal(
        await page.evaluate(() =>
          localStorage.getItem("apsyntra.monday-ui-theme"),
        ),
        next,
      );
      assert.ok(await el("#settings-new-password").isVisible());
      assert.deepEqual(errors, []);
      await page.close();
    }
} finally {
  await browser.close();
}
