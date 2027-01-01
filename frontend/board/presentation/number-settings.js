/** Numbers column settings, matching monday.com's panel.
 *
 * Unit is a segmented control (None / $ / € / £ / % / free text) with a compact
 * L-R direction toggle beside it; changes save live rather than behind an Apply
 * button. The database re-normalizes whatever this sends.
 */
import {positionColumnPopup} from './status-picker.js';
import {numberSettings, numberPreview, NUMBER_SEPARATORS, NUMBER_FUNCTIONS}
  from '../columns/essential-formats.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g,
  c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

/** The fixed units monday offers before "Type your own". */
const QUICK_UNITS = ['$', '€', '£', '%'];
const SAVE_DELAY = 500;

let active = null;
let activeTrigger = null;

export function closeNumberSettings() {
  active?.();
}

let held = null;

/** For a board redraw: the open panel waits and goes back under its column in the
 * new table. Without that column it closes, unless its own change is still being saved. */
export function holdNumberSettings() {
  const panel = held;
  if (!panel) return;
  panel.pause();
  queueMicrotask(() => {
    if (held === panel) panel.resume();
  });
}

/** After a save: puts a panel that is still waiting back under its column. */
export function resumeNumberSettings() {
  held?.resume({last: true});
}

export function openNumberSettings(trigger, {column, findTrigger = null, canManage = false, onApply} = {}) {
  if (activeTrigger === trigger) {
    closeNumberSettings();
    return;
  }
  closeNumberSettings();
  const doc = trigger.ownerDocument;
  const win = doc.defaultView;
  const host = trigger.closest('.aps-board-shell');
  let paused = false;
  let focused = null;
  if (!host) return;

  const title = (column?.data_type === 'formula' ? 'Formula' : 'Numbers') + ' column settings';
  const popup = doc.createElement('section');
  popup.className = 'mb141-number-popup';
  popup.setAttribute('role', 'dialog');
  popup.setAttribute('aria-label', title);

  let draft = numberSettings(column?.config);
  let saved = {...draft};
  let status = '';
  let error = '';
  let timer = null;
  let inFlight = false;

  const asConfig = (source = draft) => ({
    unit: {symbol: source.symbol, position: source.position},
    decimals: source.decimals,
    thousands: source.thousands,
    separator: source.separator,
    function: source.fn
  });

  /** The same column's button after the table was drawn again. */
  const follow = () => {
    const next = findTrigger?.();
    if (!next?.closest('.aps-board-shell')) return false;
    trigger = next;
    activeTrigger = next;
    next.setAttribute('aria-expanded', 'true');
    return true;
  };
  const place = () => {
    if (paused) return;
    if (!trigger.isConnected && !follow()) {
      close();
      return;
    }
    positionColumnPopup(popup, trigger, {center: true});
  };
  const close = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
      // A pending edit must not be lost just because the panel was dismissed.
      void commit();
    }
    popup.remove();
    doc.removeEventListener('pointerdown', outside, true);
    doc.removeEventListener('keydown', keys, true);
    doc.removeEventListener('scroll', scrolled, true);
    win.removeEventListener('resize', place);
    trigger.setAttribute('aria-expanded', 'false');
    if (active === close) {
      active = null;
      activeTrigger = null;
      held = null;
    }
  };
  const outside = event => {
    if (!paused && !popup.contains(event.target) && !trigger.contains(event.target)) close();
  };
  const keys = event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      trigger.focus();
    }
  };
  const scrolled = event => {
    if (!popup.contains(event.target)) place();
  };

  active = close;
  activeTrigger = trigger;
  held = {
    pause() {
      if (!paused && popup.contains(doc.activeElement)) {
        focused = ['symbol', 'decimals', 'thousands', 'separator', 'function']
          .map(name => '[data-' + name + ']').find(selector => doc.activeElement.matches(selector)) || null;
      }
      paused = true;
    },
    resume({last = false} = {}) {
      if (!paused) return;
      if (!trigger.isConnected && !follow()) {
        if (last || !inFlight) close();
        return;
      }
      paused = false;
      trigger.closest('.aps-board-shell').append(popup);
      place();
    }
  };
  host.append(popup);
  trigger.setAttribute('aria-expanded', 'true');
  doc.addEventListener('pointerdown', outside, true);
  doc.addEventListener('keydown', keys, true);
  doc.addEventListener('scroll', scrolled, true);
  win.addEventListener('resize', place);

  /** Saves only a real change, and never two writes at once. */
  async function commit() {
    if (!canManage || inFlight) return;
    const next = asConfig();
    if (JSON.stringify(next) === JSON.stringify(asConfig(saved))) return;
    inFlight = true;
    const attempt = {...draft};
    try {
      await onApply(next);
      saved = attempt;
      error = '';
      status = 'Saved';
    } catch (saveError) {
      error = saveError?.message || 'Unable to save. Refresh before retrying.';
      status = '';
    } finally {
      inFlight = false;
      if (popup.isConnected) {
        const typing = popup.contains(doc.activeElement) && doc.activeElement.matches('[data-symbol]');
        const caret = typing ? doc.activeElement.selectionStart : null;
        draw();
        const field = typing ? popup.querySelector('[data-symbol]') : focused && popup.querySelector(focused);
        field?.focus({preventScroll: true});
        if (typing) field?.setSelectionRange(caret, caret);
        focused = null;
      }
    }
    // A choice made while the last one was being saved is saved next.
    if (!error && !timer) void commit();
  }
  function queueSave({immediate = false} = {}) {
    status = '';
    if (timer) clearTimeout(timer);
    if (immediate) {
      timer = null;
      void commit();
      return;
    }
    timer = setTimeout(() => {
      timer = null;
      void commit();
    }, SAVE_DELAY);
  }

  function draw() {
    const custom = draft.symbol !== '' && !QUICK_UNITS.includes(draft.symbol);
    popup.innerHTML =
      '<h4 class="mb141-title">' + title + '</h4>' +

      '<div class="mb141-head-row">' +
        '<span class="mb141-label" id="mb141-unit-label">Unit</span>' +
        '<span class="mb141-label" id="mb141-dir-label">Direction</span>' +
      '</div>' +
      '<div class="mb141-head-row">' +
        '<div class="mb141-segment" role="group" aria-labelledby="mb141-unit-label">' +
          '<button type="button" data-unit="" aria-pressed="' + (draft.symbol === '') + '">None</button>' +
          QUICK_UNITS.map(symbol =>
            '<button type="button" data-unit="' + esc(symbol) + '" aria-pressed="' +
              (draft.symbol === symbol) + '">' + esc(symbol) + '</button>').join('') +
          '<input class="mb141-unit-free" data-symbol maxlength="8" placeholder="Type your own" ' +
            'aria-label="Custom unit" value="' + esc(custom ? draft.symbol : '') + '" />' +
        '</div>' +
        '<div class="mb141-segment mb141-direction" role="group" aria-labelledby="mb141-dir-label">' +
          '<button type="button" data-position="left" aria-pressed="' +
            (draft.position === 'left') + '" aria-label="Unit before the number">L</button>' +
          '<button type="button" data-position="right" aria-pressed="' +
            (draft.position === 'right') + '" aria-label="Unit after the number">R</button>' +
        '</div>' +
      '</div>' +

      '<span class="mb141-label" id="mb141-dec-label">Decimal places</span>' +
      '<select data-decimals aria-labelledby="mb141-dec-label">' +
        ['auto', '0', '1', '2', '3', '4'].map(option =>
          '<option value="' + option + '"' + (draft.decimals === option ? ' selected' : '') + '>' +
            (option === 'auto' ? 'Automatic' : option) + '</option>').join('') +
      '</select>' +

      '<label class="mb141-check"><input type="checkbox" data-thousands' +
        (draft.thousands ? ' checked' : '') + ' /><span>Show thousands separator</span></label>' +

      '<span class="mb141-label" id="mb141-sep-label">Numeric separators</span>' +
      '<select data-separator aria-labelledby="mb141-sep-label"' +
        (draft.thousands ? '' : ' disabled') + '>' +
        Object.entries(NUMBER_SEPARATORS).map(([key, marks]) =>
          '<option value="' + key + '"' + (draft.separator === key ? ' selected' : '') + '>' +
            esc(marks.label) + '</option>').join('') +
      '</select>' +

      '<span class="mb141-label" id="mb141-fn-label">Column summary</span>' +
      '<select data-function aria-labelledby="mb141-fn-label">' +
        NUMBER_FUNCTIONS.map(([key, label]) =>
          '<option value="' + key + '"' + (draft.fn === key ? ' selected' : '') + '>' +
            esc(label) + '</option>').join('') +
      '</select>' +

      '<p class="mb141-preview">Preview: ' + esc(numberPreview(asConfig())) +
        (status ? '<span class="mb141-status" role="status">' + esc(status) + '</span>' : '') +
      '</p>' +
      (canManage ? '' : '<p class="mb141-note">You do not have permission to change this column.</p>') +
      (error ? '<p role="alert" class="mb141-error">' + esc(error) + '</p>' : '');
    place();
  }

  popup.addEventListener('input', event => {
    const target = event.target;
    if (target.hasAttribute('data-symbol')) {
      draft.symbol = target.value.slice(0, 8);
      const caret = target.selectionStart;
      draw();
      const field = popup.querySelector('[data-symbol]');
      field?.focus();
      field?.setSelectionRange(caret, caret);
      queueSave();
      return;
    }
    if (target.hasAttribute('data-thousands')) draft.thousands = target.checked;
    else if (target.hasAttribute('data-decimals')) draft.decimals = target.value;
    else if (target.hasAttribute('data-separator')) draft.separator = target.value;
    else if (target.hasAttribute('data-function')) draft.fn = target.value;
    else return;
    draw();
    queueSave({immediate: true});
  });

  popup.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    event.stopPropagation();
    if ('unit' in button.dataset) draft.symbol = button.dataset.unit;
    else if ('position' in button.dataset) draft.position = button.dataset.position;
    else return;
    draw();
    queueSave({immediate: true});
  });

  draw();
  const custom = draft.symbol !== '' && !QUICK_UNITS.includes(draft.symbol);
  if (custom) popup.querySelector('[data-symbol]')?.focus({preventScroll: true});
}
