/**
 * CP-CRM-BOARD-NAV-01A — user-owned board navigation sections.
 * Presentation preferences only: no board records, access, membership or RPCs
 * are created or changed. Only links already rendered by the signed CRM shell
 * can be organized. Preferences remain local to this browser profile.
 */
import {lucideMarkup} from './lucide-icons.js?v=cp-crm-icon-01d-20261204';

export const BOARD_NAV_DB = 'apsyntra-board-navigation-preferences';
export const BOARD_NAV_STORE = 'workspace-navigation';
export const BOARD_NAV_SCHEMA = 1;
export const BOARD_NAV_TTL_MS = 365 * 24 * 60 * 60 * 1000;
export const BOARD_NAV_ENTRY_LIMIT = 32;
export const BOARD_NAV_MAX_BYTES = 32768;
export const BOARD_NAV_MAX_SECTIONS = 40;
export const BOARD_NAV_MAX_BOARDS = 500;
export const BOARD_NAV_DEFAULT_COLOR = '#7772E8';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const BOARD_ID = /^[A-Za-z0-9_.:-]{1,128}$/;
const COLOR = /^#[0-9a-f]{6}$/i;
const SAFE_NAME = /^[^\u0000-\u001f\u007f]{1,60}$/;
const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const validId = value => typeof value === 'string' && UUID.test(value);
const validBoardId = value => typeof value === 'string' && BOARD_ID.test(value);
const safeName = value => typeof value === 'string' && SAFE_NAME.test(value.trim()) &&
  value.trim().length <= 60 ? value.trim() : null;
const safeColor = value => typeof value === 'string' && COLOR.test(value) ? value.toUpperCase() : null;

function uniqueIds(values, seen, limit) {
  const result = [];
  if (!Array.isArray(values)) return result;
  for (const value of values) {
    if (!validBoardId(value) || seen.has(value) || result.length >= limit) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}

function createId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes].map(value => value.toString(16).padStart(2, '0')).join('');
  return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) +
    '-' + hex.slice(16, 20) + '-' + hex.slice(20);
}

export function validBoardNavigationScope(scope) {
  if (typeof scope !== 'string') return false;
  const parts = scope.split(':');
  return parts.length === 2 && validId(parts[0]) && validId(parts[1]);
}

export function boardNavigationKey(scope) {
  return validBoardNavigationScope(scope) ? 'apsyntra.board-nav.v1:' + scope : null;
}

export function createBoardNavigation(boardIds = []) {
  return {
    version: 1,
    sections: [],
    ungroupedOrder: uniqueIds(boardIds, new Set(), BOARD_NAV_MAX_BOARDS)
  };
}

export function isValidBoardNavigation(value) {
  if (!isObject(value) || value.version !== 1 ||
      Object.keys(value).some(key => !['version', 'sections', 'ungroupedOrder'].includes(key)) ||
      !Array.isArray(value.sections) || value.sections.length > BOARD_NAV_MAX_SECTIONS ||
      !Array.isArray(value.ungroupedOrder) || value.ungroupedOrder.length > BOARD_NAV_MAX_BOARDS)
    return false;
  const sectionIds = new Set();
  const boardIds = new Set();
  for (const section of value.sections) {
    if (!isObject(section) ||
        Object.keys(section).some(key => !['id', 'name', 'color', 'collapsed', 'boardIds'].includes(key)) ||
        !validId(section.id) || sectionIds.has(section.id) ||
        !safeName(section.name) || !safeColor(section.color) ||
        typeof section.collapsed !== 'boolean' ||
        !Array.isArray(section.boardIds) || section.boardIds.length > BOARD_NAV_MAX_BOARDS)
      return false;
    sectionIds.add(section.id);
    for (const id of section.boardIds) {
      if (!validBoardId(id) || boardIds.has(id)) return false;
      boardIds.add(id);
    }
  }
  for (const id of value.ungroupedOrder) {
    if (!validBoardId(id) || boardIds.has(id)) return false;
    boardIds.add(id);
  }
  return boardIds.size <= BOARD_NAV_MAX_BOARDS;
}

/** Normalize stored preferences and append newly available boards as ungrouped. */
export function normalizeBoardNavigation(raw, availableBoardIds = []) {
  const fallback = createBoardNavigation(availableBoardIds);
  if (!isObject(raw) || raw.version !== 1 || !Array.isArray(raw.sections) ||
      !Array.isArray(raw.ungroupedOrder) || raw.sections.length > BOARD_NAV_MAX_SECTIONS ||
      raw.ungroupedOrder.length > BOARD_NAV_MAX_BOARDS) return fallback;

  const seenSections = new Set();
  const seenBoards = new Set();
  const sections = [];
  for (const row of raw.sections) {
    if (!isObject(row) || !validId(row.id) || seenSections.has(row.id) ||
        !safeName(row.name) || !Array.isArray(row.boardIds)) continue;
    seenSections.add(row.id);
    sections.push({
      id: row.id,
      name: safeName(row.name),
      color: safeColor(row.color) || BOARD_NAV_DEFAULT_COLOR,
      collapsed: row.collapsed === true,
      boardIds: uniqueIds(row.boardIds, seenBoards, BOARD_NAV_MAX_BOARDS - seenBoards.size)
    });
  }
  const ungroupedOrder = uniqueIds(
    raw.ungroupedOrder, seenBoards, BOARD_NAV_MAX_BOARDS - seenBoards.size
  );
  for (const id of uniqueIds(availableBoardIds, new Set(), BOARD_NAV_MAX_BOARDS)) {
    if (!seenBoards.has(id) && seenBoards.size < BOARD_NAV_MAX_BOARDS) {
      seenBoards.add(id);
      ungroupedOrder.push(id);
    }
  }
  return {version: 1, sections, ungroupedOrder};
}

