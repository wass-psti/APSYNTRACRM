import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { renderTimeTrackerOvertime } from "../frontend/time-tracker-overtime.js";

const styles = readFileSync("frontend/apsyntra-styles.bundle.css", "utf8");
const overtime = renderTimeTrackerOvertime({
  access: { bootstrapApprover: false, otContractActive: true, durationOtContractActive: true },
  modalOpen: true,
  now: new Date("2026-11-02T08:00:00Z"),
});
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
});
try {
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
    <div id="app"><main class="aps-board-shell"><div class="tt-native">${overtime}</div></main></div>`);
  await page.addStyleTag({ content: styles });
  const actions = page.getByRole("dialog", { name: "File Overtime" }).locator(".tt-ot-modal-footer button");
  for (const width of [320, 390, 834, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate((theme) => document.documentElement.dataset.apsMondayTheme = theme, theme);
      const controls = await actions.evaluateAll((buttons) => buttons.map((button) => {
        const { height, left, right } = button.getBoundingClientRect();
        const { fontSize, fontWeight, paddingInline } = getComputedStyle(button);
        return { height, left, right, fontSize, fontWeight, paddingInline, disabled: button.disabled };
      }));
      assert.equal(controls.length, 2);
      for (const action of controls) {
        assert.ok(action.left >= 0 && action.right <= width + 1);
        assert.deepEqual([action.height, action.fontSize, action.fontWeight, action.paddingInline, action.disabled], [44, "13px", "650", "14px", false]);
      }
    }
  }
  console.log("PASS: 8 TimeTracker overtime filing button layouts");
} finally {
  await browser.close();
}
