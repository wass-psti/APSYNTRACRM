/**
 * CP-CRM-DROPDOWN-02A — progressive integration for native disclosure menus
 * and explicit popover targets that need the shared multi-instance lifecycle.
 */
import {showForegroundPopover} from './foreground-overlay.js?v=cp-crm-dropdown-02a-20261205';
import {
  registerDropdownTrigger, registerOpenDropdown
} from './dropdown-manager.js?v=cp-crm-dropdown-02a-20261205';

const DEFAULT_DETAILS_SELECTOR = [
  '.board-nav-section-menu',
  '.board-nav-section-parent-menu',
  '.board-nav-move-menu',
  '.teams-menu',
  '.tt-log-filter-popover',
  '.ft-date-range'
].join(',');

const PANEL_SELECTORS = [
  ':scope > .board-nav-section-menu-items',
  ':scope > .board-nav-move-options',
  ':scope > .board-tool-menu-panel',
  ':scope > .board-column-menu-content',
  ':scope > .teams-popover',
  ':scope > .tt-log-filter-panel',
  ':scope > .ft-date-range-panel'
];

const installedDetails = new WeakMap();
const installedRoots = new WeakMap();

function panelFor(details) {
  for (const selector of PANEL_SELECTORS) {
    const panel = details.querySelector(selector);
    if (panel) return panel;
  }
  return null;
}

function detailsPlacement(details) {
  return details.matches('.board-tool-menu,.board-column-menu,.ft-date-range')
    ? 'bottom-start' : 'bottom-end';
}

function detailsMaxHeight(details) {
  if (details.matches('.board-nav-move-menu')) return 260;
  if (details.matches('.board-nav-section-parent-menu')) return 320;
  if (details.matches('.board-nav-section-menu')) return 360;
  if (details.matches('.teams-menu')) return 400;
  if (details.matches('.tt-log-filter-popover')) return 480;
  if (details.matches('.ft-date-range')) return 400;
  if (details.matches('.board-column-menu')) return 450;
  return 370;
}

function installOneDetails(details) {
  const trigger = details.querySelector(':scope > summary');
  const panel = panelFor(details);
  if (!trigger || !panel) return null;

  const releaseTrigger = registerDropdownTrigger(trigger);
  let stopForeground = null;
  let stopFallback = null;
  let disposed = false;

  function closeFallback() {
    if (!stopFallback) return;
    const stop = stopFallback;
    stopFallback = null;
    stop();
  }

  function closeSurface() {
    const stop = stopForeground;
    stopForeground = null;
    stop?.();
    closeFallback();
  }

  function onToggle() {
    if (disposed) return;
    if (!details.open) {
      closeSurface();
      return;
    }
    if (stopForeground || stopFallback) return;

    stopForeground = showForegroundPopover(panel, trigger, {
      kind: 'menu',
      placement: detailsPlacement(details),
      maxHeight: detailsMaxHeight(details),
      onDismiss: () => {
        stopForeground = null;
        if (details.open) details.open = false;
      },
      onPlacementFailure: () => {
        stopForeground = null;
        if (details.open) details.open = false;
      }
    });

    // Older browsers or a restricted stylesheet keep the native disclosure
    // usable. It still participates in shared outside/Escape dismissal.
    if (!stopForeground) {
      stopFallback = registerOpenDropdown(trigger, panel, () => {
        stopFallback = null;
        if (details.open) details.open = false;
      });
      if (!stopFallback && details.open) details.open = false;
    }
  }

  function onPanelClick(event) {
    const action = event.target.closest?.('button,a[href]');
    if (!action) return;
    queueMicrotask(() => {
      if (!disposed && details.isConnected && details.open) details.open = false;
    });
  }

  details.addEventListener('toggle', onToggle);
  panel.addEventListener('click', onPanelClick);
  if (details.open) onToggle();

  return {
    details,
    panel,
    destroy() {
      if (disposed) return;
      disposed = true;
      details.removeEventListener('toggle', onToggle);
      panel.removeEventListener('click', onPanelClick);
      closeSurface();
      releaseTrigger();
    }
  };
}

/** Install shared behavior for a scoped family of native <details> menus. */
export function installForegroundDetailsMenus(root, {
  selector = DEFAULT_DETAILS_SELECTOR
} = {}) {
  const doc = root?.ownerDocument || globalThis.document;
  const Observer = doc?.defaultView?.MutationObserver || globalThis.MutationObserver;
  if (!root?.querySelectorAll || !doc || typeof Observer !== 'function') return () => {};

  let bySelector = installedDetails.get(root);
  if (!bySelector) {
    bySelector = new Map();
    installedDetails.set(root, bySelector);
  }
  if (bySelector.has(selector)) return bySelector.get(selector);

  let running = true;
  const controllers = new Map();

  function attach(details) {
    if (!running || !details?.isConnected || controllers.has(details) ||
        !details.matches?.(selector)) return;
    const controller = installOneDetails(details);
    if (controller) controllers.set(details, controller);
  }

  function scan(node) {
    if (node?.nodeType !== 1) return;
    if (node.matches?.(selector)) attach(node);
    node.querySelectorAll?.(selector).forEach(attach);
  }

  const observer = new Observer(records => {
    if (!running) return;
    for (const record of records) {
      if (record.type === 'childList') record.addedNodes.forEach(scan);
    }
    for (const [details, controller] of controllers) {
      if (!details.isConnected || !controller.panel.isConnected) {
        controller.destroy();
        controllers.delete(details);
        if (details.isConnected) attach(details);
      }
    }
  });
  observer.observe(root, {subtree: true, childList: true});
  scan(root);

  const cleanup = () => {
    if (!running) return;
    running = false;
    observer.disconnect();
    for (const controller of controllers.values()) controller.destroy();
    controllers.clear();
    bySelector.delete(selector);
    if (!bySelector.size) installedDetails.delete(root);
  };
  bySelector.set(selector, cleanup);
  return cleanup;
}

