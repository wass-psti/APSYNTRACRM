/**
 * CP-CRM-BOARD-NAV-02A — recursive user-owned board navigation sections.
 * Presentation preferences only: no board records, access, membership or RPCs
 * are created or changed. Only links already rendered by the signed CRM shell
 * can be organized. Preferences remain local to this browser profile.
 */
import {lucideMarkup} from './lucide-icons.js?v=cp-crm-icon-01d-20261204';

export const BOARD_NAV_DB = 'apsyntra-board-navigation-preferences';
export const BOARD_NAV_STORE = 'workspace-navigation';
export const BOARD_NAV_SCHEMA = 1;
export const BOARD_NAV_MODEL_VERSION = 2;
export const BOARD_NAV_TTL_MS = 365 * 24 * 60 * 60 * 1000;
export const BOARD_NAV_ENTRY_LIMIT = 32;
export const BOARD_NAV_MAX_BYTES = 65536;
export const BOARD_NAV_MAX_SECTIONS = 40;
export const BOARD_NAV_MAX_DEPTH = BOARD_NAV_MAX_SECTIONS;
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
    version: BOARD_NAV_MODEL_VERSION,
    nodes: [],
    ungroupedOrder: uniqueIds(boardIds, new Set(), BOARD_NAV_MAX_BOARDS)
  };
}

