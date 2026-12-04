/**
 * APSYNTRA CRM shell navigation tools (CP-SHELL-01).
 * - Sidebar search across applications and boards.
 * - Per-user, per-workspace application order (drag or arrow buttons).
 * - Account menu on the top-right avatar (profile, theme, log out).
 * Presentation only: routes, permissions and the signed host are unchanged.
 * The order preference lives in this browser's localStorage.
 */
export const APP_ORDER_PREFIX = 'aps.sidebar.appOrder.v1:';
const svg = (path, size = 16) => '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
const ICONS = {
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>'),
  team: svg('<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M15.5 14.2c2.6.1 4.3 1.7 4.9 4.8"/>'),
  workspace: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>'),
  moon: svg('<path d="M20.5 14.4A8.5 8.5 0 0 1 9.6 3.5 8.5 8.5 0 1 0 20.5 14.4z"/>'),
  logout: svg('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4"/>')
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
export function readAppOrder(storage, scope) {
  try {
    const value = JSON.parse(storage?.getItem(APP_ORDER_PREFIX + scope) || 'null');
    return Array.isArray(value) && value.every((key) => typeof key === 'string') ? value.slice(0, 200) : null;
  } catch {return null;}
}
export function writeAppOrder(storage, scope, keys) {
  try {
    if (keys) storage?.setItem(APP_ORDER_PREFIX + scope, JSON.stringify(keys));
    else storage?.removeItem(APP_ORDER_PREFIX + scope);
    return true;
  } catch {return false;}
}

// ---------------------------------------------------------------- sidebar
const appLinks = (sidebar) => [...sidebar.querySelectorAll('nav[aria-label="Primary"] a.nav-link[data-global-search-application="true"]')];
const keyOf = (link) => link.getAttribute('href') || '';
const labelOf = (link) => link.querySelector('.nav-label')?.textContent || link.getAttribute('aria-label') || link.textContent || '';
const attached = (link) => {
  const next = link.nextElementSibling;
  return next && next.matches('.tt-navigation') ? next : null;
};

export function mountSidebarTools(host, {storage = globalThis.localStorage} = {}) {
  if (!host) return () => {};
  let keyword = '';
  let lastSidebar = null;
  let defaultKeys = [];
  let applying = false;

  const scopeOf = (sidebar) => sidebar.dataset.appOrderScope || 'default';
  const heading = (sidebar) => {
    const first = appLinks(sidebar)[0];
    let node = first?.previousElementSibling;
    while (node && !node.matches('.side-section')) node = node.previousElementSibling;
    return node || null;
  };

  function applyOrder(sidebar, override) {
    const links = appLinks(sidebar);
    if (links.length < 2) return;
    const wanted = orderApplications(links.map(keyOf), override || readAppOrder(storage, scopeOf(sidebar)));
    if (wanted.join('\n') === links.map(keyOf).join('\n')) return;
    const byKey = new Map(links.map((link) => [keyOf(link), link]));
    // Re-insert in place after the section heading, keeping each app's sub-menu attached.
    let anchor = heading(sidebar) || links[0].previousElementSibling;
    const parent = links[0].parentElement;
    applying = true;
    for (const key of wanted) {
      const link = byKey.get(key);
      const sub = attached(link);
      if (anchor) anchor.after(link); else parent.prepend(link);
      anchor = link;
      if (sub) {link.after(sub);anchor = sub;}
    }
    applying = false;
  }

  function filter(sidebar) {
    const term = keyword;
    const primary = [...sidebar.querySelectorAll('nav[aria-label="Primary"] a.nav-link')];
    const boards = [...sidebar.querySelectorAll('.sidebar-recent-list .sidebar-recent-link')];
    let visible = 0;
    for (const link of [...primary, ...boards]) {
      const match = matchesQuery(labelOf(link), term);
      link.classList.toggle('aps-search-hidden', !match);
      const sub = attached(link);
      if (sub) sub.classList.toggle('aps-search-hidden', !match);
      if (match) visible++;
    }
    // Section headings without a visible item are hidden while searching.
    for (const section of sidebar.querySelectorAll('nav[aria-label="Primary"] .side-section')) {
      let node = section.nextElementSibling, any = false;
      while (node && !node.matches('.side-section')) {
        if (node.matches('a.nav-link') && !node.classList.contains('aps-search-hidden')) any = true;
        node = node.nextElementSibling;
      }
      section.classList.toggle('aps-search-hidden', Boolean(term) && !any);
    }
    const boardsVisible = boards.some((link) => !link.classList.contains('aps-search-hidden'));
    sidebar.querySelector('.sidebar-recent-heading')?.classList.toggle('aps-search-hidden', Boolean(term) && !boardsVisible);
    sidebar.querySelector('.sidebar-empty-recent')?.classList.toggle('aps-search-hidden', Boolean(term));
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
    return [...sidebar.querySelectorAll('nav[aria-label="Primary"] a.nav-link, .sidebar-recent-list .sidebar-recent-link')]
      .find((link) => !link.classList.contains('aps-search-hidden'));
  }

  function mountSearch(sidebar) {
    sidebar.querySelectorAll('.aps-board-search-v3, .sidebar-search-slot, .aps-inline-board-search, .aps-workspace-add-board, .sidebar-aside-search').forEach((el) => el.remove());
    const switcher = sidebar.querySelector('.workspace-switcher');
    const slot = document.createElement('div');
    slot.className = 'aps-board-search-v3 aps-sidebar-search';
    slot.setAttribute('role', 'search');
    slot.innerHTML = '<label class="aps-board-search-field">' +
      '<input type="search" id="aps-sidebar-board-search" placeholder="Search apps and boards…" aria-label="Search apps and boards" data-aps-search-native="true" autocomplete="off" enterkeyhint="go"></label>' +
      '<p class="aps-sidebar-search-empty" data-sidebar-search-empty hidden role="status"></p>';
    if (switcher) switcher.before(slot);
    else sidebar.querySelector('.sidebar-brand-wrap')?.after(slot);
    const input = slot.querySelector('input');
    input.value = keyword;
    input.addEventListener('input', () => {keyword = input.value;filter(sidebar);});
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && input.value) {event.preventDefault();input.value = '';keyword = '';filter(sidebar);}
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
    return sub ? [link, sub] : [link];
  }
  function moveBlock(link, before) {
    const nodes = blockOf(link);
    if (before) for (const node of nodes) before.before(node);
    else {
      const links = appLinks(link.closest('.aps-sidebar')).filter((item) => item !== link);
      const last = links[links.length - 1];
      let anchor = attached(last) || last;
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
    writeAppOrder(storage, scopeOf(sidebar), appLinks(sidebar).map(keyOf));
    updateReset(sidebar);
  }
  function prepareDraggable(sidebar) {
    for (const link of appLinks(sidebar)) {
      if (link.dataset.appDraggable === '') continue;
      link.dataset.appDraggable = '';
      link.draggable = false; // use pointer dragging, not the browser's link drag
      link.setAttribute('aria-description', DRAG_HINT);
    }
  }
  function updateReset(sidebar) {
    const section = heading(sidebar);
    if (!section || appLinks(sidebar).length < 2) return;
    let reset = section.querySelector('[data-app-order-reset]');
    if (!reset) {
      section.classList.add('aps-app-section-head');
      reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'aps-app-order-reset';
      reset.dataset.appOrderReset = '';
      reset.textContent = 'Reset';
      reset.title = 'Restore the default app order';
      section.append(reset);
    }
    const custom = Boolean(readAppOrder(storage, scopeOf(sidebar)));
    if (reset.hidden === custom) reset.hidden = !custom;
  }
  function startDrag() {
    if (!pending) return;
    const {link, pointerId} = pending;
    clearTimeout(pending.timer);
    pending = null;
    const sidebar = link.closest('.aps-sidebar');
    if (!sidebar || keyword.trim()) return;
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
      if ((attached(link) || link).nextElementSibling === target) return; // already there
      moveBlock(link, target);
      return;
    }
    const last = others[others.length - 1];
    if (!last || (attached(last) || last).nextElementSibling === link) return; // already last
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
    if (!link || event.button !== 0 || keyword.trim() || drag) return;
    const touch = event.pointerType === 'touch' || event.pointerType === 'pen';
    pending = {link, x: event.clientX, y: event.clientY, pointerId: event.pointerId, touch, timer: null};
    // Touch: press and hold, so a normal swipe still scrolls the sidebar.
    if (touch) pending.timer = setTimeout(startDrag, 320);
  });
  host.addEventListener('pointermove', (event) => {
    if (pending && event.pointerId === pending.pointerId) {
      const moved = Math.hypot(event.clientX - pending.x, event.clientY - pending.y);
      if (pending.touch) {if (moved > 8) {clearTimeout(pending.timer);pending = null;}}
      else if (moved > 5) startDrag();
    }
    if (drag && event.pointerId === drag.pointerId) {event.preventDefault();dragTo(event.clientY);}
  });
  const release = (commit) => (event) => {
    if (pending && event.pointerId === pending.pointerId) {clearTimeout(pending.timer);pending = null;}
    if (drag && event.pointerId === drag.pointerId) endDrag(commit);
  };
  host.addEventListener('pointerup', release(true));
  host.addEventListener('pointercancel', release(false));
  // While dragging on touch, stop the page from scrolling.
  document.addEventListener('touchmove', (event) => {if (drag) event.preventDefault();}, {passive: false});
  host.addEventListener('dragstart', (event) => {
    if (event.target.closest?.('a.nav-link[data-app-draggable]')) event.preventDefault();
  });
  host.addEventListener('click', (event) => {
    if (suppressClick && event.target.closest?.('a.nav-link[data-app-draggable]')) {event.preventDefault();event.stopImmediatePropagation();}
    const reset = event.target.closest?.('[data-app-order-reset]');
    if (reset) {
      event.preventDefault();
      const sidebar = reset.closest('.aps-sidebar');
      writeAppOrder(storage, scopeOf(sidebar), null);
      applyOrder(sidebar, defaultKeys);
      updateReset(sidebar);
      const live = liveRegion(sidebar);
      live.textContent = 'App order reset to default.';
    }
  }, true);
  host.addEventListener('keydown', (event) => {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    const link = event.target.closest?.('a.nav-link[data-app-draggable]');
    if (!link || keyword.trim()) return;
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
  });

  function sync() {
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
      const saved = orderApplications(current, readAppOrder(storage, scopeOf(sidebar)));
      if (current.join('\n') !== saved.join('\n') || !defaultKeys.length) defaultKeys = current;
      applyOrder(sidebar);
    }
    prepareDraggable(sidebar);
    updateReset(sidebar);
    filter(sidebar);
  }

  // Only react to sidebar changes (a new sidebar, or nodes added/removed inside it).
  const observer = new MutationObserver((records) => {
    const sidebar = host.querySelector('.aps-sidebar');
    if (sidebar !== lastSidebar || records.some((record) => sidebar?.contains(record.target))) sync();
  });
  observer.observe(host, {childList: true, subtree: true});
  sync();
  return () => observer.disconnect();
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
      ('<a role="menuitem" href="#/settings" data-account-item>' + ICONS.user + '<span>My profile and settings</span></a>') +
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
  let open = null; // {menu, trigger}
  const items = () => open ? [...open.menu.querySelectorAll('[data-account-item]')] : [];
  function close(restore = true) {
    if (!open) return;
    const {menu, trigger} = open;
    open = null;
    try {if (menu.matches(':popover-open')) menu.hidePopover();} catch { /* not a popover */ }
    menu.remove();
    trigger.setAttribute('aria-expanded', 'false');
    if (restore && trigger.isConnected) trigger.focus();
  }
  function show(trigger) {
    close(false);
    const data = trigger.dataset;
    const img = trigger.querySelector('img[data-avatar-current]');
    const wrap = document.createElement('div');
    wrap.innerHTML = accountMenuMarkup({
      name: data.accountName, email: data.accountEmail, workspace: data.accountWorkspace,
      teams: data.accountTeams === 'true', department: data.accountDepartment || '',
      avatarSrc: img && !img.hidden && img.getAttribute('src') ? img.getAttribute('src') : '',
      initials: trigger.querySelector('[data-avatar-initials]')?.textContent || '',
      theme: getTheme()
    });
    const menu = wrap.firstElementChild;
    trigger.after(menu);
    // The top bar is its own stacking context, so page content could paint over an
    // absolutely positioned menu. Promote it to the top layer; CSS pins it under the
    // avatar (always top-right of the fixed-height top bar). No runtime styles (CSP).
    if (typeof menu.showPopover === 'function') {
      menu.setAttribute('popover', 'manual');
      menu.showPopover();
    }
    trigger.setAttribute('aria-expanded', 'true');
    open = {menu, trigger};
    items()[0]?.focus();
  }
  host.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-account-menu-trigger]');
    if (trigger) {
      event.preventDefault();
      if (open?.trigger === trigger) close(); else show(trigger);
      return;
    }
    if (!open) return;
    const themeButton = event.target.closest('[data-account-theme]');
    if (themeButton) {
      setTheme(themeButton.dataset.accountTheme);
      for (const button of open.menu.querySelectorAll('[data-account-theme]'))
        button.setAttribute('aria-checked', String(button === themeButton));
      return;
    }
    if (event.target.closest('[data-account-menu]')) {
      // Links and data-action items run, then the menu closes.
      if (event.target.closest('a[href], [data-action]')) queueMicrotask(() => close(false));
      return;
    }
    close(false);
  });
  document.addEventListener('click', (event) => {
    if (open && !host.contains(event.target)) close(false);
  });
  document.addEventListener('keydown', (event) => {
    if (!open) return;
    const list = items();
    const index = list.indexOf(document.activeElement);
    if (event.key === 'Escape') {event.preventDefault();close();}
    else if (event.key === 'ArrowDown') {event.preventDefault();list[(index + 1) % list.length]?.focus();}
    else if (event.key === 'ArrowUp') {event.preventDefault();list[(index - 1 + list.length) % list.length]?.focus();}
    else if (event.key === 'Home') {event.preventDefault();list[0]?.focus();}
    else if (event.key === 'End') {event.preventDefault();list[list.length - 1]?.focus();}
    else if (event.key === 'Tab') close(false);
  });
  window.addEventListener('hashchange', () => close(false));
  // A re-rendered top bar drops the old trigger; drop the menu with it.
  const observer = new MutationObserver(() => {if (open && !open.trigger.isConnected) {open.menu.remove();open = null;}});
  observer.observe(host, {childList: true, subtree: true});
  return () => observer.disconnect();
}

