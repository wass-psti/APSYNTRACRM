import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";

const server = await createServer({ logLevel: "error", server: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  await server.listen();
  const url = "http://127.0.0.1:" + server.httpServer.address().port +
    "/frontend/tests/fixtures/tradelink-payment-bank.html";
  browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"],
    ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}) });
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const failures = [];
    page.on("pageerror", error => failures.push(error.message));
    await page.goto(url);
    const choices = page.getByLabel("Select Bank Account");
    const add = page.getByRole("button", { name: "Add Bank Account" });
    await add.waitFor();
    async function createBank(label, number) {
      await add.click();
      const panel = page.getByRole("group", { name: "Add PHP bank account" });
      await panel.getByLabel("Bank", { exact: true }).fill(label);
      await panel.getByLabel("Account Name").fill("Fixture Holder");
      await panel.getByLabel("Account Number").fill(number);
      await panel.getByLabel("Account Type").fill("Savings");
      await panel.getByLabel("Branch Code").fill("QA");
      const swift = panel.getByLabel("SWIFT Code");
      await swift.fill("BAD");
      await panel.getByRole("button", { name: "Save Bank Account" }).click();
      await page.getByText("Enter an 8- or 11-character SWIFT code.").waitFor();
      await swift.fill("TESTPH00");
      // Unsaved settings fields must not be submitted as invoice data.
      assert.deepEqual(await page.locator("form").evaluate(form => [...new FormData(form).keys()]),
        ["documentType", "vendorId", "currency", "paymentBankAccountId"]);
      await panel.getByRole("button", { name: "Save Bank Account" }).click();
      await page.getByText("Bank account saved.", { exact: false }).waitFor();
    }
    await createBank("Fixture Bank", "TEST-9000");
    await createBank("Second Bank", "TEST-9001");
    assert.equal(await choices.locator("option").count(), 3);
    assert.ok(!(await choices.innerText()).includes("TEST-9001"));
    await choices.selectOption("2");
    const hiddenId = page.locator('[name="paymentBankAccountId"]');
    assert.equal(await hiddenId.inputValue(), "2");
    await page.getByLabel("Currency").selectOption("USD");
    await page.getByText("No accounts are configured for this issuer and currency.").waitFor();
    assert.equal(await hiddenId.inputValue(), "");
    await page.getByLabel("Currency").selectOption("PHP");
    await choices.locator('option[value="2"]').waitFor({ state: "attached" });
    await choices.selectOption("1");
    await page.getByLabel("Company").selectOption("another-issuer");
    await page.getByText("No accounts are configured for this issuer and currency.").waitFor();
    assert.equal(await hiddenId.inputValue(), "");
    await page.getByLabel("Company").selectOption("watchdog-sales");
    await choices.locator('option[value="2"]').waitFor({ state: "attached" });
    await choices.selectOption("2");
    await page.getByRole("button", { name: "Retire Selected Account" }).click();
    await page.getByRole("button", { name: "Confirm Retirement" }).click();
    await page.getByText("Account retired for new invoices.", { exact: false }).waitFor();
    assert.equal(await choices.locator("option").count(), 2);
    assert.equal(await hiddenId.inputValue(), "");
    assert.deepEqual(failures, []);
    await page.goto(url + "?reader");
    await choices.waitFor();
    await page.getByText("No accounts are configured for this issuer and currency.").waitFor();
    assert.equal(await add.count(), 0);
    assert.deepEqual(failures, []);
    await page.goto(url + "?saved");
    await choices.locator('option[value="1"]').waitFor({ state: "attached" });
    assert.equal(await choices.inputValue(), "1");
    await page.getByRole("button", { name: "Retire Selected Account" }).click();
    await page.getByRole("button", { name: "Confirm Retirement" }).click();
    await page.getByText("This invoice keeps its saved payment details", { exact: false }).waitFor();
    await page.getByLabel("Remarks").fill("Unrelated change");
    assert.equal(await page.locator("form").evaluate(form => new FormData(form).get("paymentBankAccountId")), "1");
    assert.equal(await choices.locator('option[value="1"]').textContent(), "Previously selected account");
    await choices.selectOption("");
    assert.equal(await hiddenId.inputValue(), "");
    assert.equal(await choices.locator('option[value="1"]').count(), 0);
    assert.deepEqual(failures, []);
    await page.close();
  }
  console.log("PASS: Electronic SI desktop/mobile multi-account configuration, masked dropdown, company/currency changes, retirement, and read-only controls.");
} finally {
  await browser?.close();
  await server.close();
}
