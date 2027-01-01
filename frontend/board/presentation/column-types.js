/** CP-BOARD-COLUMN-TYPES-16: cells and editors of the Checkbox, Doc, Connect boards and Formula
 * columns. Markup only, and callbacks of the host: signed reads and saves stay in the app. */
import {mountPopup, icon, esc} from './essential-popup.js';
import {FUNCTIONS, FORMULA_LIMIT} from '../columns/formula.js';
import {formatNumber} from '../columns/essential-formats.js';

// ---- cells ------------------------------------------------------------------------------
export const checkboxCellMarkup = value => '<span class="ct-check' + (value === true ? ' is-checked' : '') + '" role="img" aria-label="' + (value === true ? 'Checked' : 'Not checked') + '">' +
  (value === true ? icon('check', 18) : '') + '</span>';
export const docCellMarkup = (value, columnId = '') => value?.doc ? '<span class="ct-doc" data-ct-doc="' + esc(columnId) + '" title="' + esc(value.title) + '">' + icon('file-text', 16) + '<span>' + esc(value.title) + '</span></span>' :
  '<span class="ct-empty" aria-label="Empty cell">' + icon('file-plus', 16) + '</span>';
/** data-ct-connect names the column, so its cells can be drawn again when the links change. */
export const connectCellMarkup = (rows, columnId = '') => Array.isArray(rows) && rows.length ? '<span class="ct-links" data-ct-connect="' + esc(columnId) + '" title="' + esc(rows.map(r => r.name ?? 'No access').join(', ')) + '">' +
  rows.slice(0, 2).map(r => '<span class="ct-link' + (r.name === null ? ' is-locked' : '') + '"' + (r.name === null ? '' : ' data-ct-row="' + esc(r.id) + '" data-ct-board="' + esc(r.boardId) + '"') + '>' + esc(r.name ?? 'No access') + '</span>').join('') +
  (rows.length > 2 ? '<span class="ct-more">+' + (rows.length - 2) + '</span>' : '') + '</span>' : '<span class="ct-empty" data-ct-connect="' + esc(columnId) + '" aria-label="Empty cell">' + icon('plus', 16) + '</span>';
/** The column id lets a cell be drawn again when another cell of its row changes. */
export function formulaCellMarkup(value, config, columnId = '') {
  const mark = ' data-ct-formula="' + esc(columnId) + '"';
  if (value?.error) return '<span class="ct-formula is-wrong"' + mark + ' title="' + esc(value.error) + '">' + icon('triangle-alert', 14) + '<span>Check formula</span></span>';
  const text = value === null || value === undefined ? '' : typeof value === 'number' ? formatNumber(value, config) : String(value);
  return '<span class="ct-formula"' + mark + ' title="' + esc(text) + '">' + esc(text) + '</span>';
}

// ---- dialogs ----------------------------------------------------------------------------
function dialog(doc, {title, label, body, submitLabel, wide = false}) {
  const node = doc.createElement('dialog');
  node.className = 'ct-dialog' + (wide ? ' is-wide' : '');
  node.setAttribute('aria-label', label || title);
  node.setAttribute('data-aps-input-native', ''); node.setAttribute('data-aps-search-native', ''); node.setAttribute('data-aps-dark-skip', '');
  node.innerHTML = '<form method="dialog"><header><h2>' + esc(title) + '</h2><button type="button" class="ct-icon" data-ct-close aria-label="Close">' + icon('x', 18) + '</button></header>' + body +
    '<footer><p class="ct-problem" role="alert"></p><button type="button" class="ct-plain" data-ct-close>Cancel</button><button type="submit" class="ct-main">' + esc(submitLabel) + '</button></footer></form>';
  const returnFocus = doc.activeElement, win = doc.defaultView, leave = () => node.close();
  const problem = text => { node.querySelector('.ct-problem').textContent = text || ''; };
  doc.body.append(node);
  win.addEventListener('hashchange', leave);
  node.addEventListener('close', () => { win.removeEventListener('hashchange', leave); node.remove(); if (returnFocus?.isConnected) returnFocus.focus({preventScroll: true}); });
  node.addEventListener('click', event => { if (!node.dataset.busy && (event.target.closest('[data-ct-close]') || event.target === node)) node.close(); });
  node.addEventListener('cancel', event => { if (node.dataset.busy) event.preventDefault(); });
  node.addEventListener('keydown', event => event.stopPropagation());
  /** Runs a save once; the dialog stays open with the reason when it is refused. */
  const save = async work => {
    if (node.dataset.busy) return;
    node.dataset.busy = 'true'; problem('');
    const button = node.querySelector('.ct-main'); button.disabled = true;
    try { await work(); delete node.dataset.busy; node.close(); }
    catch (error) { delete node.dataset.busy; button.disabled = false; problem(error?.message || 'This could not be saved. Try again.'); }
  };
  node.showModal();
  return {node, problem, save};
}

