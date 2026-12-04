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
  reorder: svg('<path d="M7 4v16M4 7l3-3 3 3M17 20V4M14 17l3 3 3-3"/>', 15),
  grip: svg('<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>'),
  up: svg('<path d="m6 15 6-6 6 6"/>'),
  down: svg('<path d="m6 9 6 6 6-6"/>'),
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
  let reorder = null; // {keys:[...]} while the reorder panel is open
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

  function mountReorderButton(sidebar) {
    const section = heading(sidebar);
    if (!section || appLinks(sidebar).length < 2 || section.querySelector('[data-app-order-edit]')) return;
    section.classList.add('aps-app-section-head');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'aps-app-order-edit';
    button.dataset.appOrderEdit = '';
    button.title = 'Reorder apps';
    button.setAttribute('aria-label', 'Reorder apps');
    button.innerHTML = ICONS.reorder;
    section.append(button);
  }

  function panelMarkup(sidebar, keys) {
    const links = new Map(appLinks(sidebar).map((link) => [keyOf(link), link]));
    return '<div class="aps-app-order-panel" data-app-order-panel role="region" aria-label="Reorder apps">' +
      '<p class="aps-app-order-hint">Drag apps or use the arrows. The order is saved for you in this browser.</p>' +
      '<ol class="aps-app-order-list">' + keys.map((key, index) => {
        const link = links.get(key);
        const label = esc(labelOf(link).trim());
        return '<li class="aps-app-order-item" draggable="true" data-key="' + esc(key) + '">' +
          '<span class="aps-app-order-grip" aria-hidden="true">' + ICONS.grip + '</span>' +
          '<span class="aps-app-order-icon" aria-hidden="true">' + (link?.querySelector('.nav-ico')?.innerHTML || '') + '</span>' +
          '<span class="aps-app-order-label">' + label + '</span>' +
          '<button type="button" data-app-order-move="-1" aria-label="Move ' + label + ' up"' + (index === 0 ? ' disabled' : '') + '>' + ICONS.up + '</button>' +
          '<button type="button" data-app-order-move="1" aria-label="Move ' + label + ' down"' + (index === keys.length - 1 ? ' disabled' : '') + '>' + ICONS.down + '</button></li>';
      }).join('') + '</ol>' +
      '<div class="aps-app-order-actions"><button type="button" data-app-order-reset>Reset</button>' +
      '<button type="button" data-app-order-cancel>Cancel</button>' +
      '<button type="button" class="aps-app-order-done" data-app-order-done>Done</button></div></div>';
  }

  function openReorder(sidebar) {
    if (reorder) return;
    reorder = {keys: appLinks(sidebar).map(keyOf)};
    keyword = '';
    const input = sidebar.querySelector('#aps-sidebar-board-search');
    if (input) input.value = '';
    filter(sidebar);
    renderReorder(sidebar);
    sidebar.querySelector('[data-app-order-panel] [data-app-order-move]:not([disabled])')?.focus();
  }
  function renderReorder(sidebar, focusKey, focusDirection) {
    sidebar.querySelector('[data-app-order-panel]')?.remove();
    if (!reorder) {sidebar.classList.remove('aps-app-reordering');return;}
    sidebar.classList.add('aps-app-reordering');
    const section = heading(sidebar);
    const wrap = document.createElement('div');
    wrap.innerHTML = panelMarkup(sidebar, reorder.keys);
    const panel = wrap.firstElementChild;
    if (section) section.after(panel); else sidebar.querySelector('nav[aria-label="Primary"]')?.prepend(panel);
    wirePanel(sidebar, panel);
    if (focusKey) {
      const item = [...panel.querySelectorAll('.aps-app-order-item')].find((li) => li.dataset.key === focusKey);
      const preferred = item?.querySelector('[data-app-order-move="' + focusDirection + '"]:not([disabled])') || item?.querySelector('[data-app-order-move]:not([disabled])');
      preferred?.focus();
    }
  }
  function closeReorder(sidebar, save) {
    if (!reorder) return;
    const keys = reorder.keys;
    reorder = null;
    if (save === 'save') writeAppOrder(storage, scopeOf(sidebar), keys);
    if (save === 'reset') {
      // Forget the preference and restore the signed host's default order.
      writeAppOrder(storage, scopeOf(sidebar), null);
      applyOrder(sidebar, defaultKeys);
    } else applyOrder(sidebar);
    renderReorder(sidebar);
    sidebar.querySelector('[data-app-order-edit]')?.focus();
  }
  function wirePanel(sidebar, panel) {
    let dragging = null;
    panel.addEventListener('click', (event) => {
      const move = event.target.closest('[data-app-order-move]');
      if (move) {
        const key = move.closest('.aps-app-order-item').dataset.key;
        const from = reorder.keys.indexOf(key), to = from + Number(move.dataset.appOrderMove);
        if (to < 0 || to >= reorder.keys.length) return;
        reorder.keys.splice(to, 0, reorder.keys.splice(from, 1)[0]);
        renderReorder(sidebar, key, move.dataset.appOrderMove);
        return;
      }
      if (event.target.closest('[data-app-order-done]')) closeReorder(sidebar, 'save');
      else if (event.target.closest('[data-app-order-cancel]')) closeReorder(sidebar, 'cancel');
      else if (event.target.closest('[data-app-order-reset]')) closeReorder(sidebar, 'reset');
    });
    panel.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {event.preventDefault();closeReorder(sidebar, 'cancel');}
    });
    const list = panel.querySelector('.aps-app-order-list');
    list.addEventListener('dragstart', (event) => {
      dragging = event.target.closest('.aps-app-order-item');
      if (!dragging) return;
      dragging.classList.add('is-dragging');
      event.dataTransfer.effectAllowed = 'move';
      try {event.dataTransfer.setData('text/plain', dragging.dataset.key);} catch { /* some browsers restrict */ }
    });
    list.addEventListener('dragover', (event) => {
      if (!dragging) return;
      event.preventDefault();
      const after = [...list.querySelectorAll('.aps-app-order-item:not(.is-dragging)')]
        .find((item) => event.clientY < item.getBoundingClientRect().top + item.offsetHeight / 2);
      if (after) list.insertBefore(dragging, after); else list.append(dragging);
    });
    const finish = () => {
      if (!dragging) return;
      dragging.classList.remove('is-dragging');
      const key = dragging.dataset.key;
      dragging = null;
      reorder.keys = [...list.querySelectorAll('.aps-app-order-item')].map((item) => item.dataset.key);
      renderReorder(sidebar, key);
    };
    list.addEventListener('drop', (event) => {event.preventDefault();finish();});
    list.addEventListener('dragend', finish);
  }

  function sync() {
    if (applying) return;
    const sidebar = host.querySelector('.aps-sidebar');
    if (!sidebar) return;
    if (sidebar !== lastSidebar) {
      lastSidebar = sidebar;
      reorder = null;
      defaultKeys = appLinks(sidebar).map(keyOf);
      mountSearch(sidebar);
    } else if (!sidebar.querySelector('#aps-sidebar-board-search')) mountSearch(sidebar);
    // Capture the host's default order whenever it re-renders the app list.
    const current = appLinks(sidebar).map(keyOf);
    if (current.length && !reorder) {
      const saved = orderApplications(current, readAppOrder(storage, scopeOf(sidebar)));
      if (current.join('\n') !== saved.join('\n') || !defaultKeys.length) defaultKeys = current;
      applyOrder(sidebar);
    }
    mountReorderButton(sidebar);
    filter(sidebar);
  }

  host.addEventListener('click', (event) => {
    const edit = event.target.closest('[data-app-order-edit]');
    if (edit) {event.preventDefault();event.stopPropagation();const sidebar = edit.closest('.aps-sidebar');if (sidebar) openReorder(sidebar);}
  }, true);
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
