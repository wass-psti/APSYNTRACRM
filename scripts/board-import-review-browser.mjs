import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { chromium } from "playwright";
import { createServer } from "vite";
import { reviewFormulaImport } from "../frontend/board/import/import-formula-review.js";
import { reviewAuthorSuppliedDoc } from "../frontend/board/import/spreadsheet-doc-review.ts";

const require = createRequire(import.meta.url);
const path = "/scripts/fixtures/board-import-review-browser/index.html";
const server = await createServer({
  configFile: false,
  server: { host: "127.0.0.1", port: 0, strictPort: true },
  optimizeDeps: { include: ["react", "react-dom/client", "lucide-react"] },
});
let browser;
try {
  await server.listen();
  const local = server.resolvedUrls.local[0];
  const origin = new URL(local).origin;
  browser = await chromium.launch({ headless: true });
  const results = [];
  for (const width of [1440, 390]) {
    for (const theme of ["light", "dark"]) {
      const mobile = width === 390;
      const context = await browser.newContext({
        viewport: { width, height: mobile ? 844 : 900 },
        isMobile: mobile,
        hasTouch: mobile,
        colorScheme: theme,
      });
      const blocked = [],
        errors = [];
      await context.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (
          url.origin === origin &&
          ["GET", "HEAD"].includes(route.request().method())
        )
          return route.continue();
        blocked.push(url.origin + url.pathname);
        return route.abort();
      });
      const page = await context.newPage();
      page.on("pageerror", (error) => errors.push(error.message));
      const tap = (locator) => (mobile ? locator.tap() : locator.click());
      const type = async (locator, value) => {
        await tap(locator);
        await locator.press("ControlOrMeta+a");
        await locator.press("Backspace");
        await locator.pressSequentially(value);
        assert.equal(await locator.inputValue(), value);
      };
      const output = async (name) =>
        JSON.parse(await page.getByTestId(name).textContent());
      const visible = async (locator) => {
        await locator.waitFor({ state: "visible" });
        assert.ok(await locator.isVisible());
      };
      const assertGeometry = async () => {
        const geometry = await page.evaluate(() => {
          const dialog = document.querySelector(".aps-import-dialog");
          const body = dialog.querySelector(".aps-import-body");
          const rect = dialog.getBoundingClientRect();
          return {
            viewport: innerWidth,
            page: document.documentElement.scrollWidth,
            dialogWidth: rect.width,
            dialogLeft: rect.left,
            dialogRight: rect.right,
            bodyClient: body.clientWidth,
            bodyScroll: body.scrollWidth,
            controls: [...body.querySelectorAll("button,select,input,textarea")]
              .filter((x) => x.getClientRects().length)
              .map((x) => {
                const r = x.getBoundingClientRect();
                return {
                  label:
                    x.textContent || x.getAttribute("placeholder") || x.tagName,
                  left: r.left,
                  right: r.right,
                  width: r.width,
                };
              }),
          };
        });
        assert.ok(
          geometry.page <= geometry.viewport + 1,
          JSON.stringify(geometry),
        );
        assert.ok(
          geometry.dialogLeft >= -1 &&
            geometry.dialogRight <= geometry.viewport + 1,
          JSON.stringify(geometry),
        );
        assert.ok(
          geometry.bodyScroll <= geometry.bodyClient + 1,
          JSON.stringify(geometry),
        );
        for (const control of geometry.controls)
          assert.ok(
            control.width > 0 &&
              control.left >= geometry.dialogLeft - 1 &&
              control.right <= geometry.dialogRight + 1,
            JSON.stringify(control),
          );
      };
      try {
        await page.goto(origin + path + "?theme=" + theme);
        const dialog = page.getByRole("dialog", {
          name: "Local import review fixture",
        });
        await visible(dialog);
        assert.equal(
          await page.locator("html").getAttribute("data-aps-monday-theme"),
          theme,
        );
        const formula = page.getByRole("region", {
          name: "Formula authoring and review",
        });
        const setup = formula.getByLabel("Formula setup for Result");
        // Native selects are controlled browser inputs. Buttons use real
        // mouse/touch and expression/title/source use keyboard input.
        await setup.selectOption("configure");
        const expression = formula.getByLabel("Formula for Result");
        await type(expression, "MULTIPLY(");
        await tap(formula.getByRole("button", { name: "Price", exact: true }));
        assert.equal(await expression.inputValue(), "MULTIPLY({Price}");
        await expression.pressSequentially(", ");
        await tap(
          formula.getByRole("button", { name: "Quantity", exact: true }),
        );
        await expression.pressSequentially(")");
        const recipe = "MULTIPLY({Price}, {Quantity})";
        assert.equal(await expression.inputValue(), recipe);
        await assertGeometry();
        await tap(
          formula.getByRole("button", { name: "Review Formula setup" }),
        );
        await visible(
          formula.getByText("Formula recipes reviewed.", { exact: false }),
        );
        assert.equal(
          await formula
            .locator("dd")
            .allTextContents()
            .then((x) => JSON.stringify(x)),
          JSON.stringify(["42", "20"]),
        );
        assert.deepEqual(
          await output("formula-plan"),
          reviewFormulaImport({
            headers: ["Item", "Price", "Quantity", "Result"],
            types: ["item", "number", "number", "formula"],
            authoring: [
              { sourceIndex: 3, action: "configure", expression: recipe },
            ],
          }),
        );
        await type(expression, "SUM({Price}, {Quantity})");
        assert.equal(await formula.locator("dd").count(), 0);
        assert.equal(await output("formula-plan"), null);
        await tap(
          formula.getByRole("button", { name: "Review Formula setup" }),
        );
        await visible(
          formula.getByText("Formula recipes reviewed.", { exact: false }),
        );
        assert.deepEqual(await formula.locator("dd").allTextContents(), [
          "13",
          "9",
        ]);

        const doc = page.getByRole("group", { name: "Doc: Report · row 3" });
        const format = doc.getByLabel("Doc source for Report · row 3");
        await format.selectOption("literal");
        await type(doc.getByLabel("Document title"), "Reviewed report");
        const source = doc.getByLabel("Document text", { exact: true });
        await type(source, "First line");
        await source.press("Enter");
        await source.press("Enter");
        await source.pressSequentially("Second line");
        const literal = "First line\n\nSecond line";
        assert.equal(await source.inputValue(), literal);
        await tap(doc.getByRole("button", { name: "Review Doc source" }));
        await visible(
          doc.getByText("Review complete. Nothing has been saved."),
        );
        assert.equal(await doc.locator("pre").textContent(), literal);
        assert.deepEqual(
          (await output("doc-review")).result,
          reviewAuthorSuppliedDoc({
            mode: "literal",
            title: "Reviewed report",
            source: literal,
          }),
        );
        await assertGeometry();
        await source.press("End");
        await source.pressSequentially(" updated");
        assert.equal(await doc.locator("pre").count(), 0);
        assert.equal(await output("doc-review"), null);

        await format.selectOption("native-json");
        const jsonSource = doc.getByLabel("Native document JSON", {
          exact: true,
        });
        const native = JSON.stringify({
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [
                { type: "text", text: "Exact bold", marks: [{ type: "bold" }] },
              ],
            },
          ],
        });
        await type(jsonSource, native);
        await tap(doc.getByRole("button", { name: "Review Doc source" }));
        await visible(
          doc.getByText("Review complete. Nothing has been saved."),
        );
        assert.deepEqual(
          (await output("doc-review")).result,
          reviewAuthorSuppliedDoc({
            mode: "native-json",
            title: "Reviewed report",
            source: native,
          }),
        );
        assert.equal(await doc.locator("pre").textContent(), "Exact bold");
        assert.equal(await doc.locator("pre strong").count(), 0);
        await assertGeometry();
        await tap(
          page.getByRole("button", { name: "Next source cell (fixture)" }),
        );
        assert.equal(await doc.locator("pre").count(), 0);
        await format.selectOption("skip");
        await tap(doc.getByRole("button", { name: "Review Doc source" }));
        await visible(doc.getByText("Reviewed: this Doc cell is skipped."));
        assert.deepEqual((await output("doc-review")).result, {
          kind: "none",
          reason: "skip",
        });

        // Verify normal keyboard focus and accessible names with the existing
        // axe-core installation, without claiming a full WCAG certification.
        await setup.focus();
        assert.equal(
          await setup.evaluate((node) => document.activeElement === node),
          true,
        );
        await page.keyboard.press("Tab");
        assert.equal(
          await expression.evaluate((node) => document.activeElement === node),
          true,
        );
        await page.addScriptTag({
          path: require.resolve("axe-core/axe.min.js"),
        });
        const axe = await page.evaluate(
          async () =>
            await window.axe.run(document.querySelector(".aps-import-dialog"), {
              runOnly: {
                type: "rule",
                values: [
                  "label",
                  "button-name",
                  "select-name",
                  "aria-valid-attr-value",
                  "aria-allowed-attr",
                ],
              },
            }),
        );
        assert.deepEqual(
          axe.violations.map((v) => ({
            id: v.id,
            targets: v.nodes.map((n) => n.target),
          })),
          [],
        );
        await assertGeometry();
        assert.deepEqual(blocked, []);
        assert.deepEqual(errors, []);
        results.push({
          width,
          theme,
          formulaValues: [42, 20, 13, 9],
          nativeDoc: true,
          staleReview: true,
          a11yRules: 5,
          overflow: false,
          networkOutsideFixture: 0,
        });
      } finally {
        await context.close();
      }
    }
  }
  console.log(
    "Mounted Formula/Doc browser acceptance: " + JSON.stringify(results),
  );
  assert.equal(results.length, 4);
} finally {
  await browser?.close();
  await server.close();
}
