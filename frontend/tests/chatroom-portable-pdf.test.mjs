import assert from "node:assert/strict";
import test from "node:test";
import {
  openPortablePdf,
  renderPortablePdfPage,
} from "../apps/Chatroom/ui/portable-pdf-preview.ts";

test("empty and oversized PDF inputs reject without loading a browser worker", async () => {
  const signal = new AbortController().signal;
  await assert.rejects(openPortablePdf(new Blob([]), signal), /file limit/);
  await assert.rejects(
    openPortablePdf(new Blob([new Uint8Array(20 * 1024 * 1024 + 1)]), signal),
    /file limit/,
  );
});
test("cancelled PDF loading and rendering reject before accessing browser resources", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    openPortablePdf(new Blob(["%PDF-1.7"]), controller.signal),
    /Preview closed/,
  );
  await assert.rejects(
    renderPortablePdfPage({}, 1, 100, {}, controller.signal),
    /Preview closed/,
  );
});
