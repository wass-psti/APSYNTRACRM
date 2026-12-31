/** CP-BOARD-VIEWS-12: table views of one board.
 * A view is another way to look at the same rows and columns: its own sort, filter,
 * hidden columns, column order and grouping. It never holds board data.
 */
import {icon, esc} from './essential-popup.js';
import {avatarImageMarkup} from '../../profile-avatar.js';
import {defaultFilters, filterCount} from './toolbar-filter.js';
import {defaultDisplay} from './toolbar-display-options.js';

export const MAIN_VIEW = 'main';
export const MAIN_VIEW_NAME = 'Main table';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const strings = value => Array.isArray(value) ? [...new Set(value.filter(v => typeof v === 'string' && v.length <= 120))].slice(0, 200) : [];
const direction = value => value === 'desc' ? 'desc' : 'asc';

/** Stored settings are data: every field is checked, and defaults are dropped so that
 * two views with the same effect compare equal. */
export function normalizeViewState(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const sort = (Array.isArray(source.sort) ? source.sort : []).filter(r => typeof r?.key === 'string' && r.key)
    .slice(0, 20).map(r => ({key: r.key, direction: direction(r.direction)}));
  let filters = null;
  const f = source.filters;
  if (f && typeof f === 'object') {
    const text = value => typeof value === 'string' ? value : '';
    const groups = (Array.isArray(f.groups) ? f.groups : []).slice(0, 10).map(g => ({
      join: g?.join === 'or' ? 'or' : 'and', ...(g?.outerJoin ? {outerJoin: g.outerJoin === 'or' ? 'or' : 'and'} : {}),
      rules: (Array.isArray(g?.rules) ? g.rules : []).slice(0, 20).map(r => ({key: text(r?.key), op: text(r?.op), value: text(r?.value)}))
    })).filter(g => g.rules.length);
    const quick = (Array.isArray(f.quick) ? f.quick : []).filter(q => typeof q?.key === 'string').slice(0, 100).map(q => ({key: q.key, value: q.value}));
    const next = {...defaultFilters(), quick, ...(groups.length ? {groups} : {})};
    next.rootOrder = (Array.isArray(f.rootOrder) ? f.rootOrder : []).filter(e => next.groups[e?.group] && Number.isInteger(e.rule) && e.rule < next.groups[e.group].rules.length)
      .map(e => ({group: e.group, rule: e.rule}));
    if (!next.rootOrder.length) next.rootOrder = [...next.groups[0].rules.map((_, rule) => ({group: 0, rule})), ...next.groups.slice(1).map((_, i) => ({group: i + 1, rule: -1}))];
    if (filterCount(next) > 0) filters = {...next, mode: f.mode === 'advanced' ? 'advanced' : 'quick'};
  }
  const g = source.grouping, grouping = typeof g?.key === 'string' && g.key
    ? {key: g.key, direction: direction(g.direction), showEmpty: g.showEmpty === true, scope: g.scope === 'column' ? 'column' : 'board'} : null;
  const d = source.display, height = n => [1, 2, 3].includes(Number(n)) ? Number(n) : 1;
  const display = d && typeof d === 'object' ? {header: height(d.header), item: height(d.item),
    rules: Array.isArray(d.rules) && d.rules.length ? structuredClone(d.rules.slice(0, 20)) : defaultDisplay().rules} : null;
  return {sort, filters, grouping, pin: typeof source.pin === 'string' ? source.pin : '',
    display: display && JSON.stringify(display) !== JSON.stringify(defaultDisplay()) ? display : null,
    hidden: strings(source.hidden), columns: strings(source.columns)};
}
export const sameViewState = (a, b) => JSON.stringify(normalizeViewState(a)) === JSON.stringify(normalizeViewState(b));
/** The three stored parts of a view. Hidden columns on the main table stay personal. */
export function viewPatch(state, {main = false} = {}) {
  const {sort, filters, grouping, pin, display, hidden, columns} = normalizeViewState(state);
  return {sort, filters: filters || {}, config: {grouping, pin, display, ...(main ? {} : {hidden, columns})}};
}

