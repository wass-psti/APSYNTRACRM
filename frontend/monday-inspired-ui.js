/**
 * APSYNTRA CRM — Monday-inspired presentation layer.
 * No extra API, role, workspace membership, or data persistence authority.
 * Never renders fabricated notifications or activity records.
 */
import {mountSidebarTools,mountAccountMenu,mountDashboardSearch} from './shell-navigation.js?v=cp-dash-apps-01-20261205-cp-crm-dropdown-02a2-20261205-ui01a';
import {mountBoardNavigationSections} from './board-navigation-sections.js?v=cp-crm-board-nav-02a-20261205';
import {startDarkAdapter} from './dark-adapter.js?v=cp-dash-dark-01-20261205';
import {renderNotificationInbox} from './notification-inbox-ui.js?v=cp-crm-notifications-01a6-20261211-ui01a';
import {notificationBadgeCount} from './notification-inbox.js';
const app = document.getElementById('app');
const THEME_KEY = 'apsyntra.monday-ui-theme';
const allowedThemes = new Set(['dark', 'light']);
let theme = 'light';
try {
  const stored = localStorage.getItem(THEME_KEY);
  if (allowedThemes.has(stored)) theme = stored;
} catch { /* Private-mode storage may be unavailable. */ }
document.documentElement.dataset.apsMondayTheme = theme;
// CP-CRM-DARK-X-01: complete dark mode for screens whose styles hard-code light colours.
startDarkAdapter(document, {cssHref: new URL('./dark-adapter.css?v=cp-dash-dark-01-20261205', import.meta.url).href});

