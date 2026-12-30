/**
 * APSYNTRA CRM shell navigation tools (CP-SHELL-01).
 * - Sidebar search across applications and boards.
 * - Workspace-wide application order, shared by every member and changed only by
 *   workspace administrators (server: apsyntra_app_order_read / _set).
 * - Account menu on the top-right avatar (profile, theme, log out).
 * Presentation only: routes, permissions and the signed host are unchanged.
 */
import {sidebarIcon} from './sidebar-visuals.js?v=cp-chatroom-01a-20261207';
import {showForegroundPopover} from './foreground-overlay.js?v=cp-crm-dropdown-02a2-20261205';
import {registerDropdownTrigger,registerOpenDropdown} from './dropdown-manager.js?v=cp-crm-dropdown-02a2-20261205';
import {filterContentTree} from './sidebar-content-ui.js?v=cp-shell-06-20261227-new-folder-01-x-sidebar-monday-01';

const svg = (path, size = 16) => '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
const ICONS = {
  user: sidebarIcon('user'),
  team: sidebarIcon('users'),
  workspace: sidebarIcon('building-2'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>'),
  moon: svg('<path d="M20.5 14.4A8.5 8.5 0 0 1 9.6 3.5 8.5 8.5 0 1 0 20.5 14.4z"/>'),
  logout: sidebarIcon('logout')
};
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const fold = (value) => String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase().trim();

/** True when every word of the query appears in the label (accent and case insensitive). */
export function matchesQuery(label, query) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = fold(label);
  return words.every((word) => text.includes(word));
}
/** Saved keys first (in saved order, if still present), then any new apps in default order. */
export function orderApplications(defaultKeys, savedKeys) {
  const present = new Set(defaultKeys);
  const seen = new Set();
  const out = [];
  for (const key of Array.isArray(savedKeys) ? savedKeys : []) {
    if (present.has(key) && !seen.has(key)) {out.push(key);seen.add(key);}
  }
  for (const key of defaultKeys) if (!seen.has(key)) {out.push(key);seen.add(key);}
  return out;
}
const APP_ROUTE = /^#\/[a-z0-9][a-z0-9/_-]{0,79}$/;
/** Validates the signed server response of apsyntra_app_order_read/_set. */
export function parseAppOrder(result, workspaceId) {
  if (!result || typeof result !== 'object' || result.contract !== 'apsyntra-app-order-v1' ||
      result.workspaceId !== workspaceId || !Array.isArray(result.order)) return null;
  const order = [...new Set(result.order.filter((route) => typeof route === 'string' && APP_ROUTE.test(route)))].slice(0, 200);
  return {workspaceId, order, canEdit: result.canEdit === true};
}

// ---------------------------------------------------------------- sidebar
const CONTENT_LINKS = '.aps-content .aps-content-item > a.nav-link, ' +
  '.aps-content .aps-content-item > .aps-sidebar-app-group > .aps-sidebar-app-row > a.nav-link';
const appLinks = (sidebar) => [...sidebar.querySelectorAll('nav[aria-label="Primary"] a.nav-link[data-global-search-application="true"]')];
const keyOf = (link) => link.getAttribute('href') || '';
const labelOf = (link) => link.querySelector('.nav-label')?.textContent || link.getAttribute('aria-label') || link.textContent || '';
const appGroup = (link) => link?.closest('.aps-sidebar-app-group') || null;
const reorderNode = (link) => appGroup(link) || link;
const attached = (link) => {
  const next = link.nextElementSibling;
  return next && next.matches('.tt-navigation') ? next : null;
};

// Keep collapsed labels outside the scrolling rail. Browsers without anchored
// popovers retain the native title. The accessible name stays on the link.
function mountRailLabels(host, signal) {
  if (!CSS.supports('position-area', 'right') || !HTMLElement.prototype.showPopover) return () => {};
  const tip = document.createElement('div');
  tip.className = 'aps-rail-tooltip';
  tip.popover = 'manual';
  tip.setAttribute('aria-hidden', 'true');
  let source = null;
  function dismiss() {
    if (!source) return;
    source.title = tip.textContent;
    tip.remove();
    source = null;
  }
  function show(event) {
    if (event.pointerType === 'touch') return;
    const link = event.target.closest?.('.aps-sidebar a.nav-link');
    if (!link || link === source || !link.title) return;
    const shell = link.closest('.shell');
    const collapsed = matchMedia('(max-width: 810px)').matches
      ? !shell?.classList.contains('sidebar-mobile-open')
      : shell?.classList.contains('sidebar-user-collapsed');
    if (!collapsed) return;
    dismiss();
    source = link;
    tip.textContent = link.title;
    document.body.append(tip);
    tip.showPopover({source: link});
    // Some older popover implementations ignore the source option.
    if (tip.getBoundingClientRect().left < link.getBoundingClientRect().right) dismiss();
    else link.removeAttribute('title');
  }
  function leave(event) {
    if (source?.contains(event.target) && !source.contains(event.relatedTarget)) dismiss();
  }
  host.addEventListener('pointerover', show, {signal});
  host.addEventListener('focusin', show, {signal});
  host.addEventListener('pointerout', leave, {signal});
  host.addEventListener('focusout', leave, {signal});
  host.addEventListener('pointerdown', dismiss, {signal});
  host.addEventListener('scroll', dismiss, {capture: true, signal});
  window.addEventListener('resize', dismiss, {signal});
  document.addEventListener('keydown', (event) => {if (event.key === 'Escape') dismiss();}, {signal});
  signal.addEventListener('abort', dismiss);
  return () => {if (source && !source.isConnected) dismiss();};
}

