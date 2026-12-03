// Native activation remains deliberately disabled until its separate release gate.
import { WORK_MANAGEMENT_WORKSPACE_ID } from "./workspace-identity.js";

export const INTRACOM_NATIVE_ENABLED = false;

async function loadReactStylesheet(container) {
  const doc = container.ownerDocument;
  const href = new URL(
    "./apps/Intracom/ui/generated/intracom-react-host.css?v=cp-intracom-ui-01b-20261203",
    import.meta.url,
  ).href;
  let link = doc.querySelector("link[data-ic-react-styles]");

  if (link?.sheet) return;
  if (!link) {
    link = doc.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.icReactStyles = "true";
  }

  const ready = new Promise((resolve, reject) => {
    link.addEventListener("load", resolve, { once: true });
    link.addEventListener(
      "error",
      () =>
        reject(
          new Error(
            "INTRACOM design system stylesheet could not be loaded.",
          ),
        ),
      { once: true },
    );
  });

  if (!link.isConnected) doc.head.append(link);
  if (link.sheet) return;
  await ready;
}

async function mountReactHost({ container, module, mode, props }) {
  await loadReactStylesheet(container);
  const { mountIntracomReactHost } = await import(
    "./apps/Intracom/ui/generated/intracom-react-host.js?v=cp-intracom-ui-01b-20261203"
  );
  return mountIntracomReactHost(container, { module, mode, props });
}

export function createIntracomHostSync({
  native = INTRACOM_NATIVE_ENABLED,
  load = () =>
    native
      ? import("./apps/Intracom/native-portal.js")
      : import("./apps/Intracom/portal.js"),
  mount = mountReactHost,
} = {}) {
  let active = null;

  function dispose() {
    const previous = active;
    active = null;
    previous?.mounted?.dispose();
  }

  return function sync(
    { container = null, auth, api, userId, workspaceId } = {},
  ) {
    if (
      !container ||
      !auth?.isSignedIn ||
      auth.userId !== userId ||
      workspaceId !== WORK_MANAGEMENT_WORKSPACE_ID
    ) {
      dispose();
      return Promise.resolve(false);
    }

    if (
      active?.container === container &&
      active.userId === userId &&
      active.workspaceId === workspaceId &&
      active.auth === auth &&
      active.api === api
    ) {
      return active.ready;
    }

    dispose();

    const current = {
      container,
      auth,
      api,
      userId,
      workspaceId,
      mounted: null,
      ready: null,
    };
    active = current;
    container.textContent = "Loading INTRACOM…";

    const valid = () =>
      active === current &&
      container.isConnected &&
      auth.isSignedIn &&
      auth.userId === userId;

    current.ready = Promise.resolve()
      .then(async () => {
        const module = await load();
        if (!valid()) return false;

        const mounted = await mount({
          container,
          module,
          mode: native ? "native" : "demo",
          props: native ? { auth, api, workspaceId } : { accountId: userId },
        });

        if (!valid()) {
          mounted?.dispose();
          return false;
        }

        current.mounted = mounted;
        if (mounted?.ready) await mounted.ready;
        return valid();
      })
      .catch(() => {
        if (valid()) {
          dispose();
          container.textContent =
            "INTRACOM could not load. Reopen the application to retry.";
        }
        return false;
      });

    return current.ready;
  };
}

export const syncIntracom = createIntracomHostSync();
