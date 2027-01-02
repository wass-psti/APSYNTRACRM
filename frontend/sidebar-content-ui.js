/**
 * CP-SHELL-06 — sidebar "Content" section: rendering and interaction.
 * The signed host (app.js) supplies the model and persists changes; this module
 * never calls the server itself. Arranging (drag and drop, folders, Move to,
 * Sort) is offered only when the server says the person may edit; everyone can
 * open and fold folders, and start a new board inside a folder.
 */
import {lucideMarkup} from './lucide-icons.js?v=cp-crm-icon-01d-20261204';
import {showForegroundPopover} from './foreground-overlay.js?v=cp-crm-dropdown-02a2-20261205';
import {
  CONTENT_FOLDER_COLORS, ancestorsOf, moveTargets, readOpenFolders, writeOpenFolders
} from './sidebar-content-tree.js?v=cp-shell-06-20261227-new-folder-01-persist-02-monday-01';
import {confirmFolderDelete, showUndoToast} from './sidebar-content-feedback.js?v=cp-sidebar-monday-01';

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) =>
  ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const icon = (name, size = 16) => '<svg class="aps-content-icon lucide lucide-' + name + '" viewBox="0 0 24 24" width="' +
  size + '" height="' + size + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
  'stroke-linejoin="round" aria-hidden="true" focusable="false">' + lucideMarkup(name) + '</svg>';

const keyOf = (node) => node.kind === 'app' ? 'app:' + node.route : node.kind + ':' + node.id;

/** Data-attribute colour class: the CSP forbids inline style attributes. */
const colorIndex = (color) => {
  const index = CONTENT_FOLDER_COLORS.indexOf(String(color || '').toUpperCase());
  return index >= 0 ? String(index) : '';
};

/**
 * @param {object} options
 * @param {Array} options.view buildContentView() result
 * @param {boolean} options.canEdit the server says this person may arrange
 * @param {boolean} options.canCreateBoard this person may start a board
 * @param {Set<string>} options.openFolders folder ids this person left open
 * @param {string[]} options.forceOpen folder ids to open (they hold the current page)
 * @param {(route:string,item:object)=>string} options.renderApp existing app entry markup
 * @param {(id:string,item:object)=>string} options.renderBoard board link markup
 * @param {(href:string,label:string)=>string} [options.renderStar] favorite button markup
 */
