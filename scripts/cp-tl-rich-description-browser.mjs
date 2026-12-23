import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";

// Quotation item descriptions in the real React host, under the production
// rule that blocks inline style attributes. Synthetic data only.
const shots = process.env.TRADELINK_RICH_SCREENSHOTS;
const server = await createServer({ logLevel: "error", server: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  await server.listen();
  const url = "http://127.0.0.1:" + server.httpServer.address().port + "/frontend/tests/fixtures/tradelink-document-editor-layout.html";
  browser = await chromium.launch({
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
    ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (/Content Security Policy|Maximum update|unique "key"/.test(message.text())) errors.push(message.text());
  });
  await page.route(url, async route => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), "content-security-policy": "style-src-attr 'none'" } });
  });
  await page.goto(url);
  await page.waitForFunction(() => typeof window.renderDocumentEditorFixture === "function");
  const render = params => page.evaluate(value => window.renderDocumentEditorFixture(value), {
    theme: "light", module: "quotation", section: "drafts", manager: true, ...params });
  const snapshot = () => page.evaluate(async () => {
    const { snapshotTradeLinkDraftLineItems } = await import("/frontend/tradelink-draft-workspace.js");
    return snapshotTradeLinkDraftLineItems(document.querySelector("[data-tradelink-draft-form]"));
  });
  const long = "Supply, delivery and commissioning of the complete control panel in accordance with the approved drawings. ".repeat(3).trim();
  const lines = [
    { id: "line-1", kind: "item", description: "", quantity: "2", unitPrice: "148500" },
    { id: "line-2", kind: "item", description: "Legacy  text\n1. kept * literally", quantity: "1", unitPrice: "3200" },
    { id: "line-3", kind: "note", description: "Prices exclude civil works." },
  ];
  assert.equal(await render({ lines }), true);
  const item = page.locator("[data-tradelink-line-item]").first();
  const surface = item.locator(".tl-rich-surface");
  await surface.waitFor();
  assert.equal(await page.locator(".tl-rich-surface").count(), 3);

  // Mounting never rewrites what was saved.
  assert.deepEqual((await snapshot()).map(line => line.description), lines.map(line => line.description));

  // Figures share one strip; the description uses the full card width below it.
  const geometry = await item.evaluate(row => {
    const box = selector => row.querySelector(selector).getBoundingClientRect();
    const card = row.getBoundingClientRect(), text = box(".tl-rich-editor");
    return { qty: box('[name="lineQuantity"]'), price: box('[name="lineUnitPrice"]'), total: box("[data-tradelink-line-total]"),
      card, text, page: box(".tl-rich-page").height };
  });
  assert.ok(Math.abs(geometry.qty.top - geometry.price.top) < 2 && Math.abs(geometry.qty.bottom - geometry.total.bottom) < 3);
  assert.ok(geometry.qty.bottom < geometry.text.top);
  assert.ok(geometry.text.width > geometry.card.width * .95);
  assert.ok(geometry.page >= 190);

  // Write like a word processor.
  const tool = name => item.getByRole("button", { name, exact: true });
  await item.locator('[name="lineDescription"]').focus();
  assert.equal(await surface.evaluate(node => node === document.activeElement), true, "field focus reaches the editor");
  await tool("Heading").click();
  await page.keyboard.type("Main Control Panel, 400 A");
  await page.keyboard.press("Enter");
  await page.keyboard.type(long);
  await page.keyboard.press("Enter");
  await tool("Subheading").click();
  await page.keyboard.type("Technical specifications");
  await page.keyboard.press("Enter");
  await page.keyboard.type("- ");
  await page.keyboard.type("Rated voltage: ");
  await page.keyboard.press("Control+b");
  await page.keyboard.type("400 VAC, 3-phase, 60 Hz");
  await page.keyboard.press("Control+b");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Enclosure: IP54 powder-coated steel");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Color: RAL 7035");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await tool("Text color").click();
  if (shots) await item.screenshot({ path: shots + "/palette.png" });
  await tool("Red").click();
  await page.keyboard.type("Excluded: civil works and cable trays");
  await tool("Align center").click();
  let saved = (await snapshot())[0].description;
  assert.match(saved, /^\u2063## Main Control Panel, 400 A\n/);
  assert.match(saved, /\n### Technical specifications\n- Rated voltage: \*\*400 VAC, 3-phase, 60 Hz\*\*\n- Enclosure: IP54 powder-coated steel\n {2}- Color: RAL 7035\n\{center\}\{red\}Excluded: civil works and cable trays\{\/\}$/);
  assert.equal(await surface.locator('[data-tl-align="center"] [data-tl-color="red"]').count(), 1);
  assert.equal(await tool("Align center").getAttribute("aria-pressed"), "true");

  // Everything is visible without an inner scrollbar.
  assert.equal(await item.locator(".tl-rich-page").evaluate(node => node.scrollHeight <= node.clientHeight + 1), true);

  await tool("Undo").click();
  assert.doesNotMatch((await snapshot())[0].description, /\{center\}/);
  await tool("Redo").click();
  assert.equal((await snapshot())[0].description, saved);

  // While scrolling, the toolbar stays usable directly below the document bar.
  await item.locator(".tl-rich-toolbar").evaluate(node => { node.scrollIntoView({ block: "start" }); scrollBy(0, 40); });
  const stuck = await page.evaluate(() => [document.querySelector(".tl-reference-document-topcard").getBoundingClientRect().bottom,
    document.querySelector(".tl-rich-toolbar").getBoundingClientRect().top]);
  assert.ok(Math.abs(stuck[0] - stuck[1]) < 3, "sticky toolbar " + stuck);

  // Full page and back.
  await tool("Full page").click();
  const full = await item.locator(".tl-rich-editor").boundingBox();
  assert.deepEqual([full.width, full.height], [1440, 950]);
  assert.ok((await item.locator(".tl-rich-toolbar").boundingBox()).y < 2, "full-page toolbar sits at the top");
  if (shots) await page.screenshot({ path: shots + "/full-page.png" });
  await page.keyboard.press("Escape");
  assert.ok((await item.locator(".tl-rich-editor").boundingBox()).width < 1440);
  assert.equal((await snapshot())[0].description, saved);

  // Reorder and re-render keep formatting; values replaced from outside show up.
  const reordered = [lines[1], { ...lines[0], description: saved }, lines[2]];
  await render({ lines: reordered });
  assert.deepEqual((await snapshot()).map(line => line.description), reordered.map(line => line.description));
  assert.equal(await page.locator("[data-tradelink-line-item]").nth(1).locator(".tl-rich-surface h2").innerText(), "Main Control Panel, 400 A");
  await render({ lines: [{ ...lines[0], description: "Recovered text" }] });
  assert.equal(await surface.innerText(), "Recovered text");
  assert.equal((await snapshot())[0].description, "Recovered text");

  // Paste from Word and Excel; scripts and unsupported styling are dropped.
  const paste = html => surface.evaluate((node, value) => {
    const data = new DataTransfer();
    data.setData("text/html", value);
    node.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, html);
  await render({ lines: [{ ...lines[0], description: "" }] });
  await surface.click();
  await paste('<h1>Scope</h1><p class=MsoListParagraph style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">·<span>&nbsp;&nbsp;</span></span>First</p>' +
    '<p class=MsoListParagraph style="mso-list:l0 level2 lfo1"><span style="mso-list:Ignore">o</span>Nested</p>' +
    '<p style="font-size:40pt"><span style="color:#C00000"><b>Warning</b></span><img src=x onerror="window.pwned=1"><script>window.pwned=1</script></p>' +
    '<table><tr><td>Voltage</td><td>400 V</td></tr></table>');
  assert.equal((await snapshot())[0].description, "\u2063## Scope\n- First\n  - Nested\n**{red}Warning**{/}\nVoltage: 400 V");
  assert.equal(await page.evaluate(() => window.pwned), undefined);
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Delete");
  assert.equal((await snapshot())[0].description, "");
  await paste('<b style="font-weight:normal" id="docs-internal-guid-1"><p><span style="font-weight:700">Bold</span><span style="font-weight:400;font-style:italic"> slanted</span></p></b>');
  assert.equal((await snapshot())[0].description, "\u2063**Bold*** slanted*", "Google Docs");

  // The 20,000-character limit refuses extra text instead of corrupting it.
  await render({ lines: [{ ...lines[0], description: "D".repeat(20000) }] });
  await surface.click();
  await page.keyboard.type("X");
  assert.equal((await snapshot())[0].description.length, 20000);
  await item.getByText("That does not fit.", { exact: false }).waitFor();

  // An empty required description is reported next to the editor.
  await render({ lines: [{ ...lines[0], id: "line-4", description: "" }] });
  await surface.click();
  await page.locator('[name="customerName"]').first().focus();
  await item.getByText("Enter a description for this item.").waitFor();

  // Layout holds at every supported width and theme; other modules are untouched.
  for (const theme of ["light", "dark"]) for (const width of [1440, 1188, 860, 768, 700, 600, 390, 320]) {
    await page.setViewportSize({ width, height: 950 });
    await render({ theme, lines: reordered });
    const fit = await page.evaluate(() => ({ page: document.documentElement.scrollWidth,
      inside: [...document.querySelectorAll(".tl-rich-line-item")].every(row => row.scrollWidth <= row.clientWidth + 1) }));
    assert.ok(fit.page <= width + 1 && fit.inside, theme + "/" + width + " " + JSON.stringify(fit));
    // Either one strip, or number + actions above quantity + price. Never a mix.
    const tidy = await page.evaluate(() => [...document.querySelectorAll(".tl-rich-line-item:not(.tl-reference-note-row)")].every(row => {
      const middle = selector => { const box = row.querySelector(selector).getBoundingClientRect(); return (box.top + box.bottom) / 2; };
      const near = (a, b) => Math.abs(middle(a) - middle(b)) < 8;
      const actions = row.querySelector(".tl-ref-item-actions").getBoundingClientRect();
      return near(".tl-ref-item-index", ".tl-ref-item-actions") && near('[name="lineQuantity"]', '[name="lineUnitPrice"]') &&
        near(".tl-ref-item-index", ".tl-ref-item-delete") && row.getBoundingClientRect().right - actions.right < 24;
    }));
    assert.ok(tidy, theme + "/" + width + " item figures and actions stay aligned");
    if (shots) await page.locator("#tl-section-items").screenshot({ path: `${shots}/items-${theme}-${width}.png` });
  }
  // CP-TL-UI-COHERENCE-02: every module gets the formatting editor, and the
  // textarea stays the single submitted description field behind it.
  await page.setViewportSize({ width: 1440, height: 950 });
  for (const module of ["esi", "packing", "delivery", "po", "payment"]) {
    await render({ module });
    const expected = module === "payment" ? 0 : 1;
    assert.equal(await page.locator(".tl-rich-editor").count(), expected, module);
    assert.equal(await page.locator('textarea[name="lineDescription"]').count(), expected, module);
    if (!expected) continue;
    await page.locator(".tl-rich-editor").first().waitFor();
    // The figures strip sits above a description that spans the row.
    const geometry = await page.locator("[data-tradelink-line-item]").first().evaluate(row => {
      const description = row.querySelector(".tl-ref-item-description").getBoundingClientRect();
      const quantity = row.querySelector('[name="lineQuantity"]').getBoundingClientRect();
      const bounds = row.getBoundingClientRect();
      return { below: description.top >= quantity.bottom - 1, ratio: description.width / bounds.width,
        descriptionTop: description.top, quantityBottom: quantity.bottom, width: bounds.width };
    });
    assert.ok(geometry.below && geometry.ratio > 0.9,
      module + ": description spans the row below the figures " + JSON.stringify(geometry));
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ status: "PASS", suite: "tradelink-rich-description" }));
} finally {
  await browser?.close();
  await server.close();
}
