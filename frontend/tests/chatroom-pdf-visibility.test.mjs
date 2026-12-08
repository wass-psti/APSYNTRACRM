import assert from "node:assert/strict";
import test from "node:test";
import { renderPdfWhileVisible } from "../apps/Chatroom/ui/pdf-render-visibility.ts";

class Visibility extends EventTarget {
  constructor(state = "visible") {
    super();
    this.visibilityState = state;
  }
  change(state) {
    this.visibilityState = state;
    this.dispatchEvent(new Event("visibilitychange"));
  }
}

const tick = () => new Promise((resolve) => setImmediate(resolve));

test("hidden PDF rendering waits and resumes on visibility", async () => {
  const visibility = new Visibility("hidden");
  const controller = new AbortController();
  let calls = 0;
  const pending = renderPdfWhileVisible(
    async () => {
      calls++;
    },
    controller.signal,
    visibility,
  );
  await tick();
  assert.equal(calls, 0);
  visibility.change("visible");
  await pending;
  assert.equal(calls, 1);
});

test("interrupted visible page cancels and restarts exactly once", async () => {
  const visibility = new Visibility();
  const controller = new AbortController();
  let calls = 0,
    cancellations = 0;
  const pending = renderPdfWhileVisible(
    (signal) => {
      calls++;
      if (calls > 1) return Promise.resolve();
      return new Promise((_, reject) =>
        signal.addEventListener(
          "abort",
          () => {
            cancellations++;
            reject(new Error("cancelled"));
          },
          { once: true },
        ),
      );
    },
    controller.signal,
    visibility,
  );
  await tick();
  visibility.change("hidden");
  await tick();
  assert.equal(calls, 1);
  assert.equal(cancellations, 1);
  visibility.change("visible");
  await pending;
  assert.equal(calls, 2);
});

test("closing a hidden preview cancels without starting work", async () => {
  const visibility = new Visibility("hidden");
  const controller = new AbortController();
  let calls = 0;
  const pending = renderPdfWhileVisible(
    async () => {
      calls++;
    },
    controller.signal,
    visibility,
  );
  controller.abort();
  await assert.rejects(pending, /Preview closed/);
  visibility.change("visible");
  await tick();
  assert.equal(calls, 0);
});

test("closing an active render cancels without retry", async () => {
  const visibility = new Visibility();
  const controller = new AbortController();
  let calls = 0;
  const pending = renderPdfWhileVisible(
    (signal) => {
      calls++;
      return new Promise((_, reject) =>
        signal.addEventListener("abort", () => reject(new Error("cancelled")), {
          once: true,
        }),
      );
    },
    controller.signal,
    visibility,
  );
  await tick();
  controller.abort();
  await assert.rejects(pending, /Preview closed/);
  visibility.change("hidden");
  visibility.change("visible");
  await tick();
  assert.equal(calls, 1);
});

test("real visible rendering error is propagated without retry", async () => {
  const visibility = new Visibility();
  const controller = new AbortController();
  const error = new Error("PDF preview timed out. Download the original file.");
  let calls = 0;
  await assert.rejects(
    renderPdfWhileVisible(
      async () => {
        calls++;
        throw error;
      },
      controller.signal,
      visibility,
    ),
    error,
  );
  visibility.change("hidden");
  visibility.change("visible");
  await tick();
  assert.equal(calls, 1);
});

test("rapid hide and show does not lose restart", async () => {
  const visibility = new Visibility();
  let calls = 0;
  const pending = renderPdfWhileVisible(
    (signal) => {
      calls++;
      if (calls > 1) return Promise.resolve();
      return new Promise((_, reject) =>
        signal.addEventListener("abort", () => reject(new Error("cancelled")), {
          once: true,
        }),
      );
    },
    new AbortController().signal,
    visibility,
  );
  await tick();
  visibility.change("hidden");
  visibility.change("visible");
  await pending;
  assert.equal(calls, 2);
});
