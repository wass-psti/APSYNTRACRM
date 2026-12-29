/**
 * Sidebar Content feedback, as in the reference sidebar (2026-12-29):
 * - confirmFolderDelete: a plain confirmation with Cancel and Delete.
 * - showUndoToast: a green toast at the top centre ("Asset moved · Undo · ×").
 * Markup only uses classes (the CSP forbids inline styles); styles live in
 * sidebar-content-tree.css.
 */
import {lucideMarkup} from './lucide-icons.js?v=cp-crm-icon-01d-20261204';

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) =>
  ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const icon = (name, size) => '<svg class="lucide lucide-' + name + '" viewBox="0 0 24 24" width="' + size + '" height="' + size +
  '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
  lucideMarkup(name) + '</svg>';

export const UNDO_TOAST_MS = 6000;

export function folderDeleteMessage(name) {
  return 'Deleting the "' + String(name || 'Untitled') + '" folder moves everything inside it up to where the folder was. ' +
    'Apps and boards are never deleted.';
}

/** Asks before a folder is deleted. Resolves true for Delete, false for Cancel, Escape or a click outside. */
export function confirmFolderDelete(name, {doc = document} = {}) {
  return new Promise((resolve) => {
    const opener = doc.activeElement;
    const overlay = doc.createElement('div');
    overlay.className = 'aps-content-confirm-overlay';
    overlay.innerHTML = '<div class="aps-content-confirm" role="alertdialog" aria-modal="true" aria-labelledby="aps-content-confirm-message">' +
      '<p class="aps-content-confirm-message" id="aps-content-confirm-message">' + esc(folderDeleteMessage(name)) + '</p>' +
      '<div class="aps-content-confirm-actions">' +
        '<button type="button" class="aps-content-confirm-cancel" data-confirm="cancel">Cancel</button>' +
        '<button type="button" class="aps-content-confirm-delete" data-confirm="delete">Delete</button>' +
      '</div></div>';
    const finish = (value) => {
      doc.removeEventListener('keydown', onKey, true);
      overlay.remove();
      if (opener?.isConnected) opener.focus?.({preventScroll: true});
      resolve(value);
    };
    const buttons = () => [...overlay.querySelectorAll('button')];
    const onKey = (event) => {
      if (event.key === 'Escape') {event.preventDefault();event.stopPropagation();finish(false);return;}
      if (event.key === 'Tab') {
        const list = buttons(), index = list.indexOf(doc.activeElement);
        event.preventDefault();
        list[(index + (event.shiftKey ? list.length - 1 : 1)) % list.length].focus();
      }
    };
    overlay.addEventListener('click', (event) => {
      const action = event.target.closest('[data-confirm]')?.dataset.confirm;
      if (action) finish(action === 'delete');
      else if (event.target === overlay) finish(false);
    });
    doc.addEventListener('keydown', onKey, true);
    doc.body.append(overlay);
    overlay.querySelector('[data-confirm="delete"]').focus();
  });
}

let currentToast = null;

/** Shows the undo toast; a newer toast replaces an older one. Returns a function that dismisses it. */
export function showUndoToast(message, onUndo, {doc = document, timeout = UNDO_TOAST_MS} = {}) {
  currentToast?.dismiss(true);
  const toast = doc.createElement('div');
  toast.className = 'aps-undo-toast';
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  toast.innerHTML = '<span class="aps-undo-toast-icon" aria-hidden="true">' + icon('check', 18) + '</span>' +
    '<span class="aps-undo-toast-message">' + esc(message) + '</span>' +
    (typeof onUndo === 'function' ? '<button type="button" class="aps-undo-toast-undo" data-undo>Undo</button>' : '') +
    '<button type="button" class="aps-undo-toast-close" data-undo-close aria-label="Close">' + icon('x', 16) + '</button>';
  let timer = null, done = false;
  const dismiss = (now = false) => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    if (currentToast?.toast === toast) currentToast = null;
    if (now) {toast.remove();return;}
    toast.classList.add('is-leaving');
    setTimeout(() => toast.remove(), 180);
  };
  const arm = () => {clearTimeout(timer);timer = setTimeout(() => dismiss(), timeout);};
  toast.addEventListener('click', async (event) => {
    if (event.target.closest('[data-undo-close]')) {dismiss();return;}
    if (!event.target.closest('[data-undo]')) return;
    dismiss();
    await onUndo();
  });
  // Pause while the pointer or keyboard is on it, so Undo stays reachable.
  toast.addEventListener('pointerenter', () => clearTimeout(timer));
  toast.addEventListener('pointerleave', arm);
  toast.addEventListener('focusin', () => clearTimeout(timer));
  toast.addEventListener('focusout', arm);
  doc.body.append(toast);
  arm();
  currentToast = {toast, dismiss};
  return dismiss;
}
