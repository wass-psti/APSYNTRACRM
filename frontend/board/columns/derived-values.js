/** CP-BOARD-COLUMN-TYPES-16: values that are not stored in cells. A Formula column is worked
 * out from its row; a Connect boards column lists rows of other boards. Search, sort, filter,
 * group, summary and export read them through boardValues(), like any other column. */
import {evaluateFormula,formulaTree,resolveColumn,FormulaDate,FormulaError} from './formula.js';
import {visibleValue} from '../inline/inline-items.js';
import {isItemId} from './item-id.js';
export const DERIVED_TYPES = new Set(['formula', 'connect']);
const cache = new WeakMap();
const cellKey = (itemId, columnId) => itemId + ':' + columnId;
/** Linked rows are read beside the board. One shared place, because a module can be loaded under
 * two version tags. The app fills it per board and clears it when the person changes. */
const linked = globalThis[Symbol.for('aps.board.connected')] ??= new Map();
export const setConnected = (boardId, data) => { linked.set(boardId, data); };
export const connectedOf = boardId => linked.get(boardId) || null;
export const clearConnected = () => linked.clear();
const isDerived = column => DERIVED_TYPES.has(column?.data_type);

/** Columns a formula can use, named as the board shows them. columns: [{key,title}]. */
export function formulaColumns(detail, columns) {
  const types = new Map((detail?.columns || []).map(c => [c.id, c]));
  return columns.filter(c => c.key !== 'actions').map(c => {
    const ref = c.key.startsWith('col:') ? c.key.slice(4) : c.key, column = types.get(ref);
    return {ref, name: c.title, type: column?.data_type || ({record: 'text', status: 'status', owner: 'people', due: 'date'})[ref] || 'text', itemId: isItemId(column)};
  });
}
function reader(detail, item, stored, config, path) {
  const members = detail.members || [], text = (value, type, cfg) => { const shown = visibleValue(value, type, cfg, null, members); return shown === '—' ? null : shown; };
  return token => {
    const at = token.lastIndexOf('#'), ref = at > 0 ? token.slice(0, at) : token, suffix = at > 0 ? token.slice(at + 1) : '';
    if (ref === 'record') return item.title ?? '';
    if (ref === 'status') return item.status ?? null;
    if (ref === 'owner') return text(item.assignee_id, 'people');
    if (ref === 'due') return FormulaDate.parse(item.due_date);
    const found = resolveColumn(ref, config, (detail.columns || []).map(c => ({ref: c.id, name: String(c.name || ''), column: c})))?.column;
    if (!found) throw new FormulaError('A column of this formula was deleted, or is hidden from you.');
    if (found.data_type === 'formula') {
      if (path.includes(found.id)) throw new FormulaError('This formula uses its own result.');
      const value = formulaValue(detail, item, found, stored, [...path, found.id]);
      if (value?.error) throw new FormulaError('“' + found.name + '”: ' + value.error);
      return typeof value === 'string' ? FormulaDate.parse(value) || value : value;
    }
    const value = found.data_type === 'connect' ? linkedRows(detail, item.id, found.id) : stored(item.id, found.id);
    if (value === null || value === undefined || value === '') return found.data_type === 'checkbox' ? false : null;
    switch (found.data_type) {
      case 'number': case 'rating': case 'percentage': return Number(value);
      case 'checkbox': return value === true;
      case 'date': return FormulaDate.parse(value);
      case 'timeline': return suffix ? FormulaDate.parse(value[suffix]) : text(value, 'timeline');
      default: return text(value, found.data_type, found.config);
    }
  };
}
/** The result of one formula cell: a number, a text, null, or {error}. stored(itemId,columnId) reads a saved value. */
export function formulaValue(detail, item, column, stored = storedReader(detail), path = [column.id]) {
  if (!String(column.config?.formula || '').trim()) return null;
  const {tree, error} = formulaTree(column.config.formula);
  return error ? {error} : evaluateFormula(tree, reader(detail, item, stored, column.config, path));
}
function storedReader(detail) {
  const lookup = new Map((detail?.values || []).map(v => [cellKey(v.item_id, v.column_id), v.value]));
  return (itemId, columnId) => lookup.get(cellKey(itemId, columnId)) ?? null;
}
/** [{id,boardId,name}] — name is null when the person cannot open that board. */
export const linkedRows = (detail, itemId, columnId) => connectedOf(detail?.board?.id)?.cells.get(cellKey(itemId, columnId)) || null;
/** Every value of a board, the derived ones included. The same board gives the same list. */
export function boardValues(detail) {
  const values = detail?.values || [], derived = (detail?.columns || []).filter(c => isDerived(c) && c.visible !== false);
  if (!derived.length) return values;
  let known = cache.get(detail);
  if (known?.values !== values || known.connected !== connectedOf(detail.board?.id)) {
    const stored = storedReader(detail), extra = [];
    for (const column of derived) for (const item of detail.items || []) {
      const value = column.data_type === 'formula' ? formulaValue(detail, item, column, stored) : linkedRows(detail, item.id, column.id);
      if (value !== null) extra.push({item_id: item.id, column_id: column.id, value});
    }
    known = {values, connected: connectedOf(detail.board?.id), all: [...values.filter(v => !derived.some(c => c.id === v.column_id)), ...extra]};
    cache.set(detail, known);
  }
  return known.all;
}
/** One value without building the whole list. */
export function derivedValue(detail, item, columnId) {
  const column = (detail?.columns || []).find(c => c.id === columnId);
  return !isDerived(column) ? undefined : column.data_type === 'formula' ? formulaValue(detail, item, column) : linkedRows(detail, item.id, columnId);
}
