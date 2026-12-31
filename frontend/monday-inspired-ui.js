/**
 * APSYNTRA CRM — Monday-inspired presentation layer.
 * No extra API, role, workspace membership, or data persistence authority.
 * Never renders fabricated notifications or activity records.
 */
import {mountSidebarTools,mountAccountMenu,mountDashboardSearch} from './shell-navigation.js?v=cp-dash-apps-01-20261205-cp-crm-dropdown-02a2-20261205-ui01a-shell01-cp-crm-sidebar-controls-01-cp-platform-initial-render-01b-cp-shell-06-cp-ws-mgmt-01-cp-ws-teams-14';
import {startDarkAdapter} from './dark-adapter.js?v=cp-dash-dark-01-20261205';
import {lucideMarkup} from './lucide-icons.js?v=cp-crm-topbar-02-20261229';
import {renderNotificationInbox, SOURCE_LABELS} from './notification-inbox-ui.js?v=cp-notify-02-20261225';
import {notificationBadgeCount,notificationTab} from './notification-inbox.js?v=cp-notify-02-20261225';
import {normalizeFeedBadge,newerFeedBadge,renderFeedBadge} from './board-feed-badge.js';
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
  bell: glyph(lucideMarkup('bell')),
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
let feedBadgeSnapshot = null;
let feedScopeKey = null;
let notificationFilter = 'all';
let notificationUnreadOnly = false;
const overlay = document.createElement('div');
overlay.className = 'aps-monday-drawer-backdrop';
overlay.hidden = true;
const drawer = document.createElement('aside');
drawer.className = 'aps-monday-notifications';
drawer.id = 'aps-monday-notifications';
drawer.hidden = true;
drawer.dataset.apsDarkSkip = '';
drawer.setAttribute('role', 'dialog');
drawer.setAttribute('aria-modal', 'true');
drawer.setAttribute('aria-labelledby', 'aps-monday-notifications-title');
// The drawer consumes source-owned notification snapshots from the signed app host.
// CP-NOTIFY-02: minimal panel. Title and tools; All / Mentioned / Assigned to me;
// search with an Unread only switch; grouped cards that open the exact record.
drawer.innerHTML = '<header class="aps-monday-drawer-head aps-notify-head">' +
  '<h2 id="aps-monday-notifications-title">Notifications</h2>' +
  '<div class="aps-notify-head-tools">' +
  '<button type="button" class="aps-notify-icon" data-notify-refresh aria-label="Refresh notifications" title="Refresh">' + glyph(lucideMarkup('refresh-cw')) + '</button>' +
  '<details class="aps-notify-more"><summary class="aps-notify-icon" aria-label="More notification options" title="More">' + glyph(lucideMarkup('ellipsis')) + '</summary>' +
  '<div class="aps-notify-menu" role="group" aria-label="Notification options">' +
  '<button type="button" data-notify-settings>' + glyph(lucideMarkup('settings')) + 'Notification settings</button>' +
  '<button type="button" data-notify-mark-all>' + glyph(lucideMarkup('check')) + 'Mark all as read</button>' +
  '<button type="button" data-aps-board-update-feed>' + glyph(lucideMarkup('inbox')) + 'Open Update Feed</button>' +
  '<label class="aps-notify-menu-field"><span>Show from</span><select name="aps-inbox-source" data-aps-select-native data-notify-source-filter aria-label="Filter by application">' +
  '<option value="all">All applications</option>' + Object.entries(SOURCE_LABELS).map(([id,label]) =>
    '<option value="' + id + '">' + label + '</option>').join('') + '</select></label></div></details>' +
  '<span class="aps-notify-divider" aria-hidden="true"></span>' +
  '<button type="button" class="aps-monday-close aps-notify-icon" data-aps-monday-close aria-label="Close notifications">' + glyph(lucideMarkup('x')) + '</button></div></header>' +
  '<div class="aps-monday-notification-tabs" role="tablist" aria-label="Notification filters">' +
  '<button type="button" role="tab" data-aps-monday-filter="all" aria-selected="true">All</button>' +
  '<button type="button" role="tab" data-aps-monday-filter="mentioned" aria-selected="false" tabindex="-1">Mentioned</button>' +
  '<button type="button" role="tab" data-aps-monday-filter="assigned" aria-selected="false" tabindex="-1" title="Approvals and assignments waiting on you">Assigned to me</button></div>' +
  '<div class="aps-notify-toolbar"><div class="aps-notify-search" role="search">' + glyph(lucideMarkup('search')) +
  '<input type="search" id="aps-notify-search" name="aps-notify-search" data-aps-notify-search data-aps-search-native placeholder="Search notifications by people, boards, and more…" aria-label="Search notifications" autocomplete="off"/></div>' +
  '<label class="aps-notify-switch"><input type="checkbox" role="switch" id="aps-notify-unread-only" name="aps-notify-unread-only" data-notify-unread-only/><span aria-hidden="true"></span>Unread only</label></div>' +
  '<div role="status" data-notify-feedback hidden></div>' +
  '<p class="aps-notify-search-empty" data-aps-notify-search-empty role="status" hidden>No notifications match these filters. ' +
  '<button type="button" data-notify-clear>Clear filters</button></p>' +
  '<section class="aps-monday-notification-body" role="tabpanel" id="aps-inbox-panel" tabindex="0">' +
  '<div class="aps-monday-notification-empty"><h3>Loading notifications</h3>' +
  '<p>Signed application notifications will appear here.</p></div></section>';
