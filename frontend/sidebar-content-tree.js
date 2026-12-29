/**
 * CP-SHELL-06 — workspace "Content" tree for the sidebar (model only).
 *
 * Applications and boards are listed together under one "Content" heading and
 * can be filed into folders (a folder may hold applications, boards and other
 * folders). The tree is workspace-wide, read by every member and arranged only
 * by workspace administrators (server: apsyntra_content_tree_read / _set /
 * apsyntra_content_place_board). Presentation only: the tree never grants or
 * hides anything. Each person sees only what their own access already lists,
 * and anything not filed yet appears at the end of the top level.
 *
 * Nodes:
 *   {k:'app', r:'#/time-tracker'}
 *   {k:'board', id:'<work_boards.id>'}
 *   {k:'folder', id:'<uuid>', name:'HR', color:'#E2445C'|null, children:[...]}
 */

export const CONTENT_TREE_CONTRACT = 'apsyntra-content-tree-v1';
export const CONTENT_MAX_NODES = 1000;
export const CONTENT_MAX_FOLDER_DEPTH = 5;
export const CONTENT_FOLDER_NAME_MAX = 60;
export const CONTENT_FOLDER_COLORS = Object.freeze([
  '#00C875', '#9CD326', '#FDAB3D', '#FF642E', '#E2445C',
  '#BB3354', '#FF158A', '#FF5AC4', '#A25DDC', '#784BD1',
  '#579BFC', '#66CCFF', '#037F4C', '#175A63', '#7F5347'
]);

const APP_ROUTE = /^#\/[a-z0-9][a-z0-9/_-]{0,79}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const COLOR = /^#[0-9A-Fa-f]{6}$/;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/;

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const sameKeys = (node, keys) => Object.keys(node).sort().join(',') === keys;

/** The identity of a node: 'app:#/x', 'board:<id>' or 'folder:<id>'. */
export function nodeKey(node) {
  if (!node) return '';
  return node.k === 'app' ? 'app:' + node.r : node.k + ':' + node.id;
}

export function cleanFolderName(value) {
  const name = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  return name && name.length <= CONTENT_FOLDER_NAME_MAX && !CONTROL.test(name) ? name : null;
}

/** Mirrors private.apsyntra_content_tree_valid: true when the tree may be saved. */
export function validContentTree(tree) {
  if (!Array.isArray(tree)) return false;
  const seen = new Set();
  let total = 0;
  const walk = (nodes, depth) => {
    for (const node of nodes) {
      if (!isObject(node) || ++total > CONTENT_MAX_NODES) return false;
      if (node.k === 'app') {
        if (!sameKeys(node, 'k,r') || typeof node.r !== 'string' || !APP_ROUTE.test(node.r)) return false;
      } else if (node.k === 'board') {
        if (!sameKeys(node, 'id,k') || typeof node.id !== 'string' || !UUID.test(node.id)) return false;
      } else if (node.k === 'folder') {
        if (!sameKeys(node, 'children,color,id,k,name') || typeof node.id !== 'string' || !UUID.test(node.id) ||
            typeof node.name !== 'string' || !node.name.trim() || node.name.trim().length > CONTENT_FOLDER_NAME_MAX ||
            CONTROL.test(node.name) ||
            !(node.color === null || (typeof node.color === 'string' && COLOR.test(node.color))) ||
            !Array.isArray(node.children) || depth > CONTENT_MAX_FOLDER_DEPTH) return false;
        if (!walk(node.children, depth + 1)) return false;
      } else return false;
      const key = nodeKey(node);
      if (seen.has(key)) return false;
      seen.add(key);
    }
    return true;
  };
  return walk(tree, 1) && JSON.stringify(tree).length <= 65536;
}

/** Validates the signed server answer of apsyntra_content_tree_read / _set / _place_board. */
export function parseContentTree(result, workspaceId) {
  if (!isObject(result) || result.contract !== CONTENT_TREE_CONTRACT || result.workspaceId !== workspaceId ||
      !Array.isArray(result.tree) || !validContentTree(result.tree)) return null;
  const revision = Number(result.revision);
  if (!Number.isSafeInteger(revision) || revision < 0) return null;
  return {workspaceId, tree: result.tree, revision, canEdit: result.canEdit === true};
}

