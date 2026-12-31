import { showApplicationLoading } from "./board/presentation/loading.js?v=cp-crm-splash-02";
export const TRADELINK_REACT_HOST_MARKUP = '<div id="tradelink-react-host" data-tl-react-host></div>';

const REACT_HOST_VERSION = "cp-crm-ui-standard-01a-20261211-cp-tl-totals-ui-01-20261211-cp-tl-visibility-03a-20261211-cp-tl-ui-standard-03a-20261211-cp-tl-revision-confirmation-01-cp-tl-actions-style-01-cp-tl-repeat-document-01a-cp-tl-row-actions-01-cp-tl-party-picker-01-cp-tl-payment-banks-01-cp-tl-quote-layout-01-cp-tl-all-editor-layout-01-cp-tl-portal-visual-01-cp-tl-refresh-contrast-01-cp-tl-rich-desc-01-cp-crm-button-align-01-cp-tl-ui-coherence-01-cp-tl-rich-desc-all-01-20261223-cp-global-refresh-02c";

const loadTradeLinkReactBundle = () => import(
  new URL(
    "./apps/TradeLink/ui/generated/tradelink-react-host.js?v=" +
      REACT_HOST_VERSION,
    import.meta.url
  ).href
);

let stylesheetPromise = null;

function readTradeLinkDocumentType(markup) {
  if (!markup || typeof globalThis.DOMParser !== "function") return "";
  const document = new globalThis.DOMParser()
    .parseFromString(String(markup), "text/html");
  const editor = document.querySelector(
    ".tl-draft-panel.tl-reference-editor"
  );
  return editor?.querySelector('[name="documentType"]')?.value || "";
}

