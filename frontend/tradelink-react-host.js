const REACT_HOST_VERSION = "cp-tl-react-02a-20261210";

const loadTradeLinkReactBundle = () => import(
  new URL(
    "./apps/TradeLink/ui/generated/tradelink-react-host.js?v=" +
      REACT_HOST_VERSION,
    import.meta.url
  ).href
);

let stylesheetPromise = null;

function loadTradeLinkReactStylesheet(container) {
  if (stylesheetPromise) return stylesheetPromise;

  const document = container.ownerDocument;
  if (!document?.head) {
    return Promise.reject(new Error("TradeLink document head is unavailable."));
  }

  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = new URL(
    "./apps/TradeLink/ui/generated/tradelink-react-host.css?v=" +
      REACT_HOST_VERSION,
    import.meta.url
  ).href;
  link.dataset.tlReactStyles = "loading";

  stylesheetPromise = new Promise((resolve, reject) => {
    link.addEventListener("load", () => {
      link.dataset.tlReactStyles = "ready";
      resolve(true);
    }, { once: true });
    link.addEventListener("error", () => {
      link.remove();
      stylesheetPromise = null;
      reject(new Error("TradeLink React styles could not be loaded."));
    }, { once: true });
    document.head.append(link);
  });

  return stylesheetPromise;
}

async function mountTradeLinkReact(module, container, props) {
  await loadTradeLinkReactStylesheet(container);
  if (typeof module?.mountTradeLinkReactHost !== "function") {
    throw new Error("TradeLink React host entry point is unavailable.");
  }
  return module.mountTradeLinkReactHost(container, props);
}

function captureTradeLinkUiState(container) {
  const document = container.ownerDocument;
  const active = document.activeElement;
  let focus = null;

  if (active && container.contains(active)) {
    const id = active.id || "";
    const name = active.getAttribute?.("name") || "";
    const action = active.getAttribute?.("data-action") || "";
    let index = 0;

    if (!id && name) {
      index = Array.from(container.querySelectorAll("[name]"))
        .filter(element => element.getAttribute("name") === name)
        .indexOf(active);
    } else if (!id && action) {
      index = Array.from(container.querySelectorAll("[data-action]"))
        .filter(element => element.getAttribute("data-action") === action)
        .indexOf(active);
    }

    focus = {
      id,
      name,
      action,
      index: Math.max(0, index),
      selectionStart: Number.isInteger(active.selectionStart)
        ? active.selectionStart
        : null,
      selectionEnd: Number.isInteger(active.selectionEnd)
        ? active.selectionEnd
        : null
    };
  }

  const scroll = [
    ".tl-reference-document-tabs",
    ".tl-reference-portal-links",
    ".tl-reference-editor-content"
  ].map(selector => {
    const element = container.querySelector(selector);
    return element
      ? { selector, left: element.scrollLeft, top: element.scrollTop }
      : null;
  }).filter(Boolean);

  const view = document.defaultView;
  return {
    focus,
    openDetails: Array.from(container.querySelectorAll("details[open]"))
      .map(element => element.id)
      .filter(Boolean),
    scroll,
    containerTop: container.scrollTop,
    containerLeft: container.scrollLeft,
    windowX: view?.scrollX ?? 0,
    windowY: view?.scrollY ?? 0
  };
}

function restoreTradeLinkUiState(container, snapshot) {
  if (!snapshot) return;

  for (const id of snapshot.openDetails || []) {
    const details = Array.from(container.querySelectorAll("details"))
      .find(element => element.id === id);
    if (details) details.open = true;
  }

  for (const position of snapshot.scroll || []) {
    const element = container.querySelector(position.selector);
    if (!element) continue;
    element.scrollLeft = position.left;
    element.scrollTop = position.top;
  }

  container.scrollLeft = snapshot.containerLeft || 0;
  container.scrollTop = snapshot.containerTop || 0;

  const saved = snapshot.focus;
  if (saved) {
    let target = null;

    if (saved.id) {
      target = Array.from(container.querySelectorAll("[id]"))
        .find(element => element.id === saved.id) || null;
    } else if (saved.name) {
      target = Array.from(container.querySelectorAll("[name]"))
        .filter(element => element.getAttribute("name") === saved.name)[saved.index] || null;
    } else if (saved.action) {
      target = Array.from(container.querySelectorAll("[data-action]"))
        .filter(element => element.getAttribute("data-action") === saved.action)[saved.index] || null;
    }

    if (target) {
      target.focus({ preventScroll: true });
      if (saved.selectionStart !== null &&
          saved.selectionEnd !== null &&
          typeof target.setSelectionRange === "function") {
        try {
          target.setSelectionRange(saved.selectionStart, saved.selectionEnd);
        } catch {
          // Some input types do not support text selection.
        }
      }
    }
  }

  container.ownerDocument.defaultView?.scrollTo?.(
    snapshot.windowX || 0,
    snapshot.windowY || 0
  );
}

