import assert from "node:assert/strict";
import { test } from "node:test";
import { readLegacyOfficeContent } from "../apps/Chatroom/ui/legacy-office-content.ts";

const original = new Blob([Uint8Array.of(1, 2, 3, 4)]);
const sections = [{ title: "Document", paragraphs: ["Readable text"] }];
const success = { ok: true, format: "doc", before: "hash", after: "hash", sections };
function mock(t, action) {
  const previous = globalThis.Worker;
  const state = { created: 0, terminated: 0 };
  globalThis.Worker = class {
    constructor(url, options) {
      state.created++;
      assert.ok(url.pathname.endsWith("/chatroom-legacy-office-content.js"));
      assert.equal(options.type, "module");
    }
    postMessage(data, transfer) {
      assert.equal(data.format, "doc");
      assert.deepEqual([...data.bytes], [1, 2, 3, 4]);
      assert.equal(transfer[0], data.bytes.buffer);
      action(this);
    }
    terminate() { state.terminated++; }
  };
  t.after(() => { globalThis.Worker = previous; });
  return state;
}

test("local legacy worker returns content and retains original bytes", async t => {
  const state = mock(t, worker => queueMicrotask(() => worker.onmessage({ data: success })));
  assert.deepEqual(await readLegacyOfficeContent(original, "a.doc", new AbortController().signal), sections);
  assert.deepEqual([...new Uint8Array(await original.arrayBuffer())], [1, 2, 3, 4]);
  assert.deepEqual(state, { created: 1, terminated: 1 });
});

test("closing a pending review terminates its worker", async t => {
  const controller = new AbortController();
  const state = mock(t, () => controller.abort());
  await assert.rejects(readLegacyOfficeContent(original, "a.doc", controller.signal), /Preview closed/);
  assert.deepEqual(state, { created: 1, terminated: 1 });
});

test("worker failure retains download fallback and terminates worker", async t => {
  const state = mock(t, worker => queueMicrotask(() => worker.onerror({})));
  await assert.rejects(readLegacyOfficeContent(original, "a.doc", new AbortController().signal), /Download the original file/);
  assert.equal(state.terminated, 1);
});

test("reject mismatched hashes and malformed content", async t => {
  const state = mock(t, worker => queueMicrotask(() => worker.onmessage({ data: { ...success, after: "changed" } })));
  await assert.rejects(readLegacyOfficeContent(original, "a.doc", new AbortController().signal), /Download the original file/);
  assert.equal(state.terminated, 1);
});

test("aborted or unsupported input does not start a worker", async t => {
  const state = mock(t, () => assert.fail("unexpected worker"));
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(readLegacyOfficeContent(original, "a.doc", controller.signal), /Preview closed/);
  await assert.rejects(readLegacyOfficeContent(original, "a.exe", new AbortController().signal), /Download the original file/);
  await assert.rejects(readLegacyOfficeContent(new Blob(), "a.doc", new AbortController().signal), /Download the original file/);
  assert.equal(state.created, 0);
});
