/** Revision 144: one popup shell for every Essential cell picker (Status,
 * Dropdown, Date and People), placed the way monday.com places them: centred
 * under the cell with a small caret pointing at it, flipped above the cell
 * when there is no room below, and clamped inside the viewport.
 *
 * CSP-safe: positions are written through the CSSOM, never as inline markup.
 * Only one picker is open at a time across all Essential columns.
 */
import {lucideMarkup} from '../../lucide-icons.js';

let openClose = null;
let openTrigger = null;
let openReanchor = null;

export const esc = value => String(value ?? '').replace(/[&<>"']/g,
  c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/** Pinned Lucide geometry from the shared registry; decorative only. */
export function icon(name, size = 16, extra = '') {
  const markup = lucideMarkup(name);
  if (!markup) return '';
  return '<svg class="mb144-icon' + (extra ? ' ' + extra : '') + '" width="' + size + '" height="' + size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
    'stroke-linejoin="round" aria-hidden="true" focusable="false">' + markup + '</svg>';
}

export const randomId = prefix => prefix + Array.from(crypto.getRandomValues(new Uint8Array(10)),
  byte => byte.toString(16).padStart(2, '0')).join('');

export function closeOpenPicker() {
  openClose?.();
}

/** Revision 145: a cell repaints in place after a pick; the open picker
 * follows the repainted cell instead of closing. */
export function reanchorOpenPicker(previous, next) {
  if (!previous || !next || previous === next || openTrigger !== previous) return false;
  openReanchor?.(next);
  return true;
}

/** The live element for the same board cell, or the same column's menu button, as a detached trigger. */
function sameCell(node, doc) {
  const esc = value => (globalThis.CSS?.escape ? CSS.escape(value) : String(value).replace(/["\\]/g, '\\$&'));
  if (node?.dataset?.action === 'board-column-context') {
    const key = node.closest('th')?.dataset.columnKey;
    return key ? doc.querySelector('th[data-column-key="' + esc(key) + '"] [data-action="board-column-context"]') : null;
  }
  const item = node?.dataset?.itemId;
  const column = node?.dataset?.columnKey;
  if (!item || !column) return null;
  return doc.querySelector('[data-action="inline-cell-start"][data-item-id="' + esc(item) +
    '"][data-column-key="' + esc(column) + '"]');
}

export function pickerIsOpenFor(trigger) {
  return !!trigger && openTrigger === trigger;
}

/** Centre under the anchor, caret at the anchor's centre; flip above if needed. */
export function placeUnderCell(popup, trigger) {
  const win = trigger.ownerDocument.defaultView;
  const cell = trigger.getBoundingClientRect();
  const box = popup.getBoundingClientRect();
  const gap = 8;
  let left = cell.left + cell.width / 2 - box.width / 2;
  left = Math.max(gap, Math.min(left, win.innerWidth - box.width - gap));
  let top = cell.bottom + gap;
  let side = 'below';
  if (top + box.height > win.innerHeight - gap && cell.top - box.height - gap >= gap) {
    top = cell.top - box.height - gap;
    side = 'above';
  }
  top = Math.max(gap, Math.min(top, win.innerHeight - box.height - gap));
  const caret = Math.max(16, Math.min(cell.left + cell.width / 2 - left, box.width - 16));
  popup.style.setProperty('left', Math.round(left) + 'px');
  popup.style.setProperty('top', Math.round(top) + 'px');
  popup.style.setProperty('--mb144-caret-x', Math.round(caret) + 'px');
  popup.dataset.mb144Side = side;
}

/**
 * Mounts a picker surface next to its trigger. Returns null when the same
 * trigger is clicked again (that click closes it, as in monday.com).
 * hooks.onEscape may return true to consume Escape (for nested menus).
 * hooks.onClose runs once, just before the surface is removed.
 * hooks.mountAvatars(node) hydrates profile pictures after each draw.
 */
export function mountPopup(trigger, {className, label, onEscape, onClose, mountAvatars} = {}) {
  if (openTrigger === trigger) {
    closeOpenPicker();
    return null;
  }
  closeOpenPicker();
  const doc = trigger.ownerDocument;
  const win = doc.defaultView;
  const host = trigger.closest('.aps-board-shell') || doc.body;
  let anchor = trigger;

  const popup = doc.createElement('section');
  popup.className = 'mb144-popup ' + className;
  popup.setAttribute('role', 'dialog');
  popup.setAttribute('aria-label', label);

  const state = {busy: false, error: ''};
  const place = () => {
    if (!anchor.isConnected) {
      // A background refresh may redraw the board under an open picker; keep
      // it open on the same cell (same item and column) when it is still there.
      const twin = sameCell(anchor, doc);
      if (!twin) {
        close();
        return;
      }
      openReanchor?.(twin);
      return;
    }
    placeUnderCell(popup, anchor);
  };
  const outside = event => {
    if (state.busy || popup.contains(event.target) || anchor.contains(event.target)) return;
    close();
  };
  const keys = event => {
    if (event.key !== 'Escape' || state.busy) return;
    event.preventDefault();
    event.stopPropagation();
    if (onEscape?.()) return;
    close();
    if (anchor.isConnected) anchor.focus({preventScroll: true});
  };
  const scrolled = event => {
    if (!popup.contains(event.target)) place();
  };
  let closed = false;
  function close() {
    if (!closed) {
      closed = true;
      onClose?.();
    }
    popup.remove();
    doc.removeEventListener('pointerdown', outside, true);
    doc.removeEventListener('keydown', keys, true);
    doc.removeEventListener('scroll', scrolled, true);
    win.removeEventListener('resize', place);
    anchor.setAttribute('aria-expanded', 'false');
    anchor.classList.remove('mb144-cell-active');
    if (openClose === close) {
      openClose = null;
      openTrigger = null;
      openReanchor = null;
    }
  }

  openClose = close;
  openTrigger = trigger;
  openReanchor = next => {
    anchor.classList.remove('mb144-cell-active');
    anchor = next;
    openTrigger = next;
    next.setAttribute('aria-expanded', 'true');
    next.classList.add('mb144-cell-active');
    place();
  };
  host.append(popup);
  trigger.setAttribute('aria-expanded', 'true');
  trigger.classList.add('mb144-cell-active');
  doc.addEventListener('pointerdown', outside, true);
  doc.addEventListener('keydown', keys, true);
  doc.addEventListener('scroll', scrolled, true);
  win.addEventListener('resize', place);

  /** Replaces the surface while keeping the caret and the open position. */
  const paint = html => {
    popup.innerHTML = html;
    place();
    if (typeof mountAvatars === 'function') {
      try { mountAvatars(popup); } catch { /* Initials stay visible. */ }
    }
  };
  return {popup, place, paint, close, state, doc, win};
}

export const errorLine = message =>
  message ? '<p role="alert" class="mb144-error">' + esc(message) + '</p>' : '';

/** Disables the surface while a signed save is in flight; keeps it on failure. */
export async function guardedSave(shell, draw, run, {keepOpen = false} = {}) {
  shell.state.busy = true;
  shell.popup.setAttribute('aria-busy', 'true');
  shell.popup.querySelectorAll('button,input,textarea,select').forEach(node => {
    node.disabled = true;
  });
  try {
    await run();
    shell.state.busy = false;
    shell.popup.removeAttribute('aria-busy');
    if (keepOpen && shell.popup.isConnected) draw();
    else shell.close();
    return true;
  } catch (error) {
    shell.state.busy = false;
    shell.popup.removeAttribute('aria-busy');
    shell.state.error = error?.message || 'Unable to save. Refresh before retrying.';
    if (shell.popup.isConnected) draw();
    return false;
  }
}

/** Keeps the caret position stable while a search field re-renders the list. */
export function refocus(popup, selector, caret) {
  const field = popup.querySelector(selector);
  if (!field) return;
  field.focus({preventScroll: true});
  if (Number.isInteger(caret)) {
    try { field.setSelectionRange(caret, caret); } catch { /* Not a text field. */ }
  }
}

/** The "+" column picker opens below its header button, right edges aligned,
 * leaving room for the close button that sits just outside the panel. */
export function placeColumnPicker(picker, trigger) {
  const win = trigger.ownerDocument.defaultView;
  const r = trigger.getBoundingClientRect();
  const p = picker.getBoundingClientRect();
  const gap = 8;
  const room = 36;
  const left = Math.max(gap, Math.min(r.right - p.width, win.innerWidth - p.width - room));
  let top = r.bottom + 4;
  if (top + p.height > win.innerHeight - gap) top = Math.max(gap, win.innerHeight - p.height - gap);
  picker.style.setProperty('left', Math.round(left) + 'px');
  picker.style.setProperty('top', Math.round(top) + 'px');
  picker.style.setProperty('right', 'auto');
}

/**
 * Revision 145: drag-to-reorder for label rows (Status and Dropdown "Edit
 * labels"), as in monday.com: grab the grip, the row lifts and follows the
 * pointer, neighbours move out of the way, and dropping keeps the new order.
 * The grip also answers ArrowUp/ArrowDown for keyboard users.
 * Rows carry data-reorder="<original index>"; onReorder receives the new
 * order as an array of those indices. Returns a cleanup function.
 */
export function attachRowReorder(container, {onReorder}) {
  const doc = container.ownerDocument;
  let drag = null;
  const rows = () => [...container.querySelectorAll('[data-reorder]')];
  const order = () => rows().map(row => Number(row.dataset.reorder));

  /** Places the lifted row under the pointer, measured from its natural slot. */
  function follow(clientY) {
    drag.row.style.removeProperty('transform');
    const natural = drag.row.getBoundingClientRect().top;
    drag.row.style.setProperty('transform', 'translateY(' + Math.round(clientY - drag.grabOffset - natural) + 'px)');
  }
  function move(event) {
    if (!drag) return;
    event.preventDefault();
    const list = rows();
    const index = list.indexOf(drag.row);
    const before = list[index - 1];
    const after = list[index + 1];
    const mid = node => {
      const box = node.getBoundingClientRect();
      return box.top + box.height / 2;
    };
    if (before && event.clientY < mid(before)) before.before(drag.row);
    else if (after && event.clientY > mid(after)) after.after(drag.row);
    follow(event.clientY);
  }
  function end() {
    if (!drag) return;
    const {row, before} = drag;
    row.style.removeProperty('transform');
    row.classList.remove('is-dragging');
    container.classList.remove('is-reordering');
    doc.removeEventListener('pointermove', move, true);
    doc.removeEventListener('pointerup', end, true);
    doc.removeEventListener('pointercancel', end, true);
    drag = null;
    const after = order();
    if (after.join() !== before.join()) onReorder(after);
  }
  function start(event) {
    const grip = event.target.closest('[data-grip]');
    if (!grip || event.button !== 0 || !container.contains(grip)) return;
    const row = grip.closest('[data-reorder]');
    if (!row) return;
    event.preventDefault();
    const top = row.getBoundingClientRect().top;
    drag = {row, before: order(), grabOffset: event.clientY - top};
    row.classList.add('is-dragging');
    container.classList.add('is-reordering');
    doc.addEventListener('pointermove', move, true);
    doc.addEventListener('pointerup', end, true);
    doc.addEventListener('pointercancel', end, true);
  }
  function keys(event) {
    const grip = event.target.closest('[data-grip]');
    if (!grip || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const current = order();
    const at = current.indexOf(Number(grip.closest('[data-reorder]').dataset.reorder));
    const to = at + (event.key === 'ArrowUp' ? -1 : 1);
    if (to < 0 || to >= current.length) return;
    [current[at], current[to]] = [current[to], current[at]];
    onReorder(current, {focus: current[to]});
  }
  container.addEventListener('pointerdown', start);
  container.addEventListener('keydown', keys);
  return () => {
    end();
    container.removeEventListener('pointerdown', start);
    container.removeEventListener('keydown', keys);
  };
}