export function createBoardSection(state, name, id = createId()) {
  const title = safeName(name);
  if (!title || !validId(id) || state.sections.length >= BOARD_NAV_MAX_SECTIONS ||
      state.sections.some(section => section.id === id)) return state;
  return {
    ...state,
    sections: [...state.sections, {
      id, name: title, color: BOARD_NAV_DEFAULT_COLOR, collapsed: false, boardIds: []
    }]
  };
}

export function renameBoardSection(state, sectionId, name) {
  const title = safeName(name);
  if (!title || !state.sections.some(section => section.id === sectionId)) return state;
  return {
    ...state,
    sections: state.sections.map(section =>
      section.id === sectionId ? {...section, name: title} : section)
  };
}

export function setBoardSectionColor(state, sectionId, color) {
  const value = safeColor(color);
  if (!value || !state.sections.some(section => section.id === sectionId)) return state;
  return {
    ...state,
    sections: state.sections.map(section =>
      section.id === sectionId ? {...section, color: value} : section)
  };
}

export function setBoardSectionCollapsed(state, sectionId, collapsed) {
  if (typeof collapsed !== 'boolean' ||
      !state.sections.some(section => section.id === sectionId)) return state;
  return {
    ...state,
    sections: state.sections.map(section =>
      section.id === sectionId ? {...section, collapsed} : section)
  };
}

/** Section removal never deletes boards; its board IDs are appended to ungrouped. */
export function deleteBoardSection(state, sectionId) {
  const section = state.sections.find(item => item.id === sectionId);
  if (!section) return state;
  const ungrouped = [...state.ungroupedOrder];
  const seen = new Set(ungrouped);
  for (const id of section.boardIds) {
    if (!seen.has(id)) {
      seen.add(id);
      ungrouped.push(id);
    }
  }
  return {
    ...state,
    sections: state.sections.filter(item => item.id !== sectionId),
    ungroupedOrder: ungrouped
  };
}

/** Move an existing board to a section or to ungrouped; optional beforeBoardId controls order. */
export function moveBoardToSection(state, boardId, targetSectionId = null, beforeBoardId = null) {
  if (!validBoardId(boardId) ||
      (targetSectionId !== null && !state.sections.some(section => section.id === targetSectionId)))
    return state;
  const sections = state.sections.map(section => ({
    ...section, boardIds: section.boardIds.filter(id => id !== boardId)
  }));
  const ungroupedOrder = state.ungroupedOrder.filter(id => id !== boardId);
  const target = targetSectionId === null ? ungroupedOrder :
    sections.find(section => section.id === targetSectionId).boardIds;
  const beforeIndex = beforeBoardId && beforeBoardId !== boardId ?
    target.indexOf(beforeBoardId) : -1;
  target.splice(beforeIndex >= 0 ? beforeIndex : target.length, 0, boardId);
  return {...state, sections, ungroupedOrder};
}

export function boardNavigationGroupFor(state, boardId) {
  const section = state.sections.find(item => item.boardIds.includes(boardId));
  return section ? section.id : null;
}

export function reorderBoardInGroup(state, boardId, direction) {
  if (![-1, 1].includes(direction)) return state;
  const groupId = boardNavigationGroupFor(state, boardId);
  const sections = state.sections.map(section => ({...section, boardIds: [...section.boardIds]}));
  const target = groupId === null ? [...state.ungroupedOrder] :
    sections.find(section => section.id === groupId).boardIds;
  const index = target.indexOf(boardId);
  const next = index + direction;
  if (index < 0 || next < 0 || next >= target.length) return state;
  [target[index], target[next]] = [target[next], target[index]];
  return groupId === null ? {...state, ungroupedOrder: target} : {...state, sections};
}

export function moveBoardToAdjacentGroup(state, boardId, direction) {
  if (![-1, 1].includes(direction)) return state;
  const groups = [null, ...state.sections.map(section => section.id)];
  const current = groups.indexOf(boardNavigationGroupFor(state, boardId));
  const target = groups[current + direction];
  if (current < 0 || target === undefined) return state;
  return moveBoardToSection(state, boardId, target);
}

export function reorderBoardSection(state, sectionId, direction) {
  if (![-1, 1].includes(direction)) return state;
  const sections = [...state.sections];
  const index = sections.findIndex(section => section.id === sectionId);
  const next = index + direction;
  if (index < 0 || next < 0 || next >= sections.length) return state;
  [sections[index], sections[next]] = [sections[next], sections[index]];
  return {...state, sections};
}

