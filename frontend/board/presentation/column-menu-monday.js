/** Revision 145: the column header menu laid out as monday.com's.
 *
 *   Settings            >   (customize, description, restrictions, summary)
 *   ─────
 *   Filter
 *   Sort                >   ascending / descending (this view)
 *   Collapse
 *   Group by
 *   ─────
 *   Duplicate column    >   Column only / Column and cell values
 *   Add column to the right >  column types
 *   Change column type  >   column types (only while the column is empty)
 *   ─────
 *   Column extensions   >   extras this CRM adds: width, notifications, checks
 *   ─────
 *   Rename
 *   Hide column
 *   Delete
 *
 * Every leaf is an ordinary [data-action] button, so the app's existing
 * dispatcher, permission checks and signed writes handle it. Flyouts are
 * manual top-layer popovers so the scrolling board cannot clip them.
 */
import {lucideMarkup} from '../../lucide-icons.js';
import {groupSubmenuPosition} from './group-menu.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g,
  c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

const svg = (name, extra = '') => {
  const markup = lucideMarkup(name);
  return markup ? '<svg class="aps-action-icon mb145-menu-icon' + (extra ? ' ' + extra : '') +
    '" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + markup + '</svg>' : '';
};

export const COLUMN_TYPE_TILES = {
  status: ['#00c875', 'align-left'], dropdown: ['#00c875', 'circle-chevron-down'], text: ['#ffcb00', 'type'],
  date: ['#a25ddc', 'calendar'], people: ['#66ccff', 'user-round'], number: ['#ffcb00', 'hash'],
  timeline: ['#a25ddc', 'align-left'], checkbox: ['#fdab3d', 'square-check'], long_text: ['#fdab3d', 'file-text'],
  email: ['#579bfc', 'at-sign'], url: ['#e2445c', 'link'], phone: ['#579bfc', 'phone'], rating: ['#fdab3d', 'star'],
  percentage: ['#fdab3d', 'hash'], files: ['#ff7575', 'file'], doc: ['#ff7575', 'file-text'],
  connect: ['#ff7575', 'git-merge'], formula: ['#4eccc6', 'sigma']
};

