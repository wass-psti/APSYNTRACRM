/** Revision 148: the reference column-header sort control.
 *
 * Hovering a column header shows a round sort button above its title
 * ("Sort"). Clicking sorts the board by that column, ascending first, then
 * toggling. While the sort is not yet saved, "clear" and "save" sit on either
 * side of the button; the sorted column keeps its button visible in every
 * group. Presentation only: sorting never changes stored records.
 */
import {icon as svgIcon} from './essential-popup.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const icon = name => svgIcon(name, 14);

/** headerSort: {key, direction: 'asc'|'desc', unsaved: boolean, sortable(key)} */
export function headerSortMarkup(column, headerSort) {
  if (!headerSort || !column?.key || !headerSort.sortable?.(column.key)) return '';
  const active = headerSort.key === column.key;
  const direction = active ? headerSort.direction : '';
  const next = direction === 'asc' ? 'desc' : 'asc';
  const title = String(column.title || column.key);
  return '<span class="mb148-sort' + (active ? ' is-active' : '') + '" data-mb148-direction="' + (direction || 'none') + '">' +
    (active && headerSort.unsaved
      ? '<button type="button" class="mb148-sort-link" data-action="board-header-sort-clear" data-column-key="' + esc(column.key) +
        '" aria-label="Clear sort by ' + esc(title) + '">clear</button>'
      : '') +
    '<button type="button" class="mb148-sort-button" data-action="board-header-sort" data-column-key="' + esc(column.key) +
      '" data-direction="' + next + '" aria-label="Sort by ' + esc(title) + ', ' + (next === 'asc' ? 'ascending' : 'descending') +
      '" aria-pressed="' + active + '" data-aps-board-tip="Sort">' +
      icon(direction === 'asc' ? 'arrow-up' : direction === 'desc' ? 'arrow-down' : 'arrow-up-down') + '</button>' +
    (active && headerSort.unsaved
      ? '<button type="button" class="mb148-sort-link" data-action="board-header-sort-save" data-column-key="' + esc(column.key) +
        '" aria-label="Save sort by ' + esc(title) + ' for this board">save</button>'
      : '') +
    '</span>';
}

const STORE = 'aps.board.headerSort.v1';
function read(storage) {
  try { const raw = JSON.parse(storage?.getItem(STORE) || '{}'); return raw && typeof raw === 'object' ? raw : {}; } catch { return {}; }
}
/** The saved header sort for this person and board, or null. */
export function savedHeaderSort(scope, storage = globalThis.localStorage) {
  const entry = read(storage)[scope];
  return entry && typeof entry.key === 'string' && entry.key && ['asc', 'desc'].includes(entry.direction)
    ? {key: entry.key, direction: entry.direction} : null;
}
export function saveHeaderSort(scope, sort, storage = globalThis.localStorage) {
  const all = read(storage);
  if (sort) all[scope] = {key: sort.key, direction: sort.direction}; else delete all[scope];
  try { storage?.setItem(STORE, JSON.stringify(all)); } catch {}
}
