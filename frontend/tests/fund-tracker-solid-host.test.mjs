import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createFundTrackerRegistrySolidHost } from "../fund-tracker-solid-host.js";
function fixture() {
  const attributes = new Map();
  const controls = [
    {
      tagName: "TEXTAREA",
      type: "textarea",
      id: "frt-gm-remarks",
      name: "",
      dataset: {},
      value: "",
      checked: false,
      multiple: false,
      hasAttribute: (name) => name === "data-frt-approval-remarks",
      setSelectionRange() {},
    },
  ];
  const container = {
    isConnected: true,
    innerHTML: "native fallback",
    querySelector: () => null,
    querySelectorAll: () => controls,
    hasAttribute: (name) => attributes.has(name),
    setAttribute: (name, value) => attributes.set(name, value),
    removeAttribute: (name) => attributes.delete(name),
  };
  const detailResult = { status: "PASS", detail: { title: "Synthetic" } };
  const props = {
    container,
    result: { status: "PASS" },
    model: {},
    detailResult,
    selectedRequestId: "request",
    view: "tracker",
    auth: { isSignedIn: true, userId: "user" },
    api: {},
    userId: "user",
    workspaceId: "workspace",
  };
  return { container, attributes, controls, props };
}
test("SolidJS host lazily loads one bundle and disposes a signed mount exactly once", async () => {
  const { container, attributes, controls, props } = fixture();
  let loads = 0,
    mounts = 0,
    disposals = 0;
  const host = createFundTrackerRegistrySolidHost({
    loadHost: async () => {
      loads += 1;
      return {
        mountFundTrackerHost: (element, received) => {
          assert.equal(element.innerHTML, "");
          assert.equal(received.model, props.model);
          assert.equal(received.detailResult, props.detailResult);
          assert.equal(received.selectedRequestId, props.selectedRequestId);
          assert.equal(received.view, props.view);
          mounts += 1;
          element.querySelector = () => ({});
          return { dispose: () => (disposals += 1) };
        },
      };
    },
  });
  assert.equal(host.mount(props), false);
  assert.deepEqual(await Promise.all([host.prepare(), host.prepare()]), [
    true,
    true,
  ]);
  assert.equal(loads, 1);
  assert.equal(host.mount(props), true);
  assert.equal(attributes.get("data-frt-solid-root"), "true");
  assert.equal(host.mount(props), true);
  assert.equal(mounts, 1);
  controls[0].value = "Lifecycle draft";
  host.dispose();
  host.dispose();
  assert.equal(disposals, 1);
  assert.equal(container.innerHTML, "native fallback");
  assert.equal(controls[0].value, "Lifecycle draft");
  assert.equal(attributes.has("data-frt-solid-root"), false);
  assert.equal(container.isConnected, true);
});
test("Solid host preserves the React dashboard loader across state updates", async () => {
  const { props } = fixture();
  let received;
  let initialLoader;
  const host = createFundTrackerRegistrySolidHost({
    loadHost: async () => ({
      mountFundTrackerHost(element, initial) {
        assert.equal(typeof initial.loadReactDashboard, "function");
        initialLoader = initial.loadReactDashboard;
        element.querySelector = () => ({});
        return {
          update(next) {
            received = next;
            return true;
          },
          dispose() {},
        };
      },
    }),
  });
  await host.prepare();
  assert.equal(host.mount(props), true);
  assert.equal(
    host.mount({ ...props, result: { ...props.result, revision: 2 } }),
    true,
  );
  assert.equal(received.loadReactDashboard, initialLoader);
});

test("blocked, unsigned, busy and disconnected snapshots retain the native compatibility path", async () => {
  const { container, props } = fixture();
  let mounts = 0;
  const host = createFundTrackerRegistrySolidHost({
    loadHost: async () => ({
      mountFundTrackerHost: () => {
        mounts += 1;
      },
    }),
  });
  await host.prepare();
  assert.equal(host.mount({ ...props, result: { status: "BLOCKED" } }), false);
  assert.equal(host.mount({ ...props, auth: { isSignedIn: false } }), false);
  assert.equal(host.mount({ ...props, busy: true }), false);
  container.isConnected = false;
  assert.equal(host.mount(props), false);
  assert.equal(mounts, 0);
});
test("an unavailable SolidJS bundle leaves the existing native fallback untouched", async () => {
  const { container, props } = fixture();
  const host = createFundTrackerRegistrySolidHost({
    loadHost: async () => {
      throw new Error("unavailable");
    },
  });
  assert.equal(await host.prepare(), false);
  assert.equal(host.mount(props), false);
  assert.equal(container.innerHTML, "native fallback");
});