function navigateSections(event) {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const item = event.target.closest?.('[data-sidebar-app-toggle], a[data-sidebar-child]');
  const group = appGroup(item);
  if (!group) return;
  const toggle = group.querySelector('[data-sidebar-app-toggle]');
  if (!toggle) return;
  const open = toggle.getAttribute('aria-expanded') === 'true';
  if (event.key === 'ArrowLeft' || event.key === 'Escape') {
    if (!open || toggle.disabled) return;
    event.preventDefault();
    event.stopPropagation();
    toggle.focus();
    toggle.click();
    return;
  }
  if (!['ArrowDown', 'ArrowUp', 'ArrowRight'].includes(event.key)) return;
  if (!open) {
    if (event.key !== 'ArrowRight') return;
    event.preventDefault();
    toggle.click();
    return;
  }
  if (item !== toggle && event.key === 'ArrowRight') return;
  const items = [...group.querySelectorAll('a[data-sidebar-child]')].filter((link) => !link.closest('[hidden]'));
  if (!toggle.disabled) items.unshift(toggle);
  const next = items[items.indexOf(item) + (event.key === 'ArrowUp' ? -1 : 1)];
  if (next) {
    event.preventDefault();
    next.focus();
  }
}

export function mountSidebarTools(host) {
  if (!host) return () => {};
  let keyword = '';
  // CP-WS-MGMT-01: Monday's sidebar search opens from the Workspace header icon.
  let searchOpen = false;
  const foldedScopes = new Set();
  function updateDisclosure(sidebar) {
    const title = sidebar.querySelector('[data-app-heading]');
    if (!title) return;
    let button = title.querySelector('button');
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.dataset.appDisclosure = '';
      button.innerHTML = 'Applications<span class="rail-total"></span>' + sidebarIcon('chevron');
      title.replaceChildren(button);
    }
    const count = button.querySelector('.rail-total');
    const total = String(appLinks(sidebar).length);
    if (count.textContent !== total) count.textContent = total;
    const folded = !keyword.trim() && foldedScopes.has(sidebar.dataset.appOrderScope);
    sidebar.toggleAttribute('data-apps-folded', folded);
    button.setAttribute('aria-expanded', String(!folded));
    button.disabled = Boolean(keyword.trim());
  }
  let lastSidebar = null;
  let defaultKeys = [];
  let applying = false;
  let openOverride = null;
  const controller = new AbortController();
  const {signal} = controller;
  const checkLabel = mountRailLabels(host, signal);
  host.addEventListener('click', event => {
    const button = event.target.closest?.('[data-app-disclosure]');
    if (!button || button.disabled) return;
    const sidebar = button.closest('.aps-sidebar');
    const key = sidebar.dataset.appOrderScope;
    if (foldedScopes.has(key)) foldedScopes.delete(key);
    else foldedScopes.add(key);
    filter(sidebar);
  }, {signal});
  host.addEventListener('keydown', navigateSections, {signal});

  // The workspace order arrives from the signed host on the sidebar element.
  const sharedOrder = (sidebar) => {
    try {const value = JSON.parse(sidebar.dataset.appOrder || '[]');return Array.isArray(value) ? value : [];}
    catch {return [];}
  };
  const editable = (sidebar) => sidebar?.dataset.appOrderEditable === 'true';
  const heading = (sidebar) => {
    const first = appLinks(sidebar)[0];
    let node = reorderNode(first)?.previousElementSibling;
    while (node && !node.matches('.side-section')) node = node.previousElementSibling;
    return node || null;
  };

  function applyOrder(sidebar, override) {
    const links = appLinks(sidebar);
    if (links.length < 2) return;
    const wanted = orderApplications(links.map(keyOf), override || sharedOrder(sidebar));
    if (wanted.join('\n') === links.map(keyOf).join('\n')) return;
    const byKey = new Map(links.map((link) => [keyOf(link), link]));
    // Re-insert in place after the section heading, keeping each app's sub-menu attached.
    let anchor = heading(sidebar) || reorderNode(links[0]).previousElementSibling;
    const parent = reorderNode(links[0]).parentElement;
    applying = true;
    for (const key of wanted) {
      const link = byKey.get(key);
      const node = reorderNode(link);
      const sub = attached(link);
      if (anchor) anchor.after(node); else parent.prepend(node);
      anchor = node;
      if (sub) {link.after(sub);anchor = sub;}
    }
    applying = false;
  }

  function sidebarIsCompact(sidebar) {
    const shell=sidebar.closest('.shell');
    return matchMedia('(max-width:810px)').matches ? !shell?.classList.contains('sidebar-mobile-open') :
      shell?.classList.contains('sidebar-user-collapsed');
  }

  function currentGroupKey(sidebar) {
    return sidebar.querySelector('.aps-sidebar-app-group.is-current-app')?.dataset.sidebarAppGroup || '';
  }

  function filterGroup(sidebar, group, link, term) {
    const label = labelOf(link);
    const ownMatch = matchesQuery(label, term);
    let childMatches = false;
    for (const row of group.querySelectorAll('.aps-sidebar-app-section')) {
      const child = row.querySelector('[data-sidebar-child]');
      const match = Boolean(!ownMatch && child && matchesQuery(label + ' ' + child.textContent, term));
      if (match) childMatches = true;
      const hidden = Boolean(term) && !ownMatch && !match;
      if (row.hidden !== hidden) row.hidden = hidden;
    }
    const visible = ownMatch || childMatches;
    group.classList.toggle('aps-search-hidden', !visible);
    link.toggleAttribute('data-sidebar-context-only', visible && !ownMatch);
    const scope = sidebar.dataset.appOrderScope;
    const current = currentGroupKey(sidebar);
    const key = group.dataset.sidebarAppGroup;
    if (openOverride && (openOverride.scope !== scope || openOverride.current !== current)) openOverride = null;
    // Local tabs return while the parent is folded. Keep the user's last
    // group choice so expanding Applications restores the same destination.
    const prefersLocal=group.hasAttribute('data-sidebar-prefers-local-tablet')&&
      sidebar.ownerDocument.defaultView?.matchMedia('(max-width:980px)').matches;
    const expanded = openOverride ? openOverride.open === key : key === current&&!prefersLocal;
    const deferred = group.hasAttribute('data-sidebar-app-deferred');
    const compact = sidebarIsCompact(sidebar);
    const open = !deferred && !compact && (term ? visible : expanded && !sidebar.hasAttribute('data-apps-folded'));
    const list = group.querySelector('.aps-sidebar-app-sections');
    const toggle = group.querySelector('[data-sidebar-app-toggle]');
    if (list && list.hidden === open) list.hidden = !open;
    if (group.dataset.sidebarAppExpanded !== String(open)) group.dataset.sidebarAppExpanded = String(open);
    if (toggle) {
      const disabled = Boolean(term) && !compact;
      if (toggle.disabled !== disabled) toggle.disabled = disabled;
      const hint = disabled ? 'Clear search to collapse sections' : (deferred ? 'Open ' : open ? 'Collapse ' : 'Expand ') + label + ' sections';
      if (toggle.title !== hint) toggle.title = hint;
    }
    if (toggle && toggle.getAttribute('aria-expanded') !== String(open)) toggle.setAttribute('aria-expanded', String(open));
    return visible;
  }

  function filter(sidebar) {
    updateDisclosure(sidebar);
    const term = keyword.trim();
    const primary = [...sidebar.querySelectorAll('nav[aria-label="Primary"] a.nav-link')];
    // CP-SHELL-06: apps and boards listed under Content (inside folders too).
    const content = [...sidebar.querySelectorAll(CONTENT_LINKS)];
    const boards = [...sidebar.querySelectorAll('.sidebar-recent-list .sidebar-recent-link'), ...content];
    let visible = 0;
    for (const link of [...primary, ...boards]) {
      const group = appGroup(link);
      const match = group ? filterGroup(sidebar, group, link, term) : matchesQuery(labelOf(link), term);
      if (!group) link.classList.toggle('aps-search-hidden', !match);
      const sub = attached(link);
      if (sub) sub.classList.toggle('aps-search-hidden', !match);
      if (match) visible++;
    }
    // Section headings without a visible item are hidden while searching.
    for (const section of sidebar.querySelectorAll('nav[aria-label="Primary"] .side-section')) {
      let node = section.nextElementSibling, any = false;
      while (node && !node.matches('.side-section')) {
        if (node.matches('a.nav-link, .aps-sidebar-app-group') && !node.classList.contains('aps-search-hidden')) any = true;
        node = node.nextElementSibling;
      }
      section.classList.toggle('aps-search-hidden', Boolean(term) && !any);
    }
    const boardsVisible = boards.some((link) => !link.classList.contains('aps-search-hidden'));
    sidebar.querySelector('.sidebar-recent-heading')?.classList.toggle('aps-search-hidden', Boolean(term) && !boardsVisible);
    sidebar.querySelector('.sidebar-empty-recent')?.classList.toggle('aps-search-hidden', Boolean(term));
    filterContentTree(sidebar, term, matchesQuery);
    const empty = sidebar.querySelector('[data-sidebar-search-empty]');
    if (empty) {
      // Write only on change: this node lives inside the observed sidebar, and an
      // unconditional write would re-trigger the observer in an endless loop.
      const hidden = !term || visible > 0;
      if (empty.hidden !== hidden) empty.hidden = hidden;
      const text = term.trim() ? 'No apps or boards match “' + term.trim() + '”.' : '';
      if (empty.textContent !== text) empty.textContent = text;
    }
    sidebar.classList.toggle('aps-sidebar-searching', Boolean(term.trim()));
  }

  function firstMatch(sidebar) {
    return [...sidebar.querySelectorAll('nav[aria-label="Primary"] a.nav-link, nav[aria-label="Primary"] a[data-sidebar-child], .sidebar-recent-list .sidebar-recent-link, .aps-content a.nav-link, .aps-content a[data-sidebar-child]')]
      .find((link) => !link.closest('[hidden], .aps-search-hidden') && !link.hasAttribute('data-sidebar-context-only'));
  }

  function showSearch(sidebar, open) {
    const slot = sidebar.querySelector('.aps-sidebar-search');
    // Without the Workspace header (older shells) the search stays visible.
    const toggle = sidebar.querySelector('[data-action="ws-m-search"]');
    if (slot) slot.hidden = Boolean(toggle) && !open;
    sidebar.classList.toggle('aps-sidebar-search-open', Boolean(toggle) && open);
    if (toggle && toggle.getAttribute('aria-expanded') !== String(open)) toggle.setAttribute('aria-expanded', String(open));
  }
  host.addEventListener('click', (event) => {
    const toggle = event.target.closest?.('[data-action="ws-m-search"]');
    const sidebar = toggle?.closest('.aps-sidebar');
    if (!sidebar) return;
    searchOpen = !(searchOpen || Boolean(keyword));
    if (!searchOpen && keyword) {keyword = '';const input = sidebar.querySelector('#aps-sidebar-board-search');if (input) input.value = '';filter(sidebar);}
    showSearch(sidebar, searchOpen);
    if (searchOpen) sidebar.querySelector('#aps-sidebar-board-search')?.focus();
  }, {signal});

  function mountSearch(sidebar) {
    sidebar.querySelectorAll('.aps-board-search-v3, .sidebar-search-slot, .aps-inline-board-search, .aps-workspace-add-board, .sidebar-aside-search').forEach((el) => el.remove());
    const switcher = sidebar.querySelector('.workspace-switcher');
    const slot = document.createElement('div');
    slot.className = 'aps-board-search-v3 aps-sidebar-search';
    slot.setAttribute('role', 'search');
    slot.innerHTML = '<label class="aps-board-search-field">' +
      sidebarIcon('search') + '<input type="search" id="aps-sidebar-board-search" placeholder="Search apps and boards…" aria-label="Search apps and boards" data-aps-search-native="true" autocomplete="off" enterkeyhint="go"></label>' +
      '<p class="aps-sidebar-search-empty" data-sidebar-search-empty hidden role="status"></p>';
    if (switcher) switcher.after(slot);
    else sidebar.querySelector('.sidebar-brand-wrap')?.after(slot);
    const input = slot.querySelector('input');
    input.value = keyword;
    showSearch(sidebar, searchOpen || Boolean(keyword));
    input.addEventListener('blur', (event) => {
      // A click on the header toggle will close search itself. Closing on its preceding blur
      // would cause the click handler to reopen it instead.
      if (event.relatedTarget?.closest?.('[data-action="ws-m-search"]')) return;
      if (!input.value.trim() && searchOpen) {searchOpen = false;showSearch(sidebar, false);}
    });
    input.addEventListener('input', () => {keyword = input.value;filter(sidebar);});
    input.addEventListener('keydown', (event) => {
      if (event.isComposing) return;
      if (event.key === 'ArrowDown' && keyword.trim()) {
        const target = firstMatch(sidebar);
        if (target) {event.preventDefault();target.focus();}
      }
      if (event.key === 'Escape' && input.value) {event.preventDefault();input.value = '';keyword = '';filter(sidebar);}
      else if (event.key === 'Escape' && searchOpen) {
        event.preventDefault();searchOpen = false;showSearch(sidebar, false);
        sidebar.querySelector('[data-action="ws-m-search"]')?.focus();
      }
      if (event.key === 'Enter') {
        const target = firstMatch(sidebar);
        if (target && keyword.trim()) {event.preventDefault();target.click();}
      }
    });
    const empty = slot.querySelector('[data-sidebar-search-empty]');
    sidebar.querySelector('#sidebar-navigation-content')?.prepend(empty);
  }

  // ---- Drag-to-reorder (CP-SHELL-03): apps are dragged in place; no buttons or panel.
  const DRAG_HINT = 'Drag to reorder, or press Alt+Up / Alt+Down.';
  let drag = null;      // {link, sidebar, pointerId}
  let pending = null;   // {link, x, y, pointerId, touch, timer}
  let suppressClick = false;

  function blockOf(link) {
    const sub = attached(link);
    const node = reorderNode(link);
    return sub ? [node, sub] : [node];
  }
  function moveBlock(link, before) {
    const nodes = blockOf(link);
    if (before) for (const node of nodes) reorderNode(before).before(node);
    else {
      const links = appLinks(link.closest('.aps-sidebar')).filter((item) => item !== link);
      const last = links[links.length - 1];
      let anchor = attached(last) || reorderNode(last);
      for (const node of nodes) {anchor.after(node);anchor = node;}
    }
  }
  function liveRegion(sidebar) {
    let live = sidebar.querySelector('[data-app-order-live]');
    if (!live) {
      live = document.createElement('p');
      live.className = 'aps-app-order-live';
      live.dataset.appOrderLive = '';
      live.setAttribute('aria-live', 'polite');
      sidebar.append(live);
    }
    return live;
  }
  function announce(sidebar, link) {
    const links = appLinks(sidebar);
    const text = labelOf(link).trim() + ' moved to position ' + (links.indexOf(link) + 1) + ' of ' + links.length + '.';
    const live = liveRegion(sidebar);
    if (live.textContent !== text) live.textContent = text;
  }
  function save(sidebar) {
    const routes = appLinks(sidebar).map(keyOf);
    sidebar.dataset.appOrder = JSON.stringify(routes); // optimistic; the host persists it
    host.dispatchEvent(new CustomEvent('aps:app-order-change', {bubbles: true, detail: {routes}}));
  }
  function prepareDraggable(sidebar) {
    const canDrag = editable(sidebar);
    for (const link of appLinks(sidebar)) {
      if (!canDrag) {
        if (link.dataset.appDraggable === '') {delete link.dataset.appDraggable;link.removeAttribute('aria-description');link.removeAttribute('draggable');}
        continue;
      }
      if (link.dataset.appDraggable === '') continue;
      link.dataset.appDraggable = '';
      link.draggable = false; // use pointer dragging, not the browser's link drag
      link.setAttribute('aria-description', DRAG_HINT);
    }
  }
  function startDrag() {
    if (!pending) return;
    const {link, pointerId} = pending;
    clearTimeout(pending.timer);
    pending = null;
    const sidebar = link.closest('.aps-sidebar');
    if (!sidebar || keyword.trim() || !editable(sidebar)) return;
    drag = {link, sidebar, pointerId};
    link.classList.add('aps-app-dragging');
    sidebar.classList.add('aps-app-drag-active');
    try {link.setPointerCapture(pointerId);} catch { /* pointer already released */ }
  }
  function dragTo(clientY) {
    const {link, sidebar} = drag;
    const others = appLinks(sidebar).filter((item) => item !== link);
    const target = others.find((item) => {const box = item.getBoundingClientRect();return clientY < box.top + box.height / 2;});
    if (target) {
      if ((attached(link) || reorderNode(link)).nextElementSibling === reorderNode(target)) return; // already there
      moveBlock(link, target);
      return;
    }
    const last = others[others.length - 1];
    if (!last || (attached(last) || reorderNode(last)).nextElementSibling === reorderNode(link)) return; // already last
    moveBlock(link, null);
  }
  function endDrag(commit) {
    const {link, sidebar} = drag;
    drag = null;
    link.classList.remove('aps-app-dragging');
    sidebar.classList.remove('aps-app-drag-active');
    if (commit) {save(sidebar);announce(sidebar, link);}
    else applyOrder(sidebar);
    suppressClick = true;
    setTimeout(() => {suppressClick = false;}, 0);
  }
  host.addEventListener('pointerdown', (event) => {
    const link = event.target.closest?.('.aps-sidebar nav[aria-label="Primary"] a.nav-link[data-global-search-application="true"]');
    if (!link || event.button !== 0 || keyword.trim() || drag || !editable(link.closest('.aps-sidebar'))) return;
    const touch = event.pointerType === 'touch' || event.pointerType === 'pen';
    pending = {link, x: event.clientX, y: event.clientY, pointerId: event.pointerId, touch, timer: null};
    // Touch: press and hold, so a normal swipe still scrolls the sidebar.
    if (touch) pending.timer = setTimeout(startDrag, 320);
  }, {signal});
  host.addEventListener('pointermove', (event) => {
    if (pending && event.pointerId === pending.pointerId) {
      const moved = Math.hypot(event.clientX - pending.x, event.clientY - pending.y);
      if (pending.touch) {if (moved > 8) {clearTimeout(pending.timer);pending = null;}}
      else if (moved > 5) startDrag();
    }
    if (drag && event.pointerId === drag.pointerId) {event.preventDefault();dragTo(event.clientY);}
  }, {signal});
  const release = (commit) => (event) => {
    if (pending && event.pointerId === pending.pointerId) {clearTimeout(pending.timer);pending = null;}
    if (drag && event.pointerId === drag.pointerId) endDrag(commit);
  };
  host.addEventListener('pointerup', release(true), {signal});
  host.addEventListener('pointercancel', release(false), {signal});
  // While dragging on touch, stop the page from scrolling.
  document.addEventListener('touchmove', (event) => {if (drag) event.preventDefault();}, {passive: false, signal});
  host.addEventListener('dragstart', (event) => {
    if (event.target.closest?.('a.nav-link[data-app-draggable]')) event.preventDefault();
  }, {signal});
  host.addEventListener('click', (event) => {
    if (suppressClick && event.target.closest?.('a.nav-link[data-app-draggable]')) {event.preventDefault();event.stopImmediatePropagation();}
  }, {capture: true, signal});
  host.addEventListener('click', (event) => {
    const toggle = event.target.closest?.('[data-sidebar-app-toggle]');
    const sidebar = toggle?.closest('.aps-sidebar');
    if (!sidebar) return;
    const key = toggle.dataset.sidebarAppToggle;
    const compact = sidebarIsCompact(sidebar);
    if (compact) host.dispatchEvent(new CustomEvent('aps:sidebar-expand'));
    if (keyword.trim()) return;
    if (toggle.closest('[data-sidebar-app-deferred]')) {
      toggle.closest('.aps-sidebar-app-row')?.querySelector('a.nav-link')?.click();
      return;
    }
    openOverride = {
      scope: sidebar.dataset.appOrderScope,
      current: currentGroupKey(sidebar),
      open: !compact && toggle.getAttribute('aria-expanded') === 'true' ? null : key
    };
    filter(sidebar);
  }, {signal});
  host.addEventListener('keydown', (event) => {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    const link = event.target.closest?.('a.nav-link[data-app-draggable]');
    if (!link || keyword.trim() || !editable(link.closest('.aps-sidebar'))) return;
    const sidebar = link.closest('.aps-sidebar');
    const links = appLinks(sidebar);
    const index = links.indexOf(link);
    const target = event.key === 'ArrowUp' ? links[index - 1] : links[index + 2];
    if (event.key === 'ArrowUp' && index === 0) return;
    if (event.key === 'ArrowDown' && index === links.length - 1) return;
    event.preventDefault();
    moveBlock(link, target || null);
    link.focus();
    save(sidebar);
    announce(sidebar, link);
  }, {signal});

  function sync() {
    checkLabel();
    if (applying || drag) return;
    const sidebar = host.querySelector('.aps-sidebar');
    if (!sidebar) return;
    if (sidebar !== lastSidebar) {
      lastSidebar = sidebar;
      defaultKeys = appLinks(sidebar).map(keyOf);
      mountSearch(sidebar);
    } else if (!sidebar.querySelector('#aps-sidebar-board-search')) mountSearch(sidebar);
    // Capture the host's default order whenever it re-renders the app list.
    const current = appLinks(sidebar).map(keyOf);
    if (current.length) {
      const saved = orderApplications(current, sharedOrder(sidebar));
      if (current.join('\n') !== saved.join('\n') || !defaultKeys.length) defaultKeys = current;
      applyOrder(sidebar);
    }
    prepareDraggable(sidebar);
    sidebar.querySelector('[data-app-order-reset]')?.remove();
    filter(sidebar);
  }

  // Only react to sidebar changes (a new sidebar, or nodes added/removed inside it).
  const observer = new MutationObserver((records) => {
    const sidebar = host.querySelector('.aps-sidebar');
    if (sidebar !== lastSidebar || records.some((record) => sidebar?.contains(record.target))) sync();
  });
  observer.observe(host, {childList: true, subtree: true});
  host.addEventListener('aps:sidebar-layout',sync,{signal});
  sync();
  return () => {
    observer.disconnect();
    controller.abort();
    clearTimeout(pending?.timer);
  };
}

