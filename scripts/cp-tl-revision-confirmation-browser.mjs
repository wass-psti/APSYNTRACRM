/** Real editor markup and commit handler, with an in-memory document repository. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import {
  renderTradeLinkDraftWorkspace,
  initialTradeLinkDraftView,
} from "../frontend/tradelink-draft-workspace.js";
import { TRADELINK_BOARD_ID } from "../frontend/tradelink-board-items.js";

const base = "http://localhost/APSYNTRACRM/";
const workspace = "11111111-1111-4111-8111-111111111111";
const id = "22222222-2222-4222-8222-222222222222";
const item = "33333333-3333-4333-8333-333333333333";
const detail = {
  board: {
    id: TRADELINK_BOARD_ID,
    workspace_id: workspace,
    name: "TradeLink",
    description: "[APSYNTRA:MODULE:tradelink:v1]",
    status: "active",
  },
};
const fixture = {
  id,
  board_item_id: item,
  document_number: "Q-REV-QA",
  document_type: "quotation",
  revision: 4,
  archived_at: null,
  created_at: "2026-12-10T00:00:00Z",
  updated_at: "2026-12-14T00:00:00Z",
  content: {
    documentType: "quotation",
    documentNumber: "Q-REV-QA",
    customerName: "Synthetic customer",
    currency: "PHP",
    items: [],
  },
};
const view = (existing) => ({
  ...initialTradeLinkDraftView(),
  status: "AUTHORIZED_READ",
  mode: existing ? "edit" : "create",
  ...(existing
    ? {
        selected: {
          documentId: id,
          record: {
            ...fixture,
            ...(existing === "approved"
              ? { created_at: "2026-12-15T03:00:00Z" }
              : {}),
            workflow_state: existing,
          },
        },
      }
    : {}),
});
const render = (existing) =>
  '<div class="aps-tradelink-app tl-reference-portal">' +
  renderTradeLinkDraftWorkspace({
    detail,
    workspaceId: workspace,
    view: view(existing),
    canManage: true,
    canCreate: true,
  }) +
  "</div>";

const app = await readFile("frontend/app.js", "utf8");
const start = app.indexOf("async function commitTradeLinkDraft(form)");
const end = app.indexOf("/** Advisory readiness preview;", start);
assert.ok(start >= 0 && end > start);
const handler = app.slice(start, end);
const harness = (existing) => `
import {confirmTradeLinkRevision} from './frontend/tradelink-revision-confirmation.js';
import {tradeLinkDisplayRevision} from './frontend/tradelink/revision-display.js';
import {createTradeLinkReactSync} from './frontend/tradelink-react-host.js';
import {initialTradeLinkDraftView,reconcileTradeLinkSavedListing} from './frontend/tradelink-draft-workspace.js';
const state={context:{workspace_id:${JSON.stringify(workspace)}},tradeLinkDraft:${JSON.stringify(view(existing))}};
const root=document.querySelector('#app');
const routeSerial=1,auth={userId:'qa'},tradeLinkRecoveryEnabled=false;
const tradeLinkDraftRoute=()=>true,tradeLinkDraftReady=()=>true,tradeLinkCanSave=()=>true;
const calls=[];
window.fixtureState=()=>({revision:saved.revision,calls:[...calls]});
let saved={...${JSON.stringify(fixture)},revision:${existing ? 4 : 0}};
const snapshotTradeLinkDraftLineItems=()=>[];
const tradeLinkSavedDraftMatches=(record,draft)=>record.content.customerName===draft.customerName;
const tradeLinkQuotationReceiptMatchesBundle=()=>true;
const ApiError=Error;
const render=()=>{};
const toast=()=>{};
const tradeLinkDraftSaveFailureMessage=(error)=>{throw error;};
const tradeLinkApplicationHref=()=> '#/saved';
function prepareTradeLinkDraftCommand(view, fields){
 return {documentId:saved.id,expectedRevision:view.mode==='edit'?view.selected.record.revision:0,
  draft:{...saved.content,customerName:fields.get('customerName')}};
}
const tradeLinkDraftWorkspace={
 async save(command){
  calls.push(command);
  if(saved.revision!==command.expectedRevision)throw Error('Stale revision');
  saved={...saved,revision:saved.revision+1,workflow_state:'for-approval',content:command.draft};
  return {documentId:saved.id,boardItemId:saved.board_item_id,revision:saved.revision,
   documentNumber:saved.document_number,state:saved.workflow_state};
 },
 async read(){return saved;},
 async list(){return {status:'AUTHORIZED_READ',rows:[]};},
 async boardProjection(){return {board:{workspace_id:state.context.workspace_id},
  items:[{id:saved.board_item_id,title:saved.document_number}]};}
};
${handler}
const container=document.querySelector('#tradelink-react-host');
const markup=${JSON.stringify(render(existing))};
if(new URL(location.href).searchParams.get('renderer')==='react'){
 const sync=createTradeLinkReactSync();
 const mounted=await sync({container,html:markup,screen:'draft-edit',userId:'qa',workspaceId:'fixture'});
 if(!mounted)throw Error('TradeLink React host did not mount.');
}else container.innerHTML=markup;
root.addEventListener('click',event=>{
 if(event.target.closest('[data-action="tradelink-draft-submit"]'))
  root.querySelector('[data-tradelink-draft-form]').requestSubmit();
});
root.addEventListener('submit',event=>{
 if(!event.target.matches('[data-tradelink-draft-form]'))return;
 event.preventDefault();
 void commitTradeLinkDraft(event.target);
});
window.fixtureReady=true;
`;

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_BIN,
});
try {
  for (const width of [1440, 834, 390, 320]) {
    for (const theme of ["light", "dark"]) {
      const renderer = width === 320 ? "native" : "react";
      const existing = theme === "light" ? "approved" : "draft";
      const page = await browser.newPage({
        viewport: { width, height: 780 },
        hasTouch: width < 500,
      });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.setDefaultTimeout(6000);
      page.on("console", (message) => {
        if (
          message.type() === "error" &&
          /Content Security Policy/.test(message.text())
        )
          errors.push(message.text());
      });
      await page.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (!url.href.startsWith(base)) return route.abort();
        if (url.pathname === "/APSYNTRACRM/")
          return route.fulfill({
            contentType: "text/html",
            headers: {
              "content-security-policy":
                "default-src 'self'; script-src 'self'; style-src 'self'; style-src-attr 'none'",
            },
            body:
              '<!doctype html><html data-aps-monday-theme="' +
              theme +
              '"><meta name="viewport" content="width=device-width,initial-scale=1">' +
              '<link rel="stylesheet" href="frontend/apsyntra-styles.bundle.css">' +
              '<div id="app"><div class="aps-app-reference"><div id="tradelink-react-host"></div></div></div>' +
              '<script type="module" src="revision-fixture.js"></script></html>',
          });
        if (url.pathname.endsWith("/revision-fixture.js"))
          return route.fulfill({
            body: harness(existing),
            contentType: "text/javascript",
          });
        const path = url.pathname.slice("/APSYNTRACRM/".length);
        if (!/^frontend\/[\w./-]+\.(?:js|css|woff2)$/.test(path))
          return route.abort();
        try {
          return await route.fulfill({
            body: await readFile(path),
            contentType: path.endsWith(".js")
              ? "text/javascript"
              : path.endsWith(".css")
                ? "text/css"
                : "font/woff2",
          });
        } catch {
          return route.fulfill({ status: 404 });
        }
      });
      await page.goto(base + "?renderer=" + renderer);
      await page.waitForFunction(() => window.fixtureReady);
      const save = page.getByRole("button", {
        name: existing === "approved" ? "Save New Revision" : "Save Changes",
      });
      const draftName = page.locator(
        '[data-tradelink-draft-form] [name="customerName"]',
      );
      const back = page.getByRole("link", { name: "Back to All Documents" });
      const newDraft = page.getByRole("button", {
        name: "New Draft",
        exact: true,
      });
      assert.equal(await back.getAttribute("href"), "#/tradelink/documents");
      for (const nav of [back, newDraft]) {
        const geometry = await nav.evaluate((element) => {
          const r = element.getBoundingClientRect();
          return {
            height: r.height,
            left: r.left,
            right: r.right,
            viewport: innerWidth,
            foreground: getComputedStyle(element).color,
            background: getComputedStyle(element).backgroundColor,
          };
        });
        assert.ok(
          geometry.height >= 43 &&
            geometry.left >= 0 &&
            geometry.right <= geometry.viewport + 1,
          "Saved-document navigation must fit with a large touch target: " +
            JSON.stringify(geometry),
        );
      }
      const navColors = await Promise.all(
        [back, newDraft].map((locator) =>
          locator.evaluate(
            (element) => getComputedStyle(element).backgroundColor,
          ),
        ),
      );
      assert.notEqual(
        navColors[0],
        navColors[1],
        "Back and New Draft must have distinct button treatments.",
      );

      await draftName.fill("Unsaved QA edit");
      const activate = (element) =>
        width < 500 ? element.tap() : element.click();
      await activate(save);
      const dialog = page.getByRole("dialog", { name: "Save a new revision?" });
      await dialog.waitFor();
      assert.match(
        await dialog.innerText(),
        existing === "approved"
          ? /increase the revision number from 3 to 4/
          : /increase the revision number from 4 to 5/,
      );
      assert.equal(
        await dialog
          .getByRole("button", { name: "Cancel" })
          .evaluate((button) => button === document.activeElement),
        true,
      );
      assert.ok(
        await dialog.evaluate((element) => {
          const r = element.getBoundingClientRect();
          return (
            r.top >= 0 &&
            r.bottom <= innerHeight + 1 &&
            r.left >= 0 &&
            r.right <= innerWidth + 1
          );
        }),
      );
      assert.deepEqual(await page.evaluate(() => window.fixtureState()), {
        revision: 4,
        calls: [],
      });
      await activate(dialog.getByRole("button", { name: "Cancel" }));
      await dialog.waitFor({ state: "hidden" });
      assert.deepEqual(await page.evaluate(() => window.fixtureState()), {
        revision: 4,
        calls: [],
      });
      assert.equal(await draftName.inputValue(), "Unsaved QA edit");

      await save.focus();
      await page.keyboard.press("Enter");
      await dialog.waitFor();
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      assert.equal(
        await save.evaluate((button) => button === document.activeElement),
        true,
      );
      assert.deepEqual(await page.evaluate(() => window.fixtureState()), {
        revision: 4,
        calls: [],
      });
      assert.equal(await draftName.inputValue(), "Unsaved QA edit");

      await activate(save);
      await dialog.waitFor();
      await activate(dialog.getByRole("button", { name: "Confirm" }));
      await page
        .waitForFunction(() => location.hash === "#/saved", undefined, {
          timeout: 6000,
        })
        .catch((error) => {
          throw new Error(error.message + "\n" + errors.join("\n"));
        });
      const result = await page.evaluate(() => window.fixtureState());
      assert.equal(result.revision, 5);
      assert.equal(result.calls.length, 1);
      assert.equal(result.calls[0].expectedRevision, 4);
      assert.equal(result.calls[0].draft.customerName, "Unsaved QA edit");
      assert.equal(result.calls[0].reviseApproved, existing === "approved");
      assert.deepEqual(errors, []);
      console.log(
        "PASS",
        width,
        theme,
        renderer,
        existing,
        "Cancel / Escape: 0 writes; Confirm: 1 write.",
      );
      await page.close();
    }
  }
} finally {
  await browser.close();
}
