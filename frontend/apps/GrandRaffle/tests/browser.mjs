import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
try {
  const c = await browser.newContext();
  c.setDefaultTimeout(13000);
  const url = process.env.URL || "http://127.0.0.1:4327/";
  const open = async (s = "") => {
    const p = await c.newPage();
    p.on("pageerror", (e) => console.error(e));
    await p.goto(url + s);
    await p.waitForSelector("canvas");
    return p;
  };
  const a = await open(),
    b = await open(),
    s = await open("?stage&mode=Rehearsal"),
    live = await open("?mode=Live");
  for (const page of [a, b, live]) {
    assert.equal(
      await page
        .locator(".actions")
        .getByText(/Round \d+ · (One win per entrant|Repeats allowed)/)
        .count(),
      0,
    );
  }
  const btn = (p, name) => p.getByRole("button", { name, exact: true });
  const click = (p, name) => btn(p, name).click();
  const add = async (p, name) => {
    await p.getByPlaceholder("Full name").fill(name);
    await click(p, "Add");
  };
  await add(live, "Live only");
  await a.locator("summary").click();
  await a.locator("textarea").fill("Ada\n  ADA \n\nBob\nCora");
  await click(a, "Add names");
  await a.getByText("3 added · 2 skipped").waitFor();
  await a.locator("#file").setInputFiles({
    name: "test.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Name,Ticket,Excluded\nAda,1,no\nZoë,,yes\nBob,,no"),
  });
  await a.getByText("2 added · 1 skipped").waitFor();
  await click(a, "Edit Bob");
  await a.getByPlaceholder("Full name").fill("Ben");
  await click(a, "Update");
  await a.getByPlaceholder("Search entries").fill("ben");
  await a.getByText("1 matching entries").waitFor();
  await a.getByPlaceholder("Search entries").fill("");
  await a.locator("select").selectOption("Excluded");
  await a.getByText("Zoë", { exact: true }).waitFor();
  await a.locator("select").selectOption("All");
  await add(a, "Delete me");
  a.once("dialog", (d) => d.accept());
  await click(a, "Remove Delete me");
  await a.getByText("5 matching entries").waitFor();
  await click(a, "Prizes");
  await a
    .getByLabel("Prize description 1", { exact: true })
    .fill("Gift basket");
  await btn(a, "Save Prize").first().click();
  await a.getByText("Prize saved").waitFor();
  await s.getByText("Gift basket").waitFor();
  for (const width of [1440, 768, 375]) {
    for (const p of [a, s]) {
      await p.setViewportSize({ width, height: 900 });
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "overflow " + width + " " + p.url(),
      );
    }
  }
  await a.setViewportSize({ width: 1360, height: 950 });
  await s.setViewportSize({ width: 1440, height: 900 });
  await s.bringToFront();
  await click(s, "Fullscreen");
  try {
    await s.waitForFunction(() => !!document.fullscreenElement, null, {
      timeout: 2500,
    });
    await click(s, "Fullscreen");
    await s.waitForFunction(() => !document.fullscreenElement);
    console.log("PASS fullscreen");
  } catch {
    console.log("FAILED fullscreen", await s.locator("footer").innerText());
  }
  await click(a, "Participants");
  await a.screenshot({ path: "/tmp/gr-control.png" });
  console.log("PASS roster, CSV, search, filter, edit, delete, layout");
  const reset = "Reset Draws & Keep Participants";
  const state = (p) =>
    p.evaluate(
      () =>
        new Promise((resolve) => {
          const o = indexedDB.open("PaseoGrandRaffle");
          o.onsuccess = () => {
            const g = o.result
              .transaction("rounds")
              .objectStore("rounds")
              .get(
                new URLSearchParams(location.search).get("mode") || "Rehearsal",
              );
            g.onsuccess = () => resolve(g.result);
          };
        }),
    );
  const baseline = await state(a);
  const other = await state(live);
  for (let round = 1; round <= 2; round++) {
    let i = 0;
    for (const prize of ["Third", "Second", "First"]) {
      const label = "Draw " + prize + " Prize";
      await click(a, label);
      if (!i) {
        await click(b, label);
        await Promise.all(
          [a, b].map((p) =>
            btn(p, "Confirm draw").evaluate((el) => {
              el.click();
              el.click();
            }),
          ),
        );
      } else await click(a, "Confirm draw");
      await s.getByText("Drawing the winner…").waitFor();
      const saved = await state(a),
        last = saved.history.at(-1);
      assert.equal(saved.history.length, ++i);
      assert.equal(last.pool.length, 5 - i);
      assert(!last.pool.some((p) => p.excluded));
      assert(await btn(a, reset).isDisabled());
      assert.equal(await s.locator("strong").count(), 0);
      if (i === 1) {
        await Promise.all([a.reload(), s.reload(), b.reload()]);
        assert.deepEqual(await state(a), saved);
      }
      await s.locator("strong").waitFor();
      await a.locator("strong").waitFor();
      const name = await s.locator("strong").innerText();
      assert.equal(name, await a.locator("strong").innerText());
      assert(name.startsWith(last.winner.name));
      await click(a, "History");
      assert.equal(await a.locator("article h3").last().innerText(), name);
      assert.equal(new Set(saved.history.map((d) => d.winner.id)).size, i);
      if (i === 3) await s.screenshot({ path: "/tmp/gr-stage.png" });
      console.log("PASS round", round, prize, "pool", last.pool.length);
    }
    const download = a.waitForEvent("download");
    await click(a, "Export results");
    const csv = await readFile(await (await download).path(), "utf8");
    assert.equal(csv.match(/Completed/g).length, 3);
    await a.setViewportSize({ width: 320, height: 700 });
    const scrollbar = await a.addStyleTag({
      content:
        "html{scrollbar-gutter:stable!important;overflow-y:scroll!important}::-webkit-scrollbar{width:15px}",
    });
    const resetGeometry = await btn(a, reset).evaluate((button) => {
      const text = [...button.childNodes].find(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim(),
      );
      const range = document.createRange();
      range.selectNode(text);
      const bounds = button.getBoundingClientRect();
      const lines = [...range.getClientRects()].filter(
        (rect) => rect.width > 0,
      );
      return {
        oneLine: lines.length === 1,
        insideViewport:
          bounds.left >= 0 && bounds.right <= document.body.clientWidth + 1,
        classicGutter: innerWidth - document.body.clientWidth >= 14,
      };
    });
    assert.deepEqual(resetGeometry, {
      oneLine: true,
      insideViewport: true,
      classicGutter: true,
    });
    await scrollbar.evaluate((element) => element.remove());
    await click(a, reset);
    await click(a, "Confirm reset");
    await s.getByText("4 eligible entries").waitFor();
    await Promise.all([a.reload(), s.reload()]);
    await s.getByText("4 eligible entries").waitFor();
    const after = await state(a);
    for (const k of ["people", "prizes", "repeat"])
      assert.deepEqual(after[k], baseline[k]);
    assert.equal(after.history.length, 0);
    assert.deepEqual(await state(live), other);
    await click(a, "Prizes");
    assert.equal(await a.getByText("Pending", { exact: true }).count(), 3);
    console.log("PASS export, reset, refresh, isolation");
  }
} finally {
  await browser.close();
}
