// Run from a clean checkout with installed dependencies and CHROME_BIN set.
// No sign-in, external requests, mutations, or connection to production.
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const root = resolve(process.argv[2] || ".");
const { renderNotificationInbox } = await import(
  pathToFileURL(resolve(root, "frontend/notification-inbox-ui.js"))
);
const types = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".html": "text/html",
  ".woff": "font/woff",
  ".webp": "image/webp",
};
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  const file = resolve(root, path === "/" ? "index.html" : "." + path);
  if (
    file !== resolve(root, "index.html") &&
    !file.startsWith(resolve(root, "frontend") + sep)
  ) {
    res.writeHead(404).end();
    return;
  }
  try {
    const bytes = await readFile(file);
    res.writeHead(200, {
      "Content-Type": types[extname(file)] || "application/octet-stream",
      "Content-Length": bytes.length,
    });
    res.end(bytes);
  } catch {
    res.writeHead(404).end();
  }
});
const median = (values) =>
  values.slice().sort((a, b) => a - b)[Math.floor(values.length / 2)];
const now = new Date("2026-12-12T06:00:00Z");
const snapshot = {
  unreadCount: 0,
  pendingCount: 0,
  items: Array.from({ length: 200 }, (_, i) => ({
    source: "intracom",
    id: "intracom:" + i,
    title: "Report " + i,
    message: "Updated",
    createdAt: new Date(now.getTime() - 3600000 * i).toISOString(),
  })),
};
function measureInbox() {
  const start = performance.now();
  const html = renderNotificationInbox(snapshot, { now });
  const elapsed = performance.now() - start;
  assert.equal(html.match(/data-notification-open=/g).length, 200);
  return elapsed;
}
measureInbox();
console.log(
  "200 notifications, median ms (21 samples)",
  median(Array.from({ length: 21 }, measureInbox)),
);
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = "http://127.0.0.1:" + server.address().port;
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    chromiumSandbox: true,
  });
  console.log("Browser", browser.version());
  const samples = [];
  for (let run = 0; run < 7; run++) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    });
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.route("**/*", (r) =>
      r
        .request()
        .url()
        .startsWith(origin + "/")
        ? r.continue()
        : r.abort(),
    );
    await page.addInitScript(() =>
      performance.setResourceTimingBufferSize(3000),
    );
    await page.goto(origin + "/", { waitUntil: "domcontentloaded" });
    await page.locator("#login-form").waitFor({ timeout: 15000 });
    const result = await page.evaluate(() => {
      const js = performance
        .getEntriesByType("resource")
        .filter((e) => new URL(e.name).pathname.endsWith(".js"));
      return {
        loginVisibleMs: Math.round(performance.now()),
        jsRequests: js.length,
        decodedJS: js.reduce((sum, e) => sum + e.decodedBodySize, 0),
      };
    });
    assert.deepEqual(errors, []);
    samples.push(result);
    console.log(run + 1, result);
    await page.close();
  }
  for (const key of Object.keys(samples[0]))
    console.log(key, "median", median(samples.map((s) => s[key])));
} finally {
  await browser?.close();
  server.close();
}