export function readViews(value, boardId) {
  if (value?.board_id !== boardId || !Array.isArray(value.views) || value.views.length > 60) throw Error('Board views could not be verified.');
  const rows = value.views.map(row => {
    if (!UUID.test(row?.id) || typeof row.name !== 'string' || !Number.isFinite(Date.parse(row.updated_at))) throw Error('Board views could not be verified.');
    return {id: row.id, main: row.is_main === true, name: row.name, updatedAt: row.updated_at, createdAt: row.created_at,
      creator: {id: UUID.test(row.created_by) ? row.created_by : null, name: String(row.creator_name || 'Former member'), avatar: row.creator_avatar || null},
      state: normalizeViewState({...(row.config && typeof row.config === 'object' ? row.config : {}), sort: row.sort, filters: row.filters})};
  });
  return {boardId, editable: value.editable === true, main: rows.find(r => r.main) || null, views: rows.filter(r => !r.main),
    order: strings(value.order), hidden: strings(value.hidden)};
}
/** Tabs in this person's order. Any view, the main table included, can be hidden by the
 * person who sees it; the last shown tab cannot. */
export function viewTabs(model) {
  const all = [{key: MAIN_VIEW, name: MAIN_VIEW_NAME, main: true, hidden: model?.hidden?.includes(MAIN_VIEW) === true, view: model?.main || null},
    ...(model?.views || []).map(v => ({key: v.id, name: v.name, main: false, hidden: model.hidden.includes(v.id), view: v}))];
  const order = model?.order || [], place = tab => { const i = order.indexOf(tab.key); return i < 0 ? order.length + all.indexOf(tab) : i; };
  return [...all].sort((a, b) => place(a) - place(b));
}
export function moveViewTab(model, key, where) {
  const tabs = viewTabs(model), shown = tabs.filter(t => !t.hidden).map(t => t.key), from = shown.indexOf(key);
  if (from < 0) return null;
  const to = {back: from - 1, ahead: from + 1, first: 0, last: shown.length - 1}[where];
  if (!Number.isInteger(to) || to < 0 || to >= shown.length || to === from) return null;
  shown.splice(to, 0, ...shown.splice(from, 1));
  return [...shown, ...tabs.filter(t => t.hidden).map(t => t.key)];
}

export function renderViewTabs({model, active = MAIN_VIEW, renaming = null, href = '#', itemsActive = true} = {}) {
  const tabs = viewTabs(model), hidden = tabs.filter(t => t.hidden);
  // A hidden view that was opened from "All" shows as a last tab until another view is opened.
  return [...tabs.filter(t => !t.hidden), ...hidden.filter(t => itemsActive && t.key === active)].map(t => {
    const on = itemsActive && t.key === active;
    if (renaming === t.key) return '<div class="board-tab-slot bv-slot"><input class="bv-rename" data-board-view-rename="' + esc(t.key) + '" value="' + esc(t.name) +
      '" maxlength="80" aria-label="View name" data-aps-input-native autocomplete="off"></div>';
    return '<div class="board-tab-slot bv-slot' + (on ? ' is-active' : '') + '"' + (t.main ? ' data-board-tab-slot="items"' : '') + '>' +
      '<a role="tab" draggable="false" data-board-view="' + esc(t.key) + '"' + (t.main ? ' data-board-tab="items"' : '') + ' aria-selected="' + on + '" class="tab' + (on ? ' active' : '') +
      '" href="' + esc(href) + '"' + (on ? ' aria-current="page"' : '') + '>' + esc(t.name) + '</a>' +
      (on && model ? '<button type="button" class="bv-more" data-action="board-view-menu" data-view="' + esc(t.key) + '" aria-haspopup="menu" aria-expanded="false" aria-label="Options for ' + esc(t.name) + '">' + icon('ellipsis', 16) + '</button>' : '') +
      '</div>';
  }).join('') + (hidden.length
    ? '<button type="button" class="bv-all" data-action="board-view-all" aria-haspopup="dialog" aria-expanded="false" aria-label="All views, ' + hidden.length + ' hidden"><span>All</span>' + icon('chevron-down', 16) + '</button>' : '') +
    (model?.editable
    ? '<button type="button" class="bv-add" data-action="board-view-add" aria-haspopup="menu" aria-expanded="false" aria-label="Add view" data-aps-board-tip="Add view">' + icon('plus', 16) + '</button>' : '');
}

const item = (action, glyph, label, {disabled = false, sub = false, danger = false, data = ''} = {}) =>
  '<button type="button" role="menuitem" class="bv-item' + (danger ? ' is-danger' : '') + '" data-bv="' + action + '"' + data + (disabled ? ' disabled' : '') +
  (sub ? ' aria-haspopup="menu" aria-expanded="false"' : '') + '>' + (glyph ? icon(glyph, 16) : '') + '<span>' + esc(label) + '</span>' + (sub ? icon('chevron-right', 14) : '') + '</button>';