export function renderContentSection({view, canEdit = false, canCreateBoard = false, openFolders = new Set(),
  forceOpen = [], renderApp, renderBoard, renderStar = null}) {
  const open = new Set([...openFolders, ...forceOpen]);
  const node = (entry, parentId, depth) => {
    const key = keyOf(entry);
    const attrs = ' data-content-key="' + esc(key) + '" data-content-kind="' + entry.kind +
      '" data-content-parent="' + esc(parentId || '') + '"' + (canEdit ? ' draggable="true"' : '');
    if (entry.kind === 'folder') {
      // An empty folder can show open (as a new folder does in the reference); it simply lists nothing.
      const expanded = open.has(entry.id);
      const menu = canEdit || canCreateBoard;
      const tone = colorIndex(entry.color);
      return '<li class="aps-content-node aps-content-folder"' + attrs + ' data-folder-id="' + esc(entry.id) + '"' +
        (tone ? ' data-content-tone="' + tone + '"' : '') + '>' +
        '<div class="aps-content-row">' +
          '<button type="button" class="aps-content-folder-toggle" data-content-action="toggle"' +
            ' aria-expanded="' + expanded + '" aria-controls="aps-content-folder-' + esc(entry.id) + '"' +
            ' title="' + esc(entry.name) + '">' +
            '<span class="aps-content-caret" aria-hidden="true">' + icon('chevron-right', 14) + '</span>' +
            '<span class="aps-content-folder-icon" aria-hidden="true">' + icon('folder', 18) + '</span>' +
            '<span class="aps-content-name" data-content-name>' + esc(entry.name) + '</span>' +
            '<span class="aps-content-count" aria-label="' + entry.children.length + ' items">' +
              entry.children.length + '</span>' +
          '</button>' +
          (menu ? '<button type="button" class="aps-content-more" data-content-action="menu"' +
            ' aria-haspopup="menu" aria-expanded="false" aria-label="Folder options for ' + esc(entry.name) + '"' +
            ' title="Folder options">' + icon('ellipsis', 16) + '</button>' : '') +
        '</div>' +
        '<ul class="aps-content-children" id="aps-content-folder-' + esc(entry.id) + '" role="group"' +
          ' aria-label="' + esc(entry.name) + '"' + (expanded ? '' : ' hidden') + '>' +
          entry.children.map((child) => node(child, entry.id, depth + 1)).join('') +
        '</ul></li>';
    }
    const markup = entry.kind === 'app' ? renderApp(entry.route, entry.item) : renderBoard(entry.id, entry.item);
    const label = entry.kind === 'app' ? entry.item?.label : entry.item?.name;
    return '<li class="aps-content-node aps-content-item"' + attrs + '>' + markup +
      (renderStar ? renderStar(entry.kind === 'app' ? entry.route : '#/boards/' + entry.id, label || 'item') : '') +
      (canEdit ? '<button type="button" class="aps-content-more" data-content-action="menu" aria-haspopup="menu"' +
        ' aria-expanded="false" aria-label="Options for ' + esc(label || 'item') + '" title="Options">' +
        icon('ellipsis', 16) + '</button>' : '') +
      '</li>';
  };
  const body = view.length ? view.map((entry) => node(entry, null, 0)).join('') :
    '<li class="aps-content-empty">No apps or boards yet</li>';
  const headActions =
    '<button type="button" class="aps-content-head-button" data-content-action="head-menu" aria-haspopup="menu"' +
      ' aria-expanded="false" aria-label="Content options" title="Content options">' + icon('ellipsis', 16) + '</button>' +
    (canEdit || canCreateBoard ? '<button type="button" class="aps-content-head-button" data-content-action="add-menu"' +
      ' aria-haspopup="menu" aria-expanded="false" aria-label="Add new" title="Add new">' + icon('plus', 16) + '</button>' : '');
  return '<section class="aps-content" data-content-tree data-content-editable="' + canEdit + '"' +
    ' aria-labelledby="aps-content-heading">' +
    '<div class="aps-content-head"><h2 class="aps-content-title" id="aps-content-heading">Content</h2>' +
      '<span class="aps-content-head-actions">' + headActions + '</span></div>' +
    '<nav class="nav-list aps-content-nav" aria-label="Content"><ul class="aps-content-tree">' + body + '</ul></nav>' +
    '<p class="aps-content-live" data-content-live role="status" aria-live="polite"></p>' +
    '</section>';
}

/** Folder ids to open so the current page's entry is visible. */
export function foldersForCurrent(tree, currentKey) {
  return currentKey ? ancestorsOf(tree, currentKey) : [];
}

// ------------------------------------------------------------------ menus
// Menus use the shared foreground popover (measured placement, no style
// attributes) and the shared dropdown manager (outside click, focus leaving and
// Escape close the innermost menu and return focus to its trigger).
let openMenus = [];
let menuReturnFocus = null;

function removeMenu(menu) {
  if (!menu || menu.closed) return;
  menu.closed = true;
  openMenus = openMenus.filter((entry) => entry !== menu);
  for (const child of openMenus.filter((entry) => entry.level > menu.level)) removeMenu(child);
  try { menu.cleanup?.(); } catch { /* already dismissed */ }
  menu.trigger?.setAttribute('aria-expanded', 'false');
  menu.element.remove();
}

function closeMenus({restore = false} = {}) {
  for (const menu of [...openMenus].reverse()) removeMenu(menu);
  if (restore && menuReturnFocus?.isConnected) menuReturnFocus.focus();
  menuReturnFocus = null;
}

function closeDeeper(level) {
  for (const menu of openMenus.filter((entry) => entry.level > level)) removeMenu(menu);
}

