import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createIntracomHostSync,
  INTRACOM_NATIVE_ENABLED,
} from "../intracom-host.js";
import { WORK_MANAGEMENT_WORKSPACE_ID } from "../workspace-identity.js";

const intracomHostSource = readFileSync(
  new URL("../intracom-host.js", import.meta.url),
  "utf8",
);

const appSource = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const portalSource = readFileSync(new URL("../apps/Intracom/portal.js", import.meta.url), "utf8");
const indexHtml = readFileSync(new URL("../../index.html", import.meta.url), "utf8");

const browserFixtureSource = readFileSync(
  new URL("./fixtures/intracom-react-foundation.js", import.meta.url),
  "utf8",
);
const browserFixtureHtml = readFileSync(
  new URL("./fixtures/intracom-react-foundation.html", import.meta.url),
  "utf8",
);
const generatedReactBundle = readFileSync(
  new URL("../apps/Intracom/ui/generated/intracom-react-host.js", import.meta.url),
  "utf8",
);

test("browser acceptance exercises the generated production React bundle", () => {
  assert.match(browserFixtureSource, /ui\/generated\/intracom-react-host\.js/);
  assert.doesNotMatch(
    browserFixtureSource,
    /ui\/mount\.js/,
    "Browser acceptance must not bypass the production React bundle.",
  );
  assert.match(browserFixtureHtml, /ui\/generated\/intracom-react-host\.css/);
});

test("the generated browser bundle does not require Node.js process.env", () => {
  assert.doesNotMatch(
    generatedReactBundle,
    /\bprocess\s*\.\s*env\b/,
    "The React production bundle must replace process.env.NODE_ENV at build time.",
  );
});

test("production host loads the self-contained React bundle and its stylesheet", () => {
  assert.match(intracomHostSource, /generated\/intracom-react-host\.js/);
  assert.match(intracomHostSource, /generated\/intracom-react-host\.css/);
  assert.doesNotMatch(
    intracomHostSource,
    /ui\/mount\.js/,
    "The production host must not import source modules with bare React dependencies.",
  );
});