const glyph = (path) => '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
const icons = {
  grid: glyph('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'),
  boards: glyph('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M10 10v10"/>'),
  clock: glyph('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  settings: glyph('<circle cx="12" cy="12" r="3"/><path d="M4.4 9.4 3 12l1.4 2.6 2.5.5 1.4 2.2L11 19h2l2.7-1.7 1.4-2.2 2.5-.5L21 12l-1.4-2.6-2.5-.5-1.4-2.2L13 5h-2L8.3 6.7 6.9 8.9z"/>'),
  bell: glyph('<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>'),
  sun: glyph('<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>'),
  moon: glyph('<path d="M20.5 14.4A8.5 8.5 0 0 1 9.6 3.5 8.5 8.5 0 1 0 20.5 14.4z"/>'),
  history: glyph('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>')
};
const links = [
  {href:'#/overview', label:'Workspace', icon:'grid'},
  {href:'#/boards', label:'Boards', icon:'boards'},
  {href:'#/time-tracker', label:'TimeTracker', icon:'clock'},
  {href:'#/settings', label:'Settings', icon:'settings'}
];
const railMarkup =
  '<nav class="aps-monday-rail-nav" aria-label="Quick navigation">' +
  links.map(link => '<a class="aps-monday-rail-link" href="' + link.href +
    '" data-aps-monday-link title="' + link.label + '" aria-label="' + link.label +
    '">' + icons[link.icon] + '<span>' + link.label + '</span></a>').join('') + '</nav>';

let trigger = null;
let notificationSnapshot = null;
let notificationFilter = 'all';
const overlay = document.createElement('div');
overlay.className = 'aps-monday-drawer-backdrop';
overlay.hidden = true;
const drawer = document.createElement('aside');
drawer.className = 'aps-monday-notifications';
drawer.id = 'aps-monday-notifications';
drawer.hidden = true;
drawer.setAttribute('role', 'dialog');
drawer.setAttribute('aria-modal', 'true');
drawer.setAttribute('aria-labelledby', 'aps-monday-notifications-title');
// The drawer consumes source-owned notification snapshots from the signed app host.
drawer.innerHTML = '<header class="aps-monday-drawer-head"><div class="aps-notify-head-copy"><h2 id="aps-monday-notifications-title">Notifications</h2>' +
  '<p>Application updates, unread messages and approvals.</p></div>' +
  '<button type="button" class="aps-monday-close" data-aps-monday-close aria-label="Close notifications">×</button></header>' +
  '<div class="aps-notify-search" role="search"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>' +
  '<input type="search" id="aps-notify-search" name="aps-notify-search" data-aps-notify-search data-aps-search-native placeholder="Search notifications…" aria-label="Search notifications" autocomplete="off"/></div>' +
  '<p class="aps-notify-search-empty" data-aps-notify-search-empty role="status" hidden>No notifications match this search.</p>' +
  '<div class="aps-monday-notification-tabs" role="tablist" aria-label="Notification filters">' +
  '<button type="button" role="tab" data-aps-monday-filter="all" aria-selected="true">All</button>' +
  '<button type="button" role="tab" data-aps-monday-filter="unread" aria-selected="false" tabindex="-1">Unread</button>' +
  '<button type="button" role="tab" data-aps-monday-filter="action" aria-selected="false" tabindex="-1">Action required</button></div>' +
  '<section class="aps-monday-notification-body" role="tabpanel" aria-live="polite">' +
  '<div class="aps-monday-notification-empty"><h3>Loading notifications</h3>' +
  '<p>Signed application notifications will appear here.</p></div></section>';
document.body.append(overlay, drawer);

function updateLinks() {
  const hash = window.location.hash || '#/overview';
  for (const link of app.querySelectorAll('[data-aps-monday-link]')) {
    const href = link.getAttribute('href');
    const active = href === '#/boards' ? hash.startsWith('#/boards') :
      href === '#/time-tracker' ? hash.startsWith('#/time-tracker') :
      hash === href;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  const activity = app.querySelector('[data-aps-monday-activity]');
  if (activity) {
    activity.hidden = !hash.startsWith('#/boards/');
    activity.setAttribute('aria-hidden', String(activity.hidden));
  }
}
function updateThemeButton() {
  const button = app.querySelector('[data-aps-monday-theme-toggle]');
  if (!button) return;
  const next = theme === 'dark' ? 'light' : 'dark';
  button.innerHTML = theme === 'dark' ? icons.sun : icons.moon;
  button.setAttribute('aria-label', 'Switch to ' + next + ' appearance');
  button.title = 'Switch to ' + next + ' appearance';
  button.setAttribute('aria-pressed', String(theme === 'dark'));
}
function mountShell() {
  const shell = app?.querySelector(':scope > .shell');
  if (!shell) {
    closeNotifications(false);
    return;
  }
  shell.querySelector('.aps-sidebar .ws02-sidebar-action')?.remove();
  shell.querySelector('.aps-sidebar .side-bottom')?.remove();
  const actions = shell.querySelector('.topbar .top-actions');
  if (actions && !actions.querySelector('.aps-monday-top-tools')) {
    const tools = document.createElement('div');
    tools.className = 'aps-monday-top-tools';
    tools.innerHTML = '<button type="button" class="aps-monday-top-icon" data-aps-monday-activity title="Board activity history" aria-label="Board activity history">' +
      icons.history + '</button>' +
      '<button type="button" class="aps-monday-top-icon" data-aps-monday-notifications aria-haspopup="dialog" aria-controls="aps-monday-notifications" aria-expanded="false" title="Notifications">' +
      icons.bell + '</button>';
    // Theme is changed from the account menu (avatar); no separate top-bar toggle.
    const avatar = actions.querySelector('.top-avatar');
    if (avatar) actions.insertBefore(tools, avatar);
    else actions.append(tools);
  }
  updateThemeButton();
  updateLinks();
  updateNotificationBadge(notificationSnapshot);
}
function setTheme(next) {
  if (!allowedThemes.has(next)) return;
  theme = next;
  document.documentElement.dataset.apsMondayTheme = theme;
  try { localStorage.setItem(THEME_KEY, theme); } catch { /* Preference is optional. */ }
  updateThemeButton();
}
function closeNotifications(restoreFocus = true) {
  if (drawer.hidden) return;
  drawer.hidden = true;
  overlay.hidden = true;
  app?.querySelector('[data-aps-monday-notifications]')?.setAttribute('aria-expanded', 'false');
  if (restoreFocus && trigger?.isConnected) trigger.focus();
  trigger = null;
}
function renderUnifiedNotifications() {
  const body = drawer.querySelector('.aps-monday-notification-body');
  if (!body) return;
  body.innerHTML = renderNotificationInbox(notificationSnapshot, {filter: notificationFilter});
}
function updateNotificationBadge(snapshot) {
  const unreadCount = Number.isSafeInteger(snapshot?.unreadCount) ? snapshot.unreadCount : 0;
  const pendingCount = Number.isSafeInteger(snapshot?.pendingCount) ? snapshot.pendingCount : 0;
  const badgeCount = notificationBadgeCount(unreadCount + pendingCount);
  const failedCount = Array.isArray(snapshot?.failedSources) ? snapshot.failedSources.length : 0;
  const partialCounts = failedCount > 0 ||
    (Array.isArray(snapshot?.sources) && snapshot.sources.some((source) => source.countsPartial === true));
  const countScope = partialCounts ? ' in current source results' : '';
  const label = 'Notifications' + (unreadCount ? ', ' + unreadCount + ' unread' + countScope : '') +
    (pendingCount ? ', ' + pendingCount + ' need action' + countScope : '') +
    (failedCount ? ', ' + failedCount + ' source' + (failedCount === 1 ? '' : 's') + ' unavailable' : '');
  for (const button of document.querySelectorAll('[data-aps-monday-notifications]')) {
    let badgeElement = button.querySelector('.tt-notify-badge');
    if (!badgeCount) badgeElement?.remove();
    else {
      if (!badgeElement) {
        badgeElement = document.createElement('span');
        badgeElement.className = 'tt-notify-badge';
        badgeElement.setAttribute('aria-hidden', 'true');
        button.append(badgeElement);
      }
      badgeElement.textContent = badgeCount;
    }
    button.setAttribute('aria-label', label);
    button.title = label;
  }
}
function setFilter(value) {
  if (!['all', 'unread', 'action'].includes(value)) return;
  notificationFilter = value;
  for (const tab of drawer.querySelectorAll('[data-aps-monday-filter]')) {
    const selected = tab.dataset.apsMondayFilter === value;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  }
  renderUnifiedNotifications();
}
function openNotifications(button) {
  trigger = button;
  drawer.hidden = false;
  overlay.hidden = false;
  button.setAttribute('aria-expanded', 'true');
  drawer.querySelector('[data-aps-monday-close]')?.focus();
  window.dispatchEvent(new CustomEvent('apsyntra:notifications:refresh'));
}
window.addEventListener('apsyntra:notifications:update', (event) => {
  notificationSnapshot = event.detail || null;
  updateNotificationBadge(notificationSnapshot);
  renderUnifiedNotifications();
});
window.addEventListener('apsyntra:notifications:reset', () => {
  notificationSnapshot = null;
  updateNotificationBadge(null);
  renderUnifiedNotifications();
});
window.addEventListener('apsyntra:notifications:error', (event) => {
  const body = drawer.querySelector('.aps-monday-notification-body');
  if (!body) return;
  const message = typeof event.detail?.message === 'string'
    ? event.detail.message
    : 'A notification action could not be completed.';
  const notice = document.createElement('div');
  notice.className = 'tt-notify-summary';
  notice.setAttribute('role', 'status');
  const chip = document.createElement('span');
  chip.className = 'tt-notify-chip';
  chip.textContent = message;
  notice.append(chip);
  body.prepend(notice);
});
document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-aps-monday-notifications], [data-aps-monday-activity], [data-aps-monday-theme-toggle], [data-aps-monday-close], [data-aps-monday-filter], [data-notification-open], [data-notification-read]');
  if (!target) return;
  if (target.hasAttribute('data-aps-monday-close')) closeNotifications();
  if (target.hasAttribute('data-aps-monday-notifications')) {
    if (drawer.hidden) openNotifications(target); else closeNotifications();
  }
  if (target.hasAttribute('data-aps-monday-theme-toggle')) setTheme(theme === 'dark' ? 'light' : 'dark');
  if (target.hasAttribute('data-aps-monday-filter')) setFilter(target.dataset.apsMondayFilter);
  if (target.hasAttribute('data-notification-open')) {
    const item = notificationSnapshot?.items?.find((row) => row.id === target.dataset.notificationOpen);
    if (item) {
      window.dispatchEvent(new CustomEvent('apsyntra:notifications:open', {detail: item}));
      closeNotifications(false);
    }
  }
  if (target.hasAttribute('data-notification-read')) {
    const item = notificationSnapshot?.items?.find((row) => row.id === target.dataset.notificationRead);
    if (item) window.dispatchEvent(new CustomEvent('apsyntra:notifications:mark-read', {detail: item}));
  }
  if (target.hasAttribute('data-aps-monday-activity')) {
    const boardAction = app?.querySelector('.main-content [data-action="board-activity"]');
    if (boardAction) boardAction.click(); // Reuses existing signed event reader.
  }
});
overlay.addEventListener('click', () => closeNotifications());
function filterNotifications() {
  const input = drawer.querySelector('[data-aps-notify-search]');
  const query = (input?.value || '').trim().toLowerCase();
  let shown = 0, total = 0;
  for (const item of drawer.querySelectorAll('.aps-monday-notification-body li[data-notify-text]')) {
    total++;
    const match = !query || item.dataset.notifyText.includes(query);
    item.hidden = !match;
    if (match) shown++;
  }
  for (const group of drawer.querySelectorAll('.aps-monday-notification-body .tt-notify-group')) {
    group.hidden = !group.querySelector('li[data-notify-text]:not([hidden])');
  }
  const empty = drawer.querySelector('[data-aps-notify-search-empty]');
  if (empty) empty.hidden = !(query && total && !shown);
}
drawer.addEventListener('input', (event) => {
  if (event.target.matches?.('[data-aps-notify-search]')) filterNotifications();
});
// The approvals list is replaced when it refreshes; keep the active search applied.
new MutationObserver(filterNotifications).observe(drawer.querySelector('.aps-monday-notification-body'), {childList: true});
document.addEventListener('keydown', (event) => {
  if (drawer.hidden) return;
  if (event.key === 'Escape') {event.preventDefault();closeNotifications();return;}
  if (event.target.matches?.('[data-aps-monday-filter]')) {
    const tabs = [...drawer.querySelectorAll('[data-aps-monday-filter]')];
    const index = tabs.indexOf(event.target);
    const targets = new Map([
      ['ArrowRight', (index + 1) % tabs.length],
      ['ArrowLeft', (index + tabs.length - 1) % tabs.length],
      ['Home', 0], ['End', tabs.length - 1]
    ]);
    if (targets.has(event.key)) {
      event.preventDefault();
      const next = tabs[targets.get(event.key)];
      setFilter(next.dataset.apsMondayFilter);
      next.focus();
      return;
    }
  }
  if (event.key !== 'Tab') return;
  const items = [...drawer.querySelectorAll('button:not([disabled]):not([hidden]), a[href], input:not([disabled])')].filter(node => node.tabIndex >= 0 && node.offsetParent !== null);
  if (!items.length) return;
  const first = items[0], last = items[items.length - 1];
  if (event.shiftKey && document.activeElement === first) {event.preventDefault();last.focus();}
  else if (!event.shiftKey && document.activeElement === last) {event.preventDefault();first.focus();}
});
window.addEventListener('hashchange', () => {
  closeNotifications(false);
  queueMicrotask(updateLinks);
});
if (app) {
  const observer = new MutationObserver(mountShell);
  observer.observe(app, {childList:true});
  mountShell();
}