function menuItems(element) {
  return [...element.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')]
    .filter((item) => item.getAttribute('aria-disabled') !== 'true');
}

/**
 * items: {label, icon, run(), disabled, danger, submenu:[items] , colors:{current, run(color)}, separator}
 */
function openMenu(trigger, items, {level = 0, label = 'Options', side = 'right', focus = true} = {}) {
  if (level === 0) closeMenus();
  else closeDeeper(level - 1);
  if (level === 0) menuReturnFocus = trigger;
  const element = document.createElement('div');
  element.className = 'aps-content-menu';
  element.setAttribute('role', 'menu');
  element.setAttribute('aria-label', label);
  element.dataset.apsDarkSkip = '';
  element.dataset.contentMenuLevel = String(level);
  const handlers = [];
  element.innerHTML = items.map((item, index) => {
    if (item.separator) return '<div class="aps-content-menu-separator" role="separator"></div>';
    if (item.heading) return '<div class="aps-content-menu-heading" role="presentation">' + esc(item.heading) + '</div>';
    if (item.colors) {
      return '<div class="aps-content-palette" role="group" aria-label="Folder colour">' +
        CONTENT_FOLDER_COLORS.map((color, i) => '<button type="button" role="menuitemradio" class="aps-content-swatch"' +
          ' data-content-swatch="' + i + '" data-content-color="' + color + '" aria-checked="' +
          (String(item.colors.current || '').toUpperCase() === color) + '" aria-label="Colour ' + (i + 1) + '"></button>').join('') +
        '<button type="button" role="menuitemradio" class="aps-content-swatch-default" data-content-color=""' +
          ' aria-checked="' + !item.colors.current + '">' + icon('pencil', 14) + '<span>Default</span></button></div>';
    }
    handlers[index] = item;
    return '<button type="button" role="menuitem" class="aps-content-menu-item' + (item.danger ? ' is-danger' : '') + '"' +
      ' data-content-menu-index="' + index + '"' + (item.disabled ? ' aria-disabled="true"' : '') +
      (item.submenu ? ' aria-haspopup="menu" aria-expanded="false"' : '') +
      (item.hint ? ' title="' + esc(item.hint) + '"' : '') + '>' +
      (item.icon ? icon(item.icon, 16) : '<span class="aps-content-menu-pad"></span>') +
      '<span class="aps-content-menu-label">' + esc(item.label) + '</span>' +
      (item.submenu ? '<span class="aps-content-menu-sub">' + icon('chevron-right', 14) + '</span>' : '') +
      '</button>';
  }).join('');
  for (const [index, item] of handlers.entries()) {
    if (!item?.depth) continue;
    element.querySelector('[data-content-menu-index="' + index + '"]')?.setAttribute('data-content-depth', String(Math.min(item.depth, 5)));
  }
  // Inside #app: the shared measured placement only positions surfaces there.
  (document.getElementById('app') || document.body).append(element);
  const menu = {element, trigger, items, level, closed: false, cleanup: null};
  openMenus.push(menu);
  trigger.setAttribute('aria-expanded', 'true');
  menu.cleanup = showForegroundPopover(element, trigger, {
    kind: 'menu', groupSide: side === 'right', maxHeight: 460, onDismiss: () => removeMenu(menu),
    // The surface stays hidden until measured; focus can only move in once it is shown.
    onPlaced: () => {if (focus && !menu.closed && !element.contains(document.activeElement)) menuItems(element)[0]?.focus();}
  });
  if (!menu.cleanup) {
    // No top-layer support: show the menu in flow, right after its trigger.
    element.classList.add('aps-content-menu-inline');
    trigger.after(element);
  }
  const activate = (button) => {
    if (button.dataset.contentColor !== undefined) {
      const colorItem = items.find((item) => item.colors);
      closeMenus({restore: true});
      colorItem.colors.run(button.dataset.contentColor || null);
      return;
    }
    const item = handlers[Number(button.dataset.contentMenuIndex)];
    if (!item || item.disabled) return;
    if (item.submenu) {
      const sub = openMenu(button, item.submenu, {level: level + 1, label: item.label, side: 'right'});
      menuItems(sub)[0]?.focus();
      return;
    }
    closeMenus({restore: !item.keepFocus});
    item.run?.();
  };
  element.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button && element.contains(button)) activate(button);
  });
  element.addEventListener('pointerover', (event) => {
    const button = event.target.closest('[role="menuitem"]');
    if (!button) return;
    const item = handlers[Number(button.dataset.contentMenuIndex)];
    if (item?.submenu && !item.disabled) {
      const child = openMenus.find((entry) => entry.level === level + 1);
      if (child?.trigger !== button) openMenu(button, item.submenu, {level: level + 1, label: item.label, side: 'right', focus: false});
    } else closeDeeper(level);
  });
  element.addEventListener('keydown', (event) => {
    const list = menuItems(element);
    const index = list.indexOf(document.activeElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      list[(index + step + list.length) % list.length]?.focus();
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      (event.key === 'Home' ? list[0] : list.at(-1))?.focus();
    } else if (event.key === 'ArrowRight' && document.activeElement?.getAttribute('aria-haspopup') === 'menu') {
      event.preventDefault();
      activate(document.activeElement);
    } else if (event.key === 'ArrowLeft' && level > 0) {
      event.preventDefault();
      removeMenu(menu);
      trigger.focus();
    } else if (event.key === 'Tab') {
      closeMenus();
    }
  });
  return element;
}

