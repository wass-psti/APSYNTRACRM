import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { localSearchOptions, nextSearchOption } from "../search-experience.js";

test("ArrowUp enters an unselected search list at its last match", () => {
  assert.equal(nextSearchOption(["Alpha", "Alpaca"], -1, -1), 1);
  assert.equal(nextSearchOption(["Alpha"], -1, -1), 0);
  assert.equal(nextSearchOption([], -1, -1), -1);
});

test("autocomplete stops reading a NodeList once the requested page is full", () => {
  const nodes = {
    length: 10000,
    0: {
      getAttribute: () => "alpha",
      querySelector: () => ({ textContent: "Alpha" }),
    },
    get 1() {
      assert.fail("unneeded search row visited");
    },
  };
  assert.deepEqual(localSearchOptions(nodes, "a", { limit: 1 }), [
    { label: "Alpha" },
  ]);
});

// CHROME_BIN=/path/to/chrome COMPONENTS_SEARCH_BROWSER=1 node --test frontend/tests/components01b-search.test.mjs
if (process.env.COMPONENTS_SEARCH_BROWSER === "1") {
  test("typing updates one popover and accepting a label closes it once", async (t) => {
    const { chromium } = await import("playwright");
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_BIN,
    });
    t.after(() => browser.close());
    for (const width of [390, 768, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 720 } });
      await page.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== "http://localhost") return route.abort();
        if (url.pathname === "/") {
          const cards = ["Ax", "Alpha", "Alpaca", "Alto"].map(
            (name) =>
              '<div class="board-card" data-searchable="' +
              name +
              '"><strong>' +
              name +
              "</strong></div>",
          );
          return route.fulfill({
            contentType: "text/html",
            body:
              '<!doctype html><link rel="stylesheet" href="/frontend/apsyntra-styles.bundle.css">' +
              '<div id="app"><main class="main-content"><input type="search" id="board-search">' +
              cards.join("") +
              "</main></div>",
          });
        }
        if (!/^\/frontend\/[\w.-]+\.(css|js)$/.test(url.pathname))
          return route.abort();
        return route.fulfill({
          contentType: url.pathname.endsWith(".js")
            ? "text/javascript"
            : "text/css",
          body: await readFile("." + url.pathname),
        });
      });
      await page.goto("http://localhost/");
      await page.evaluate(async () => {
        (
          await import("/frontend/search-experience.js")
        ).startSearchExperience();
        window.events = { inputs: [], popover: [] };
        document
          .querySelector(".aps-search-suggestions")
          .addEventListener("beforetoggle", (event) =>
            window.events.popover.push(event.newState),
          );
        document
          .querySelector("input")
          .addEventListener("input", (event) =>
            window.events.inputs.push(event.target.value),
          );
      });
      const field = page.locator("input");
      await field.fill("a");
      await page.locator(".aps-search-suggestions:popover-open").waitFor();
      await field.press("l");
      await field.press("p");
      await field.press("ArrowUp");
      await field.press("Enter");
      assert.equal(await field.inputValue(), "Alpaca");
      assert.equal(await field.getAttribute("aria-expanded"), "false");
      assert.deepEqual(await page.evaluate(() => window.events), {
        inputs: ["a", "al", "alp", "Alpaca"],
        popover: ["open", "closed"],
      });
      await page.close();
    }
  });
}