function requestValue(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB request failed'));
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error('IndexedDB transaction failed'));
    transaction.onabort = () => reject(transaction.error || new Error('IndexedDB transaction aborted'));
  });
}

/** Bounded, non-sensitive navigation preferences. This store never authorizes a board. */
export class BoardNavigationPreferenceStore {
  constructor({idb, now = () => Date.now()} = {}) {
    try { this.idb = idb === undefined ? globalThis.indexedDB : idb; }
    catch { this.idb = null; }
    this.now = now;
    this.memory = new Map();
    this.pending = new Map();
    this.dbPromise = null;
  }

  async #open() {
    if (!this.idb?.open) return null;
    if (!this.dbPromise) {
      this.dbPromise = new Promise((resolve, reject) => {
        const request = this.idb.open(BOARD_NAV_DB, BOARD_NAV_SCHEMA);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(BOARD_NAV_STORE))
            db.createObjectStore(BOARD_NAV_STORE, {keyPath: 'key'});
        };
        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => { db.close(); this.dbPromise = null; };
          resolve(db);
        };
        request.onerror = () => reject(request.error || new Error('IndexedDB unavailable'));
        request.onblocked = () => reject(new Error('IndexedDB upgrade blocked'));
      }).catch(() => null);
    }
    return this.dbPromise;
  }

  async read(scope) {
    const key = boardNavigationKey(scope);
    if (!key) return null;
    if (this.memory.has(key)) return normalizeBoardNavigation(this.memory.get(key), []);
    const work = (async () => {
      const db = await this.#open();
      if (!db) return null;
      const transaction = db.transaction(BOARD_NAV_STORE, 'readonly');
      const done = transactionDone(transaction);
      const row = await requestValue(transaction.objectStore(BOARD_NAV_STORE).get(key));
      await done;
      if (!row) return null;
      const now = this.now();
      if (row.schema !== BOARD_NAV_SCHEMA || !Number.isFinite(row.expiresAt) ||
          !Number.isFinite(row.updatedAt) || row.expiresAt <= now ||
          row.updatedAt > now + 60000 || typeof row.value !== 'string' ||
          row.value.length > BOARD_NAV_MAX_BYTES) {
        await this.#delete(key);
        return null;
      }
      let value;
      try { value = JSON.parse(row.value); } catch { value = null; }
      if (!isValidBoardNavigation(value)) {
        await this.#delete(key);
        return null;
      }
      return normalizeBoardNavigation(value, []);
    })();
    let timer;
    try {
      return await Promise.race([
        work,
        new Promise(resolve => { timer = setTimeout(() => resolve(null), 1200); })
      ]);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  write(scope, state) {
    const key = boardNavigationKey(scope);
    if (!key) return Promise.resolve(false);
    const normalized = normalizeBoardNavigation(state, []);
    const value = JSON.stringify(normalized);
    if (value.length > BOARD_NAV_MAX_BYTES) return Promise.resolve(false);
    this.memory.set(key, normalized);
    while (this.memory.size > BOARD_NAV_ENTRY_LIMIT)
      this.memory.delete(this.memory.keys().next().value);
    const previous = this.pending.get(key) || Promise.resolve();
    const next = previous.catch(() => false).then(() => this.#write(key, value)).catch(() => false);
    this.pending.set(key, next);
    void next.finally(() => {
      if (this.pending.get(key) === next) this.pending.delete(key);
    });
    return next;
  }

  async #write(key, value) {
    const db = await this.#open();
    if (!db) return false;
    const transaction = db.transaction(BOARD_NAV_STORE, 'readwrite');
    const done = transactionDone(transaction);
    const store = transaction.objectStore(BOARD_NAV_STORE);
    const rows = await requestValue(store.getAll());
    const now = this.now();
    const keep = rows.filter(row => row && row.key !== key && row.expiresAt > now)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, BOARD_NAV_ENTRY_LIMIT - 1);
    const allowed = new Set(keep.map(row => row.key));
    for (const row of rows) {
      if (row && row.key !== key && !allowed.has(row.key)) store.delete(row.key);
    }
    store.put({
      key, value, schema: BOARD_NAV_SCHEMA,
      updatedAt: now, expiresAt: now + BOARD_NAV_TTL_MS
    });
    await done;
    return true;
  }

  async #delete(key) {
    const db = await this.#open();
    if (!db) return false;
    const transaction = db.transaction(BOARD_NAV_STORE, 'readwrite');
    const done = transactionDone(transaction);
    transaction.objectStore(BOARD_NAV_STORE).delete(key);
    await done;
    return true;
  }

  async flush() {
    await Promise.all([...this.pending.values()]);
  }
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function icon(name) {
  return '<svg class="board-nav-icon" viewBox="0 0 24 24" width="15" height="15" ' +
    'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ' +
    'stroke-linejoin="round" aria-hidden="true" focusable="false">' +
    lucideMarkup(name) + '</svg>';
}

