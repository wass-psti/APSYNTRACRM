import { showApplicationLoading } from "./board/presentation/loading.js?v=cp-crm-splash-02";
// Native React mode is enabled after the approved ordinary-posting roster was applied.
import { WORK_MANAGEMENT_WORKSPACE_ID } from "./workspace-identity.js";

export const INTRACOM_NATIVE_ENABLED = true;

const REACT_STYLESHEET_VERSION =
  "cp-intracom-06a2-20261210-notifications-cp-crm-notifications-01a-host-20261210-cp-crm-app-sidebar-01i-cp-platform-initial-render-01b-cp-crm-fluid-layout-01d";
const REACT_BUNDLE_VERSION =
  "cp-intracom-06a2-20261210-notifications-cp-crm-notifications-01a-host-20261210-cp-crm-app-sidebar-01i-cp-platform-initial-render-01b-cp-ic-feed-latest-01";

async function loadReactStylesheet(container) {
  const doc = container.ownerDocument;
  if (!doc?.head || typeof doc.createElement !== "function") {
    throw new Error("The INTRACOM document head is unavailable.");
  }

  const href = new URL(
    "./apps/Intracom/ui/generated/intracom-react-host.css?v=" +
      REACT_STYLESHEET_VERSION,
    import.meta.url,
  ).href;

  let link = doc.querySelector("link[data-ic-react-styles]");
  if (link?.sheet && link.dataset.icReactStyles === "ready") return;
  if (link?.dataset.icReactStyles === "loading" && link.__icReady) {
    await link.__icReady;
    return;
  }
  if (link) link.remove();

  link = doc.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  link.dataset.icReactStyles = "loading";

  const ready = new Promise((resolve, reject) => {
    link.addEventListener(
      "load",
      () => {
        link.dataset.icReactStyles = "ready";
        resolve();
      },
      { once: true },
    );
    link.addEventListener(
      "error",
      () => {
        link.dataset.icReactStyles = "failed";
        link.remove();
        reject(
          new Error("INTRACOM design system stylesheet could not be loaded."),
        );
      },
      { once: true },
    );
  });

  link.__icReady = ready;
  doc.head.append(link);
  await ready;
}

async function mountReactHost({ container, module, mode, props, onStage }) {
  onStage?.("react-stylesheet");
  await loadReactStylesheet(container);

  onStage?.("react-runtime");
  const { mountIntracomReactHost } = await import(
    "./apps/Intracom/ui/generated/intracom-react-host.js?v=" +
      REACT_BUNDLE_VERSION
  );

  onStage?.("react-root");
  return mountIntracomReactHost(container, { module, mode, props });
}

function stageDescription(stage) {
  const descriptions = {
    "react-host": "the INTRACOM React host",
    "react-stylesheet": "the INTRACOM design system stylesheet",
    "react-runtime": "the React runtime bundle",
    "react-root": "the React application mount",
    "renderer-ready": "the INTRACOM React application",
  };
  return descriptions[stage] || "application initialization";
}

function renderFailure(container, stage, error, onRetry) {
  if (container.dataset) {
    container.dataset.icErrorStage = stage;
    container.dataset.icErrorName = error?.name || "Error";
  }

  const doc = container.ownerDocument;
  const message =
    "INTRACOM could not load during " + stageDescription(stage) + ".";

  if (
    !doc ||
    typeof doc.createElement !== "function" ||
    typeof container.replaceChildren !== "function"
  ) {
    container.textContent = message + " Select Retry INTRACOM to try again.";
    return;
  }

  const panel = doc.createElement("section");
  panel.className = "ic-host-error";
  panel.setAttribute("role", "alert");
  panel.setAttribute("aria-live", "assertive");

  const description = doc.createElement("p");
  description.textContent = message;

  const retry = doc.createElement("button");
  retry.type = "button";
  retry.textContent = "Retry INTRACOM";
  retry.setAttribute("data-ic-retry", "");
  retry.addEventListener("click", onRetry, { once: true });

  panel.append(description, retry);
  container.replaceChildren(panel);
}

export function createIntracomHostSync({
  native = INTRACOM_NATIVE_ENABLED,
  load = () => Promise.resolve(null),
  mount = mountReactHost,
} = {}) {
  let active = null;

  function dispose() {
    const previous = active;
    active = null;
    try {
      previous?.mounted?.dispose();
    } catch (error) {
      console.error("[INTRACOM] Renderer disposal failed", error);
    }
  }

  function sync({
    container = null,
    auth,
    api,
    userId,
    workspaceId,
    realtime,
    initialView,
    onNavigation,
  } = {}) {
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
      active.api === api &&
      active.realtime === realtime
    ) {
      return active.ready;
    }

    dispose();

    const request = {
      container,
      auth,
      api,
      userId,
      workspaceId,
      realtime,
      initialView,
      onNavigation,
    };
    const current = {
      ...request,
      mounted: null,
      ready: null,
      stage: "react-host",
      navigation: { pending: initialView || null, select: null },
    };
    active = current;
    showApplicationLoading(container);

    const valid = () =>
      active === current &&
      container.isConnected &&
      auth.isSignedIn &&
      auth.userId === userId;

    const onStage = (stage) => {
      if (valid()) current.stage = stage;
    };

    current.ready = Promise.resolve()
      .then(async () => {
        current.stage = "react-host";
        const module = await load();
        if (!valid()) return false;

        current.stage = "react-host";
        const mounted = await mount({
          container,
          module,
          mode: native ? "native" : "demo",
          props: native
            ? {
                auth,
                api,
                workspaceId,
                realtime,
                ...(onNavigation || initialView
                  ? {
                      navigation: current.navigation,
                      onNavigation: (data) => {
                        if (valid())
                          onNavigation?.(data, { userId, workspaceId });
                      },
                    }
                  : {}),
              }
            : { accountId: userId },
          onStage,
        });

        if (!valid()) {
          mounted?.dispose();
          return false;
        }

        current.mounted = mounted;
        current.stage = "renderer-ready";
        if (mounted?.ready) await mounted.ready;

        if (!valid()) return false;
        if (container.dataset) {
          delete container.dataset.icErrorStage;
          delete container.dataset.icErrorName;
        }
        return true;
      })
      .catch((error) => {
        if (!valid()) return false;

        const failedStage = current.stage;
        console.error("[INTRACOM] Initialization failed", {
          stage: failedStage,
          error,
        });
        dispose();

        renderFailure(container, failedStage, error, () => {
          if (!container.isConnected || active) return;
          void sync(request);
        });
        return false;
      });

    return current.ready;
  }
  sync.select = ({ view, userId, workspaceId } = {}) => {
    if (
      !native ||
      !active?.container.isConnected ||
      !active.auth.isSignedIn ||
      active.auth.userId !== userId ||
      active.userId !== userId ||
      active.workspaceId !== workspaceId
    )
      return null;
    if (active.navigation.select) return active.navigation.select(view);
    active.navigation.pending = view;
    return true;
  };
  return sync;
}

export const syncIntracom = createIntracomHostSync();
