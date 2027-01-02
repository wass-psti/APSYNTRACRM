/**
 * APSYNTRA mobile destination shell.
 * Presentation only: the authenticated host remains the source of routes,
 * workspace-scoped boards, permissions, session state, and application content.
 * No sample users, synthetic activity, API calls, or navigation remapping.
 * Pins and visits come from favorites.js, which owns their storage.
 */
import {LUCIDE_ICON_NAMES,lucideMarkup} from './lucide-icons.js?v=cp-crm-icon-01d-20261204';
import {favorites,favoriteRef,FAVORITES_EVENT} from './favorites.js?v=cp-crm-favorites-01';

const root = document.getElementById('app');
const HOME = '#/overview';
const MOBILE_ICON_ALIASES = Object.freeze({
  'order-intake':'clipboard-list', home:'house', grid:'layout-dashboard',
  search:'search', star:'star', settings:'settings', arrow:'arrow-left',
  open:'arrow-right', clock:'clock', board:'columns-3', briefcase:'briefcase'
});
function svg(kind,size=22){
  const requested=Object.hasOwn(MOBILE_ICON_ALIASES,kind)?MOBILE_ICON_ALIASES[kind]:String(kind||'');
  const name=LUCIDE_ICON_NAMES.includes(requested)?requested:'columns-3';
  return '<svg class="apsm-lucide-icon lucide lucide-'+name+
    '" data-lucide-icon="'+name+'" viewBox="0 0 24 24" width="'+size+'" height="'+size+
    '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" '+
    'stroke-linejoin="round" aria-hidden="true" focusable="false">'+lucideMarkup(name)+'</svg>';
}
const escapeHtml = text => String(text ?? '').replace(/[&<>"']/g, char =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function workspaceSwitchButton(workspace, placement) {
  const label = 'Switch workspace';
  const title = label + ' — ' + workspace;
  const home = placement === 'home';
  return '<button type="button" class="apsm-workspace-switch ' +
    (home ? 'apsm-workspace-switch-home' : 'apsm-workspace-switch-header') +
    '" data-action="ws01-open" aria-haspopup="dialog" aria-label="' +
    label + '. Current workspace: ' + escapeHtml(workspace) + '" title="' +
    escapeHtml(title) + '">' +
    '<span class="apsm-workspace-switch-icon">' + (home ? svg('grid', 24) : svg('briefcase', 16)) + '</span>' +
    (home ? '<span class="apsm-workspace-switch-label"><strong>Workspaces</strong><small>' + escapeHtml(workspace) + '</small></span>' +
      '<span class="apsm-round" aria-hidden="true">' + svg('open', 20) + '</span>' :
      '<span class="apsm-workspace-switch-label">Switch</span>') + '</button>';
}
// The desktop topbar is intentionally hidden on mobile. Reuse the same
// signed notification surface rather than creating a second inbox or poll.
function mobileNotificationButton() {
  return '<button type="button" class="apsm-notification" data-aps-monday-notifications aria-haspopup="dialog" aria-controls="aps-monday-notifications" aria-expanded="false" aria-label="Notifications" title="Notifications">'+svg('bell',20)+'</button>';
}
function mobileFeedButton(){
  return '<button type="button" class="apsm-notification apsm-feed" data-aps-board-update-feed aria-label="Update Feed" title="Update Feed">'+svg('message-circle',20)+'</button>';
}
// Mobile destination headers intentionally hide the desktop account dropdown.
function mobileProfileButton(){
  return '<a href="#/settings" class="apsm-notification apsm-profile" data-aps-dark-skip data-action="profile-settings-open" aria-haspopup="dialog" aria-label="Open account settings" title="Open account settings">'+svg('user-round',20)+'</a>';
}
function synchronizeNotificationSurface(){
  window.dispatchEvent(new CustomEvent('apsyntra:notifications:surface'));
}
const safeRoute = href => typeof href === 'string' &&
  /^#\/[a-zA-Z0-9_+.%/?=&-]+$/.test(href) && href.length < 400;
const path = () => (location.hash || HOME).split('?')[0].replace(/\/$/, '') || HOME;
const isHome = () => [HOME, '#', '#/'].includes(path());
const homeSection = () => isHome() &&
  new URLSearchParams((location.hash || HOME).split('?')[1] || '').get('section') === 'favorites'
  ? 'favorites' : 'home';
const mobileViewport = window.matchMedia('(max-width: 810px)');
const mobile = () => mobileViewport.matches;

// Pins and visits are shown only for links the signed navigation renders now.
let lastShell = null;
let lastContext = '';
let searchText = '';
let catalogScope = 'all';
const renderedCatalogs = new WeakMap();
let renderQueued = false;
let clockSnapshot = null;
let clockShell = null;
let clockTimer = null;
function stopHomeClock(){if(clockTimer!==null)clearInterval(clockTimer);clockTimer=null;}
function updateHomeElapsed(){const el=root.querySelector('.apsm-clock-elapsed');if(!el||!clockSnapshot?.clockIn)return;const secs=Math.max(0,Math.floor((Date.now()-Date.parse(clockSnapshot.clockIn))/1000));if(!Number.isFinite(secs))return;el.textContent=[Math.floor(secs/3600),Math.floor(secs/60)%60,secs%60].map(n=>String(n).padStart(2,'0')).join(':');}
function clockCard(items){
  const tt=items.apps.find(item=>/time.?tracker/i.test(item.label));
  if(!tt||!isHome()||homeSection()==='favorites')return '';
  const s=clockSnapshot,active=s?.status==='active';
  const label=active?'Active':s?.status==='idle'?'Not clocked in':s?.status==='ojt'?'Shared login':s?.status==='pending'?'Needs verification':s?.status==='unavailable'?'Unavailable':'Checking…';
  const action=s?.status==='pending'?'Verify session':s?.status==='ojt'?'Select intern':s?.writeReady?(active?'End session':'Clock in'):'Open TimeTracker';
  return '<section class="apsm-clock-card" data-status="'+escapeHtml(s?.status||'loading')+'" aria-label="TimeTracker quick access">'+
    '<div><span>TimeTracker</span><span class="apsm-clock-badge">'+label+'</span></div>'+
    '<strong>'+(active?'Clocked in · <span class="apsm-clock-elapsed">—</span>':s?.status==='idle'?'Ready for your shift':s?.status==='ojt'?'Choose your name':s?.status==='pending'?'Check the signed attendance record':'Attendance status')+'</strong>'+
    '<a href="'+escapeHtml(tt.href)+'">'+svg('clock',18)+' '+action+'</a></section>';
}

function catalog(shell) {
  const apps = [], boards = [], seen = new Set();
  function add(link, destination) {
    const href = link.getAttribute('href') || '';
    const label = (link.querySelector('.nav-label')?.textContent ||
      link.getAttribute('aria-label') || link.textContent || '').trim();
    if (!safeRoute(href) || !label || seen.has(href) ||
        [HOME, '#/boards', '#/settings'].includes(href)) return;
    seen.add(href);
    const icon = destination === boards ? 'columns-3' :
      link.querySelector('.nav-ico [data-lucide-icon]')?.getAttribute('data-lucide-icon') || '';
    destination.push({ href, label, type: destination === boards ? 'Board' : 'Application', icon });
  }
  for (const link of shell.querySelectorAll('.aps-sidebar nav[aria-label="Primary"] a.nav-link, ' +
      '.aps-sidebar .aps-content a.nav-link[data-global-search-application="true"]')) {
    add(link, apps);
  }
  for (const link of shell.querySelectorAll('.aps-sidebar .sidebar-recent-list a.sidebar-recent-link, ' +
      '.aps-sidebar .aps-content a[data-content-board]')) {
    add(link, boards);
  }
  return {apps, boards, all: [...apps, ...boards]};
}

const itemIcon=(item,size)=>svg(item.icon || 'board',size);
const LOGO = '<img class="apsm-mark" src="./frontend/apsyntra-logo.webp" alt="" width="20" height="20" decoding="async">';
/** Decorative: a small board for boards, the app's own symbol for apps. */
function preview(item, wide) {
  if (item.type !== 'Board') return '<span class="apsm-preview is-app" aria-hidden="true">' + itemIcon(item, wide ? 44 : 24) + '</span>';
  const row = '<i></i><i></i><i></i>';
  return '<span class="apsm-preview is-board" aria-hidden="true">' + row + row + row + '</span>';
}
function starButton(item, className, size) {
  const fav = favorites.has(item.href);
  return '<button class="' + className + '" type="button" data-apsm-favorite="' + escapeHtml(item.href) +
    '" aria-label="' + (fav ? 'Remove ' : 'Add ') + escapeHtml(item.label) +
    (fav ? ' from favorites' : ' to favorites') + '" aria-pressed="' + fav +
    '" title="' + (fav ? 'Remove from favorites' : 'Add to favorites') + '">' + svg('star', size) + '</button>';
}
function itemCard(item, workspace) {
  return '<article class="apsm-card" data-apsm-filter-name="' + escapeHtml(item.label.toLowerCase()) + '">' +
    '<a class="apsm-card-open" href="' + escapeHtml(item.href) + '" aria-label="Open ' + escapeHtml(item.label) + '">' +
    '<span class="apsm-card-art">' + LOGO + preview(item, true) + '</span>' +
    '<span class="apsm-card-copy"><strong>' + escapeHtml(item.label) + '</strong>' +
    '<span class="apsm-card-meta">' + escapeHtml(item.type === 'Board' ? workspace : item.type) + '</span></span>' +
    '</a>' + starButton(item, 'apsm-star', 24) + '</article>';
}
function itemRow(item) {
  return '<div class="apsm-list-row" data-apsm-filter-name="' + escapeHtml(item.label.toLowerCase()) + '">' +
    '<a class="apsm-list-link" href="' + escapeHtml(item.href) + '">' +
    '<span class="apsm-list-icon">' + itemIcon(item,20) + '</span>' +
    '<strong>' + escapeHtml(item.label) + '</strong></a>' + starButton(item, 'apsm-list-star', 20) + '</div>';
}
function openedText(at, now = Date.now()) {
  const minutes = Math.max(0, Math.round((now - at) / 60000));
  if (minutes < 2) return 'Opened just now';
  if (minutes < 60) return 'Opened ' + minutes + ' min ago';
  if (new Date(at).toDateString() === new Date(now).toDateString()) return 'Opened ' + Math.round(minutes / 60) + 'h ago';
  return 'Opened ' + new Date(at).toLocaleDateString('en-US', {month: 'short', day: 'numeric'});
}
function recentRow(item) {
  return '<div class="apsm-recent-row"><a href="' + escapeHtml(item.href) + '">' +
    '<span class="apsm-recent-icon">' + LOGO + preview(item, false) + '</span>' +
    '<span class="apsm-recent-copy"><strong>' + escapeHtml(item.label) + '</strong>' +
    '<small>' + escapeHtml(item.type) + '</small><small>' + openedText(item.at) + '</small></span></a>' +
    starButton(item, 'apsm-list-star', 22) + '</div>';
}
/** Rows in swipeable pages of three. */
function recentPages(list) {
  const pages = [];
  for (let i = 0; i < list.length; i += 3) pages.push(list.slice(i, i + 3));
  return '<div class="apsm-recent-list" data-apsm-track="recent" tabindex="-1">' + pages.map(rows =>
    '<div class="apsm-recent-page">' + rows.map(recentRow).join('') + '</div>').join('') + '</div>' + dots(pages.length);
}
const dots = count => count > 1 ? '<div class="apsm-dots" aria-hidden="true">' +
  Array.from({length: count}, (_, i) => '<i' + (i ? '' : ' class="is-current"') + '></i>').join('') + '</div>' : '';
function syncDots(track) {
  const marks = track.parentElement.querySelectorAll(':scope > .apsm-dots > i');
  if (!marks.length) return;
  const middle = track.scrollLeft + track.clientWidth / 2;
  let current = 0, best = Infinity;
  [...track.children].forEach((child, i) => {
    const gap = Math.abs(child.offsetLeft - track.offsetLeft + child.offsetWidth / 2 - middle);
    if (gap < best) { best = gap; current = i; }
  });
  marks.forEach((mark, i) => mark.classList.toggle('is-current', i === current));
}
function greeting(hour = new Date().getHours()) {
  return hour < 5 ? 'Good evening,' : hour < 12 ? 'Good morning,' : hour < 18 ? 'Good afternoon,' : 'Good evening,';
}
/** The bottom bar's current entry: its own page, or the page that lists what is open. */
function currentNavigation() {
  if (isHome()) return homeSection();
  const route = path();
  return route === '#/boards' || route.startsWith('#/boards/') ? 'boards' : route.startsWith('#/settings') ? 'settings' : '';
}
function bottomNavigation(className = '') {
  const active = currentNavigation();
  const current = key => active === key ? ' class="selected" aria-current="page"' : '';
  return '<nav class="apsm-bottom-nav' + className + '" aria-label="Mobile navigation" data-aps-dark-skip>' +
    '<a href="#/overview"' + current('home') + ' aria-label="Home">' + svg('home') + '<span>Home</span></a>' +
    '<a href="#/boards"' + current('boards') + ' aria-label="My Boards">' + svg('board') + '<span>My Boards</span></a>' +
    '<button type="button" data-apsm-open-search aria-label="Search APSYNTRA CRM" aria-haspopup="dialog">' + svg('search') + '<span>Search</span></button>' +
    '<a href="#/overview?section=favorites"' + current('favorites') + ' aria-label="Favorites">' + svg('star') + '<span>Favorites</span></a>' +
    '<a href="#/settings"' + current('settings') + ' aria-label="Settings">' + svg('settings') + '<span>Settings</span></a></nav>';
}
// Chatroom has its own bottom tabs and message box, and fills the screen like
// any chat app. Every other page keeps the bar.
const FULL_SCREEN_ROUTES = /^#\/chatroom(?:\/|$)/;
/** CP-MOBILE-SHELL-01: the same bar on application, board and settings pages. */
function synchronizeNavigation(shell, homeRoute) {
  const show = mobile() && !homeRoute && !FULL_SCREEN_ROUTES.test(path());
  shell.classList.toggle('apsm-has-nav', show);
  shell.classList.toggle('apsm-full-screen', mobile() && !homeRoute && !show);
  let nav = shell.querySelector(':scope > .apsm-bottom-nav');
  if (!show) { nav?.remove(); return; }
  const active = currentNavigation();
  if (nav?.dataset.apsmCurrent === active) return;
  const holder = document.createElement('div');
  holder.innerHTML = bottomNavigation(' apsm-page-nav');
  const next = holder.firstElementChild;
  next.dataset.apsmCurrent = active;
  if (nav) nav.replaceWith(next); else shell.append(next);
}
// The on-screen keyboard needs the room: the bar leaves while someone types.
const TYPING = 'input:not([type="checkbox"],[type="radio"],[type="button"],[type="submit"],[type="file"],[type="range"],[type="color"]),textarea,select,[contenteditable="true"]';
let pressing = false;
function synchronizeTyping() {
  const typing = mobile() && document.activeElement?.matches(TYPING) === true;
  // Pressing a button leaves the field. The bar must not come back under the
  // finger before it lifts, or it would take the tap meant for that button.
  if (pressing && !typing) return;
  root.querySelector(':scope > .shell')?.classList.toggle('apsm-typing', typing);
}
function trackPress(event) {
  pressing = event.type === 'pointerdown';
  if (!pressing) setTimeout(synchronizeTyping, 80);
}

function catalogScopeButtons() {
  if (homeSection() === 'favorites') return '';
  return '<div class="apsm-scopes" role="group" aria-label="Filter workspace">' +
    '<button type="button" data-apsm-scope="all">All</button>' +
    '<button type="button" data-apsm-scope="apps">' + svg('grid',16) + 'Apps</button>' +
    '<button type="button" data-apsm-scope="boards">' + svg('board',16) + 'Boards</button></div>';
}

function startHomeClock(home) {
  stopHomeClock();
  if (mobile() && home.querySelector('.apsm-clock-elapsed')) {
    updateHomeElapsed();
    clockTimer = setInterval(updateHomeElapsed, 1000);
  }
}

function renderHome(shell, items) {
  const home = shell.querySelector(':scope > .apsm-home');
  if (!home) return;
  const workspace = shell.querySelector('.aps-sidebar .workspace-name')?.textContent?.trim() || 'Your workspace';
  const monogram = shell.querySelector('.top-avatar [data-avatar-initials]')?.textContent?.trim() || 'A';
  const person = favorites.person()?.name || 'Your workspace';
  const byRef = new Map(items.all.map(item => [favoriteRef(item.href), item]));
  const favoritesList = favorites.list().map(ref => byRef.get(ref)).filter(Boolean);
  const recentList = favorites.recent().map(row => byRef.has(row.ref) ? {...byRef.get(row.ref), at: row.at} : null).filter(Boolean);
  const favoritesOnly = homeSection() === 'favorites';
  const signature = JSON.stringify([workspace, monogram, person, greeting(), favoritesOnly,
    items.all.map(item => [item.href,item.label,item.type,item.icon]),
    favoritesList.map(item => item.href), recentList.map(item => [item.href, openedText(item.at)])]);
  const previous = renderedCatalogs.get(home);
  renderedCatalogs.set(home, {signature, clockSnapshot});
  if (previous?.signature === signature) {
    // Attendance may resolve while the user is typing. Keep the directory,
    // keyboard focus, selection and scroll position intact.
    if (previous.clockSnapshot !== clockSnapshot) {
      const clock = home.querySelector('.apsm-clock-card');
      if (clock) {
        const focused = clock.contains(document.activeElement);
        clock.outerHTML = clockCard(items);
        if (focused) home.querySelector('.apsm-clock-card a')?.focus({preventScroll:true});
      }
      startHomeClock(home);
    }
    return;
  }
  const focused = document.activeElement;
  const favoriteHref = focused?.dataset.apsmFavorite;
  const wasCard = focused?.classList.contains('apsm-star');
  const wasSearching = focused?.matches('[data-apsm-search]');
  const selection = wasSearching ? [focused.selectionStart, focused.selectionEnd] : null;
  const scrolled = [...home.querySelectorAll('[data-apsm-track]')].map(track => [track.dataset.apsmTrack, track.scrollLeft]);
  home.classList.toggle('is-favorites', favoritesOnly);
  // The avatar stays the same element: its photo does not flash, and closing
  // account settings returns focus to it even after the name was changed there.
  const avatar = home.querySelector('.apsm-avatar');
  home.innerHTML =
    '<div class="apsm-hero">' +
      '<a href="#/settings" class="apsm-avatar apsm-settings" aria-label="Open account settings" aria-haspopup="dialog" data-action="profile-settings-open">' +
      '<span data-avatar-initials aria-hidden="true">' + escapeHtml(monogram) + '</span><img data-avatar-current alt="" hidden />' + LOGO + '</a>' +
      '<div class="apsm-identity"><span class="apsm-eyebrow">' + (favoritesOnly ? 'Pinned by you' : greeting()) + '</span>' +
      '<h1>' + (favoritesOnly ? 'My favorites' : escapeHtml(person)) + '</h1><p>' + escapeHtml(workspace) + '</p></div>' +
      mobileFeedButton() + mobileNotificationButton() + '</div>' +
    '<section class="apsm-section apsm-favorites" id="apsm-favorites" data-apsm-collection="favorites">' +
      '<div class="apsm-heading"><h2>My favorites</h2>' +
      '<span class="apsm-count">' + favoritesList.length + '</span>' +
      (favoritesOnly || !favoritesList.length ? '' : '<a class="apsm-round" href="#/overview?section=favorites" aria-label="See all favorites">' + svg('open', 20) + '</a>') + '</div>' +
      (favoritesList.length ? '<div class="apsm-carousel" data-apsm-track="favorites" tabindex="-1">' +
        favoritesList.map(item => itemCard(item, workspace)).join('') + '</div>' + (favoritesOnly ? '' : dots(favoritesList.length)) :
        '<p class="apsm-empty">' + svg('star', 22) + '<span>Tap the star on any app or board to pin it here.</span></p>') +
    '</section>' +
    clockCard(items) +
    (recentList.length ? '<section class="apsm-section apsm-recents" data-apsm-collection="recent">' +
      '<div class="apsm-heading"><h2>Recently visited</h2></div>' + recentPages(recentList) + '</section>' : '') +
    (favoritesOnly ? '' : workspaceSwitchButton(workspace, 'home')) +
    '<div class="apsm-search" role="search">' + svg('search', 20) +
      '<input type="text" id="apsm-home-search" name="apsm-home-search" inputmode="search" autocomplete="off" data-apsm-search' +
      ' aria-label="Search applications and boards" placeholder="Search apps and boards…" value="' +
      escapeHtml(searchText) + '">' +
      '<button type="button" data-apsm-clear aria-label="Clear search" hidden>' +
      svg('x',18) + '</button></div>' +
    catalogScopeButtons() +
    '<p class="apsm-result-status" role="status" aria-atomic="true"></p>' +
    '<section class="apsm-section apsm-applications" data-apsm-collection="apps">' +
      '<div class="apsm-heading"><h2>Applications</h2>' +
      '<span class="apsm-count">' + items.apps.length + '</span></div>' +
      (items.apps.length ? '<div class="apsm-list">' + items.apps.map(itemRow).join('') + '</div>' :
        '<p class="apsm-empty">No applications available in this workspace.</p>') + '</section>' +
    '<section class="apsm-section apsm-boards" data-apsm-collection="boards">' +
      '<div class="apsm-heading"><h2>Boards</h2>' +
      '<a href="#/boards" class="apsm-all-boards">Browse all</a></div>' +
      (items.boards.length ? '<div class="apsm-list">' + items.boards.map(itemRow).join('') + '</div>' :
        '<p class="apsm-empty">No workspace boards in the current catalog.</p>') + '</section>' +
    '<p class="apsm-no-results" data-apsm-no-results hidden>No matching apps or boards.</p>' +
    bottomNavigation();
  if (avatar) {
    home.querySelector('.apsm-avatar').replaceWith(avatar);
    avatar.querySelector('[data-avatar-initials]').textContent = monogram;
  }
  for (const [name, left] of scrolled) {
    const track = home.querySelector('[data-apsm-track="' + name + '"]');
    if (track) { track.scrollLeft = left; syncDots(track); }
  }
  synchronizeNotificationSurface();
  applyFilter(home);
  startHomeClock(home);
  const search = home.querySelector('[data-apsm-search]');
  if (wasSearching) {
    search.focus({preventScroll:true});
    search.setSelectionRange(...selection);
  } else if (favoriteHref) {
    const visible = [...home.querySelectorAll('[data-apsm-favorite]')]
      .filter(button => !button.closest('[hidden]'));
    const next = wasCard ? visible.find(button => button.classList.contains('apsm-star')) :
      visible.find(button => button.dataset.apsmFavorite === favoriteHref && button.classList.contains('apsm-list-star'));
    (next || search).focus();
  }
}

function applyFilter(home) {
  const query = searchText.trim().toLowerCase();
  const favoritesOnly = homeSection() === 'favorites';
  home.querySelector('[data-apsm-clear]').hidden = !searchText;
  for (const button of home.querySelectorAll('[data-apsm-scope]')) {
    button.setAttribute('aria-pressed', String(button.dataset.apsmScope === catalogScope));
  }
  let matches = 0;
  for (const section of home.querySelectorAll('[data-apsm-collection]')) {
    const collection = section.dataset.apsmCollection;
    const shortcuts = collection === 'favorites' || collection === 'recent';
    // Each destination appears once in search, even when it is also a favorite.
    const visible = favoritesOnly ? collection === 'favorites' :
      (catalogScope === 'all' || collection === catalogScope) && !(query && shortcuts);
    let count = 0;
    for (const entry of section.querySelectorAll('[data-apsm-filter-name]')) {
      entry.hidden = !visible || !entry.dataset.apsmFilterName.includes(query);
      if (!entry.hidden) count++;
    }
    section.hidden = !visible || Boolean(query && !count);
    const badge = section.querySelector('.apsm-count');
    if (badge && badge.textContent !== String(count)) badge.textContent = String(count);
    if (!shortcuts || favoritesOnly) matches += count;
  }
  home.querySelector('[data-apsm-no-results]').hidden = !query || matches > 0;
  home.querySelector('.apsm-result-status').textContent = query || (!favoritesOnly && catalogScope !== 'all')
    ? matches + (matches === 1 ? ' result' : ' results') : '';
}

function clearSearch(home) {
  const input = home.querySelector('[data-apsm-search]');
  searchText = input.value = '';
  applyFilter(home);
  input.focus();
}

function titleFor(route, items, shell) {
  const matched = items.all.find(item => route === item.href || route.startsWith(item.href + '/'));
  if (matched) return matched.label;
  if (route === '#/boards' || route.startsWith('#/boards/')) return 'Boards';
  if (route.startsWith('#/settings')) return 'Settings';
  return shell.querySelector('.breadcrumb strong')?.textContent?.trim() || 'APSYNTRA CRM';
}
function synchronize() {
  const shell = root?.querySelector(':scope > .shell');
  if (!shell) { lastShell = null; lastContext = ''; clockSnapshot=null;stopHomeClock();return; }
  const workspace = shell.querySelector('.aps-sidebar .workspace-name')?.textContent?.trim() || '';
  // A replaced authenticated shell indicates a different account or workspace.
  // favorites.js keeps pins and visits per account and workspace.
  if (shell !== lastShell || workspace !== lastContext) {
    if(clockShell!==shell)clockSnapshot=null;
    lastShell = shell;
    lastContext = workspace;
    searchText = '';
    catalogScope = 'all';
  }
  const homeRoute = isHome();
  shell.classList.add('apsm-shell');
  shell.classList.toggle('apsm-home-route', homeRoute);
  shell.classList.toggle('apsm-destination-route', !homeRoute);
  // Desktop navigation already owns this catalog. Build the mobile links and
  // SVGs only on demand, and drop stale signed markup after resizing.
  synchronizeNavigation(shell, homeRoute);
  if (!mobile()) {
    shell.classList.remove('apsm-typing');
    shell.querySelector(':scope > .apsm-app-header')?.remove();
    shell.querySelector(':scope > .apsm-home')?.remove();
    stopHomeClock();
    return;
  }
  let header = shell.querySelector(':scope > .apsm-app-header');
  if (!header) {
    header = document.createElement('header');
    header.className = 'apsm-app-header';
    header.innerHTML = '<a href="#/overview" aria-label="Back to mobile home" class="apsm-back">' +
      svg('arrow') + '<span class="apsm-back-label">Home</span></a><strong data-apsm-route-title>APSYNTRA CRM</strong>' +
      workspaceSwitchButton(workspace || 'Your workspace', 'header') +
      mobileFeedButton() + mobileNotificationButton() + mobileProfileButton();
    shell.insertBefore(header, shell.querySelector(':scope > .main'));
    synchronizeNotificationSurface();
  }
  let home = shell.querySelector(':scope > .apsm-home');
  if (!home) {
    home = document.createElement('main');
    home.className = 'apsm-home';
    home.setAttribute('aria-label', 'Mobile workspace home');
    // Both themes are drawn in mobile-home.css.
    home.dataset.apsDarkSkip = '';
    shell.append(home);
  }
  const items = catalog(shell);
  const workspaceButton = header.querySelector('[data-action="ws01-open"]');
  if (workspaceButton) {
    const label = 'Switch workspace. Current workspace: ' + (workspace || 'Your workspace');
    workspaceButton.setAttribute('aria-label', label);
    workspaceButton.title = label;
  }
  const title = header.querySelector('[data-apsm-route-title]');
  const nextTitle = titleFor(path(), items, shell);
  if (title && title.textContent !== nextTitle) title.textContent = nextTitle;
  if (homeRoute) renderHome(shell, items);else{clockSnapshot=null;clockShell=null;stopHomeClock();}
}
function scheduleSync() {
  if (renderQueued) return;
  renderQueued = true;
  queueMicrotask(() => { renderQueued = false; synchronize(); });
}
if (root) {
  root.addEventListener('apsm-clock-snapshot',event=>{clockSnapshot=event.detail;clockShell=root.querySelector(':scope > .shell');scheduleSync();});
  mobileViewport.addEventListener('change', scheduleSync);
  const observer = new MutationObserver(records => {
    if (records.some(record => record.target === root ||
      record.target.classList?.contains('shell') ||
      record.target.closest?.('.aps-sidebar'))) scheduleSync();
  });
  observer.observe(root, {childList: true, subtree: true});
  window.addEventListener('hashchange', scheduleSync);
  window.addEventListener(FAVORITES_EVENT, scheduleSync);
  root.addEventListener('scroll', event => {
    if (event.target.matches?.('[data-apsm-track]')) syncDots(event.target);
  }, {capture: true, passive: true});
  document.addEventListener('focusin', synchronizeTyping);
  for (const type of ['pointerdown', 'pointerup', 'pointercancel']) document.addEventListener(type, trackPress, {capture: true, passive: true});
  // Moving from one field to the next must not flash the bar in between.
  document.addEventListener('focusout', () => setTimeout(synchronizeTyping, 80));
  root.addEventListener('input', event => {
    if (!event.target.matches?.('[data-apsm-search]')) return;
    searchText = event.target.value;
    applyFilter(event.target.closest('.apsm-home'));
  });
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing && searchText && event.target.matches?.('[data-apsm-search]')) {
      event.preventDefault();
      clearSearch(event.target.closest('.apsm-home'));
    }
  });
  root.addEventListener('click', event => {
    const clear = event.target.closest?.('[data-apsm-clear]');
    if (clear) {
      clearSearch(clear.closest('.apsm-home'));
      return;
    }
    const scope = event.target.closest?.('[data-apsm-scope]');
    if (scope) {
      catalogScope = scope.dataset.apsmScope;
      applyFilter(scope.closest('.apsm-home'));
      return;
    }
    const favoriteButton = event.target.closest?.('[data-apsm-favorite]');
    if (favoriteButton) {
      const href = favoriteButton.getAttribute('data-apsm-favorite');
      const shell = root.querySelector(':scope > .shell');
      if (!shell || !catalog(shell).all.some(item => item.href === href)) return;
      void favorites.toggle(href);
      return;
    }

    const searchButton = event.target.closest?.('[data-apsm-open-search]');
    if (searchButton) {
      // Reuse the authenticated CRM-wide search dialog; the launcher input
      // remains a fast local filter for the visible app and board catalog.
      const globalSearchTrigger = root.querySelector('[data-global-search-open]');
      if (globalSearchTrigger) globalSearchTrigger.click();
      else {
        const search = root.querySelector('.apsm-home [data-apsm-search]');
        search?.focus();
        search?.scrollIntoView({block: 'center', behavior: 'auto'});
      }
      return;
    }

    const navAnchor = event.target.closest?.('.apsm-bottom-nav a[href^="#/"]');
    if (navAnchor && mobile()) {
      const href = navAnchor.getAttribute('href');
      if (!safeRoute(href)) { event.preventDefault(); return; }
      event.preventDefault();
      if (location.hash !== href) location.hash = href;
      else root.querySelector('.apsm-home')?.scrollIntoView({block: 'start', behavior: 'auto'});
      return;
    }

  });
  scheduleSync();
}
