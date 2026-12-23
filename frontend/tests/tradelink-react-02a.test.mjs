import assert from "node:assert/strict";
import { test } from "node:test";
import { createTradeLinkReactSync } from "../tradelink-react-host.js";
import {
  initialTradeLinkDraftView,
  resetTradeLinkDraftForm,
  renderTradeLinkDraftLineItem,
  renderTradeLinkDraftWorkspace,
  insertTradeLinkDraftLine,
  moveTradeLinkDraftLine,
  removeTradeLinkDraftLine
} from "../tradelink-draft-workspace.js";
import { TRADELINK_BOARD_ID } from "../tradelink-board-items.js";
import { mountTradeLinkTabMotion } from "../tradelink-application.js";

function createContainer() {
  const document = {
    activeElement: null,
    defaultView: {
      scrollX: 0,
      scrollY: 0,
      scrollTo() {}
    }
  };

  return {
    isConnected: true,
    dataset: {},
    ownerDocument: document,
    scrollLeft: 0,
    scrollTop: 0,
    textContent: "",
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

test("TradeLink React host keeps one root mounted for same-session updates", async () => {
  const container = createContainer();
  const mountedInstances = [];
  let mountCount = 0;
  let updateCount = 0;
  let disposeCount = 0;

  const sync = createTradeLinkReactSync({
    load: async () => ({ mountTradeLinkReactHost() {} }),
    mount: async (_module, _container, props) => {
      mountCount += 1;
      const instance = {
        props,
        ready: Promise.resolve(true),
        update(nextProps) {
          updateCount += 1;
          this.props = nextProps;
          return true;
        },
        dispose() {
          disposeCount += 1;
        }
      };
      mountedInstances.push(instance);
      return instance;
    },
    renderFallback() {
      assert.fail("The known-good fallback must not be used for a successful mount.");
    }
  });

  assert.equal(await sync({
    container,
    html: "<main>First view</main>",
    screen: "drafts:document-1:1",
    userId: "user-1",
    workspaceId: "workspace-1"
  }), true);

  assert.equal(container.dataset.tlRenderer, "react");
  assert.equal(container.dataset.tlReactState, "ready");

  assert.equal(await sync({
    container,
    html: "<main>Updated view</main>",
    screen: "drafts:document-1:1",
    userId: "user-1",
    workspaceId: "workspace-1"
  }), true);

  assert.equal(mountCount, 1);
  assert.equal(updateCount, 1);
  assert.equal(disposeCount, 0);
  assert.equal(mountedInstances[0].props.html, "<main>Updated view</main>");

  await sync({
    container,
    html: "<main>Another document</main>",
    screen: "drafts:document-2:1",
    userId: "user-1",
    workspaceId: "workspace-1"
  });

  assert.equal(mountCount, 1);
  assert.equal(updateCount, 2);

  await sync({
    container,
    html: "<main>New signed identity</main>",
    screen: "drafts:document-2:1",
    userId: "user-2",
    workspaceId: "workspace-1"
  });

  assert.equal(mountCount, 2);
  assert.equal(disposeCount, 1);

  sync.dispose();
  sync.dispose();
  assert.equal(disposeCount, 2);
});

test("TradeLink React host ignores a stale first render when newer markup arrives", async () => {
  const container = createContainer();
  let releaseFirstLoad;
  let loadCount = 0;
  let mountProps = null;

  const sync = createTradeLinkReactSync({
    load: () => {
      loadCount += 1;
      if (loadCount === 1) {
        return new Promise(resolve => {
          releaseFirstLoad = resolve;
        });
      }
      return Promise.resolve({ ready: true });
    },
    mount: async (_module, _container, props) => {
      mountProps = props;
      return {
        ready: Promise.resolve(true),
        update() {
          return true;
        },
        dispose() {}
      };
    },
    renderFallback() {
      assert.fail("A stale render must not trigger the fallback.");
    }
  });

  const first = sync({
    container,
    html: "Old markup",
    screen: "drafts",
    userId: "user-1",
    workspaceId: "workspace-1"
  });

  const latest = sync({
    container,
    html: "Latest markup",
    screen: "drafts",
    userId: "user-1",
    workspaceId: "workspace-1"
  });

  releaseFirstLoad({ ready: true });
  assert.equal(await first, false);
  assert.equal(await latest, true);
  assert.equal(mountProps.html, "Latest markup");
  assert.equal(container.dataset.tlRenderer, "react");
});

test("TradeLink React host falls back to the existing renderer on bundle failure", async () => {
  const container = createContainer();
  let fallbackMarkup = null;
  const originalConsoleError = console.error;
  console.error = () => {};

  try {
    const sync = createTradeLinkReactSync({
      load: async () => {
        throw new Error("Bundle unavailable");
      },
      mount: async () => {
        assert.fail("Mount must not run when the bundle cannot load.");
      },
      renderFallback(target, html) {
        fallbackMarkup = html;
        target.dataset.tlReactState = "fallback";
        target.dataset.tlRenderer = "legacy-fallback";
      }
    });

    assert.equal(await sync({
      container,
      html: "<main>Known-good content</main>",
      screen: "drafts",
      userId: "user-1",
      workspaceId: "workspace-1"
    }), false);

    assert.equal(fallbackMarkup, "<main>Known-good content</main>");
    assert.equal(container.dataset.tlRenderer, "legacy-fallback");
    assert.equal(container.dataset.tlReactState, "fallback");
  } finally {
    console.error = originalConsoleError;
  }
});


test("new TradeLink line items receive UUIDs once and retain supplied identities", () => {
  function lineId(markup) {
    const match = markup.match(/name="lineId" value="([^"]+)"/);
    assert.ok(match, "Each line item must render its stable identifier.");
    return match[1];
  }

  const draft = initialTradeLinkDraftView("quotation");
  assert.match(draft.draftLineId, /^[0-9a-f-]{36}$/i);

  const first = lineId(renderTradeLinkDraftLineItem(
    { id: draft.draftLineId, description: "First item" }, "quotation", "PHP", 0
  ));
  const repeated = lineId(renderTradeLinkDraftLineItem(
    { id: draft.draftLineId, description: "First item" }, "quotation", "PHP", 0
  ));
  const nextRow = lineId(renderTradeLinkDraftLineItem(
    { id: "11111111-1111-4111-8111-111111111111", description: "Second item" },
    "quotation", "PHP", 1
  ));
  const generated = lineId(renderTradeLinkDraftLineItem(
    { id: "", description: "Generated item" }, "quotation", "PHP", 0
  ));
  const savedId = lineId(renderTradeLinkDraftLineItem(
    { id: "saved-line-42", description: "Saved item" }, "quotation", "PHP", 0
  ));
  const reset = resetTradeLinkDraftForm(draft);

  assert.equal(first, draft.draftLineId);
  assert.equal(first, repeated);
  assert.notEqual(first, nextRow);
  assert.match(generated, /^[0-9a-f-]{36}$/i);
  assert.equal(savedId, "saved-line-42");
  assert.match(reset.draftLineId, /^[0-9a-f-]{36}$/i);
  assert.notEqual(reset.draftLineId, draft.draftLineId);
});

test("initial draft line UUID survives workspace rerender and line mutations", () => {
  const workspaceId = "11111111-1111-4111-8111-111111111111";
  const detail = {
    board: {
      id: TRADELINK_BOARD_ID,
      workspace_id: workspaceId,
      name: "TradeLink",
      status: "active",
      description: "[APSYNTRA:MODULE:tradelink:v1]"
    }
  };
  const view = initialTradeLinkDraftView("quotation");
  const lineIds = markup => [
    ...markup.matchAll(/name="lineId" value="([^"]+)"/g)
  ].map(match => match[1]);
  const render = draftView => renderTradeLinkDraftWorkspace({
    detail,
    workspaceId,
    view: draftView,
    canManage: true
  });

  const initialId = view.draftLineId;
  assert.match(initialId, /^[0-9a-f-]{36}$/i);
  assert.deepEqual(lineIds(render(view)), [initialId]);
  assert.deepEqual(lineIds(render(view)), [initialId]);

  const secondId = "22222222-2222-4222-8222-222222222222";
  const added = insertTradeLinkDraftLine(
    [{ id: initialId, description: "First item" }],
    { id: secondId, description: "Second item" },
    initialId
  );
  assert.deepEqual(lineIds(render({ ...view, lineDrafts: added })), [
    initialId,
    secondId
  ]);

  const moved = moveTradeLinkDraftLine(added, secondId, "up");
  assert.deepEqual(lineIds(render({ ...view, lineDrafts: moved })), [
    secondId,
    initialId
  ]);

  const removed = removeTradeLinkDraftLine(moved, secondId, {
    id: "33333333-3333-4333-8333-333333333333",
    kind: "item"
  });
  assert.deepEqual(lineIds(render({ ...view, lineDrafts: removed })), [
    initialId
  ]);

  const reset = resetTradeLinkDraftForm(view, "quotation");
  assert.notEqual(reset.draftLineId, initialId);
});