function isValidLegacyNavigation(value) {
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

export function isValidBoardNavigation(value) {
  if (isValidLegacyNavigation(value)) return true;
  if (!isObject(value) || value.version !== BOARD_NAV_MODEL_VERSION ||
      Object.keys(value).some(key => !['version', 'nodes', 'ungroupedOrder'].includes(key)) ||
      !Array.isArray(value.nodes) || value.nodes.length > BOARD_NAV_MAX_SECTIONS ||
      !Array.isArray(value.ungroupedOrder) || value.ungroupedOrder.length > BOARD_NAV_MAX_BOARDS)
    return false;

  const sectionIds = new Set();
  const boardIds = new Set();
  let sectionCount = 0;
  function validateChildren(children, depth) {
    if (!Array.isArray(children) || depth > BOARD_NAV_MAX_DEPTH) return false;
    for (const node of children) {
      if (!isObject(node)) return false;
      if (node.type === 'board') {
        if (Object.keys(node).some(key => !['type', 'boardId'].includes(key)) ||
            !validBoardId(node.boardId) || boardIds.has(node.boardId)) return false;
        boardIds.add(node.boardId);
        if (boardIds.size > BOARD_NAV_MAX_BOARDS) return false;
        continue;
      }
      if (node.type !== 'section' ||
          Object.keys(node).some(key => !['type', 'id', 'name', 'color', 'collapsed', 'children'].includes(key)) ||
          !validId(node.id) || sectionIds.has(node.id) ||
          !safeName(node.name) || !safeColor(node.color) ||
          typeof node.collapsed !== 'boolean' || !Array.isArray(node.children)) return false;
      sectionIds.add(node.id);
      sectionCount++;
      if (sectionCount > BOARD_NAV_MAX_SECTIONS ||
          !validateChildren(node.children, depth + 1)) return false;
    }
    return true;
  }

  if (!value.nodes.every(node => isObject(node) && node.type === 'section')) return false;
  if (!validateChildren(value.nodes, 1)) return false;
  for (const id of value.ungroupedOrder) {
    if (!validBoardId(id) || boardIds.has(id)) return false;
    boardIds.add(id);
  }
  return boardIds.size <= BOARD_NAV_MAX_BOARDS;
}

function normalizeChildren(input, depth, seenSections, seenBoards, counts) {
  if (!Array.isArray(input) || depth > BOARD_NAV_MAX_DEPTH) return [];
  const result = [];
  for (const row of input) {
    if (!isObject(row)) continue;
    if (row.type === 'board') {
      const boardId = row.boardId;
      if (!validBoardId(boardId) || seenBoards.has(boardId) ||
          seenBoards.size >= BOARD_NAV_MAX_BOARDS) continue;
      seenBoards.add(boardId);
      result.push({type: 'board', boardId});
      continue;
    }
    if (row.type !== 'section' || !validId(row.id) || seenSections.has(row.id) ||
        !safeName(row.name) || counts.sections >= BOARD_NAV_MAX_SECTIONS) continue;
    seenSections.add(row.id);
    counts.sections++;
    result.push({
      type: 'section',
      id: row.id,
      name: safeName(row.name),
      color: safeColor(row.color) || BOARD_NAV_DEFAULT_COLOR,
      collapsed: row.collapsed === true,
      children: normalizeChildren(row.children, depth + 1, seenSections, seenBoards, counts)
    });
  }
  return result;
}

/** Normalize both the legacy flat model and the recursive model into version 2. */
export function normalizeBoardNavigation(raw, availableBoardIds = []) {
  const fallback = createBoardNavigation(availableBoardIds);
  if (!isObject(raw)) return fallback;
  let candidate = raw;
  if (raw.version === 1 && Array.isArray(raw.sections) && Array.isArray(raw.ungroupedOrder)) {
    candidate = {
      version: BOARD_NAV_MODEL_VERSION,
      nodes: raw.sections.map(section => ({
        type: 'section',
        id: section?.id,
        name: section?.name,
        color: section?.color,
        collapsed: section?.collapsed,
        children: Array.isArray(section?.boardIds) ?
          section.boardIds.map(boardId => ({type: 'board', boardId})) : []
      })),
      ungroupedOrder: raw.ungroupedOrder
    };
  }
  if (candidate.version !== BOARD_NAV_MODEL_VERSION ||
      !Array.isArray(candidate.nodes) || !Array.isArray(candidate.ungroupedOrder))
    return fallback;

  const seenSections = new Set();
  const seenBoards = new Set();
  const counts = {sections: 0};
  const nodes = normalizeChildren(candidate.nodes, 1, seenSections, seenBoards, counts)
    .filter(node => node.type === 'section');
  const ungroupedOrder = uniqueIds(
    candidate.ungroupedOrder, seenBoards, BOARD_NAV_MAX_BOARDS - seenBoards.size
  );
  for (const boardId of uniqueIds(availableBoardIds, new Set(), BOARD_NAV_MAX_BOARDS)) {
    if (!seenBoards.has(boardId) && seenBoards.size < BOARD_NAV_MAX_BOARDS) {
      seenBoards.add(boardId);
      ungroupedOrder.push(boardId);
    }
  }
  return {version: BOARD_NAV_MODEL_VERSION, nodes, ungroupedOrder};
}

function findSectionLocation(nodes, sectionId, parentId = null) {
  if (!Array.isArray(nodes)) return null;
  for (let index = 0; index < nodes.length; index++) {
    const node = nodes[index];
    if (node.type !== 'section') continue;
    if (node.id === sectionId) return {node, parentId, index};
    const nested = findSectionLocation(node.children, sectionId, node.id);
    if (nested) return nested;
  }
  return null;
}

function findBoardLocationInNodes(nodes, boardId, parentId) {
  if (!Array.isArray(nodes)) return null;
  for (let index = 0; index < nodes.length; index++) {
    const node = nodes[index];
    if (node.type === 'board' && node.boardId === boardId)
      return {node, parentId, index};
    if (node.type === 'section') {
      const nested = findBoardLocationInNodes(node.children, boardId, node.id);
      if (nested) return nested;
    }
  }
  return null;
}

function findBoardLocation(state, boardId) {
  const nested = findBoardLocationInNodes(state.nodes, boardId, null);
  if (nested) return nested;
  const index = state.ungroupedOrder.indexOf(boardId);
  return index >= 0 ? {node: {type: 'board', boardId}, parentId: null, index, ungrouped: true} : null;
}

function findSectionPathIds(nodes, sectionId, path = []) {
  for (const node of nodes || []) {
    if (node.type !== 'section') continue;
    const next = [...path, node.id];
    if (node.id === sectionId) return next;
    const nested = findSectionPathIds(node.children, sectionId, next);
    if (nested) return nested;
  }
  return null;
}

function flattenSectionIds(nodes, result = []) {
  for (const node of nodes || []) {
    if (node.type !== 'section') continue;
    result.push(node.id);
    flattenSectionIds(node.children, result);
  }
  return result;
}

function findSectionById(state, sectionId) {
  const location = findSectionLocation(state.nodes, sectionId);
  return location?.node || null;
}

function getChildren(state, parentId = null) {
  if (parentId === null) return state.nodes;
  return findSectionById(state, parentId)?.children || null;
}

function replaceChildrenInNodes(nodes, parentId, nextChildren) {
  let found = false;
  const result = nodes.map(node => {
    if (node.type !== 'section') return node;
    if (node.id === parentId) {
      found = true;
      return {...node, children: nextChildren};
    }
    const nested = replaceChildrenInNodes(node.children, parentId, nextChildren);
    if (nested.found) {
      found = true;
      return {...node, children: nested.nodes};
    }
    return node;
  });
  return {nodes: result, found};
}

function replaceChildren(state, parentId, nextChildren) {
  if (parentId === null) return {...state, nodes: nextChildren};
  const replaced = replaceChildrenInNodes(state.nodes, parentId, nextChildren);
  return replaced.found ? {...state, nodes: replaced.nodes} : state;
}

function insertNode(state, parentId, node, anchorId = null, position = 'after') {
  const current = getChildren(state, parentId);
  if (!current) return state;
  const next = [...current];
  let index = next.length;
  if (anchorId !== null) {
    const anchorIndex = next.findIndex(item =>
      item.type === 'section' ? item.id === anchorId :
        item.type === 'board' && item.boardId === anchorId);
    if (anchorIndex >= 0) index = anchorIndex + (position === 'after' ? 1 : 0);
  }
  next.splice(index, 0, node);
  return replaceChildren(state, parentId, next);
}

function countSections(nodes) {
  let count = 0;
  for (const node of nodes || []) {
    if (node.type === 'section') count += 1 + countSections(node.children);
  }
  return count;
}

function sectionPathNames(state, sectionId) {
  const ids = findSectionPathIds(state.nodes, sectionId);
  if (!ids) return [];
  return ids.map(id => findSectionById(state, id)?.name || '');
}

export function boardNavigationPathFor(state, boardId) {
  const location = findBoardLocation(state, boardId);
  if (!location || location.parentId === null) return [];
  return findSectionPathIds(state.nodes, location.parentId) || [];
}

export function boardNavigationGroupFor(state, boardId) {
  return findBoardLocation(state, boardId)?.parentId ?? null;
}

export function boardNavigationParentForSection(state, sectionId) {
  return findSectionLocation(state.nodes, sectionId)?.parentId ?? null;
}

export function createBoardSection(state, name, id = createId(), parentId = null) {
  const title = safeName(name);
  if (!title || !validId(id) || countSections(state.nodes) >= BOARD_NAV_MAX_SECTIONS ||
      findSectionById(state, id) || (parentId !== null && !findSectionById(state, parentId)))
    return state;
  const node = {
    type: 'section', id, name: title, color: BOARD_NAV_DEFAULT_COLOR,
    collapsed: false, children: []
  };
  return insertNode(state, parentId, node);
}

function updateSection(state, sectionId, update) {
  let found = false;
  function visit(nodes) {
    return nodes.map(node => {
      if (node.type !== 'section') return node;
      if (node.id === sectionId) {
        found = true;
        return update(node);
      }
      const children = visit(node.children);
      return children === node.children ? node : {...node, children};
    });
  }
  const nodes = visit(state.nodes);
  return found ? {...state, nodes} : state;
}

export function renameBoardSection(state, sectionId, name) {
  const title = safeName(name);
  if (!title || !findSectionById(state, sectionId)) return state;
  return updateSection(state, sectionId, section => ({...section, name: title}));
}

export function setBoardSectionColor(state, sectionId, color) {
  const value = safeColor(color);
  if (!value || !findSectionById(state, sectionId)) return state;
  return updateSection(state, sectionId, section => ({...section, color: value}));
}

export function setBoardSectionCollapsed(state, sectionId, collapsed) {
  if (typeof collapsed !== 'boolean' || !findSectionById(state, sectionId)) return state;
  return updateSection(state, sectionId, section => ({...section, collapsed}));
}

/** Delete a parent without deleting its descendants or board records. */
export function deleteBoardSection(state, sectionId) {
  const location = findSectionLocation(state.nodes, sectionId);
  if (!location) return state;
  const section = location.node;
  const siblings = getChildren(state, location.parentId);
  if (!siblings) return state;

  if (location.parentId !== null) {
    const next = [...siblings];
    next.splice(location.index, 1, ...section.children);
    return replaceChildren(state, location.parentId, next);
  }

  const promotedSections = section.children.filter(node => node.type === 'section');
  const releasedBoards = section.children
    .filter(node => node.type === 'board')
    .map(node => node.boardId);
  const nextNodes = [...state.nodes];
  nextNodes.splice(location.index, 1, ...promotedSections);
  const seen = new Set(state.ungroupedOrder);
  const ungroupedOrder = [...state.ungroupedOrder];
  for (const boardId of releasedBoards) {
    if (!seen.has(boardId)) {
      seen.add(boardId);
      ungroupedOrder.push(boardId);
    }
  }
  return {...state, nodes: nextNodes, ungroupedOrder};
}

function moveBoardToParent(state, boardId, targetParentId, anchorId = null, position = 'after') {
  const location = findBoardLocation(state, boardId);
  if (!location || (targetParentId !== null && !findSectionById(state, targetParentId)) ||
      (anchorId === boardId && location.parentId === targetParentId)) return state;

  let next = state;
  if (location.ungrouped) {
    next = {...next, ungroupedOrder: next.ungroupedOrder.filter(id => id !== boardId)};
  } else {
    const siblings = getChildren(next, location.parentId);
    next = replaceChildren(next, location.parentId,
      siblings.filter(node => !(node.type === 'board' && node.boardId === boardId)));
  }

  if (targetParentId === null) {
    const ungroupedOrder = [...next.ungroupedOrder];
    let index = ungroupedOrder.length;
    if (anchorId !== null) {
      const anchorIndex = ungroupedOrder.indexOf(anchorId);
      if (anchorIndex >= 0) index = anchorIndex + (position === 'after' ? 1 : 0);
    }
    ungroupedOrder.splice(index, 0, boardId);
    return {...next, ungroupedOrder};
  }

  return insertNode(next, targetParentId, {type: 'board', boardId}, anchorId, position);
}

export function moveBoardToSection(state, boardId, targetSectionId = null, beforeBoardId = null) {
  return moveBoardToParent(state, boardId, targetSectionId, beforeBoardId, 'before');
}

/** Move a section and its complete subtree. A section cannot enter its own subtree. */
export function moveSectionToParent(state, sectionId, targetParentId = null, anchorId = null, position = 'after') {
  const location = findSectionLocation(state.nodes, sectionId);
  if (!location || (targetParentId !== null && !findSectionById(state, targetParentId)) ||
      anchorId === sectionId) return state;
  if (targetParentId !== null) {
    const targetPath = findSectionPathIds(state.nodes, targetParentId) || [];
    if (targetParentId === sectionId || targetPath.includes(sectionId)) return state;
  }

  const sourceSiblings = getChildren(state, location.parentId);
  let next = replaceChildren(state, location.parentId,
    sourceSiblings.filter(node => !(node.type === 'section' && node.id === sectionId)));
  if (targetParentId !== null && !findSectionById(next, targetParentId)) return state;
  return insertNode(next, targetParentId, location.node, anchorId, position);
}

/** Move either node type before, inside or after another navigation node. */
export function moveNavigationNode(state, sourceType, sourceId, targetType, targetId, position) {
  if (!['section', 'board'].includes(sourceType) ||
      !['section', 'board'].includes(targetType) ||
      !['before', 'inside', 'after'].includes(position)) return state;
  if (sourceType === targetType && sourceId === targetId) return state;

  const source = sourceType === 'section' ?
    findSectionLocation(state.nodes, sourceId) : findBoardLocation(state, sourceId);
  const target = targetType === 'section' ?
    findSectionLocation(state.nodes, targetId) : findBoardLocation(state, targetId);
  if (!source || !target) return state;

  if (position === 'inside') {
    if (targetType !== 'section') return state;
    return sourceType === 'section' ?
      moveSectionToParent(state, sourceId, targetId) :
      moveBoardToParent(state, sourceId, targetId);
  }
  if (sourceType === 'section' && targetType === 'board' && target.ungrouped) return state;
  if (sourceType === 'board' && targetType === 'section' && target.parentId === null)
    return moveBoardToParent(state, sourceId, targetId);

  const targetParentId = target.parentId;
  return sourceType === 'section' ?
    moveSectionToParent(state, sourceId, targetParentId, targetId, position) :
    moveBoardToParent(state, sourceId, targetParentId, targetId, position);
}

export function reorderBoardInGroup(state, boardId, direction) {
  if (![-1, 1].includes(direction)) return state;
  const location = findBoardLocation(state, boardId);
  if (!location) return state;
  if (location.ungrouped) {
    const next = [...state.ungroupedOrder];
    const target = location.index + direction;
    if (target < 0 || target >= next.length) return state;
    [next[location.index], next[target]] = [next[target], next[location.index]];
    return {...state, ungroupedOrder: next};
  }
  const siblings = [...getChildren(state, location.parentId)];
  const target = location.index + direction;
  if (target < 0 || target >= siblings.length) return state;
  [siblings[location.index], siblings[target]] = [siblings[target], siblings[location.index]];
  return replaceChildren(state, location.parentId, siblings);
}

export function moveBoardToAdjacentGroup(state, boardId, direction) {
  if (![-1, 1].includes(direction)) return state;
  const currentParent = boardNavigationGroupFor(state, boardId);
  const groups = [null, ...flattenSectionIds(state.nodes)];
  const current = groups.indexOf(currentParent);
  const target = groups[current + direction];
  if (current < 0 || target === undefined) return state;
  return moveBoardToSection(state, boardId, target);
}

export function reorderBoardSection(state, sectionId, direction) {
  if (![-1, 1].includes(direction)) return state;
  const location = findSectionLocation(state.nodes, sectionId);
  if (!location) return state;
  const siblings = [...getChildren(state, location.parentId)];
  const target = location.index + direction;
  if (target < 0 || target >= siblings.length) return state;
  [siblings[location.index], siblings[target]] = [siblings[target], siblings[location.index]];
  return replaceChildren(state, location.parentId, siblings);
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
      const normalized = normalizeBoardNavigation(value, []);
      if (value.version === 1) {
        // Queue an in-place v1-to-v2 payload upgrade. The original row remains
        // intact unless the replacement transaction commits successfully.
        void this.write(scope, normalized);
      }
      return normalized;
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

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function sectionCountFor(section) {
  let count = 0;
  for (const child of section.children) {
    if (child.type === 'board') count++;
    else count += sectionCountFor(child);
  }
  return count;
}

function appendBoardRow(items, link, boardId) {
  const row = createElement('div', 'board-nav-item-row');
  row.dataset.boardId = boardId;
  row.dataset.navNodeType = 'board';

  const handle = createElement('button', 'board-nav-drag-handle board-nav-board-handle');
  handle.type = 'button';
  handle.dataset.boardNavBoardHandle = '';
  handle.setAttribute('aria-label', 'Drag to reorder ' +
    (link.getAttribute('aria-label') || link.textContent || 'board'));
  handle.title = 'Drag to reorder board';
  handle.innerHTML = icon('grip-vertical');

  link.draggable = false;
  link.setAttribute('aria-description',
    'Use Alt plus Up or Down to reorder. Use Alt plus Shift plus Left or Right to move between parent sections.');

  const menu = createElement('details', 'board-nav-move-menu');
  const summary = createElement('summary');
  summary.setAttribute('aria-label', 'Move ' +
    (link.getAttribute('aria-label') || link.textContent || 'board') + ' to another section');
  summary.title = 'Move board';
  summary.innerHTML = icon('arrow-right');
  const options = createElement('div', 'board-nav-move-options');
  options.dataset.boardNavMoveOptions = '';
  menu.append(summary, options);
  row.append(handle, link, menu);
  items.append(row);
}

function sectionActionMenu(section) {
  const details = createElement('details', 'board-nav-section-menu');
  const summary = createElement('summary');
  summary.setAttribute('aria-label', 'Actions for ' + section.name);
  summary.title = 'Section actions';
  summary.innerHTML = icon('ellipsis-vertical');

  const options = createElement('div', 'board-nav-section-menu-items');
  const rename = createElement('button', '');
  rename.type = 'button';
  rename.dataset.boardNavAction = 'rename';
  rename.dataset.sectionId = section.id;
  rename.innerHTML = icon('pencil') + '<span>Rename</span>';

  const addChild = createElement('button', '');
  addChild.type = 'button';
  addChild.dataset.boardNavAction = 'create-child';
  addChild.dataset.sectionId = section.id;
  addChild.innerHTML = icon('folder-plus') + '<span>Add child section</span>';

  const parentMenu = createElement('details', 'board-nav-section-parent-menu');
  const parentSummary = createElement('summary', 'board-nav-section-parent-summary', 'Move under');
  const parentOptions = createElement('div', 'board-nav-move-options');
  parentOptions.dataset.boardNavParentMoveOptions = '';
  parentMenu.append(parentSummary, parentOptions);

  const colorLabel = createElement('label', 'board-nav-color-label', 'Color');
  const color = createElement('input');
  color.type = 'color';
  color.id = 'board-nav-color-' + section.id;
  color.dataset.boardNavColor = '';
  color.dataset.sectionId = section.id;
  color.value = section.color;
  color.setAttribute('aria-label', 'Choose color for ' + section.name);
  colorLabel.append(color);

  const remove = createElement('button', 'board-nav-delete');
  remove.type = 'button';
  remove.dataset.boardNavAction = 'delete';
  remove.dataset.sectionId = section.id;
  remove.innerHTML = icon('x') + '<span>Delete section</span>';

  options.append(rename, addChild, parentMenu, colorLabel, remove);
  details.append(summary, options);
  return details;
}

function createSectionElement(section, depth, linkMap, used) {
  const group = createElement('section', 'board-nav-group');
  group.dataset.boardNavGroup = '';
  group.dataset.sectionId = section.id;
  group.dataset.navNodeType = 'section';
  group.dataset.depth = String(depth);
  group.dataset.sectionColor = section.color;
  group.dataset.collapsed = String(section.collapsed);

  const heading = createElement('div', 'board-nav-group-heading');
  const handle = createElement('button', 'board-nav-drag-handle board-nav-section-handle');
  handle.type = 'button';
  handle.dataset.boardNavSectionHandle = '';
  handle.dataset.sectionId = section.id;
  handle.setAttribute('aria-label', 'Drag to reorder section ' + section.name);
  handle.title = 'Drag to reorder section';
  handle.innerHTML = icon('grip-vertical');

  const collapse = createElement('button', 'board-nav-collapse');
  collapse.type = 'button';
  collapse.dataset.boardNavAction = 'collapse';
  collapse.dataset.sectionId = section.id;
  collapse.setAttribute('aria-expanded', String(!section.collapsed));
  collapse.setAttribute('aria-controls', 'board-nav-items-' + section.id);
  collapse.title = section.name;
  const svgNamespace = 'http://www.w3.org/2000/svg';
  const rail = document.createElementNS(svgNamespace, 'svg');
  rail.setAttribute('class', 'board-nav-section-rail');
  rail.setAttribute('viewBox', '0 0 2 100');
  rail.setAttribute('preserveAspectRatio', 'none');
  rail.setAttribute('aria-hidden', 'true');
  const railRect = document.createElementNS(svgNamespace, 'rect');
  railRect.setAttribute('width', '2');
  railRect.setAttribute('height', '100');
  railRect.setAttribute('fill', section.color);
  rail.append(railRect);

  const colorMark = createElement('span', 'board-nav-section-color');
  const colorDot = document.createElementNS(svgNamespace, 'svg');
  colorDot.setAttribute('viewBox', '0 0 10 10');
  colorDot.setAttribute('width', '10');
  colorDot.setAttribute('height', '10');
  colorDot.setAttribute('aria-hidden', 'true');
  const colorCircle = document.createElementNS(svgNamespace, 'circle');
  colorCircle.setAttribute('cx', '5');
  colorCircle.setAttribute('cy', '5');
  colorCircle.setAttribute('r', '4');
  colorCircle.setAttribute('fill', section.color);
  colorCircle.setAttribute('stroke', 'currentColor');
  colorCircle.setAttribute('stroke-width', '1');
  colorDot.append(colorCircle);
  colorMark.append(colorDot);
  const name = createElement('span', 'board-nav-section-name', section.name);
  const count = createElement('span', 'board-nav-count', String(sectionCountFor(section)));
  const chevron = createElement('span', 'board-nav-chevron');
  chevron.innerHTML = icon('chevron-right');
  collapse.append(colorMark, name, count, chevron);
  heading.append(handle, collapse, sectionActionMenu(section));

  const renameForm = createElement('form', 'board-nav-rename-form');
  renameForm.dataset.boardNavRenameForm = '';
  renameForm.dataset.sectionId = section.id;
  renameForm.hidden = true;
  const renameInput = createElement('input');
  renameInput.type = 'text';
  renameInput.maxLength = 60;
  renameInput.required = true;
  renameInput.value = section.name;
  renameInput.setAttribute('aria-label', 'New section name');
  const renameSave = createElement('button');
  renameSave.type = 'submit';
  renameSave.setAttribute('aria-label', 'Save section name');
  renameSave.innerHTML = icon('check');
  const renameCancel = createElement('button');
  renameCancel.type = 'button';
  renameCancel.dataset.boardNavAction = 'cancel-rename';
  renameCancel.dataset.sectionId = section.id;
  renameCancel.setAttribute('aria-label', 'Cancel rename');
  renameCancel.innerHTML = icon('x');
  renameForm.append(renameInput, renameSave, renameCancel);

  const createForm = createElement('form', 'board-nav-create-form board-nav-child-create-form');
  createForm.dataset.boardNavCreateForm = '';
  createForm.dataset.parentId = section.id;
  createForm.hidden = true;
  const createInput = createElement('input');
  createInput.type = 'text';
  createInput.maxLength = 60;
  createInput.required = true;
  createInput.placeholder = 'Child section name';
  createInput.setAttribute('aria-label', 'New child section name');
  const createSave = createElement('button');
  createSave.type = 'submit';
  createSave.setAttribute('aria-label', 'Create child section');
  createSave.innerHTML = icon('check');
  const createCancel = createElement('button');
  createCancel.type = 'button';
  createCancel.dataset.boardNavAction = 'cancel-create';
  createCancel.setAttribute('aria-label', 'Cancel');
  createCancel.innerHTML = icon('x');
  createForm.append(createInput, createSave, createCancel);

  const items = createElement('div', 'board-nav-items');
  items.id = 'board-nav-items-' + section.id;
  items.dataset.boardNavItems = '';
  items.dataset.parentId = section.id;
  items.hidden = section.collapsed;

  group.append(rail, heading, renameForm, createForm, items);
  for (const child of section.children) {
    if (child.type === 'board') {
      const link = linkMap.get(child.boardId);
      if (link && !used.has(child.boardId)) {
        appendBoardRow(items, link, child.boardId);
        used.add(child.boardId);
      }
    } else {
      items.append(createSectionElement(child, depth + 1, linkMap, used));
    }
  }
  return group;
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
  nav.innerHTML =
    '<div class="board-nav-toolbar">' +
      '<span>Organize boards</span>' +
      '<button type="button" data-board-nav-action="create">' + icon('plus') +
        '<span>New section</span></button>' +
    '</div>' +
    '<form class="board-nav-create-form" data-board-nav-create-form data-parent-id="" hidden>' +
      '<input id="board-nav-create-name" type="text" maxlength="60" required ' +
        'placeholder="Section name" aria-label="New section name">' +
      '<button type="submit" aria-label="Create section">' + icon('check') + '</button>' +
      '<button type="button" data-board-nav-action="cancel-create" aria-label="Cancel">' +
        icon('x') + '</button>' +
    '</form>' +
    '<div class="board-nav-groups">' +
      '<section class="board-nav-group board-nav-ungrouped" data-board-nav-group ' +
        'data-board-nav-ungrouped data-collapsed="false">' +
        '<div class="board-nav-group-heading">' +
          '<span class="board-nav-group-title">Ungrouped</span>' +
          '<span class="board-nav-count">' + nextState.ungroupedOrder.length + '</span>' +
        '</div><div class="board-nav-items" data-board-nav-items data-parent-id="ungrouped"></div>' +
      '</section>' +
      '<div class="board-nav-root-items" data-board-nav-root-items data-parent-id="root"></div>' +
    '</div>' +
    '<p class="board-nav-status" data-board-nav-status role="status" aria-live="polite"></p>';

  const ungrouped = nav.querySelector('[data-board-nav-ungrouped] [data-board-nav-items]');
  const used = new Set();
  for (const id of nextState.ungroupedOrder) {
    const link = linkMap.get(id);
    if (link && !used.has(id)) {
      appendBoardRow(ungrouped, link, id);
      used.add(id);
    }
  }
  const rootItems = nav.querySelector('[data-board-nav-root-items]');
  for (const section of nextState.nodes)
    rootItems.append(createSectionElement(section, 1, linkMap, used));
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
  const domBoardIds = new Set([...nav.querySelectorAll('.board-nav-item-row')]
    .map(row => row.dataset.boardId).filter(validBoardId));
  const domSectionIds = new Set([...nav.querySelectorAll('.board-nav-group[data-section-id]')]
    .map(group => group.dataset.sectionId));
  const domNodeIds = new Set([...domBoardIds, ...domSectionIds]);

  function readContainer(container, originalChildren) {
    const result = [];
    if (container) {
      for (const child of [...container.children]) {
        if (child.matches('.board-nav-item-row')) {
          const boardId = child.dataset.boardId;
          if (validBoardId(boardId)) result.push({type: 'board', boardId});
          continue;
        }
        if (child.matches('.board-nav-group[data-section-id]')) {
          const sectionId = child.dataset.sectionId;
          const original = findSectionById(state, sectionId);
          if (!original) continue;
          const items = child.querySelector(':scope > .board-nav-items');
          result.push({...original, children: readContainer(items, original.children)});
        }
      }
    }
    for (const original of originalChildren || []) {
      const id = original.type === 'section' ? original.id : original.boardId;
      if (!domNodeIds.has(id)) result.push(original);
    }
    return result;
  }

  const root = nav.querySelector('[data-board-nav-root-items]');
  const nodes = readContainer(root, state.nodes).filter(node => node.type === 'section');
  const ungroupedNode = nav.querySelector('[data-board-nav-ungrouped] [data-board-nav-items]');
  const visibleUngrouped = [...(ungroupedNode?.querySelectorAll(':scope > .board-nav-item-row') || [])]
    .map(row => row.dataset.boardId).filter(validBoardId);
  const missingUngrouped = state.ungroupedOrder.filter(id => !domBoardIds.has(id));
  return normalizeBoardNavigation({
    version: BOARD_NAV_MODEL_VERSION,
    nodes,
    ungroupedOrder: [...visibleUngrouped, ...missingUngrouped]
  }, []);
}

function syncGroupVisibility(nav, sidebar, state, autoExpandedIds, routeState) {
  if (!nav || !sidebar) return;
  const searching = sidebar.classList.contains('aps-sidebar-searching');
  const activeLink = nav.querySelector('a.sidebar-recent-link.active');
  const activeBoardId = boardIdFromLink(activeLink);
  if (activeBoardId !== routeState.activeBoardId) {
    routeState.activeBoardId = activeBoardId;
    autoExpandedIds.clear();
    if (activeBoardId) {
      for (const id of boardNavigationPathFor(state, activeBoardId)) autoExpandedIds.add(id);
    }
  }

  for (const group of nav.querySelectorAll('.board-nav-group[data-section-id]')) {
    const sectionId = group.dataset.sectionId;
    const visible = [...group.querySelectorAll('a.sidebar-recent-link')]
      .some(link => !link.classList.contains('aps-search-hidden'));
    group.hidden = searching && !visible;
    const items = group.querySelector(':scope > .board-nav-items');
    const expanded = searching || autoExpandedIds.has(sectionId) || group.dataset.collapsed !== 'true';
    if (items) items.hidden = !expanded;
    const button = group.querySelector(':scope > .board-nav-group-heading [data-board-nav-action="collapse"]');
    if (button) button.setAttribute('aria-expanded', String(expanded));
  }

  const ungrouped = nav.querySelector('[data-board-nav-ungrouped]');
  if (ungrouped) {
    const visible = [...ungrouped.querySelectorAll('a.sidebar-recent-link')]
      .some(link => !link.classList.contains('aps-search-hidden'));
    ungrouped.hidden = searching && !visible;
  }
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
  const autoExpandedIds = new Set();
  const routeState = {activeBoardId: null};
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
    syncGroupVisibility(activeNav, activeSidebar, model, autoExpandedIds, routeState);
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
      autoExpandedIds.clear();
      routeState.activeBoardId = null;
      visibilityObserver?.disconnect();
      visibilityObserver = null;
      return;
    }
    const links = [...nav.querySelectorAll('a.sidebar-recent-link')];
    const ids = links.map(boardIdFromLink);
    if (ids.some(id => !id)) return;
    const signature = ids.slice().sort().join(',');
    if (nav === activeNav && nav.dataset.boardNavScope === scope &&
        nav.dataset.boardNavBoardSignature === signature &&
        nav.querySelector('.board-nav-groups')) {
      syncGroupVisibility(nav, sidebar, model, autoExpandedIds, routeState);
      return;
    }

    const scopeChanged = scope !== activeScope;
    const token = ++generation;
    activeNav = nav;
    activeSidebar = sidebar;
    activeScope = scope;
    if (scopeChanged || !model) {
      model = createBoardNavigation(ids);
      autoExpandedIds.clear();
      routeState.activeBoardId = null;
    } else {
      model = normalizeBoardNavigation(model, ids);
    }

    render();
    visibilityObserver?.disconnect();
    visibilityObserver = new MutationObserver(() =>
      syncGroupVisibility(activeNav, activeSidebar, model, autoExpandedIds, routeState));
    visibilityObserver.observe(sidebar, {attributes: true, attributeFilter: ['class']});
    visibilityObserver.observe(nav, {
      subtree: true, attributes: true, attributeFilter: ['class']
    });

    if (scopeChanged) {
      const saved = await store.read(scope);
      if (!disposed && token === generation && activeNav === nav && activeScope === scope) {
        model = normalizeBoardNavigation(saved, ids);
        routeState.activeBoardId = null;
        render();
      }
    }
  }

  function moveDomNode(current, clientX, clientY) {
    const target = document.elementFromPoint(clientX, clientY);
    if (!target || !activeNav?.contains(target)) return false;

    const targetRow = target.closest('.board-nav-item-row');
    if (targetRow && targetRow !== current.row) {
      if (current.kind === 'section' &&
          (current.row.contains(targetRow) || targetRow.closest('[data-board-nav-ungrouped]'))) return false;
      const bounds = targetRow.getBoundingClientRect();
      const position = clientY < bounds.top + bounds.height / 2 ? 'before' : 'after';
      const parent = targetRow.parentElement;
      if (position === 'before') {
        if (current.row.nextElementSibling === targetRow) return false;
        parent.insertBefore(current.row, targetRow);
      } else {
        if (current.row === targetRow.nextElementSibling) return false;
        parent.insertBefore(current.row, targetRow.nextElementSibling);
      }
      return true;
    }

    const targetGroup = target.closest('.board-nav-group[data-section-id]');
    const targetHeading = target.closest('.board-nav-group-heading');
    const targetItems = target.closest('.board-nav-items');
    const ownerGroup = targetItems?.closest('.board-nav-group[data-section-id]');
    if (targetItems && !targetHeading && (!targetGroup || targetGroup === ownerGroup)) {
      if (current.kind === 'section' &&
          (current.row.contains(ownerGroup) || targetItems.closest('[data-board-nav-ungrouped]'))) return false;
      if (targetItems.contains(current.row) && current.row === targetItems.lastElementChild)
        return false;
      targetItems.append(current.row);
      return true;
    }

    if (targetGroup) {
      if (targetGroup === current.row || current.row.contains(targetGroup)) return false;
      const heading = targetGroup.querySelector(':scope > .board-nav-group-heading');
      const items = targetGroup.querySelector(':scope > .board-nav-items');
      if (!heading || !items) return false;
      const bounds = heading.getBoundingClientRect();
      const relative = (clientY - bounds.top) / Math.max(bounds.height, 1);
      if (relative >= 0.25 && relative <= 0.75) {
        if (items.contains(current.row) && current.row === items.lastElementChild) return false;
        items.append(current.row);
        return true;
      }
      if (current.kind === 'board' &&
          targetGroup.parentElement?.matches('.board-nav-root-items')) {
        items.append(current.row);
        return true;
      }
      const parent = targetGroup.parentElement;
      if (clientY < bounds.top + bounds.height / 2) {
        if (current.row.nextElementSibling === targetGroup) return false;
        parent.insertBefore(current.row, targetGroup);
      } else {
        if (current.row === targetGroup.nextElementSibling) return false;
        parent.insertBefore(current.row, targetGroup.nextElementSibling);
      }
      return true;
    }

    const rootItems = target.closest('.board-nav-root-items');
    if (rootItems && current.kind === 'section') {
      if (current.row.parentElement === rootItems && current.row === rootItems.lastElementChild)
        return false;
      rootItems.append(current.row);
      return true;
    }
    return false;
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
    activeNav?.querySelectorAll('[data-drop-target]').forEach(node => {
      node.removeAttribute('data-drop-target');
      node.removeAttribute('data-drop-position');
    });
    if (commit && current.moved) {
      model = collectDomOrder(activeNav, model);
      const destinationParent = current.kind === 'board' ?
        boardNavigationGroupFor(model, current.id) : boardNavigationParentForSection(model, current.id);
      if (destinationParent) model = setBoardSectionCollapsed(model, destinationParent, false);
      routeState.activeBoardId = null;
      render('Navigation hierarchy updated.');
      void persist('Navigation hierarchy saved.');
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
      kind: current.kind,
      id: current.id,
      handle: current.handle,
      row,
      pointerId: current.pointerId,
      moved: false,
      lastX: current.x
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
      handle,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY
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
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest(
      '.board-nav-item-row,.board-nav-group[data-section-id],.board-nav-items,.board-nav-root-items'
    );
    activeNav?.querySelectorAll('[data-drop-target]').forEach(node => {
      node.removeAttribute('data-drop-target');
      node.removeAttribute('data-drop-position');
    });
    if (target && target !== drag.row && !drag.row.contains(target)) {
      target.dataset.dropTarget = 'true';
      if (target.matches('.board-nav-item-row')) {
        const bounds = target.getBoundingClientRect();
        target.dataset.dropPosition = event.clientY < bounds.top + bounds.height / 2 ? 'before' : 'after';
      } else if (target.matches('.board-nav-group[data-section-id]')) {
        const heading = target.querySelector(':scope > .board-nav-group-heading');
        const bounds = heading?.getBoundingClientRect();
        const relative = bounds ? (event.clientY - bounds.top) / Math.max(bounds.height, 1) : 0.5;
        target.dataset.dropPosition = relative < 0.25 ? 'before' : relative > 0.75 ? 'after' : 'inside';
      } else {
        target.dataset.dropPosition = 'inside';
      }
    }
    drag.moved = moveDomNode(drag, event.clientX, event.clientY) || drag.moved;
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

    if (action === 'create' || action === 'create-child') {
      const parent = action === 'create-child' ? target.closest('.board-nav-group') : activeNav;
      const form = action === 'create-child' ?
        parent?.querySelector(':scope > .board-nav-create-form') :
        activeNav.querySelector('[data-board-nav-create-form][data-parent-id=""]');
      if (form) {
        form.hidden = false;
        form.querySelector('input')?.focus();
      }
      return;
    }
    if (action === 'cancel-create') {
      const form = target.closest('[data-board-nav-create-form]');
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
      routeState.activeBoardId = null;
      render('Section deleted. Its child sections and boards were preserved.');
      void persist('Section deleted; its contents were preserved.');
      activeNav.querySelector('[data-board-nav-action="create"]')?.focus();
      return;
    }
    if (action === 'collapse') {
      const section = findSectionById(model, sectionId);
      if (!section) return;
      const nextCollapsed = !section.collapsed;
      model = setBoardSectionCollapsed(model, sectionId, nextCollapsed);
      if (nextCollapsed) autoExpandedIds.delete(sectionId);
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
      const parentId = createForm.dataset.parentId || null;
      const next = createBoardSection(model, name, undefined, parentId);
      if (next === model) {
        setStatus('Enter a valid section name. The existing section limit is 40.');
        return;
      }
      model = next;
      if (parentId) model = setBoardSectionCollapsed(model, parentId, false);
      render('Section created.');
      void persist('Section created and saved.');
      const created = parentId ?
        getChildren(model, parentId).at(-1) : model.nodes.at(-1);
      focusSection(created?.id);
      return;
    }

    const renameForm = event.target.closest?.('[data-board-nav-rename-form]');
    if (renameForm) {
      event.preventDefault();
      const sectionId = renameForm.dataset.sectionId;
      const name = renameForm.querySelector('input')?.value || '';
      const next = renameBoardSection(model, sectionId, name);
      if (next === model) {
        setStatus('Enter a valid section name of up to 60 characters.');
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
    const sectionId = input.dataset.sectionId;
    model = setBoardSectionColor(model, sectionId, input.value);
    const section = findSectionById(model, sectionId);
    const group = activeNav.querySelector('.board-nav-group[data-section-id="' + sectionId + '"]');
    if (section && group) {
      group.dataset.sectionColor = section.color;
      group.querySelector(':scope > .board-nav-section-rail rect')?.setAttribute('fill', section.color);
      group.querySelector(':scope > .board-nav-group-heading .board-nav-section-color circle')
        ?.setAttribute('fill', section.color);
    }
    void persist('Section color saved.');
  }

  function onToggle(event) {
    const menu = event.target;
    if (!menu.matches?.('.board-nav-move-menu,.board-nav-section-parent-menu') ||
        !menu.open || !activeNav?.contains(menu)) return;
    if (menu.matches('.board-nav-move-menu')) {
      const row = menu.closest('.board-nav-item-row');
      const boardId = row?.dataset.boardId;
      const options = menu.querySelector('[data-board-nav-move-options]');
      if (!boardId || !options) return;
      options.replaceChildren();
      const ungrouped = createElement('button', '', 'Ungrouped');
      ungrouped.type = 'button';
      ungrouped.dataset.boardNavMoveTarget = 'ungrouped';
      ungrouped.dataset.boardId = boardId;
      ungrouped.disabled = boardNavigationGroupFor(model, boardId) === null;
      options.append(ungrouped);
      function addTargets(nodes, path) {
        for (const section of nodes || []) {
          const nextPath = [...path, section.name];
          const button = createElement('button', '', nextPath.join(' / '));
          button.type = 'button';
          button.dataset.boardNavMoveTarget = section.id;
          button.dataset.boardId = boardId;
          button.disabled = boardNavigationGroupFor(model, boardId) === section.id;
          options.append(button);
          addTargets(section.children.filter(child => child.type === 'section'), nextPath);
        }
      }
      addTargets(model.nodes, []);
      return;
    }

    const sectionId = menu.closest('.board-nav-group')?.dataset.sectionId;
    const options = menu.querySelector('[data-board-nav-parent-move-options]');
    if (!sectionId || !options) return;
    options.replaceChildren();
    const currentParent = boardNavigationParentForSection(model, sectionId);
    const root = createElement('button', '', 'Top level');
    root.type = 'button';
    root.dataset.boardNavParentTarget = 'root';
    root.dataset.sectionId = sectionId;
    root.disabled = currentParent === null;
    options.append(root);
    function addTargets(nodes, path) {
      for (const section of nodes || []) {
        if (section.id !== sectionId &&
            !(findSectionPathIds(model.nodes, section.id) || []).includes(sectionId)) {
          const nextPath = [...path, section.name];
          const button = createElement('button', '', nextPath.join(' / '));
          button.type = 'button';
          button.dataset.boardNavParentTarget = section.id;
          button.dataset.sectionId = sectionId;
          button.disabled = currentParent === section.id;
          options.append(button);
          addTargets(section.children.filter(child => child.type === 'section'), nextPath);
        }
      }
    }
    addTargets(model.nodes, []);
  }

  function onMoveTarget(event) {
    const target = event.target.closest?.('[data-board-nav-move-target]');
    if (target && activeNav?.contains(target)) {
      const boardId = target.dataset.boardId;
      const parentId = target.dataset.boardNavMoveTarget === 'ungrouped' ? null :
        target.dataset.boardNavMoveTarget;
      model = moveBoardToSection(model, boardId, parentId);
      if (parentId) model = setBoardSectionCollapsed(model, parentId, false);
      routeState.activeBoardId = null;
      render('Board moved to ' + (parentId ?
        sectionPathNames(model, parentId).join(' / ') : 'Ungrouped') + '.');
      void persist('Board assignment saved.');
      focusBoard(boardId);
      return;
    }

    const parentTarget = event.target.closest?.('[data-board-nav-parent-target]');
    if (!parentTarget || !activeNav?.contains(parentTarget)) return;
    const sectionId = parentTarget.dataset.sectionId;
    const parentId = parentTarget.dataset.boardNavParentTarget === 'root' ? null :
      parentTarget.dataset.boardNavParentTarget;
    model = moveSectionToParent(model, sectionId, parentId);
    if (parentId) model = setBoardSectionCollapsed(model, parentId, false);
    routeState.activeBoardId = null;
    render('Section moved to ' + (parentId ?
      sectionPathNames(model, parentId).join(' / ') : 'Top level') + '.');
    void persist('Section hierarchy saved.');
    focusSection(sectionId);
  }

  function onKeyDown(event) {
    if (!activeNav?.contains(event.target) || !event.altKey ||
        event.ctrlKey || event.metaKey) return;
    const sectionHandle = event.target.closest?.('[data-board-nav-section-handle]');
    if (sectionHandle) {
      const sectionId = sectionHandle.dataset.sectionId;
      if (!event.shiftKey && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
        event.preventDefault();
        model = reorderBoardSection(model, sectionId, event.key === 'ArrowUp' ? -1 : 1);
        render('Section order updated.');
        void persist('Section order saved.');
        focusSection(sectionId);
        return;
      }
      if (event.shiftKey && event.key === 'ArrowLeft') {
        event.preventDefault();
        const parentId = boardNavigationParentForSection(model, sectionId);
        const nextParent = parentId === null ? null :
          boardNavigationParentForSection(model, parentId);
        if (parentId !== null) {
          model = moveSectionToParent(model, sectionId, nextParent);
          if (nextParent) model = setBoardSectionCollapsed(model, nextParent, false);
          routeState.activeBoardId = null;
          render('Section promoted one level.');
          void persist('Section hierarchy saved.');
          focusSection(sectionId);
        }
        return;
      }
      if (event.shiftKey && event.key === 'ArrowRight') {
        event.preventDefault();
        const location = findSectionLocation(model.nodes, sectionId);
        const siblings = location ? getChildren(model, location.parentId) : [];
        const previous = siblings.slice(0, location?.index || 0)
          .filter(node => node.type === 'section').at(-1);
        if (previous) {
          model = moveSectionToParent(model, sectionId, previous.id);
          model = setBoardSectionCollapsed(model, previous.id, false);
          routeState.activeBoardId = null;
          render('Section nested under ' + previous.name + '.');
          void persist('Section hierarchy saved.');
          focusSection(sectionId);
        }
        return;
      }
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
      model = moveBoardToAdjacentGroup(model, boardId, event.key === 'ArrowLeft' ? -1 : 1);
      routeState.activeBoardId = null;
      const parentId = boardNavigationGroupFor(model, boardId);
      if (parentId) model = setBoardSectionCollapsed(model, parentId, false);
      render('Board moved to another section.');
      void persist('Board assignment saved.');
      focusBoard(boardId);
    }
  }

  function onDragStart(event) {
    if (event.target.closest?.('.board-nav-item-row,.board-nav-group[data-section-id]'))
      event.preventDefault();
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

  // Board cells and app editors mutate the host subtree while typing. Only
  // sidebar/navigation changes can affect this catalog; rescanning every link
  // for unrelated content mutations scales poorly with hundreds of boards.
  const containsSidebar = node => node?.nodeType === 1 &&
    (node.matches?.('.aps-sidebar,.sidebar-recent-list') ||
     node.querySelector?.('.aps-sidebar,.sidebar-recent-list'));
  const observer = new MutationObserver(records => {
    if (disposed) return;
    const changed = activeSidebar && !host.contains(activeSidebar) || records.some(record => {
      if (activeSidebar?.contains(record.target)) return true;
      if (record.type === 'attributes') return record.target.matches?.('.aps-sidebar');
      return [...record.addedNodes, ...record.removedNodes].some(containsSidebar);
    });
    if (changed) lastMount = ensureMounted();
  });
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
    }
  };
}