function boardIdFromLink(link) {
  const match = /^#\/boards\/([A-Za-z0-9_.:-]{1,128})(?:\/|$)/.exec(link?.getAttribute('href') || '');
  return match && validBoardId(match[1]) ? match[1] : null;
}

function sectionMarkup(section, count) {
  const id = escapeHtml(section.id);
  const name = escapeHtml(section.name);
  return '<section class="board-nav-group" data-board-nav-group data-section-id="' + id +
    '" data-collapsed="' + String(section.collapsed) + '">' +
    '<div class="board-nav-group-heading">' +
      '<button type="button" class="board-nav-drag-handle board-nav-section-handle" ' +
        'data-board-nav-section-handle data-section-id="' + id + '" ' +
        'aria-label="Drag to reorder section ' + name + '" title="Drag to reorder section">' +
        icon('list') + '</button>' +
      '<button type="button" class="board-nav-collapse" data-board-nav-action="collapse" ' +
        'data-section-id="' + id + '" aria-expanded="' + String(!section.collapsed) + '">' +
        '<span class="board-nav-section-color"></span>' +
        '<span class="board-nav-section-name">' + name + '</span>' +
        '<span class="board-nav-count">' + count + '</span>' +
        icon('chevron-right') +
      '</button>' +
      '<details class="board-nav-section-menu"><summary aria-label="Actions for ' + name + '" ' +
        'title="Section actions">' + icon('ellipsis-vertical') + '</summary>' +
        '<div class="board-nav-section-menu-items">' +
          '<button type="button" data-board-nav-action="rename" data-section-id="' + id + '">' +
            icon('pencil') + '<span>Rename</span></button>' +
          '<label class="board-nav-color-label">Color' +
            '<input id="board-nav-color-' + id + '" type="color" data-board-nav-color data-section-id="' + id + '" value="' +
              escapeHtml(section.color) + '" aria-label="Choose color for ' + name + '">' +
          '</label>' +
          '<button type="button" class="board-nav-delete" data-board-nav-action="delete" ' +
            'data-section-id="' + id + '">' + icon('x') + '<span>Delete section</span></button>' +
        '</div></details>' +
    '</div>' +
    '<form class="board-nav-rename-form" data-board-nav-rename-form data-section-id="' + id + '" hidden>' +
      '<input id="board-nav-rename-name-' + id + '" type="text" maxlength="60" required value="' + name + '" aria-label="New section name">' +
      '<button type="submit" aria-label="Save section name">' + icon('check') + '</button>' +
      '<button type="button" data-board-nav-action="cancel-rename" data-section-id="' + id +
        '" aria-label="Cancel rename">' + icon('x') + '</button>' +
    '</form>' +
    '<div class="board-nav-items" data-board-nav-items data-group-id="' + id + '"' +
      (section.collapsed ? ' hidden' : '') + '></div>' +
    '</section>';
}

function moveMenuMarkup(boardName) {
  return '<details class="board-nav-move-menu"><summary aria-label="Move ' +
    escapeHtml(boardName) + ' to another section" title="Move board">' +
    icon('arrow-right') + '</summary><div class="board-nav-move-options" ' +
    'data-board-nav-move-options></div></details>';
}

function renderMarkup(state, linkMap) {
  const countFor = ids => ids.filter(id => linkMap.has(id)).length;
  return '<div class="board-nav-toolbar">' +
    '<span>Organize boards</span>' +
    '<button type="button" data-board-nav-action="create">' + icon('plus') +
      '<span>New section</span></button></div>' +
    '<form class="board-nav-create-form" data-board-nav-create-form hidden>' +
      '<input id="board-nav-create-name" type="text" maxlength="60" required placeholder="Section name" ' +
        'aria-label="New section name">' +
      '<button type="submit" aria-label="Create section">' + icon('check') + '</button>' +
      '<button type="button" data-board-nav-action="cancel-create" aria-label="Cancel">' +
        icon('x') + '</button></form>' +
    '<div class="board-nav-groups">' +
      '<section class="board-nav-group board-nav-ungrouped" data-board-nav-group ' +
        'data-board-nav-ungrouped data-collapsed="false">' +
        '<div class="board-nav-group-heading">' +
          '<span class="board-nav-group-title">Ungrouped</span>' +
          '<span class="board-nav-count">' + countFor(state.ungroupedOrder) + '</span>' +
        '</div><div class="board-nav-items" data-board-nav-items data-group-id=""></div>' +
      '</section>' +
      state.sections.map(section => sectionMarkup(section, countFor(section.boardIds))).join('') +
    '</div>' +
    '<p class="board-nav-status" data-board-nav-status role="status" aria-live="polite"></p>';
}

