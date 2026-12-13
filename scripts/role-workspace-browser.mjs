/** Exercise the real role components with isolated, non-persisted snapshots. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { renderRoleConfiguration } from "../frontend/role-configuration-ui.js";
import { renderNativeLocalRoleEditor } from "../frontend/native-application-role-editor.js";

const data = {
  roles: [
    {
      roleKey: "admin",
      displayName: "Admin",
      kind: "system_reference",
      state: "reference",
    },
    {
      roleKey: "operations",
      displayName: "Operations",
      kind: "custom_draft",
      revision: 2,
      state: "proposal",
    },
  ],
  users: [
    {
      id: "a",
      name: "Taylor",
      displayName: "Taylor",
      platformRole: "employee",
      email: "t@example.invalid",
    },
    { id: "b", displayName: "Kai", platformRole: "viewer" },
  ],
  assignments: [
    { userId: "a", moduleId: "tradelink", role: "viewer", enabled: true },
  ],
  proposals: [{ id: "12345678", operation: "role.create", status: "pending" }],
  boards: [],
};
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  chromiumSandbox: true,
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://localhost") return route.abort();
    if (url.pathname === "/")
      return route.fulfill({
        contentType: "text/html",
        body: '<!doctype html><meta name="viewport" content="width=device-width"><div id="app"><main class="main aps-role-config-shell"><div class="main-content"></div></main></div>',
      });
    if (
      ["/role-configuration-visuals.js", "/lucide-icons.js"].includes(
        url.pathname,
      )
    )
      return route.fulfill({
        contentType: "text/javascript",
        path: "frontend" + url.pathname,
      });
    return route.abort();
  });
  await page.goto("http://localhost/");
  await page.addStyleTag({
    content: readFileSync("frontend/apsyntra-styles.bundle.css", "utf8"),
  });
  const show = async (tab, theme) => {
    const markup = renderRoleConfiguration({ verified: true, data, tab });
    await page.evaluate(
      async ({ markup, theme }) => {
        document.documentElement.dataset.apsMondayTheme = theme;
        document.querySelector(".main-content").innerHTML = markup;
        const { mountRoleConfigurationMotion } =
          await import("/role-configuration-visuals.js");
        mountRoleConfigurationMotion(
          document.querySelector(".aps-role-configuration"),
          "role-configuration",
        );
      },
      { markup, theme },
    );
  };
  for (const width of [1440, 768, 390, 320])
    for (const theme of ["light", "dark"]) {
      await page.setViewportSize({ width, height: 900 });
      for (const tab of ["roles", "matrix", "users", "audit", "workspace"]) {
        await show(tab, theme);
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
          tab + " overflow at " + width,
        );
        const field = page.locator(".rc-controls input");
        if (tab === "workspace") continue;
        const rows = page.locator("tr[data-searchable]:visible");
        if (tab === "roles") {
          await page.selectOption(".rc-controls select", "custom");
          assert.equal(await rows.count(), 1);
          assert.match(await rows.innerText(), /Operations/);
          await page.click(".rc-reference summary");
          assert.equal(
            await page.locator(".rc-reference tr:visible").count(),
            5,
          );
        }
        if (tab === "matrix") {
          assert.equal(
            await page.locator("[data-capability]:visible").count(),
            84,
          );
          await page.selectOption(".rc-controls select", "approve");
          assert.equal(
            await page.locator("[data-capability]:visible").count(),
            12,
          );
          await field.fill("FuelTrans");
          assert.equal(
            await page.locator("[data-capability=approve]:visible").count(),
            1,
          );
        }
        if (tab === "users") {
          await field.fill("TradeLink");
          assert.equal(await rows.count(), 1);
        }
        await field.fill("no-matching-text");
        assert.equal(await rows.count(), 0);
        assert.equal(
          await page.locator(".rc-controls output").innerText(),
          "No matches",
        );
        await page.click(".rc-reset");
        assert.ok(await field.evaluate((n) => n === document.activeElement));
        assert.ok((await rows.count()) > 0);
      }
      const markup = renderNativeLocalRoleEditor(
        { ...data, moduleAssignments: data.assignments },
        "tradelink",
        "admin",
      );
      await page
        .locator(".main-content")
        .evaluate((el, html) => (el.innerHTML = html), markup);
      assert.equal(await page.locator(".rc-local-fields select").count(), 2);
      assert.match(
        await page.locator(".rc-access-summary").innerText(),
        /1 granted/,
      );
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      console.log("ROLE_WORKSPACE_PASS", width, theme);
    }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