document.body.append(overlay, drawer);
const inboxPanel = drawer.querySelector('#aps-inbox-panel');
const feedback = drawer.querySelector('[data-notify-feedback]');
for (const tab of drawer.querySelectorAll('[data-aps-monday-filter]')) {
  tab.id = 'aps-inbox-' + tab.dataset.apsMondayFilter;
  tab.setAttribute('aria-controls', inboxPanel.id);
  tab.append(document.createElement('span'));
}
inboxPanel.setAttribute('aria-labelledby', 'aps-inbox-all');

function notifyFeedback(message = '') {
  feedback.textContent = message;
  feedback.hidden = !message;
}
function setRefreshing(busy) {
  const refresh = drawer.querySelector('[data-notify-refresh]');
  if (busy && document.activeElement === refresh) inboxPanel.focus({preventScroll:true});
  refresh.disabled = busy;
  inboxPanel.setAttribute('aria-busy', String(busy));
}
function requestRefresh() {
  setRefreshing(true);
  notifyFeedback();
  window.dispatchEvent(new CustomEvent('apsyntra:notifications:refresh'));
}
drawer.addEventListener('click', event => {
  if (event.target.closest('[data-notify-refresh]')) requestRefresh();
  if (event.target.closest('[data-notify-settings]')) { drawer.querySelector('[data-aps-monday-close]')?.click(); window.dispatchEvent(new CustomEvent('apsyntra:notifications:settings')); }
  const markAll = event.target.closest('[data-notify-mark-all]');
  if (markAll && !markAll.disabled) {
    markAll.disabled = true;
    markAll.closest('details')?.removeAttribute('open');
    notifyFeedback('Marking all as read…');
    window.dispatchEvent(new CustomEvent('apsyntra:notifications:mark-all-read'));
  }
  if (event.target.closest('[data-notify-clear]')) {
    drawer.querySelector('[data-aps-notify-search]').value = '';
    drawer.querySelector('[data-notify-source-filter]').value = 'all';
    setUnreadOnly(false);
    setFilter('all');
    filterNotifications();
    drawer.querySelector('[data-aps-notify-search]').focus();
  }
});
drawer.addEventListener('change', event => {
  if (event.target.matches('[data-notify-source-filter]')) filterNotifications();
  if (event.target.matches('[data-notify-unread-only]')) setUnreadOnly(event.target.checked);
});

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
    // Themed by the shell's own light/dark tokens; keep the dark adapter off these symbols.
    tools.setAttribute('data-aps-dark-skip', '');
    tools.innerHTML = '<button type="button" class="aps-monday-top-icon" data-aps-monday-activity title="Board activity history" aria-label="Board activity history">' +
      icons.history + '</button>' +
      '<button type="button" class="aps-monday-top-icon" data-aps-board-update-feed title="Update Feed" aria-label="Update Feed">'+glyph(lucideMarkup('inbox'))+'</button>' +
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
  renderFeedBadge(document,feedBadgeSnapshot);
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
  for(const button of app?.querySelectorAll('[data-aps-monday-notifications]')||[])button.setAttribute('aria-expanded','false');
  if (restoreFocus && trigger?.isConnected) trigger.focus();
  trigger = null;
}
let lastMarkup = '';
function renderUnifiedNotifications() {
  if (drawer.hidden && notificationSnapshot) return;
  const html = renderNotificationInbox(notificationSnapshot, {filter: notificationFilter, unreadOnly: notificationUnreadOnly});
  if (html === lastMarkup) return;
  lastMarkup = html;
  const expanded = inboxPanel.querySelector('details')?.open;
  const focused = document.activeElement;
  const hadFocus = inboxPanel.contains(focused);
  const id = focused?.dataset.notificationOpen || focused?.dataset.notificationRead;
  const scroll = inboxPanel.scrollTop;
  inboxPanel.innerHTML = html;
  const health = inboxPanel.querySelector('details');
  if (expanded && health) health.open = true;
  if (hadFocus) {
    const replacement = id ? [...inboxPanel.querySelectorAll('button')].find(button =>
      (button.dataset.notificationRead || button.dataset.notificationOpen) === id &&
      Boolean(button.dataset.notificationRead) === Boolean(focused.dataset.notificationRead)) :
      focused.tagName === 'SUMMARY' && health?.querySelector('summary');
    (replacement || inboxPanel).focus({preventScroll:true});
  }
  inboxPanel.scrollTop = scroll;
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
  const items = Array.isArray(snapshot?.items) ? snapshot.items : [];
  const counts = {all: items.filter(item => item.isUnread || item.requiresAction).length,
    mentioned: items.filter(item => notificationTab(item) === 'mentioned' && item.isUnread).length,
    assigned: items.filter(item => notificationTab(item) === 'assigned' && (item.isUnread || item.requiresAction)).length};
  const markAll = drawer.querySelector('[data-notify-mark-all]');
  if (markAll) markAll.disabled = !items.some(item => item.isUnread && !item.requiresAction);
  for (const tab of drawer.querySelectorAll('[data-aps-monday-filter]')) {
    const count = counts[tab.dataset.apsMondayFilter];
    tab.lastElementChild.textContent = snapshot && count ? String(count) : '';
    tab.lastElementChild.title = count ? count + ' new' + (partialCounts ? ' in current results' : '') : '';
  }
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
function setUnreadOnly(value) {
  notificationUnreadOnly = value === true;
  const toggle = drawer.querySelector('[data-notify-unread-only]');
  if (toggle) toggle.checked = notificationUnreadOnly;
  inboxPanel.scrollTop = 0;
  renderUnifiedNotifications();
}
function setFilter(value) {
  if (!['all', 'mentioned', 'assigned'].includes(value)) return;
  if (notificationFilter !== value) inboxPanel.scrollTop = 0;
  notificationFilter = value;
  inboxPanel.setAttribute('aria-labelledby', 'aps-inbox-' + value);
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
  renderUnifiedNotifications();
  requestRefresh();
}
// Mobile surfaces can be recreated by navigation; project the existing signed badge without fetching.
window.addEventListener('apsyntra:notifications:surface',()=>{updateNotificationBadge(notificationSnapshot);renderFeedBadge(document,feedBadgeSnapshot);});
window.addEventListener('apsyntra:boards:feed-scope',event=>{
  const scope=typeof event.detail==='string'?event.detail:'';
  if(scope===feedScopeKey)return;
  feedScopeKey=scope;feedBadgeSnapshot=null;renderFeedBadge(document,null);
});
window.addEventListener('apsyntra:boards:feed-badge',event=>{
  const row=event.detail;const next=normalizeFeedBadge(row,row?.workspaceId,row?.userId);
  const expected=feedScopeKey??(notificationSnapshot?notificationSnapshot.userId+'|'+notificationSnapshot.workspaceId:null);
  if(!next||expected!==null&&expected!==next.userId+'|'+next.workspaceId)return;
  feedBadgeSnapshot=newerFeedBadge(feedBadgeSnapshot,next);renderFeedBadge(document,feedBadgeSnapshot);
});
window.addEventListener('apsyntra:notifications:update', (event) => {
  setRefreshing(false);
  notifyFeedback();
  for (const button of inboxPanel.querySelectorAll('[data-notification-read]:disabled')) button.disabled = false;
  notificationSnapshot = event.detail || null;
  const next=normalizeFeedBadge(notificationSnapshot?.feedBadge,notificationSnapshot?.workspaceId,notificationSnapshot?.userId);
  if(next&&(feedScopeKey===null||feedScopeKey===next.userId+'|'+next.workspaceId))feedBadgeSnapshot=newerFeedBadge(feedBadgeSnapshot,next);
  else if(!notificationSnapshot||feedBadgeSnapshot?.workspaceId!==notificationSnapshot.workspaceId||feedBadgeSnapshot?.userId!==notificationSnapshot.userId||notificationSnapshot.failedSources?.includes('boards'))feedBadgeSnapshot=null;
  renderFeedBadge(document,feedBadgeSnapshot);
  updateNotificationBadge(notificationSnapshot);
  renderUnifiedNotifications();
});
window.addEventListener('apsyntra:notifications:reset', () => {
  closeNotifications(false);
  setRefreshing(false);
  notifyFeedback();
  drawer.querySelector('[data-aps-notify-search]').value = '';
  drawer.querySelector('[data-notify-source-filter]').value = 'all';
  notificationUnreadOnly = false;
  drawer.querySelector('[data-notify-unread-only]').checked = false;
  notificationSnapshot = null;
  feedScopeKey='';feedBadgeSnapshot = null;renderFeedBadge(document,null);
  setFilter('all');
  updateNotificationBadge(null);
  renderUnifiedNotifications();
});
window.addEventListener('apsyntra:notifications:error', (event) => {
  setRefreshing(false);
  for (const button of inboxPanel.querySelectorAll('[data-notification-read]:disabled')) button.disabled = false;
  notifyFeedback(typeof event.detail?.message === 'string' ? event.detail.message :
    'A notification action could not be completed.');
});
document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-aps-board-update-feed], [data-aps-monday-notifications], [data-aps-monday-activity], [data-aps-monday-theme-toggle], [data-aps-monday-close], [data-aps-monday-filter], [data-notification-open], [data-notification-read]');
  if (!target) return;
  if(target.hasAttribute('data-aps-board-update-feed')){closeNotifications(false);document.dispatchEvent(new CustomEvent('apsyntra:boards:feed'));return;}
  if (target.hasAttribute('data-aps-monday-close')) closeNotifications();
  if (target.hasAttribute('data-aps-monday-notifications')) {
    if (drawer.hidden) openNotifications(target); else closeNotifications();
  }
  if (target.hasAttribute('data-aps-monday-theme-toggle')) setTheme(theme === 'dark' ? 'light' : 'dark');
  if (target.hasAttribute('data-aps-monday-filter')) setFilter(target.dataset.apsMondayFilter);
  if (target.hasAttribute('data-notification-open')) {
    const item = notificationSnapshot?.items?.find((row) => row.id === target.dataset.notificationOpen);
    if (item) {
      // Opening a notification reads it, as in the source application.
      if (item.isUnread && !item.requiresAction) window.dispatchEvent(new CustomEvent('apsyntra:notifications:mark-read', {detail: item}));
      window.dispatchEvent(new CustomEvent('apsyntra:notifications:open', {detail: item}));
      closeNotifications(false);
    }
  }
  if (target.hasAttribute('data-notification-read')) {
    const item = notificationSnapshot?.items?.find((row) => row.id === target.dataset.notificationRead);
    if (item && item.isUnread && !item.requiresAction) {
      if (document.activeElement === target) {
        target.closest('li').querySelector('[data-notification-open]').focus({preventScroll:true});
      }
      target.disabled = true;
      notifyFeedback('Updating read status…');
      window.dispatchEvent(new CustomEvent('apsyntra:notifications:mark-read', {detail: item}));
    }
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
  const source = drawer.querySelector('[data-notify-source-filter]').value;
  let shown = 0, total = 0;
  for (const item of drawer.querySelectorAll('.aps-monday-notification-body li[data-notify-text]')) {
    total++;
    const match = (source === 'all' || item.dataset.notifySource === source) && (!query || item.dataset.notifyText.includes(query));
    item.hidden = !match;
    if (match) shown++;
  }
  for (const group of drawer.querySelectorAll('.aps-monday-notification-body .tt-notify-group')) {
    group.hidden = !group.querySelector('li[data-notify-text]:not([hidden])');
  }
  const empty = drawer.querySelector('[data-aps-notify-search-empty]');
  if (empty) empty.hidden = !((query || source !== 'all') && total && !shown);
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
  const items = [...drawer.querySelectorAll('button:not([disabled]):not([hidden]), a[href], input:not([disabled]), select, summary, [role=tabpanel]')].filter(node => node.tabIndex >= 0 && node.offsetParent !== null);
  if (!items.length) return;
  const first = items[0], last = items[items.length - 1];
  if (!drawer.contains(document.activeElement)) {event.preventDefault();first.focus();return;}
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
// CP-SHELL-06: personal board sections are replaced by the workspace Content tree (sidebar-content-ui.js).
mountAccountMenu(app, {getTheme: () => theme, setTheme});
app?.addEventListener('apsyntra:appearance', event => setTheme(event.detail));
mountDashboardSearch(app);
