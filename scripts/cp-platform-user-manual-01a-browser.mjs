import assert from "node:assert/strict";
import {createServer} from "vite";
import {chromium} from "playwright";
import {fileURLToPath} from "node:url";
import {mkdirSync} from "node:fs";

const server = await createServer({
  configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
  logLevel: "error",
  server: {host: "127.0.0.1", port: 0, strictPort: false},
});
let browser;
try {
  await server.listen();
  const address = server.httpServer.address();
  assert.ok(address && typeof address === "object");
  browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
    ...(process.env.CHROME_BIN ? {executablePath: process.env.CHROME_BIN} : {}),
  });
  const page = await browser.newPage({viewport: {width: 1440, height: 900}});
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/favicon.ico", route => route.fulfill({status: 204, body: ""}));
  await page.goto("http://127.0.0.1:" + address.port + "/frontend/tests/fixtures/platform-user-manual.html#/material-sourcing");
  await page.waitForFunction(() => window.__manualStarted === true);
  await page.evaluate(() => { window.__preserved = document.querySelector("#preserved-content"); });
  const trigger = page.getByRole("button", {name: "User Manual", exact: true});
  const dialog = page.getByRole("dialog", {name: "User Manual"});
  async function open() {
    await trigger.click();
    await dialog.locator("[data-user-manual-ready]").waitFor({state: "visible"});
  }
  await open();
  mkdirSync("artifacts", {recursive: true});
  await page.screenshot({path:"artifacts/user-manual-light-desktop.png",fullPage:true});
  assert.equal(await dialog.getByLabel("Application", {exact: true}).inputValue(), "materials");
  assert.equal(await dialog.locator('option[value="project-leads"]').count(), 0);
  await dialog.getByRole("button", {name: "Open and navigate Material Sourcing", exact: true}).click();
  assert.ok(await dialog.getByText("Currently listed sections: All items, Add Material.", {exact:true}).isVisible());
  await page.evaluate(() => document.documentElement.dataset.apsMondayTheme = "dark");
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:"artifacts/user-manual-dark-mobile.png",fullPage:true});
  await page.evaluate(() => document.documentElement.dataset.apsMondayTheme = "light");
  await page.setViewportSize({width:1440,height:900});
  await dialog.getByRole("button", {name: "Find and review materials", exact: true}).click();
  await dialog.getByRole("button", {name: "Guided steps"}).click();
  assert.ok(await dialog.getByText("Step 1 of 5", {exact:true}).isVisible());
  await dialog.getByRole("button", {name: "Next", exact: true}).click();
  assert.ok(await dialog.getByText("Step 2 of 5", {exact:true}).isVisible());
  await dialog.getByRole("button", {name: "Previous", exact: true}).click();
  assert.ok(await dialog.getByText("Step 1 of 5", {exact:true}).isVisible());
  await dialog.getByLabel("Application", {exact: true}).selectOption("all");
  await dialog.getByLabel("Search documentation").fill("Requestor create register entry");
  assert.ok(await dialog.getByRole("heading", {name:"Create a Material Sourcing register entry as a Requestor",exact:true}).isVisible());
  await dialog.getByLabel("Search documentation").fill("commercial CSV");
  assert.ok(await dialog.getByRole("heading", {name:"Export the loaded material register",exact:true}).isVisible());
  await dialog.getByLabel("Search documentation").fill("no such topic zzzz");
  assert.ok(await dialog.getByRole("heading", {name:"No matching topics",exact:true}).isVisible());
  await dialog.getByLabel("Search documentation").fill("");
  await dialog.getByLabel("Application", {exact:true}).selectOption("future");
  assert.ok(await dialog.getByText("Navigation only; detailed workflow coverage pending.").isVisible());
  for (const theme of ["light", "dark"]) {
    await page.evaluate(value => document.documentElement.dataset.apsMondayTheme = value, theme);
    for (const width of [320,390,768,1440]) {
      await page.setViewportSize({width,height:900});
      const layout = await dialog.evaluate(node => {
        const rect=node.getBoundingClientRect();
        return {left:rect.left,right:rect.right,width:rect.width,scroll:node.scrollWidth,client:node.clientWidth};
      });
      assert.ok(layout.width > 0 && layout.left >= 0 && layout.right <= width + 1, JSON.stringify({theme,width,layout}));
      assert.ok(layout.scroll <= layout.client + 1, JSON.stringify({theme,width,layout}));
    }
  }
  await page.keyboard.press("Escape");
  await dialog.waitFor({state:"detached"});
  assert.equal(await trigger.evaluate(node => document.activeElement === node),true);
  await open();
  await dialog.getByLabel("Application",{exact:true}).selectOption("frt");
  await dialog.getByRole("link",{name:"Open existing manual"}).click();
  await page.waitForFunction(() => location.hash === "#/fund-tracker?view=manual");
  await dialog.waitFor({state:"detached"});
  await open();
  assert.equal(await dialog.getByLabel("Application",{exact:true}).inputValue(),"frt");
  await dialog.getByLabel("Application",{exact:true}).selectOption("tradelink");
  await dialog.getByRole("link",{name:"Open existing manual"}).click();
  await page.waitForFunction(() => location.hash === "#/tradelink/manual");
  await dialog.waitFor({state:"detached"});
  await open();
  assert.equal(await dialog.getByLabel("Application",{exact:true}).inputValue(),"tradelink");
  await dialog.getByLabel("Application",{exact:true}).selectOption("evaluation");
  await dialog.getByLabel("Search documentation").fill("Open and download Employee Evaluation manual");
  await dialog.getByRole("link",{name:"Open existing manual"}).click();
  await page.waitForFunction(() => location.hash === "#/employee-evaluation");
  await dialog.waitFor({state:"detached"});
  await open();
  assert.equal(await dialog.getByLabel("Application",{exact:true}).inputValue(),"evaluation");
  await page.evaluate(() => {
    document.querySelector(".aps-sidebar").dataset.appOrderScope="changed-workspace";
    window.__syncManual();
  });
  await dialog.waitFor({state:"detached"});
  assert.equal(await page.evaluate(() => window.__preserved === document.querySelector("#preserved-content")),true);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({status:"PASS",scope:"synthetic shell fixture",responsivePresentations:8,search:true,context:true,focus:true,existingManualLink:true,workspaceChange:true,applicationContentPreserved:true}));
} finally {
  await browser?.close();
  await server.close();
}
