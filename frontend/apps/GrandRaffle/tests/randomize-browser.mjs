import { chromium } from "playwright";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";

const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
});
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  context.setDefaultTimeout(30000);
  const url = process.env.URL || "http://127.0.0.1:4327/";
  const page = await context.newPage();
  await page.goto(url + "?mode=Rehearsal");
  await page.waitForSelector("canvas");
  const state = () =>
    page.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const request = indexedDB.open("PaseoGrandRaffle");
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const db = request.result;
            const get = db
              .transaction("rounds")
              .objectStore("rounds")
              .get("Rehearsal");
            get.onsuccess = () => {
              resolve(get.result);
              db.close();
            };
            get.onerror = () => reject(get.error);
          };
        }),
    );
  const addCsv = async (counts) => {
    const csv = [
      "Name,Ticket,Excluded",
      ...counts.flatMap((count, i) =>
        Array.from(
          { length: count },
          (_, j) => "Participant " + i + "," + i + "-" + j + ",no",
        ),
      ),
    ].join("\n");
    await page
      .locator("#file")
      .setInputFiles({
        name: "clustered.csv",
        mimeType: "text/csv",
        buffer: Buffer.from(csv),
      });
    await page
      .getByText(counts.reduce((a, b) => a + b, 0) + " added · 0 skipped", {
        exact: true,
      })
      .waitFor();
  };
  const pairs = (entries) =>
    entries.reduce(
      (n, e, i) =>
        n + (e.name === entries[(i + 1) % entries.length].name ? 1 : 0),
      0,
    );
  const btn = (name) => page.getByRole("button", { name, exact: true });
  assert(await btn("Randomize").isDisabled());
  await page.locator("summary").click();
  await addCsv([8000, 6000, 4000, 2000]);
  const before = await state();
  assert.equal(before.people.length, 20000);
  assert(pairs(before.people) > 19000);
  await page
    .getByRole("searchbox", { name: "Search entries" })
    .fill("Participant 0");
  const start = performance.now();
  await btn("Randomize").click();
  await page
    .getByText("Randomized 20000 entries · no adjacent names", { exact: true })
    .waitFor();
  const ms = Math.round(performance.now() - start);
  const after = await state();
  assert.equal(pairs(after.people), 0);
  assert.deepEqual(
    after.people.toSorted((a, b) => a.id.localeCompare(b.id)),
    before.people.toSorted((a, b) => a.id.localeCompare(b.id)),
  );
  assert.deepEqual(after.prizes, before.prizes);
  assert.deepEqual(after.history, before.history);
  await page.reload();
  await page.getByText("20000 matching entries", { exact: true }).waitFor();
  assert.deepEqual(await state(), after);
  for (const width of [1440, 768, 375, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "overflow " + width,
    );
  }
  // Remove other participants in the disposable roster; all 2,000 remaining
  // tickets have the same name, so every circular pair must be reported.
  await page
    .getByRole("searchbox", { name: "Search entries" })
    .fill("Participant 0");
  await page
    .getByRole("checkbox", { name: "Select all matching removable entries" })
    .check();
  page.once("dialog", (d) => d.accept());
  await btn("Delete selected").click();
  await page.getByText("8000 removed", { exact: true }).waitFor();
  for (const name of ["Participant 1", "Participant 2"]) {
    await page.getByRole("searchbox", { name: "Search entries" }).fill(name);
    await page
      .getByRole("checkbox", { name: "Select all matching removable entries" })
      .check();
    page.once("dialog", (d) => d.accept());
    await btn("Delete selected").click();
    await page
      .getByText(name.endsWith("1") ? "6000 removed" : "4000 removed", {
        exact: true,
      })
      .waitFor();
  }
  await page.getByRole("searchbox", { name: "Search entries" }).fill("");
  await btn("Randomize").click();
  await page
    .getByText(
      "Randomized 2000 entries · 2000 unavoidable adjacent name pairs",
      { exact: true },
    )
    .waitFor();
  assert.equal(pairs((await state()).people), 2000);
  console.log(
    "RAFFLE_RANDOMIZE_BROWSER_PASS",
    JSON.stringify({
      entries: 20000,
      adjacent: 0,
      unavoidable: 2000,
      shuffleMs: ms,
      allFilters: true,
      reloaded: true,
      viewports: 4,
      identities: true,
    }),
  );
} finally {
  await browser.close();
}
