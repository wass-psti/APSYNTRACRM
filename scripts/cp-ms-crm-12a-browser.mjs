/** Browser acceptance for the real request panel with disposable, independent actors. */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const owner = "22222222-2222-4222-8222-222222222222",
  approver = "33333333-3333-4333-8333-333333333333";
const requestId = "mrh-11111111-1111-4111-8111-111111111111";
const own = {
  id: requestId,
  name: "Own material",
  creator: { id: owner },
  approvalStatus: "Pending",
  version: 1,
};
const other = {
  id: "mrh-99999999-9999-4999-8999-999999999999",
  name: "Queue material",
  creator: { id: approver },
  approvalStatus: "Pending",
  version: 1,
};
let current = own,
  hold = false,
  writes = 0,
  mode = "reject";
const replies = [];
const origin = "http://localhost";
const fixture = (
  userId,
  role,
) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<main id="host"><button data-ms-request-view="mine">My Requests</button><button data-ms-request-view="queue">Request Queue</button>
<section class="ms-native-list-header">All items</section><section class="ms-native-list-surface">Registry</section>
<section data-ms-request-lifecycle hidden></section></main>
<script type="module">
import {mountMaterialRequestLifecycle} from '/frontend/apps/MaterialSourcing/request-lifecycle-ui.js';
const role=${JSON.stringify(role)}, userId=${JSON.stringify(userId)};
const api={rpc:async(name,args)=>{
 const result=await window.fixtureRpc(name,args);
 if(result.error)throw Object.assign(new Error(result.error),result.metadata);
 return result;
}};
mountMaterialRequestLifecycle(document.getElementById('host'),{api,auth:{userId},workspaceId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 role,refreshMs:200,capabilities:{canViewMaterials:true,canCreateRequests:role==='REQUESTOR',
 canEditRequests:role==='REQUESTOR',canApproveRequests:role==='APPROVER',canRejectRequests:role==='APPROVER',
 canComment:true,canAttach:true}});