const initials = name => name.split(/\s+/).map(s => s[0]).slice(0, 2).join('').toUpperCase();

let closeMenu = null;
export function closeViewMenu() { closeMenu?.(); }
function openMenu(anchor, label, {onPick, mountAvatars, role = 'menu'} = {}) {
  const again = anchor.getAttribute('aria-expanded') === 'true';
  closeViewMenu();
  if (again) return null;
  const doc = anchor.ownerDocument, win = doc.defaultView, abort = new AbortController(), {signal} = abort;
  const node = doc.createElement('div');
  node.className = 'bv-menu'; node.setAttribute('role', role); node.setAttribute('aria-label', label); node.setAttribute('popover', 'manual');
  doc.body.append(node); node.showPopover();
  anchor.setAttribute('aria-expanded', 'true');
  const close = ({focus = false} = {}) => { abort.abort(); node.remove(); anchor.setAttribute('aria-expanded', 'false'); if (closeMenu === close) closeMenu = null; if (focus && anchor.isConnected) anchor.focus({preventScroll: true}); };
  closeMenu = close;
  const place = () => {
    if (!anchor.isConnected) { close(); return; }
    const r = anchor.getBoundingClientRect();
    node.style.left = Math.max(8, Math.min(r.left, win.innerWidth - node.offsetWidth - 8)) + 'px';
    node.style.top = Math.max(8, Math.min(r.bottom + 6, win.innerHeight - node.offsetHeight - 8)) + 'px';
  };
  const paint = html => { node.innerHTML = html; mountAvatars?.(node); place(); node.querySelector('[data-bv]:not([disabled])')?.focus({preventScroll: true}); };
  node.addEventListener('click', event => { const b = event.target.closest('[data-bv]'); if (b && !b.disabled) { event.stopPropagation(); onPick(b.dataset.bv, {button: b, close, paint, node}); } }, {signal});
  node.addEventListener('keydown', event => {
    if (event.key === 'Tab') { close({focus: true}); return; }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) || event.target.matches?.('input') && !event.key.startsWith('Arrow')) return;
    const rows = [...node.querySelectorAll('[data-bv]:not([disabled])')].filter(row => row.offsetParent !== null), at = rows.indexOf(doc.activeElement); event.preventDefault();
    rows[event.key === 'Home' ? 0 : event.key === 'End' ? rows.length - 1 : (at + (event.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length]?.focus({preventScroll: true});
  }, {signal});
  doc.addEventListener('pointerdown', event => { if (!node.contains(event.target) && !anchor.contains(event.target)) close(); }, {capture: true, signal});
  doc.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close({focus: true}); } }, {capture: true, signal});
  win.addEventListener('resize', place, {signal});
  return {paint, close, node};
}
/** The "+" menu: a new table view. */
export function openAddViewMenu(anchor, {onAdd}) {
  openMenu(anchor, 'Board views', {onPick: (action, {close}) => { close(); onAdd(); }})?.paint(
    '<div class="bv-title">Board views</div>' + item('table', 'layout-grid', 'Table') + '<p class="bv-note">Shows the same rows and columns. Sort, filter, hide and group them your way.</p>');
}
/** The "All" menu: find any view, shown or hidden, and open it. */
export function openAllViewsMenu(anchor, {model, active, onOpen}) {
  const tabs = viewTabs(model), closed = new Set();
  const section = (key, label, rows) => rows.length ? '<button type="button" class="bv-item bv-section" data-bv="section" data-section="' + key + '" aria-expanded="' + !closed.has(key) + '">' +
    icon('chevron-down', 16) + '<span>' + label + ' (' + rows.length + ')</span></button>' + (closed.has(key) ? '' : '<div role="group" aria-label="' + label + '">' + rows.map(t =>
      '<button type="button" class="bv-item bv-view' + (t.key === active ? ' is-open' : '') + '" data-bv="open" data-view="' + esc(t.key) + '"' + (t.key === active ? ' aria-current="true"' : '') + '>' +
      icon('layout-grid', 16) + '<span>' + esc(t.name) + '</span></button>').join('') + '</div>') : '';
  const list = query => {
    const found = tabs.filter(t => t.name.toLocaleLowerCase().includes(query)), shown = found.filter(t => !t.hidden), hidden = found.filter(t => t.hidden);
    return section('shown', 'In the bar', shown) + (shown.length && hidden.length ? '<hr>' : '') + section('hidden', 'Hidden', hidden) + (found.length ? '' : '<p class="bv-none">No views found</p>');
  };
  const menu = openMenu(anchor, 'All views', {role: 'dialog', onPick: (action, {button, close, node}) => {
    if (action === 'open') { close(); onOpen(button.dataset.view); return; }
    const key = button.dataset.section; if (!closed.delete(key)) closed.add(key);
    fill(); node.querySelector('[data-section="' + key + '"]')?.focus({preventScroll: true});
  }});
  if (!menu) return;
  const {node} = menu, fill = () => { node.querySelector('.bv-list').innerHTML = list(node.querySelector('input').value.trim().toLocaleLowerCase()); };
  menu.paint('<label class="bv-search" data-aps-search-native data-aps-input-native>' + icon('search', 16) + '<input type="search" aria-label="Search view" placeholder="Search view" autocomplete="off" data-aps-search-native data-aps-input-native></label><div class="bv-list">' + list('') + '</div>');
  const input = node.querySelector('input');
  input.addEventListener('input', fill); input.focus({preventScroll: true});
}
/** The "···" menu of the open tab. */
export function openViewMenu(anchor, {model, tab, mountAvatars, onRename, onDuplicate, onDelete, onMove, onHide, onShow}) {
  const shown = viewTabs(model).filter(t => !t.hidden), at = shown.findIndex(t => t.key === tab.key), edit = model.editable;
  const creator = tab.main ? null : tab.view?.creator, date = creator && new Date(tab.view.createdAt).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'});
  const moves = () => '<div class="bv-sub" role="group" aria-label="Reorder">' + item('back', '', 'Move back', {disabled: at === 0}) + item('ahead', '', 'Move ahead', {disabled: at === shown.length - 1}) +
    item('first', '', 'Move to first', {disabled: at === 0}) + item('last', '', 'Move to last', {disabled: at === shown.length - 1}) + '</div>';
  const main = open => (creator ? '<div class="bv-creator"><span class="bv-avatar">' + avatarImageMarkup(initials(creator.name), {path: creator.avatar, userId: creator.avatar ? creator.id : null}) +
      '</span><span>Created by ' + esc(creator.name) + '<small>' + esc(date) + '</small></span></div>' : '') +
    item('rename', 'pencil', 'Rename view', {disabled: !edit || tab.main}) + item('duplicate', 'copy', 'Duplicate view', {disabled: !edit}) +
    '<hr><div class="bv-title">Only affects you</div>' + item('reorder', 'arrow-right-left', 'Reorder', {sub: true, disabled: tab.hidden || shown.length < 2}) + (open ? moves() : '') +
    (tab.hidden ? item('show', 'eye', 'Unhide') : item('hide', 'eye-off', 'Hide', {disabled: shown.length < 2})) + '<hr>' + item('delete', 'trash-2', 'Delete view', {disabled: !edit || tab.main, danger: true});
  let open = false;
  const menu = openMenu(anchor, 'Options for ' + tab.name, {mountAvatars, onPick: (action, {close, paint, node}) => {
    if (action === 'reorder') { open = !open; paint(main(open)); node.querySelector('[data-bv="reorder"]').setAttribute('aria-expanded', String(open)); node.querySelector(open ? '.bv-sub [data-bv]:not([disabled])' : '[data-bv="reorder"]')?.focus(); return; }
    if (action === 'delete') { paint('<div class="bv-confirm"><strong>Delete “' + esc(tab.name) + '”?</strong><p>Everyone loses this view. The board’s rows and columns stay.</p><div>' + item('cancel', '', 'Cancel') + item('confirm', '', 'Delete', {danger: true}) + '</div></div>'); return; }
    close({focus: action === 'cancel'});
    ({rename: onRename, duplicate: onDuplicate, hide: onHide, show: onShow, confirm: onDelete})[action]?.();
    if (['back', 'ahead', 'first', 'last'].includes(action)) onMove(action);
  }});
  menu?.paint(main(false));
}
/** The "···" menu beside a row. */
export function openRowMenu(anchor, {name, term, canEdit, onPick}) {
  openMenu(anchor, 'Options for ' + name, {onPick: (action, {close}) => { close({focus: false}); onPick(action); }})?.paint(
    item('open', 'message-circle', 'Open updates') + (canEdit ? item('rename', 'pencil', 'Rename') + item('subitem', 'layers', 'Add subitem') +
      '<hr>' + item('duplicate', 'copy', 'Duplicate') + item('move', 'arrow-right', 'Move to') + item('below', 'plus', 'Add another ' + term) +
      '<hr>' + item('archive', 'archive', 'Archive') + item('delete', 'trash-2', 'Delete', {danger: true}) : ''));
}