function appendBoardRow(items, link, boardId) {
  const row = document.createElement('div');
  row.className = 'board-nav-item-row';
  row.dataset.boardId = boardId;
  const handle = document.createElement('button');
  handle.type = 'button';
  handle.className = 'board-nav-drag-handle board-nav-board-handle';
  handle.dataset.boardNavBoardHandle = '';
  handle.setAttribute('aria-label', 'Drag to reorder ' +
    (link.getAttribute('aria-label') || link.textContent || 'board'));
  handle.title = 'Drag to reorder board';
  handle.innerHTML = icon('list');
  link.draggable = false;
  link.setAttribute('aria-description',
    'Use Alt plus Up or Down to reorder. Use Alt plus Shift plus Left or Right to move between sections.');
  const menu = document.createElement('div');
  menu.innerHTML = moveMenuMarkup(link.getAttribute('aria-label') || link.textContent || 'board');
  row.append(handle, link, menu.firstElementChild);
  items.append(row);
}

function renderNavigation(nav, state, scope, statusText = '') {
  const links = [...nav.querySelectorAll('a.sidebar-recent-link')];
  const emptyNode = nav.querySelector('.sidebar-empty-recent');
  const linkMap = new Map();
  for (const link of links) {
    const id = boardIdFromLink(link);
    if (id && !linkMap.has(id)) linkMap.set(id, link);
  }
  const ids = [...linkMap.keys()];
  const nextState = normalizeBoardNavigation(state, ids);
  nav.innerHTML = renderMarkup(nextState, linkMap);
  const ungrouped = nav.querySelector('[data-board-nav-ungrouped] [data-board-nav-items]');
  const used = new Set();

  for (const id of nextState.ungroupedOrder) {
    const link = linkMap.get(id);
    if (link && !used.has(id)) {
      appendBoardRow(ungrouped, link, id);
      used.add(id);
    }
  }
  for (const section of nextState.sections) {
    const items = nav.querySelector('[data-section-id="' + section.id + '"] [data-board-nav-items]');
    if (!items) continue;
    for (const id of section.boardIds) {
      const link = linkMap.get(id);
      if (link && !used.has(id)) {
        appendBoardRow(items, link, id);
        used.add(id);
      }
    }
  }
  for (const [id, link] of linkMap) {
    if (!used.has(id)) appendBoardRow(ungrouped, link, id);
  }
  if (!linkMap.size && emptyNode) ungrouped.append(emptyNode);
  nav.dataset.boardNavScope = scope;
  nav.dataset.boardNavReady = 'true';
  nav.dataset.boardNavBoardSignature = ids.slice().sort().join(',');
  const status = nav.querySelector('[data-board-nav-status]');
  if (status) status.textContent = statusText;
  return nextState;
}

function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

function collectDomOrder(nav, state) {
  const available = new Set([...nav.querySelectorAll('.board-nav-item-row')]
    .map(row => row.dataset.boardId).filter(validBoardId));
  const sections = [...nav.querySelectorAll('.board-nav-group[data-section-id]')].map(node => {
    const original = state.sections.find(section => section.id === node.dataset.sectionId);
    if (!original) return null;
    const visible = [...node.querySelectorAll(':scope > [data-board-nav-items] > .board-nav-item-row')]
      .map(row => row.dataset.boardId).filter(validBoardId);
    const missing = original.boardIds.filter(id => !available.has(id));
    return {...original, boardIds: [...visible, ...missing]};
  }).filter(Boolean);
  const ungroupedNode = nav.querySelector('[data-board-nav-ungrouped] [data-board-nav-items]');
  const visibleUngrouped = [...(ungroupedNode?.querySelectorAll(':scope > .board-nav-item-row') || [])]
    .map(row => row.dataset.boardId).filter(validBoardId);
  const missingUngrouped = state.ungroupedOrder.filter(id => !available.has(id));
  return normalizeBoardNavigation({
    version: 1, sections, ungroupedOrder: [...visibleUngrouped, ...missingUngrouped]
  }, []);
}

function syncGroupVisibility(nav, sidebar) {
  if (!nav || !sidebar) return;
  const searching = sidebar.classList.contains('aps-sidebar-searching');
  for (const group of nav.querySelectorAll('[data-board-nav-group]')) {
    const visible = [...group.querySelectorAll('a.sidebar-recent-link')]
      .some(link => !link.classList.contains('aps-search-hidden'));
    group.hidden = searching && !visible;
    const items = group.querySelector('[data-board-nav-items]');
    if (items) items.hidden = !searching && group.dataset.collapsed === 'true';
  }
}

function updateColorRules(styleNode, state) {
  styleNode.textContent = state.sections.map(section =>
    '[data-section-id="' + section.id + '"]{--board-nav-section-color:' + section.color + ';}'
  ).join('\n');
}

