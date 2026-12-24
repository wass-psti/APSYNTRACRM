import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { landing } from "../src/geometry.ts";

const browser = await chromium.launch({
  executablePath:
    process.env.CHROME || "/Applications/Chromium.app/Contents/MacOS/Chromium",
});
const url = process.env.URL || "http://127.0.0.1:4327/";
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  context.setDefaultTimeout(16000);
  const errors = [];
  async function open(query) {
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url + query);
    await page.waitForSelector("canvas");
    return page;
  }
  const control = await open("?mode=Live");
  const stage = await open("?mode=Live&stage");
  const rehearsal = await open("?mode=Rehearsal");
  const button = (p, name) => p.getByRole("button", { name, exact: true });
  const click = (p, name) => button(p, name).click();
  const readRound = (p, mode = "Live") =>
    p.evaluate(
      (mode) =>
        new Promise((resolve) => {
          const request = indexedDB.open("PaseoGrandRaffle");
          request.onsuccess = () => {
            const get = request.result
              .transaction("rounds")
              .objectStore("rounds")
              .get(mode);
            get.onsuccess = () => resolve(get.result);
          };
        }),
      mode,
    );
  for (const name of ["Recipient Alpha", "Recipient Beta", "Random Entrant"]) {
    await control.getByPlaceholder("Full name").fill(name);
    await click(control, "Add");
  }
  await control.getByText("3 matching entries", { exact: true }).waitFor();
  const initial = await readRound(control);
  assert.equal(initial.people.length, 3);
  assert.equal(await button(stage, "Award configuration").count(), 0);
  const roundSummary =
    /(?:Live|Rehearsal) · Round \d+ · (?:One win per entrant|Repeats allowed)/;
  assert.equal(await control.getByText(roundSummary).count(), 0);
  assert.equal(await rehearsal.getByText(roundSummary).count(), 0);
  const config = () => click(control, "Award configuration");
  const select = (prize) => control.getByLabel("Recipient for " + prize);
  await config();
  assert.equal(await control.getByRole("dialog").locator("select").count(), 3);
  for (const width of [320, 390, 768, 1440]) {
    await control.setViewportSize({ width, height: 800 });
    const fits = await control.getByRole("dialog").evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return (
        rect.left >= 0 &&
        rect.right <= innerWidth &&
        rect.bottom <= innerHeight &&
        el.scrollWidth <= el.clientWidth + 1
      );
    });
    assert(fits, "Configuration modal overflow " + width);
  }
  await select("Third Prize").selectOption(initial.people[0].id);
  await select("Second Prize").selectOption(initial.people[0].id);
  await click(control, "Save configuration");
  await control
    .getByRole("dialog")
    .getByRole("alert")
    .getByText(/One win per entrant/)
    .waitFor();
  assert.deepEqual(await readRound(control), initial);
  await select("Second Prize").selectOption(initial.people[1].id);
  await click(control, "Save configuration");
  await control.getByRole("dialog").waitFor({ state: "detached" });
  await stage.getByText("Pre-assigned award").waitFor();
  assert.equal(await stage.locator("strong").count(), 0);
  assert.equal(
    await stage.getByRole("heading", { name: "Award Reveal" }).count(),
    1,
  );
  assert.equal(
    await rehearsal.getByRole("heading", { name: "Grand Raffle" }).count(),
    1,
  );
  assert.equal(
    (await readRound(rehearsal, "Rehearsal"))?.prizes?.some(
      (p) => p.recipientId,
    ) ?? false,
    false,
  );
  await control.reload();
  await stage.reload();
  await stage.getByText("Pre-assigned award").waitFor();
  await config();
  assert.equal(await select("Third Prize").inputValue(), initial.people[0].id);
  assert.equal(await select("Second Prize").inputValue(), initial.people[1].id);
  await click(control, "Close");
  await click(control, "Reveal Third Prize");
  await click(control, "Confirm draw");
  await stage.getByText("Revealing the recipient…").waitFor();
  assert.equal(await stage.locator("strong").count(), 0);
  const saved = await readRound(control);
  assert.equal(saved.history[0].method, "designated");
  assert.equal(saved.history[0].winner.id, initial.people[0].id);
  assert.equal(saved.history[0].pool.length, 3);
  const transform = () =>
    stage.locator("canvas").evaluate((el) => getComputedStyle(el).transform);
  const startTransform = await transform();
  await stage.waitForTimeout(500);
  const midTransform = await transform();
  assert.notEqual(startTransform, midTransform);
  await stage.reload();
  await stage.getByText("Revealing the recipient…").waitFor();
  assert.equal(await stage.locator("strong").count(), 0);
  await stage.locator("strong").waitFor();
  assert.equal(await stage.locator("strong").textContent(), "Recipient Alpha");
  assert.equal(await stage.getByText("Pre-assigned award").count(), 1);
  const draw = saved.history[0];
  const target = landing(
    draw.pool.findIndex((p) => p.id === draw.winner.id),
    draw.pool.length,
  );
  const landed = await stage.locator("canvas").evaluate((el) => {
    const m = new DOMMatrix(getComputedStyle(el).transform);
    return (Math.atan2(m.b, m.a) * 180) / Math.PI;
  });
  const wrapped = (x) => ((x % 360) + 360) % 360;
  assert(Math.abs(wrapped(landed) - wrapped(target)) < 0.01);
  await button(control, "Reveal Second Prize").waitFor();
  assert(await button(control, "Reveal Second Prize").isEnabled());
  assert.equal(await button(control, "Show Second Prize on stage").count(), 0);
  await click(control, "Reveal Second Prize");
  await stage.getByText("Second Prize", { exact: true }).waitFor();
  assert.equal(await stage.locator("strong").count(), 0);
  await stage.getByText("Pre-assigned award").waitFor();
  assert.equal((await readRound(control)).history.length, 1);
  await click(control, "Confirm draw");
  await stage.getByText("Revealing the recipient…").waitFor();
  await stage.locator("strong").waitFor();
  assert.equal(await stage.locator("strong").textContent(), "Recipient Beta");
  await click(control, "Show First Prize on stage");
  await stage.getByRole("heading", { name: "Grand Raffle" }).waitFor();
  assert.equal(await stage.getByText("Pre-assigned award").count(), 0);
  await click(control, "Draw First Prize");
  await click(control, "Confirm draw");
  await stage.getByText("Drawing the winner…").waitFor();
  await stage.locator("strong").waitFor();
  assert.equal(await stage.locator("strong").textContent(), "Random Entrant");
  const completed = await readRound(control);
  assert.deepEqual(
    completed.history.map((d) => d.method),
    ["designated", "designated", "random"],
  );
  assert.equal(new Set(completed.history.map((d) => d.winner.id)).size, 3);
  await click(control, "History");
  const pending = control.waitForEvent("download");
  await click(control, "Export results");
  const csv = await readFile(await (await pending).path(), "utf8");
  assert.equal(csv.match(/Designated award/g).length, 2);
  assert.equal(csv.match(/Random draw/g).length, 1);
  await config();
  assert.equal(await control.getByRole("dialog").locator("select").count(), 0);
  assert(await button(control, "Save configuration").isDisabled());
  await click(control, "Close");
  assert.deepEqual(errors, []);
  console.log(
    "AWARD_REVEAL_BROWSER_PASS: four viewport layouts, distinct modes, duplicate denial, persistence, pre/during/post disclosure, hidden recipient until stop, smooth movement, exact landing, three unique wins, accurate CSV, completed lock",
  );
} finally {
  await browser.close();
}
