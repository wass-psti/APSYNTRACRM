import test from "node:test";
import assert from "node:assert/strict";
import {
  renderFRTBatchSelection,
  renderFRTBatchLiquidationForm,
  combineFRTBatchDocuments,
} from "../frt-liquidation-batch-ui.js";

const requestId = "33333333-3333-4333-8333-333333333333";
const request = {
  requestId,
  title: "Materials <script>alert(1)</script>",
  voucher: "DV-2026-001",
  status: "DONE",
  dateNeeded: "2026-12-20",
};
const snapshot = {
  workspaceId: "22222222-2222-4222-8222-222222222222",
  requestId,
  eligible: true,
  revision: null,
  requestedAmount: "100.00",
  spentAmount: "0.00",
  remainingAmount: "100.00",
  reconciliationState: "NOT_SUBMITTED",
  items: [],
  detailVersion: 1,
  attachments: [],
};

test("batch selection renders valid request checkboxes and escapes source text", () => {
  const html = renderFRTBatchSelection([request], "WASS");
  assert.match(html, /name="requestIds"/);
  assert.match(html, new RegExp('value="' + requestId + '"'));
  assert.match(html, /WASS/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>/);
});

test("batch review keeps independent receipt forms and shows excluded requests", () => {
  const secondRequestId = "44444444-4444-4444-8444-444444444444";
  const secondRequest = { ...request, requestId: secondRequestId, title: "Travel" };
  const secondSnapshot = { ...snapshot, requestId: secondRequestId };
  const html = renderFRTBatchLiquidationForm(
    [
      { request, snapshot },
      { request: secondRequest, snapshot: secondSnapshot },
    ],
    [{ request: { title: "Unavailable" }, reason: "Signed snapshot unavailable" }],
  );
  assert.match(html, /data-frt-batch-request-card/);
  assert.match(html, /data-frt-batch-include/);
  assert.match(html, /data-frt-batch-status/);
  assert.match(html, /data-frt-receipt-list/);
  assert.match(html, /data-frt-liquidation-files/);
  assert.match(html, /data-frt-batch-shared-input/);
  assert.equal((html.match(/data-frt-batch-shared-input/g) || []).length, 1);
  assert.match(html, /Not included in this batch/);
  assert.match(html, /Signed snapshot unavailable/);
  assert.equal((html.match(/data-frt-batch-request-card/g) || []).length, 2);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(ids.length, 5, "shared input and each request have unique control IDs");
  assert.match(html, /id="frt-batch-shared-documents-input" name="frtBatchSharedDocuments"/);
  assert.equal(new Set(ids).size, ids.length, "every batch form control ID must be unique");
});


test("shared files remain separate from individual files and respect each request's remaining capacity", () => {
  const own = new File(["individual bytes"], "own.pdf", { type: "application/pdf" });
  const shared = new File(["shared bytes"], "shared.pdf", { type: "application/pdf" });
  const individual = [own];
  const common = [shared];
  assert.deepEqual(combineFRTBatchDocuments(individual, common, 18), [own, shared]);
  assert.deepEqual(combineFRTBatchDocuments([], common, 19), [shared]);
  assert.deepEqual(individual, [own]);
  assert.deepEqual(common, [shared]);
  assert.throws(() => combineFRTBatchDocuments(individual, common, 19), /Maximum 20/);
  assert.throws(() => combineFRTBatchDocuments([], common, undefined), /unavailable/);
  assert.throws(() => combineFRTBatchDocuments([], [new File(["x"], "bad.txt", { type: "text/plain" })], 0), /images or PDFs/);
});
