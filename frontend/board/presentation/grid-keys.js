/** CP-BOARD-VIEWS-12: spreadsheet keys on board cells.
 * Arrows move, Enter opens the cell, typing replaces it, Delete clears it, and copy and
 * paste work on one cell or on a block copied from Excel or Google Sheets.
 */
export const PASTE_CELL_LIMIT = 50;
const CELL = '[data-action="inline-cell-start"]';
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const iso = (y, m, d) => { const v = new Date(Date.UTC(y, m - 1, d)); return v.getUTCFullYear() === y && v.getUTCMonth() === m - 1 && v.getUTCDate() === d ? v.toISOString().slice(0, 10) : null; };

/** Reads pasted text for a column. Returns {value} or {error}; empty text clears the cell. */
export function pastedValue(text, type, config = {}, today = new Date()) {
  const raw = String(text ?? '').trim();
  if (!raw || raw === '—') return {value: null};
  const byLabel = (list, name) => list.find(o => String(o[name] ?? '').trim().toLowerCase() === raw.toLowerCase());
  if (['text', 'long_text'].includes(type)) return raw.length > (type === 'text' ? 1000 : 5000) ? {error: 'The text is too long for this column.'} : {value: raw};
  if (type === 'number') { const n = Number(raw.replace(/[,\s₱$€£%]/g, '')); return Number.isFinite(n) ? {value: n} : {error: '“' + raw.slice(0, 40) + '” is not a number.'}; }
  if (type === 'checkbox') return /^(yes|true|1|x|✓|checked)$/i.test(raw) ? {value: true} : /^(no|false|0)$/i.test(raw) ? {value: false} : {error: 'Paste Yes or No here.'};
  if (type === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw) ? {value: raw} : {error: 'Paste an email address here.'};
  if (type === 'url') return /^https?:\/\/\S+$/i.test(raw) ? {value: raw} : {error: 'Paste a link that starts with http here.'};
  if (type === 'date') {
    const m = raw.match(DATE), us = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/), word = raw.match(/^([A-Za-z]{3})[a-z]*\.? (\d{1,2})(?:,? (\d{4}))?$/);
    const month = word ? 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(word[1].toLowerCase()) : -1;
    const value = m ? iso(+m[1], +m[2], +m[3]) : us ? iso(+us[3], +us[1], +us[2]) : month >= 0 && month % 3 === 0 ? iso(+(word[3] || today.getFullYear()), month / 3 + 1, +word[2]) : null;
    return value ? {value} : {error: 'Paste a date such as 2027-01-31 here.'};
  }
  if (type === 'status') { const hit = byLabel((config.labels || []).filter(l => l.active !== false && l.id !== 'mb107_default'), 'name'); return hit ? {value: hit.id} : {error: 'This status has no label “' + raw.slice(0, 40) + '”.'}; }
  if (type === 'dropdown') {
    const options = (config.options || []).map(o => typeof o === 'string' ? {id: o, label: o} : o), ids = [];
    for (const part of raw.split(',').map(s => s.trim()).filter(Boolean)) { const hit = options.find(o => String(o.label).toLowerCase() === part.toLowerCase()); if (!hit) return {error: 'This dropdown has no option “' + part.slice(0, 40) + '”.'}; ids.push(hit.id); }
    return {value: ids};
  }
  return {error: 'This column does not accept pasted text.'};
}
export function clipboardTable(text) {
  const rows = String(text ?? '').replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n').map(line => line.split('\t'));
  return rows.length > 1 || rows[0].length > 1 ? rows : [[rows[0][0]]];
}
/** The cells of one row in column order, and rows in the order they are shown. */
function layout(root) {
  return [...root.querySelectorAll('tr[data-bulk-row]')].map(row => ({row, cells: [...row.querySelectorAll(CELL)].filter(c => !c.disabled && c.getClientRects().length)})).filter(r => r.cells.length);
}
export function installGridKeys(root, {enabled, read, write, open, notify}) {
  const doc = root.ownerDocument;
  const cellAt = target => { const cell = target?.closest?.(CELL); return cell && target === cell && enabled(cell) ? cell : null; };
  function step(cell, dx, dy) {
    const rows = layout(root), y = rows.findIndex(r => r.cells.includes(cell)); if (y < 0) return null;
    if (dx) return rows[y].cells[rows[y].cells.indexOf(cell) + dx] || null;
    const next = rows[y + dy]; return next?.cells.find(c => c.dataset.columnKey === cell.dataset.columnKey) || null;
  }
  root.addEventListener('keydown', event => {
    const cell = cellAt(event.target); if (!cell || event.defaultPrevented || event.isComposing || event.altKey) return;
    const move = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
    if (move && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      const next = step(cell, ...move); if (!next) return;
      event.preventDefault(); next.focus({preventScroll: true}); next.scrollIntoView({block: 'nearest', inline: 'nearest'}); return;
    }
    if (event.ctrlKey || event.metaKey) return;
    if (['Delete', 'Backspace'].includes(event.key)) {
      event.preventDefault();
      if (cell.dataset.columnKey === 'record') notify('A name cannot be empty. Select the row to delete it.'); else write([{itemId: cell.dataset.itemId, key: cell.dataset.columnKey, text: ''}]);
      return;
    }
    if (event.key.length === 1 && event.key !== ' ' && open(cell, event.key)) event.preventDefault();
  });
  const copy = event => {
    const cell = cellAt(doc.activeElement); if (!cell || String(doc.getSelection() || '')) return;
    event.preventDefault(); event.clipboardData.setData('text/plain', read(cell.dataset.itemId, cell.dataset.columnKey));
    if (event.type === 'cut' && cell.dataset.columnKey !== 'record') write([{itemId: cell.dataset.itemId, key: cell.dataset.columnKey, text: ''}]);
  };
  doc.addEventListener('copy', copy); doc.addEventListener('cut', copy);
  doc.addEventListener('paste', event => {
    const cell = cellAt(doc.activeElement); if (!cell) return;
    const table = clipboardTable(event.clipboardData?.getData('text/plain')), rows = layout(root), top = rows.findIndex(r => r.cells.includes(cell)), left = rows[top].cells.indexOf(cell), changes = [];
    event.preventDefault();
    table.forEach((line, y) => line.forEach((text, x) => { const target = rows[top + y]?.cells[left + x]; if (target) changes.push({itemId: target.dataset.itemId, key: target.dataset.columnKey, text}); }));
    if (changes.length > PASTE_CELL_LIMIT) { notify('Paste up to ' + PASTE_CELL_LIMIT + ' cells at a time. For more, use Import.'); return; }
    if (changes.length) write(changes);
  });
}