/** @param {{text:string,columns:Array<{ref:string,name:string,type:string}>,preview:(text:string)=>Array<{title:string,text:string,error?:boolean}>,onSubmit:(text:string)=>Promise}} o */
export function openFormulaDialog(doc, {text = '', columns, preview, submitLabel = 'Save', onSubmit}) {
  const groups = [...new Set(Object.values(FUNCTIONS).map(f => f.group))];
  const tokensOf = c => c.type === 'timeline' ? [c.name + '#Start', c.name + '#End'] : [c.name];
  const view = dialog(doc, {title: 'Formula', submitLabel, wide: true, body:
    '<label class="ct-field"><span class="sr-only">Formula</span><textarea maxlength="' + FORMULA_LIMIT + '" rows="4" spellcheck="false" autocomplete="off" placeholder="MULTIPLY({Price}, {Quantity})">' + esc(text) + '</textarea></label>' +
    '<div class="ct-result" role="status" aria-live="polite"></div>' +
    '<div class="ct-help"><section><h3>Columns</h3><div class="ct-list">' + columns.flatMap(c => tokensOf(c).map(name => '<button type="button" data-ct-insert="' + esc('{' + name + '}') + '">' + esc(name) + '</button>')).join('') + '</div></section>' +
    '<section><h3>Functions</h3><label class="ct-search">' + icon('search', 15) + '<input type="text" role="searchbox" placeholder="Search functions" aria-label="Search functions" autocomplete="off"></label><div class="ct-list">' +
    groups.map(group => '<div data-ct-group><h4>' + esc(group) + '</h4>' + Object.entries(FUNCTIONS).filter(([, f]) => f.group === group).map(([name, f]) =>
      '<button type="button" data-ct-insert="' + name + '(" data-ct-words="' + esc((name + ' ' + f.about).toLowerCase()) + '"><strong>' + name + '</strong><span>' + esc(f.about) + '</span><code>' + esc(f.use) + '</code></button>').join('') + '</div>').join('') +
    '<p class="ct-none" hidden>No function matches this search.</p></div></section></div>'});
  const {node, save} = view, area = node.querySelector('textarea'), result = node.querySelector('.ct-result'), submit = node.querySelector('.ct-main');
  let timer = 0;
  const check = () => {
    const value = area.value.trim();
    if (!value) { result.innerHTML = '<p>Choose columns and functions below, or type. Put text in quotes.</p>'; result.className = 'ct-result'; submit.disabled = true; return; }
    try {
      const rows = preview(value);
      result.className = 'ct-result'; submit.disabled = false;
      result.innerHTML = rows.length ? '<dl>' + rows.map(r => '<div><dt>' + esc(r.title) + '</dt><dd' + (r.error ? ' class="is-wrong"' : '') + '>' + esc(r.text || '—') + '</dd></div>').join('') + '</dl>' : '<p>This formula is ready to use.</p>';
    } catch (error) {
      if (error?.name !== 'FormulaError') throw error;
      result.className = 'ct-result is-wrong'; submit.disabled = true; result.innerHTML = '<p>' + icon('triangle-alert', 15) + esc(error.message) + '</p>';
    }
  };
  area.addEventListener('input', () => { view.problem(''); clearTimeout(timer); timer = setTimeout(check, 150); });
  area.addEventListener('keydown', event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); node.querySelector('form').requestSubmit(); } });
  node.addEventListener('click', event => {
    const insert = event.target.closest('[data-ct-insert]')?.dataset.ctInsert; if (!insert) return;
    area.focus(); area.setRangeText(insert, area.selectionStart, area.selectionEnd, 'end'); check();
  });
  node.querySelector('[role=searchbox]').addEventListener('input', event => {
    const words = event.target.value.trim().toLowerCase().split(/\s+/).filter(Boolean); let total = 0;
    for (const group of node.querySelectorAll('[data-ct-group]')) {
      let shown = 0;
      for (const row of group.querySelectorAll('[data-ct-words]')) { row.hidden = !words.every(w => row.dataset.ctWords.includes(w)); shown += !row.hidden; }
      group.hidden = !shown; total += shown;
    }
    node.querySelector('.ct-none').hidden = total > 0;
  });
  node.querySelector('form').addEventListener('submit', event => { event.preventDefault(); check(); if (!submit.disabled) void save(() => onSubmit(area.value.trim())); });
  check(); area.focus(); area.setSelectionRange(area.value.length, area.value.length);
  return view;
}