// ------------------------------------------------------------------ controller
/**
 * @param {HTMLElement} host the #app root
 * @param {object} api
 * @param {() => ({tree:Array, canEdit:boolean, canCreateBoard:boolean, scope:string}|null)} api.model
 *   tree = the editable tree (saved tree plus unfiled items, materializeTree())
 * @param {(node:object) => string} api.labelOf label of an app/board tree node
 * @param {(next:Array, message:string) => Promise<boolean>} api.commit save a new tree (admins)
 * @param {(folderId:string|null) => void} api.createBoard start a new board (lands in folderId)
 * @param {object} api.ops tree operations from sidebar-content-tree.js
 * @param {() => string} api.newId
 */
export function mountContentTree(host, api) {
  if (!host) return () => {};
  const controller = new AbortController();
  const {signal} = controller;
  let drag = null;

  const sectionOf = (element) => element?.closest?.('.aps-content');
  const nodeOf = (element) => element?.closest?.('.aps-content-node');
  const announce = (section, text) => {
    const live = section?.querySelector('[data-content-live]');
    if (live) live.textContent = text;
  };
  // `redo` re-applies the same change to a newer tree, so a change still lands when another
  // administrator saved the sidebar a moment earlier (a revision conflict).
  // `undo` (a toast label such as "Asset moved") offers Undo for a few seconds, as in the reference;
  // `flash` is the key of an item to highlight briefly once it has moved.
  const save = async (next, message, redo = null, {undo = '', flash = ''} = {}) => {
    // A change made on an out-of-date tree is retried by `commit` against the current one.
    if (!next && typeof redo !== 'function') return false;
    const focusKey = document.activeElement?.closest?.('.aps-content-node')?.dataset.contentKey;
    const modelBefore = api.model();
    const before = modelBefore?.tree || null;
    const ok = await api.commit(next, message, redo);
    if (ok) announce(host.querySelector('.aps-content'), message);
    if (ok && flash) flashNode(flash);
    const saved = api.model();
    if (ok && undo && before && saved?.scope === modelBefore?.scope && JSON.stringify(saved?.tree) === JSON.stringify(next)) {
      const savedTree = JSON.stringify(saved.tree);
      showUndoToast(undo, async () => {
        const current = api.model();
        if (current?.scope !== saved.scope || JSON.stringify(current?.tree) !== savedTree) {
          announce(host.querySelector('.aps-content'), 'Content changed; undo is no longer available.');
          return;
        }
        // The host uses the current signed revision for the undo write.
        if (await api.commit(before, 'Undone')) {
          announce(host.querySelector('.aps-content'), 'Undone');
          if (flash) flashNode(flash);
        }
      });
    }
    // The sidebar re-renders after a save; keep keyboard focus on the item that moved.
    if (focusKey && !document.activeElement?.closest?.('.aps-content, .aps-content-menu, .modal-backdrop')) {
      const node = host.querySelector('.aps-content-node[data-content-key="' + CSS.escape(focusKey) + '"]');
      for (const folder of ancestorsOf(api.model()?.tree || [], focusKey)) {
        const folderNode = host.querySelector('.aps-content-folder[data-folder-id="' + CSS.escape(folder) + '"]');
        if (folderNode) setFolderOpen(folderNode, true);
      }
      node?.querySelector('.aps-content-more, .aps-content-folder-toggle, a[href]')?.focus({preventScroll: false});
    }
    return ok;
  };

  function flashNode(key) {
    const node = host.querySelector('.aps-content-node[data-content-key="' + CSS.escape(key) + '"]');
    if (!node) return;
    node.classList.remove('is-just-moved');
    void node.offsetWidth;
    node.classList.add('is-just-moved');
    setTimeout(() => node.classList.remove('is-just-moved'), 1300);
  }

  function setFolderOpen(folderNode, open, persist = true) {
    const toggle = folderNode.querySelector(':scope > .aps-content-row > .aps-content-folder-toggle');
    const list = folderNode.querySelector(':scope > .aps-content-children');
    if (!toggle || !list) return;
    toggle.setAttribute('aria-expanded', String(open));
    // Slide open only when the person opens a closed folder, never when the
    // sidebar is redrawn, so navigation leaves open folders perfectly still.
    if (open && list.hidden) {
      list.classList.add('is-opening');
      const done = () => list.classList.remove('is-opening');
      list.addEventListener('animationend', done, {once: true});
      setTimeout(done, 400);
    }
    list.hidden = !open;
    if (!persist) return;
    const model = api.model();
    if (!model) return;
    const set = readOpenFolders(model.scope);
    if (open) set.add(folderNode.dataset.folderId); else set.delete(folderNode.dataset.folderId);
    writeOpenFolders(model.scope, set);
  }

  function collapseAll(section) {
    const model = api.model();
    for (const folder of section.querySelectorAll('.aps-content-folder')) setFolderOpen(folder, false, false);
    if (model) writeOpenFolders(model.scope, new Set());
    announce(section, 'All folders collapsed');
  }

  function startRename(folderId) {
    const folder = host.querySelector('.aps-content-folder[data-folder-id="' + CSS.escape(folderId) + '"]');
    const name = folder?.querySelector('[data-content-name]');
    if (!name) return;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'aps-content-rename';
    input.maxLength = 60;
    input.value = name.textContent;
    input.setAttribute('aria-label', 'Folder name');
    input.spellcheck = false;
    // Edited in place inside the row, as in the reference: no field chrome from the shared form enhancer.
    input.setAttribute('data-aps-input-native', '');
    const fit = () => {input.size = Math.max(4, Math.min(60, input.value.length + 1));};
    fit();
    input.addEventListener('input', fit);
    const row = folder.querySelector(':scope > .aps-content-row');
    row.classList.add('is-renaming');
    row.append(input);
    row.scrollIntoView?.({block: 'nearest'});
    input.focus();
    input.select();
    let done = false;
    const finish = async (commit) => {
      if (done) return;
      done = true;
      const value = input.value;
      input.remove();
      row.classList.remove('is-renaming');
      if (!commit || !value.trim() || value.trim() === name.textContent) {
        folder.querySelector('.aps-content-folder-toggle')?.focus();
        return;
      }
      const model = api.model();
      if (model) await save(api.ops.renameFolder(model.tree, folderId, value), 'Folder renamed',
        (tree) => api.ops.renameFolder(tree, folderId, value));
      host.querySelector('.aps-content-folder[data-folder-id="' + CSS.escape(folderId) + '"] .aps-content-folder-toggle')?.focus();
    };
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {event.preventDefault();finish(true);}
      if (event.key === 'Escape') {event.preventDefault();finish(false);}
    });
    input.addEventListener('blur', () => finish(true));
  }

  async function newFolder(parentId) {
    const model = api.model();
    if (!model?.canEdit) return;
    const created = api.ops.addFolder(model.tree, {parentId, name: 'New Folder', id: api.newId()});
    if (!created) {announce(host.querySelector('.aps-content'), 'Folders can be nested up to 5 levels.');return;}
    // The parent opens to show it, and the new (empty) folder shows open, as in the reference.
    const set = readOpenFolders(model.scope);
    if (parentId) set.add(parentId);
    set.add(created.id);
    writeOpenFolders(model.scope, set);
    const folderSpec = {parentId, name: 'New Folder', id: created.id};
    if (await save(created.tree, 'Folder created', (tree) => api.ops.addFolder(tree, folderSpec)?.tree || null)) startRename(created.id);
  }

  const position = (tree, key) => api.ops.flattenTree(tree).find((entry) =>
    api.ops.nodeKey(entry.node) === key) || null;

  function moveSubmenu(model, key) {
    const parentOf = position(model.tree, key)?.parentId ?? null;
    const targets = api.ops.moveTargets(model.tree, key);
    return [
      {label: 'Top level of Content', icon: 'layout-dashboard', disabled: parentOf === null,
        run: () => save(api.ops.moveNode(api.model()?.tree || [], key, {parentId: null}), 'Moved to the top level',
          (tree) => api.ops.moveNode(tree, key, {parentId: null}), {undo: 'Asset moved', flash: key})},
      ...(targets.length ? [{separator: true}] : []),
      ...targets.map((target) => ({label: target.name, icon: 'folder', depth: target.depth,
        disabled: target.id === parentOf,
        run: () => save(api.ops.moveNode(api.model()?.tree || [], key, {parentId: target.id}), 'Moved to ' + target.name,
          (tree) => api.ops.moveNode(tree, key, {parentId: target.id}), {undo: 'Asset moved', flash: key})}))
    ];
  }

  function folderMenu(trigger, folderNode) {
    const model = api.model();
    if (!model) return;
    const folderId = folderNode.dataset.folderId;
    const key = folderNode.dataset.contentKey;
    const folder = api.ops.findFolder(model.tree, folderId);
    const items = [];
    if (model.canEdit && folder) {
      items.push(
        {label: 'Rename', icon: 'pencil', keepFocus: true, run: () => startRename(folderId)},
        {label: 'Change color', icon: 'palette', submenu: [{colors: {current: folder.color,
          run: (color) => save(api.ops.recolorFolder(api.model()?.tree || [], folderId, color), 'Folder colour changed',
            (tree) => api.ops.recolorFolder(tree, folderId, color))}}]},
        {separator: true},
        {label: 'Move to', icon: 'folder-input', submenu: moveSubmenu(model, key)},
        {label: 'Create in folder', icon: 'folder-plus', submenu: [
          ...(model.canCreateBoard ? [{label: 'Board', icon: 'layout-dashboard', run: () => api.createBoard(folderId)}] : []),
          {label: 'Folder', icon: 'folder', keepFocus: true, run: () => newFolder(folderId)}
        ]},
        {separator: true},
        {label: 'Collapse all folders', icon: 'chevrons-down-up', run: () => collapseAll(sectionOf(folderNode))},
        {label: 'Delete', icon: 'trash-2', run: async () => {
          if (!await confirmFolderDelete(folder.name)) return;
          await save(api.ops.deleteFolder(api.model()?.tree || model.tree, folderId), 'Folder deleted; its contents moved up',
            (tree) => api.ops.deleteFolder(tree, folderId), {undo: 'Folder deleted'});
        }}
      );
    } else if (model.canCreateBoard) {
      items.push({label: 'New board in this folder', icon: 'plus', run: () => api.createBoard(folderId)},
        {label: 'Collapse all folders', icon: 'chevrons-down-up', run: () => collapseAll(sectionOf(folderNode))});
    }
    if (items.length) menuItems(openMenu(trigger, items, {label: 'Folder options'}))[0]?.focus();
  }

  function itemMenu(trigger, itemNode) {
    const model = api.model();
    if (!model?.canEdit) return;
    const key = itemNode.dataset.contentKey;
    const link = itemNode.querySelector('a[href]');
    const items = [
      ...(link ? [{label: 'Open', icon: 'chevron-right', run: () => link.click()}] : []),
      {label: 'Move to', icon: 'folder-input', submenu: moveSubmenu(model, key)}
    ];
    menuItems(openMenu(trigger, items, {label: 'Options'}))[0]?.focus();
  }

  function headMenu(trigger) {
    const model = api.model();
    const section = sectionOf(trigger);
    const items = [{label: 'Collapse all folders', icon: 'chevrons-down-up', run: () => collapseAll(section)}];
    if (model?.canEdit) {
      items.push({label: 'Sort by alphabetical order', icon: 'arrow-down-a-z',
        run: () => save(api.ops.sortTreeAlphabetically(api.model()?.tree || [], api.labelOf), 'Content sorted alphabetically',
          (tree) => api.ops.sortTreeAlphabetically(tree, api.labelOf), {undo: 'Content sorted'})});
    }
    menuItems(openMenu(trigger, items, {label: 'Content options', side: 'below'}))[0]?.focus();
  }

  function addMenu(trigger) {
    const model = api.model();
    if (!model) return;
    const items = [{heading: 'Add new'}];
    if (model.canCreateBoard) {
      items.push({label: 'Board', icon: 'layout-dashboard', run: () => api.createBoard(null)});
      if (api.importSpreadsheet) items.push({label:'More',icon:'chevron-right',submenu:[
        {label:'Import data',icon:'file',submenu:[
          {label:'Excel / CSV',icon:'file',run:()=>api.importSpreadsheet(null)}
        ]}
      ]});
    }
    if (model.canEdit) items.push({label: 'Folder', icon: 'folder', keepFocus: true, run: () => newFolder(null)});
    menuItems(openMenu(trigger, items, {label: 'Add new', side: 'below'}))[0]?.focus();
  }

  host.addEventListener('click', (event) => {
    // The Manage workspace row is a link to its page; only a button form opens the menu.
    const manage = event.target.closest?.('button[data-manage-workspace]');
    if (manage) {
      event.preventDefault();
      if (manage.getAttribute('aria-expanded') === 'true') {closeMenus({restore: true});return;}
      const items = (api.manageItems?.() || []).map((item) => item.separator ? item :
        {label: item.label, icon: item.icon, run: () => {if (location.hash !== item.href) location.hash = item.href;}});
      menuItems(openMenu(manage, items, {label: 'Manage workspace', side: 'below'}))[0]?.focus();
      return;
    }
    const button = event.target.closest?.('[data-content-action]');
    if (!button || !sectionOf(button)) return;
    const action = button.dataset.contentAction;
    if (button.getAttribute('aria-expanded') === 'true' && action !== 'toggle') {closeMenus({restore: true});return;}
    event.preventDefault();
    const node = nodeOf(button);
    if (action === 'toggle' && button.closest('.shell.sidebar-user-collapsed')) {
      // Collapsed rail: open the sidebar with this folder expanded.
      setFolderOpen(node, true);
      host.dispatchEvent(new CustomEvent('aps:sidebar-expand'));
    } else if (action === 'toggle') setFolderOpen(node, button.getAttribute('aria-expanded') !== 'true');
    else if (action === 'menu' && node?.classList.contains('aps-content-folder')) folderMenu(button, node);
    else if (action === 'menu') itemMenu(button, node);
    else if (action === 'head-menu') headMenu(button);
    else if (action === 'add-menu') addMenu(button);
  }, {signal});

  // Arrow keys on a folder row: Right opens, Left closes (or moves to the parent folder).
  host.addEventListener('keydown', (event) => {
    const toggle = event.target.closest?.('.aps-content-folder-toggle');
    if (!toggle || event.altKey || event.ctrlKey || event.metaKey) return;
    const folder = nodeOf(toggle);
    const expanded = toggle.getAttribute('aria-expanded') === 'true';
    if (event.key === 'ArrowRight' && !expanded) {event.preventDefault();setFolderOpen(folder, true);}
    else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (expanded) setFolderOpen(folder, false);
      else nodeOf(folder.parentElement)?.querySelector('.aps-content-folder-toggle')?.focus();
    }
  }, {signal});

  window.addEventListener('hashchange', () => closeMenus(), {signal});

  // ---- drag and drop (administrators only). Keyboard and touch use "Move to".
  const clearDrop = () => host.querySelectorAll('[data-content-drop]').forEach((el) => el.removeAttribute('data-content-drop'));
  host.addEventListener('dragstart', (event) => {
    const node = event.target.closest?.('.aps-content-node[draggable="true"]');
    if (!node || !api.model()?.canEdit || event.target.closest('.aps-content-rename')) return;
    drag = {key: node.dataset.contentKey, node};
    node.classList.add('is-dragging');
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', node.querySelector('.nav-label, [data-content-name]')?.textContent || '');
    closeMenus();
  }, {signal});
  host.addEventListener('dragover', (event) => {
    if (!drag) return;
    const target = event.target.closest?.('.aps-content-node');
    if (!target || target === drag.node || drag.node.contains(target)) {clearDrop();return;}
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    const row = target.querySelector(':scope > .aps-content-row, :scope > a, :scope > .aps-sidebar-app-group') || target;
    const rect = row.getBoundingClientRect();
    const y = event.clientY - rect.top;
    const folder = target.classList.contains('aps-content-folder');
    const zone = folder && y > rect.height * 0.28 && y < rect.height * 0.72 ? 'inside' :
      y < rect.height / 2 ? 'before' : 'after';
    if (target.dataset.contentDrop !== zone) {clearDrop();target.dataset.contentDrop = zone;}
  }, {signal});
  host.addEventListener('dragleave', (event) => {
    if (drag && !sectionOf(event.relatedTarget)) clearDrop();
  }, {signal});
  host.addEventListener('drop', async (event) => {
    if (!drag) return;
    const target = host.querySelector('[data-content-drop]');
    const zone = target?.dataset.contentDrop;
    clearDrop();
    event.preventDefault();
    const key = drag.key;
    drag.node.classList.remove('is-dragging');
    drag = null;
    const model = api.model();
    if (!target || !model?.canEdit) return;
    let destination;
    if (zone === 'inside') destination = {parentId: target.dataset.folderId, index: Infinity};
    else {
      const parentId = target.dataset.contentParent || null;
      const index = position(model.tree, target.dataset.contentKey)?.index ?? 0;
      destination = {parentId, index: zone === 'after' ? index + 1 : index};
    }
    const next = api.ops.moveNode(model.tree, key, destination);
    if (!next) {announce(sectionOf(target), 'That move is not possible. Folders can be nested up to 5 levels.');return;}
    if (zone === 'inside') {
      const set = readOpenFolders(model.scope);
      set.add(target.dataset.folderId);
      writeOpenFolders(model.scope, set);
    }
    await save(next, 'Moved', (tree) => api.ops.moveNode(tree, key, destination), {undo: 'Asset moved', flash: key});
  }, {signal});
  host.addEventListener('dragend', () => {
    if (drag) drag.node.classList.remove('is-dragging');
    drag = null;
    clearDrop();
  }, {signal});

  return () => {
    closeMenus();
    controller.abort();
  };
}