test("INTRACOM production assets use a new cache version", () => {
  assert.match(
    indexHtml,
    /frontend\/app\.js\?v=[^"]*cp-intracom-ui-02a-20261203/,
  );
  assert.match(appSource, /intracom-host\.js\?v=cp-intracom-ui-02a-20261203/);
  assert.match(
    intracomHostSource,
    /REACT_BUNDLE_VERSION = "cp-intracom-ui-02a-20261203"/,
  );
  assert.match(
    intracomHostSource,
    /REACT_STYLESHEET_VERSION = "cp-intracom-ui-02a-20261203"/,
  );
  assert.ok(intracomHostSource.includes('DEMO_RENDERER_VERSION = "cp-intracom-ui-02a-20261203"'));
  assert.ok(portalSource.includes("./storage.js?v=cp-intracom-ui-02a-20261203"));
});

function makeContainer() {
  return { isConnected: true, textContent: "", dataset: {} };
}

function makeAuth(userId) {
  return { isSignedIn: true, userId };
}

function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("demo host uses the React mount adapter and preserves the existing demo mount contract", async () => {
  const container = makeContainer();
  const auth = makeAuth("demo-user");
  const module = { mountIntracom() {} };
  const mountedOptions = [];
  const sync = createIntracomHostSync({
    native: false,
    load: async () => module,
    mount: async (options) => {
      mountedOptions.push(options);
      return { ready: Promise.resolve(true), dispose() {} };
    },
  });

  assert.equal(
    await sync({
      container,
      auth,
      api: {},
      userId: "demo-user",
      workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
    }),
    true,
  );
  assert.equal(mountedOptions.length, 1);
  assert.equal(mountedOptions[0].mode, "demo");
  assert.equal(mountedOptions[0].module, module);
  assert.deepEqual(mountedOptions[0].props, { accountId: "demo-user" });
});

test("native host waits for renderer readiness and leaves native activation disabled", async () => {
  const ready = deferred();
  const container = makeContainer();
  const auth = makeAuth("native-user");
  const api = { rpc() {} };
  const module = { mountNativeIntracom() {} };
  let disposed = false;
  const sync = createIntracomHostSync({
    native: true,
    load: async () => module,
    mount: async (options) => {
      assert.equal(options.mode, "native");
      assert.deepEqual(options.props, {
        auth,
        api,
        workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
      });
      return {
        ready: ready.promise,
        dispose() {
          disposed = true;
        },
      };
    },
  });

  const pending = sync({
    container,
    auth,
    api,
    userId: "native-user",
    workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
  });
  await new Promise((resolve) => setImmediate(resolve));
  let completed = false;
  pending.then(() => {
    completed = true;
  });
  await Promise.resolve();
  assert.equal(completed, false);
  ready.resolve(true);
  assert.equal(await pending, true);
  assert.equal(disposed, false);
  assert.equal(INTRACOM_NATIVE_ENABLED, false);
});

test("changing the mounted account disposes the previous React and legacy renderer root", async () => {
  const disposed = [];
  const sync = createIntracomHostSync({
    native: false,
    load: async () => ({ mountIntracom() {} }),
    mount: async ({ props }) => ({
      ready: Promise.resolve(true),
      dispose() {
        disposed.push(props.accountId);
      },
    }),
  });
  const firstAuth = makeAuth("first-user");
  const secondAuth = makeAuth("second-user");

  assert.equal(
    await sync({
      container: makeContainer(),
      auth: firstAuth,
      userId: "first-user",
      workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
    }),
    true,
  );
  assert.equal(
    await sync({
      container: makeContainer(),
      auth: secondAuth,
      userId: "second-user",
      workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
    }),
    true,
  );
  assert.deepEqual(disposed, ["first-user"]);
});

test("a session change during module loading prevents mounting", async () => {
  const pendingModule = deferred();
  const auth = makeAuth("changing-user");
  const container = makeContainer();
  let mountCount = 0;
  const sync = createIntracomHostSync({
    native: false,
    load: () => pendingModule.promise,
    mount: async () => {
      mountCount += 1;
      return { dispose() {} };
    },
  });

  const pending = sync({
    container,
    auth,
    userId: "changing-user",
    workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
  });
  await new Promise((resolve) => setImmediate(resolve));
  auth.isSignedIn = false;
  pendingModule.resolve({ mountIntracom() {} });
  assert.equal(await pending, false);
  assert.equal(mountCount, 0);
});

test("mount failures release the host and preserve the existing retry message", async () => {
  const container = makeContainer();
  const auth = makeAuth("failed-user");
  const sync = createIntracomHostSync({
    native: false,
    load: async () => ({ mountIntracom() {} }),
    mount: async () => {
      throw new Error("component mount failed");
    },
  });

  assert.equal(
    await sync({
      container,
      auth,
      userId: "failed-user",
      workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
    }),
    false,
  );
  assert.match(container.textContent, /INTRACOM could not load/);
  assert.equal(container.dataset.icErrorStage, "react-host");
  assert.match(container.textContent, /Retry INTRACOM/);
});

function makeDomContainer() {
  function makeNode(tagName) {
    return {
      tagName,
      children: [],
      attributes: {},
      dataset: {},
      handlers: {},
      _textContent: "",
      setAttribute(name, value) {
        this.attributes[name] = value;
      },
      addEventListener(name, handler) {
        this.handlers[name] = handler;
      },
      append(...nodes) {
        this.children.push(...nodes);
      },
      get textContent() {
        if (this._textContent) return this._textContent;
        return this.children.map((child) => child.textContent).join(" ");
      },
      set textContent(value) {
        this._textContent = String(value);
        this.children = [];
      },
    };
  }

  const container = makeNode("div");
  container.isConnected = true;
  container.ownerDocument = { createElement: makeNode };
  container.replaceChildren = (...nodes) => {
    container._textContent = "";
    container.children = nodes;
  };
  return container;
}

test("a failed host mount exposes retry and a later attempt recovers", async () => {
  const container = makeDomContainer();
  const auth = makeAuth("retry-user");
  let attempts = 0;
  const sync = createIntracomHostSync({
    native: false,
    load: async () => ({ mountIntracom() {} }),
    mount: async ({ container: target }) => {
      attempts += 1;
      if (attempts === 1) throw new Error("temporary mount failure");
      target.textContent = "Recovered after retry";
      return { ready: Promise.resolve(true), dispose() {} };
    },
  });

  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    assert.equal(
      await sync({
        container,
        auth,
        userId: "retry-user",
        workspaceId: WORK_MANAGEMENT_WORKSPACE_ID,
      }),
      false,
    );
    assert.equal(container.dataset.icErrorStage, "react-host");

    const retryButton = container.children[0].children[1];
    assert.equal(retryButton.attributes["data-ic-retry"], "");
    retryButton.handlers.click();
    await new Promise((resolve) => setImmediate(resolve));

    assert.equal(attempts, 2);
    assert.equal(container.textContent, "Recovered after retry");
    assert.equal(container.dataset.icErrorStage, undefined);
  } finally {
    console.error = originalConsoleError;
  }
});
