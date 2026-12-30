/** CP-BOARD-VIEWS-12: rows appear the moment they are typed and are saved in order.
 * A row that cannot be saved stays on screen with its text until it is retried or discarded.
 */
import {icon, esc} from './essential-popup.js';
export const NEW_ROW_LIMIT = 240;

/** scope() names the board now on screen; save(entry) stores one row and returns its id;
 * settled() reads the board again once the queue is empty, and landed(id) tells whether the
 * saved row is on screen, so a typed row never blinks out before the real one arrives. */
export function createNewRows({root, scope, save, settled, landed, onError}) {
  let entries = [], running = false, seq = 0;
  const current = () => entries.filter(e => e.scope === scope());
  const body = groupId => root.querySelector('table[data-group-id="' + CSS.escape(groupId) + '"]')?.tBodies[0] || null;
  function node(entry) {
    const row = root.ownerDocument.createElement('tr');
    row.className = 'bn-row is-' + entry.status; row.dataset.newRow = entry.id;
    const cell = root.ownerDocument.createElement('td');
    cell.colSpan = root.querySelector('table[data-group-id="' + CSS.escape(entry.groupId) + '"]')?.tHead?.rows[0]?.cells.length || 1;
    cell.innerHTML = '<div class="bn-cell">' + (entry.status === 'draft'
      ? '<input type="text" class="bn-input" maxlength="' + NEW_ROW_LIMIT + '" aria-label="' + esc(entry.label) + '" data-aps-input-native autocomplete="off" value="' + esc(entry.title) + '">'
      : '<span class="bn-title">' + esc(entry.title) + '</span>' + (entry.status === 'failed'
        ? '<span class="bn-error" role="alert">' + icon('triangle-alert', 14) + esc(entry.message) + '</span><button type="button" data-new-row-retry>Try again</button><button type="button" data-new-row-discard>Discard</button>'
        : entry.status === 'saved' ? '' : '<span class="bn-saving" role="status">Saving…</span>')) + '</div>';
    row.append(cell);
    return row;
  }
  function paint() {
    entries = entries.filter(e => e.status !== 'saved' || (e.scope === scope() && !landed(e.itemId)));
    const live = current(), keep = new Set(live.map(e => e.id));
    for (const row of root.querySelectorAll('tr.bn-row')) if (!keep.has(row.dataset.newRow)) row.remove();
    for (const entry of live) {
      const target = body(entry.groupId); if (!target) continue;
      const old = root.querySelector('tr.bn-row[data-new-row="' + entry.id + '"]');
      if (old && old.classList.contains('is-' + entry.status)) continue;
      const row = node(entry);
      if (old) old.replaceWith(row); else if (entry.top) target.prepend(row); else target.append(row);
      if (entry.status === 'draft') { const input = row.querySelector('input'); input.focus({preventScroll: true}); if (!entry.touched) input.select(); else input.setSelectionRange(entry.title.length, entry.title.length); row.scrollIntoView({block: 'nearest'}); }
    }
  }
  async function run() {
    if (running) return; running = true;
    let saved = 0;
    try {
      for (let entry; (entry = entries.find(e => e.status === 'saving'));) {
        // Rows wait for the board they were typed on; another board never receives them.
        if (entry.scope !== scope()) { entry.status = 'failed'; entry.message = 'Not saved: the board was closed.'; continue; }
        try { entry.itemId = await save(entry); entry.status = 'saved'; saved++; }
        catch (error) { entry.status = 'failed'; entry.message = error?.message || 'This row was not saved.'; onError?.(error); paint(); }
      }
    } finally { running = false; }
    if (saved) { try { await settled(); } catch (error) { onError?.(error); } }
    paint();
    if (entries.some(e => e.status === 'saving')) await run();
  }
  const clean = title => String(title ?? '').trim().slice(0, NEW_ROW_LIMIT);
  function add({groupId, title, value = null, top = false, label = ''}) {
    const text = clean(title); if (!text) return false;
    entries.push({id: 'n' + (++seq), scope: scope(), groupId, title: text, value, top, label, status: 'saving'});
    paint(); void run(); return true;
  }
  /** An open row at the top of a group, with its suggested name selected. */
  function draft({groupId, title, value = null, label = 'New row'}) {
    const open = current().find(e => e.status === 'draft');
    if (open) { root.querySelector('tr.bn-row.is-draft input')?.focus(); return; }
    entries.push({id: 'n' + (++seq), scope: scope(), groupId, title, value, top: true, label, status: 'draft'}); paint();
  }
  const entryOf = target => entries.find(e => e.id === target.closest('tr.bn-row')?.dataset.newRow);
  function commit(input, {cancel = false} = {}) {
    const entry = entryOf(input); if (!entry || entry.status !== 'draft') return;
    const text = clean(input.value);
    if (cancel || !text) entries = entries.filter(e => e !== entry); else { entry.title = text; entry.status = 'saving'; }
    paint(); if (entry.status === 'saving') void run();
  }
  root.addEventListener('keydown', event => {
    if (!event.target.matches?.('.bn-input') || event.isComposing) return;
    if (event.key === 'Enter' || event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); commit(event.target, {cancel: event.key === 'Escape'}); }
  });
  root.addEventListener('input', event => { if (event.target.matches?.('.bn-input')) { const entry = entryOf(event.target); if (entry) { entry.title = event.target.value; entry.touched = true; } } });
  root.addEventListener('focusout', event => {
    const input = event.target; if (!input.matches?.('.bn-input')) return;
    // A redraw also blurs the field; only a person leaving it saves the row.
    setTimeout(() => { if (input.isConnected && root.ownerDocument.activeElement !== input) commit(input); }, 0);
  });
  root.addEventListener('click', event => {
    const retry = event.target.closest?.('[data-new-row-retry]'), drop = event.target.closest?.('[data-new-row-discard]'); if (!retry && !drop) return;
    const entry = entryOf(event.target); if (!entry || entry.status !== 'failed') return;
    if (drop) { entries = entries.filter(e => e !== entry); paint(); } else { entry.status = 'saving'; paint(); void run(); }
  });
  return {add, draft, paint, saving: () => entries.some(e => e.status === 'saving'), busy: () => entries.some(e => ['saving', 'saved', 'draft'].includes(e.status)), editing: () => current().some(e => e.status === 'draft')};
}