function loadTradeLinkReactStylesheet(container) {
  if (stylesheetPromise) return stylesheetPromise;

  const document = container.ownerDocument;
  if (!document?.head) {
    return Promise.reject(new Error("TradeLink document head is unavailable."));
  }

  const existing = document.querySelector("link[data-tl-react-styles]");
  if (existing?.dataset.tlReactStyles === "ready") {
    stylesheetPromise = Promise.resolve(true);
    return stylesheetPromise;
  }
  if (existing?.dataset.tlReactStyles === "loading" && existing.__tlReady) {
    stylesheetPromise = existing.__tlReady;
    return stylesheetPromise;
  }

  // CP-TL-UI-COHERENCE-01: the Fund Tracker reference typeface, shared so TradeLink
  // and Fund Tracker render the same family. Typeface only: text stays readable in
  // the CRM fallback stack if the file cannot load, and the link is added once.
  if (!document.querySelector("link[data-tl-reference-fonts]")) {
    const fonts = document.createElement("link");
    fonts.rel = "stylesheet";
    fonts.href = new URL(
      "./fund-tracker-fonts.css?v=" + REACT_HOST_VERSION,
      import.meta.url
    ).href;
    fonts.dataset.tlReferenceFonts = "loading";
    fonts.addEventListener("load", () => {
      fonts.dataset.tlReferenceFonts = "ready";
    }, { once: true });
    fonts.addEventListener("error", () => fonts.remove(), { once: true });
    document.head.append(fonts);
  }

  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = new URL(
    "./apps/TradeLink/ui/generated/tradelink-react-host.css?v=" +
      REACT_HOST_VERSION,
    import.meta.url
  ).href;
  link.dataset.tlReactStyles = "loading";

  link.__tlReady = new Promise((resolve, reject) => {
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

  stylesheetPromise = link.__tlReady;
  return stylesheetPromise;
}

function fieldSnapshotKey(element, index, name) {
  const row = element.closest?.("[data-tradelink-line-item]");
  const lineId = row?.querySelector('[name="lineId"]')?.value;
  return lineId
    ? { lineId, name }
    : { name, index };
}

function captureTradeLinkFormValues(container) {
  const controls = Array.from(container.querySelectorAll(
    "input[name], textarea[name], select[name]"
  ));
  const indexes = new Map();

  return controls.map(element => {
    const name = element.getAttribute("name") || "";
    const index = indexes.get(name) || 0;
    indexes.set(name, index + 1);

    const snapshot = {
      ...fieldSnapshotKey(element, index, name),
      tagName: element.tagName,
      type: element.type || "",
      value: element.value,
      defaultValue: element.defaultValue,
      checked: element.checked,
      defaultChecked: element.defaultChecked
    };

    if (element.tagName === "SELECT") {
      snapshot.selectedValues = Array.from(element.selectedOptions)
        .map(option => option.value);
      snapshot.defaultSelectedValues = Array.from(element.options)
        .filter(option => option.defaultSelected)
        .map(option => option.value);
    }

    return snapshot;
  });
}

function findSnapshotControl(container, saved) {
  if (saved.lineId) {
    const row = Array.from(container.querySelectorAll("[data-tradelink-line-item]"))
      .find(element =>
        element.querySelector('[name="lineId"]')?.value === saved.lineId
      );
    return row?.querySelector('[name="' + saved.name + '"]') || null;
  }

  return Array.from(container.querySelectorAll("[name]"))
    .filter(element => element.getAttribute("name") === saved.name)[saved.index] || null;
}

function restoreTradeLinkFormValues(container, snapshots = []) {
  for (const saved of snapshots) {
    const element = findSnapshotControl(container, saved);
    if (!element || element.type === "file") continue;

    if (element.tagName === "SELECT") {
      const currentDefaults = Array.from(element.options)
        .filter(option => option.defaultSelected)
        .map(option => option.value);
      if (JSON.stringify(currentDefaults) !==
          JSON.stringify(saved.defaultSelectedValues || [])) {
        const selected = new Set(currentDefaults);
        for (const option of element.options) {
          option.selected = selected.has(option.value);
        }
      } else if (element.multiple) {
        const selected = new Set(saved.selectedValues || []);
        for (const option of element.options) {
          option.selected = selected.has(option.value);
        }
      } else {
        element.value = saved.value;
      }
      continue;
    }

    if (element.type === "checkbox" || element.type === "radio") {
      element.checked = element.defaultChecked === saved.defaultChecked
        ? saved.checked
        : element.defaultChecked;
      continue;
    }

    element.value = element.defaultValue === saved.defaultValue
      ? saved.value
      : element.defaultValue;
  }
}

function captureTradeLinkUiState(container) {
  const document = container.ownerDocument;
  const active = document.activeElement;
  let focus = null;

  if (active && container.contains(active)) {
    const id = active.id || "";
    const name = active.getAttribute?.("name") || "";
    const action = active.getAttribute?.("data-action") || "";
    const rowId = active.closest?.("[data-tradelink-line-item]")
      ?.querySelector('[name="lineId"]')?.value || "";
    let index = 0;

    if (!id && !rowId && name) {
      index = Array.from(container.querySelectorAll("[name]"))
        .filter(element => element.getAttribute("name") === name)
        .indexOf(active);
    } else if (!id && !rowId && action) {
      index = Array.from(container.querySelectorAll("[data-action]"))
        .filter(element => element.getAttribute("data-action") === action)
        .indexOf(active);
    }

    focus = {
      id,
      name,
      action,
      rowId,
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
    ".tl-reference-editor-content",
    ".tl-records-scroll",
    "[data-tradelink-draft-line-items]"
  ].map(selector => {
    const element = container.querySelector(selector);
    return element
      ? { selector, left: element.scrollLeft, top: element.scrollTop }
      : null;
  }).filter(Boolean);

  const view = document.defaultView;
  return {
    focus,
    formValues: captureTradeLinkFormValues(container),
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

  restoreTradeLinkFormValues(container, snapshot.formValues);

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
    } else if (saved.rowId) {
      const row = Array.from(container.querySelectorAll("[data-tradelink-line-item]"))
        .find(element =>
          element.querySelector('[name="lineId"]')?.value === saved.rowId
        );
      target = row?.querySelector('[name="' + saved.name + '"]') || null;
    } else if (saved.name) {
      target = Array.from(container.querySelectorAll("[name]"))
        .filter(element => element.getAttribute("name") === saved.name)[saved.index] || null;
    } else if (saved.action) {
      target = Array.from(container.querySelectorAll("[data-action]"))
        .filter(element => element.getAttribute("data-action") === saved.action)[saved.index] || null;
    }

    if (target) {
      try {
        target.focus({ preventScroll: true });
      } catch {
        target.focus?.();
      }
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
  mount = async (module, container, props) => {
    await loadTradeLinkReactStylesheet(container);
    if (typeof module?.mountTradeLinkReactHost !== "function") {
      throw new Error("TradeLink React host entry point is unavailable.");
    }
    return module.mountTradeLinkReactHost(container, props);
  },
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

    if (current.mounted) {
      const updated = current.mounted.update(current.props);
      if (updated === false) {
        throw new Error("TradeLink React host rejected the update.");
      }
    } else {
      const mounted = await mount(module, current.container, current.props);
      if (!isCurrent(current, version)) {
        mounted?.dispose?.();
        return false;
      }
      current.mounted = mounted;
    }

    restoreTradeLinkUiState(current.container, snapshot);
    // Restored or replaced field values must reach the mounted text editors.
    for (const field of current.container.querySelectorAll?.("[data-tl-rich-description]") || []) {
      field.dispatchEvent(new Event("tl-rich-sync"));
    }

    const ready = await Promise.resolve(current.mounted?.ready ?? true);
    if (!isCurrent(current, version)) return false;
    if (ready === false) {
      throw new Error("TradeLink React host did not finish rendering.");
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
    workspaceId = "",
    partyDirectory = null,
    paymentBankDirectory = null
  } = {}) {
    if (!container?.isConnected || !userId || !workspaceId) {
      dispose();
      return Promise.resolve(false);
    }

    const props = {
      html: String(html ?? ""),
      screen: String(screen || "drafts"),
      documentType: readTradeLinkDocumentType(html),
      partyDirectory, paymentBankDirectory
    };

    if (active &&
        active.container === container &&
        active.userId === userId &&
        active.workspaceId === workspaceId) {
      if (active.props.html === props.html &&
          active.props.screen === props.screen &&
          active.props.documentType === props.documentType &&
          active.props.partyDirectory === props.partyDirectory &&
          active.props.paymentBankDirectory === props.paymentBankDirectory) {
        return active.pending || Promise.resolve(true);
      }

      const sameEditor = active.props.screen === props.screen &&
        active.props.documentType === props.documentType;
      const snapshot = sameEditor
        ? captureTradeLinkUiState(container)
        : null;
      active.props = props;
      active.renderVersion += 1;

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
    showApplicationLoading(container);

    const version = current.renderVersion;
    current.pending = renderSnapshot(current, null, version)
      .catch(error => handleFailure(current, version, error));

    return current.pending;
  }

  sync.dispose = dispose;
  return sync;
}

export const syncTradeLinkReact = createTradeLinkReactSync();