window.fixtureReady=true;
</script>`;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  chromiumSandbox: true,
});
async function session(userId, role, width) {
  const page = await browser.newPage({ viewport: { width, height: 840 } });
  page.setDefaultTimeout(7000);
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/fixture")
      return route.fulfill({
        contentType: "text/html",
        body: fixture(userId, role),
      });
    if (
      !/^\/frontend\/[a-z0-9/_.-]+\.(js|css)$/i.test(url.pathname) ||
      url.pathname.includes("..")
    )
      return route.abort();
    return route.fulfill({
      contentType: url.pathname.endsWith(".css")
        ? "text/css"
        : "text/javascript",
      body: readFileSync("." + url.pathname),
    });
  });
  await page.exposeFunction("fixtureRpc", async (name, args) => {
    if (name.endsWith("list_requests")) {
      const view = args.p_sort.materialRequestView;
      if (hold) {
        return new Promise((resolve) => replies.push({ view, resolve }));
      }
      if (view === "mine" && args.p_cursor === null)
        return { items: [other], cursor: "50" };
      return {
        items: view === "mine" ? [current] : [other, current],
        cursor: null,
      };
    }
    if (name.endsWith("get_request"))
      return args.p_request_id === requestId ? current : other;
    if (name.endsWith("create_request")) {
      writes++;
      return mode === "uncertain"
        ? { error: "Lost response", metadata: { mayHaveCommitted: true } }
        : {
            error: "Fixture server rejected these fields",
            metadata: { status: 422 },
          };
    }
    if (name.endsWith("update_request")) {
      return {
        error: "Stale request version",
        metadata: { status: 409, code: "40001" },
      };
    }
    if (name.endsWith("approve_request")) {
      current = {
        ...current,
        approvalStatus: "Approved",
        version: current.version + 1,
      };
      return current;
    }
    throw new Error("Unexpected fixture call: " + name);
  });
  await page.goto(origin + "/fixture");
  await page.waitForFunction(() => window.fixtureReady);
  return page;
}
try {
  const requestor = await session(owner, "REQUESTOR", 390);
  const review = await session(approver, "APPROVER", 1440);
  const panel = requestor.locator("[data-ms-request-lifecycle]");
  const btn = (page, name) => page.getByRole("button", { name, exact: true });
  await btn(requestor, "My Requests").click();
  await panel.getByText("Own material", { exact: true }).waitFor();
  assert.equal(
    await panel.getByText("No requests found in this view.").count(),
    0,
  );
  // A slow older read must not replace 20 faster intervening view changes.
  hold = true;
  for (let i = 0; i < 20; i++) {
    const view = i % 2 === 0 ? "queue" : "mine";
    await btn(
      requestor,
      view === "queue" ? "Request Queue" : "My Requests",
    ).click();
    for (let j = 0; j < 100 && replies.length < i + 1; j++)
      await new Promise((r) => setTimeout(r, 10));
    assert.equal(replies.at(-1)?.view, view);
  }
  for (const answer of [...replies].reverse())
    answer.resolve({
      items: answer.view === "mine" ? [own] : [other],
      cursor: null,
    });
  await panel.getByText("Own material", { exact: true }).waitFor();
  assert.equal(
    await panel.getByText("Queue material", { exact: true }).count(),
    0,
  );
  hold = false;

  await btn(requestor, "+ New request").click();
  await requestor.getByLabel("Request name").fill("Draft to retain");
  await requestor.getByLabel("Remarks").fill("Do not lose this");
  await btn(requestor, "Create request").click();
  await panel
    .getByText("Fixture server rejected these fields", { exact: true })
    .waitFor();
  assert.equal(
    await requestor.getByLabel("Request name").inputValue(),
    "Draft to retain",
  );
  assert.equal(
    await requestor.getByLabel("Remarks").inputValue(),
    "Do not lose this",
  );
  mode = "uncertain";
  await btn(requestor, "Create request").click();
  await panel.getByText(/result could not be confirmed/).waitFor();
  assert.equal(
    await requestor.getByLabel("Remarks").inputValue(),
    "Do not lose this",
  );
  assert.equal(await btn(requestor, "Create request").isDisabled(), true);
  assert.equal(writes, 2);
  await btn(requestor, "Cancel").click();
  await panel.getByText("Own material", { exact: true }).waitFor();
  await btn(requestor, "View details").click();
  assert.equal(await btn(requestor, "Approve").count(), 0);
  await btn(requestor, "Edit request").click();
  await requestor.getByLabel("Remarks").fill("Conflict draft");
  await btn(requestor, "Save changes").click();
  await panel.getByText(/request changed before your save/).waitFor();
  assert.equal(
    await requestor.getByLabel("Remarks").inputValue(),
    "Conflict draft",
  );
  assert.equal(await btn(requestor, "Save changes").isDisabled(), true);
  await btn(requestor, "Cancel").click();
  await panel.getByText("Own material", { exact: true }).waitFor();
  await btn(requestor, "View details").click();
  await panel.getByText(/Version 1/).waitFor();
  await requestor.evaluate(() => document.activeElement?.blur());

  await btn(review, "Request Queue").click();
  const cards = review
    .locator(".ms-request-card")
    .filter({ hasText: "Own material" });
  await cards.getByRole("button", { name: "View details" }).click();
  assert.equal(await btn(review, "Edit request").count(), 0);
  await btn(review, "Approve").click();
  await review.getByText(/Version 2/).waitFor();
  await panel.getByText(/Version 2/).waitFor({ timeout: 5000 });
  assert.equal(await btn(requestor, "Approve").count(), 0);
  await panel.locator("[data-ms-request-action=back]").click();
  await panel.getByRole("heading", { name: "My Requests" }).waitFor();
  await btn(requestor, "Back to All Items").click();
  assert.equal(await panel.isHidden(), true);
  console.log(
    "CP-MS-CRM-12A PASS: owned paging, 20 reversed responses, retained failed/uncertain/stale drafts, role actions, cross-session refresh and close",
  );
} finally {
  await browser.close();
}