/** @param {{selected:string[],load:()=>Promise<Array<{id:string,name:string,canConnect:boolean}>>,onSubmit:(ids:string[])=>Promise}} o */
export function openConnectBoardsDialog(doc, {selected = [], load, submitLabel = 'Connect', onSubmit}) {
  const chosen = new Set(selected);
  const view = dialog(doc, {title: 'Connect boards', submitLabel, body:
    '<p class="ct-lead">Link rows of this board to rows of other boards. Each board you choose gets a column that shows the same links from its side.</p>' +
    '<label class="ct-search">' + icon('search', 15) + '<input type="text" role="searchbox" placeholder="Search boards" aria-label="Search boards" autocomplete="off"></label><div class="ct-list ct-boards" role="group" aria-label="Boards"><p class="ct-none" role="status">Loading boards…</p></div>'});
  const {node, save, problem} = view, list = node.querySelector('.ct-boards'), submit = node.querySelector('.ct-main'), search = node.querySelector('[role=searchbox]');
  let boards = [];
  const changed = () => chosen.size !== selected.length || selected.some(id => !chosen.has(id));
  const draw = () => {
    const words = search.value.trim().toLowerCase(), shown = boards.filter(b => b.name.toLowerCase().includes(words));
    list.innerHTML = shown.map(b => '<label' + (b.canConnect || chosen.has(b.id) ? '' : ' class="is-off" title="You need edit access to this board"') + '><input type="checkbox" value="' + esc(b.id) + '"' + (chosen.has(b.id) ? ' checked' : '') +
      (b.canConnect || chosen.has(b.id) ? '' : ' disabled') + '><span>' + esc(b.name) + '</span>' + (b.canConnect ? '' : '<small>View only</small>') + '</label>').join('') || '<p class="ct-none">' + (boards.length ? 'No board matches this search.' : 'There are no other boards to connect yet.') + '</p>';
    submit.disabled = !changed() || !selected.length && !chosen.size;
  };
  search.addEventListener('input', draw);
  list.addEventListener('change', event => {
    if (event.target.checked && chosen.size >= 10) { event.target.checked = false; problem('Connect at most 10 boards to one column.'); return; }
    problem(''); if (event.target.checked) chosen.add(event.target.value); else chosen.delete(event.target.value); submit.disabled = !changed() || !selected.length && !chosen.size;
  });
  node.querySelector('form').addEventListener('submit', event => {
    event.preventDefault(); if (submit.disabled) return;
    const gone = selected.filter(id => !chosen.has(id)).length;
    if (gone && !node.dataset.sure) { node.dataset.sure = 'true'; problem('Links to the ' + (gone === 1 ? 'board' : gone + ' boards') + ' you took off are removed on both sides. Press again to go on.'); return; }
    void save(() => onSubmit([...chosen]));
  });
  submit.disabled = true; search.focus();
  void load().then(rows => { boards = rows; if (node.isConnected) draw(); }).catch(error => { if (node.isConnected) { list.innerHTML = ''; problem(error?.message || 'The boards could not be loaded.'); } });
  return view;
}

/** The list under a Connect boards cell. Every change is saved at once, in order.
 * @param {{rows:Array,boards:Array<{id:string,name:?string}>,search:(text:string)=>Promise<{items:Array,more:boolean}>,onChange:(ids:string[])=>Promise<Array>,onSetup:?Function,onOpen:(row)=>void}} o */