// ---------------------------------------------------------------- account menu
export function accountMenuMarkup({name, email, workspace, teams, department='', avatarSrc, initials, theme}) {
  return '<div class="aps-account-menu" role="menu" aria-label="Account" data-account-menu>' +
    '<div class="aps-account-head"><span class="aps-account-avatar" aria-hidden="true">' +
      (avatarSrc ? '<img alt="" src="' + esc(avatarSrc) + '">' : esc(initials || '?')) + '</span>' +
      '<span class="aps-account-identity"><strong>' + esc(name || 'Member') + '</strong>' + (email ? '<span>' + esc(email) + '</span>' : '') + '</span></div>' +
    (workspace ? '<div class="aps-account-workspace">' + ICONS.workspace + '<span><small>Current workspace</small>' + esc(workspace) + '</span></div>' : '') +
    '<div data-account-department-row'+(department?' class="aps-account-workspace"':' hidden')+'>' +
      ICONS.team + '<span><small>Organizational department</small><span data-account-department-label>'+esc(department)+'</span></span></div>' +
    '<div class="aps-account-section"><p class="aps-account-label">Account</p>' +
      ('<a role="menuitem" href="#/settings" data-account-item data-action="profile-settings-open">' + ICONS.user + '<span>My profile and settings</span></a>') +
      (teams ? ('<a role="menuitem" href="#/user-role-management" data-account-item>' + ICONS.team + '<span>Teams</span></a>') : '') +
      ('<button type="button" role="menuitem" data-action="ws01-open" data-account-item>' + ICONS.workspace + '<span>Switch workspace</span></button>') +
    '</div>' +
    '<div class="aps-account-section"><p class="aps-account-label" id="aps-account-theme-label">Theme</p>' +
      '<div class="aps-account-theme" role="group" aria-labelledby="aps-account-theme-label">' +
        '<button type="button" role="menuitemradio" data-account-theme="light" aria-checked="' + (theme !== 'dark') + '" data-account-item>' + ICONS.sun + '<span>Light</span></button>' +
        '<button type="button" role="menuitemradio" data-account-theme="dark" aria-checked="' + (theme === 'dark') + '" data-account-item>' + ICONS.moon + '<span>Dark</span></button>' +
      '</div></div>' +
    '<div class="aps-account-footer"><button type="button" role="menuitem" class="aps-account-logout" data-action="logout" data-account-item>' + ICONS.logout + '<span>Log Out</span></button></div>' +
  '</div>';
}