/** Signed, same-scope background reconciliation without a new timer.
 * A presentation read is not an access grant: the Board catalog independently
 * resolves the tree. Transient failures cannot flatten a verified arrangement.
 * A pre-write read is discarded even when the returned revision is valid.
 */
export function createContentTreeRefresh({scope, model, apply, fetchTree, canApply = () => true, now = Date.now, intervalMs = 60000}) {
  let pending = null;
  let lastRead = null;
  let verifiedScope = null;
  let epoch = 0;
  let writes = 0;
  const sameScope = (a, b) => Boolean(a && b && a.actor === b.actor &&
    a.workspace === b.workspace && a.token === b.token);
  const invalidate = () => { epoch++; pending = null; lastRead = null; };
  const beginWrite = () => {
    writes++;
    invalidate();
    let finished = false;
    return () => { if (finished) return; finished = true; writes--; epoch++; lastRead = null; };
  };
  async function refresh(workspace, {force = false} = {}) {
    const signed = scope();
    if (!signed || signed.workspace !== workspace || writes) return false;
    if (sameScope(pending?.scope, signed)) return false;
    if (!force && sameScope(lastRead?.scope, signed) && now() - lastRead.at < intervalMs) return false;
    const request = {scope: signed, epoch};
    pending = request;
    lastRead = {scope: signed, at: now()};
    let next = null;
    let denied = false;
    try {
      next = parseContentTree(await fetchTree(workspace), workspace);
    } catch (error) {
      denied = [401, 403].includes(Number(error?.status)) || error?.code === '42501';
    }
    if (pending !== request || epoch !== request.epoch || !sameScope(scope(), signed)) {
      if (pending === request) pending = null;
      return false;
    }
    pending = null;
    if (!canApply() && !denied) {
      // A folder menu/drag may have started after the request was sent.
      // Do not replace its DOM or change its edit baseline under it.
      lastRead = null;
      return false;
    }
    const previous = model();
    if (!next) {
      if (!denied && sameScope(verifiedScope, signed) && previous?.workspaceId === workspace && !previous.unavailable) return false;
      next = {workspaceId: workspace, tree: [], revision: 0, canEdit: false, unavailable: true};
    }
    // Revision may legitimately reset to zero when an admin empties the tree.
    // Compare the complete current model rather than assuming a monotonic revision.
    verifiedScope = next.unavailable ? null : signed;
    if (JSON.stringify(previous) === JSON.stringify(next)) return false;
    apply(next);
    // A fresh revision of identical visible content is still authoritative,
    // but must not replace the existing sidebar nodes.
    const appearance = value => JSON.stringify([value?.tree, value?.canEdit, value?.unavailable === true]);
    return appearance(previous) !== appearance(next);
  }
  return {refresh, beginWrite, invalidate};
}

const cloneTree = (tree) => JSON.parse(JSON.stringify(tree || []));

/** Every node of the tree, depth first, with its parent folder id (null at the top level). */
export function flattenTree(tree) {
  const out = [];
  const walk = (nodes, parentId, depth) => {
    nodes.forEach((node, index) => {
      out.push({node, parentId, index, depth});
      if (node.k === 'folder') walk(node.children, node.id, depth + 1);
    });
  };
  walk(Array.isArray(tree) ? tree : [], null, 0);
  return out;
}

export function findFolder(tree, folderId) {
  return flattenTree(tree).find((entry) => entry.node.k === 'folder' && entry.node.id === folderId)?.node || null;
}

/**
 * Resolves the saved tree against what this person can open.
 * @param {Array} tree saved nodes
 * @param {{apps: Array<{route:string}>, boards: Array<{id:string}>}} available in default order
 * @param {{showEmptyFolders?: boolean}} options administrators see every folder
 * @returns {Array} view nodes: {kind:'app', route, item} | {kind:'board', id, item} |
 *   {kind:'folder', id, name, color, children}
 */