/* APSYNTRA_SIDEBAR_V3 */
(() => {
  const host = document.getElementById('app');
  let lastSidebar = null;

  function mount() {
    const sidebar = host?.querySelector('.aps-sidebar');
    if (!sidebar || sidebar === lastSidebar) return;
    lastSidebar = sidebar;

    // Remove previously added popup-search controls
    sidebar.querySelectorAll(
      '.sidebar-search-slot, .aps-inline-board-search, [data-global-search-open]'
    ).forEach(el => el.remove());

    // Sidebar search (apps + boards) and app ordering live in shell-navigation.js.
    // Workspace/board creation from the sidebar is intentionally not offered.
    sidebar.querySelector('.aps-workspace-add-board')?.remove();

    // The signed host owns navigation and capabilities. Rename only the
    // Overview label; never prune native applications or CRM Admin actions.
    const overview = sidebar.querySelector('nav[aria-label="Primary"] a[href="#/overview"]');
    if (overview) {
      const label = overview.querySelector('.nav-label');
      if (label) label.textContent = 'Dashboard';
      overview.setAttribute('aria-label', 'Dashboard');
      overview.title = 'Dashboard';
    }

    // Keep existing host navigation and board catalog intact
    sidebar.querySelector('.ws02-sidebar-action')?.remove();
    sidebar.querySelector('.side-bottom')?.remove();

    const heading = sidebar.querySelector('.sidebar-recent-heading');
    if (heading?.firstChild) heading.firstChild.textContent = 'Boards';

  }

  // Global search owns Cmd/Ctrl+K. Sidebar filtering remains available by click.
  if (!host) return;

  const observer = new MutationObserver(() => {
    const current = host.querySelector('.aps-sidebar');
    if (current !== lastSidebar) mount();
  });

  observer.observe(host, {childList: true, subtree: true});
  mount();
})();

/* CP-SHELL-01: sidebar app search + ordering, and the account menu. */
mountSidebarTools(app);
mountBoardNavigationSections(app);
mountAccountMenu(app, {getTheme: () => theme, setTheme});
mountDashboardSearch(app);
