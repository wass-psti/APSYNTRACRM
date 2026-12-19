import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const app = readFileSync("frontend/app.js", "utf8");
const begin = app.indexOf("let overviewSceneHost=");
const end = app.indexOf("function shell(body){", begin);
assert.ok(begin >= 0 && end > begin);
const bridge = app.slice(begin, end);
const path = "/frontend/apps/CrmShell/ui/overview-scene/";
const bundle = path + "generated/overview-three-host.js";
const css = path + "overview-scene.css";
const styles = "/frontend/apsyntra-styles.bundle.css";
const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'">
<link rel="stylesheet" href="${styles}"></head>
<body><main id="app"><div class="aps-overview"><section class="overview-hero dash-hero">
<div class="overview-hero-copy"><h1>Welcome to APSYNTRA CRM!</h1></div>
<div class="head-actions"><button type="button">Refresh</button></div>
<svg class="overview-hero-art" aria-hidden="true"></svg>
</section></div></main><script type="module" src="/frontend/scene-fixture.js"></script></body></html>`;
const fixture = bridge + `
const host=document.querySelector('.overview-hero');
document.querySelector('button').addEventListener('click',()=>document.body.dataset.refreshed='true');
window.startScene=()=>syncOverviewScene(host);
window.leaveScene=()=>{host.remove();syncOverviewScene(null);};
`;

const server = createServer((req, res) => {
  const name = new URL(req.url, "http://127.0.0.1").pathname;
  if (name === "/") return res.setHeader("content-type", "text/html").end(html);
  if (name === "/frontend/scene-fixture.js") return res.setHeader("content-type", "text/javascript").end(fixture);
  if ([bundle, css, styles].includes(name)) {
    return res.setHeader("content-type", name.endsWith(".css") ? "text/css" : "text/javascript").end(readFileSync("." + name));
  }
  res.writeHead(404).end();
});
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {}),
  args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
try {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const url = "http://127.0.0.1:" + server.address().port;
  const errors = [];
  async function open(options) {
    const page = await browser.newPage(options);
    page.on("pageerror", error => errors.push(error.message));
    const requests = [], browserErrors = [];
    page.on("console", entry => { if (entry.type() === "error") browserErrors.push(entry.text()); });
    page.on("request", request => {
      if ([bundle, css].includes(new URL(request.url()).pathname)) requests.push(request.url());
    });
    await page.goto(url);
    await page.getByRole("heading",{name:"Welcome to APSYNTRA CRM!"}).waitFor();
    await page.waitForFunction(() => typeof window.startScene === "function");
    assert.equal(requests.length, 0, "3D must not load during initial dashboard presentation");
    return {page, requests, browserErrors};
  }
  const desktop = await open({ viewport: { width: 1440, height: 900 } });
  await desktop.page.evaluate(() => window.startScene());
  const canvas = desktop.page.locator("canvas[data-scene-ready=true]");
  try {
    await canvas.waitFor({ timeout: 10000 });
  } catch (error) {
    console.log("Overview 3D diagnostic:", {
      requests: desktop.requests, browserErrors: desktop.browserErrors,
      state: await desktop.page.evaluate(() => {
        const canvas = document.querySelector(".overview-scene-canvas");
        const styles = [...document.querySelectorAll("link")].map(link => ({ url: link.href, ready: !!link.sheet }));
        const context = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
        const box = canvas?.getBoundingClientRect();
        return { webglAvailable: !!context, canvasReady: canvas?.dataset.sceneReady,
          canvasBox: box ? [box.width, box.height] : null, styles };
      }),
    });
    throw error;
  }
  assert.equal(desktop.requests.length, 2);
  assert.ok(await canvas.evaluate(element => element.width > 0 && element.height > 0));
  await desktop.page.getByRole("button",{name:"Refresh",exact:true}).click();
  assert.equal(await desktop.page.locator("body").getAttribute("data-refreshed"), "true");
  await canvas.evaluate(element => {
    element.getContext("webgl2").getExtension("WEBGL_lose_context").loseContext();
  });
  await desktop.page.locator("canvas[data-scene-ready=false]").waitFor();
  await desktop.page.evaluate(() => window.leaveScene());
  assert.equal(await desktop.page.locator("canvas").count(), 0);
  await desktop.page.close();

  for (const options of [
    { viewport: { width: 390, height: 844 } },
    { viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" },
  ]) {
    const fallback = await open(options);
    await fallback.page.evaluate(() => window.startScene());
    await fallback.page.evaluate(() => new Promise(resolve => requestIdleCallback(resolve, { timeout: 1000 })));
    assert.equal(fallback.requests.length, 0, "Phone or reduced-motion view should not fetch 3D");
    await fallback.page.getByRole("button",{name:"Refresh",exact:true}).click();
    await fallback.page.close();
  }
  const noGPU = await open({ viewport: { width: 1440, height: 900 } });
  await noGPU.page.evaluate(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === "webgl2" ? null : original.call(this, type, ...args);
    };
    window.startScene();
  });
  await noGPU.page.locator("canvas[data-scene-ready=false]").waitFor({ state:"attached" });
  await noGPU.page.getByRole("button",{name:"Refresh",exact:true}).click();
  assert.equal(await noGPU.page.locator("body").getAttribute("data-refreshed"), "true");
  assert.deepEqual(errors, []);
  console.log("PASS: desktop Three.js, context loss, teardown, mobile, reduced motion, no WebGL, and existing action");
} finally {
  await browser.close();
  if (server.listening) await new Promise(resolve => server.close(resolve));
}