test("Solid host exposes readiness after the application component mounts", () => {
  const mount = readFileSync(
    new URL("../apps/FundTracker/ui/mount.tsx", import.meta.url),
    "utf8",
  );
  assert.match(mount, /const ready = new Promise<boolean>/);
  assert.match(mount, /onReady: \(\) => \{/);
  assert.match(mount, /resolveReady\(true\)/);
  assert.match(mount, /return \{ \.\.\.mounted, ready \}/);
});

test("Solid host mounts the manual view and restores its native fallback on disposal", async () => {
  const { container, props } = fixture();
  let received = null,
    disposals = 0;
  const host = createFundTrackerRegistrySolidHost({
    loadHost: async () => ({
      mountFundTrackerHost(element, next) {
        received = next;
        element.innerHTML =
          "<section data-frt-solid-manual>Solid manual</section>";
        element.querySelector = (selector) =>
          selector === "[data-frt-solid-manual]" ? {} : null;
        return {
          dispose() {
            disposals += 1;
            element.innerHTML = "";
          },
        };
      },
    }),
  });
  await host.prepare();
  assert.equal(host.mount({ ...props, view: "manual" }), true);
  assert.equal(received.view, "manual");
  assert.equal(container.hasAttribute("data-frt-solid-root"), true);
  host.dispose();
  assert.equal(disposals, 1);
  assert.equal(container.innerHTML, "native fallback");
});

test("Solid host mounts the React executive dashboard view", async () => {
  const { container, props } = fixture();
  let received = null;
  const host = createFundTrackerRegistrySolidHost({
    loadHost: async () => ({
      mountFundTrackerHost(element, next) {
        received = next;
        element.innerHTML =
          "<section data-frt-react-executive-host>React executive</section>";
        element.querySelector = (selector) =>
          selector === "[data-frt-react-executive-host]" ? {} : null;
        return {
          dispose() {
            element.innerHTML = "";
          },
        };
      },
    }),
  });
  await host.prepare();
  assert.equal(host.mount({ ...props, view: "executive" }), true);
  assert.equal(received.view, "executive");
  host.dispose();
  assert.equal(container.innerHTML, "native fallback");
});

test("Solid host mounts the OPEX analytics view", async () => {
  const { container, props } = fixture();
  let received = null,
    disposals = 0;
  const host = createFundTrackerRegistrySolidHost({
    loadHost: async () => ({
      mountFundTrackerHost(element, next) {
        received = next;
        element.innerHTML = "<section data-frt-solid-opex>Solid OPEX</section>";
        element.querySelector = (selector) =>
          selector === "[data-frt-solid-opex]" ? {} : null;
        return {
          dispose() {
            disposals += 1;
            element.innerHTML = "";
          },
        };
      },
    }),
  });
  await host.prepare();
  assert.equal(host.mount({ ...props, view: "opex" }), true);
  assert.equal(received.view, "opex");
  host.dispose();
  assert.equal(disposals, 1);
  assert.equal(container.innerHTML, "native fallback");
});

test("Solid host mounts the React registry host marker", async () => {
  const { container, props } = fixture();
  const host = createFundTrackerRegistrySolidHost({
    loadHost: async () => ({
      mountFundTrackerHost(element) {
        element.innerHTML = "<div data-frt-react-registry-host></div>";
        element.querySelector = (selector) =>
          selector === "[data-frt-react-registry-host]" ? {} : null;
        return {
          dispose() {
            element.innerHTML = "";
          },
        };
      },
    }),
  });
  await host.prepare();
  assert.equal(host.mount(props), true);
  host.dispose();
  assert.equal(container.innerHTML, "native fallback");
});