const tile = type => {
  const [paint, glyph] = COLUMN_TYPE_TILES[type] || ['#c4c4c4', 'columns-3'];
  const markup = lucideMarkup(glyph);
  return '<span class="mb144-type-tile mb145-type-tile aps-action-icon" data-mb140-paint="' + paint + '" aria-hidden="true">' +
    (markup ? '<svg class="mb144-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + markup + '</svg>' : '') +
    '</span>';
};

/**
 * @param {object} o
 * @param {string} o.key           column key (col:<id>, record, status, ...)
 * @param {string} o.name          column name, for labels
 * @param {string} [o.type]        current data type
 * @param {Array<{type:string,label:string}>} [o.types]  creatable types in picker order
 * @param {object} o.can           which entries are allowed
 * @param {Array<[string,string]>} [o.settings]  [action, label] rows for Settings
 * @param {Array<[string,string]>} [o.extensions]  [action, label] rows for Column extensions
 * @param {number} [o.storedValues] stored cell count, for Change column type
 */
/** Revision 148 adds Filter, Collapse/Expand and Group by, in the reference order. */
export function renderColumnMenu({key, name, type = '', types = [], can = {}, settings = [], extensions = [], storedValues = 0, duplicateBlocked=false, duplicateTip='', statusConversion=null}) {
  const k = esc(key);
  const leaf = (action, label, glyph, extra = '') =>
    '<button type="button" role="menuitem" data-action="' + action + '" data-key="' + k + '"' + extra + '>' +
    svg(glyph) + '<span>' + esc(label) + '</span></button>';
  const parent = (panel, label, glyph, enabled = true, tip = '', badge = '') =>
    '<button type="button" role="menuitem" class="mb145-has-sub" data-mb145-sub="' + panel + '"' +
    (enabled ? ' aria-haspopup="menu" aria-expanded="false"' : ' disabled aria-disabled="true"') +
    (tip ? ' title="' + esc(tip) + '"' : '') + '>' + svg(glyph) + '<span>' + esc(label) + '</span>' +
    (badge ? '<small class="mb145-badge">' + esc(badge) + '</small>' : '') +
    svg('chevron-right', 'mb145-menu-arrow') + '</button>';
  const typeOption = (action, entry, current = false, disabled = false, tip = '') =>
    '<button type="button" role="menuitem" class="mb145-sub-option" data-action="' + action + '" data-key="' + k +
    '" data-type="' + esc(entry.type) + '"' + (current ? ' aria-current="true"' : '') +
    (disabled ? ' disabled aria-disabled="true"' : '') + (tip ? ' title="' + esc(tip) + '"' : '') + '>' +
    tile(entry.type) + '<span>' + esc(entry.label) + '</span></button>';
  const panel = (id, title, body) =>
    '<section class="mb145-column-submenu" data-mb145-panel="' + id + '" role="menu" aria-label="' + esc(title) +
    '" hidden>' + body + '</section>';

  const changeBlocked = storedValues > 0&&!statusConversion;
  const changeTip = changeBlocked
    ? 'Clear this column\u2019s ' + storedValues + ' stored value' + (storedValues === 1 ? '' : 's') +
      ' to change its type'
    : '';

  const view = [];
  if (can.filter) view.push(leaf('board-column-filter', 'Filter', 'filter'));
  if (can.sort) view.push(parent('sort', 'Sort', 'arrow-up-down'));
  if (can.collapse) view.push(can.collapsed
    ? leaf('board-column-collapse', 'Expand', 'chevrons-up-down', ' data-collapse="expand"')
    : leaf('board-column-collapse', 'Collapse', 'chevrons-down-up', ' data-collapse="collapse"'));
  if (can.groupBy) view.push(leaf('board-column-group-by', 'Group by', 'panel-left'));
  const structure = [];
  if (can.duplicate) structure.push(parent('duplicate', 'Duplicate column', 'copy'));
  if (can.addRight && types.length) structure.push(parent('add-right', 'Add column to the right', 'plus'));
  if (can.changeType && types.length) structure.push(parent('change-type', 'Change column type', 'arrow-right-left',
    can.changeTypeReady !== false, can.changeTypeReady === false ? 'Status conversion is not available on this board yet' : ''));
  const tail = [];
  if (can.rename) tail.push(leaf('board-column-rename', 'Rename', 'pencil'));
  if (can.hide) tail.push(leaf('board-column-hide', 'Hide column', 'eye-off'));
  if (can.delete) tail.push(leaf('board-column-delete-custom', 'Delete', 'trash-2'));
  // Sections in the reference order, with one divider between each pair.
  const rows = [
    settings.length ? [parent('settings', 'Settings', 'settings')] : [],
    view, structure,
    extensions.length ? [parent('extensions', 'Column extensions', 'puzzle', true, '', 'New')] : [],
    tail
  ].filter(section => section.length).map(section => section.join('')).join('<hr>');

  const panels = [];
  const options = list => list.map(([action, label, glyph, disabled=false, tip='']) =>
    '<button type="button" role="menuitem" class="mb145-sub-option" data-action="' + action + '" data-key="' + k +
    '"'+(disabled?' disabled aria-disabled="true"':'')+(tip&&disabled?' title="'+esc(tip)+'"':'')+'>'+svg(glyph||'settings')+'<span>' + esc(label) + '</span></button>').join('');
  if (settings.length) panels.push(panel('settings', 'Settings for ' + name, options(settings)));
  if (extensions.length) panels.push(panel('extensions', 'Column extensions for ' + name, options(extensions)));
  if (can.sort) {
    panels.push(panel('sort', 'Sort by ' + name,
      '<button type="button" role="menuitem" class="mb145-sub-option" data-action="board-column-sort" ' +
        'data-key="' + k + '" data-direction="asc">' + svg('arrow-up') + '<span>Sort ascending</span></button>' +
      '<button type="button" role="menuitem" class="mb145-sub-option" data-action="board-column-sort" ' +
        'data-key="' + k + '" data-direction="desc">' + svg('arrow-down') + '<span>Sort descending</span></button>'));
  }
  if (can.duplicate) {
    panels.push(panel('duplicate', 'Duplicate ' + name,
      '<button type="button" role="menuitem" class="mb145-sub-option" data-action="board-column-duplicate" ' +
        'data-key="' + k + '" data-mode="column"'+(duplicateBlocked?' disabled aria-disabled="true" title="'+esc(duplicateTip)+'"':'')+'><span>Column only</span></button>' +
      '<button type="button" role="menuitem" class="mb145-sub-option" data-action="board-column-duplicate" ' +
        'data-key="' + k + '" data-mode="values"'+(duplicateBlocked?' disabled aria-disabled="true" title="'+esc(duplicateTip)+'"':'')+'><span>Column and cell values</span></button>'));
  }
  if (can.addRight && types.length) {
    panels.push(panel('add-right', 'Add a column to the right of ' + name,
      types.map(entry => typeOption('board-column-add-right-type', entry)).join('')));
  }
  if (can.changeType && can.changeTypeReady !== false && types.length) {
    panels.push(panel('change-type', 'Change ' + name + ' column type',
      '<p class="mb145-sub-title">Change ' + esc(name) + ' column to</p>' +
      (changeBlocked ? '<p class="mb145-sub-note">' + esc(changeTip) + '.</p>' : '') +
      types.filter(entry=>!statusConversion||statusConversion.includes(entry.type)).map(entry => typeOption('board-column-change-type', entry, entry.type === type,
        changeBlocked || entry.type === type, entry.type === type ? 'Current type' : changeTip)).join('')));
  }
  return rows + panels.join('');
}

/** Shows a flyout next to its parent row on hover, click or ArrowRight. */
export function installColumnSubmenus(menu) {
  const doc = menu.ownerDocument;
  const win = doc.defaultView;
  const abort = new AbortController();
  const signal = abort.signal;
  const panels = [...menu.querySelectorAll('[data-mb145-panel]')];
  let active = null;
  let anchor = null;

  const hide = () => {
    for (const panel of panels) {
      try { if (panel.matches(':popover-open')) panel.hidePopover(); } catch { /* not open */ }
      panel.hidden = true;
      panel.removeAttribute('popover');
    }
    for (const button of menu.querySelectorAll('[data-mb145-sub]')) button.setAttribute('aria-expanded', 'false');
    active = null;
    anchor = null;
  };
  const place = () => {
    if (!active || !anchor) return;
    const position = groupSubmenuPosition(menu.getBoundingClientRect(), anchor.getBoundingClientRect(),
      {width: active.offsetWidth, height: active.offsetHeight}, {width: win.innerWidth, height: win.innerHeight});
    active.style.setProperty('left', position.left + 'px');
    active.style.setProperty('top', position.top + 'px');
  };
  const show = (key, button, {focus = false} = {}) => {
    const panel = panels.find(node => node.dataset.mb145Panel === key);
    if (!panel || !button || button.disabled) return;
    if (active === panel) {
      if (focus) panel.querySelector('button:not(:disabled)')?.focus({preventScroll: true});
      return;
    }
    hide();
    active = panel;
    anchor = button;
    panel.hidden = false;
    panel.setAttribute('popover', 'manual');
    try { panel.showPopover(); } catch { hide(); return; }
    button.setAttribute('aria-expanded', 'true');
    place();
    if (focus) panel.querySelector('button:not(:disabled)')?.focus({preventScroll: true});
  };

  menu.addEventListener('pointerover', event => {
    const button = event.target.closest('button');
    if (!button || button.closest('[data-mb145-panel]')) return;
    if (button.dataset.mb145Sub) show(button.dataset.mb145Sub, button);
    else hide();
  }, {signal});
  menu.addEventListener('click', event => {
    const button = event.target.closest('[data-mb145-sub]');
    if (!button) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    show(button.dataset.mb145Sub, button, {focus: event.detail === 0});
  }, {capture: true, signal});
  menu.addEventListener('keydown', event => {
    const parent = event.target.closest('[data-mb145-sub]');
    if (parent && (event.key === 'ArrowRight' || event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      show(parent.dataset.mb145Sub, parent, {focus: true});
      return;
    }
    if (!event.target.closest('[data-mb145-panel]')) return;
    if (event.key === 'ArrowLeft' || event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      const previous = anchor;
      hide();
      previous?.focus();
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopImmediatePropagation();
      const options = [...active.querySelectorAll('button:not(:disabled)')];
      const at = options.indexOf(doc.activeElement);
      options[(at + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length]?.focus();
    }
  }, {capture: true, signal});
  doc.addEventListener('scroll', place, {capture: true, signal});
  win.addEventListener('resize', place, {signal});
  return () => {
    hide();
    abort.abort();
  };
}