export function openConnectPicker(trigger, {rows = [], boards = [], search, onChange, onSetup, onOpen}) {
  const shell = mountPopup(trigger, {className: 'ct-connect', label: 'Connected rows'});
  if (!shell) return;
  let linked = [...(rows || [])], found = null, query = '', failed = '', turn = 0, tail = Promise.resolve(), waiting = 0;
  const many = boards.length > 1, boardName = id => boards.find(b => b.id === id)?.name || '';
  function draw() {
    const input = shell.popup.querySelector('input'), at = input === shell.doc.activeElement ? input.selectionStart : null, scroll = shell.popup.querySelector('.ct-rows')?.scrollTop || 0;
    if (!boards.length) { shell.paint('<div class="ct-setup"><p>Choose the boards whose rows you want to link here.</p>' + (onSetup ? '<button type="button" class="mb144-primary" data-ct-setup>Choose boards</button>' : '') + '</div>'); return; }
    const ids = new Set(linked.map(r => r.id)); let last = '';
    shell.paint((linked.length ? '<ul class="ct-linked" aria-label="Linked">' + linked.map(r => '<li' + (r.name === null ? ' class="is-locked" title="You cannot open this board"' : '') + '>' +
      (r.name === null ? '<span>No access</span>' : '<button type="button" data-ct-open="' + esc(r.id) + '" title="' + esc('Open ' + r.name) + '">' + esc(r.name) + '</button><button type="button" data-ct-unlink="' + esc(r.id) + '" aria-label="' + esc('Remove ' + r.name) + '">' + icon('x', 13) + '</button>') + '</li>').join('') + '</ul>' : '') +
      '<label class="mb144-search">' + icon('search', 16) + '<input type="text" role="searchbox" aria-label="Search rows" placeholder="Search ' + esc(many ? 'rows' : boardName(boards[0].id) || 'rows') + '" autocomplete="off" value="' + esc(query) + '"></label>' +
      '<div class="ct-rows" role="group" aria-label="Rows">' + (failed ? '<p class="mb144-empty" role="alert">' + esc(failed) + '</p>' : !found ? '<p class="mb144-empty" role="status">Loading…</p>' : found.items.map(r => {
        const head = many && last !== r.boardId ? '<h4>' + esc(boardName(r.boardId)) + '</h4>' : ''; last = r.boardId;
        return head + '<button type="button" role="checkbox" aria-checked="' + ids.has(r.id) + '" data-ct-pick="' + esc(r.id) + '"><span class="ct-tick">' + (ids.has(r.id) ? icon('check', 13) : '') + '</span><span>' + esc(r.title) + '</span><small>' + esc(r.group) + '</small></button>';
      }).join('') + (found.more ? '<p class="mb144-empty">Search to find more rows.</p>' : found.items.length ? '' : '<p class="mb144-empty">' + (query ? 'No row matches this search.' : 'The connected board has no rows yet.') + '</p>')) + '</div>' +
      '<p class="ct-state" role="status">' + (shell.state.error ? '<span class="is-wrong">' + esc(shell.state.error) + '</span>' : waiting ? 'Saving…' : '') + '</p>' +
      (onSetup ? '<button type="button" class="mb144-text-action ct-boards-action" data-ct-setup>' + icon('settings', 15) + 'Connected boards</button>' : ''));
    shell.popup.querySelector('.ct-rows').scrollTop = scroll;
    const next = shell.popup.querySelector('input'); if (at !== null || !shell.popup.contains(shell.doc.activeElement)) { next.focus({preventScroll: true}); next.setSelectionRange(at ?? query.length, at ?? query.length); }
  }
  async function find() {
    const mine = ++turn; failed = '';
    try { const result = await search(query); if (mine !== turn || !shell.popup.isConnected) return; found = result; } catch (error) { if (mine !== turn || !shell.popup.isConnected) return; failed = error?.message || 'The rows could not be loaded.'; }
    draw();
  }
  function change(next) {
    const before = linked; linked = next; shell.state.error = ''; waiting++; draw();
    tail = tail.then(async () => {
      try { const saved = await onChange(next.filter(r => r.name !== null).map(r => r.id)); if (waiting === 1 && saved) linked = saved; }
      catch (error) { linked = before; shell.state.error = error?.message || 'This change was not saved.'; }
      waiting--; if (shell.popup.isConnected) draw();
    });
  }
  let timer = 0;
  shell.popup.addEventListener('input', event => { if (!event.target.matches('input')) return; query = event.target.value; clearTimeout(timer); timer = setTimeout(find, 200); });
  shell.popup.addEventListener('click', event => {
    const data = event.target.closest('button')?.dataset; if (!data) return;
    if ('ctSetup' in data) { shell.close(); onSetup(); }
    else if (data.ctOpen) { const row = linked.find(r => r.id === data.ctOpen); shell.close(); onOpen(row); }
    else if (data.ctUnlink) change(linked.filter(r => r.id !== data.ctUnlink));
    else if (data.ctPick) { const row = found.items.find(r => r.id === data.ctPick); change(linked.some(r => r.id === row.id) ? linked.filter(r => r.id !== row.id) : [...linked, {id: row.id, boardId: row.boardId, name: row.title}]); }
  });
  draw(); if (boards.length) void find();
}