// ---------------------------------------------------------------- dashboard search
/** Live search over the dashboard's applications and every board (CP-SHELL-02). */
export function mountDashboardSearch(host, {boardLimit = 40} = {}) {
  if (!host) return () => {};
  let query = '';
  let lastInput = null;
  function apply(root) {
    const input = root.querySelector('[data-dashboard-search]');
    if (!input) return;
    const term = query.trim();
    const dash = input.closest('.aps-overview') || root;
    dash.classList.toggle('dash-searching', Boolean(term));
    let apps = 0, boards = 0, shownBoards = 0;
    for (const section of dash.querySelectorAll('[data-dashboard-section]')) {
      const kind = section.dataset.dashboardSection;
      let count = 0;
      for (const item of section.querySelectorAll('[data-dashboard-item]')) {
        let show = matchesQuery(item.dataset.dashboardText, term);
        if (kind === 'boards') {
          // Board rows only appear while searching, capped to keep the page light.
          show = Boolean(term) && show;
          if (show) {boards++; if (shownBoards >= boardLimit) show = false; else shownBoards++;}
        } else if (show) apps++;
        if (item.hidden === show) item.hidden = !show;
        if (show) count++;
      }
      if (kind === 'boards') {
        const visible = Boolean(term);
        if (section.hidden === visible) section.hidden = !visible;
      }
      const none = section.querySelector('[data-dashboard-none]');
      const empty = !count && Boolean(term);
      if (none && none.hidden === empty) none.hidden = !empty;
    }
    const status = dash.querySelector('[data-dashboard-status]');
    const text = term ? apps + (apps === 1 ? ' app' : ' apps') + ' and ' + boards + (boards === 1 ? ' board' : ' boards') + ' match “' + term + '”' + (boards > shownBoards ? ' · showing the first ' + shownBoards + ' boards' : '') + '.' : '';
    if (status && status.textContent !== text) status.textContent = text;
  }
  host.addEventListener('input', (event) => {
    if (!event.target.matches?.('[data-dashboard-search]')) return;
    query = event.target.value;
    apply(host);
  });
  host.addEventListener('keydown', (event) => {
    const input = event.target.closest?.('[data-dashboard-search]');
    if (input) {
      if (event.key === 'Escape' && input.value) {event.preventDefault();input.value = '';query = '';apply(host);}
      if (event.key === 'Enter' && query.trim()) {
        const first = host.querySelector('.aps-overview [data-dashboard-item]:not([hidden])');
        if (first) {event.preventDefault();first.click();}
      }
    }
  });
  // "/" focuses the dashboard search unless the user is typing somewhere. Listen on
  // the document: with nothing focused, keys are dispatched to <body>, outside host.
  document.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
    if (event.target.closest?.('input, textarea, select, [contenteditable="true"], dialog[open], [role="dialog"]')) return;
    const search = host.querySelector('[data-dashboard-search]');
    if (search && search.offsetParent !== null) {event.preventDefault();search.focus();}
  });
  // Keep the query across dashboard re-renders (refresh, catalog updates).
  const observer = new MutationObserver(() => {
    const input = host.querySelector('[data-dashboard-search]');
    if (!input || input === lastInput) return;
    lastInput = input;
    if (query && input.value !== query) input.value = query;
    apply(host);
  });
  observer.observe(host, {childList: true, subtree: true});
  return () => observer.disconnect();
}
