import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const hosted = process.argv.includes("--hosted");
const base =
  (hosted
    ? "https://apsyntracrm.watchdog-521.workers.dev"
    : "http://localhost") + "/APSYNTRACRM/frontend/";
const actions =
  '<button type="button" data-action="board-card-edit">Edit board</button><button type="button" data-action="board-card-trash">Move to Trash</button>';
function disclosure(owner, panel, content = actions) {
  return (
    '<details class="' +
    owner +
    '"><summary aria-label="More actions">⋯</summary><div class="' +
    panel +
    '">' +
    content +
    "</div></details>"
  );
}
const cases = {
  catalog:
    '<section class="aps-boards-shell"><div class="aps-boards"><div class="boards-catalog-grid"><article class="board-card">' +
    disclosure("board-card-actions", "board-card-actions-list") +
    "</article></div></div></section>",
  protected: disclosure(
    "board-card-actions",
    "board-card-actions-list",
    '<p class="board-card-actions-info">Application-managed board.</p>',
  ),
  group: disclosure("board-group-actions", "board-group-actions-list"),
  header: disclosure("board-actions-menu", "board-actions-popover"),
  orders: disclosure(
    "board-card-actions oi-row-menu",
    "board-card-actions-list",
    '<a href="#order">View order</a>' + actions,
  ),
  fund: disclosure("frt-ref-more", "frt-ref-more-menu"),
  sidebar: disclosure("board-nav-section-menu", "board-nav-section-menu-items"),
  trade:
    '<button type="button" class="tl-ref-row-action-trigger" data-aps-popover-target="trade-actions">⋯</button><div id="trade-actions" class="tl-ref-actions-menu" popover="manual" data-tradelink-action-menu>' +
    actions +
    "</div>",
  column:
    '<button type="button" class="board-column-more" aria-label="More actions">⋯</button>',
};
const markup = Object.entries(cases)
  .map(
    ([name, content]) =>
      '<div id="' +
      name +
      '" class="' +
      (name === "catalog" ? "" : "aps-board-shell") +
      '">' +
      content +
      "</div>",
  )
  .join("");
const html =
  '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="apsyntra-styles.bundle.css"><style>#app>div{position:relative;min-height:60px;margin:10px 15px}</style><div id="app">' +
  markup +
  "</div>";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  chromiumSandbox: true,
});
const errors = [];
let count = 0;
try {
  for (const width of [320, 390, 768, 1440])
    for (const theme of ["light", "dark"]) {
      const touch = width <= 768;
      const page = await browser.newPage({
        viewport: { width, height: 880 },
        hasTouch: touch,
        reducedMotion: "no-preference",
      });
      page.on("pageerror", (e) => errors.push(e.message));
      page.setDefaultTimeout(4000);
      await page.route("**/*", (route) => {
        const url = route.request().url();
        if (url === base + "actions.html")
          return route.fulfill({ body: html, contentType: "text/html" });
        if (!url.startsWith(base)) return route.abort();
        const path = new URL(url).pathname.slice("/APSYNTRACRM/".length);
        if (!/^frontend\/[a-z0-9.-]+\.(js|css)$/.test(path))
          return route.abort();
        if (hosted) return route.continue();
        return route.fulfill({
          body: readFileSync(path),
          contentType: path.endsWith(".js") ? "text/javascript" : "text/css",
        });
      });
      await page.goto(base + "actions.html");
      await page.evaluate(
        async ({ theme, actions }) => {
          document.documentElement.dataset.apsMondayTheme = theme;
          const { startActionMenuExperience, enhanceActionContextMenu } =
            await import("./action-menu-experience.js");
          (await import("./dark-adapter.js")).startDarkAdapter(document);
          startActionMenuExperience();
          (
            await import("./dropdown-experience.js")
          ).startForegroundDropdownExperience();
          const button = document.querySelector(".board-column-more");
          button.onclick = () => {
            const menu = document.createElement("div");
            menu.className = "board-header-context-menu";
            menu.innerHTML = actions;
            document.querySelector("#app").append(menu);
            const stop = enhanceActionContextMenu(button, menu, {
              close: () => {
                stop();
                menu.remove();
              },
            });
          };
          document.addEventListener(
            "click",
            (e) => {
              if (
                !e.target.closest(
                  "summary,.board-column-more,[data-aps-popover-target]",
                )
              )
                return;
              window.trace = [];
              const end = performance.now() + 165;
              window.observed = new Promise((resolve) => {
                function sample() {
                  const menu = document.querySelector(
                    ":popover-open,details[open] .aps-action-popover,.board-header-context-menu",
                  );
                  if (!menu) {
                    trace.push(null);
                  } else {
                    const rect = menu.getBoundingClientRect(),
                      style = getComputedStyle(menu);
                    trace.push([
                      menu.matches(":popover-open"),
                      style.visibility,
                      Number(style.opacity),
                      rect.x,
                      rect.y,
                      rect.width,
                      rect.height,
                    ]);
                  }
                  if (performance.now() < end || trace.length < 3)
                    requestAnimationFrame(sample);
                  else resolve(trace);
                }
                requestAnimationFrame(sample);
              });
            },
            true,
          );
        },
        { theme, actions },
      );
      for (const name of Object.keys(cases)) {
        const trigger = page.locator(
          "#" +
            name +
            " :is(summary,.board-column-more,[data-aps-popover-target])",
        );
        if (touch) await trigger.tap();
        else await trigger.click();
        const frames = await page.evaluate(() => window.observed);
        assert.ok(frames?.length);
        const first = frames[0];
        const stable = frames.every(
          (f) =>
            f &&
            f[0] &&
            f[1] === "visible" &&
            f[2] === 1 &&
            f[5] > 0 &&
            f[6] > 0 &&
            first &&
            f.slice(3).every((v, i) => Math.abs(v - first[i + 3]) < 1),
        );
        if (!stable) errors.push([name, width, theme, first, frames.at(-1)]);
        count++;
        await page.keyboard.press("Escape");
        if (await page.locator("details[open],:popover-open").count()) {
          errors.push([name, width, theme, "Escape left menu open"]);
          await trigger.click();
        }
      }
      console.log(width, theme, count, errors.length);
      await page.close();
    }
} finally {
  await browser.close();
}
console.log(JSON.stringify(errors.slice(0, 7)));
assert.equal(errors.length, 0);