export function mountBoardNavigationSections(host, {store = new BoardNavigationPreferenceStore()} = {}) {
  if (!host) return () => {};
  let activeNav = null;
  let activeSidebar = null;
  let activeScope = '';
  let model = null;
  let generation = 0;
  let disposed = false;
  let pending = null;
  let drag = null;
  let suppressClick = false;
  let lastMount = Promise.resolve();
  const styleNode = document.createElement('style');
  styleNode.dataset.boardNavigationColors = 'true';
  document.head.append(styleNode);
  let visibilityObserver = null;

  function setStatus(message) {
    const status = activeNav?.querySelector('[data-board-nav-status]');
    if (status) status.textContent = message;
  }

  async function persist(message = 'Saved in this browser.') {
    const scope = activeScope;
    const snapshot = cloneState(model);
    const saved = await store.write(scope, snapshot);
    if (!disposed && scope === activeScope) {
      setStatus(saved ? message : 'Browser storage is unavailable; changes last until this page closes.');
    }
  }

  function focusBoard(boardId) {
    if (!boardId) return;
    activeNav?.querySelector('[data-board-id="' + boardId + '"] a.sidebar-recent-link')?.focus();
  }

  function focusSection(sectionId) {
    if (!sectionId) return;
    activeNav?.querySelector('[data-board-nav-section-handle][data-section-id="' + sectionId + '"]')?.focus();
  }

  function render(statusText = '') {
    if (!activeNav || !model) return;
    model = renderNavigation(activeNav, model, activeScope, statusText);
    updateColorRules(styleNode, model);
    syncGroupVisibility(activeNav, activeSidebar);
  }

  async function ensureMounted() {
    if (disposed) return;
    const sidebar = host.querySelector('.aps-sidebar');
    const nav = sidebar?.querySelector('.sidebar-recent-list');
    const scope = sidebar?.dataset.boardNavScope || '';
    if (!nav || !validBoardNavigationScope(scope)) {
      activeNav = null;
      activeSidebar = null;
      activeScope = '';
      model = null;
      generation++;
      visibilityObserver?.disconnect();
      visibilityObserver = null;
      return;
    }
    const links = [...nav.querySelectorAll('a.sidebar-recent-link')];
    const ids = links.map(boardIdFromLink);
    if (ids.some(id => !id)) return; // Preserve unknown route shapes without rewriting them.
    const signature = ids.slice().sort().join(',');
    if (nav === activeNav && nav.dataset.boardNavScope === scope &&
        nav.dataset.boardNavBoardSignature === signature &&
        nav.querySelector('.board-nav-groups')) {
      syncGroupVisibility(nav, sidebar);
      return;
    }

    const scopeChanged = scope !== activeScope;
    const token = ++generation;
    activeNav = nav;
    activeSidebar = sidebar;
    activeScope = scope;
    if (scopeChanged || !model) model = createBoardNavigation(ids);
    else model = normalizeBoardNavigation(model, ids);

    render();
    visibilityObserver?.disconnect();
    visibilityObserver = new MutationObserver(() => syncGroupVisibility(activeNav, activeSidebar));
    visibilityObserver.observe(sidebar, {attributes: true, attributeFilter: ['class']});
    visibilityObserver.observe(nav, {subtree: true, attributes: true, attributeFilter: ['class']});

    if (scopeChanged) {
      const saved = await store.read(scope);
      if (!disposed && token === generation && activeNav === nav && activeScope === scope) {
        model = normalizeBoardNavigation(saved, ids);
        render();
      }
    }
  }

  function moveBoardDom(current, clientX, clientY) {
    const target = document.elementFromPoint(clientX, clientY);
    const targetRow = target?.closest('.board-nav-item-row');
    const targetGroup = targetRow?.closest('.board-nav-group') || target?.closest('.board-nav-group');
    const items = targetGroup?.querySelector('[data-board-nav-items]');
    if (!items) return false;
    if (targetRow && targetRow !== current.row) {
      const box = targetRow.getBoundingClientRect();
      if (current.row.parentElement !== items) items.append(current.row);
      if (clientY < box.top + box.height / 2) targetRow.before(current.row);
      else targetRow.after(current.row);
      return true;
    }
    if (!targetRow && !items.contains(current.row)) {
      items.append(current.row);
      return true;
    }
    return false;
  }

  function moveSectionDom(current, clientY) {
    const target = document.elementFromPoint(current.lastX, clientY)
      ?.closest('.board-nav-group[data-section-id]');
    if (!target || target === current.row) return false;
    const box = target.getBoundingClientRect();
    if (clientY < box.top + box.height / 2) target.before(current.row);
    else target.after(current.row);
    return true;
  }

  function finishDrag(commit) {
    if (!drag) return;
    const current = drag;
    drag = null;
    try {
      if (current.handle.hasPointerCapture?.(current.pointerId))
        current.handle.releasePointerCapture(current.pointerId);
    } catch { /* Pointer capture may already be released. */ }
    current.row.classList.remove('board-nav-dragging');
    current.handle.classList.remove('board-nav-drag-handle-active');
    if (commit && current.moved) {
      model = collectDomOrder(activeNav, model);
      render('Board navigation updated.');
      void persist('Board navigation saved.');
      if (current.kind === 'board') focusBoard(current.id);
      else focusSection(current.id);
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 0);
    } else {
      render();
    }
  }

  function startDrag() {
    if (!pending) return;
    const current = pending;
    pending = null;
    const row = current.kind === 'board' ?
      current.handle.closest('.board-nav-item-row') :
      current.handle.closest('.board-nav-group[data-section-id]');
    if (!row) return;
    drag = {
      kind: current.kind, id: current.id, handle: current.handle, row,
      pointerId: current.pointerId, moved: false, lastX: current.x
    };
    row.classList.add('board-nav-dragging');
    current.handle.classList.add('board-nav-drag-handle-active');
  }

  function onPointerDown(event) {
    const boardHandle = event.target.closest?.('[data-board-nav-board-handle]');
    const sectionHandle = event.target.closest?.('[data-board-nav-section-handle]');
    const handle = boardHandle || sectionHandle;
    if (!handle || !activeNav?.contains(handle) || event.button !== 0 || drag || pending) return;
    pending = {
      kind: boardHandle ? 'board' : 'section',
      id: boardHandle ? handle.closest('.board-nav-item-row')?.dataset.boardId : handle.dataset.sectionId,
      handle, pointerId: event.pointerId, x: event.clientX, y: event.clientY
    };
    try { handle.setPointerCapture(event.pointerId); }
    catch { /* Synthetic events do not support pointer capture. */ }
  }

  function onPointerMove(event) {
    if (pending && event.pointerId === pending.pointerId) {
      const distance = Math.hypot(event.clientX - pending.x, event.clientY - pending.y);
      if (distance > 5) startDrag();
    }
    if (!drag || event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    drag.lastX = event.clientX;
    const moved = drag.kind === 'board' ?
      moveBoardDom(drag, event.clientX, event.clientY) :
      moveSectionDom(drag, event.clientY);
    drag.moved = drag.moved || moved;
  }

  function onPointerUp(event) {
    if (pending && event.pointerId === pending.pointerId) {
      try { pending.handle.releasePointerCapture(event.pointerId); } catch { /* already released */ }
      pending = null;
    }
    if (drag && event.pointerId === drag.pointerId) finishDrag(true);
  }

  function onPointerCancel(event) {
    if (pending && event.pointerId === pending.pointerId) {
      try { pending.handle.releasePointerCapture(event.pointerId); } catch { /* already released */ }
      pending = null;
    }
    if (drag && event.pointerId === drag.pointerId) finishDrag(false);
  }

  function onTouchMove(event) {
    if (drag) event.preventDefault();
  }

  function onClick(event) {
    const target = event.target.closest?.('[data-board-nav-action]');
    if (!target || !activeNav?.contains(target)) return;
    const action = target.dataset.boardNavAction;
    const sectionId = target.dataset.sectionId;
    if (action === 'create') {
      const form = activeNav.querySelector('[data-board-nav-create-form]');
      if (form) {
        form.hidden = false;
        form.querySelector('input')?.focus();
      }
      return;
    }
    if (action === 'cancel-create') {
      const form = activeNav.querySelector('[data-board-nav-create-form]');
      if (form) { form.hidden = true; form.reset(); }
      return;
    }
    if (action === 'rename') {
      const menu = target.closest('.board-nav-section-menu');
      if (menu) menu.open = false;
      const form = activeNav.querySelector('[data-board-nav-rename-form][data-section-id="' + sectionId + '"]');
      if (form) {
        form.hidden = false;
        form.querySelector('input')?.focus();
      }
      return;
    }
    if (action === 'cancel-rename') {
      const form = target.closest('[data-board-nav-rename-form]');
      if (form) form.hidden = true;
      return;
    }
    if (action === 'delete') {
      model = deleteBoardSection(model, sectionId);
      render('Section deleted. Its boards are now ungrouped.');
      void persist('Section deleted; its boards were preserved.');
      activeNav.querySelector('[data-board-nav-action="create"]')?.focus();
      return;
    }
    if (action === 'collapse') {
      const section = model.sections.find(item => item.id === sectionId);
      if (!section) return;
      model = setBoardSectionCollapsed(model, sectionId, !section.collapsed);
      render();
      void persist('Section layout saved.');
      activeNav.querySelector('[data-board-nav-action="collapse"][data-section-id="' + sectionId + '"]')?.focus();
    }
  }

  function onSubmit(event) {
    const createForm = event.target.closest?.('[data-board-nav-create-form]');
    if (createForm) {
      event.preventDefault();
      const name = createForm.querySelector('input')?.value || '';
      const next = createBoardSection(model, name);
      if (next === model) {
        setStatus('Enter a section name of up to 60 characters.');
        return;
      }
      model = next;
      render('Section created.');
      void persist('Section created and saved.');
      focusSection(model.sections[model.sections.length - 1].id);
      return;
    }
    const renameForm = event.target.closest?.('[data-board-nav-rename-form]');
    if (renameForm) {
      event.preventDefault();
      const sectionId = renameForm.dataset.sectionId;
      const name = renameForm.querySelector('input')?.value || '';
      const next = renameBoardSection(model, sectionId, name);
      if (next === model) {
        setStatus('Enter a valid section name.');
        return;
      }
      model = next;
      render('Section renamed.');
      void persist('Section name saved.');
      focusSection(sectionId);
    }
  }

  function onChange(event) {
    const input = event.target.closest?.('input[data-board-nav-color]');
    if (!input || !activeNav?.contains(input)) return;
    model = setBoardSectionColor(model, input.dataset.sectionId, input.value);
    updateColorRules(styleNode, model);
    void persist('Section color saved.');
  }

  function onToggle(event) {
    const menu = event.target;
    if (!menu.matches?.('.board-nav-move-menu') || !menu.open || !activeNav?.contains(menu)) return;
    const row = menu.closest('.board-nav-item-row');
    const boardId = row?.dataset.boardId;
    const options = menu.querySelector('[data-board-nav-move-options]');
    if (!boardId || !options) return;
    options.replaceChildren();
    const targets = [{id: 'ungrouped', name: 'Ungrouped'}].concat(
      model.sections.map(section => ({id: section.id, name: section.name}))
    );
    for (const target of targets) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.boardNavMoveTarget = target.id;
      button.dataset.boardId = boardId;
      button.textContent = target.name;
      if (boardNavigationGroupFor(model, boardId) === (target.id === 'ungrouped' ? null : target.id)) button.disabled = true;
      options.append(button);
    }
  }

  function onMoveTarget(event) {
    const target = event.target.closest?.('[data-board-nav-move-target]');
    if (!target || !activeNav?.contains(target)) return;
    const boardId = target.dataset.boardId;
    const sectionId = target.dataset.boardNavMoveTarget === 'ungrouped' ? null : target.dataset.boardNavMoveTarget;
    model = moveBoardToSection(model, boardId, sectionId);
    if (sectionId) model = setBoardSectionCollapsed(model, sectionId, false);
    render('Board moved to ' + (sectionId ?
      (model.sections.find(section => section.id === sectionId)?.name || 'section') : 'Ungrouped') + '.');
    void persist('Board assignment saved.');
    focusBoard(boardId);
  }

  function onKeyDown(event) {
    if (!activeNav?.contains(event.target) || !event.altKey ||
        event.ctrlKey || event.metaKey) return;
    const sectionHandle = event.target.closest?.('[data-board-nav-section-handle]');
    if (sectionHandle && !event.shiftKey && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      const sectionId = sectionHandle.dataset.sectionId;
      model = reorderBoardSection(model, sectionId, event.key === 'ArrowUp' ? -1 : 1);
      render('Section order updated.');
      void persist('Section order saved.');
      focusSection(sectionId);
      return;
    }
    const link = event.target.closest?.('a.sidebar-recent-link');
    if (!link) return;
    const boardId = boardIdFromLink(link);
    if (!boardId) return;
    if (!event.shiftKey && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      model = reorderBoardInGroup(model, boardId, event.key === 'ArrowUp' ? -1 : 1);
      render('Board order updated.');
      void persist('Board order saved.');
      focusBoard(boardId);
      return;
    }
    if (event.shiftKey && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
      const direction = event.key === 'ArrowLeft' ? -1 : 1;
      model = moveBoardToAdjacentGroup(model, boardId, direction);
      const targetGroup = boardNavigationGroupFor(model, boardId);
      if (targetGroup) model = setBoardSectionCollapsed(model, targetGroup, false);
      render('Board moved to another section.');
      void persist('Board assignment saved.');
      focusBoard(boardId);
    }
  }

  function onDragStart(event) {
    if (event.target.closest?.('.board-nav-item-row')) event.preventDefault();
  }

  function onClickCapture(event) {
    if (!suppressClick || !event.target.closest?.('.board-nav-item-row,.board-nav-section-handle')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    suppressClick = false;
  }

  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('pointerup', onPointerUp);
  host.addEventListener('pointercancel', onPointerCancel);
  host.addEventListener('click', onClickCapture, true);
  host.addEventListener('click', onClick);
  host.addEventListener('submit', onSubmit);
  host.addEventListener('change', onChange);
  host.addEventListener('toggle', onToggle, true);
  host.addEventListener('click', onMoveTarget);
  host.addEventListener('keydown', onKeyDown);
  host.addEventListener('dragstart', onDragStart);
  document.addEventListener('touchmove', onTouchMove, {passive: false});

  const observer = new MutationObserver(() => { lastMount = ensureMounted(); });
  observer.observe(host, {
    childList: true, subtree: true, attributes: true,
    attributeFilter: ['data-board-nav-scope']
  });
  lastMount = ensureMounted();

  return {
    ready: () => lastMount,
    getState: () => model ? cloneState(model) : null,
    flush: () => store.flush(),
    destroy: () => {
      disposed = true;
      generation++;
      observer.disconnect();
      visibilityObserver?.disconnect();
      host.removeEventListener('pointerdown', onPointerDown);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerup', onPointerUp);
      host.removeEventListener('pointercancel', onPointerCancel);
      host.removeEventListener('click', onClickCapture, true);
      host.removeEventListener('click', onClick);
      host.removeEventListener('submit', onSubmit);
      host.removeEventListener('change', onChange);
      host.removeEventListener('toggle', onToggle, true);
      host.removeEventListener('click', onMoveTarget);
      host.removeEventListener('keydown', onKeyDown);
      host.removeEventListener('dragstart', onDragStart);
      document.removeEventListener('touchmove', onTouchMove);
      styleNode.remove();
    }
  };
}
