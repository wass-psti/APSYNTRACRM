import { showApplicationLoading } from "./board/presentation/loading.js?v=cp-crm-splash-02";
import { WORK_MANAGEMENT_WORKSPACE_ID } from "./workspace-identity.js";

const STYLESHEET_VERSION =
  "cp-chatroom-01h-no-live-calls-20261209-cp-chatroom-02a2-mentions-20261210-cp-chatroom-02a3-inbox-cp-chatroom-02a4-editing-cp-crm-notifications-01a-host-20261210-ui01a-fluid-layout-01c-short-dialog-01-shared-media-01-replies-01-preferences-01-discovery-01-customization-01-polls-01-group-identity-01-albums-01";
const BUNDLE_VERSION =
  "cp-chatroom-01h-no-live-calls-20261209-cp-chatroom-02a2-mentions-20261210-cp-chatroom-02a3-inbox-cp-chatroom-02a4-editing-cp-crm-notifications-01a-host-20261210-ui01a-cp-form-dismissal-01a-shared-media-01-replies-01-preferences-01-discovery-01-customization-01-polls-01-group-identity-01-albums-01-cp-global-refresh-02d";

async function loadChatroomStylesheet(container) {
  const doc = container.ownerDocument;
  if (!doc?.head || typeof doc.createElement !== "function") {
    throw new Error("The Chatroom document head is unavailable.");
  }

  const href = new URL(
    "./apps/Chatroom/ui/generated/chatroom-react-host.css?v=" +
      STYLESHEET_VERSION,
    import.meta.url,
  ).href;
  let link = doc.querySelector("link[data-chatroom-react-styles]");

  if (link?.sheet && link.dataset.chatroomReactStyles === "ready") return;
  if (link?.dataset.chatroomReactStyles === "loading" && link.__chatroomReady) {
    await link.__chatroomReady;
    return;
  }
  if (link) link.remove();

  link = doc.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  link.dataset.chatroomReactStyles = "loading";

  const ready = new Promise((resolve, reject) => {
    link.addEventListener(
      "load",
      () => {
        link.dataset.chatroomReactStyles = "ready";
        resolve();
      },
      { once: true },
    );
    link.addEventListener(
      "error",
      () => {
        link.dataset.chatroomReactStyles = "failed";
        link.remove();
        reject(new Error("The Chatroom stylesheet could not be loaded."));
      },
      { once: true },
    );
  });

  link.__chatroomReady = ready;
  doc.head.append(link);
  await ready;
}

async function loadBundle() {
  return import(
    "./apps/Chatroom/ui/generated/chatroom-react-host.js?v=" + BUNDLE_VERSION
  );
}

function renderChatroomFailure(container, error, onRetry) {
  if (container.dataset) {
    container.dataset.chatroomError = error?.name || "Error";
  }

  const doc = container.ownerDocument;
  if (
    !doc ||
    typeof doc.createElement !== "function" ||
    typeof container.replaceChildren !== "function"
  ) {
    container.textContent =
      "Chatroom could not load. Reopen the application to retry.";
    return;
  }

  const panel = doc.createElement("section");
  panel.className = "chatroom-host-error";
  panel.setAttribute("role", "alert");
  panel.setAttribute("aria-live", "assertive");

  const description = doc.createElement("p");
  description.textContent =
    "Chatroom could not load. Your CRM session has not been changed.";

  const retry = doc.createElement("button");
  retry.type = "button";
  retry.textContent = "Retry Chatroom";
  retry.addEventListener("click", onRetry, { once: true });

  panel.append(description, retry);
  container.replaceChildren(panel);
}

/**
 * Reuse the signed CRM session and DomainApi. No second client or login flow.
 */
export function createChatroomHostSync({
  loadHost = loadBundle,
  loadStylesheet = loadChatroomStylesheet,
  renderFailure: showFailure = renderChatroomFailure,
} = {}) {
  let active = null;

  function dispose() {
    const previous = active;
    active = null;
    try {
      previous?.mounted?.dispose?.();
    } catch (error) {
      console.error("[Chatroom] React host disposal failed", error);
    }
  }

  return function sync({
    container = null,
    auth = null,
    api = null,
    userId = "",
    workspaceId = "",
    realtime = null,
  } = {}) {
    if (
      !container ||
      !auth?.isSignedIn ||
      auth.userId !== userId ||
      !api ||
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
    const request = { container, auth, api, userId, workspaceId, realtime };
    const current = { ...request, mounted: null, ready: null };
    active = current;
    showApplicationLoading(container);

    const valid = () =>
      active === current &&
      container.isConnected === true &&
      auth.isSignedIn === true &&
      auth.userId === userId &&
      workspaceId === WORK_MANAGEMENT_WORKSPACE_ID;

    current.ready = Promise.resolve()
      .then(async () => {
        await loadStylesheet(container);
        if (!valid()) return false;

        const module = await loadHost();
        if (!valid()) return false;
        if (typeof module?.mountChatroomReactHost !== "function") {
          throw new Error("The Chatroom React host module is unavailable.");
        }

        const mounted = module.mountChatroomReactHost(container, {
          auth,
          api,
          userId,
          workspaceId,
          realtime,
        });
        current.mounted = mounted;

        const ready = await mounted?.ready;
        if (!valid()) {
          mounted?.dispose?.();
          return false;
        }
        if (container.dataset) delete container.dataset.chatroomError;
        return ready !== false;
      })
      .catch((error) => {
        if (!valid()) return false;
        console.error("[Chatroom] Initialization failed", error);
        dispose();
        showFailure(container, error, () => {
          if (container.isConnected !== true || active) return;
          void sync(request);
        });
        return false;
      });

    return current.ready;
  };
}

export const syncChatroom = createChatroomHostSync();
