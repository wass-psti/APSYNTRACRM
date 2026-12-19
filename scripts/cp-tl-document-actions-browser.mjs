/** Render real All Documents rows; exercise clicks without a backend or real records. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { renderTradeLinkApplication } from "../frontend/tradelink-application.js";
import { initialTradeLinkDraftView } from "../frontend/tradelink-draft-workspace.js";
import { TRADELINK_BOARD_ID } from "../frontend/tradelink-board-items.js";

const base = "http://localhost/APSYNTRACRM/";
const workspaceId = "00000000-0000-4000-8000-000000000001";
const detail = {
  board: {
    id: TRADELINK_BOARD_ID,
    workspace_id: workspaceId,
    name: "TradeLink",
    status: "active",
    description: "[APSYNTRA:MODULE:tradelink:v1]",
  },
  groups: [],
  items: [],
  columns: [],
};
const rows = Array.from({ length: 12 }, (_, index) => ({
  documentId: "bbbbbbbb-bbbb-4bbb-8bbb-" + String(index + 1).padStart(12, "0"),
  boardItemId: "cccccccc-cccc-4ccc-8ccc-" + String(index + 1).padStart(12, "0"),
  documentNumber: "Q-ACTIONS-" + index,
  clientName: "Synthetic client",
  documentType: "quotation",
  workflowState: index === 1 ? "approved" : "draft",
  revision: 1,
  archived: false,
  hidden: false,
  createdAt: new Date(Date.UTC(2026, 11, 16 - index)).toISOString(),
  updatedAt: new Date(Date.UTC(2026, 11, 16 - index)).toISOString(),
}));
const draftView = {
  ...initialTradeLinkDraftView(),
  status: "AUTHORIZED_READ",
  rows,
  listPage: {
    server: true,
    appliedFilters: {},
    pageIndex: 0,
    history: [],
    hasMore: false,
  },
};
const render = (canManage, records = rows) =>
  renderTradeLinkApplication({
    detail,
    workspaceId,
    section: "documents",
    draftView: { ...draftView, rows: records, sharedVisibility: !canManage },
    canManage,
    canCreate: canManage,
  });

const reviewerRows = rows.map((row, index) =>
  index
    ? row
    : {
        ...row,
        workflowState: "for-approval",
        approvalPolicy: "quotation-foreign-gm-v1",
        assignedStage: "gm",
        repeatValidation: true,
        quotationApproval: {
          policy: "quotation-foreign-gm-v1",
          revision: 1,
          phpTotalCentavos: null,
          complete: false,
          decision: null,
          assignments: [
            {
              stage: "gm",
              actorId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
              assignedName: "Fixture reviewer",
              assignedEmail: "reviewer@example.test",
              recordedAt: null,
              latestValidation: null,
            },
          ],
        },
      },
);
const reviewer = renderTradeLinkApplication({
  detail,
  workspaceId,
  section: "documents",
  canReview: true,
  draftView: { ...draftView, rows: reviewerRows },
});
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_BIN,
});
let actionClicks = 0;
try {
  for (const width of [1440, 834, 390, 320]) {
    for (const theme of ["light", "dark"]) {
      const touch = width < 500;
      const react = width !== 320;
      const page = await browser.newPage({
        viewport: { width, height: 750 },
        hasTouch: touch,
      });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (
          message.type() === "error" &&
          /Content Security Policy/.test(message.text())
        )
          errors.push(message.text());
      });
      const main = render(true);
      const ordinary = render(false);
      await page.route("**/*", async (route) => {
        const url = route.request().url();
        if (!url.startsWith(base)) return route.abort();
        if (url === base)
          return route.fulfill({
            contentType: "text/html",
            headers: {
              "content-security-policy":
                "default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'none'",
            },
            body:
              '<!doctype html><html data-aps-monday-theme="' +
              theme +
              '"><meta name="viewport" content="width=device-width,initial-scale=1">' +
              '<link rel="stylesheet" href="frontend/apsyntra-styles.bundle.css">' +
              '<main id="app"><button id="outside">Outside</button><div class="aps-app-reference"><div class="main-content">' +
              main +
              "</div></div></main></html>",
          });
        const path = new URL(url).pathname.slice("/APSYNTRACRM/".length);
        if (!/^frontend\/[a-z0-9./-]+\.(?:js|css)$/i.test(path))
          return route.abort();
        try {
          return await route.fulfill({
            body: await readFile(path),
            contentType: path.endsWith(".js") ? "text/javascript" : "text/css",
          });
        } catch {
          return route.fulfill({ status: 404 });
        }
      });
      await page.goto(base);
      await page.evaluate(
        async ({ react, main }) => {
          const container = document.querySelector(".main-content");
          let serial = 0;
          let sync;
          if (react) {
            const { createTradeLinkReactSync } =
              await import("./frontend/tradelink-react-host.js");
            sync = createTradeLinkReactSync();
          }
          window.mountTradeLinkActions = async (markup, reuseScreen = false) => {
            if (!sync) {
              container.innerHTML = markup;
              return;
            }
            if (
              !(await sync({
                container,
                html: markup,
                screen: "documents:" + (reuseScreen ? serial : ++serial),
                userId: "qa",
                workspaceId: "qa",
              }))
            )
              throw new Error("TradeLink React host did not mount");
          };
          await window.mountTradeLinkActions(main);
          const { startForegroundDropdownExperience } =
            await import("./frontend/dropdown-experience.js?v=cp-crm-dropdown-02a2-20261205");
          startForegroundDropdownExperience(document.body);
          const { startSelectExperience } =
            await import("./frontend/select-experience.js");
          // Measured popovers must not call Floating UI or require the CDN.
          const unexpectedFallback = () => {
            throw new Error("Expected measured select placement");
          };
          startSelectExperience(document.body, {
            loadFloating: async () =>
              Object.fromEntries(
                [
                  "computePosition",
                  "autoUpdate",
                  "offset",
                  "flip",
                  "shift",
                  "size",
                ].map((name) => [name, unexpectedFallback]),
              ),
          });
          window.actions = [];
          document.addEventListener("click", (event) => {
            const element = event.target.closest(
              "[data-tradelink-action-menu] :is(button,a)",
            );
            if (!element) return;
            window.actions.push({
              action: element.dataset.action,
              id: element.dataset.id,
              label: element.textContent.trim(),
              href: element.getAttribute("href"),
              status: element
                .closest("[data-tradelink-action-menu]")
                .querySelector("[data-tradelink-status-select]")?.value,
            });
          });
        },
        { react, main },
      );

      const buttons = page.locator(".tl-ref-row-action-trigger");
      const menus = page.locator("[data-tradelink-action-menu]");
      const visibleMenus = page.locator(
        "[data-tradelink-action-menu]:popover-open",
      );
      const buttonFor = (index) => page.locator(
        '.tl-ref-row-action-trigger[data-aps-popover-target="tl-doc-menu-' +
          rows[index].documentId + '"]',
      );
      const menuFor = (index) => page.locator(
        "#tl-doc-menu-" + rows[index].documentId,
      );
      const activate = (el) =>
        touch ? el.tap({ timeout: 2500 }) : el.click({ timeout: 2500 });
      const open = async (index) => {
        await activate(buttonFor(index));
        await menuFor(index).waitFor({ state: "visible", timeout: 2500 });
        assert.equal(
          await buttonFor(index).getAttribute("aria-expanded"),
          "true",
        );
        assert.equal(await visibleMenus.count(), 1);
        assert.ok(
          await menuFor(index).evaluate((menu) => {
            const width = menu.clientWidth;
            const rect = menu.getBoundingClientRect();
            const actions = [
              ...menu.querySelectorAll(
                ":scope > :is(a,button), .tl-draft-actions > button, .tl-reference-status-action [role=combobox]",
              ),
            ];
            return (
              getComputedStyle(menu).display === "grid" &&
              menu.scrollWidth <= width + 1 &&
              actions.every((action) => {
                const bounds = action.getBoundingClientRect();
                return (
                  bounds.left >= rect.left - 1 && bounds.right <= rect.right + 1
                );
              })
            );
          }),
          "Menu contents must fit the pane without horizontal clipping.",
        );

        assert.ok(
          await menuFor(index).evaluate((node) => {
            const rect = node.getBoundingClientRect();
            const anchor = node.previousElementSibling.getBoundingClientRect();
            const gap = Math.min(
              Math.abs(rect.top - anchor.bottom),
              Math.abs(anchor.top - rect.bottom),
            );
            return (
              rect.left >= 0 &&
              rect.top >= 0 &&
              rect.right <= innerWidth + 1 &&
              rect.bottom <= innerHeight + 1 &&
              gap <= 12 &&
              rect.left < anchor.right &&
              rect.right > anchor.left
            );
          }),
          "The open popover must fit and stay beside the clicked row.",
        );
      };
      const closed = async (index) => {
        await menuFor(index).waitFor({ state: "hidden", timeout: 2500 });
        assert.equal(
          await buttonFor(index).getAttribute("aria-expanded"),
          "false",
        );
      };

      await open(0);
      await activate(buttonFor(0));
      await closed(0);
      await open(0);
      await activate(page.locator("#outside"));
      await closed(0);
      await buttonFor(0).focus();
      await page.keyboard.press("Enter");
      await menuFor(0).waitFor({ state: "visible", timeout: 2500 });
      await page.keyboard.press("Tab");
      assert.ok(
        await menuFor(0)
          .evaluate((menu) => menu.contains(document.activeElement)),
      );
      await page.keyboard.press("Escape");
      await closed(0);
      assert.ok(
        await buttons
          .first()
          .evaluate((button) => button === document.activeElement),
      );

      // Move deep into the table, then verify the scrolling/clipping ancestors
      // do not obscure the menu and that row replacement removes old state.
      await open(11);
      await page.evaluate(
        (markup) => window.mountTradeLinkActions(markup),
        main,
      );
      assert.equal(await visibleMenus.count(), 0);
      await open(0);
      await page.keyboard.press("Escape");

      // Sorting and paging change records inside the same React screen.
      // Keep the host mounted, including after opening and closing a menu.
      if (react) {
        const reorderedRows = [...rows.slice(1), rows[0]];
        await page.evaluate(
          (markup) => window.mountTradeLinkActions(markup, true),
          render(true, reorderedRows),
        );
        await open(1);
        await page.keyboard.press("Escape");
        await closed(1);
        await page.evaluate(
          (markup) => window.mountTradeLinkActions(markup, true),
          render(true, rows.slice(6)),
        );
        assert.equal(await buttonFor(0).count(), 0);
        await open(6);
        await page.keyboard.press("Escape");
        await closed(6);
        await page.evaluate(
          (markup) => window.mountTradeLinkActions(markup, true),
          main,
        );
        await open(0);
        await page.keyboard.press("Escape");
        await closed(0);
      }

      // Repeat is offered for saved workflow records, not Drafts, and only
      // when the existing document-create capability is present.
      await open(0);
      assert.equal(
        await menuFor(0).getByRole("button", { name: "Repeat This Document", exact: true }).count(),
        0,
      );
      await page.keyboard.press("Escape");
       await closed(0);
      await open(1);
      assert.equal(
        await menuFor(1).getByRole("button", { name: "Repeat This Document", exact: true }).count(),
        1,
      );
      await page.keyboard.press("Escape");
       await closed(1);

      // Reach every enabled action of the representative draft and approved
      // rows via actual pointer/touch events. Confirm delegated routing and
      // native link navigation; no request is sent to a production API.
      for (const index of [0, 1]) {
        await open(index);
        const actions = menuFor(index)
          .locator(":is(button[data-action]:enabled,a[href])");
        const count = await actions.count();
        assert.ok(count >= 3);
        for (let i = 0; i < count; i++) {
          if (i) await open(index);
          const action = actions.nth(i);
          const expected = await action.evaluate((element) => ({
            id: element.dataset.id,
            action: element.dataset.action,
            label: element.textContent.trim(),
            href: element.getAttribute("href"),
          }));
          let selectedStatus;
          if (expected.action === "tradelink-document-status-update") {
            const select = menuFor(index)
              .locator("[data-tradelink-status-select]");
            selectedStatus = await select
              .locator("option")
              .last()
              .getAttribute("value");
            await activate(
              menuFor(index)
                .locator('.tl-reference-status-action [role="combobox"]'),
            );
            const list = menuFor(index)
              .locator(".aps-select-listbox:popover-open");
            await activate(
              list
                .locator('[role="option"]:not([aria-disabled="true"])')
                .last(),
            );
            assert.equal(await select.inputValue(), selectedStatus);
            assert.equal(await visibleMenus.count(), 1);
          }
          const prior = await page.evaluate(() => window.actions.length);
          await activate(action);
          await closed(index);
          const events = await page.evaluate(() => window.actions.slice(-1));
          assert.equal(
            await page.evaluate(() => window.actions.length),
            prior + 1,
          );
          assert.equal(events[0].id, expected.id);
          assert.equal(events[0].label, expected.label);
          assert.equal(events[0].action, expected.action);
          if (selectedStatus !== undefined)
            assert.equal(events[0].status, selectedStatus);
          if (expected.href)
            assert.equal(new URL(page.url()).hash, expected.href);
          actionClicks++;
        }
      }

      await page.evaluate(
        (markup) => window.mountTradeLinkActions(markup),
        ordinary,
      );
      await open(1);
      assert.equal(
        await menuFor(1).getByRole("button", { name: "Repeat This Document", exact: true }).count(),
        0,
      );
      const sharedPrint = menuFor(1).getByRole("button", {
        name: "Print PDF",
        exact: true,
      });
      assert.equal(await sharedPrint.isEnabled(), true);
      const beforeSharedPrint = await page.evaluate(() => window.actions.length);
      await activate(sharedPrint);
      await closed(1);
      const sharedPrintEvents = await page.evaluate(() => window.actions.slice(-1));
      assert.equal(sharedPrintEvents.length, 1);
      assert.equal(
        await page.evaluate(() => window.actions.length),
        beforeSharedPrint + 1,
      );
      assert.equal(sharedPrintEvents[0].action, "tradelink-document-print");
      assert.equal(sharedPrintEvents[0].id, rows[1].documentId);
      actionClicks++;
      await open(0);
      assert.equal(
        await menuFor(0)
          .getByRole("button", { name: "Print PDF" })
          .isDisabled(),
        true,
      );
      await activate(menuFor(0).getByText("Revision history & details"));
      await closed(0);
      // Exercise the same nested reviewer controls visible in the reported menu.
      await page.evaluate(
        (markup) => window.mountTradeLinkActions(markup),
        reviewer,
      );
      await open(0);
      assert.equal(
        await menuFor(0)
          .getByRole("button", { name: "Save status" })
          .isDisabled(),
        true,
      );
      assert.equal(
        await menuFor(0)
          .getByRole("button", { name: "Use Time Now" })
          .isEnabled(),
        true,
      );
      for (const name of ["Request revision", "Reject quotation"]) {
        const decision = menuFor(0).getByRole("button", { name });
        await activate(decision);
        await closed(0);
        const last = await page.evaluate(() => window.actions.at(-1));
        assert.equal(last.label, name);
        await open(0);
      }
      await page.keyboard.press("Escape");
      assert.deepEqual(errors, []);
      console.log(
        "PASS:",
        width,
        theme,
        touch ? "touch" : "mouse",
        "with keyboard dismissal",
      );
      await page.close();
    }
  }
} catch (error) {
  const diagnostic = String(error?.stack || error)
    .replace(/%/g, "%25")
    .replace(/\r/g, "%0D")
    .replace(/\n/g, "%0A")
    .replace(/:/g, "%3A");
  process.stdout.write(
    "::error title=TradeLink responsive acceptance failure::" +
      diagnostic +
      "\n",
  );
  throw error;
} finally {
  await browser.close();
}
console.log(
  "Verified 8 responsive presentations and " +
    actionClicks +
    " enabled action clicks.",
);
