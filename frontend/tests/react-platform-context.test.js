import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  createCrmRuntime,
  CrmRuntimeProvider,
  useCrmApi,
  useCrmAuth,
  useCrmRuntime,
  useCrmWorkspace,
  useOptionalCrmRuntime,
} from "../react/platform/crm-runtime.ts";
import { createCrmReactHostAdapter } from "../react/host/mount-crm-react-host.ts";

function makeRuntime(workspaceId = "workspace-one") {
  let apiCalls = 0;
  let authCalls = 0;
  const auth = {
    isSignedIn: true,
    userId: "employee-one",
    onSessionChange() {},
    onExpired() {},
    getVerifiedUser() {
      authCalls += 1;
      return Promise.resolve({ id: "employee-one" });
    },
  };
  const api = {
    rpc() {
      apiCalls += 1;
      return Promise.resolve([]);
    },
    context() {
      apiCalls += 1;
      return Promise.resolve({});
    },
  };
  const workspace = {
    userId: "employee-one",
    workspaceId,
  };

  return {
    runtime: createCrmRuntime({ auth, api, workspace }),
    auth,
    api,
    workspace,
    getApiCalls: () => apiCalls,
    getAuthCalls: () => authCalls,
  };
}

function RuntimeProbe({ label = "", onReady }) {
  const runtime = useCrmRuntime();
  const auth = useCrmAuth();
  const api = useCrmApi();
  const workspace = useCrmWorkspace();

  return createElement(
    "output",
    {
      "data-auth-reference": String(auth === runtime.auth),
      "data-api-reference": String(api === runtime.api),
      "data-workspace-reference": String(workspace === runtime.workspace),
      "data-ready-callback": String(typeof onReady === "function"),
    },
    [label, workspace.userId, workspace.workspaceId].join("|"),
  );
}

test(
  "runtime creation preserves the existing service and workspace references",
  () => {
    const setup = makeRuntime();

    assert.strictEqual(setup.runtime.auth, setup.auth);
    assert.strictEqual(setup.runtime.api, setup.api);
    assert.strictEqual(setup.runtime.workspace, setup.workspace);
    assert.equal(setup.runtime.workspace.workspaceId, "workspace-one");
    assert.equal(setup.getApiCalls(), 0);
    assert.equal(setup.getAuthCalls(), 0);
  },
);

test(
  "the provider exposes the shared AuthClient, DomainApi, and workspace hooks",
  () => {
    const setup = makeRuntime();
    const markup = renderToStaticMarkup(
      createElement(
        CrmRuntimeProvider,
        { runtime: setup.runtime },
        createElement(RuntimeProbe, { label: "crm" }),
      ),
    );

    assert.match(markup, /data-auth-reference="true"/);
    assert.match(markup, /data-api-reference="true"/);
    assert.match(markup, /data-workspace-reference="true"/);
    assert.match(markup, /crm\|employee-one\|workspace-one/);
    assert.equal(setup.getApiCalls(), 0);
    assert.equal(setup.getAuthCalls(), 0);
  },
);

test(
  "a subsequent provider render supplies the updated workspace snapshot",
  () => {
    const first = makeRuntime("workspace-one");
    const second = makeRuntime("workspace-two");
    const render = (runtime) =>
      renderToStaticMarkup(
        createElement(
          CrmRuntimeProvider,
          { runtime },
          createElement(RuntimeProbe),
        ),
      );

    assert.match(render(first.runtime), /workspace-one/);
    assert.match(render(second.runtime), /workspace-two/);
  },
);

test("optional runtime access returns null outside the CRM host", () => {
  function OptionalProbe() {
    return createElement(
      "output",
      null,
      useOptionalCrmRuntime() === null ? "standalone" : "hosted",
    );
  }

  assert.equal(
    renderToStaticMarkup(createElement(OptionalProbe)),
    "<output>standalone</output>",
  );
});

test("required runtime access reports a missing provider clearly", () => {
  function RequiredProbe() {
    useCrmRuntime();
    return createElement("output", null, "unreachable");
  }

  assert.throws(
    () => renderToStaticMarkup(createElement(RequiredProbe)),
    /useCrmRuntime must be used inside a CrmRuntimeProvider/,
  );
});

test(
  "the CRM host adapter delegates lifecycle and wraps the component with the runtime",
  async () => {
    const setup = makeRuntime();
    const container = {};
    const mountResult = {
      ready: Promise.resolve(true),
      dispose() {},
    };
    let observed = null;

    const mountCrmReactHost = createCrmReactHostAdapter({
      mountHost(target, Component, props) {
        observed = {
          container: target,
          markup: renderToStaticMarkup(
            createElement(Component, {
              ...props,
              onReady() {},
            }),
          ),
        };
        return mountResult;
      },
    });

    const mounted = mountCrmReactHost(
      container,
      RuntimeProbe,
      setup.runtime,
      { label: "hosted" },
    );

    assert.strictEqual(mounted, mountResult);
    assert.strictEqual(observed.container, container);
    assert.match(observed.markup, /data-auth-reference="true"/);
    assert.match(observed.markup, /data-api-reference="true"/);
    assert.match(observed.markup, /data-ready-callback="true"/);
    assert.match(observed.markup, /hosted\|employee-one\|workspace-one/);
    assert.equal(await mounted.ready, true);
    assert.equal(setup.getApiCalls(), 0);
    assert.equal(setup.getAuthCalls(), 0);
  },
);