export function buildContentView(tree, available, {showEmptyFolders = false} = {}) {
  const apps = new Map((available?.apps || []).map((item) => [item.route, item]));
  const boards = new Map((available?.boards || []).map((item) => [String(item.id), item]));
  const placed = new Set();
  const resolve = (nodes) => {
    const out = [];
    for (const node of Array.isArray(nodes) ? nodes : []) {
      if (node?.k === 'app' && apps.has(node.r) && !placed.has('app:' + node.r)) {
        placed.add('app:' + node.r);
        out.push({kind: 'app', route: node.r, item: apps.get(node.r)});
      } else if (node?.k === 'board' && boards.has(node.id) && !placed.has('board:' + node.id)) {
        placed.add('board:' + node.id);
        out.push({kind: 'board', id: node.id, item: boards.get(node.id)});
      } else if (node?.k === 'folder') {
        const children = resolve(node.children);
        if (children.length || showEmptyFolders) {
          out.push({kind: 'folder', id: node.id, name: node.name, color: node.color, children});
        }
      }
    }
    return out;
  };
  const view = resolve(tree);
  for (const [route, item] of apps) if (!placed.has('app:' + route)) view.push({kind: 'app', route, item});
  for (const [id, item] of boards) if (!placed.has('board:' + id)) view.push({kind: 'board', id, item});
  return view;
}

/**
 * The tree an administrator edits: the saved tree plus every item that is not
 * filed yet, appended at the top level in default order, so a drag or "Move to"
 * keeps the positions the administrator sees. Unknown saved items are kept.
 */
export function materializeTree(tree, available) {
  const next = cloneTree(tree);
  const present = new Set(flattenTree(next).map((entry) => nodeKey(entry.node)));
  for (const app of available?.apps || []) {
    if (APP_ROUTE.test(app.route) && !present.has('app:' + app.route)) next.push({k: 'app', r: app.route});
  }
  for (const board of available?.boards || []) {
    const id = String(board.id);
    if (UUID.test(id) && !present.has('board:' + id)) next.push({k: 'board', id});
  }
  return next;
}

function detach(nodes, key) {
  for (let i = 0; i < nodes.length; i++) {
    if (nodeKey(nodes[i]) === key) return nodes.splice(i, 1)[0];
    if (nodes[i].k === 'folder') {
      const found = detach(nodes[i].children, key);
      if (found) return found;
    }
  }
  return null;
}

const childrenOf = (tree, folderId) => folderId ? findFolder(tree, folderId)?.children || null : tree;

function folderDepth(tree, folderId) {
  const entry = flattenTree(tree).find((item) => item.node.k === 'folder' && item.node.id === folderId);
  return entry ? entry.depth + 1 : 0;
}

function subtreeFolderDepth(node) {
  if (node.k !== 'folder') return 0;
  return 1 + Math.max(0, ...node.children.map(subtreeFolderDepth));
}

/** True when `folderId` is `key` itself or lies inside the folder `key`. */
function isInside(tree, key, folderId) {
  if (!folderId) return false;
  if (key === 'folder:' + folderId) return true;
  const entry = flattenTree(tree).find((item) => nodeKey(item.node) === key);
  if (!entry || entry.node.k !== 'folder') return false;
  return flattenTree(entry.node.children).some((item) => item.node.k === 'folder' && item.node.id === folderId);
}

/**
 * Moves the node `key` into folder `parentId` (null = top level) at `index`
 * (clamped; omitted = end). Returns a new tree, or null when the move is not
 * allowed (unknown node or folder, a folder into itself, or too deep).
 */
export function moveNode(tree, key, {parentId = null, index = Infinity} = {}) {
  if (isInside(tree, key, parentId)) return null;
  const next = cloneTree(tree);
  const original = flattenTree(next).find((entry) => nodeKey(entry.node) === key);
  if (!original) return null;
  if (parentId && !findFolder(next, parentId)) return null;
  if (original.node.k === 'folder' &&
      folderDepth(next, parentId) + subtreeFolderDepth(original.node) > CONTENT_MAX_FOLDER_DEPTH) return null;
  let target = Number.isFinite(index) ? Math.max(0, Math.trunc(index)) : Infinity;
  // Moving down within the same list: removing the node first shifts the slots.
  if (original.parentId === parentId && target > original.index) target -= 1;
  const node = detach(next, key);
  const list = childrenOf(next, parentId);
  list.splice(Math.min(target, list.length), 0, node);
  return next;
}

