import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createTradeLinkReactSync } from "../tradelink-react-host.js";
import { renderTradeLinkDraftLineItem } from "../tradelink-draft-workspace.js";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

function createContainer() {
  return {
    isConnected: true,
    dataset: {},
    textContent: "",
    ownerDocument: {
      activeElement: null,
      defaultView: {
        scrollX: 0,
        scrollY: 0,
        scrollTo() {}
      }
    },
    contains() {
      return false;
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    }
  };
}

test("TradeLink React host mounts once and skips unchanged snapshots", async () => {
  const container = createContainer();
  const mounts = [];
  const sync = createTradeLinkReactSync({
    load: async () => ({ name: "TradeLink React bundle" }),
    mount: async (module, target, props) => {
      const instance = {
        module,
        target,
        props,
        disposed: false
      };
      mounts.push(instance);
      return {
        ready: Promise.resolve(true),
        update(nextProps) {
          instance.props = nextProps;
          return true;
        },
        dispose() {
          instance.disposed = true;
        }
      };
    }
  });

  const context = {
    container,
    userId: "user-1",
    workspaceId: "workspace-1",
    html: "<main>Quotation</main>",
    screen: "drafts"
  };

  assert.equal(await sync(context), true);
  assert.equal(container.dataset.tlReactState, "ready");
  assert.equal(container.dataset.tlRenderer, "react");
  assert.equal(mounts.length, 1);

  assert.equal(await sync(context), true);
  assert.equal(mounts.length, 1);
});

test("TradeLink React host remounts changed snapshots and preserves route identity", async () => {
  const container = createContainer();
  const mounts = [];
  const sync = createTradeLinkReactSync({
    load: async () => ({ name: "TradeLink React bundle" }),
    mount: async (module, target, props) => {
      const instance = { props, disposed: false };
      mounts.push(instance);
      return {
        ready: Promise.resolve(true),
        dispose() {
          instance.disposed = true;
        }
      };
    }
  });

  const base = {
    container,
    userId: "user-1",
    workspaceId: "workspace-1",
    screen: "drafts"
  };

  assert.equal(await sync({ ...base, html: "first" }), true);
  assert.equal(await sync({ ...base, html: "second" }), true);
  assert.equal(mounts.length, 2);
  assert.equal(mounts[0].disposed, true);
  assert.equal(mounts[1].props.html, "second");

  assert.equal(await sync({
    ...base,
    workspaceId: "workspace-2",
    html: "third"
  }), true);
  assert.equal(mounts.length, 3);
  assert.equal(mounts[1].disposed, true);
  assert.equal(mounts[2].props.html, "third");

  await sync({ container: null });
  assert.equal(mounts[2].disposed, true);
  assert.equal(container.dataset.tlReactState, undefined);
});

test("TradeLink React host ignores a bundle load after the route is disposed", async () => {
  const container = createContainer();
  let releaseBundle;
  let mountCount = 0;
  const sync = createTradeLinkReactSync({
    load: () => new Promise(resolve => {
      releaseBundle = resolve;
    }),
    mount: async () => {
      mountCount += 1;
      return { ready: Promise.resolve(true), dispose() {} };
    }
  });

  const pending = sync({
    container,
    userId: "user-1",
    workspaceId: "workspace-1",
    html: "<main>Quotation</main>"
  });

  await sync({ container: null });
  releaseBundle({ name: "late bundle" });

  assert.equal(await pending, false);
  assert.equal(mountCount, 0);
});

test("TradeLink React host falls back to the existing renderer when mounting fails", async () => {
  const container = createContainer();
  const fallbackCalls = [];
  const originalConsoleError = console.error;
  console.error = () => {};

  try {
    const sync = createTradeLinkReactSync({
      load: async () => ({}),
      mount: async () => {
        throw new Error("fixture mount failure");
      },
      renderFallback(target, html) {
        fallbackCalls.push({ target, html });
        target.dataset.tlReactState = "fallback";
        target.dataset.tlRenderer = "legacy-fallback";
      }
    });

    assert.equal(await sync({
      container,
      userId: "user-1",
      workspaceId: "workspace-1",
      html: "<main>Quotation</main>"
    }), false);

    assert.equal(fallbackCalls.length, 1);
    assert.equal(fallbackCalls[0].html, "<main>Quotation</main>");
    assert.equal(container.dataset.tlReactState, "fallback");
    assert.equal(container.dataset.tlRenderer, "legacy-fallback");
  } finally {
    console.error = originalConsoleError;
  }
});

test("blank TradeLink line identifiers stay stable across React snapshots", () => {
  const first = renderTradeLinkDraftLineItem({}, "quotation", "PHP", 0);
  const second = renderTradeLinkDraftLineItem({}, "quotation", "PHP", 0);
  const lineId = markup => markup.match(/name="lineId" value="([^"]+)"/)?.[1];

  assert.equal(lineId(first), "tl-quotation-line-0");
  assert.equal(lineId(first), lineId(second));
});

test("TradeLink application DOM is rendered by React components", () => {
  const app = read("../apps/TradeLink/ui/TradeLinkApp.js");
  const mount = read("../apps/TradeLink/ui/mount.js");
  const styles = read("../apps/TradeLink/ui/styles.css");

  assert.match(app, /from "react"/);
  assert.match(app, /new globalThis\.DOMParser\(\)/);
  assert.match(app, /data-tl-renderer/);
  assert.match(app, /TradeLinkDocumentEditor/);
  assert.match(app, /quotation-editor/);
  assert.doesNotMatch(app, /dangerouslySetInnerHTML/);
  assert.match(mount, /createRoot\(container\)/);
  assert.match(mount, /flushSync/);
  assert.match(styles, /tl-react-quotation-editor/);
  assert.match(styles, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
});

test("main TradeLink route hands the complete application to the React root", () => {
  const app = read("../../app.js");

  assert.match(app, /syncTradeLinkReact/);
  assert.match(app, /tradeLinkReactMarkup=renderTradeLinkApplication/);
  assert.match(app, /id="tradelink-react-host"/);
  assert.match(app, /data-tl-react-host/);
  assert.match(app, /tradeLinkReactAppliedMarkup/);
  assert.match(app, /mountTradeLinkTabMotion\(root\)/);
});

test("Cloudflare packaging includes the generated TradeLink React runtime", () => {
  const packageScript = read("../../../scripts/package-cloudflare-assets.mjs");
  const buildScript = read("../../../scripts/build-tradelink-react-host.mjs");

  assert.match(packageScript, /frontend\/apps\/TradeLink\/ui\/generated\/tradelink-react-host\.js/);
  assert.match(packageScript, /frontend\/apps\/TradeLink\/ui\/generated\/tradelink-react-host\.css/);
  assert.match(packageScript, /build-tradelink-react-host\.mjs/);
  assert.match(buildScript, /mountTradeLinkReactHost/);
  assert.match(buildScript, /quotation-editor/);
});
