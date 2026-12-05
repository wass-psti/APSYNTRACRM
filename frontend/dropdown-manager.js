/**
 * CP-CRM-DROPDOWN-02A — document-scoped, multi-instance dropdown lifecycle.
 * Each trigger/menu pair owns its state. Shared listeners dismiss only menus
 * outside every registered trigger and open surface.
 */
const documents = new WeakMap();
let sequence = 0;

function containsTarget(node, target, path) {
  if (!node) return false;
  if (path?.includes?.(node) || node === target) return true;
  return typeof node.contains === 'function' && node.contains(target);
}

function isKnownInteraction(state, target, path) {
  for (const entry of state.open) {
    if (containsTarget(entry.trigger, target, path) ||
        containsTarget(entry.menu, target, path)) return true;
  }
  for (const trigger of state.triggers.keys()) {
    if (containsTarget(trigger, target, path)) return true;
  }
  return false;
}

function closeChildren(state, entry) {
  const children = [...state.open].filter(candidate =>
    candidate !== entry &&
    (candidate.parent === entry ||
     containsTarget(entry.menu, candidate.trigger) ||
     containsTarget(entry.menu, candidate.menu))
  );
  for (const child of children) child.dismiss('parent');
}

function syncListeners(state) {
  const shouldListen = state.open.size > 0;
  if (shouldListen === state.listening) return;
  state.listening = shouldListen;
  const method = shouldListen ? 'addEventListener' : 'removeEventListener';
  state.doc[method]('pointerdown', state.onPointerDown, true);
  state.doc[method]('focusin', state.onFocusIn, true);
  state.doc[method]('keydown', state.onKeyDown, true);
}

function releaseState(state) {
  if (state.open.size || state.triggers.size) return;
  syncListeners(state);
  documents.delete(state.doc);
}

function createState(doc) {
  const state = {
    doc,
    triggers: new Map(),
    open: new Set(),
    listening: false,
    onPointerDown: null,
    onFocusIn: null,
    onKeyDown: null
  };

  state.onPointerDown = event => {
    if (!state.open.size) return;
    const path = event.composedPath?.() || [];
    if (isKnownInteraction(state, event.target, path)) return;
    for (const entry of [...state.open].reverse()) entry.dismiss('outside');
  };

  state.onFocusIn = event => {
    if (!state.open.size) return;
    if (event.target === doc.body || event.target === doc.documentElement) return;
    const path = event.composedPath?.() || [];
    if (isKnownInteraction(state, event.target, path)) return;
    for (const entry of [...state.open].reverse()) entry.dismiss('focusout');
  };

  state.onKeyDown = event => {
    if (event.key !== 'Escape' || !state.open.size) return;
    const path = event.composedPath?.() || [];
    const entries = [...state.open];
    const focused = entries.slice().reverse().find(entry =>
      containsTarget(entry.menu, event.target, path) ||
      containsTarget(entry.trigger, event.target, path)
    );
    const entry = focused || entries[entries.length - 1];
    if (!entry) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation?.();
    entry.dismiss('escape');
  };

  documents.set(doc, state);
  return state;
}

function stateFor(doc) {
  if (!doc?.addEventListener || !doc?.removeEventListener) return null;
  return documents.get(doc) || createState(doc);
}

/** Register a trigger even while its menu is closed.
 * This prevents opening another menu from being mistaken for an outside click.
 */
export function registerDropdownTrigger(trigger) {
  const doc = trigger?.ownerDocument;
  const state = stateFor(doc);
  if (!state || !trigger) return () => {};
  state.triggers.set(trigger, (state.triggers.get(trigger) || 0) + 1);
  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    const count = state.triggers.get(trigger) || 0;
    if (count <= 1) state.triggers.delete(trigger);
    else state.triggers.set(trigger, count - 1);
    releaseState(state);
  };
}

/** Register one open surface. Conflicting trigger/menu registrations are rejected.
 * A nested trigger automatically inherits its open parent menu.
 */
export function registerOpenDropdown(trigger, menu, onDismiss = () => {}) {
  const doc = menu?.ownerDocument || trigger?.ownerDocument;
  const state = stateFor(doc);
  if (!state || !trigger || !menu) return () => {};

  const existing = [...state.open].find(entry =>
    entry.trigger === trigger || entry.menu === menu
  );
  // Never give a second controller the first controller's cleanup handle.
  // A rejected duplicate can use its component's existing fallback instead.
  if (existing) return null;

  const parent = [...state.open].reverse().find(entry =>
    containsTarget(entry.menu, trigger)
  ) || null;
  const releaseTrigger = registerDropdownTrigger(trigger);
  const entry = {
    trigger,
    menu,
    parent,
    sequence: ++sequence,
    unregister: null,
    dismiss: null
  };

  entry.unregister = () => {
    if (!state.open.has(entry)) return;
    closeChildren(state, entry);
    state.open.delete(entry);
    releaseTrigger();
    syncListeners(state);
    releaseState(state);
  };

  entry.dismiss = reason => {
    if (!state.open.has(entry)) return;
    closeChildren(state, entry);
    try {
      // Restore focus before unregistering this trigger. The document-level
      // focusin listener must still recognize it as an in-scope interaction;
      // otherwise it can dismiss every other independently open dropdown.
      if (reason === 'escape' && trigger.isConnected) {
        trigger.focus?.({preventScroll: true});
      }
    } finally {
      try {
        onDismiss(reason);
      } finally {
        entry.unregister();
      }
    }
  };

  state.open.add(entry);
  syncListeners(state);
  return entry.unregister;
}

/** Return the dismissal callback for an already-open menu, if one exists. */
export function getOpenDropdownDismiss(doc, menu) {
  const state = documents.get(doc);
  const entry = state && [...state.open].find(item => item.menu === menu);
  return entry?.dismiss || null;
}

/** Used by search blur handling to distinguish a real departure from a move
 * into another registered trigger or an already-open dropdown.
 */
export function isDropdownInteractionTarget(doc, target) {
  const state = documents.get(doc);
  return !!state && isKnownInteraction(state, target, []);
}

export function getOpenDropdownCount(doc) {
  return documents.get(doc)?.open.size || 0;
}