test("TradeLink tab motion listeners mount only once on a persistent React root", () => {
  const counts = { scroll: 0, toggle: 0 };
  const selectedTab = {
    dataset: { tlTab: "documents" },
    classList: { toggle() {} },
    getBoundingClientRect() {
      return { left: 10, top: 5, width: 100, height: 24 };
    }
  };
  const indicator = {
    hidden: true,
    style: {},
    getAnimations() {
      return [];
    }
  };
  const manual = {
    addEventListener(type) {
      if (type === "toggle") counts.toggle += 1;
    }
  };
  const nav = {
    dataset: {},
    scrollLeft: 0,
    scrollTop: 0,
    getBoundingClientRect() {
      return { left: 0, top: 0 };
    },
    querySelector(selector) {
      if (selector === ".tl-reference-manual[open] > summary") return null;
      if (selector === ':scope > a[data-tl-tab][aria-current="page"]') return selectedTab;
      if (selector === ".tl-reference-active-indicator") return indicator;
      if (selector === ".tl-reference-manual") return manual;
      return null;
    },
    querySelectorAll() {
      return [selectedTab];
    },
    addEventListener(type) {
      if (type === "scroll") counts.scroll += 1;
    },
    removeAttribute() {}
  };
  const container = {
    querySelector(selector) {
      return selector === ".tl-reference-portal-links" ? nav : null;
    }
  };

  mountTradeLinkTabMotion(container);
  mountTradeLinkTabMotion(container);

  assert.equal(counts.scroll, 1);
  assert.equal(counts.toggle, 1);
  assert.equal(nav.dataset.motionMounted, "true");
});


