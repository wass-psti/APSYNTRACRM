import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = new URL(process.env.URL || "http://127.0.0.1:8828/");
assert.ok(["127.0.0.1", "localhost"].includes(base.hostname));
const browser = await chromium.launch({
  ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
});
try {
  const page = await browser.newPage({ acceptDownloads: true });
  await page.goto(base.href);
  const actions = [
    page.getByRole("searchbox", { name: "Search entries" }),
    page.getByRole("combobox", { name: "Filter entries" }),
    page.getByRole("button", { name: "Export roster" }),
  ];
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await actions[2].waitFor();
    const boxes = await Promise.all(actions.map((item) => item.boundingBox()));
    const height = width > 680 ? 42 : 44;
    for (const box of boxes) {
      assert.equal(box.height, height);
      assert.ok(box.x >= 0 && box.x + box.width <= width + 1);
    }
    assert.equal(boxes[2].width, height);
    if (width > 320) assert.ok(boxes.every((box) => Math.abs(box.y - boxes[2].y) <= 1));
  }
  const download = page.waitForEvent("download");
  await actions[2].click();
  assert.match((await download).suggestedFilename(), /roster.*\.csv/i);
  console.log("PASS: three roster layouts; CSV download unchanged");
} finally {
  await browser.close();
}