/** Adds a folder (at the end of `parentId`, or the top level). Returns {tree, id} or null. */
export function addFolder(tree, {parentId = null, name = 'New Folder', color = null, id} = {}) {
  const clean = cleanFolderName(name);
  if (!clean || !UUID.test(String(id || '')) || (color !== null && !COLOR.test(String(color)))) return null;
  if (folderDepth(tree, parentId) + 1 > CONTENT_MAX_FOLDER_DEPTH) return null;
  const next = cloneTree(tree);
  const list = childrenOf(next, parentId);
  if (!list) return null;
  list.push({k: 'folder', id, name: clean, color, children: []});
  return validContentTree(next) ? {tree: next, id} : null;
}

export function renameFolder(tree, folderId, name) {
  const clean = cleanFolderName(name);
  if (!clean) return null;
  const next = cloneTree(tree);
  const folder = findFolder(next, folderId);
  if (!folder) return null;
  folder.name = clean;
  return next;
}

export function recolorFolder(tree, folderId, color) {
  if (color !== null && !COLOR.test(String(color))) return null;
  const next = cloneTree(tree);
  const folder = findFolder(next, folderId);
  if (!folder) return null;
  folder.color = color;
  return next;
}

/** Deletes a folder; its contents move up into its place, so nothing is lost. */
export function deleteFolder(tree, folderId) {
  const next = cloneTree(tree);
  const entry = flattenTree(next).find((item) => item.node.k === 'folder' && item.node.id === folderId);
  if (!entry) return null;
  const list = childrenOf(next, entry.parentId);
  list.splice(entry.index, 1, ...entry.node.children);
  return next;
}

/** Sorts every level alphabetically by its visible label (folders keep their contents). */
export function sortTreeAlphabetically(tree, labelOf) {
  const collator = new Intl.Collator(undefined, {sensitivity: 'base', numeric: true});
  const label = (node) => node.k === 'folder' ? node.name : String(labelOf(node) || '');
  const sortList = (nodes) => {
    nodes.sort((a, b) => collator.compare(label(a), label(b)));
    for (const node of nodes) if (node.k === 'folder') sortList(node.children);
    return nodes;
  };
  return sortList(cloneTree(tree));
}

/** Folder targets for "Move to": every folder except the node itself and its descendants. */
export function moveTargets(tree, key) {
  return flattenTree(tree)
    .filter((entry) => entry.node.k === 'folder' && !isInside(tree, key, entry.node.id))
    .map((entry) => ({id: entry.node.id, name: entry.node.name, depth: entry.depth, color: entry.node.color}));
}

/** Which folders contain the node `key` (outermost first), to open them for the current page. */
export function ancestorsOf(tree, key) {
  const path = [];
  const walk = (nodes, trail) => {
    for (const node of nodes) {
      if (nodeKey(node) === key) {path.push(...trail);return true;}
      if (node.k === 'folder' && walk(node.children, [...trail, node.id])) return true;
    }
    return false;
  };
  walk(Array.isArray(tree) ? tree : [], []);
  return path;
}

// ---- per-person folder open/closed state (presentation only, this browser)
const COLLAPSE_KEY = 'aps.sidebar.contentFolders.v1';

export function readOpenFolders(scope, storage = globalThis.localStorage) {
  try {
    const all = JSON.parse(storage?.getItem(COLLAPSE_KEY) || '{}');
    const list = isObject(all) && Array.isArray(all[scope]) ? all[scope] : [];
    return new Set(list.filter((id) => typeof id === 'string' && UUID.test(id)).slice(0, 500));
  } catch {
    return new Set();
  }
}

export function writeOpenFolders(scope, open, storage = globalThis.localStorage) {
  try {
    const all = JSON.parse(storage?.getItem(COLLAPSE_KEY) || '{}');
    const next = isObject(all) ? all : {};
    next[scope] = [...open].filter((id) => UUID.test(id)).slice(0, 500);
    storage?.setItem(COLLAPSE_KEY, JSON.stringify(next));
  } catch {
    // Folder state is a convenience only.
  }
}