function installPopoverTarget(root, trigger) {
  const doc = root.ownerDocument || globalThis.document;
  const id = trigger.getAttribute('data-aps-popover-target');
  const menu = id ? doc.getElementById(id) : null;
  if (!menu || !menu.isConnected) return null;

  const releaseTrigger = registerDropdownTrigger(trigger);
  let stop = null;
  let disposed = false;
  trigger.setAttribute('aria-haspopup', 'menu');
  trigger.setAttribute('aria-controls', id);
  if (!trigger.hasAttribute('aria-expanded')) trigger.setAttribute('aria-expanded', 'false');

  function close() {
    const done = stop;
    stop = null;
    trigger.setAttribute('aria-expanded', 'false');
    done?.();
  }

  function openFallback() {
    const previousPopover = menu.getAttribute('popover');
    menu.setAttribute('popover', 'manual');
    try {
      menu.showPopover({source: trigger});
    } catch {
      if (previousPopover === null) menu.removeAttribute('popover');
      else menu.setAttribute('popover', previousPopover);
      return null;
    }

    let unregister = () => {};
    let fallbackDisposed = false;
    const cleanup = () => {
      if (fallbackDisposed) return;
      fallbackDisposed = true;
      try {
        if (menu.matches?.(':popover-open')) menu.hidePopover();
      } catch { /* The row may have been removed during navigation. */ }
      if (previousPopover === null) menu.removeAttribute('popover');
      else menu.setAttribute('popover', previousPopover);
      unregister();
    };
    const registered = registerOpenDropdown(trigger, menu, () => {
      stop = null;
      trigger.setAttribute('aria-expanded', 'false');
      cleanup();
    });
    if (!registered) {
      cleanup();
      return null;
    }
    unregister = registered;
    return cleanup;
  }

  function onClick(event) {
    event.preventDefault();
    if (stop) {
      close();
      return;
    }
    stop = showForegroundPopover(menu, trigger, {
      kind: 'menu',
      placement: 'bottom-end',
      maxHeight: 560,
      onDismiss: () => {
        stop = null;
        trigger.setAttribute('aria-expanded', 'false');
      },
      onPlacementFailure: () => {
        stop = null;
        trigger.setAttribute('aria-expanded', 'false');
      }
    });
    if (!stop) stop = openFallback();
    trigger.setAttribute('aria-expanded', String(!!stop));
  }

  function onMenuClick(event) {
    if (!event.target.closest?.('button[data-action],a[href]')) return;
    queueMicrotask(() => {
      if (!disposed) close();
    });
  }

  trigger.addEventListener('click', onClick);
  menu.addEventListener('click', onMenuClick);
  return {
    trigger,
    menu,
    destroy() {
      if (disposed) return;
      disposed = true;
      trigger.removeEventListener('click', onClick);
      menu.removeEventListener('click', onMenuClick);
      close();
      releaseTrigger();
    }
  };
}

/** Start once at the application root; dynamically inserted menus are included. */
export function startForegroundDropdownExperience(root = globalThis.document?.body) {
  if (!root?.querySelectorAll) return () => {};
  const existing = installedRoots.get(root);
  if (existing) return existing;

  const cleanDetails = installForegroundDetailsMenus(root);
  const Observer = root.ownerDocument?.defaultView?.MutationObserver ||
    globalThis.MutationObserver;
  if (typeof Observer !== 'function') return cleanDetails;

  let running = true;
  const controllers = new Map();
  const doc = root.ownerDocument || globalThis.document;

  function attach(trigger) {
    if (!running || !trigger?.isConnected || controllers.has(trigger) ||
        !trigger.matches?.('[data-aps-popover-target]')) return;
    const controller = installPopoverTarget(root, trigger);
    if (controller) controllers.set(trigger, controller);
  }

  function scan(node) {
    if (node?.nodeType !== 1) return;
    if (node.matches?.('[data-aps-popover-target]')) attach(node);
    node.querySelectorAll?.('[data-aps-popover-target]').forEach(attach);
  }

  const observer = new Observer(records => {
    if (!running) return;
    for (const record of records) {
      if (record.type === 'childList') record.addedNodes.forEach(scan);
    }
    for (const [trigger, controller] of controllers) {
      if (!trigger.isConnected || !controller.menu.isConnected) {
        controller.destroy();
        controllers.delete(trigger);
      }
    }
  });
  observer.observe(root, {subtree: true, childList: true});
  scan(root);

  const cleanup = () => {
    if (!running) return;
    running = false;
    observer.disconnect();
    cleanDetails();
    for (const controller of controllers.values()) controller.destroy();
    controllers.clear();
    installedRoots.delete(root);
  };
  installedRoots.set(root, cleanup);
  return cleanup;
}