function renderLegacyFallback(container, html) {
  const template = container.ownerDocument.createElement("template");
  template.innerHTML = String(html ?? "");
  container.replaceChildren(template.content.cloneNode(true));
  container.dataset.tlReactState = "fallback";
  container.dataset.tlRenderer = "legacy-fallback";
}

export function createTradeLinkReactSync({
  load = loadTradeLinkReactBundle,
  mount = mountTradeLinkReact,
  renderFallback = renderLegacyFallback
} = {}) {
  let active = null;

  function isCurrent(current, version) {
    return active === current &&
      current.container.isConnected &&
      current.renderVersion === version;
  }

  function dispose() {
    const current = active;
    active = null;
    if (!current) return;

    try {
      current.mounted?.dispose?.();
    } catch {
      // A route change must still release the host reference.
    }

    if (current.container?.dataset) {
      delete current.container.dataset.tlReactState;
      delete current.container.dataset.tlRenderer;
    }
  }

  async function renderSnapshot(current, snapshot, version) {
    if (!isCurrent(current, version)) return false;

    const module = current.module || await load();
    if (!isCurrent(current, version)) return false;
    current.module = module;

    const mounted = await mount(module, current.container, current.props);
    if (!isCurrent(current, version)) {
      mounted?.dispose?.();
      return false;
    }

    current.mounted = mounted;
    restoreTradeLinkUiState(current.container, snapshot);

    const ready = await Promise.resolve(mounted?.ready ?? true);
    if (!isCurrent(current, version)) return false;
    if (ready === false) {
      throw new Error("TradeLink React host did not finish mounting.");
    }

    current.container.dataset.tlReactState = "ready";
    current.container.dataset.tlRenderer = "react";
    return true;
  }

  function handleFailure(current, version, error) {
    if (!isCurrent(current, version)) return false;
    console.error("[TradeLink] React host failed; using the existing renderer.", error);

    try {
      current.mounted?.dispose?.();
    } catch {
      // Continue to the known-good legacy renderer.
    }
    current.mounted = null;
    active = null;

    try {
      renderFallback(current.container, current.props.html);
    } catch {
      current.container.textContent =
        "TradeLink could not be displayed. Reload the application.";
      current.container.dataset.tlReactState = "error";
    }

    return false;
  }

  function sync({
    container = null,
    html = "",
    screen = "drafts",
    userId = "",
    workspaceId = ""
  } = {}) {
    if (!container?.isConnected || !userId || !workspaceId) {
      dispose();
      return Promise.resolve(false);
    }

    const props = {
      html: String(html ?? ""),
      screen: String(screen || "drafts")
    };

    if (active &&
        active.container === container &&
        active.userId === userId &&
        active.workspaceId === workspaceId) {
      if (active.props.html === props.html &&
          active.props.screen === props.screen) {
        return active.pending || Promise.resolve(true);
      }

      const snapshot = captureTradeLinkUiState(container);
      active.props = props;
      active.renderVersion += 1;

      if (active.mounted) {
        active.mounted.dispose?.();
        active.mounted = null;
      }

      const current = active;
      const version = current.renderVersion;
      const previous = current.pending || Promise.resolve(true);
      current.pending = previous.catch(() => false).then(() => {
        if (!isCurrent(current, version)) return false;
        return renderSnapshot(current, snapshot, version);
      }).catch(error => handleFailure(current, version, error));

      return current.pending;
    }

    dispose();

    const current = {
      container,
      userId,
      workspaceId,
      props,
      module: null,
      mounted: null,
      renderVersion: 1,
      pending: null
    };

    active = current;
    container.dataset.tlReactState = "loading";
    container.textContent = "Loading TradeLink…";

    const version = current.renderVersion;
    current.pending = renderSnapshot(current, null, version)
      .catch(error => handleFailure(current, version, error));

    return current.pending;
  }

  sync.dispose = dispose;
  return sync;
}

export const syncTradeLinkReact = createTradeLinkReactSync();