test("TradeLink line item updates are immutable and preserve stable identity", () => {
  const original = [{ id: "line-a" }, { id: "line-b" }];
  const inserted = insertTradeLinkDraftLine(original, { id: "line-c" }, "line-a");

  assert.deepEqual(original.map(line => line.id), ["line-a", "line-b"]);
  assert.deepEqual(inserted.map(line => line.id), ["line-a", "line-c", "line-b"]);
  assert.equal(insertTradeLinkDraftLine(inserted, { id: "line-c" }), null);

  const moved = moveTradeLinkDraftLine(inserted, "line-c", "down");
  assert.deepEqual(moved.map(line => line.id), ["line-a", "line-b", "line-c"]);
  assert.equal(moveTradeLinkDraftLine(moved, "line-a", "up"), null);
  assert.equal(moveTradeLinkDraftLine(moved, "missing", "down"), null);

  const removed = removeTradeLinkDraftLine(moved, "line-b", { id: "unused" });
  assert.deepEqual(removed.map(line => line.id), ["line-a", "line-c"]);
  assert.equal(removeTradeLinkDraftLine(moved, "missing", { id: "unused" }), null);

  const replacement = removeTradeLinkDraftLine(
    [{ id: "only-line" }],
    "only-line",
    { id: "blank-line", kind: "item" }
  );
  assert.deepEqual(replacement, [{ id: "blank-line", kind: "item" }]);
});