export function mountAccountMenu(host, {getTheme, setTheme}) {
  if (!host) return () => {};
  const doc = host.ownerDocument || document;
  const openMenus = new Map();
  const triggerReleases = new Map();
  let serial = 0;

  const items = menu => menu ? [...menu.querySelectorAll('[data-account-item]')] : [];

  function close(trigger, restore = false) {
    const entry = openMenus.get(trigger);
    if (!entry) return;
    openMenus.delete(trigger);
    entry.stop?.();
    entry.menu.remove();
    trigger.setAttribute('aria-expanded', 'false');
    trigger.removeAttribute('aria-controls');
    if (restore && trigger.isConnected) trigger.focus();
  }

  function closeAll(restore = false) {
    for (const trigger of [...openMenus.keys()]) close(trigger, restore);
  }

  function show(trigger) {
    const data = trigger.dataset;
    const img = trigger.querySelector('img[data-avatar-current]');
    const wrap = doc.createElement('div');
    wrap.innerHTML = accountMenuMarkup({
      name: data.accountName, email: data.accountEmail, workspace: data.accountWorkspace,
      teams: data.accountTeams === 'true', department: data.accountDepartment || '',
      avatarSrc: img && !img.hidden && img.getAttribute('src') ? img.getAttribute('src') : '',
      initials: trigger.querySelector('[data-avatar-initials]')?.textContent || '',
      theme: getTheme()
    });
    const menu = wrap.firstElementChild;
    menu.id = 'aps-account-menu-' + (++serial);
    trigger.after(menu);
    const entry = {menu, stop: null};
    openMenus.set(trigger, entry);
    trigger.setAttribute('aria-haspopup', 'menu');
    trigger.setAttribute('aria-controls', menu.id);
    entry.stop = showForegroundPopover(menu, trigger, {
      kind: 'menu',
      placement: 'bottom-end',
      maxHeight: 420,
      onDismiss: () => close(trigger, false),
      onPlacementFailure: () => close(trigger, false)
    });
    if (!entry.stop) {
      const previousPopover = menu.getAttribute('popover');
      menu.setAttribute('popover', 'manual');
      try {
        try { menu.showPopover({source: trigger}); }
        catch { menu.showPopover(); }
        entry.stop = registerOpenDropdown(trigger, menu, () => close(trigger, false));
      } catch {
        if (previousPopover === null) menu.removeAttribute('popover');
        else menu.setAttribute('popover', previousPopover);
      }
    }
    if (!entry.stop) {
      openMenus.delete(trigger);
      menu.remove();
      trigger.setAttribute('aria-expanded', 'false');
      trigger.removeAttribute('aria-controls');
      return;
    }
    trigger.setAttribute('aria-expanded', 'true');
    // Measured popovers stay hidden until their first placement frame.
    const focusFirst = () => {
      if (openMenus.get(trigger) === entry && doc.activeElement === trigger) {
        items(menu)[0]?.focus({preventScroll: true});
      }
    };
    if (menu.classList.contains('aps-foreground-pending')) {
      doc.defaultView.requestAnimationFrame(focusFirst);
    } else {
      items(menu)[0]?.focus();
    }
  }

  function scan(node = host) {
    if (node?.nodeType === 1 && node.matches?.('[data-account-menu-trigger]') &&
        !triggerReleases.has(node)) {
      triggerReleases.set(node, registerDropdownTrigger(node));
      node.setAttribute('aria-haspopup', 'menu');
      if (!node.hasAttribute('aria-expanded')) node.setAttribute('aria-expanded', 'false');
    }
    node?.querySelectorAll?.('[data-account-menu-trigger]').forEach(trigger => {
      if (triggerReleases.has(trigger)) return;
      triggerReleases.set(trigger, registerDropdownTrigger(trigger));
      trigger.setAttribute('aria-haspopup', 'menu');
      if (!trigger.hasAttribute('aria-expanded')) trigger.setAttribute('aria-expanded', 'false');
    });
  }

  function onClick(event) {
    const trigger = event.target.closest('[data-account-menu-trigger]');
    if (trigger && host.contains(trigger)) {
      event.preventDefault();
      if (openMenus.has(trigger)) close(trigger, true);
      else show(trigger);
      return;
    }

    const themeButton = event.target.closest('[data-account-theme]');
    if (themeButton && host.contains(themeButton)) {
      const menu = themeButton.closest('[data-account-menu]');
      const entry = [...openMenus.values()].find(item => item.menu === menu);
      if (!entry) return;
      setTheme(themeButton.dataset.accountTheme);
      for (const button of entry.menu.querySelectorAll('[data-account-theme]'))
        button.setAttribute('aria-checked', String(button === themeButton));
      return;
    }

    const menu = event.target.closest('[data-account-menu]');
    if (!menu || !host.contains(menu)) return;
    if (event.target.closest('a[href], [data-action]')) {
      const triggerForMenu = [...openMenus].find(([, entry]) => entry.menu === menu)?.[0];
      if (triggerForMenu) queueMicrotask(() => close(triggerForMenu, false));
    }
  }

  function onKey(event) {
    const entry = [...openMenus.entries()].find(([, value]) =>
      value.menu.contains(doc.activeElement));
    if (!entry) return;
    const [trigger, value] = entry;
    const list = items(value.menu);
    const index = list.indexOf(doc.activeElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      close(trigger, true);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      list[(index + 1) % list.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      list[(index - 1 + list.length) % list.length]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      list[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      list[list.length - 1]?.focus();
    } else if (event.key === 'Tab') {
      close(trigger, false);
    }
  }

  function onHashChange() {
    closeAll(false);
  }

  const observer = new MutationObserver(records => {
    for (const record of records) record.addedNodes.forEach(scan);
    for (const [trigger, entry] of openMenus) {
      if (!trigger.isConnected) close(trigger, false);
      else if (!entry.menu.isConnected) {
        openMenus.delete(trigger);
        trigger.setAttribute('aria-expanded', 'false');
        entry.stop?.();
      }
    }
    for (const [trigger, release] of triggerReleases) {
      if (!trigger.isConnected) {
        release();
        triggerReleases.delete(trigger);
      }
    }
  });

  host.addEventListener('click', onClick);
  doc.addEventListener('keydown', onKey);
  doc.defaultView?.addEventListener('hashchange', onHashChange);
  observer.observe(host, {childList: true, subtree: true});
  scan();

  return () => {
    observer.disconnect();
    host.removeEventListener('click', onClick);
    doc.removeEventListener('keydown', onKey);
    doc.defaultView?.removeEventListener('hashchange', onHashChange);
    closeAll(false);
    for (const release of triggerReleases.values()) release();
    triggerReleases.clear();
  };
}

// ---------------------------------------------------------------- dashboard search
/** Live search over the dashboard's applications and every board (CP-SHELL-02, CP-DASH-APPS-01). */
export function mountDashboardSearch(host, {boardLimit = 40} = {}) {
  if (!host) return () => {};
  let query = '';
  let lastInput = null;
  let layout = 'grid';
  const labels = new WeakMap();
  const listeners = new AbortController();

  function matchItem(item, words) {
    const label = item.dataset.dashboardText;
    let cached = labels.get(item);
    if (!cached || cached.label !== label) {
      cached = {label, text: fold(label)};
      labels.set(item, cached);
    }
    return words.every(word => cached.text.includes(word));
  }

  function setLayout(section) {
    section.dataset.layout = layout;
    for (const button of section.querySelectorAll('[data-app-layout]')) {
      button.setAttribute('aria-pressed', String(button.dataset.appLayout === layout));
    }
  }

  // Presentation is local to this mounted shell. Keep the shared app order intact.
  function mountLayout(section) {
    const heading = section.querySelector('.overview-section-heading');
    if (!heading) return;
    if (!heading.querySelector('[data-app-layout]')) {
      const controls = document.createElement('div');
      controls.className = 'directory-layout';
      controls.setAttribute('role', 'group');
      controls.setAttribute('aria-label', 'Application layout');
      for (const [value, label, icon] of [['grid', 'Grid', 'overview'], ['list', 'List', 'list']]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.appLayout = value;
        button.innerHTML = sidebarIcon(icon);
        button.append(label);
        controls.append(button);
      }
      heading.append(controls);
    }
    setLayout(section);
  }

  host.addEventListener('click', event => {
    const button = event.target.closest?.('[data-app-layout]');
    const section = button?.closest('[data-dashboard-section="apps"]');
    if (!section) return;
    layout = button.dataset.appLayout;
    setLayout(section);
  }, {signal: listeners.signal});

  function apply(root) {
    const input = root.querySelector('[data-dashboard-search]');
    if (!input) return;

    const term = query.trim();
    const words = fold(term).split(/\s+/).filter(Boolean);
    const dashboard = input.closest('.aps-overview') || root;
    dashboard.classList.toggle('dash-searching', Boolean(term));

    // Applications: always listed; a search narrows them in place.
    let apps = 0;
    const appSection = dashboard.querySelector('[data-dashboard-section="apps"]');
    if (appSection) {
      if (!appSection.dataset.layout) mountLayout(appSection);
      for (const item of appSection.querySelectorAll('[data-dashboard-item]')) {
        const show = !term || matchItem(item, words);
        if (show) apps++;
        if (item.hidden !== !show) item.hidden = !show;
      }
      const none = appSection.querySelector('[data-dashboard-none]');
      if (none) none.hidden = !(Boolean(term) && apps === 0);
    }

    // Boards: only appear while searching, capped to keep the page light.
    const section = dashboard.querySelector('[data-dashboard-section="boards"]');
    let boards = 0;
    let shownBoards = 0;

    if (section) {
      for (const item of section.querySelectorAll('[data-dashboard-item]')) {
        const matches = Boolean(term) && matchItem(item, words);
        if (matches) boards++;

        const show = matches && shownBoards < boardLimit;
        if (show) shownBoards++;
        if (item.hidden !== !show) item.hidden = !show;
      }

      section.hidden = !Boolean(term);
      const none = section.querySelector('[data-dashboard-none]');
      if (none) none.hidden = !(Boolean(term) && boards === 0);
    }

    const status = dashboard.querySelector('[data-dashboard-status]');
    const message = term
      ? apps + (apps === 1 ? ' app' : ' apps') + ' and ' + boards + (boards === 1 ? ' board' : ' boards') +
        ' match “' + term + '”' +
        (boards > shownBoards ? ' · showing the first ' + shownBoards + ' boards' : '') + '.'
      : '';
    if (status && status.textContent !== message) status.textContent = message;
  }

  host.addEventListener('input', (event) => {
    if (!event.target.matches?.('[data-dashboard-search]')) return;
    query = event.target.value;
    apply(host);
  }, {signal: listeners.signal});

  host.addEventListener('keydown', (event) => {
    const input = event.target.closest?.('[data-dashboard-search]');
    if (!input || event.isComposing) return;

    if (event.key === 'Escape' && input.value) {
      event.preventDefault();
      input.value = '';
      query = '';
      apply(host);
    }

    if (event.key === 'Enter' && query.trim()) {
      // Apps come first on the page, so Enter opens the first visible app, then board.
      const first = host.querySelector('.aps-overview [data-dashboard-item]:not([hidden])');
      if (first) {
        event.preventDefault();
        first.click();
      }
    }
  }, {signal: listeners.signal});

  // "/" focuses the dashboard search unless the user is typing somewhere.
  document.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
    if (event.target.closest?.('input, textarea, select, [contenteditable="true"], dialog[open], [role="dialog"]')) return;

    const search = host.querySelector('[data-dashboard-search]');
    if (search && search.offsetParent !== null) {
      event.preventDefault();
      search.focus();
    }
  }, {signal: listeners.signal});

  // Keep the query across dashboard re-renders (refresh, catalog updates).
  const observer = new MutationObserver(() => {
    const input = host.querySelector('[data-dashboard-search]');
    if (!input) {
      lastInput = null;
      return;
    }
    if (input === lastInput) return;
    lastInput = input;
    if (query && input.value !== query) input.value = query;
    apply(host);
  });
  observer.observe(host, {childList: true, subtree: true});
  apply(host);
  return () => {
    observer.disconnect();
    listeners.abort();
  };
}
