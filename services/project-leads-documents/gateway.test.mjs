import { test } from "node:test";
import assert from "node:assert/strict";
import { createClientDocumentGateway, validateDocument } from "./gateway.mjs";
const owner = "50000000-0000-4000-8000-000000000001";
const bytes = Buffer.from("%PDF-1.4\nfixture");
const file = { originalname: "fixture.pdf", mimetype: "application/pdf", buffer: bytes, size: bytes.length };
function fixture(overrides = {}) {
  const calls = [];
  const gateway = createClientDocumentGateway({
    database: {
      scope: async () => { calls.push("scope"); },
      commit: async () => { calls.push("commit"); throw Object.assign(new Error("conflict"), { definitelyRolledBack: true }); },
      ...overrides.database
    },
    scanner: { scan: async () => { calls.push("scan"); } },
    extractText: async () => { calls.push("extract"); return "fixture"; },
    storage: {
      put: async () => { calls.push("put"); },
      remove: async () => { calls.push("remove"); },
      ...overrides.storage
    },
    reconcile: async ({ reason }) => { calls.push(reason); }
  });
  return { gateway, calls };
}
test("document owns the validated byte buffer", () => {
  const input = { ...file, buffer: Buffer.from(bytes) };
  const validated = validateDocument(input);
  input.buffer.fill(0);
  assert.deepEqual(validated.bytes, bytes);
});
test("definite rollback deletes the new object", async () => {
  const { gateway, calls } = fixture();
  await assert.rejects(gateway.upload(owner, "OTHER", 0, file), /conflict/);
  assert.deepEqual(calls, ["scope", "scan", "extract", "put", "commit", "remove"]);
});
test("ambiguous commit retains object for reconciliation", async () => {
  const { gateway, calls } = fixture({ database: { commit: async () => { throw new Error("connection lost"); } } });
  await assert.rejects(gateway.upload(owner, "OTHER", 0, file), /connection lost/);
  assert.deepEqual(calls, ["scope", "scan", "extract", "put", "commit-outcome-unknown"]);
});
test("failed cleanup reports reconciliation without claiming success", async () => {
  const { gateway, calls } = fixture({ storage: { remove: async () => { throw new Error("storage unavailable"); } } });
  await assert.rejects(gateway.upload(owner, "OTHER", 0, file), /conflict/);
  assert.deepEqual(calls, ["scope", "scan", "extract", "put", "commit", "storage-cleanup-failed"]);
});
