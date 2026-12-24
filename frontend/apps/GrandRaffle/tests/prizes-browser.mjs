import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath:
    process.env.CHROME || "/Applications/Chromium.app/Contents/MacOS/Chromium",
});
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  await page.clock.install();
  await page.goto(process.env.URL || "http://127.0.0.1:4327/");
  await page.waitForSelector("canvas");

  const button = (name) => page.getByRole("button", { name, exact: true });
  assert.equal(await button("Award configuration").count(), 0);
  assert.equal(await page.getByRole("button", { name: /^Reveal / }).count(), 0);
  const add = async (name) => {
    await page.getByPlaceholder("Full name").fill(name);
    await button("Add").click();
  };
  await add("Test Entrant One");
  await add("Test Entrant Two");
  await add("Test Entrant Three");

  await button("Prizes").click();
  assert.equal(await page.getByText("3 configured prizes").count(), 1);
  await button("Add Prize").click();
  await button("Add Prize").click();
  await page.getByText("5 configured prizes").waitFor();

  await page.getByLabel("Prize name 4").fill("Fourth Prize");
  await page.getByLabel("Prize description 4").fill("Fourth prize description");
  await page.getByRole("button", { name: "Save Prize" }).nth(3).click();
  await page.getByText("Prize saved").waitFor();

  await button("Move Fourth Prize up").click();
  const beforeRemoval = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const request = indexedDB.open("PaseoGrandRaffle");
        request.onsuccess = () => {
          const get = request.result
            .transaction("rounds")
            .objectStore("rounds")
            .get("Rehearsal");
          get.onsuccess = () =>
            resolve(get.result.prizes.map((prize) => prize.title));
        };
      }),
  );
  assert.deepEqual(beforeRemoval, [
    "Third Prize",
    "Second Prize",
    "Fourth Prize",
    "First Prize",
    "Prize 5",
  ]);

  page.once("dialog", (dialog) => dialog.accept());
  await button("Remove Prize 5").click();
  await page.getByText("4 configured prizes").waitFor();
  const configured = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const request = indexedDB.open("PaseoGrandRaffle");
        request.onsuccess = () => {
          const get = request.result
            .transaction("rounds")
            .objectStore("rounds")
            .get("Rehearsal");
          get.onsuccess = () =>
            resolve(get.result.prizes.map((prize) => prize.title));
        };
      }),
  );
  assert.deepEqual(configured, [
    "Third Prize",
    "Second Prize",
    "Fourth Prize",
    "First Prize",
  ]);

  await button("Participants").click();
  await button("Draw Third Prize").click();
  await button("Confirm draw").click();
  await page.getByText("Drawing the winner…").waitFor();
  await page.clock.fastForward(9000);
  await page.locator("strong").waitFor();
  await button("Prizes").click();
  assert.equal(
    await page
      .getByText("Prize setup and draw order are locked after the first draw.")
      .count(),
    1,
  );
  assert.equal(await button("Add Prize").isDisabled(), true);
  await button("History").click();
  await page.getByText("#1 · Third Prize").waitFor();
  const persisted = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const request = indexedDB.open("PaseoGrandRaffle");
        request.onsuccess = () => {
          const get = request.result
            .transaction("rounds")
            .objectStore("rounds")
            .get("Rehearsal");
          get.onsuccess = () => resolve(get.result);
        };
      }),
  );
  assert.equal(persisted.prizes.length, 4);
  assert.equal(persisted.history.length, 1);
  assert.equal(persisted.history[0].prize.title, "Third Prize");

  await page.reload();
  await page.waitForSelector("canvas");
  await button("History").click();
  await page.getByText("#1 · Third Prize").waitFor();
  const afterReload = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const request = indexedDB.open("PaseoGrandRaffle");
        request.onsuccess = () => {
          const get = request.result
            .transaction("rounds")
            .objectStore("rounds")
            .get("Rehearsal");
          get.onsuccess = () => resolve(get.result);
        };
      }),
  );
  assert.deepEqual(afterReload.prizes, persisted.prizes);
  assert.deepEqual(afterReload.history, persisted.history);
  console.log(
    "PASS configurable prize add/edit/reorder/remove, draw lock, history snapshot, and IndexedDB reload persistence",
  );
} finally {
  await browser.close();
}
