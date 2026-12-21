/**
 * CP-TT-SORT-PREF-01: per-user sort order for the TimeTracker Log and Reports.
 * Saved in this browser per workspace and user, like other CRM view preferences, so it
 * survives closing the browser and never affects anyone else. Newest first by default.
 */
import { lucideMarkup } from '../../lucide-icons.js';
const prefix = 'apsyntra.crm.tt.sort.v1:';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const TT_SORT_SURFACES = Object.freeze(['log', 'reports']);
export const TT_SORT_ORDERS = Object.freeze(['newest', 'oldest']);

// Holds the choice for this visit when the browser refuses to save it.
const memory = new Map();
function browserStorage() { try { return globalThis.localStorage; } catch { return null; } }
function key(surface, scope) {
  const { workspaceId, userId } = scope || {};
  return TT_SORT_SURFACES.includes(surface) && uuid.test(String(workspaceId)) && uuid.test(String(userId))
    ? prefix + surface + ':' + String(workspaceId).toLowerCase() + '|' + String(userId).toLowerCase() : null;
}
/** The saved order for this user, or 'newest' when none is saved or storage is unavailable. */
export function readTimeTrackerSortPreference(surface, scope, storage = browserStorage()) {
  const id = key(surface, scope);
  if (!id) return 'newest';
  try {
    if (storage) { const value = storage.getItem(id); if (TT_SORT_ORDERS.includes(value)) return value; }
  } catch { /* fall through to this visit's choice */ }
  return memory.get(id) || 'newest';
}
export function saveTimeTrackerSortPreference(surface, scope, order, storage = browserStorage()) {
  const id = key(surface, scope);
  if (!id || !TT_SORT_ORDERS.includes(order)) return false;
  memory.set(id, order);
  if (!storage) return false;
  try {
    // Newest is the default: store nothing for it, so the default can change centrally.
    if (order === 'newest') storage.removeItem(id); else storage.setItem(id, order);
    return true;
  } catch { return false; }
}
export const toggleTimeTrackerSort = order => order === 'oldest' ? 'newest' : 'oldest';

/** Header text, tooltip and aria-sort for a sortable date column. */
export function timeTrackerSortHeader(order) {
  const oldest = order === 'oldest';
  return {
    ariaSort: oldest ? 'ascending' : 'descending',
    hint: oldest ? 'Oldest first' : 'Newest first',
    title: (oldest ? 'Sorted oldest first' : 'Sorted newest first') + '. Select to show ' + (oldest ? 'newest' : 'oldest') + ' first.'
  };
}
/** Markup of the sort direction icon (down = newest first, up = oldest first). */
export function timeTrackerSortIconMarkup(order) {
  return '<svg class="tt-sort-icon' + (order === 'oldest' ? ' is-up' : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + lucideMarkup('chevron-down') + '</svg>';
}
