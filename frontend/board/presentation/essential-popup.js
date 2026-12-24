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
 * hooks.mountAvatars(node) hydrates profile pictures after each draw.
 */
export function mountPopup(trigger, {className, label, onEscape, mountAvatars} = {}) {
  if (openTrigger === trigger) {
    closeOpenPicker();
    return null;
  }
  closeOpenPicker();
  const doc = trigger.ownerDocument;
  const win = doc.defaultView;
  const host = trigger.closest('.aps-board-shell') || doc.body;

  const popup = doc.createElement('section');
  popup.className = 'mb144-popup ' + className;
  popup.setAttribute('role', 'dialog');
  popup.setAttribute('aria-label', label);

  const state = {busy: false, error: ''};
  const place = () => {
    if (!trigger.isConnected) {
      close();
      return;
    }
    placeUnderCell(popup, trigger);
  };
  const outside = event => {
    if (state.busy || popup.contains(event.target) || trigger.contains(event.target)) return;
    close();
  };
  const keys = event => {
    if (event.key !== 'Escape' || state.busy) return;
    event.preventDefault();
    event.stopPropagation();
    if (onEscape?.()) return;
    close();
    if (trigger.isConnected) trigger.focus({preventScroll: true});
  };
  const scrolled = event => {
    if (!popup.contains(event.target)) place();
  };
  function close() {
    popup.remove();
    doc.removeEventListener('pointerdown', outside, true);
    doc.removeEventListener('keydown', keys, true);
    doc.removeEventListener('scroll', scrolled, true);
    win.removeEventListener('resize', place);
    trigger.setAttribute('aria-expanded', 'false');
    trigger.classList.remove('mb144-cell-active');
    if (openClose === close) {
      openClose = null;
      openTrigger = null;
    }
  }

  openClose = close;
  openTrigger = trigger;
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
