import test from "node:test";
import assert from "node:assert/strict";
import * as host from "../react/host/create-react-host-adapter.js";

const { createReactHostAdapter } = host;

function createTestHost({ onRender, flushSync } = {}) {
  const calls = { container: null, element: null, unmountCount: 0 };

  const mountReactHost = createReactHostAdapter({
    flushSync,
    createElement(Component, props) {
      return { Component, props };
    },
    createRoot(container) {
      calls.container = container;

      return {
        render(element) {
          calls.element = element;
          onRender?.(element);
        },
        unmount() {
          calls.unmountCount += 1;
        },
      };
    },
  });

  return { mountReactHost, calls };
}

test("React host passes the component and props and settles readiness once", async () => {
  const container = {};
  function TestComponent() {}
  const { mountReactHost, calls } = createTestHost();

  const mounted = mountReactHost(container, TestComponent, { mode: "demo" });

  assert.strictEqual(calls.container, container);
  assert.strictEqual(calls.element.Component, TestComponent);
  assert.equal(calls.element.props.mode, "demo");
  assert.equal(typeof calls.element.props.onReady, "function");

  calls.element.props.onReady();
  assert.equal(await mounted.ready, true);

  calls.element.props.onReady();
  assert.equal(await mounted.ready, true);

  mounted.dispose();
  mounted.dispose();
  assert.equal(calls.unmountCount, 1);
});

test("disposing before readiness resolves false and ignores a late ready signal", async () => {
  const { mountReactHost, calls } = createTestHost();
  const mounted = mountReactHost({}, function TestComponent() {});
  const ready = mounted.ready;

  mounted.dispose();
  assert.equal(await ready, false);

  calls.element.props.onReady();
  assert.equal(await ready, false);
  assert.equal(calls.unmountCount, 1);
});

test("a synchronous render failure unmounts and preserves the original error", () => {
  const failure = new Error("render failed");
  const { mountReactHost, calls } = createTestHost({
    onRender() {
      throw failure;
    },
  });

  assert.throws(
    () => mountReactHost({}, function TestComponent() {}),
    (error) => error === failure,
  );
  assert.equal(calls.unmountCount, 1);
});

test("the adapter rejects missing renderer dependencies", () => {
  assert.throws(
    () => createReactHostAdapter({ createElement: null, createRoot() {} }),
    TypeError,
  );
});

test("the adapter rejects a missing container or component", () => {
  const { mountReactHost } = createTestHost();

  assert.throws(
    () => mountReactHost(null, function TestComponent() {}),
    TypeError,
  );
  assert.throws(() => mountReactHost({}, null), TypeError);
});

test("a mounted React root can update props without remounting and rejects updates after disposal", () => {
  const { mountReactHost, calls } = createTestHost();
  const container = {};
  function TestComponent() {}

  const mounted = mountReactHost(container, TestComponent, { view: "clock" });
  assert.equal(mounted.update({ view: "overview" }), true);
  assert.equal(calls.element.props.view, "overview");

  mounted.dispose();
  assert.equal(mounted.update({ view: "log" }), false);
  assert.equal(calls.unmountCount, 1);
});

test("the adapter can commit initial and updated React roots synchronously", () => {
  let flushCount = 0;
  const { mountReactHost, calls } = createTestHost({
    flushSync(commit) {
      flushCount += 1;
      commit();
    },
  });
  const mounted = mountReactHost({}, function TestComponent() {}, {
    view: "clock",
  });

  assert.equal(flushCount, 1);
  mounted.update({ view: "overview" });
  assert.equal(flushCount, 2);
  assert.equal(calls.element.props.view, "overview");
  mounted.dispose();
});
