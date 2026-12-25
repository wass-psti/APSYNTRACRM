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
  async function open(query) {
    const page = await context.newPage();
    await page.goto(url + query);
    await page.waitForSelector("canvas");
    return page;
  }
  const p = await open("?mode=Rehearsal");
  const other = await open("?mode=Live");
  const state = (page) =>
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
              .get(
                new URLSearchParams(location.search).get("mode") || "Rehearsal",
              );
            get.onsuccess = () => {
              resolve(get.result);
              db.close();
            };
            get.onerror = () => reject(get.error);
          };
        }),
    );
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const expectText = (text) => p.getByText(text, { exact: true }).waitFor();
  const search = p.getByRole("searchbox", { name: "Search entries" });
  const selectAll = p.getByRole("checkbox", {
    name: "Select all matching removable entries",
  });
  const deleteSelected = btn("Delete selected");
  await p.bringToFront();
  await p.locator("summary").click();
  const csv = [
    "Name,Ticket,Excluded",
    ...Array.from({ length: 10000 }, (_, i) => "CSV " + i + ",T" + i + ",no"),
  ].join("\n");
  const startCsv = performance.now();
  await p.locator("#file").setInputFiles({
    name: "large.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await expectText("10000 added · 0 skipped");
  const csvMs = Math.round(performance.now() - startCsv);
  const names = Array.from({ length: 10000 }, (_, i) => "Paste " + i).join(
    "\n",
  );
  const pasteBox = p.getByPlaceholder("One name per line");
  await pasteBox.waitFor({ state: "visible" });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await p.bringToFront();
  await pasteBox.click();
  await p.evaluate((text) => navigator.clipboard.writeText(text), names);
  await p.keyboard.press("Control+V");
  await p.waitForFunction(
    (length) => document.querySelector("textarea")?.value.length === length,
    names.length,
  );

  const startPaste = performance.now();
  await btn("Add names").click();
  await expectText("10000 added · 0 skipped");
  const pasteMs = Math.round(performance.now() - startPaste);
  await expectText("20000 matching entries");
  assert.equal(await p.locator(".roster-entry").count(), 50);
  assert.equal((await state(p)).people.length, 20000);
  assert.equal(new Set((await state(p)).people.map((x) => x.id)).size, 20000);
  assert.equal(await state(other), undefined);
  await p.locator("#file").setInputFiles({
    name: "large.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await expectText("0 added · 10000 skipped");
  await p.reload();
  await expectText("20000 matching entries");
  await search.fill("Paste");
  await expectText("10000 matching entries");
  await selectAll.check();
  await expectText("10000 selected");
  await btn("Next").click();
  assert.equal(await p.locator(".roster-entry").count(), 50);
  await expectText("Page 2 of 200");
  assert.equal(await p.locator(".roster-entry > input:checked").count(), 50);
  p.once("dialog", (dialog) => dialog.dismiss());
  await deleteSelected.click();
  assert.equal((await state(p)).people.length, 20000);
  p.once("dialog", (dialog) => dialog.accept());
  await deleteSelected.click();
  await expectText("10000 removed");
  await search.fill("");
  await expectText("10000 matching entries");
  // Select one entry on each page without expanding the rendered roster.
  await p
    .getByRole("checkbox", { name: "Select CSV 0 · T0", exact: true })
    .check();
  await btn("Next").click();
  await p
    .getByRole("checkbox", { name: "Select CSV 50 · T50", exact: true })
    .check();
  await expectText("2 selected");
  p.once("dialog", (dialog) => dialog.accept());
  await deleteSelected.click();
  await expectText("2 removed");
  await expectText("9998 matching entries");
  for (const width of [1440, 768, 375, 320]) {
    await p.setViewportSize({ width, height: 900 });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "overflow " + width,
    );
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  await btn("Draw Third Prize").click();
  await btn("Confirm draw").click();
  await p.locator("strong").waitFor();
  const before = await state(p);
  assert.equal(before.history[0].pool.length, 9998);
  const winner = before.history[0].winner;
  await search.fill(winner.name + " · " + winner.ticket);
  await expectText("1 matching entries");
  assert(
    await p
      .getByRole("checkbox", {
        name: "Select " + winner.name + " · " + winner.ticket,
        exact: true,
      })
      .isDisabled(),
  );
  await search.fill("");
  await selectAll.check();
  await expectText("9997 selected");
  p.once("dialog", (dialog) => dialog.accept());
  await deleteSelected.click();
  await expectText("9997 removed");
  await p.reload();
  await expectText("1 matching entries");
  const after = await state(p);
  assert.deepEqual(after.people, [winner]);
  assert.deepEqual(after.history, before.history);
  assert.deepEqual(after.prizes, before.prizes);
  assert.equal(await state(other), undefined);
  await p.locator("summary").click();
  await p
    .getByRole("checkbox", { name: "Keep repeated names as separate tickets" })
    .check();
  await p
    .getByPlaceholder("One name per line")
    .fill("Same entrant\nSame entrant\nSame entrant");
  await btn("Add names").click();
  await expectText("3 added · 0 skipped");
  const repeated = (await state(p)).people.filter(
    (person) => person.name === "Same entrant",
  );
  assert.deepEqual(
    repeated.map((person) => person.ticket),
    ["", "Entry 2", "Entry 3"],
  );
  console.log(
    "RAFFLE_BULK_BROWSER_PASS",
    JSON.stringify({
      csv: 10000,
      paste: 10000,
      total: 20000,
      csvMs,
      pasteMs,
      pages: 50,
      duplicates: 10000,
      cancel: true,
      crossPage: true,
      mobile: true,
      winnerPreserved: true,
      historyPreserved: true,
      modeIsolated: true,
    }),
  );
} finally {
  await browser.close();
}