/** Sidebar search: show folders that hold a match (opened), hide the rest. */
export function filterContentTree(sidebar, term, matches = () => false) {
  const section = sidebar?.querySelector('.aps-content');
  if (!section) return 0;
  const words = String(term || '').trim();
  let visible = 0;
  const walk = (list) => {
    let any = false;
    for (const node of list.querySelectorAll(':scope > .aps-content-node')) {
      if (node.classList.contains('aps-content-folder')) {
        const children = node.querySelector(':scope > .aps-content-children');
        const own = Boolean(words) && matches(node.querySelector('[data-content-name]')?.textContent || '', words);
        const inner = walk(children);
        const show = !words || inner || own;
        node.classList.toggle('aps-search-hidden', !show);
        if (words) {
          children.hidden = !(inner || own);
          if (own && !inner) children.querySelectorAll('.aps-search-hidden').forEach((el) => el.classList.remove('aps-search-hidden'));
        } else {
          children.hidden = node.querySelector(':scope > .aps-content-row > .aps-content-folder-toggle')
            ?.getAttribute('aria-expanded') !== 'true';
        }
        if (show) any = true;
      } else if (node.classList.contains('aps-content-item')) {
        const hidden = Boolean(node.querySelector(':scope > a.aps-search-hidden, :scope > .aps-sidebar-app-group.aps-search-hidden'));
        node.classList.toggle('aps-search-hidden', Boolean(words) && hidden);
        if (!words || !hidden) {any = true;visible++;}
      }
    }
    return any;
  };
  walk(section.querySelector('.aps-content-tree'));
  return visible;
}

/**
 * The same accessible menu, for other surfaces (the Manage workspace page's ⋯).
 * items: {label, icon, href} | {separator: true}
 */
export function openContentMenu(trigger, items, {label = 'Options', side = 'below'} = {}) {
  if (trigger.getAttribute('aria-expanded') === 'true') {closeMenus({restore: true});return null;}
  return openMenu(trigger, items.map((item) => item.separator ? item :
    {label: item.label, icon: item.icon, run: item.run || (() => {if (location.hash !== item.href) location.hash = item.href;})}),
  {label, side});
}
